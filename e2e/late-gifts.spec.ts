import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  deleteTestUsers,
  E2E_DOMAIN,
  hasTestLogin,
  loginAs,
  settle,
  snap,
} from "./helpers";

/**
 * "Late gifts welcome" (16 Dec): from 14 December, anyone with a wishlist
 * this Christmas, in an approved group, can tick "Happy to get a gift
 * after Christmas". From the last-order date their list comes first for "Pick up one nobody's gifted
 * yet" (the ranking itself is `rankUngifted`; the last-order date is global
 * on dev, so this spec doesn't move it). Test users get the card before
 * 14 December on dev; real members don't.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");

const E = E2E_DOMAIN;
const unwrap = async (res: { json: () => Promise<unknown> }) =>
  ((await res.json()) as { result: { data: { json: unknown } } }).result.data
    .json;
const mutate = (r: APIRequestContext, path: string, input?: unknown) =>
  r.post(`/api/trpc/${path}`, { data: { json: input ?? null } });
const query = (r: APIRequestContext, path: string) =>
  r.get(
    `/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: null }))}`,
  );

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("a member with a list says a gift after Christmas is fine; without a list there's no card", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;

  // No wishlist yet: nothing to offer
  await loginAs(page, { email: `late-none-${p}@${E}` });
  expect(
    await unwrap(await query(page.request, "profile.lateGifts")),
  ).toBeNull();

  // With a wishlist this Christmas...
  await loginAs(page, { email: `late-ann-${p}@${E}` });
  expect(
    (
      await mutate(page.request, "profile.saveProfile", {
        over16: true,
        firstName: "Ann",
        lastName: "Late",
        amazonWishlistUrl:
          "https://www.amazon.co.uk/hz/wishlist/ls/E2ELATEGIFT1",
      })
    ).status(),
  ).toBe(200);
  // ...but in no group yet: nobody can pick it up, so no card
  expect(
    await unwrap(await query(page.request, "profile.lateGifts")),
  ).toBeNull();
  expect(
    (
      await mutate(page.request, "groups.create", {
        name: `E2E Late ${p}`,
        kind: "FRIENDS",
      })
    ).status(),
  ).toBe(200);
  expect(await unwrap(await query(page.request, "profile.lateGifts"))).toEqual({
    welcome: false,
  });

  await page.goto("/");
  const card = page.getByRole("region", {
    name: "After Christmas is fine too",
  });
  await expect(card).toBeVisible();
  const box = card.getByRole("checkbox", {
    name: "Happy to get a gift after Christmas",
  });
  await expect(box).not.toBeChecked();

  // Tick it: saved, and still ticked after a reload
  await box.click();
  await expect(box).toBeChecked();
  await expect
    .poll(async () => unwrap(await query(page.request, "profile.lateGifts")))
    .toEqual({ welcome: true });
  await page.reload();
  await expect(
    page
      .getByRole("region", { name: "After Christmas is fine too" })
      .getByRole("checkbox", { name: "Happy to get a gift after Christmas" }),
  ).toBeChecked();
  await card.scrollIntoViewIfNeeded();
  await settle(page);
  await snap(page, testInfo, "late-gifts-card");

  // Untick it
  await mutate(page.request, "profile.setLateGifts", { welcome: false });
  expect(await unwrap(await query(page.request, "profile.lateGifts"))).toEqual({
    welcome: false,
  });
});
