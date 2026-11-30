import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  deleteTestUsers,
  E2E_DOMAIN,
  hasTestLogin,
  loginAs,
  testHeaders,
} from "./helpers";

/**
 * "Still waiting" (30 Nov): from 10 December, Santas who have gifted hear,
 * once, how many people in their groups haven't had a gift yet. The owner
 * approved the wording on 30 Nov (STILL_WAITING_APPROVED); tests can switch
 * it off and move its start date per run.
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
const who = (name: string, p: string) => `sw-${name}-${p}@${E}`;
const list = (n: string) =>
  `https://www.amazon.co.uk/hz/wishlist/ls/E2ESWAIT00${n}`;

type Log = { kind: string; email: string };
const waiting = async (r: APIRequestContext, p: string, data: object) => {
  const res = await r.post("/api/test-auth/reminders", {
    headers: testHeaders,
    data,
  });
  expect(res.status(), await res.text()).toBe(200);
  const { log } = (await res.json()) as { log: Log[] };
  return log
    .filter(
      (l) =>
        l.kind === "STILL_WAITING" &&
        l.email.startsWith("sw-") &&
        l.email.includes(`-${p}@`),
    )
    .map((l) => l.email)
    .sort();
};

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("only Santas who have gifted hear, once, while others wait", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  const profile = (first: string, n: string) =>
    mutate(page.request, "profile.saveProfile", {
      over16: true,
      firstName: first,
      lastName: "Waiting",
      amazonWishlistUrl: list(n),
    });

  await loginAs(page, { email: who("santa", p) });
  await profile("Sam", "1");
  const g = (await unwrap(
    await mutate(page.request, "groups.create", {
      name: `E2E Waiting ${p}`,
      kind: "FRIENDS",
    }),
  )) as {
    id: string;
    joinCode: string;
  };
  for (const [name, n] of [
    ["bo", "2"],
    ["cy", "3"],
  ] as const) {
    await loginAs(page, { email: who(name, p) });
    await profile(name, n);
    expect(
      (
        await mutate(page.request, "groups.join", { code: g.joinCode })
      ).status(),
    ).toBe(200);
  }
  await loginAs(page, { email: who("site", p), adminLevel: "SITE" });
  expect(
    (
      await mutate(page.request, "admin.setOpenEarly", {
        groupId: g.id,
        open: true,
      })
    ).status(),
  ).toBe(200);

  // Sam gifts one of the two; the other is still waiting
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
  expect(
    (
      await mutate(page.request, "wishlist.markPurchase", {
        assignmentId: parcels[0]!.id,
      })
    ).status(),
  ).toBe(200);

  const started = new Date(Date.now() - 3600_000).toISOString();
  const later = new Date(Date.now() + 3600_000).toISOString();
  // switched off, or not started yet: nothing
  expect(await waiting(page.request, p, { waiting: false, waitingFrom: started })).toEqual([]);
  expect(
    await waiting(page.request, p, { waiting: true, waitingFrom: later }),
  ).toEqual([]);
  // on and started: only Sam, who gifted; once
  expect(
    await waiting(page.request, p, { waiting: true, waitingFrom: started }),
  ).toEqual([who("santa", p)]);
  expect(
    await waiting(page.request, p, { waiting: true, waitingFrom: started }),
  ).toEqual([who("santa", p)]);
});
