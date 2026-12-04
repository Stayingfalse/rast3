import { TRPCError } from "@trpc/server";
import sharp from "sharp";
import { z } from "zod";
import { db } from "~/server/db";
import { markArrived } from "~/server/gifts";
import { getMemberships, groupFeed, inGroup } from "~/server/scope";
import {
  checkAdminPermissions,
  feedGroupIds,
  kudosModeration,
  inAnyGroup,
} from "~/server/utils/admin-permissions";
import { deleteFromE2, uploadToE2 } from "~/server/utils/e2-upload";
import { createChildLogger } from "~/utils/logger";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
  rateLimit,
} from "../trpc";

const logger = createChildLogger('kudos');

/** Members of the group (and site admins) only; returns the group id. */
async function requireGroupFeed(userId: string | undefined, groupId: string | undefined) {
  if (!userId || !groupId) throw new TRPCError({ code: "NOT_FOUND" });
  const [membership, me] = await Promise.all([
    db.membership.findUnique({
      where: { groupId_userId: { groupId, userId } },
      select: { group: { select: { kind: true } } },
    }),
    db.user.findUnique({ where: { id: userId }, select: { adminLevel: true } }),
  ]);
  const group =
    membership?.group ??
    (me?.adminLevel === "SITE"
      ? await db.group.findUnique({ where: { id: groupId }, select: { kind: true } })
      : null);
  if (group?.kind !== "FRIENDS" && group?.kind !== "COMMUNITY") {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return groupId;
}

export const kudosRouter = createTRPCRouter({
  createKudos: protectedProcedure
    .use(rateLimit("kudos.create", 20, 60 * 60_000))
    .input(
      z.object({
        message: z.string().min(1).max(500),
        purchaseId: z.string().optional(),
        // base64 strings; the form compresses each photo to about 0.5 MB
        images: z.array(z.string().max(3_000_000)).max(5),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // A thank-you can only be tied to a gift you received
      if (input.purchaseId) {
        const purchase = await db.purchase.findUnique({
          where: { id: input.purchaseId },
          select: { wishlistAssignment: { select: { wishlistOwnerId: true } } },
        });
        if (purchase?.wishlistAssignment.wishlistOwnerId !== ctx.session.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "That isn't a gift you received." });
        }
      }
      // Optimize and upload images to iDrive E2. A photo that can't be saved
      // (3 Dec: the storage account was full and refused every upload, so
      // thank-yous failed and members tried five times) never stops the
      // thank-you itself: it's posted without that photo, and we say so.
      const imageUrls: string[] = [];
      let photosSkipped = 0;
      for (const img of input.images) {
        try {
          const buffer = Buffer.from(img, "base64");
          const optimized = await sharp(buffer)
            .resize({ width: 1200, withoutEnlargement: true })
            .jpeg({ quality: 80 })
            .toBuffer();
          imageUrls.push(await uploadToE2(optimized, "image/jpeg"));
        } catch (error) {
          photosSkipped++;
          logger.error(
            { error: error instanceof Error ? error.message : String(error), errorType: "photo_upload_failed" },
            "Thank-you photo couldn't be saved; posting without it",
          );
        }
      }
      // Save Kudos post
      const kudos = await db.kudos.create({
        data: {
          userId: ctx.session.user.id,
          purchaseId: input.purchaseId,
          message: input.message,
          images: JSON.stringify(imageUrls),
        },
      });
      // a thank-you for a gift says it arrived (Day 26)
      if (input.purchaseId) await markArrived(db, input.purchaseId);
      return { ...kudos, photosSkipped };
    }),
  getFeed: publicProcedure
    .input(
      z.object({
        scope: z.enum(["team", "workplace", "site", "group"]),
        /** scope "group": a friends or community group you're in */
        groupId: z.string().optional(),
        limit: z.number().min(1).max(50).default(20),
        cursor: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // Check if current user has admin permissions
      let currentUser = null;
      let userPermissions = null;

      if (ctx.session?.user?.id) {
        currentUser = await db.user.findUnique({
          where: { id: ctx.session.user.id },
          select: { id: true },
        });

        userPermissions = await checkAdminPermissions(ctx.session.user.id);
      } // Build the where clause step by step
      let whereClause: Record<string, unknown> = {};

      // Step 1: Apply scope filtering (team/workplace/site)
      let scopeFilter: Record<string, unknown> = {};
      // Team and organisation feeds go by group membership (Day 9)
      const mine = currentUser
        ? await getMemberships(db, currentUser.id)
        : null;
      if (input.scope === "team" && mine?.team) {
        scopeFilter = { user: inGroup(mine.team.id) };
      } else if (input.scope === "workplace" && mine?.org) {
        scopeFilter = { user: inGroup(mine.org.id) };
      } else if (input.scope === "group") {
        const groupId = await requireGroupFeed(ctx.session?.user?.id, input.groupId);
        scopeFilter = groupFeed(groupId);
      }
      // friends/community organisers (7 Nov): the groups whose gift thank-yous
      // they can hide, and in their own group's feed the ones they've hidden
      const ownFeeds = currentUser ? await feedGroupIds(currentUser.id) : [];
      const ownFeed = input.scope === "group" && input.groupId && ownFeeds.includes(input.groupId) ? input.groupId : null;
      // For "site" scope or unauthenticated users, no scope filter needed

      // Step 2: Apply hidden post visibility rules based on admin level
      if (!userPermissions?.canModerate) {
        // Regular users: only see non-hidden posts
        whereClause = {
          hidden: false,
          ...scopeFilter,
        };
      } else if (userPermissions.adminLevel === "SITE") {
        // Site admins: see everything (all posts including hidden)
        whereClause = scopeFilter;
      } else {
        // Organisers: all non-hidden posts, plus hidden ones from the groups they run
        whereClause = {
          OR: [
            {
              hidden: false,
              ...scopeFilter,
            },
            {
              AND: [
                { hidden: true },
                { user: inAnyGroup(userPermissions.groupIds ?? []) },
                ...(Object.keys(scopeFilter).length > 0 ? [scopeFilter] : []),
              ],
            },
          ],
        };
      }

      if (ownFeed && userPermissions?.adminLevel !== "SITE") {
        whereClause = {
          OR: [whereClause, { hidden: true, purchase: { wishlistAssignment: { groupId: ownFeed } } }],
        };
      }

      const kudos = await db.kudos.findMany({
        where: {
          ...whereClause,
          ...(input.cursor && {
            createdAt: {
              lt: new Date(input.cursor),
            },
          }),
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              firstName: true,
              lastName: true,
              memberships: { select: { groupId: true } },
            },
          },
          // which group's gift it thanks for, to know who can hide it (not returned)
          purchase: { select: { wishlistAssignment: { select: { groupId: true } } } },
        },
        orderBy: {
          createdAt: "desc",
        },
        take: input.limit + 1, // Take one extra to determine if there are more
      });

      const hasNextPage = kudos.length > input.limit;
      const page = hasNextPage ? kudos.slice(0, -1) : kudos;

      // The feed is public and shows posters under festive names, so real
      // identities only go to organisers who could moderate the post.
      const moderates = new Set(userPermissions?.groupIds ?? []);
      const seesIdentity = (memberships: { groupId: string }[]) =>
        userPermissions?.adminLevel === "SITE" ||
        memberships.some((m) => moderates.has(m.groupId));

      // Pre-launch review (26 Oct): the gift a thank-you is for, and who
      // moderated it, stay with those who see identities too. A Santa could
      // otherwise match the gift to their own and learn whose list it was.
      const results = page.map(
        ({
          user: { memberships, ...user },
          purchaseId,
          moderatedBy,
          moderatedAt,
          userId: _userId,
          purchase,
          ...item
        }) => {
          const sees = seesIdentity(memberships);
          const giftGroup = purchase?.wishlistAssignment.groupId;
          return {
            ...item,
            /**
             * what you can do to it: site admins and workplace organisers
             * hide and delete; a friends/community organiser hides gift
             * thank-yous from their own group (7 Nov)
             */
            moderation: sees
              ? { hide: true, remove: true, as: userPermissions?.adminLevel === "SITE" ? ("SITE" as const) : ("ORGANISER" as const) }
              : giftGroup && ownFeeds.includes(giftGroup)
                ? { hide: true, remove: false, as: "GROUP" as const }
                : null,
            /** a thank-you for a gift (not which one) */
            forGift: !!purchaseId,
            purchaseId: sees ? purchaseId : null,
            moderatedBy: sees ? moderatedBy : null,
            moderatedAt: sees ? moderatedAt : null,
            user: sees
              ? user
              : {
                  id: user.id,
                  name: null,
                  image: null,
                  firstName: null,
                  lastName: null,
                },
          };
        },
      );
      const nextCursor = hasNextPage
        ? results[results.length - 1]?.createdAt.toISOString()
        : undefined;

      return {
        items: results,
        nextCursor,
        hasNextPage,
      };
    }),

  getRecommendedScope: publicProcedure.query(async ({ ctx }) => {
    // Signed out: the public, site-wide feed
    if (!ctx.session?.user?.id) return "site";
    const { org, team } = await getMemberships(db, ctx.session.user.id);
    if (org?.status !== "ACTIVE") return "site";
    return team ? "team" : "workplace";
  }),

  // Check if a scope has content
  teamHasContent: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.session?.user?.id) return false;
    const { team } = await getMemberships(db, ctx.session.user.id);
    if (!team) return false;
    const count = await db.kudos.count({
      where: { user: inGroup(team.id), hidden: false },
    });
    return count > 0;
  }),

  workplaceHasContent: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.session?.user?.id) return false;
    const { org } = await getMemberships(db, ctx.session.user.id);
    if (!org) return false;
    const count = await db.kudos.count({
      where: { user: inGroup(org.id), hidden: false },
    });
    return count > 0;
  }),

  // Admin: Hide/unhide a kudos post
  adminHideKudos: protectedProcedure
    .input(
      z.object({
        kudosId: z.string(),
        hidden: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // First get the kudos to check ownership
      const kudos = await db.kudos.findUnique({
        where: { id: input.kudosId },
        include: { user: { select: { id: true } } },
      });

      if (!kudos) {
        throw new Error("Kudos not found");
      }

      // site admins, workplace organisers and team leads (by author), or a
      // friends/community organiser for a gift picked up in their group (7 Nov)
      const can = await kudosModeration(ctx.session.user.id, kudos.id);
      if (!can?.hide) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You can't moderate this thank-you." });
      }

      // Update the hidden status
      return db.kudos.update({
        where: { id: input.kudosId },
        data: {
          hidden: input.hidden,
          moderatedBy: ctx.session.user.id,
          moderatedAt: new Date(),
        },
      });
    }),

  // Admin: Delete a kudos post and clean up files
  adminDeleteKudos: protectedProcedure
    .input(
      z.object({
        kudosId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      // First get the kudos to check ownership and get image URLs
      const kudos = await db.kudos.findUnique({
        where: { id: input.kudosId },
        include: { user: { select: { id: true } } },
      });

      if (!kudos) {
        throw new Error("Kudos not found");
      }

      // Check admin permissions
      const permissions = await checkAdminPermissions(
        ctx.session.user.id,
        kudos.user.id,
      );
      if (!permissions.canModerate) {
        throw new Error("Insufficient permissions to delete this content");
      }      // Parse and clean up image files if they exist
      if (kudos.images) {
        let imageUrls: string[] = [];
        try {
          imageUrls = JSON.parse(kudos.images) as string[];
          // Delete each image from E2 storage
          await Promise.all(imageUrls.map((url) => deleteFromE2(url)));
        } catch (error) {
          logger.error({
            error: error instanceof Error ? error.message : String(error),
            kudosId: input.kudosId,
            imageUrls,
            operation: "admin_delete_kudos"
          }, "Error cleaning up image files");
          // Continue with deletion even if file cleanup fails
        }
      }

      // Delete the kudos record
      return db.kudos.delete({
        where: { id: input.kudosId },
      });
    }),

  // Check if current user has admin permissions
  checkAdminPermissions: protectedProcedure
    .input(
      z.object({
        targetUserId: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      return checkAdminPermissions(ctx.session.user.id, input.targetUserId);
    }),
});
