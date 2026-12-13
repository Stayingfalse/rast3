import type { Prisma, PrismaClient } from "@prisma/client";

import { launchOf, openNowWhere, ownLaunchWithinWhere } from "~/server/group-launch";
import { ungifted } from "~/server/nobody-left-out";
import { driveStartsAt } from "~/server/season";
import { launchStatus, PENDING_TOO_LONG_HOURS } from "~/server/launch-status";
import { seasonRange } from "~/server/stamps";
import { WALL_MIN_THANKS } from "~/server/wall";
import { isTestAddress } from "./mailer";
import { counted, engagedThisSeason, type Send } from "./rules";
import { adminStatus, errorDigest, groupFullyGifted, organiserDrive, organiserLive, organiserReferral, type StatusSummary } from "./templates";
import { errorsInHour, hourKey } from "~/utils/betterstack-logger";

/**
 * Launch emails (owner, 6 Nov), run from runReminders, so they share its
 * daily limit, failure stop, test-user scope and once-only claims:
 *
 * - ORGANISER_LIVE: in gifting's first week (as SEASON_OPEN), each organiser
 *   of a live group hears it's open, with the group's invite link and a
 *   message to paste; a group with its own launch date (7 Nov) hears in the
 *   week after that date instead. One per organiser per group (ref = group id), so an
 *   organiser of two groups gets two, each about its own group.
 * - ADMIN_STATUS: site admins get Admin › Status by email each morning from
 *   the day before gifting opens to a week after, from 07:00 UK time (the
 *   first hourly run after it). Once a UK day (ref = the date).
 *
 * - ORGANISER_REFERRAL (28 Nov, owner approved the wording): once a group
 *   has been open REFERRAL_AFTER_DAYS (after the "we're live" email), its
 *   organiser is asked whether they know another group. Once per organiser
 *   per season (ref empty), about the first group they organised, so
 *   someone running three groups gets one email, not three.
 *
 * All respect the reminder opt-out.
 */
type Ctx = {
  now: Date;
  w: { year: number; opensAt: Date; closesAt: Date };
  /** which users this run may email (scheduled runs: not e2e test users) */
  scope: Prisma.UserWhereInput;
  send: Send;
  went: (r: Awaited<ReturnType<Send>>) => boolean;
  /** in the season's first week */
  seasonJustOpened?: boolean;
};

const BATCH = 100;
/** an own-date group's organiser hears within this many days of it opening */
const LIVE_DAYS = 7;
const DAY = 24 * 3600_000;
/** the referral ask waits this long after a group opens */
export const REFERRAL_AFTER_DAYS = 2;
/** the status email goes from this UK hour */
export const ADMIN_STATUS_HOUR = 7;
/** ...on UK days from this many before gifting opens to this many after */
const STATUS_FROM_DAYS = -1;
const STATUS_TO_DAYS = 7;

/** The UK date (YYYY-MM-DD), a day number for comparing dates, and the UK hour. */
export function ukClock(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, dayNo: Date.UTC(+p.year!, +p.month! - 1, +p.day!) / DAY, hour: Number(p.hour) };
}

export async function organiserLiveEmails(
  db: PrismaClient,
  { now, w, scope, send, went, seasonJustOpened = false }: Ctx,
) {
  const season = w.year;
  if (now > w.closesAt) return 0;
  // groups open now: in the season's first week, all of them; otherwise ones
  // whose own launch date was in the last week (7 Nov)
  const opened: Prisma.GroupWhereInput = seasonJustOpened
    ? openNowWhere(w, now)
    : ownLaunchWithinWhere(w, LIVE_DAYS, now);
  const organisers = await db.membership.findMany({
    where: {
      role: "ADMIN",
      // teams are organised through their workplace
      group: { AND: [{ status: "ACTIVE", kind: { not: "TEAM" } }, opened] },
      user: { emailReminders: true, email: { not: null }, AND: [scope] },
      // joined in this Christmas (checked in, signed up, or started organising
      // this group since the season began): last year's organisers who
      // haven't come back hear nothing (owner, 26 Oct)
      OR: [{ user: engagedThisSeason(season) }, { joinedAt: { gte: seasonRange(season).gte } }],
    },
    select: {
      user: { select: { id: true, email: true } },
      group: { select: { id: true, name: true, kind: true, emailDomain: true, joinCode: true } },
    },
    orderBy: { joinedAt: "asc" },
  });
  if (organisers.length === 0) return 0;
  const had = await db.emailLog.findMany({
    where: { kind: "ORGANISER_LIVE", season, userId: { in: organisers.map((o) => o.user.id) }, ...counted },
    select: { userId: true, ref: true },
  });
  const done = new Set(had.map((l) => `${l.userId} ${l.ref}`));
  let sent = 0;
  let tried = 0;
  for (const { user, group } of organisers) {
    if (done.has(`${user.id} ${group.id}`)) continue;
    if (tried++ >= BATCH) break;
    const r = await send(
      db,
      { id: user.id, email: user.email! },
      "ORGANISER_LIVE",
      season,
      () => organiserLive(user.id, season, group, w.closesAt, WALL_MIN_THANKS),
      group.id,
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * The wishlist drive (owner, 14 Nov): from 15 November until a group opens
 * for gifting (its own date or the season's, by default the last Friday in
 * November), each organiser of a live or waiting group hears once that it's
 * time to gather wishlists, with the group's numbers and invite message.
 * Once per organiser per group per season (ref = group id).
 */
export async function organiserDriveEmails(db: PrismaClient, { now, w, scope, send, went }: Ctx) {
  const season = w.year;
  // from 15 Nov; after the season opens, only for groups with a later date
  if (now < driveStartsAt(season)) return 0;
  if (now >= w.opensAt && !(await anyLaterLaunch(db, w, now))) return 0;
  const organisers = await db.membership.findMany({
    where: {
      role: "ADMIN",
      group: { status: { in: ["ACTIVE", "PENDING"] }, kind: { not: "TEAM" } },
      user: { emailReminders: true, email: { not: null }, AND: [scope] },
      OR: [{ user: engagedThisSeason(season) }, { joinedAt: { gte: seasonRange(season).gte } }],
    },
    select: {
      user: { select: { id: true, email: true } },
      group: {
        select: {
          id: true,
          name: true,
          kind: true,
          emailDomain: true,
          joinCode: true,
          launchAt: true,
          launchSeason: true,
          parent: { select: { launchAt: true, launchSeason: true } },
        },
      },
    },
    orderBy: { joinedAt: "asc" },
  });
  // only groups still to open
  const due = organisers.filter((o) => launchOf(o.group, w) > now);
  if (due.length === 0) return 0;
  const had = await db.emailLog.findMany({
    where: { kind: "ORGANISER_DRIVE", season, userId: { in: due.map((o) => o.user.id) }, ...counted },
    select: { userId: true, ref: true },
  });
  const done = new Set(had.map((l) => `${l.userId} ${l.ref}`));
  let sent = 0;
  let tried = 0;
  for (const { user, group } of due) {
    if (done.has(`${user.id} ${group.id}`)) continue;
    if (tried++ >= BATCH) break;
    const [members, ready] = await Promise.all([
      db.membership.count({ where: { groupId: group.id } }),
      db.membership.count({ where: { groupId: group.id, user: { seasonCheckIns: { some: { season } } } } }),
    ]);
    const r = await send(
      db,
      { id: user.id, email: user.email! },
      "ORGANISER_DRIVE",
      season,
      () => organiserDrive(user.id, season, group, launchOf(group, w), { members, ready }),
      group.id,
    );
    if (went(r)) sent++;
  }
  return sent;
}

/** Any group with its own launch date still to come this season. */
async function anyLaterLaunch(db: PrismaClient, w: Ctx["w"], now: Date) {
  return !!(await db.group.findFirst({
    where: { launchSeason: w.year, launchAt: { gt: now } },
    select: { id: true },
  }));
}

export async function adminStatusEmails(db: PrismaClient, { now, w, scope, send, went }: Ctx) {
  const season = w.year;
  const clock = ukClock(now);
  const fromOpen = clock.dayNo - ukClock(w.opensAt).dayNo;
  if (fromOpen < STATUS_FROM_DAYS || fromOpen > STATUS_TO_DAYS || clock.hour < ADMIN_STATUS_HOUR) return 0;
  const admins = await db.user.findMany({
    where: {
      adminLevel: "SITE",
      emailReminders: true,
      email: { not: null },
      AND: [scope],
      emailLog: { none: { kind: "ADMIN_STATUS", season, ref: clock.date, ...counted } },
    },
    select: { id: true, email: true },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  if (admins.length === 0) return 0;
  // only worked out when a real address will get it (test addresses are never sent)
  const summary = admins.some((a) => !isTestAddress(a.email!)) ? await statusSummary(db, now) : null;
  let sent = 0;
  for (const a of admins) {
    const r = await send(
      db,
      { id: a.id, email: a.email! },
      "ADMIN_STATUS",
      season,
      () => adminStatus(a.id, season, now, summary ?? { attention: [], rows: [] }),
      clock.date,
    );
    if (went(r)) sent++;
  }
  return sent;
}

const n = (v: number) => v.toLocaleString("en-GB");
const hours = (h: number) => (h < 48 ? `${h} ${h === 1 ? "hour" : "hours"}` : `${Math.floor(h / 24)} days`);

/** Admin › Status as counts for the email: no names, no addresses. */
async function statusSummary(db: PrismaClient, now: Date): Promise<StatusSummary> {
  const s = await launchStatus(db, now);
  const people = Object.fromEntries(s.people.map((p) => [p.what, p]));
  const row = (what: string): [string, string] => {
    const p = people[what];
    return [what, p ? `${n(p.day)} (${n(p.week)} this week)` : "—"];
  };
  const sent = s.emails.reduce((t, e) => t + e.SENT, 0);
  return {
    attention: s.attention.map((a) => a.text),
    rows: [
      row("Finished profiles"),
      row("Checked in for Christmas"),
      row("Group joins"),
      [
        "Groups waiting for approval",
        s.groups.pending === 0
          ? "none"
          : `${n(s.groups.pending)}, longest ${hours(s.groups.oldestHours ?? 0)}${
              s.groups.tooLong ? ` (over ${PENDING_TOO_LONG_HOURS} hours)` : ""
            }`,
      ],
      [
        "Reminder emails sent",
        s.quiet.now
          ? `${n(sent)} (members' emails wait for ${String(s.quiet.until).padStart(2, "0")}:00, quiet hours)`
          : n(sent),
      ],
      ["Reminder emails failed", n(s.failed)],
      ["Daily email limit used", `${n(s.limit.used)} of ${n(s.limit.daily)}`],
      ["Wishlists picked up", n(s.lastDay.pickUps)],
      ["Gifts sent", n(s.lastDay.gifts)],
      ["Thank-yous", n(s.lastDay.thanks)],
    ],
  };
}

/** "Know another group?" (28 Nov): see the top of this file. */
export async function organiserReferralEmails(db: PrismaClient, { now, w, scope, send, went }: Ctx) {
  const season = w.year;
  // it says "gifting is open now": not before the season opens, even for a
  // group that opened early
  if (now < w.opensAt || now > w.closesAt) return 0;
  const organisers = await db.membership.findMany({
    where: {
      role: "ADMIN",
      group: {
        AND: [
          { status: "ACTIVE", kind: { not: "TEAM" } },
          // open for a couple of days already, so it doesn't land on top of "we're live"
          openNowWhere(w, new Date(now.getTime() - REFERRAL_AFTER_DAYS * DAY)),
        ],
      },
      user: {
        emailReminders: true,
        email: { not: null },
        AND: [scope],
        emailLog: { none: { kind: "ORGANISER_REFERRAL", season, ...counted } },
      },
      OR: [{ user: engagedThisSeason(season) }, { joinedAt: { gte: seasonRange(season).gte } }],
    },
    select: {
      user: { select: { id: true, email: true, firstName: true } },
      group: { select: { id: true, name: true } },
    },
    orderBy: { joinedAt: "asc" },
    take: BATCH * 3,
  });
  const seen = new Set<string>();
  let sent = 0;
  for (const { user, group } of organisers) {
    if (seen.has(user.id) || seen.size >= BATCH) continue;
    seen.add(user.id);
    const r = await send(db, { id: user.id, email: user.email! }, "ORGANISER_REFERRAL", season, () =>
      organiserReferral(user.id, season, user.firstName, group, w.closesAt),
    );
    if (went(r)) sent++;
  }
  return sent;
}

/**
 * "Fully gifted" (13 Dec): draft wording in docs/marketing/group-fully-gifted.md,
 * off until the owner approves it.
 */
export const GROUP_FULLY_GIFTED_APPROVED = false;
/** a group this small being "fully gifted" isn't news */
const FULLY_GIFTED_MIN_MEMBERS = 3;

/**
 * "Fully gifted" (13 Dec): when everyone taking part in an open group (at
 * least FULLY_GIFTED_MIN_MEMBERS people) has had a gift this Christmas, each
 * organiser hears once, with how many lists in other groups are still
 * waiting. Once per organiser per group per season (ref = group id).
 */
export async function groupFullyGiftedEmails(db: PrismaClient, { now, w, scope, send, went }: Ctx) {
  const season = w.year;
  if (now < w.opensAt || now > w.closesAt) return 0;
  const open: Prisma.GroupWhereInput = { AND: [{ status: "ACTIVE", kind: { not: "TEAM" } }, openNowWhere(w, now)] };
  const groups = await db.group.findMany({ where: open, select: { id: true, name: true } });
  const taking = (groupId: string): Prisma.UserWhereInput => ({
    profileCompleted: true,
    amazonWishlistUrl: { not: null },
    seasonCheckIns: { some: { season } },
    memberships: { some: { groupId } },
  });
  let sent = 0;
  let waitingElsewhere: number | null = null;
  for (const group of groups) {
    if (sent >= BATCH) break;
    const members = await db.user.count({ where: taking(group.id) });
    if (members < FULLY_GIFTED_MIN_MEMBERS) continue;
    const waiting = await db.user.count({ where: { AND: [ungifted(season), { memberships: { some: { groupId: group.id } } }] } });
    if (waiting > 0) continue;
    const organisers = await db.membership.findMany({
      where: {
        groupId: group.id,
        role: "ADMIN",
        user: {
          emailReminders: true,
          email: { not: null },
          AND: [scope],
          emailLog: { none: { kind: "GROUP_FULLY_GIFTED", season, ref: group.id, ...counted } },
        },
      },
      select: { user: { select: { id: true, email: true, firstName: true } } },
    });
    if (organisers.length === 0) continue;
    // lists with no gift yet in any other open group (worked out once per run)
    waitingElsewhere ??= await db.user.count({
      where: { AND: [ungifted(season), { memberships: { some: { group: open } } }] },
    });
    for (const { user } of organisers) {
      const r = await send(
        db,
        { id: user.id, email: user.email! },
        "GROUP_FULLY_GIFTED",
        season,
        () => groupFullyGifted(user.id, season, user.firstName, group, members, waitingElsewhere!),
        group.id,
      );
      if (went(r)) sent++;
    }
  }
  return sent;
}

/**
 * The error summary (5 Dec): each hour, site admins hear about the errors
 * the site logged in the hour before, if there were any. Counted in memory
 * (src/utils/betterstack-logger.ts), so it works when Better Stack doesn't;
 * errors from before a restart are lost. Not held by quiet hours. Once per
 * admin per hour (ref = the UTC hour).
 */
export async function errorDigestEmails(db: PrismaClient, { now, w, scope, send, went }: Ctx) {
  const hour = new Date(Math.floor(now.getTime() / 3600_000) * 3600_000 - 3600_000);
  const ref = hourKey(hour);
  const { total, top } = errorsInHour(ref);
  if (total === 0) return 0;
  const admins = await db.user.findMany({
    where: {
      adminLevel: "SITE",
      email: { not: null },
      AND: [scope],
      emailLog: { none: { kind: "ERROR_DIGEST", season: w.year, ref, ...counted } },
    },
    select: { id: true, email: true },
    orderBy: { id: "asc" },
    take: BATCH,
  });
  let sent = 0;
  for (const a of admins) {
    const r = await send(db, { id: a.id, email: a.email! }, "ERROR_DIGEST", w.year, () =>
      errorDigest(a.id, w.year, hour, total, top), ref);
    if (went(r)) sent++;
  }
  return sent;
}
