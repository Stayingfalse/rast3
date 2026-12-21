import { expect, test, type APIRequestContext } from "@playwright/test";

import { deleteTestUsers, E2E_DOMAIN, hasTestLogin, loginAs, testHeaders } from "./helpers";

/**
 * Boxing Day thanks (21 Dec): once, from 26 December, members who were sent
 * a gift this Christmas and haven't thanked for it hear "Did a mystery Santa
 * make your Christmas?". Off until the owner approves the wording; the test
 * route switches it on and moves the start.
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
const who = (name: string, p: string) => `bdt-${name}-${p}@${E}`;
const list = (n: string) => `https://www.amazon.co.uk/hz/wishlist/ls/E2EBOXING0${n}`;

test.afterAll(async ({ playwright }, testInfo) => {
  const { baseURL, proxy } = testInfo.project.use;
  const request = await playwright.request.newContext({ baseURL, proxy });
  await deleteTestUsers(request);
  await request.dispose();
});

test("once, to members with a gift they haven't thanked for", async ({ page }, testInfo) => {
  const p = testInfo.project.name;
  const join = async (name: string, n: string, code?: string) => {
    await loginAs(page, { email: who(name, p) });
    expect(
      (
        await mutate(page.request, "profile.saveProfile", {
          over16: true,
          firstName: name[0]!.toUpperCase() + name.slice(1),
          lastName: "Boxing",
          amazonWishlistUrl: list(n),
        })
      ).status(),
    ).toBe(200);
    if (code) expect((await mutate(page.request, "groups.join", { code })).status()).toBe(200);
  };

  // Sam's friends group: Bo, Cy and Di get gifts; Ed's list is picked up only
  await join("sam", "1");
  const g = (await unwrap(
    await mutate(page.request, "groups.create", { name: `E2E Boxing Day ${p}`, kind: "FRIENDS" }),
  )) as { id: string; joinCode: string };
  for (const [name, n] of [
    ["bo", "2"],
    ["cy", "3"],
    ["di", "4"],
    ["ed", "5"],
  ] as const)
    await join(name, n, g.joinCode);
  await loginAs(page, { email: `bdt-site-${p}@${E}`, adminLevel: "SITE" });
  expect((await mutate(page.request, "groups.setStatus", { groupId: g.id, status: "ACTIVE" })).status()).toBe(200);
  expect((await mutate(page.request, "admin.setOpenEarly", { groupId: g.id, open: true })).status()).toBe(200);

  await loginAs(page, { email: who("sam", p) });
  expect((await mutate(page.request, "wishlist.requestFromGroup", { groupId: g.id, count: 4 })).status()).toBe(200);
  const parcels = (await unwrap(await query(page.request, "wishlist.getMyAssignments", { groupId: g.id }))) as {
    id: string;
    wishlistOwner: { amazonWishlistUrl: string | null };
  }[];
  expect(parcels).toHaveLength(4);
  const gifts: Record<string, string> = {};
  for (const [name, n] of [
    ["bo", "2"],
    ["cy", "3"],
    ["di", "4"],
  ] as const) {
    const parcel = parcels.find((x) => x.wishlistOwner.amazonWishlistUrl === list(n))!;
    const gift = (await unwrap(await mutate(page.request, "wishlist.markPurchase", { assignmentId: parcel.id }))) as {
      id: string;
    };
    gifts[name] = gift.id;
  }

  // Cy thanks for the gift itself; Di posts a thank-you without picking it
  await loginAs(page, { email: who("cy", p) });
  expect(
    (await mutate(page.request, "kudos.createKudos", { message: "Thank you, Santa!", purchaseId: gifts.cy, images: [] })).status(),
  ).toBe(200);

  const run = async (data: object) => {
    const res = await page.request.post("/api/test-auth/reminders", { headers: testHeaders, data });
    expect(res.status(), await res.text()).toBe(200);
    const { log } = (await res.json()) as { log: { kind: string; email: string }[] };
    return log
      .filter((l) => l.kind === "BOXING_DAY_THANKS" && l.email.startsWith("bdt-") && l.email.includes(`-${p}@`))
      .map((l) => l.email)
      .sort();
  };
  const started = new Date(Date.now() - 3600_000).toISOString();
  const later = new Date(Date.now() + 3600_000).toISOString();
  const quiet = { run: true, recap: false, waiting: false, leftOut: false, fullyGifted: false };

  // gifts marked just now don't show yet (never spoil a surprise): nobody
  expect(await run({ ...quiet, thanks: true, thanksFrom: started })).toEqual([]);

  // gifts five days old; Di's thank-you comes after them
  expect(await run({ ...quiet, run: false, ageGifts: 5 })).toEqual([]);
  await loginAs(page, { email: who("di", p) });
  expect((await mutate(page.request, "kudos.createKudos", { message: "Thanks, whoever you are!", images: [] })).status()).toBe(
    200,
  );

  // switched off, or not started yet: nobody
  expect(await run({ ...quiet, thanks: false, thanksFrom: started })).toEqual([]);
  expect(await run({ ...quiet, thanks: true, thanksFrom: later })).toEqual([]);
  // on and started: only Bo (Cy and Di have thanked; Ed and Sam had no gift), once
  const first = await run({ ...quiet, thanks: true, thanksFrom: started });
  expect(first).toEqual([who("bo", p)]);
  expect(await run({ ...quiet, thanks: true, thanksFrom: started })).toEqual(first);
});
