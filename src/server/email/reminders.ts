import type { Prisma, PrismaClient } from "@prisma/client";

import { ARRIVAL_AFTER_DAYS } from "~/server/gifts";
import { openNowWhere, ownLaunchWithinWhere } from "~/server/group-launch";
import { nobodyLeftOutFrom, ungifted } from "~/server/nobody-left-out";
import { seasonWindow } from "~/server/season";
import { TEST_EMAIL_DOMAIN } from "~/server/utils/test-auth";
import { adminStatusEmails, errorDigestEmails, GROUP_FULLY_GIFTED_APPROVED, groupFullyGiftedEmails, organiserDriveEmails, organiserLiveEmails, organiserReferralEmails } from "./launch";
import { counted, engagedThisSeason, isQuietHour, REMINDER_DAILY_LIMIT, type Send } from "./rules";
import { lastError, sendOnce } from "./mailer";
import { boxingDayThanks, checkInNudge, giftCheckIn, newLists, nobodyLeftOut, noGroup, seasonOpen, seasonRecap, stillWaiting, wishlistProblem } from "./templates";
import { roundForPublic } from "~/server/public-stats";
import { showableBefore } from "~/server/gifts";

/**
 * Reminder emails (22 Oct), run hourly (src/instrumentation.ts):
 * - from two weeks before gifting opens, members who haven't checked in for
 *   this Christmas are asked to (otherwise their list isn't handed out);
 * - in gifting's first week, members from before it opened hear it's open;
 * - 4 to 14 days after a Santa marked a gift to someone's list, if they
 *   haven't posted a thank-you since, a gentle check-in (never on the day,
 *   which would spoil the surprise; at most one a fortnight).
 * - while gifting is open, people who have picked up a list this season hear
 *   about new members' wishlists that haven't had a gift yet (Day 24). At
 *   most one a week, and never within a week of the "gifting is open" email.
 *   Only to people already gifting: nobody who just receives is chased.
 * The first two go once per person per season; anyone can opt out. None go
 * to last year's members until they check in again (see engagedThisSeason).
 * - people who saved a wishlist NO_GROUP_DAYS ago but aren't in a group
 *   hear how to join or start one, once a season, until gifting closes
 *   (owner, 27 Nov).
 * Launch emails (6 Nov, ./launch): organisers hear their group is live, and
 * site admins get a morning status email in launch week.
 */
export const NUDGE_DAYS = 14;
const OPEN_DAYS = 7;
/** a gift check-in waits this long after the gift, and stops after GIFT_LATEST */
const GIFT_AFTER_DAYS = ARRIVAL_AFTER_DAYS;
const GIFT_LATEST_DAYS = 14;
/** new-lists emails: at most one per person this often */
const NEW_LISTS_EVERY_DAYS = 7;
/** the "join a group" email waits this long after the profile (and wishlist) was saved */
export const NO_GROUP_DAYS = 3;
/**
 * The Christmas recap (29 Nov): from when gifting closes, for this many days.
 * The owner approved the wording on 29 Nov (docs/marketing/season-recap.md).
 */
export const RECAP_APPROVED = true;
const RECAP_DAYS = 14;
/**
 * "Still waiting" (30 Nov): from 10 December until the last-order date (or
 * gifting closes), once, to Santas who have gifted. The owner approved the
 * wording on 30 Nov (docs/marketing/still-waiting.md).
 */
export const STILL_WAITING_APPROVED = true;
const stillWaitingFrom = (season: number) => new Date(Date.UTC(season, 11, 10, 8));
/**
 * "Nobody left out" (7 Dec): from 14 December until the last-order date (or
 * gifting closes), once, to members taking part this Christmas, while lists
 * are still waiting for a first gift. Wording in
 * docs/marketing/nobody-left-out.md: approved by the owner on 18 Dec.
 */
export const NOBODY_LEFT_OUT_APPROVED = true;

/**
 * Boxing Day thanks (21 Dec): off until the owner approves the wording in
 * docs/marketing/boxing-day-thanks.md. From 10:00 UK on 26 December (GMT)
 * until the end of 31 December, or until gifting closes if sooner.
 */
export const BOXING_DAY_APPROVED = false;
export const boxingDayFrom = (season: number) => new Date(Date.UTC(season, 11, 26, 10));
const boxingDayUntil = (season: number) => new Date(Date.UTC(season, 11, 31, 23, 59, 59));
/** per kind per run, to stay well inside SMTP sending limits */
const BATCH = 100;
/** failed sends in a row that stop a run (SMTP down or misconfigured); the next run retries */
const MAX_FAILURES = 3;
export { engagedThisSeason, REMINDER_DAILY_LIMIT };
const DAY = 24 * 3600_000;

export type ReminderRun = {
  season: number;
  nudged: number;
  opened: number;
  giftCheckIns: number;
  newLists: number;
  /** launch emails (6 Nov): organisers' "we're live", site admins' morning status */
  organisersLive: number;
  /** the wishlist drive (14 Nov) */
  organisersDrive: number;
  /** 28 Nov: organisers asked whether they know another group */
  organisersReferral: number;
  adminStatus: number;
  /** 5 Dec: site admins' hourly error summary */
  errorDigests: number;
  /** 27 Nov: owners whose wishlist two or more Santas reported a problem with */
  wishlistProblems: number;
  /** 27 Nov: people with a wishlist but no group, told how to join or start one */
  noGroup: number;
  /** 29 Nov: the Christmas recap when gifting closes */
  recaps: number;
  /** 30 Nov: Santas told who's still waiting for a first gift */
  stillWaiting: number;
  /** 7 Dec: members told about "pick up one nobody's gifted yet" */
  nobodyLeftOut: number;
  /** 13 Dec: organisers told everyone in their group has had a gift */
  organisersFullyGifted: number;
  /** 21 Dec: Boxing Day, members thanked for nothing yet asked to say thanks */
  boxingDayThanks: number;
  /** quiet hours (9 Nov): only the site admins' status email went this run */
  quiet?: boolean;
};

export { isQuietHour, QUIET_FROM_HOUR, QUIET_UNTIL_HOUR } from "./rules";

export async function runReminders(
  db: PrismaClient,
  {
    now = new Date(),
    only,
    quietHours = false,
    recap = RECAP_APPROVED,
    waiting = STILL_WAITING_APPROVED,
    waitingFrom,
    leftOut = NOBODY_LEFT_OUT_APPROVED,
    leftOutFrom,
    fullyGifted = GROUP_FULLY_GIFTED_APPROVED,
    thanks = BOXING_DAY_APPROVED,
    thanksFrom,
  }: {
    now?: Date;
    only?: Prisma.UserWhereInput;
    /** hold members' and organisers' emails outside 08:00–21:00 UK (the hourly schedule) */
    quietHours?: boolean;
    /** send the Christmas recap (tests; otherwise RECAP_APPROVED) */
    recap?: boolean;
    /** send "still waiting" (tests; otherwise STILL_WAITING_APPROVED) */
    waiting?: boolean;
    /** when "still waiting" starts (tests; otherwise 10 December) */
    waitingFrom?: Date;
    /** send "nobody left out" (tests; otherwise NOBODY_LEFT_OUT_APPROVED) */
    leftOut?: boolean;
    /** when "nobody left out" starts (tests; otherwise 14 December) */
    leftOutFrom?: Date;
    /** send the Boxing Day thanks (tests; otherwise BOXING_DAY_APPROVED) */
    thanks?: boolean;
    /** when the Boxing Day thanks starts (tests; otherwise 26 December, 10:00) */
    thanksFrom?: Date;
    /** send "fully gifted" to organisers (tests; otherwise GROUP_FULLY_GIFTED_APPROVED) */
    fullyGifted?: boolean;
  } = {},
): Promise<ReminderRun> {
  const w = await seasonWindow(db);
  const season = w.year;
  // the scheduled runs leave e2e test users to the test route (28 Oct):
  // an hourly run in the middle of a test would race it
  const scope: Prisma.UserWhereInput = only ?? { NOT: { email: { endsWith: TEST_EMAIL_DOMAIN } } };
  const base: Prisma.UserWhereInput = {
    emailReminders: true,
    email: { not: null },
    profileCompleted: true,
    AND: [
      engagedThisSeason(season),
      scope,
    ],
  };
  const run: ReminderRun = {
    season,
    nudged: 0,
    opened: 0,
    giftCheckIns: 0,
    newLists: 0,
    organisersLive: 0,
    organisersDrive: 0,
    organisersReferral: 0,
    adminStatus: 0,
    errorDigests: 0,
    wishlistProblems: 0,
    noGroup: 0,
    recaps: 0,
    stillWaiting: 0,
    nobodyLeftOut: 0,
    organisersFullyGifted: 0,
    boxingDayThanks: 0,
  };
  let failures = 0;
  let sentToday = await db.emailLog.count({
    where: { status: "SENT", createdAt: { gte: new Date(now.getTime() - DAY) } },
  });
  const send: Send = async (...args) => {
    if (sentToday >= REMINDER_DAILY_LIMIT) return "HELD";
    const r = await sendOnce(...args);
    if (r === "SENT") sentToday++;
    failures = r === "FAILED" ? failures + 1 : 0;
    if (failures >= MAX_FAILURES) {
      throw new Error(`Reminder emails stopped after ${MAX_FAILURES} failed sends in a row: ${lastError}`);
    }
    return r;
  };
  /** sent, or logged as a test address */
  const went = (r: Awaited<ReturnType<Send>>) => r === "SENT" || r === "SKIPPED";
  const openUntil = Math.min(w.opensAt.getTime() + OPEN_DAYS * DAY, w.closesAt.getTime());
  const justOpened = now >= w.opensAt && now.getTime() <= openUntil;

  // first, so a busy day's reminders never hold them back
  run.adminStatus = await adminStatusEmails(db, { now, w, scope, send, went });
  // errors in the last hour (5 Dec), day or night
  run.errorDigests = await errorDigestEmails(db, { now, w, scope, send, went });
  if (quietHours && isQuietHour(now)) return { ...run, quiet: true };
  // when the season opens, and when a group with its own date opens (7 Nov)
  run.organisersLive = await organiserLiveEmails(db, { now, w, scope, send, went, seasonJustOpened: justOpened });
  // the wishlist drive (14 Nov): organisers of groups not open yet, from 15 Nov
  run.organisersDrive = await organiserDriveEmails(db, { now, w, scope, send, went });
  // "know another group?" (28 Nov), once a group has been open a couple of days
  run.organisersReferral = await organiserReferralEmails(db, { now, w, scope, send, went });
  // "everyone in your group has had a gift" (13 Dec)
  if (fullyGifted) run.organisersFullyGifted = await groupFullyGiftedEmails(db, { now, w, scope, send, went });

  if (now < w.opensAt && now.getTime() >= w.opensAt.getTime() - NUDGE_DAYS * DAY) {
    const users = await db.user.findMany({
      where: {
        ...base,
        seasonCheckIns: { none: { season } },
        emailLog: { none: { kind: "CHECK_IN_NUDGE", season, ...counted } },
      },
      select: { id: true, email: true },
      orderBy: { id: "asc" },
      take: BATCH,
    });
    for (const u of users) {
      const r = await send(db, { id: u.id, email: u.email! }, "CHECK_IN_NUDGE", season, () =>
        checkInNudge(u.id, season, w.opensAt),
      );
      if (went(r)) run.nudged++;
    }
  }

  // "Gifting is open": when the season opens, to members who can pick up
  // somewhere then (or have no groups yet); members whose groups all have a
  // later launch date hear when their first one opens (7 Nov)
  const openNow = openNowWhere(w, now);
  const whoHears: Prisma.UserWhereInput[] = [
    { memberships: { some: { group: ownLaunchWithinWhere(w, OPEN_DAYS, now) } } },
    ...(justOpened
      ? [
          {
            // joined before it opened (older profiles have no date)
            OR: [{ profileCompletedAt: null }, { profileCompletedAt: { lt: w.opensAt } }],
            AND: [
              {
                OR: [
                  { memberships: { none: { group: { kind: { not: "TEAM" as const } } } } },
                  { memberships: { some: { group: openNow } } },
                ],
              },
            ],
          },
        ]
      : []),
  ];
  if (now <= w.closesAt) {
    const users = await db.user.findMany({
      where: {
        ...base,
        OR: whoHears,
        emailLog: { none: { kind: "SEASON_OPEN", season, ...counted } },
      },
      select: { id: true, email: true, seasonCheckIns: { where: { season }, select: { season: true } } },
      orderBy: { id: "asc" },
      take: BATCH,
    });
    for (const u of users) {
      const r = await send(db, { id: u.id, email: u.email! }, "SEASON_OPEN", season, () =>
        seasonOpen(u.id, season, w.closesAt, u.seasonCheckIns.length > 0),
      );
      if (went(r)) run.opened++;
    }
  }
  // Gift check-ins: owners of lists gifted 4 to 14 days ago, earliest gift
  // first, who haven't posted a thank-you since and haven't had one lately
  const gifts = await db.purchase.findMany({
    where: {
      purchasedAt: {
        gte: new Date(now.getTime() - GIFT_LATEST_DAYS * DAY),
        lte: new Date(now.getTime() - GIFT_AFTER_DAYS * DAY),
      },
      // already said it arrived: nothing to check in about
      receivedAt: null,
      wishlistAssignment: { season, wishlistOwner: base },
    },
    orderBy: { purchasedAt: "asc" },
    select: {
      id: true,
      purchasedAt: true,
      wishlistAssignment: { select: { wishlistOwner: { select: { id: true, email: true } } } },
    },
    take: BATCH * 5,
  });
  const seen = new Set<string>();
  for (const gift of gifts) {
    const owner = gift.wishlistAssignment.wishlistOwner;
    if (seen.has(owner.id) || run.giftCheckIns >= BATCH) continue;
    seen.add(owner.id);
    const [thanked, recent] = await Promise.all([
      db.kudos.count({ where: { userId: owner.id, createdAt: { gte: gift.purchasedAt } } }),
      db.emailLog.count({
        where: {
          userId: owner.id,
          kind: "GIFT_CHECK_IN",
          createdAt: { gte: new Date(now.getTime() - GIFT_LATEST_DAYS * DAY) },
          ...counted,
        },
      }),
    ]);
    if (thanked || recent) continue;
    const r = await send(
      db,
      { id: owner.id, email: owner.email! },
      "GIFT_CHECK_IN",
      season,
      () => giftCheckIn(owner.id, season, gift.id),
      gift.id,
    );
    if (went(r)) run.giftCheckIns++;
  }

  run.newLists = await sendNewLists(db, base, season, w, now, send, went);
  run.wishlistProblems = await sendWishlistProblems(db, base, season, send, went);

  // A wishlist but no group (owner, 27 Nov): nobody can pick it up. A group
  // that was switched off doesn't count as one.
  if (now <= w.closesAt) {
    const users = await db.user.findMany({
      where: {
        ...base,
        amazonWishlistUrl: { not: null },
        profileCompletedAt: { lte: new Date(now.getTime() - NO_GROUP_DAYS * DAY) },
        memberships: { none: { group: { status: { not: "DISABLED" } } } },
        emailLog: { none: { kind: "NO_GROUP", season, ...counted } },
      },
      select: { id: true, email: true },
      orderBy: { id: "asc" },
      take: BATCH,
    });
    for (const u of users) {
      const r = await send(db, { id: u.id, email: u.email! }, "NO_GROUP", season, () =>
        noGroup(u.id, season, w.closesAt),
      );
      if (went(r)) run.noGroup++;
    }
  }
  if (recap) run.recaps = await sendRecaps(db, base, season, w, now, send, went);
  if (waiting) run.stillWaiting = await sendStillWaiting(db, base, w, now, waitingFrom ?? stillWaitingFrom(season), send, went);
  if (leftOut) run.nobodyLeftOut = await sendNobodyLeftOut(db, base, w, now, leftOutFrom ?? nobodyLeftOutFrom(season), send, went);
  if (thanks) run.boxingDayThanks = await sendBoxingDayThanks(db, base, w, now, thanksFrom ?? boxingDayFrom(season), send, went);
  return run;
}

/**
 * Boxing Day thanks (21 Dec): once, to members sent a gift this Christmas
 * that they haven't thanked for. Only gifts old enough to show on the site
 * count (never a surprise spoiled), and anyone who has posted a thank-you
 * since their latest such gift is left alone.
 */
async function sendBoxingDayThanks(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  w: { year: number; closesAt: Date },
  now: Date,
  from: Date,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  const season = w.year;
  const until = w.closesAt < boxingDayUntil(season) ? w.closesAt : boxingDayUntil(season);
  if (now < from || now > until) return 0;
  const shown = { purchasedAt: { lt: showableBefore(now) } };
  const members = await db.user.findMany({
    where: {
      ...base,
      ownedWishlist: { some: { season, purchases: { is: { ...shown, kudos: { none: {} } } } } },
      emailLog: { none: { kind: "BOXING_DAY_THANKS", season, ...counted } },
    },
    select: {
      id: true,
      email: true,
      ownedWishlist: {
        where: { season, purchases: { is: shown } },
        select: { purchases: { select: { purchasedAt: true, _count: { select: { kudos: true } } } } },
      },
    },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  let sent = 0;
  for (const u of members) {
    const gifts = u.ownedWishlist.flatMap((a) => (a.purchases ? [a.purchases] : []));
    const unthanked = gifts.filter((g) => g._count.kudos === 0).length;
    const latest = gifts.reduce((t, g) => (g.purchasedAt > t ? g.purchasedAt : t), new Date(0));
    // a thank-you posted without picking the gift still counts
    if (unthanked === 0 || (await db.kudos.count({ where: { userId: u.id, createdAt: { gte: latest } } }))) continue;
    const r = await send(db, { id: u.id, email: u.email! }, "BOXING_DAY_THANKS", season, () =>
      boxingDayThanks(u.id, season, gifts.length),
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * "Nobody left out" (7 Dec): once, to members taking part who are in an open
 * group: how many lists have no gift yet in their groups and in other open
 * groups. Nothing if there are none anywhere.
 */
async function sendNobodyLeftOut(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  w: { year: number; opensAt: Date; closesAt: Date; lastOrderAt: Date | null },
  now: Date,
  from: Date,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  const season = w.year;
  const until = w.lastOrderAt && w.lastOrderAt < w.closesAt ? w.lastOrderAt : w.closesAt;
  if (now < from || now > until) return 0;
  const openGroup: Prisma.GroupWhereInput = { AND: [{ status: "ACTIVE" }, openNowWhere(w, now)] };
  const members = await db.user.findMany({
    where: {
      ...base,
      memberships: { some: { group: openGroup } },
      emailLog: { none: { kind: "NOBODY_LEFT_OUT", season, ...counted } },
    },
    select: {
      id: true,
      email: true,
      memberships: { where: { group: openGroup }, select: { groupId: true } },
    },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  if (members.length === 0) return 0;
  // every list with no gift yet, in any open group
  const waiting = await db.user.findMany({
    where: { AND: [ungifted(season), { memberships: { some: { group: openGroup } } }] },
    select: { id: true, memberships: { select: { groupId: true } } },
  });
  if (waiting.length === 0) return 0;
  let sent = 0;
  for (const u of members) {
    const mine = new Set(u.memberships.map((m) => m.groupId));
    const others = waiting.filter((x) => x.id !== u.id);
    const here = others.filter((x) => x.memberships.some((m) => mine.has(m.groupId))).length;
    const elsewhere = others.length - here;
    if (here + elsewhere === 0) continue;
    const r = await send(db, { id: u.id, email: u.email! }, "NOBODY_LEFT_OUT", season, () =>
      nobodyLeftOut(u.id, season, here, elsewhere, w.lastOrderAt),
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * "Still waiting" (30 Nov): Santas who have gifted this Christmas hear, once,
 * how many people in their open groups haven't had a gift yet (themselves
 * left out). Nothing if nobody is waiting.
 */
async function sendStillWaiting(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  w: { year: number; opensAt: Date; closesAt: Date; lastOrderAt: Date | null },
  now: Date,
  from: Date,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  const season = w.year;
  const until = w.lastOrderAt && w.lastOrderAt < w.closesAt ? w.lastOrderAt : w.closesAt;
  if (now < from || now > until) return 0;
  const santas = await db.user.findMany({
    where: {
      ...base,
      purchases: { some: { wishlistAssignment: { season } } },
      emailLog: { none: { kind: "STILL_WAITING", season, ...counted } },
    },
    select: {
      id: true,
      email: true,
      memberships: {
        where: { group: { AND: [{ status: "ACTIVE", kind: { not: "TEAM" } }, openNowWhere(w, now)] } },
        select: { group: { select: { id: true, name: true } } },
      },
    },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  let sent = 0;
  for (const u of santas) {
    const groups = u.memberships.map((m) => m.group);
    if (groups.length === 0) continue;
    const waitingCount = await db.user.count({
      where: {
        id: { not: u.id },
        profileCompleted: true,
        amazonWishlistUrl: { not: null },
        seasonCheckIns: { some: { season } },
        memberships: { some: { groupId: { in: groups.map((g) => g.id) } } },
        ownedWishlist: { none: { season, purchases: { isNot: null } } },
      },
    });
    if (waitingCount === 0) continue;
    const r = await send(db, { id: u.id, email: u.email! }, "STILL_WAITING", season, () =>
      stillWaiting(u.id, season, waitingCount, groups.map((g) => g.name), w.lastOrderAt),
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * The Christmas recap (29 Nov): once gifting has closed, each member who took
 * part this Christmas hears their own year in numbers, once. Gifts received
 * count only those old enough to show (ARRIVAL_AFTER_DAYS), as on the site.
 */
async function sendRecaps(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  season: number,
  w: { closesAt: Date },
  now: Date,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  if (now <= w.closesAt || now.getTime() > w.closesAt.getTime() + RECAP_DAYS * DAY) return 0;
  const users = await db.user.findMany({
    where: { ...base, emailLog: { none: { kind: "SEASON_RECAP", season, ...counted } } },
    select: { id: true, email: true },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  if (users.length === 0) return 0;
  const siteGifts = roundForPublic(await db.purchase.count({ where: { wishlistAssignment: { season } } }));
  let sent = 0;
  for (const u of users) {
    const [pickedUp, giftsSent, giftsReceived, thanksPosted] = await Promise.all([
      db.wishlistAssignment.count({ where: { assignedUserId: u.id, season } }),
      db.purchase.count({ where: { userId: u.id, wishlistAssignment: { season } } }),
      db.purchase.count({
        where: { purchasedAt: { lte: showableBefore(now) }, wishlistAssignment: { wishlistOwnerId: u.id, season } },
      }),
      db.kudos.count({ where: { userId: u.id, purchase: { wishlistAssignment: { season } } } }),
    ]);
    const r = await send(db, { id: u.id, email: u.email! }, "SEASON_RECAP", season, () =>
      seasonRecap(u.id, season, { pickedUp, giftsSent, giftsReceived, thanksPosted, siteGifts }),
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * Two or more Santas couldn't gift someone's wishlist (owner, 27 Nov): no
 * delivery address, empty, or a link that doesn't work. The owner may never
 * visit the site to see the alert, so they get one email. Counted per Santa
 * (one person reporting twice is still one), on open reports this season.
 * The ref is the oldest open report: once they mark everything fixed, a later
 * problem is a new episode and may email again.
 */
export const PROBLEM_REPORTERS = 2;

async function sendWishlistProblems(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  season: number,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  const reports = await db.wishlistReport.findMany({
    where: {
      resolved: false,
      wishlistAssignment: { season, isActive: true, purchases: null, wishlistOwner: base },
    },
    orderBy: { reportedAt: "asc" },
    select: {
      id: true,
      userId: true,
      reportType: true,
      wishlistAssignment: { select: { wishlistOwner: { select: { id: true, email: true } } } },
    },
    take: 2000,
  });
  const byOwner = new Map<
    string,
    { owner: { id: string; email: string | null }; first: string; santas: Set<string>; types: Set<string> }
  >();
  for (const r of reports) {
    const owner = r.wishlistAssignment.wishlistOwner;
    const o = byOwner.get(owner.id) ?? { owner, first: r.id, santas: new Set(), types: new Set() };
    o.santas.add(r.userId);
    o.types.add(r.reportType);
    byOwner.set(owner.id, o);
  }
  // already emailed about this problem (28 Nov: retrying them every hour
  // was harmless, but each retry logged a database error)
  const emailed = new Set(
    (
      await db.emailLog.findMany({
        where: {
          kind: "WISHLIST_PROBLEM",
          season,
          userId: { in: [...byOwner.keys()] },
          ref: { in: [...byOwner.values()].map((o) => o.first) },
          ...counted,
        },
        select: { userId: true, ref: true },
      })
    ).map((l) => `${l.userId} ${l.ref}`),
  );
  let sent = 0;
  for (const o of byOwner.values()) {
    if (o.santas.size < PROBLEM_REPORTERS || !o.owner.email || sent >= BATCH) continue;
    if (emailed.has(`${o.owner.id} ${o.first}`)) continue;
    const r = await send(
      db,
      { id: o.owner.id, email: o.owner.email },
      "WISHLIST_PROBLEM",
      season,
      () => wishlistProblem(o.owner.id, season, o.santas.size, [...o.types]),
      o.first,
    );
    if (went(r)) sent++;
  }
  return sent;
}

/** The weekly "new wishlists to pick up" email; returns how many went. */
async function sendNewLists(
  db: PrismaClient,
  base: Prisma.UserWhereInput,
  season: number,
  w: { year: number; opensAt: Date; closesAt: Date },
  now: Date,
  send: Send,
  went: (r: Awaited<ReturnType<Send>>) => boolean,
) {
  if (now > w.closesAt) return 0;
  // groups people can pick up in right now (each opens on its own date)
  const open: Prisma.GroupWhereInput = { AND: [{ status: "ACTIVE" }, openNowWhere(w, now)] };
  const lastWeek = new Date(now.getTime() - NEW_LISTS_EVERY_DAYS * DAY);
  const santas = await db.user.findMany({
    where: {
      ...base,
      assignedLinks: { some: { season } },
      memberships: { some: { group: open } },
      emailLog: { none: { kind: { in: ["NEW_LISTS", "SEASON_OPEN"] }, createdAt: { gte: lastWeek }, ...counted } },
    },
    select: {
      id: true,
      email: true,
      emailLog: { where: { kind: "NEW_LISTS", ...counted }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  let sent = 0;
  for (const u of santas) {
    const last = u.emailLog[0]?.createdAt;
    const since = last && last > lastWeek ? last : lastWeek;
    const fresh = await db.membership.findMany({
      where: {
        group: { ...open, memberships: { some: { userId: u.id } } },
        userId: { not: u.id },
        user: { amazonWishlistUrl: { not: null }, seasonCheckIns: { some: { season } } },
        // joined, or checked in for this Christmas, since the last email
        OR: [{ joinedAt: { gt: since } }, { user: { seasonCheckIns: { some: { season, createdAt: { gt: since } } } } }],
      },
      select: { userId: true, group: { select: { name: true, kind: true, parent: { select: { name: true } } } } },
    });
    // only lists still waiting for a first gift, and not already theirs to gift
    const owners = [...new Set(fresh.map((m) => m.userId))];
    const taken = await db.wishlistAssignment.findMany({
      where: {
        season,
        wishlistOwnerId: { in: owners },
        OR: [{ assignedUserId: u.id }, { purchases: { isNot: null } }],
      },
      select: { wishlistOwnerId: true },
    });
    const skip = new Set(taken.map((a) => a.wishlistOwnerId));
    const waiting = fresh.filter((m) => !skip.has(m.userId));
    const people = new Set(waiting.map((m) => m.userId));
    if (people.size === 0) continue;
    // a team's lists are its workplace's
    const groups = [...new Set(waiting.map((m) => (m.group.kind === "TEAM" ? m.group.parent?.name : null) ?? m.group.name))];
    const r = await send(
      db,
      { id: u.id, email: u.email! },
      "NEW_LISTS",
      season,
      () => newLists(u.id, season, people.size, groups, w.closesAt),
      now.toISOString().slice(0, 10),
    );
    if (went(r)) sent++;
  }
  return sent;
}
