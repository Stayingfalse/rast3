import { expect, test } from "@playwright/test";

import { deleteTestUsers, E2E_DOMAIN, hasTestLogin, loginAs } from "./helpers";

/**
 * A photo that can't be saved never stops a thank-you (3 Dec: the photo
 * storage was full and refused every upload, so thank-yous failed). It's
 * posted without that photo, and the answer says how many were left out.
 * The test photo is broken on purpose, so nothing is written to storage.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("a thank-you posts even when its photo can't be saved", async ({ page }, testInfo) => {
  await loginAs(page, { email: `kp-${testInfo.project.name}@${E2E_DOMAIN}` });
  await page.request.post("/api/trpc/profile.saveProfile", {
    data: { json: { over16: true, firstName: "Pia", lastName: "Photo" } },
  });
  const res = await page.request.post("/api/trpc/kudos.createKudos", {
    data: { json: { message: `E2E photo fallback ${testInfo.project.name}`, images: ["bm90IGFuIGltYWdl"] } },
  });
  expect(res.status(), await res.text()).toBe(200);
  const kudos = ((await res.json()) as { result: { data: { json: { photosSkipped: number; images: string } } } })
    .result.data.json;
  expect(kudos.photosSkipped).toBe(1);
  expect(JSON.parse(kudos.images)).toEqual([]);
});
