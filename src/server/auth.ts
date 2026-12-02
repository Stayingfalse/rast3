import { DISCORD_SCOPES, saveDiscordTokens } from "~/server/discord";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { withSessionRetry } from "~/server/utils/write-conflict";
import { withReusableSignInLinks } from "~/server/sign-in-links";
import NextAuth, { type DefaultSession } from "next-auth";
import { cache } from "react";
import { touchLastSeen } from "~/server/account";
import Discord from "next-auth/providers/discord";
import Facebook from "next-auth/providers/facebook";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import Instagram from "next-auth/providers/instagram";
import Nodemailer from "next-auth/providers/nodemailer";
import Reddit from "next-auth/providers/reddit";
import TikTok from "next-auth/providers/tiktok";
import Twitch from "next-auth/providers/twitch";
import { createTransport } from "nodemailer";
import { toClientSession } from "~/server/auth-session";
import { db } from "~/server/db";
import { createMagicLinkEmailTemplate } from "~/server/utils/email-templates";
import { createChildLogger } from "~/utils/logger";

const logger = createChildLogger('server');

// Augment Session type to include adminLevel
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      adminLevel?: "USER" | "SITE";
    } & DefaultSession["user"];
  }

  // Augment User type to include the site admin flag
  interface User {
    adminLevel?: "USER" | "SITE";
  }
}

// Create providers array - NextAuth doesn't support async providers
// We'll use a hybrid approach where env vars take precedence, but we provide
// a mechanism to use database configs when env vars aren't available
const providers = [];

// GitHub Provider
if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID,
      clientSecret: process.env.AUTH_GITHUB_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Discord Provider
if (process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET) {
  providers.push(
    Discord({
      // Discord now returns an `iss` on the callback (RFC 9207); Auth.js
      // checks it against the issuer, which defaults to a placeholder.
      issuer: "https://discord.com",
      // Day 13: list servers (and roles) to join community groups
      authorization: { params: { scope: DISCORD_SCOPES } },
      clientId: process.env.AUTH_DISCORD_ID,
      clientSecret: process.env.AUTH_DISCORD_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Google Provider
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
      // Default scope for normal user authentication - no Gmail access
      authorization: {
        params: {
          scope: "openid email profile",
          access_type: "offline",
          prompt: "select_account",
        },
      },
    }),
  );
}

// Twitch Provider
if (process.env.AUTH_TWITCH_ID && process.env.AUTH_TWITCH_SECRET) {
  providers.push(
    Twitch({
      clientId: process.env.AUTH_TWITCH_ID,
      clientSecret: process.env.AUTH_TWITCH_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Reddit Provider
if (process.env.AUTH_REDDIT_ID && process.env.AUTH_REDDIT_SECRET) {
  providers.push(
    Reddit({
      clientId: process.env.AUTH_REDDIT_ID,
      clientSecret: process.env.AUTH_REDDIT_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Instagram Provider
if (process.env.AUTH_INSTAGRAM_ID && process.env.AUTH_INSTAGRAM_SECRET) {
  providers.push(
    Instagram({
      clientId: process.env.AUTH_INSTAGRAM_ID,
      clientSecret: process.env.AUTH_INSTAGRAM_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Facebook Provider
if (process.env.AUTH_FACEBOOK_ID && process.env.AUTH_FACEBOOK_SECRET) {
  providers.push(
    Facebook({
      clientId: process.env.AUTH_FACEBOOK_ID,
      clientSecret: process.env.AUTH_FACEBOOK_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// TikTok Provider
if (process.env.AUTH_TIKTOK_ID && process.env.AUTH_TIKTOK_SECRET) {
  providers.push(
    TikTok({
      clientId: process.env.AUTH_TIKTOK_ID,
      clientSecret: process.env.AUTH_TIKTOK_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
  );
}

// Nodemailer provider for magic links
if (process.env.EMAIL_SERVER_HOST) {
  providers.push(
    Nodemailer({
      server: {
        host: process.env.EMAIL_SERVER_HOST,
        port: parseInt(process.env.EMAIL_SERVER_PORT ?? "587"),
        auth: {
          user: process.env.EMAIL_SERVER_USER,
          pass: process.env.EMAIL_SERVER_PASSWORD,
        },
      },
      from: process.env.EMAIL_FROM,
      sendVerificationRequest: async ({ identifier: email, url, provider }) => {
        const { host } = new URL(url);
        const transport = createTransport(provider.server);
        
        const { subject, html, text } = createMagicLinkEmailTemplate({
          url,
          host,
          email,
        });        try {
          await transport.sendMail({
            to: email,
            from: provider.from,
            subject,
            text,
            html,          });
        } catch (error) {
          // Safely extract server configuration for logging
          const serverConfig = provider.server as {
            host?: string;
            port?: number;
          };
          const smtpHost = typeof serverConfig === 'object' && serverConfig?.host 
            ? String(serverConfig.host) 
            : 'unknown';
          const smtpPort = typeof serverConfig === 'object' && serverConfig?.port 
            ? String(serverConfig.port) 
            : 'unknown';
            
          logger.error({
            error: error instanceof Error ? error.message : String(error),
            errorType: error instanceof Error ? error.constructor.name : 'Unknown',
            to: email,
            subject,
            smtpHost,
            smtpPort,
            fromAddress: provider.from,
            operation: 'send_verification_email',
            actionNeeded: 'Check SMTP configuration and email provider credentials'
          }, `Failed to send verification email to ${email}: ${error instanceof Error ? error.message : String(error)}`);
          throw new Error("Failed to send verification email");
        }
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: withReusableSignInLinks(withSessionRetry(PrismaAdapter(db)), db),
  providers,
  pages: {
    verifyRequest: "/auth/verify-request", // Custom verify-request page
    error: "/auth/error", // a used link, or any other failed sign-in (24 Nov)
  },
  cookies: {
    sessionToken: {
      name: "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 30 * 24 * 60 * 60, // 30 days
      },
    },
    callbackUrl: {
      name: "next-auth.callback-url",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 10 * 60, // 10 minutes
      },
    },
    csrfToken: {
      name: "next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60, // 1 hour
      },
    },
  },
  callbacks: {
    session: async ({ session, user }) => {
      // last seen, for the 24-month inactive deletion (at most daily). Awaited,
      // so it never races the request's own writes to the same row.
      await touchLastSeen(db, user.id, (user as { lastSeenAt?: Date | null }).lastSeenAt);
      return toClientSession({ session, user });
    },
  },
  events: {
    // keep Discord tokens (and scopes) fresh on every Discord sign-in
    signIn: async ({ user, account }) => {
      // signing in counts as being here (and new accounts start with a date)
      if (user.id) await touchLastSeen(db, user.id, null);
      await saveDiscordTokens(account);
    },
  },
  debug: process.env.NODE_ENV === "development",
});

/**
 * The signed-in session, looked up once per page render (29 Oct): the layout,
 * the page and the tRPC calls it makes on the server all share it.
 */
export const getSession = cache(() => auth());
