import { expect, test, type APIRequestContext } from "@playwright/test";

import {
  deleteTestUsers,
  E2E_DOMAIN,
  hasTestLogin,
  loginAs,
  settle,
  snap,
  testHeaders,
} from "./helpers";

/**
 * "Nobody left out" (owner, 7 Dec): from 14 December, "Pick up one nobody's
 * gifted yet" hands out a list with no gift this Christmas: from the group
 * first (no reported problem first, then fewest holders), and when every
 * list there has a gift, from another open group. Test users get it before
 * 14 December on dev; real members don't.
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
const who = (name: string, p: string) => `nlo-${name}-${p}@${E}`;
const list = (n: string) => `https://www.amazon.co.uk/hz/wishlist/ls/E2ENOBODY0${n}`;

type Parcel = { id: string; from: string; wishlistOwner: { amazonWishlistUrl: string | null } };
const parcels = async (r: APIRequestContext, groupId: string) =>
  (await unwrap(await query(r, "wishlist.getMyAssignments", { groupId }))) as Parcel[];
const urls = (ps: Parcel[]) => ps.map((x) => x.wishlistOwner.amazonWishlistUrl);

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("picks lists with no gift: no problem first, then fewest holders, then other groups", async ({
  page,
}, testInfo) => {
  const p = testInfo.project.name;
  const profile = (first: string, n: string) =>
    mutate(page.request, "profile.saveProfile", {
      over16: true,
      firstName: first,
      lastName: "Leftout",
      amazonWishlistUrl: list(n),
    });

  // Sam's friends group: Sam, Bo, Cy, Di and Ed
  await loginAs(page, { email: who("sam", p) });
  await profile("Sam", "1");
  const g = (await unwrap(
    await mutate(page.request, "groups.create", { name: `E2E Left Out ${p}`, kind: "FRIENDS" }),
  )) as { id: string; joinCode: string };
  for (const [name, n] of [
    ["bo", "2"],
    ["cy", "3"],
    ["di", "4"],
    ["ed", "5"],
  ] as const) {
    await loginAs(page, { email: who(name, p) });
    await profile(name, n);
    expect((await mutate(page.request, "groups.join", { code: g.joinCode })).status()).toBe(200);
  }
  await loginAs(page, { email: who("site", p), adminLevel: "SITE" });
  expect((await mutate(page.request, "admin.setOpenEarly", { groupId: g.id, open: true })).status()).toBe(200);

  // Ed holds Sam's, Bo's, Cy's and Di's lists: Di's is gifted, Cy's has a problem
  await loginAs(page, { email: who("ed", p) });
  expect((await mutate(page.request, "wishlist.requestFromGroup", { groupId: g.id, count: 3 })).status()).toBe(200);
  expect((await mutate(page.request, "wishlist.requestFromGroup", { groupId: g.id, count: 1 })).status()).toBe(200);
  const eds = await parcels(page.request, g.id);
  expect(eds).toHaveLength(4);
  const of = (n: string) => eds.find((x) => x.wishlistOwner.amazonWishlistUrl === list(n))!;
  expect((await mutate(page.request, "wishlist.markPurchase", { assignmentId: of("4").id })).status()).toBe(200);
  expect(
    (await mutate(page.request, "wishlist.reportIssue", { assignmentId: of("3").id, reportType: "NO_ITEMS" })).status(),
  ).toBe(200);

  // Sam, in the group: the button is there (test users get it before 14 Dec)
  await loginAs(page, { email: who("sam", p) });
  const status = (await unwrap(await query(page.request, "season.status"))) as { nobodyLeftOut: boolean };
  expect(status.nobodyLeftOut).toBe(true);
  await page.goto("/");
  await page.getByRole("tablist", { name: "Gifting in" }).getByRole("tab", { name: `E2E Left Out ${p}` }).click();
  const button = page.getByRole("button", { name: "Pick up one nobody's gifted yet" });
  await expect(button).toBeVisible();
  // the counter (13 Dec): Bo, Cy and Ed have no gift yet (Di has; Sam isn't counted)
  const counts = (await unwrap(await query(page.request, "wishlist.waitingCounts", { groupId: g.id }))) as {
    here: number;
    elsewhere: number;
  };
  expect(counts.here).toBe(3);
  await expect(page.getByRole("status").filter({ hasText: /still waiting for a\s+first gift/ })).toContainText(
    `${3 + counts.elsewhere} people`,
  );
  await settle(page);
  await snap(page, testInfo, "nobody-left-out-button");

  // 1st: Ed's (nobody holds it, no problem)
  await button.click();
  await expect(page.getByText("Picked up a wishlist nobody has gifted yet")).toBeVisible();
  await expect.poll(async () => urls(await parcels(page.request, g.id))).toEqual([list("5")]);
  // 2nd: Bo's (one holder, no problem), before Cy's (one holder, a problem)
  const claim = () => mutate(page.request, "wishlist.claimUngifted", { groupId: g.id });
  let r = await claim();
  expect(r.status()).toBe(200);
  expect(await unwrap(r)).toEqual({ from: "here" });
  // 3rd: Cy's; Di's never (gifted)
  r = await claim();
  expect(await unwrap(r)).toEqual({ from: "here" });
  expect(urls(await parcels(page.request, g.id))).toEqual([list("5"), list("2"), list("3")]);
  expect((await parcels(page.request, g.id)).every((x) => x.from === "group")).toBe(true);

  // everyone else here has a gift or is held by Sam: next comes from another
  // open group on dev, labelled "Another group", or there's none anywhere
  r = await claim();
  if (r.status() === 200) {
    expect(await unwrap(r)).toEqual({ from: "elsewhere" });
    const mine = await parcels(page.request, g.id);
    expect(mine).toHaveLength(4);
    expect(mine[3]!.from).toBe("elsewhere");
    await page.reload();
    await page.getByRole("tablist", { name: "Gifting in" }).getByRole("tab", { name: `E2E Left Out ${p}` }).click();
    await expect(page.getByText("Another group").first()).toBeVisible();
    await settle(page);
    await snap(page, testInfo, "nobody-left-out-elsewhere");
  } else {
    expect(r.status()).toBe(404);
  }
});

test("the email: switched off, not started, then once", async ({ page }, testInfo) => {
  const p = testInfo.project.name;
  const run = async (data: object) => {
    const res = await page.request.post("/api/test-auth/reminders", { headers: testHeaders, data });
    expect(res.status(), await res.text()).toBe(200);
    const { log } = (await res.json()) as { log: { kind: string; email: string }[] };
    return log
      .filter((l) => l.kind === "NOBODY_LEFT_OUT" && l.email.startsWith("nlo-") && l.email.includes(`-${p}@`))
      .map((l) => l.email)
      .sort();
  };
  const started = new Date(Date.now() - 3600_000).toISOString();
  const later = new Date(Date.now() + 3600_000).toISOString();
  const base = { run: true, waiting: false, recap: false };
  expect(await run({ ...base, leftOut: false, leftOutFrom: started })).toEqual([]);
  expect(await run({ ...base, leftOut: true, leftOutFrom: later })).toEqual([]);
  // on and started: each member of the open group (Cy's and Bo's lists etc.
  // are still waiting somewhere), once
  const first = await run({ ...base, leftOut: true, leftOutFrom: started });
  expect(first).toEqual(["bo", "cy", "di", "ed", "sam"].map((n) => who(n, p)).sort());
  expect(await run({ ...base, leftOut: true, leftOutFrom: started })).toEqual(first);
});
