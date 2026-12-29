import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "~/server/auth";

import { SignInAgain } from "./sign-in-again";

export const metadata: Metadata = { title: "Sign-in problem", robots: { index: false } };

/**
 * Where Auth.js sends a failed sign-in (24 Nov). Its own page was unbranded
 * and its "Sign in" link went to an unstyled list of providers. The usual
 * failure is a sign-in link that's already been used: work email systems
 * often open links to check them, which uses them up.
 */
const MESSAGES: Record<string, { title: string; body: string[]; action: string }> = {
  Verification: {
    title: "This sign-in link has already been used",
    body: [
      "Each link works for 24 hours, and for 10 minutes after you first use it.",
      "Some work email systems open links to check them before you do, which uses them up. If that keeps happening, use a personal email address, or sign in with Google or Discord.",
    ],
    action: "Get a new sign-in link",
  },
  TooManyRequests: {
    title: "Too many sign-in links asked for",
    body: ["To keep our emails out of spam folders, we only send a few sign-in links at a time. Please try again in 15 minutes, or sign in with Google or Discord now."],
    action: "Sign in another way",
  },
  AccessDenied: {
    title: "That account can't sign in here",
    body: ["Try another sign-in option, or a different account."],
    action: "Choose another way to sign in",
  },
  // 29 Dec: also seen when a member who is signed in connects a Google or
  // Discord account that already belongs to another member (prod, 23 Dec)
  OAuthAccountNotLinked: {
    title: "That account is already in use here",
    body: [
      "Sign in the way you did before, for example with an email link, and you'll get your account.",
      "Already signed in? That Google or Discord account belongs to another account here. Sign out first, then sign in with it.",
    ],
    action: "Sign in another way",
  },
  // Auth.js sends every error it doesn't share as "Configuration". In
  // practice (7 Dec) that's a Google or Discord sign-in finished in another
  // browser or app, or after too long, so the cookie that checks it is gone.
  Configuration: {
    title: "We couldn't finish signing you in",
    body: [
      "This usually happens when sign-in takes a long time, or when Google or Discord opens in a different browser or app.",
      "Start again here, in this browser, and finish signing in without switching apps.",
    ],
    action: "Start sign-in again",
  },
};
const FALLBACK = {
  title: "We couldn't sign you in",
  body: ["Something went wrong while signing you in. Please try again, or use another sign-in option."],
  action: "Try again",
};

export default async function SignInErrorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  // a link opened again in the browser it already signed in (1 Dec: about a
  // dozen "already used" a day, in bursts): they're in, so no error page
  if (error === "Verification" && (await auth())?.user) redirect("/");
  const m = (error ? MESSAGES[error] : undefined) ?? FALLBACK;
  return (
    <div className="flex w-full items-center justify-center">
      <div className="label-stock w-full max-w-md p-8 text-center">
        <h1 className="font-expanded text-ink mb-4 text-2xl leading-tight font-extrabold">{m.title}</h1>
        <div className="text-ink-soft mb-6 space-y-3 text-left">
          {m.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <SignInAgain label={m.action} />
        <p className="border-rule text-ink-soft mt-8 border-t pt-6 text-sm">
          <Link href="/" className="text-post font-semibold underline underline-offset-4">
            Back to the home page
          </Link>
        </p>
      </div>
    </div>
  );
}
