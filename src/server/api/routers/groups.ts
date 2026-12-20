import { TRPCError } from "@trpc/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";

import {
  createTRPCRouter,
  protectedProcedure,
  rateLimit,
  siteAdminProcedure,
} from "~/server/api/trpc";
import type { PrismaClient } from "@prisma/client";
import {
  fetchMyGuilds,
  getDiscordToken,
  isSnowflake,
  linkDiscordServer,
  type LinkedServer,
  manageable,
  serverColumns,
} from "~/server/discord";
import { discordSummary, discordSummarySelect } from "~/lib/discord-server";
import { claimWorkEmail } from "~/server/work-email";
import { launchInfo, organiserCanMove, setGroupLaunch } from "~/server/group-launch";
import { requireTeamAccess, runsWorkplace } from "~/server/teams";
import { checkedInMembers, currentSeason, listsReady, seasonWindow } from "~/server/season";
import { ukDateString, ukMidnight } from "~/lib/uk-date";
import { pastLastOrder } from "~/server/nobody-left-out";
import { affiliateFor, getAffiliateSettings } from "~/server/affiliate";
import {
  createOrgGroup,
  createTeam,
  findOrgGroup,
  getWorkplace,
  leaveWorkplace,
  setTeam,
  setWorkplace,
} from "~/server/groups";
import {
  findInvite,
  INVITE_KINDS,
  newJoinCode,
  normaliseJoinCode,
} from "~/server/invites";
import {
  emailDomain,
  isPublicEmailDomain,
} from "~/server/public-email-domains";
import {
  friendsStartedThisSeason,
  LARGE_FRIENDS_GROUP,
  largeFriendsGroupIds,
  MAX_FRIENDS_PER_SEASON,
  RECENT_FRIENDS_DAYS,
} from "~/server/friends-groups";

const HOUR = 60 * 60_000;
/** Most groups one person can start, of any kind, ever. */
const MAX_CREATED = 10;

const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "group";

const notFound = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "That invite code doesn't work. Check it with whoever sent it.",
  });

/**
 * Day 10: friends and community groups people start themselves and invite
 * others to with a link or code. New communities wait for a site admin's
 * approval (owner, 18 Oct) before they can be used for gifting; friends
 * groups go live straight away (owner, 6 Nov; see ~/server/friends-groups).
 */
/** The group, if this person organises it (or is a site admin); else throws. */
async function requireOrganiser(
  db: PrismaClient,
  groupId: string,
  userId: string,
) {
  const [group, m, me] = await Promise.all([
    db.group.findUnique({ where: { id: groupId } }),
    db.membership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { role: true },
    }),
    db.user.findUnique({ where: { id: userId }, select: { adminLevel: true } }),
  ]);
  if (!group || group.kind === "TEAM")
    throw new TRPCError({ code: "NOT_FOUND" });
  if (m?.role !== "ADMIN" && me?.adminLevel !== "SITE") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Organisers only" });
  }
  return group;
}

/** Throws unless this person organises this community group. */
async function requireCommunityOrganiser(
  db: PrismaClient,
  groupId: string,
  userId: string,
) {
  const m = await db.membership.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true, group: { select: { kind: true } } },
  });
  if (m?.role !== "ADMIN" || m.group.kind !== "COMMUNITY") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Community organisers only",
    });
  }
}

const workEmail = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid work email");

export const groupsRouter = createTRPCRouter({
  mine: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.membership.findMany({
      where: {
        userId: ctx.session.user.id,
        group: { kind: { in: [...INVITE_KINDS] } },
      },
      orderBy: { joinedAt: "desc" },
      select: {
        role: true,
        group: {
          select: {
            id: true,
            name: true,
            kind: true,
            status: true,
            joinCode: true,
            discordGuildId: true,
            launchAt: true,
            launchSeason: true,
            _count: { select: { memberships: true } },
          },
        },
      },
    });
    const settings = await getAffiliateSettings(ctx.db);
    const w = await seasonWindow(ctx.db);
    const now = new Date();
    return Promise.all(
      rows.map(async ({ role, group }) => ({
        id: group.id,
        name: group.name,
        kind: group.kind,
        status: group.status,
        role,
        members: group._count.memberships,
        /** this season's (19 Nov): members is everyone who ever joined */
        checkedIn: await checkedInMembers(ctx.db, group.id),
        season: w.year,
        // only organisers can see and share the code
        joinCode: role === "ADMIN" ? group.joinCode : null,
        discord: role === "ADMIN" ? { guildId: group.discordGuildId } : null,
        /** when gifting opens here (its own date or the season's), and whether it is now */
        ...(({ opensAt, open }) => ({ opensAt, open, opensLater: now < opensAt }))(launchInfo(group, w, now)),
        /** the wishlist drive (19 Nov): lists ready for when it opens; null once it's open */
        ready:
          group.status === "ACTIVE" && now < launchInfo(group, w, now).opensAt
            ? await listsReady(ctx.db, group.id)
            : null,
        /** wishlists here open from gift pages with affiliate links */
        affiliate: (await affiliateFor(ctx.db, group.id, undefined, settings)).enabled,
      })),
    );
  }),

  create: protectedProcedure
    // above the friends-per-season limit, so that limit's message is the one
    // people see; MAX_CREATED still caps the total
    .use(rateLimit("groups.create", 10, HOUR))
    .input(
      z.object({
        name: z.string().trim().min(2, "Give your group a name").max(60),
        kind: z.enum(INVITE_KINDS),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const created = await ctx.db.group.count({
        where: { createdById: userId },
      });
      if (created >= MAX_CREATED) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `You can start up to ${MAX_CREATED} groups.`,
        });
      }
      const friends = input.kind === "FRIENDS";
      if (
        friends &&
        (await friendsStartedThisSeason(ctx.db, userId)) >= MAX_FRIENDS_PER_SEASON
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `You've started ${MAX_FRIENDS_PER_SEASON} friends groups this Christmas, the most one person can. Invite people to one you already run instead.`,
        });
      }
      const group = await ctx.db.group.create({
        data: {
          kind: input.kind,
          name: input.name,
          slug: `${slugify(input.name)}-${randomBytes(3).toString("hex")}`,
          // friends groups are live at once; communities wait for approval
          status: friends ? "ACTIVE" : "PENDING",
          joinCode: newJoinCode(),
          createdById: userId,
          memberships: { create: { userId, role: "ADMIN" } },
        },
        select: { id: true, joinCode: true, status: true },
      });
      return group;
    }),

  join: protectedProcedure
    .use(rateLimit("groups.join", 20, HOUR))
    .input(z.object({ code: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const invite = await findInvite(input.code);
      if (!invite) throw notFound();
      // a community linked to a Discord server only takes its members
      // (joinViaDiscord checks), so its code alone isn't enough
      if (invite.discordGuildId) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "This group joins through Discord. Continue with Discord on its invite page.",
        });
      }
      await ctx.db.membership.upsert({
        where: {
          groupId_userId: { groupId: invite.id, userId: ctx.session.user.id },
        },
        update: {},
        create: { groupId: invite.id, userId: ctx.session.user.id },
      });
      return { id: invite.id, name: invite.name };
    }),

  /** Organisers: replace the code so old links stop working. */
  newCode: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const membership = await ctx.db.membership.findUnique({
        where: {
          groupId_userId: {
            groupId: input.groupId,
            userId: ctx.session.user.id,
          },
        },
        select: { role: true, group: { select: { kind: true } } },
      });
      if (
        membership?.role !== "ADMIN" ||
        !(INVITE_KINDS as readonly string[]).includes(membership.group.kind)
      ) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Organisers only" });
      }
      return ctx.db.group.update({
        where: { id: input.groupId },
        data: { joinCode: newJoinCode() },
        select: { id: true, joinCode: true },
      });
    }),

  leave: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const group = await ctx.db.group.findUnique({
        where: { id: input.groupId },
        select: {
          kind: true,
          memberships: { select: { userId: true, role: true } },
        },
      });
      const me = group?.memberships.find((m) => m.userId === userId);
      if (
        !group ||
        !me ||
        !(INVITE_KINDS as readonly string[]).includes(group.kind)
      ) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      const others = group.memberships.filter((m) => m.userId !== userId);
      if (me.role === "ADMIN" && others.length > 0 && !others.some((m) => m.role === "ADMIN")) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "You're the only organiser. Make someone else an organiser first.",
        });
      }
      await ctx.db.membership.delete({
        where: { groupId_userId: { groupId: input.groupId, userId } },
      });
      // Release the lists you held here, so others can pick them up
      await ctx.db.wishlistAssignment.updateMany({
        where: { assignedUserId: userId, groupId: input.groupId, isActive: true },
        data: { isActive: false },
      });
      if (others.length === 0) {
        // Last one out closes the group. It's never deleted, so its gift
        // pages and pick-up history survive (gift pages never expire).
        await ctx.db.group.update({
          where: { id: input.groupId },
          data: { status: "DISABLED" },
        });
        return { deleted: true };
      }
      return { deleted: false };
    }),

  /**
   * Day 12: your organisation (work email, team, status) and its teams, for
   * the "Your workplace" card. Null if you're not in one.
   */
  myOrganisation: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const { org, team } = await getWorkplace(ctx.db, userId);
    if (!org) return null;
    const now = new Date();
    const [user, teams, launch, w] = await Promise.all([
      ctx.db.user.findUnique({ where: { id: userId }, select: { workEmail: true } }),
      ctx.db.group.findMany({
        where: { kind: "TEAM", parentId: org.group.id },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      ctx.db.group.findUnique({ where: { id: org.group.id }, select: { launchAt: true, launchSeason: true } }),
      seasonWindow(ctx.db),
    ]);
    const opensAt = launch ? launchInfo({ ...launch, kind: "ORG" }, w, now).opensAt : w.opensAt;
    return {
      id: org.group.id,
      name: org.group.name,
      status: org.group.status,
      workEmail: user?.workEmail ?? null,
      teamId: team?.group.id ?? null,
      teams,
      isOrganiser: org.role === "ADMIN",
      /** leads their team (7 Nov): a link to its page */
      teamLead: team?.role === "ADMIN",
      affiliate: (await affiliateFor(ctx.db, org.group.id)).enabled,
      /** the wishlist drive (19 Nov): when it opens, and lists ready by then; null once open */
      opensAt,
      ready: org.group.status === "ACTIVE" && now < opensAt ? await listsReady(ctx.db, org.group.id) : null,
    };
  }),

  /**
   * Join your organisation with your work email (on trust, plus its join code
   * when it has one). Expected outcomes come back as a result, not an error,
   * so the page can offer the next step.
   */
  joinOrganisation: protectedProcedure
    .use(rateLimit("groups.joinOrganisation", 20, HOUR))
    .input(
      z.object({
        workEmail,
        joinCode: z.string().max(200).optional(),
        /** from a team lead's invite link: join straight into that team (7 Nov) */
        teamId: z.string().max(40).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const domain = emailDomain(input.workEmail);
      if (isPublicEmailDomain(domain))
        return { result: "publicDomain" as const, domain };
      const org = await findOrgGroup(ctx.db, domain);
      if (!org) return { result: "noOrganisation" as const, domain };
      if (org.status === "DISABLED")
        return { result: "closed" as const, domain, name: org.name };

      const already = await ctx.db.membership.findUnique({
        where: { groupId_userId: { groupId: org.id, userId } },
        select: { id: true },
      });
      if (org.joinCode && !already) {
        const given = normaliseJoinCode(input.joinCode ?? "");
        if (given !== org.joinCode) {
          return {
            result: given ? ("wrongCode" as const) : ("needsCode" as const),
            domain,
            name: org.name,
          };
        }
      }
      // a returning member's work email may still be on last year's account
      const carried = await claimWorkEmail(ctx.db, input.workEmail, userId);

      await ctx.db.user.update({
        where: { id: userId },
        data: { workEmail: input.workEmail },
      });
      await setWorkplace(ctx.db, userId, org.id, carried?.role);
      if (!input.teamId && carried?.teamId) {
        await setTeam(ctx.db, userId, org.id, carried.teamId);
      }
      if (input.teamId) {
        const team = await ctx.db.group.findUnique({
          where: { id: input.teamId },
          select: { kind: true, parentId: true },
        });
        if (team?.kind === "TEAM" && team.parentId === org.id) {
          await setTeam(ctx.db, userId, org.id, input.teamId);
        }
      }
      return {
        result: "joined" as const,
        domain,
        name: org.name,
        status: org.status,
      };
    }),

  /**
   * Start an organisation for your work email's domain. Personal email
   * providers can't; new organisations wait for a site admin (owner, 18 Oct).
   */
  startOrganisation: protectedProcedure
    .use(rateLimit("groups.startOrganisation", 3, HOUR))
    .input(
      z.object({
        workEmail,
        description: z.string().trim().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const domain = emailDomain(input.workEmail);
      if (isPublicEmailDomain(domain)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "Personal email addresses can't start an organisation. Start a community or friends group instead.",
        });
      }
      if (await findOrgGroup(ctx.db, domain)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${domain} is already on Random Acts of Santa. Join it with your work email instead.`,
        });
      }
      await claimWorkEmail(ctx.db, input.workEmail, userId);

      const org = await createOrgGroup(ctx.db, domain, {
        status: "PENDING",
        createdById: userId,
      });
      if (input.description) {
        await ctx.db.group.update({
          where: { id: org.id },
          data: { description: input.description },
        });
      }
      await ctx.db.user.update({
        where: { id: userId },
        data: { workEmail: input.workEmail },
      });
      // the founder organises it
      await setWorkplace(ctx.db, userId, org.id, "ADMIN");
      return { domain, status: "PENDING" as const };
    }),

  /** Choose (or clear) your team within your organisation. */
  setMyTeam: protectedProcedure
    .input(z.object({ teamId: z.string().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const { org } = await getWorkplace(ctx.db, userId);
      if (!org) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Join your organisation first.",
        });
      }
      if (input.teamId) {
        const team = await ctx.db.group.findUnique({
          where: { id: input.teamId },
          select: { kind: true, parentId: true },
        });
        if (team?.kind !== "TEAM" || team.parentId !== org.group.id) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That team isn't in your organisation.",
          });
        }
      }
      await setTeam(ctx.db, userId, org.group.id, input.teamId);
      return { ok: true };
    }),

  /** Leave your organisation (e.g. wrong work email). Your account stays. */
  leaveOrganisation: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    await ctx.db.user.update({
      where: { id: userId },
      data: { workEmail: null },
    });
    await ctx.db.wishlistAssignment.updateMany({
      where: { assignedUserId: userId, isActive: true, groupId: null },
      data: { isActive: false },
    });
    await leaveWorkplace(ctx.db, userId);
    return { ok: true };
  }),

  /**
   * Organisers of a community group: the Discord servers they can link (ones
   * they own or manage), and the one currently linked. { needsDiscord } when
   * Discord isn't connected yet. (Day 16: replaces pasting ids.)
   */
  discordServers: protectedProcedure
    .use(rateLimit("groups.discordServers", 30, HOUR))
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await requireCommunityOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      const token = await getDiscordToken(ctx.session.user.id);
      const guilds = token ? await fetchMyGuilds(token) : null;
      if (!guilds) return { needsDiscord: true as const, servers: [] };
      const servers = manageable(guilds);
      // keep what site admins see about the linked server current (and fill
      // it in for servers linked before it was recorded)
      const group = await ctx.db.group.findUnique({
        where: { id: input.groupId },
        select: { discordGuildId: true },
      });
      const linked = servers.find((g) => g.id === group?.discordGuildId);
      if (linked) {
        await ctx.db.group.update({
          where: { id: input.groupId },
          data: serverColumns(linked),
        });
      }
      return { needsDiscord: false as const, servers };
    }),

  /**
   * Link (or unlink) a community group to a Discord server the organiser
   * manages, checked with Discord. Anyone in a linked server can join; no
   * role requirement (owner, 20 Oct). Linking a community that's waiting
   * for approval puts it live (owner, 6 Nov).
   */
  setDiscordLink: protectedProcedure
    .input(
      z.object({ groupId: z.string(), guildId: z.string().trim().nullable() }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireCommunityOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      const guildId = input.guildId ?? null;
      let server: LinkedServer | null = null;
      if (guildId) {
        if (!isSnowflake(guildId)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That isn't a Discord server.",
          });
        }
        const token = await getDiscordToken(ctx.session.user.id);
        const guilds = token ? await fetchMyGuilds(token) : null;
        if (!guilds) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Connect Discord first.",
          });
        }
        const mine = manageable(guilds).find((g) => g.id === guildId);
        if (!mine) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You can only link a Discord server you own or manage.",
          });
        }
        const taken = await ctx.db.group.findUnique({
          where: { discordGuildId: guildId },
          select: { id: true },
        });
        if (taken && taken.id !== input.groupId) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "That Discord server is already linked to another group.",
          });
        }
        server = mine;
      }
      return linkDiscordServer(ctx.db, input.groupId, server);
    }),

  /**
   * Community groups linked to Discord servers you're in. Returns
   * { needsDiscord } when you haven't connected Discord.
   */
  discordMatches: protectedProcedure
    .use(rateLimit("groups.discordMatches", 30, HOUR))
    .mutation(async ({ ctx }) => {
      const userId = ctx.session.user.id;
      const token = await getDiscordToken(userId);
      const guilds = token ? await fetchMyGuilds(token) : null;
      if (!guilds) return { needsDiscord: true as const, groups: [] };
      const groups = await ctx.db.group.findMany({
        where: {
          kind: "COMMUNITY",
          status: { not: "DISABLED" },
          discordGuildId: { in: guilds.map((g) => g.id) },
        },
        select: {
          id: true,
          name: true,
          status: true,
          discordGuildId: true,
          memberships: { where: { userId }, select: { id: true } },
          _count: { select: { memberships: true } },
        },
      });
      return {
        needsDiscord: false as const,
        groups: groups.map((g) => ({
          id: g.id,
          name: g.name,
          status: g.status,
          members: g._count.memberships,
          server: guilds.find((x) => x.id === g.discordGuildId)?.name ?? "",
          alreadyMember: g.memberships.length > 0,
        })),
      };
    }),

  /** Join a community group because you're in its Discord server (re-checked). */
  joinViaDiscord: protectedProcedure
    .use(rateLimit("groups.joinViaDiscord", 20, HOUR))
    .input(z.object({ groupId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const group = await ctx.db.group.findUnique({
        where: { id: input.groupId },
        select: {
          id: true,
          name: true,
          kind: true,
          status: true,
          discordGuildId: true,
        },
      });
      if (
        !group?.discordGuildId ||
        group.kind !== "COMMUNITY" ||
        group.status === "DISABLED"
      ) {
        throw new TRPCError({ code: "NOT_FOUND" });
      }
      const token = await getDiscordToken(userId);
      const guilds = token ? await fetchMyGuilds(token) : null;
      if (!guilds) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Connect Discord first.",
        });
      }
      if (!guilds.some((g) => g.id === group.discordGuildId)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You're not in that Discord server.",
        });
      }
      await ctx.db.membership.upsert({
        where: { groupId_userId: { groupId: group.id, userId } },
        update: {},
        create: { groupId: group.id, userId },
      });
      return { id: group.id, name: group.name };
    }),

  /**
   * Day 16, organiser console: everything an organiser needs for one group.
   * Organisers of the group (or site admins) only.
   */
  manage: protectedProcedure
    .input(z.object({ groupId: z.string() }))
    .query(async ({ ctx, input }) => {
      const group = await requireOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      const viewer = await ctx.db.user.findUnique({
        where: { id: ctx.session.user.id },
        select: { adminLevel: true },
      });
      // Only workplaces show emails (owner: friends groups 26 Oct, Discord
      // communities 27 Oct). Anyone can start a friends or community group
      // and share its link, so it mustn't be a way to collect addresses.
      const site = viewer?.adminLevel === "SITE";
      const showEmails = site || (group.status === "ACTIVE" && group.kind === "ORG");
      const members = await ctx.db.membership.findMany({
        where: { groupId: group.id },
        orderBy: { joinedAt: "desc" },
        select: {
          role: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              firstName: true,
              lastName: true,
              email: true,
              workEmail: true,
              amazonWishlistUrl: true,
            },
          },
        },
      });
      const firstTwoDays = new Date(group.createdAt.getTime() + 48 * 3600_000);
      const teams =
        group.kind === "ORG"
          ? await ctx.db.group.findMany({
              where: { kind: "TEAM", parentId: group.id },
              orderBy: { name: "asc" },
              select: {
                id: true,
                name: true,
                _count: { select: { memberships: true } },
                memberships: {
                  where: { role: "ADMIN" },
                  select: { user: { select: { name: true, firstName: true, lastName: true } } },
                },
              },
            })
          : [];
      const picked = await ctx.db.wishlistAssignment.count({
        where: { groupId: group.id },
      });
      const gifted = await ctx.db.purchase.count({
        where: { wishlistAssignment: { groupId: group.id } },
      });
      // launch morning (owner, 10 Nov): today's numbers, UK day, for the
      // console's live "Today" line. A workplace's pick-ups have no group, so
      // they're counted by its members as Santas.
      const dayStart = ukMidnight(ukDateString(new Date()))!;
      const memberIds = members.map((m) => m.user.id);
      const season = currentSeason();
      const ofThisGroup =
        group.kind === "ORG"
          ? { assignedUserId: { in: memberIds }, season }
          : { groupId: group.id };
      const sw = await seasonWindow(ctx.db);
      // 20 Dec: members still waiting who welcome a gift after Christmas
      // (16 Dec), counted only once the last-order date has passed
      const stillWaitingWhere = {
        id: { in: memberIds },
        profileCompleted: true,
        amazonWishlistUrl: { not: null },
        seasonCheckIns: { some: { season } },
        ownedWishlist: { none: { season, purchases: { isNot: null } } },
      };
      const [checkedInCount, pickedToday, giftedToday, waiting, lateWelcome] = await Promise.all([
        ctx.db.seasonCheckIn.count({ where: { season, userId: { in: memberIds } } }),
        ctx.db.wishlistAssignment.count({ where: { ...ofThisGroup, assignedAt: { gte: dayStart } } }),
        ctx.db.purchase.count({
          where: { purchasedAt: { gte: dayStart }, wishlistAssignment: ofThisGroup },
        }),
        // 1 Dec: members taking part this Christmas whose list hasn't had a
        // gift yet (from anyone, in any group): the organiser can nudge
        ctx.db.user.count({ where: stillWaitingWhere }),
        pastLastOrder(sw.lastOrderAt)
          ? ctx.db.user.count({ where: { ...stillWaitingWhere, lateGiftsSeason: season } })
          : Promise.resolve(null),
      ]);
      return {
        id: group.id,
        name: group.name,
        kind: group.kind,
        status: group.status,
        emailDomain: group.emailDomain,
        joinCode: group.joinCode,
        discordGuildId: group.discordGuildId,
        createdAt: group.createdAt,
        launch: await (async () => {
          const info = launchInfo(group, sw);
          // organisers: until it opens, or while nothing's been picked up in it
          return { ...info, movable: await organiserCanMove(ctx.db, group.id, info.opensAt, sw.year) };
        })(),
        /** site admins can set any date; organisers until the first pick-up */
        siteAdmin: site,
        stats: {
          members: members.length,
          checkedIn: checkedInCount,
          /** taking part this Christmas, no gift yet (1 Dec) */
          waiting,
          /** of those, happy to get a gift after Christmas; null until the
           * day after the last-order date (20 Dec) */
          lateWelcome,
          today: {
            joined: members.filter((m) => m.joinedAt >= dayStart).length,
            picked: pickedToday,
            gifted: giftedToday,
          },
          joinedFirst48h: members.filter((m) => m.joinedAt <= firstTwoDays)
            .length,
          joinedLast7d: members.filter(
            (m) => m.joinedAt.getTime() > Date.now() - 7 * 24 * 3600_000,
          ).length,
          picked,
          gifted,
        },
        teams: teams.map((t) => ({
          id: t.id,
          name: t.name,
          members: t._count.memberships,
          leads: t.memberships.map(({ user: u }) =>
            [u.firstName, u.lastName].filter(Boolean).join(" ") || (u.name ?? "Unnamed"),
          ),
        })),
        members: members.map((m) => {
          const full = [m.user.firstName, m.user.lastName]
            .filter(Boolean)
            .join(" ");
          return {
            userId: m.user.id,
            name: full !== "" ? full : (m.user.name ?? "Unnamed"),
            // hidden until a site admin approves the group (owner, 20 Oct):
            // anyone can start one, including for a domain they don't own
            email: !showEmails
              ? null
              : group.kind === "ORG"
                ? (m.user.workEmail ?? m.user.email)
                : m.user.email,
            role: m.role,
            joinedAt: m.joinedAt,
            hasWishlist: !!m.user.amazonWishlistUrl,
          };
        }),
      };
    }),

  /**
   * Organisers (and site admins): this group's own gifting launch date, a UK
   * day, or null to follow the season's (7 Nov). See ~/server/group-launch.
   */
  setLaunchDate: protectedProcedure
    .use(rateLimit("groups.setLaunchDate", 30, HOUR))
    .input(
      z.object({
        groupId: z.string(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date").nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireOrganiser(ctx.db, input.groupId, ctx.session.user.id);
      const me = await ctx.db.user.findUnique({
        where: { id: ctx.session.user.id },
        select: { adminLevel: true },
      });
      return setGroupLaunch(ctx.db, await seasonWindow(ctx.db), input.groupId, input.date, {
        by: me?.adminLevel === "SITE" ? "SITE" : "ORGANISER",
      });
    }),

  /** Organisers (and site admins): make a member an organiser, or not. */
  setMemberRole: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        userId: z.string(),
        role: z.enum(["MEMBER", "ADMIN"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const group = await requireOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      // workplaces too (owner, 7 Nov): their organisers, or a site admin,
      // can make a colleague an organiser
      const target = await ctx.db.membership.findUnique({
        where: { groupId_userId: { groupId: group.id, userId: input.userId } },
        select: { id: true },
      });
      if (!target) throw new TRPCError({ code: "NOT_FOUND" });
      if (input.role === "MEMBER") {
        const admins = await ctx.db.membership.count({
          where: {
            groupId: group.id,
            role: "ADMIN",
            userId: { not: input.userId },
          },
        });
        if (admins === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A group needs at least one organiser.",
          });
        }
      }
      await ctx.db.membership.update({
        where: { groupId_userId: { groupId: group.id, userId: input.userId } },
        data: { role: input.role },
      });
      return { ok: true };
    }),

  /**
   * Remove someone from the group. For a workplace this takes them out of
   * the organisation (their account stays), as on the Day 11 screen.
   */
  removeMember: protectedProcedure
    .input(z.object({ groupId: z.string(), userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const group = await requireOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      if (input.userId === ctx.session.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Use Leave to remove yourself.",
        });
      }
      const target = await ctx.db.membership.findUnique({
        where: { groupId_userId: { groupId: group.id, userId: input.userId } },
        select: { role: true },
      });
      if (!target) throw new TRPCError({ code: "NOT_FOUND" });
      if (group.kind === "ORG") {
        const me = await ctx.db.user.findUnique({
          where: { id: ctx.session.user.id },
          select: { adminLevel: true },
        });
        if (target.role === "ADMIN" && me?.adminLevel !== "SITE") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Only site admins can remove an organiser.",
          });
        }
        await ctx.db.wishlistAssignment.updateMany({
          where: {
            assignedUserId: input.userId,
            isActive: true,
            groupId: null,
          },
          data: { isActive: false },
        });
        // Only this workplace and its teams (legacy data can leave someone
        // in a second one, which they keep)
        await ctx.db.membership.deleteMany({
          where: {
            userId: input.userId,
            OR: [{ groupId: group.id }, { group: { parentId: group.id } }],
          },
        });
      } else {
        await ctx.db.membership.delete({
          where: {
            groupId_userId: { groupId: group.id, userId: input.userId },
          },
        });
        await ctx.db.wishlistAssignment.updateMany({
          where: {
            assignedUserId: input.userId,
            isActive: true,
            groupId: group.id,
          },
          data: { isActive: false },
        });
      }
      return { ok: true };
    }),

  /**
   * A team's page (owner, 7 Nov), for its leads, its workplace's organisers
   * and site admins: members, this season's numbers and the invite kit.
   */
  team: protectedProcedure
    .input(z.object({ teamId: z.string() }))
    .query(async ({ ctx, input }) => {
      const access = await requireTeamAccess(ctx.db, input.teamId, ctx.session.user.id);
      const { team } = access;
      const members = await ctx.db.membership.findMany({
        where: { groupId: team.id },
        orderBy: { joinedAt: "desc" },
        select: {
          role: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              firstName: true,
              lastName: true,
              email: true,
              workEmail: true,
              amazonWishlistUrl: true,
            },
          },
        },
      });
      const ids = members.map((m) => m.user.id);
      const season = currentSeason();
      const [picked, gifted] = await Promise.all([
        ctx.db.wishlistAssignment.count({ where: { assignedUserId: { in: ids }, season } }),
        ctx.db.wishlistAssignment.count({
          where: { assignedUserId: { in: ids }, season, purchases: { isNot: null } },
        }),
      ]);
      // as on the workplace's console: work emails once it's approved
      const showEmails = access.siteAdmin || team.parent.status === "ACTIVE";
      return {
        id: team.id,
        name: team.name,
        workplace: team.parent,
        viewer: { siteAdmin: access.siteAdmin, organiser: access.organiser, lead: access.lead },
        stats: { members: members.length, picked, gifted },
        members: members.map((m) => {
          const full = [m.user.firstName, m.user.lastName].filter(Boolean).join(" ");
          return {
            userId: m.user.id,
            name: full !== "" ? full : (m.user.name ?? "Unnamed"),
            email: showEmails ? (m.user.workEmail ?? m.user.email) : null,
            lead: m.role === "ADMIN",
            joinedAt: m.joinedAt,
            hasWishlist: !!m.user.amazonWishlistUrl,
            you: m.user.id === ctx.session.user.id,
          };
        }),
      };
    }),

  /**
   * Make a team member a lead, or not. Leads can add a co-lead and step down
   * themselves; workplace organisers and site admins can do either for anyone.
   */
  setTeamLead: protectedProcedure
    .input(z.object({ teamId: z.string(), userId: z.string(), lead: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const access = await requireTeamAccess(ctx.db, input.teamId, ctx.session.user.id);
      const target = await ctx.db.membership.findUnique({
        where: { groupId_userId: { groupId: input.teamId, userId: input.userId } },
        select: { id: true },
      });
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "They aren't in this team." });
      if (!input.lead && !runsWorkplace(access) && input.userId !== ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only a workplace organiser can take someone else off as lead.",
        });
      }
      await ctx.db.membership.update({
        where: { groupId_userId: { groupId: input.teamId, userId: input.userId } },
        data: { role: input.lead ? "ADMIN" : "MEMBER" },
      });
      return { ok: true };
    }),

  /** Move someone out of the team (they stay in the workplace). */
  removeFromTeam: protectedProcedure
    .input(z.object({ teamId: z.string(), userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const access = await requireTeamAccess(ctx.db, input.teamId, ctx.session.user.id);
      const target = await ctx.db.membership.findUnique({
        where: { groupId_userId: { groupId: input.teamId, userId: input.userId } },
        select: { role: true },
      });
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "They aren't in this team." });
      if (target.role === "ADMIN" && !runsWorkplace(access) && input.userId !== ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only a workplace organiser can move another lead out of the team.",
        });
      }
      await setTeam(ctx.db, input.userId, access.team.parent.id, null);
      return { ok: true };
    }),

  /** Rename a team (its leads, workplace organisers, site admins). */
  renameTeam: protectedProcedure
    .input(z.object({ teamId: z.string(), name: z.string().trim().min(1, "Give the team a name").max(100) }))
    .mutation(async ({ ctx, input }) => {
      const access = await requireTeamAccess(ctx.db, input.teamId, ctx.session.user.id);
      const clash = await ctx.db.group.findFirst({
        where: { kind: "TEAM", parentId: access.team.parent.id, name: input.name, id: { not: input.teamId } },
        select: { id: true },
      });
      if (clash) throw new TRPCError({ code: "CONFLICT", message: "There's already a team with that name." });
      return ctx.db.group.update({
        where: { id: input.teamId },
        data: { name: input.name },
        select: { id: true, name: true },
      });
    }),

  /** Workplace organisers (and site admins): add a team. */
  addTeam: protectedProcedure
    .input(
      z.object({
        groupId: z.string(),
        name: z.string().trim().min(1, "Give the team a name").max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const group = await requireOrganiser(ctx.db, input.groupId, ctx.session.user.id);
      if (group.kind !== "ORG") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only workplaces have teams." });
      }
      const clash = await ctx.db.group.findFirst({
        where: { kind: "TEAM", parentId: group.id, name: input.name },
        select: { id: true },
      });
      if (clash) {
        throw new TRPCError({ code: "CONFLICT", message: "There's already a team with that name." });
      }
      const team = await createTeam(ctx.db, group, input.name);
      return { id: team.id, name: team.name };
    }),

  /** Friends/community organisers: rename the group. */
  rename: protectedProcedure
    .input(
      z.object({ groupId: z.string(), name: z.string().trim().min(2).max(60) }),
    )
    .mutation(async ({ ctx, input }) => {
      const group = await requireOrganiser(
        ctx.db,
        input.groupId,
        ctx.session.user.id,
      );
      if (!(INVITE_KINDS as readonly string[]).includes(group.kind)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Workplaces are named after their domain.",
        });
      }
      return ctx.db.group.update({
        where: { id: group.id },
        data: { name: input.name },
        select: { id: true, name: true },
      });
    }),

  /** Site admins: groups and organisations by status, newest first. */
  forReview: siteAdminProcedure
    .input(z.object({ status: z.enum(["PENDING", "ACTIVE", "DISABLED"]) }))
    .query(async ({ ctx, input }) => {
      const groups = await ctx.db.group.findMany({
        where: { status: input.status, kind: { in: ["ORG", ...INVITE_KINDS] } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          name: true,
          kind: true,
          status: true,
          emailDomain: true,
          ...discordSummarySelect,
          createdAt: true,
          createdBy: { select: { name: true, email: true } },
          _count: { select: { memberships: true } },
        },
      });
      return groups.map((g) => ({
        id: g.id,
        name: g.name,
        kind: g.kind,
        status: g.status,
        emailDomain: g.emailDomain,
        createdAt: g.createdAt,
        createdBy: g.createdBy,
        members: g._count.memberships,
        discord: discordSummary(g),
      }));
    }),

  /**
   * Site admins: groups to keep an eye on, since they skip approval.
   * `large`: live friends groups past the size for friends and family;
   * `recent`: the other live friends groups started in the last few days;
   * `discord`: live communities linked to a Discord server in that time.
   */
  friendsToCheck: siteAdminProcedure.query(async ({ ctx }) => {
    const since = new Date(Date.now() - RECENT_FRIENDS_DAYS * 24 * HOUR);
    const largeIds = await largeFriendsGroupIds(ctx.db);
    const select = {
      id: true,
      name: true,
      status: true,
      createdAt: true,
      createdBy: { select: { name: true, email: true } },
      _count: { select: { memberships: true } },
    } as const;
    const [large, recent, discord] = await Promise.all([
      largeIds.length
        ? ctx.db.group.findMany({ where: { id: { in: largeIds } }, take: 100, select })
        : Promise.resolve([]),
      ctx.db.group.findMany({
        where: {
          kind: "FRIENDS",
          status: "ACTIVE",
          createdAt: { gte: since },
          id: { notIn: largeIds },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select,
      }),
      ctx.db.group.findMany({
        where: { kind: "COMMUNITY", status: "ACTIVE", discordLinkedAt: { gte: since } },
        orderBy: { discordLinkedAt: "desc" },
        take: 100,
        select: { ...select, ...discordSummarySelect },
      }),
    ]);
    const shape = ({ _count, ...g }: (typeof recent)[number]) => ({
      ...g,
      members: _count.memberships,
    });
    return {
      over: LARGE_FRIENDS_GROUP,
      days: RECENT_FRIENDS_DAYS,
      // biggest first
      large: large.map(shape).sort((a, b) => b.members - a.members),
      recent: recent.map(shape),
      discord: discord.map((g) => ({
        id: g.id,
        name: g.name,
        createdAt: g.createdAt,
        createdBy: g.createdBy,
        members: g._count.memberships,
        server: discordSummary(g)!,
      })),
    };
  }),

  /** Site admins: approve (ACTIVE), close (DISABLED) or re-queue a group. */
  setStatus: siteAdminProcedure
    .input(
      z.object({
        groupId: z.string(),
        status: z.enum(["PENDING", "ACTIVE", "DISABLED"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const group = await ctx.db.group.update({
        where: { id: input.groupId },
        data: { status: input.status },
        select: { id: true, status: true },
      });
      return { id: group.id, status: group.status };
    }),

  /** Organisers: their organisations and each one's join code (if any). */
  myOrgs: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.membership.findMany({
      where: {
        userId: ctx.session.user.id,
        role: "ADMIN",
        group: { kind: "ORG" },
      },
      select: {
        group: {
          select: { id: true, name: true, status: true, joinCode: true },
        },
      },
    });
    return rows.map((r) => r.group);
  }),

  /** Organisers: require a join code for the organisation, change it, or drop it. */
  setOrgCode: protectedProcedure
    .input(z.object({ groupId: z.string(), enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const m = await ctx.db.membership.findUnique({
        where: {
          groupId_userId: {
            groupId: input.groupId,
            userId: ctx.session.user.id,
          },
        },
        select: { role: true, group: { select: { kind: true } } },
      });
      if (m?.role !== "ADMIN" || m.group.kind !== "ORG") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Organisers only" });
      }
      return ctx.db.group.update({
        where: { id: input.groupId },
        data: { joinCode: input.enabled ? newJoinCode() : null },
        select: { id: true, joinCode: true },
      });
    }),
});
