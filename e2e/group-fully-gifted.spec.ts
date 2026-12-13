import { expect, test, type APIRequestContext } from "@playwright/test";

import { deleteTestUsers, E2E_DOMAIN, hasTestLogin, loginAs, testHeaders } from "./helpers";

/**
 * "Fully gifted" (13 Dec): when everyone taking part in an open group has had
 * a gift this Christmas, its organiser hears once. Off until the owner
 * approves the wording (GROUP_FULLY_GIFTED_APPROVED); tests switch it on.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");
test.describe.configure({ mode: "serial" });

const E = E2E_DOMAIN;
const unwrap = async (res: { json: () => Promise<unknown> }) =>
  ((await res.json()) as { result: { data: { json: unknown } } }).result.data.json;
const mutate = (r: APIRequestContext, path: string, input?: unknown) =>
  r.post(`/api/trpc/${path}`, { data: { json: input ?? null } });
const query = (r: APIRequestContext, path: string, input?: unknown) =>
  r.get(`/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: input ?? null }))}`);
const who = (name: string, p: string) => `fg-${name}-${p}@${E}`;
const list = (n: string) => `https://www.amazon.co.uk/hz/wishlist/ls/E2EFULLYG0${n}`;

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("the organiser hears once, only when everyone has had a gift", async ({ page }, testInfo) => {
  const p = testInfo.project.name;
  const profile = (first: string, n: string) =>
    mutate(page.request, "profile.saveProfile", {
      over16: true,
      firstName: first,
      lastName: "Gifted",
      amazonWishlistUrl: list(n),
    });
  const run = async (fullyGifted: boolean) => {
    const res = await page.request.post("/api/test-auth/reminders", {
      headers: testHeaders,
      data: { run: true, waiting: false, recap: false, leftOut: false, fullyGifted },
    });
    expect(res.status(), await res.text()).toBe(200);
    const { log } = (await res.json()) as { log: { kind: string; email: string }[] };
    return log
      .filter((l) => l.kind === "GROUP_FULLY_GIFTED" && l.email.includes(`-${p}@`))
      .map((l) => l.email);
  };
  const giftAll = async (groupId: string, count: number) => {
    expect((await mutate(page.request, "wishlist.requestFromGroup", { groupId, count })).status()).toBe(200);
    const parcels = (await unwrap(await query(page.request, "wishlist.getMyAssignments", { groupId }))) as { id: string }[];
    for (const x of parcels) {
      expect((await mutate(page.request, "wishlist.markPurchase", { assignmentId: x.id })).status()).toBe(200);
    }
  };

  // Ann organises a friends group of three
  await loginAs(page, { email: who("ann", p) });
  await profile("Ann", "1");
  const g = (await unwrap(
    await mutate(page.request, "groups.create", { name: `E2E Fully Gifted ${p}`, kind: "FRIENDS" }),
  )) as { id: string; joinCode: string };
  for (const [name, n] of [
    ["bo", "2"],
    ["cy", "3"],
  ] as const) {
    await loginAs(page, { email: who(name, p) });
    await profile(name, n);
    expect((await mutate(page.request, "groups.join", { code: g.joinCode })).status()).toBe(200);
  }
  await loginAs(page, { email: who("site", p), adminLevel: "SITE" });
  expect((await mutate(page.request, "admin.setOpenEarly", { groupId: g.id, open: true })).status()).toBe(200);

  // Ann gifts Bo and Cy: Ann is still waiting, so nothing yet
  await loginAs(page, { email: who("ann", p) });
  await giftAll(g.id, 2);
  expect(await run(true)).toEqual([]);

  // Bo gifts Ann (the only one left without a gift): everyone has one now
  await loginAs(page, { email: who("bo", p) });
  await giftAll(g.id, 1);
  expect(await run(false)).toEqual([]);
  expect(await run(true)).toEqual([who("ann", p)]);
  // once
  expect(await run(true)).toEqual([who("ann", p)]);
});
