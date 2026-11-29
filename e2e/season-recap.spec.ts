import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  deleteTestUsers,
  E2E_DOMAIN,
  hasTestLogin,
  loginAs,
  testHeaders,
} from "./helpers";

/**
 * The Christmas recap (29 Nov): once gifting closes, each member who took
 * part hears their own year in numbers, once. It stays off until the owner
 * approves the wording (RECAP_APPROVED); tests turn it on per run.
 */
test.skip(!hasTestLogin, "E2E_TEST_LOGIN_SECRET not set");
test.describe.configure({ mode: "serial" });

const E = E2E_DOMAIN;
const unwrap = async (res: { json: () => Promise<unknown> }) =>
  ((await res.json()) as { result: { data: { json: unknown } } }).result.data
    .json;
const mutate = (r: APIRequestContext, path: string, input?: unknown) =>
  r.post(`/api/trpc/${path}`, { data: { json: input ?? null } });
const query = (r: APIRequestContext, path: string, input?: unknown) =>
  r.get(
    `/api/trpc/${path}?input=${encodeURIComponent(JSON.stringify({ json: input ?? null }))}`,
  );
const who = (name: string, p: string) => `rc-${name}-${p}@${E}`;
const list = (n: string) =>
  `https://www.amazon.co.uk/hz/wishlist/ls/E2ERCP000${n}`;

type Log = { kind: string; email: string };
type Run = { window: { closesAt: string }; log: Log[] };
const run = async (r: APIRequestContext, data: object) => {
  const res = await r.post("/api/test-auth/reminders", {
    headers: testHeaders,
    data,
  });
  expect(res.status(), await res.text()).toBe(200);
  return (await res.json()) as Run;
};
const recaps = (log: Log[], p: string) =>
  log
    .filter(
      (l) =>
        l.kind === "SEASON_RECAP" &&
        l.email.startsWith("rc-") &&
        l.email.includes(`-${p}@`),
    )
    .map((l) => l.email)
    .sort();

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("set up: a friends group where one member gifts the other", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  await loginAs(page, { email: who("owner", p) });
  await mutate(page.request, "profile.saveProfile", {
    over16: true,
    firstName: "Rae",
    lastName: "Owner",
    amazonWishlistUrl: list("1"),
  });
  const g = (await unwrap(
    await mutate(page.request, "groups.create", {
      name: `E2E Recap ${p}`,
      kind: "FRIENDS",
    }),
  )) as {
    id: string;
    joinCode: string;
  };
  await loginAs(page, { email: who("santa", p) });
  await mutate(page.request, "profile.saveProfile", {
    over16: true,
    firstName: "Sid",
    lastName: "Santa",
    amazonWishlistUrl: list("2"),
  });
  expect(
    (await mutate(page.request, "groups.join", { code: g.joinCode })).status(),
  ).toBe(200);

  await loginAs(page, { email: who("site", p), adminLevel: "SITE" });
  expect(
    (
      await mutate(page.request, "admin.setOpenEarly", {
        groupId: g.id,
        open: true,
      })
    ).status(),
  ).toBe(200);

  await loginAs(page, { email: who("santa", p) });
  expect(
    (
      await mutate(page.request, "wishlist.requestFromGroup", {
        groupId: g.id,
        count: 1,
      })
    ).status(),
  ).toBe(200);
  const parcels = (await unwrap(
    await query(page.request, "wishlist.getMyAssignments", { groupId: g.id }),
  )) as { id: string }[];
  expect(parcels).toHaveLength(1);
  const marked = await mutate(page.request, "wishlist.markPurchase", {
    assignmentId: parcels[0]!.id,
  });
  expect(marked.status(), await marked.text()).toBe(200);
});

test("after gifting closes, each member gets one recap; not before approval", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  await loginAs(page, { email: who("santa", p) });
  const { window } = await run(page.request, { run: false });
  const closed = new Date(
    new Date(window.closesAt).getTime() + 3600_000,
  ).toISOString();

  // still open: nothing
  expect(recaps((await run(page.request, { recap: true })).log, p)).toEqual([]);
  // closed, but the wording isn't approved yet: nothing
  expect(recaps((await run(page.request, { now: closed })).log, p)).toEqual([]);
  // closed and turned on: both members, once
  const both = [who("owner", p), who("santa", p)];
  expect(
    recaps((await run(page.request, { now: closed, recap: true })).log, p),
  ).toEqual(both);
  expect(
    recaps((await run(page.request, { now: closed, recap: true })).log, p),
  ).toEqual(both);
});

test("the recap's links all open a page of ours", async ({
  page,
  baseURL,
}, testInfo) => {
  const to = who("santa", testInfo.project.name);
  await loginAs(page, { email: to });
  await page.request.delete(
    `/api/test-auth/mailbox?to=${encodeURIComponent(to)}`,
    { headers: testHeaders },
  );
  const sent = await page.request.post("/api/test-auth/mailbox", {
    headers: testHeaders,
    data: { to, template: "seasonRecap" },
  });
  expect(sent.status(), await sent.text()).toBe(200);
  let mail: { subject: string; text: string; links: string[] } | undefined;
  await expect
    .poll(
      async () => {
        const res = await page.request.get(
          `/api/test-auth/mailbox?to=${encodeURIComponent(to)}`,
          { headers: testHeaders },
        );
        mail = ((await res.json()) as { messages: (typeof mail)[] })
          .messages[0];
        return mail !== undefined;
      },
      { timeout: 30_000, intervals: [1000] },
    )
    .toBe(true);
  expect(mail!.subject).toMatch(
    /^Your Christmas \d{4} on Random Acts of Santa$/,
  );
  expect(mail!.text).toContain("Gifts you sent");
  const origin = new URL(baseURL!).origin;
  for (const link of mail!.links) {
    expect(new URL(link).origin, link).toBe(origin);
    expect(
      (await page.request.get(link, { maxRedirects: 5 })).status(),
      link,
    ).toBeLessThan(400);
  }
});
