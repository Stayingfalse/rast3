import type { PrismaClient } from "@prisma/client";
import type { Adapter } from "next-auth/adapters";

/**
 * Reusable sign-in links (owner, 2 Dec). A sign-in link used to work once:
 * about a dozen people a day opened theirs again (on their phone after their
 * laptop, in another browser, or after a work email scanner had opened it)
 * and got "This sign-in link has already been used". Now the first use
 * works as before and shortens the link's life to REUSE_MINUTES from then,
 * so it works again in that window and then stops. A link nobody has used
 * still lasts its usual 24 hours.
 */
export const REUSE_MINUTES = 10;

export function withReusableSignInLinks(adapter: Adapter, db: Pick<PrismaClient, "verificationToken">): Adapter {
  if (!adapter.useVerificationToken) return adapter;
  return {
    ...adapter,
    async useVerificationToken({ identifier, token }) {
      const now = Date.now();
      const found = await db.verificationToken.findUnique({
        where: { identifier_token: { identifier, token } },
      });
      // tidy this address's dead links while we're here
      await db.verificationToken.deleteMany({ where: { identifier, expires: { lt: new Date(now) } } });
      if (!found || found.expires.getTime() < now) return null;
      const until = Math.min(found.expires.getTime(), now + REUSE_MINUTES * 60_000);
      await db.verificationToken.update({
        where: { identifier_token: { identifier, token } },
        data: { expires: new Date(until) },
      });
      // Auth.js checks the expiry it gets back: the one it had before this use
      return found;
    },
  };
}
