import { expect, test, type APIRequestContext } from "@playwright/test";
import { deleteTestUsers, E2E_DOMAIN, hasTestLogin, loginAs } from "./helpers";

/**
 * 16 Dec: a pick-up made while a group tab's first parcel load is still on
 * its way must still show. React Query reused that load (sent before the
 * pick-up, so empty) instead of fetching again; seen as a dev CI failure in
 * group-home. The load's answer is held back here to make the timing sure.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");
test.describe.configure({ mode: "serial" });
const E = E2E_DOMAIN;
const unwrap = async (res: { json: () => Promise<unknown> }) =>
  ((await res.json()) as { result: { data: { json: unknown } } }).result.data
    .json;
const mutate = (r: APIRequestContext, path: string, input?: unknown) =>
  r.post(`/api/trpc/${path}`, { data: { json: input ?? null } });
const profile = (r: APIRequestContext, first: string, list: string) =>
  mutate(r, "profile.saveProfile", {
    over16: true,
    firstName: first,
    lastName: "Race",
    amazonWishlistUrl: `https://www.amazon.co.uk/hz/wishlist/ls/${list}`,
  });

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("a quick pick-up while the tab's first load is in flight still shows", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  const name = `E2E Race ${p}`;
  await loginAs(page, { email: `race-a-${p}@${E}` });
  await profile(page.request, "Ria", "E2ERACE0001");
  const g = (await unwrap(
    await mutate(page.request, "groups.create", { name, kind: "FRIENDS" }),
  )) as { id: string; joinCode: string };
  await loginAs(page, { email: `race-b-${p}@${E}` });
  await profile(page.request, "Rob", "E2ERACE0002");
  await mutate(page.request, "groups.join", { code: g.joinCode });
  await loginAs(page, { email: `race-site-${p}@${E}`, adminLevel: "SITE" });
  await mutate(page.request, "admin.setOpenEarly", {
    groupId: g.id,
    open: true,
  });
  await loginAs(page, { email: `race-a-${p}@${E}` });
  // hold the tab's first parcel load for 2 s, like a slow phone connection
  let held = false;
  await page.route(/\/api\/trpc\/[^?]*getMyAssignments/, async (route) => {
    if (route.request().method() === "GET" && !held) {
      held = true;
      const res = await route.fetch(); // the server answers now (no parcels yet)...
      await new Promise((r) => setTimeout(r, 2000)); // ...the answer arrives late
      return route.fulfill({ response: res });
    }
    await route.continue();
  });
  await page.goto("/");
  await page
    .getByRole("tablist", { name: "Gifting in" })
    .getByRole("tab", { name })
    .click();
  const panel = page.getByRole("tabpanel", { name });
  await panel.getByRole("button", { name: "Pick up 3 wishlists" }).click();
  await expect(
    panel.getByRole("article").first().getByText("Wishlist No. 01"),
  ).toBeVisible({ timeout: 10000 });
  // a held load still on its way when the test ends mustn't fail it (22 Dec:
  // "route.fetch: Target page ... has been closed" in a full run)
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
