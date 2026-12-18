import type { Prisma, PrismaClient } from "@prisma/client";

import { ukYmd } from "~/lib/last-order";
import { openNowWhere } from "~/server/group-launch";
import { checkedIn, currentSeason, seasonWindow } from "~/server/season";
import { TEST_EMAIL_DOMAIN } from "~/server/utils/test-auth";

/**
 * "Nobody left out" (owner, 7 Dec): from 14 December, members can pick up a
 * wishlist that nobody has gifted yet this Christmas, not just another one.
 *   1. lists from the group they're picking up in come first; when every
 *      list there has a gift, lists from any other open group,
 *   2. then lists nobody has reported a problem with,
 *   3. after the last-order date, lists whose owners said a gift after
 *      Christmas is welcome (16 Dec),
 *   4. then the fewest people holding the list right now,
 *   5. then at random.
 * Buyers still never see whose list it is.
 */

/** From 14 December (UK midnight; the UK is on GMT in December). */
export const nobodyLeftOutFrom = (season = currentSeason()) =>
  new Date(Date.UTC(season, 11, 14, 0, 0, 0));

/**
 * Whether the pick-up is on for this person now. e2e test users on dev (test
 * login on) get it early, so it can be tested before 14 December; real
 * members, and everyone on prod, never do.
 */
export function nobodyLeftOutOn(
  email: string | null | undefined,
  now = new Date(),
  season = currentSeason(),
) {
  if (now >= nobodyLeftOutFrom(season)) return true;
  if (process.env.ENABLE_TEST_LOGIN !== "true" || !email) return false;
  const e = email.toLowerCase();
  return (
    e.endsWith(`@${TEST_EMAIL_DOMAIN}`) || e.endsWith(`.${TEST_EMAIL_DOMAIN}`)
  );
}

/** A list with no gift marked this Christmas, ready to hand out. */
export const ungifted = (season = currentSeason()): Prisma.UserWhereInput => ({
  profileCompleted: true,
  amazonWishlistUrl: { not: null },
  ...checkedIn(season),
  ownedWishlist: { none: { season, purchases: { isNot: null } } },
});

/**
 * After the last-order date (the UK day after it): from then, lists whose
 * owners welcome a gift after Christmas come first (16 Dec).
 */
export const pastLastOrder = (lastOrderAt: Date | null, now = new Date()) =>
  !!lastOrderAt && ukYmd(now) > ukYmd(lastOrderAt);

const candidateFields = (season: number) => ({
  id: true,
  lateGiftsSeason: true,
  ownedWishlist: {
    where: { season },
    select: {
      isActive: true,
      purchases: { select: { id: true } },
      reports: { where: { resolved: false }, select: { id: true }, take: 1 },
    },
  },
});

type Candidate = {
  id: string;
  lateGiftsSeason: number | null;
  ownedWishlist: {
    isActive: boolean;
    purchases: { id: string } | null;
    reports: { id: string }[];
  }[];
};

/**
 * Lists with no reported problem first; then, when `lateSeason` is given
 * (after the last-order date), lists whose owners welcome a gift after
 * Christmas this season; then fewest holders; then at random.
 */
export function rankUngifted<T extends Candidate>(
  candidates: T[],
  lateSeason: number | null = null,
): T[] {
  return candidates
    .map((c) => ({
      c,
      problem: c.ownedWishlist.some((a) => a.reports.length > 0) ? 1 : 0,
      late: lateSeason !== null && c.lateGiftsSeason !== lateSeason ? 1 : 0,
      holders: c.ownedWishlist.filter((a) => a.isActive && !a.purchases).length,
      r: Math.random(),
    }))
    .sort(
      (a, b) =>
        a.problem - b.problem ||
        a.late - b.late ||
        a.holders - b.holders ||
        a.r - b.r,
    )
    .map((x) => x.c);
}

/**
 * The best ungifted list for this person: from `here` (the group or
 * workplace they're picking up in) first, else from any other open group.
 * Null when there's none anywhere.
 */
export async function pickUngifted(
  db: PrismaClient,
  userId: string,
  here: Prisma.UserWhereInput,
  now = new Date(),
): Promise<{ ownerId: string; from: "here" | "elsewhere" } | null> {
  const season = currentSeason();
  const held = await db.wishlistAssignment.findMany({
    where: { assignedUserId: userId, season },
    select: { wishlistOwnerId: true },
  });
  const notMine: Prisma.UserWhereInput = {
    id: { notIn: [userId, ...held.map((h) => h.wishlistOwnerId)] },
  };
  const w = await seasonWindow(db, season);
  const lateSeason = pastLastOrder(w.lastOrderAt, now) ? season : null;
  const near = await db.user.findMany({
    where: { AND: [notMine, ungifted(season), here] },
    select: candidateFields(season),
  });
  const best = rankUngifted(near, lateSeason)[0];
  if (best) return { ownerId: best.id, from: "here" };

  const far = await db.user.findMany({
    where: {
      AND: [
        notMine,
        ungifted(season),
        { NOT: here },
        // a member of a group that's approved and open for gifting now
        {
          memberships: {
            some: {
              group: { AND: [{ status: "ACTIVE" }, openNowWhere(w, now)] },
            },
          },
        },
      ],
    },
    select: candidateFields(season),
  });
  const other = rankUngifted(far, lateSeason)[0];
  return other ? { ownerId: other.id, from: "elsewhere" } : null;
}

/**
 * The counter beside the button (13 Dec): people still waiting for a first
 * gift this Christmas, in the group you're picking up in (null: your
 * workplace) and in every other open group. You're never counted.
 */
export async function waitingCounts(
  db: PrismaClient,
  userId: string,
  here: Prisma.UserWhereInput | null,
  now = new Date(),
) {
  const season = currentSeason();
  const w = await seasonWindow(db, season);
  const notMe: Prisma.UserWhereInput = { id: { not: userId } };
  const inOpenGroup: Prisma.UserWhereInput = {
    memberships: {
      some: { group: { AND: [{ status: "ACTIVE" }, openNowWhere(w, now)] } },
    },
  };
  const [near, all] = await Promise.all([
    here
      ? db.user.count({ where: { AND: [notMe, ungifted(season), here] } })
      : Promise.resolve(0),
    db.user.count({ where: { AND: [notMe, ungifted(season), inOpenGroup] } }),
  ]);
  return { here: near, elsewhere: Math.max(0, all - near) };
}
