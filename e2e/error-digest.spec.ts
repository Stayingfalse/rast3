import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  deleteTestUsers,
  E2E_DOMAIN,
  hasTestLogin,
  loginAs,
  testHeaders,
} from "./helpers";

/**
 * The site admins' error summary (5 Dec): each hour, if the site logged
 * errors in the hour before, site admins get one email listing them. It
 * doesn't depend on Better Stack.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");

type Log = { kind: string; email: string; ref: string };
const digests = async (r: APIRequestContext, now: Date, email: string) => {
  const res = await r.post("/api/test-auth/reminders", {
    headers: testHeaders,
    data: { now: now.toISOString() },
  });
  expect(res.status(), await res.text()).toBe(200);
  const { log } = (await res.json()) as { log: Log[] };
  return log
    .filter((l) => l.kind === "ERROR_DIGEST" && l.email === email)
    .map((l) => l.ref);
};

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("an hour with errors sends one summary to site admins; a quiet hour sends none", async ({
  page,
}, testInfo) => {
  const email = `ed-site-${testInfo.project.name}@${E2E_DOMAIN}`;
  await loginAs(page, { email, adminLevel: "SITE" });
  const logged = await page.request.post("/api/test-auth/log-error", {
    headers: testHeaders,
    data: { message: `E2E error summary check ${testInfo.project.name}` },
  });
  expect(logged.status(), await logged.text()).toBe(200);

  const hourStart = Math.floor(Date.now() / 3600_000) * 3600_000;
  const thisHour = new Date(hourStart).toISOString().slice(0, 13);
  // early in the next hour: one summary about this hour, and only one
  const next = new Date(hourStart + 3600_000 + 5 * 60_000);
  expect(await digests(page.request, next, email)).toEqual([thisHour]);
  expect(await digests(page.request, next, email)).toEqual([thisHour]);
  // three hours on, the hour before had no errors from this test: nothing new
  const later = new Date(hourStart + 3 * 3600_000 + 5 * 60_000);
  expect(
    (await digests(page.request, later, email)).filter((r) => r !== thisHour),
  ).toEqual([]);
});
