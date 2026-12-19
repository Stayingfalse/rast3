// Dynamic authentication provider configuration
import { noteEmail, noteEmailError } from "~/server/email/status";
import { allowSignInEmail } from "~/server/sign-in-limits";
import { DISCORD_SCOPES, saveDiscordTokens } from "~/server/discord";
import { serverFromEmailConfig, type EmailConfig } from "~/server/email/smtp";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { withSessionRetry } from "~/server/utils/write-conflict";
import { withReusableSignInLinks } from "~/server/sign-in-links";
import NextAuth, { type NextAuthConfig } from "next-auth";
import type { Provider } from "next-auth/providers";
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
import { touchLastSeen } from "~/server/account";
import { toClientSession } from "~/server/auth-session";
import { db } from "~/server/db";
import { getDbAuthProviders } from "~/server/utils/auth-providers";
import { createMagicLinkEmailTemplate } from "~/server/utils/email-templates";
import { clean, errorDetail } from "~/server/utils/error-detail";
import { maskEmail } from "~/server/work-email";
import { createChildLogger } from "~/utils/logger";

const logger = createChildLogger('server');

// Email configuration interface

// Cache for database providers to avoid repeated DB calls
let dbProvidersCache: Awaited<ReturnType<typeof getDbAuthProviders>> | null =
  null;
let cacheExpiry = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

async function getCachedDbProviders() {
  const now = Date.now();
  if (!dbProvidersCache || now > cacheExpiry) {
    try {
      dbProvidersCache = await getDbAuthProviders();
      cacheExpiry = now + CACHE_DURATION;    } catch (error) {
      logger.error({
        error: error instanceof Error ? error.message : String(error),
        errorType: error instanceof Error ? error.constructor.name : 'Unknown',
        operation: 'fetch_cached_db_providers',
        cacheState: 'expired_or_missing',
        actionNeeded: 'Check database connection and authProvider table'
      }, `Failed to fetch database providers for auth configuration: ${error instanceof Error ? error.message : String(error)}`);
      // Return empty array if DB is unavailable
      return [];
    }
  }
  return dbProvidersCache;
}

/**
 * A sign-in callback opened with nothing in it (19 Dec): a scanner trying
 * /api/auth/callback/google and /callback/nodemailer bare, twice in ten
 * seconds, set off the error alert. Google always sends parameters back
 * and a sign-in link always carries its token, so neither is a member's
 * failed sign-in. A Google reply *with* parameters but no "iss" stays an
 * error (7 Dec: it can be a real set-up problem).
 */
export const emptyCallback = (error: Error) => {
  if ((error as { type?: string }).type !== "CallbackRouteError") return false;
  const cause = (error as { cause?: { provider?: string; parameters?: unknown; err?: Error } }).cause;
  if (!cause) return false;
  if (cause.provider === "nodemailer") return !!cause.err?.message?.startsWith("Missing token");
  const p = cause.parameters;
  return p !== null && typeof p === "object" && Object.keys(p).length === 0;
};

export async function createDynamicAuthConfig(): Promise<NextAuthConfig> {
  const providers: Provider[] = [];

  // Get database providers for fallback
  const dbProviders = await getCachedDbProviders();

  // Helper function to get provider config
  const getProviderConfig = (
    providerName: string,
    envIdKey: string,
    envSecretKey: string,
  ) => {
    const envId = process.env[envIdKey];
    const envSecret = process.env[envSecretKey];

    if (envId && envSecret) {
      return {
        clientId: envId,
        clientSecret: envSecret,
        source: "env" as const,
      };
    }

    const dbProvider = dbProviders.find(
      (p) => p.name === providerName && p.enabled,
    );
    if (dbProvider?.clientId && dbProvider?.clientSecret) {
      return {
        clientId: dbProvider.clientId,
        clientSecret: dbProvider.clientSecret,
        source: "db" as const,
      };
    }

    return null;
  };

  // GitHub Provider
  const githubConfig = getProviderConfig(
    "github",
    "AUTH_GITHUB_ID",
    "AUTH_GITHUB_SECRET",
  );
  if (githubConfig) {
    providers.push(
      GitHub({
        clientId: githubConfig.clientId,
        clientSecret: githubConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  // Discord Provider
  const discordConfig = getProviderConfig(
    "discord",
    "AUTH_DISCORD_ID",
    "AUTH_DISCORD_SECRET",
  );
  if (discordConfig) {
    providers.push(
      Discord({
        // Discord now returns an `iss` on the callback (RFC 9207); Auth.js
        // checks it against the issuer, which defaults to a placeholder.
        issuer: "https://discord.com",
        // Day 13: list servers (and roles) to join community groups
        authorization: { params: { scope: DISCORD_SCOPES } },
        clientId: discordConfig.clientId,
        clientSecret: discordConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  } // Google Provider
  const googleConfig = getProviderConfig(
    "google",
    "AUTH_GOOGLE_ID",
    "AUTH_GOOGLE_SECRET",
  );
  if (googleConfig) {
    providers.push(
      Google({
        clientId: googleConfig.clientId,
        clientSecret: googleConfig.clientSecret,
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
  const twitchConfig = getProviderConfig(
    "twitch",
    "AUTH_TWITCH_ID",
    "AUTH_TWITCH_SECRET",
  );
  if (twitchConfig) {
    providers.push(
      Twitch({
        clientId: twitchConfig.clientId,
        clientSecret: twitchConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  // Reddit Provider
  const redditConfig = getProviderConfig(
    "reddit",
    "AUTH_REDDIT_ID",
    "AUTH_REDDIT_SECRET",
  );
  if (redditConfig) {
    providers.push(
      Reddit({
        clientId: redditConfig.clientId,
        clientSecret: redditConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  // Instagram Provider
  const instagramConfig = getProviderConfig(
    "instagram",
    "AUTH_INSTAGRAM_ID",
    "AUTH_INSTAGRAM_SECRET",
  );
  if (instagramConfig) {
    providers.push(
      Instagram({
        clientId: instagramConfig.clientId,
        clientSecret: instagramConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  // Facebook Provider
  const facebookConfig = getProviderConfig(
    "facebook",
    "AUTH_FACEBOOK_ID",
    "AUTH_FACEBOOK_SECRET",
  );
  if (facebookConfig) {
    providers.push(
      Facebook({
        clientId: facebookConfig.clientId,
        clientSecret: facebookConfig.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  // TikTok Provider
  const tiktokConfig = getProviderConfig(
    "tiktok",
    "AUTH_TIKTOK_ID",
    "AUTH_TIKTOK_SECRET",
  );
  if (tiktokConfig) {
    providers.push(
      TikTok({
        clientId: tiktokConfig.clientId,
        clientSecret: tiktokConfig.clientSecret,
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
          // TLS from the first byte on 465; STARTTLS otherwise (19 Nov)
          secure: parseInt(process.env.EMAIL_SERVER_PORT ?? "587") === 465,
          auth: {
            user: process.env.EMAIL_SERVER_USER,
            pass: process.env.EMAIL_SERVER_PASSWORD,
          },
        },
        from: process.env.EMAIL_FROM,
        sendVerificationRequest: async ({ identifier: email, url, provider }) => {
          // a script can't use up our mailbox (audit, 26 Nov)
          if (!allowSignInEmail(email)) throw new Error("Too many sign-in emails");
          const { host } = new URL(url);
          const transport = createTransport(provider.server);
            const { subject, html, text } = createMagicLinkEmailTemplate({
            url,
            host,
            email,
          });

          try {
            await transport.sendMail({
              to: email,
              from: provider.from,
              subject,
              text,
              html,
            });
            noteEmail(true);
          } catch (error) {
            noteEmailError(error);
            logger.error({
              error: error instanceof Error ? error.message : String(error),
              // the mail server's code and reply (19 Nov)
              detail: clean(errorDetail(error)),
              errorType: error instanceof Error ? error.constructor.name : 'Unknown',
              to: maskEmail(email),
              subject,
              configSource: 'environment_variables',
              smtpHost: process.env.EMAIL_SERVER_HOST ?? 'unknown',
              smtpPort: process.env.EMAIL_SERVER_PORT ?? 'unknown',
              operation: 'send_verification_email_env',
              actionNeeded: 'Check EMAIL_SERVER_* environment variables and SMTP credentials'
            }, "Failed to send verification email (env config)");
            throw new Error("Failed to send verification email");
          }
        },
      }),
    );
  } else {
    const dbProvider = dbProviders.find(
      (p) => p.name === "nodemailer" && p.isEmailProvider && p.enabled,
    );
    if (dbProvider?.emailConfig) {
      const emailConfig = dbProvider.emailConfig as unknown as EmailConfig;

      providers.push(
        Nodemailer({
          server: serverFromEmailConfig(emailConfig),
          from: emailConfig.from,
          sendVerificationRequest: async ({ identifier: email, url, provider }) => {
          // a script can't use up our mailbox (audit, 26 Nov)
          if (!allowSignInEmail(email)) throw new Error("Too many sign-in emails");
            const { host } = new URL(url);
            const transport = createTransport(provider.server);
            
            const { subject, html, text } = createMagicLinkEmailTemplate({
              url,
              host,
              email,
            });            try {
              await transport.sendMail({
                to: email,
                from: provider.from,
                subject,
                text,
                html,
              });
              noteEmail(true);
            } catch (error) {
              noteEmailError(error);
              logger.error({
                error: error instanceof Error ? error.message : String(error),
                // the mail server's code and reply (19 Nov)
                detail: clean(errorDetail(error)),
                to: maskEmail(email),
                subject,
                authType: emailConfig.authType,
                host: emailConfig.host,
                port: emailConfig.port,
              }, "Failed to send verification email (db config)");
              throw new Error("Failed to send verification email");
            }
          },
        }),
      );
    }
  }

  return {
    adapter: withReusableSignInLinks(withSessionRetry(PrismaAdapter(db)), db),
    providers,
    // our own page for a used link or any other failed sign-in (24 Nov)
    pages: { error: "/auth/error" },
    // Auth.js errors with their cause (19 Nov): its pages only ever say
    // "Configuration"
    logger: {
      error(error) {
        // a used or expired sign-in link, or a bot opening the callback
        // without one: the member's side, shown on /auth/error (24 Nov), so
        // a warning, not an error that counts towards the alert
        const type = (error as { type?: string }).type;
        // (1 Dec) and our own sign-in email limit doing its job. (7 Dec)
        // InvalidCheck: the Google or Discord sign-in came back to a browser
        // without its short-lived check cookie (another browser or app, or
        // too slow): the member's side too, shown on /auth/error
        const theirs =
          type === "Verification" ||
          type === "UnknownAction" ||
          type === "InvalidCheck" ||
          `${JSON.stringify(errorDetail(error))} ${error.message}`.includes("Too many sign-in emails") ||
          emptyCallback(error);
        (theirs ? logger.warn.bind(logger) : logger.error.bind(logger))(
          { detail: clean(errorDetail(error)) },
          `Auth.js ${theirs ? "warning" : "error"}: ${error.message || error.name}`,
        );
      },
      warn(code) {
        logger.warn(`Auth.js warning: ${code}`);
      },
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
  };
}

// Cache the auth instance to avoid recreating it on every request
let authInstance: ReturnType<typeof NextAuth> | null = null;
let authInstanceExpiry = 0;

export async function getDynamicAuth() {
  const now = Date.now();
  if (!authInstance || now > authInstanceExpiry) {
    const config = await createDynamicAuthConfig();
    authInstance = NextAuth(config);
    authInstanceExpiry = now + CACHE_DURATION;
  }
  return authInstance;
}

// Export functions that will be used in the API routes
export async function getHandlers() {
  const auth = await getDynamicAuth();
  return auth.handlers;
}

export async function getAuth() {
  const auth = await getDynamicAuth();
  return auth.auth;
}

export async function getSignIn() {
  const auth = await getDynamicAuth();
  return auth.signIn;
}

export async function getSignOut() {
  const auth = await getDynamicAuth();
  return auth.signOut;
}
