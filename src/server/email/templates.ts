import { arrivalPath } from "~/server/gifts";
import { driveMessage, inviteLink, inviteMessage } from "~/lib/invite-message";
import { siteUrl, unsubscribeUrl } from "./unsubscribe";
import type { Message } from "./mailer";

/**
 * Reminder emails in the site's Christmas Post look: night-blue page, a
 * cream label with the airmail stripe, one red button. Plain tables and
 * inline styles, so they hold up in Outlook and Gmail.
 */
const C = {
  night: "#13264d",
  label: "#f6f0e2",
  ink: "#18223a",
  inkSoft: "#4b5670",
  post: "#b8262c",
  frostSoft: "#aebbd4",
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Parts = {
  userId: string;
  subject: string;
  /** small capitals line above the heading */
  kicker: string;
  heading: string;
  paragraphs: string[];
  /** a boxed passage after the paragraphs, e.g. a message to copy and paste */
  quote?: string;
  /** figures in a two-column table after the paragraphs */
  rows?: [string, string][];
  /** after the quote and the figures */
  after?: string[];
  button: { label: string; path: string };
};

const para = (t: string) =>
  `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${C.ink};">${esc(t)}</p>`;

function render(p: Parts): Message {
  const url = `${siteUrl()}${p.button.path}`;
  const unsubscribe = unsubscribeUrl(p.userId);
  const stripe = `repeating-linear-gradient(135deg, ${C.post} 0 12px, ${C.label} 12px 18px, ${C.night} 18px 30px, ${C.label} 30px 36px)`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(p.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.night};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.night};"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
<tr><td style="padding:0 0 20px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:bold;color:#e6ecf7;">Random Acts of Santa</td></tr>
<tr><td style="background:${C.label};border-radius:6px;overflow:hidden;">
<div style="height:10px;background:${C.post};background-image:${stripe};"></div>
<div style="padding:28px 28px 32px;font-family:Arial,Helvetica,sans-serif;">
<p style="margin:0 0 8px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:${C.inkSoft};">${esc(p.kicker)}</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:${C.ink};">${esc(p.heading)}</h1>
${p.paragraphs.map(para).join("\n")}
${
  p.quote
    ? `<div style="margin:0 0 14px;padding:12px 14px;border-left:4px solid ${C.post};background:#ffffff;font-size:15px;line-height:1.5;color:${C.ink};">${esc(p.quote)}</div>`
    : ""
}${
  p.rows?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:0 0 14px;border-collapse:collapse;">${p.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 12px 6px 0;border-bottom:1px solid #e2d9c4;font-size:15px;color:${C.inkSoft};">${esc(k)}</td><td style="padding:6px 0;border-bottom:1px solid #e2d9c4;font-size:15px;font-weight:bold;color:${C.ink};text-align:right;">${esc(v)}</td></tr>`,
        )
        .join("")}</table>`
    : ""
}
${(p.after ?? []).map(para).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr><td style="background:${C.post};border-radius:6px;">
<a href="${esc(url)}" style="display:inline-block;padding:14px 26px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(p.button.label)}</a>
</td></tr></table>
</div></td></tr>
<tr><td style="padding:20px 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.5;color:${C.frostSoft};">
You're getting this because you have a Random Acts of Santa account. Sign-in links still arrive if you stop these.<br>
<a href="${esc(unsubscribe)}" style="color:${C.frostSoft};">Stop reminder emails</a>
</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = [
    p.kicker.toUpperCase(),
    "",
    p.heading,
    "",
    ...p.paragraphs.flatMap((t) => [t, ""]),
    ...(p.quote ? [...p.quote.split("\n").map((l) => `> ${l}`), ""] : []),
    ...(p.rows?.length ? [...p.rows.map(([k, v]) => `${k}: ${v}`), ""] : []),
    ...(p.after ?? []).flatMap((t) => [t, ""]),
    `${p.button.label}: ${url}`,
    "",
    "--",
    "You're getting this because you have a Random Acts of Santa account.",
    `Stop reminder emails: ${unsubscribe}`,
  ].join("\n");
  return { subject: p.subject, html, text };
}

const day = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

/** Before the season: returning members confirm their wishlist (check in). */
export const checkInNudge = (userId: string, season: number, opensAt: Date) =>
  render({
    userId,
    subject: `Christmas ${season}: check in so your wishlist is handed out`,
    kicker: `Christmas ${season}`,
    heading: "Are you in this Christmas?",
    paragraphs: [
      `Random Acts of Santa opens for gifting on ${day(opensAt)}.`,
      "Take a minute to check in: confirm your Amazon wishlist (or swap in this year's) and your groups. Until you do, your list isn't handed out and you can't pick anyone else's up.",
    ],
    button: { label: "Check in", path: "/" },
  });

/** Gifting has opened. */
export const seasonOpen = (
  userId: string,
  season: number,
  closesAt: Date,
  checkedIn: boolean,
) =>
  render({
    userId,
    subject: checkedIn
      ? `Gifting is open: pick up a wishlist`
      : `Gifting is open: check in to take part`,
    kicker: `Christmas ${season}`,
    heading: "Gifting is open",
    paragraphs: checkedIn
      ? [
          "Wishlists from your groups are ready to pick up. There's no draw: pick one up whenever you're ready, send a gift anonymously, and pick up another if you like.",
          `Gifting closes on ${day(closesAt)}.`,
        ]
      : [
          "Wishlists from your groups are ready to pick up, but you haven't checked in for this Christmas yet.",
          "Check in to confirm your wishlist: then yours is handed out too, and you can pick up others.",
        ],
    button: checkedIn
      ? { label: "Pick up a wishlist", path: "/" }
      : { label: "Check in", path: "/" },
  });

/** What each kind of wishlist report means, and how to fix it (27 Nov). */
const PROBLEM_FIX: Record<string, string> = {
  NO_ADDRESS:
    "There's no delivery address on it. In Amazon, open your list, choose Manage list and add a delivery address. Santas never see it.",
  NO_ITEMS: "It's empty. Add a few things, ideally at a range of prices.",
  DOESNT_EXIST:
    "The link doesn't open. In Amazon, set the list to Shared (not Private), or update the link in your profile.",
  OTHER: "Something else is stopping them. Have a look at the list in Amazon.",
};

/**
 * Two or more Santas reported a problem with your wishlist (owner, 27 Nov),
 * so nobody can send you anything until it's fixed.
 */
export const wishlistProblem = (userId: string, season: number, santas: number, types: string[]) =>
  render({
    userId,
    subject: "Santas can't send you a gift yet",
    kicker: `Christmas ${season}`,
    heading: "Your wishlist needs a quick fix",
    paragraphs: [
      `${santas} Santas picked up your wishlist but couldn't send you anything. They told us:`,
      ...types.map((t) => PROBLEM_FIX[t] ?? PROBLEM_FIX.OTHER!),
      "Once it's fixed, open the site and choose \"Resolve All\" on the message about your wishlist, so Santas can try again.",
    ],
    button: { label: "Check my wishlist", path: "/" },
  });

/**
 * 27 Nov (owner): someone saved a wishlist a few days ago but isn't in a
 * group, so nobody can pick their list up and they can't pick anyone's.
 */
export const noGroup = (userId: string, season: number, closesAt: Date) =>
  render({
    userId,
    subject: "Your wishlist is ready, but nobody can see it yet",
    kicker: `Christmas ${season}`,
    heading: "One step left: join a group",
    paragraphs: [
      "Thanks for adding your wishlist. Wishlists are handed out inside groups, and you're not in one yet, so no Santa can pick yours up.",
      "Join your workplace, a community or friends group with its invite link, or start a friends group yourself in a minute and share the link in your group chat.",
      `Gifting closes on ${day(closesAt)}.`,
    ],
    button: { label: "Join or start a group", path: "/groups" },
  });

/**
 * A few days after a Santa marked a gift to your list, if you haven't
 * posted a thank-you. Worded as a check-in, never "you've been sent a gift",
 * so the surprise is kept (owner, 22 Oct). The button says it arrived in
 * one tap (Day 26), from a signed link for the gift this email is about.
 */
export const giftCheckIn = (userId: string, season: number, purchaseId: string) =>
  render({
    userId,
    subject: "Checking in: has anything turned up?",
    kicker: `Christmas ${season}`,
    heading: "How's your Christmas shaping up?",
    paragraphs: [
      "Just checking in. If a parcel from a mystery Santa has arrived, tap below to let them know it got to you. You can post them a thank-you postcard too, if you like.",
      "Nothing yet? There's nothing you need to do.",
    ],
    button: { label: "Something's arrived", path: arrivalPath(purchaseId) },
  });

const and = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * Day 24: new members' wishlists that haven't had a gift yet, for people
 * who are already gifting this season. At most weekly.
 */
export const newLists = (
  userId: string,
  season: number,
  count: number,
  groups: string[],
  closesAt: Date,
) =>
  render({
    userId,
    subject: count === 1 ? "A new wishlist to pick up" : `${count} new wishlists to pick up`,
    kicker: `Christmas ${season}`,
    heading: count === 1 ? "Someone new is waiting for a Santa" : `${count} new lists are waiting for a Santa`,
    paragraphs: [
      `Since we last wrote, ${count === 1 ? "someone" : `${count} people`} in ${and(groups.slice(0, 3))}${
        groups.length > 3 ? " and more" : ""
      } ${count === 1 ? "has" : "have"} joined in this Christmas, and ${
        count === 1 ? "their wishlist hasn't" : "their wishlists haven't"
      } had a gift yet.`,
      "Pick one up whenever you're ready. There's no draw, and nobody keeps score.",
      `Gifting closes on ${day(closesAt)}.`,
    ],
    button: { label: "Pick up a wishlist", path: "/" },
  });

/**
 * 6 Nov: to each organiser of a live group on the day gifting opens: the
 * group's invite link, a message to paste into the group chat, and where
 * the Wall of Kindness will be once there are enough thank-yous.
 */
export const organiserLive = (
  userId: string,
  season: number,
  group: { id: string; name: string; kind: string; emailDomain: string | null; joinCode: string | null },
  closesAt: Date,
  wallMinThanks: number,
) => {
  const link = inviteLink(group, siteUrl());
  const isOrg = group.kind === "ORG";
  return render({
    userId,
    subject: `Gifting is open in ${group.name}`,
    kicker: `Christmas ${season} · for organisers`,
    heading: `${group.name} is live`,
    paragraphs: [
      `Gifting is open on Random Acts of Santa, and ${group.name} is ready to go. Thank you for organising it.`,
      `The first couple of days are when groups take off, so now is a great time to send the invite. ${
        isOrg ? `Colleagues join with their @${group.emailDomain} email here` : "People join here"
      }: ${link}`,
      "A message you can paste into Discord, Slack, Teams or WhatsApp:",
    ],
    quote: inviteMessage(group, siteUrl()),
    after: [
      `Once your group has ${wallMinThanks} thank-yous, you can make its Wall of Kindness on your organiser page: one page of the group's thank-yous to share, under festive names.`,
      `Gifting closes on ${day(closesAt)}.`,
    ],
    button: { label: "Open your organiser page", path: `/groups/${group.id}/manage` },
  });
};

/**
 * 30 Nov (draft, waiting for the owner's approval of the wording): from 10
 * December, to Santas who have already gifted this Christmas: people in their
 * groups still waiting for a first gift. Pick-ups hand out lists with the
 * fewest gifts first, so their next one would be one of these.
 */
export const stillWaiting = (
  userId: string,
  season: number,
  count: number,
  groups: string[],
  lastOrderAt: Date | null,
) =>
  render({
    userId,
    subject: count === 1 ? "Someone is still waiting for their first gift" : `${count} people are still waiting for their first gift`,
    kicker: `Christmas ${season}`,
    heading: "Fancy one more?",
    paragraphs: [
      "Thank you for the gifts you've sent this Christmas.",
      `${count === 1 ? "One person" : `${count} people`} in ${and(groups.slice(0, 3))}${groups.length > 3 ? " and more" : ""} ${
        count === 1 ? "hasn't" : "haven't"
      } had a gift yet. If you can, pick up one more: wishlists with the fewest gifts are handed out first, so yours would be one of them.`,
      ...(lastOrderAt ? [`For delivery before Christmas, order by ${day(lastOrderAt)}.`] : []),
      "No pressure: there's no draw, and nobody keeps score.",
    ],
    button: { label: "Pick up one more", path: "/" },
  });

/**
 * 7 Dec (draft, waiting for the owner's approval of the wording): "nobody
 * left out", once from 14 December, to members taking part this Christmas.
 * How many lists still have no gift, in their own groups and in others, and
 * the new button that picks one of them.
 */
export const nobodyLeftOut = (
  userId: string,
  season: number,
  here: number,
  elsewhere: number,
  lastOrderAt: Date | null,
) => {
  const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
  return render({
    userId,
    subject: "Help make sure nobody is left out this Christmas",
    kicker: `Christmas ${season}`,
    heading: "Nobody left out",
    paragraphs: [
      here > 0
        ? `${people(here)} in your groups ${here === 1 ? "hasn't" : "haven't"} had a gift yet${
            elsewhere > 0 ? `, and ${people(elsewhere)} in other groups` : ""
          }.`
        : `Everyone in your groups has had a gift. Thank you! But ${people(elsewhere)} in other groups ${
            elsewhere === 1 ? "hasn't" : "haven't"
          } had one yet.`,
      "Until Christmas there's a new button: \"Pick up one nobody's gifted yet\". It gives you a wishlist with no gift so far, from your own group first. When everyone there has a gift, it picks one from another group. You never see whose list it is.",
      ...(lastOrderAt ? [`For delivery before Christmas, order by ${day(lastOrderAt)}.`] : []),
      "No pressure: there's no draw, and nobody keeps score.",
    ],
    button: { label: "Pick up one nobody's gifted yet", path: "/" },
  });
};

/**
 * Boxing Day (21 Dec): once, to members who were sent a gift this Christmas
 * and haven't thanked for it yet. Wording in docs/marketing/boxing-day-thanks.md.
 */
export const boxingDayThanks = (userId: string, season: number, gifts: number) =>
  render({
    userId,
    subject: "Did a mystery Santa make your Christmas?",
    kicker: `Christmas ${season}`,
    heading: "Say thank you, Santa-style",
    paragraphs: [
      gifts === 1
        ? "A Santa you'll never meet sent you a gift this Christmas."
        : `Santas you'll never meet sent you ${gifts} gifts this Christmas.`,
      "If it's arrived, a thank-you postcard takes a minute. It goes on the thank-you feed under a festive name, so your Santa knows it made someone's day.",
      "Still on its way? Gifts that arrive in the New Year count too, and there's nothing you need to do.",
    ],
    button: { label: "Post a thank-you", path: "/#kudos-section" },
  });

/**
 * 5 Dec: to site admins when the site logged errors in the last hour. It
 * doesn't depend on Better Stack, which stopped taking data for two days.
 */
export const errorDigest = (userId: string, season: number, hour: Date, total: number, top: [string, number][]) => {
  const from = hour.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  const to = new Date(hour.getTime() + 3600_000).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
  return render({
    userId,
    subject: `${total} ${total === 1 ? "error" : "errors"} on raosanta.uk (${from}–${to})`,
    kicker: `Christmas ${season} · for site admins`,
    heading: `${total} ${total === 1 ? "error" : "errors"} in the last hour`,
    paragraphs: [`The site logged ${total} ${total === 1 ? "error" : "errors"} between ${from} and ${to} UK time. The most frequent:`],
    rows: top.map(([msg, n]) => [msg, `× ${n}`]),
    after: ["You get this at most once an hour, only when there were errors. Better Stack has the details when it's receiving data."],
    button: { label: "Open Admin › Status", path: "/admin/status" },
  });
};

export type RecapFigures = {
  pickedUp: number;
  giftsSent: number;
  giftsReceived: number;
  thanksPosted: number;
  /** the site's gifts this Christmas, rounded as the home page rounds them; null under 10 */
  siteGifts: string | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * 29 Nov (draft, waiting for the owner's approval of the wording): when
 * gifting closes, each member's own Christmas in numbers, the site's
 * rounded total, and when it opens again. Gifts received never say who.
 */
export const seasonRecap = (userId: string, season: number, f: RecapFigures) => {
  const gave = f.giftsSent > 0;
  const rows: [string, string][] = [
    ["Wishlists you picked up", String(f.pickedUp)],
    ["Gifts you sent", String(f.giftsSent)],
    ["Gifts Santas sent you", String(f.giftsReceived)],
    ["Thank-yous you posted", String(f.thanksPosted)],
  ];
  const thankLater = f.giftsReceived > 0 && f.thanksPosted === 0;
  return render({
    userId,
    subject: `Your Christmas ${season} on Random Acts of Santa`,
    kicker: `Christmas ${season}`,
    heading: gave ? `Thank you, Santa` : "Thank you for joining in",
    paragraphs: [
      `Gifting has closed for Christmas ${season}. Here's your year on Random Acts of Santa.`,
    ],
    rows,
    after: [
      ...(f.siteGifts ? [`Together, Santas sent ${f.siteGifts} gifts this Christmas. ${gave ? `${plural(f.giftsSent, "of them was", "of them were")} yours.` : ""}`.trim()] : []),
      ...(thankLater ? ["Has something arrived? You can still post a thank-you postcard for your Santa."] : []),
      `Random Acts of Santa opens again in November ${season + 1}. Keep your wishlist handy.`,
    ],
    button: thankLater ? { label: "Post a thank-you", path: "/" } : { label: "Visit Random Acts of Santa", path: "/" },
  });
};

/**
 * 28 Nov (owner approved the wording, docs/marketing/outreach-drafts.md §1):
 * once a season, a thank-you to each organiser and one small ask: do they
 * know another team, Discord server or group of friends who'd like this?
 */
export const organiserReferral = (
  userId: string,
  season: number,
  name: string | null,
  group: { id: string; name: string },
  closesAt: Date,
) =>
  render({
    userId,
    subject: "Gifting is open. Know another group that would like this?",
    kicker: `Christmas ${season} · for organisers`,
    heading: "Know another group that would like this?",
    paragraphs: [
      `Hi ${name ?? "there"},`,
      `Thank you for running ${group.name} on Random Acts of Santa. Gifting is open now, until ${day(closesAt)}.`,
      "One small ask. Do you know another team, Discord server or group of friends who would like this? It's free, there's no draw, and nobody shares an address. One person starts a group in two minutes and shares the link.",
      `Forward this email, or send them here: ${siteUrl()}`,
      `Your own group's link and ready-made banners are in your organiser console: ${siteUrl()}/groups/${group.id}/manage`,
      "Thank you for making someone's Christmas a little brighter.",
      "Random Acts of Santa",
    ],
    button: { label: "Open your organiser console", path: `/groups/${group.id}/manage` },
  });

/**
 * 13 Dec (draft, waiting for the owner's approval of the wording): to each
 * organiser of a group where everyone taking part has had a gift this
 * Christmas, once. Thanks, and an ask to help groups that still have lists
 * waiting ("Pick up one nobody's gifted yet", from 14 Dec).
 */
export const groupFullyGifted = (
  userId: string,
  season: number,
  name: string | null,
  group: { id: string; name: string },
  members: number,
  waitingElsewhere: number,
) =>
  render({
    userId,
    subject: `Everyone in ${group.name} has had a gift 🎉`,
    kicker: `Christmas ${season} · for organisers`,
    heading: "Nobody left out",
    paragraphs: [
      `Hi ${name ?? "there"},`,
      `All ${members} people taking part in ${group.name} have had a gift this Christmas. Thank you for bringing them together.`,
      ...(waitingElsewhere > 0
        ? [
            `${waitingElsewhere === 1 ? "1 person" : `${waitingElsewhere} people`} in other groups ${
              waitingElsewhere === 1 ? "hasn't" : "haven't"
            } had a gift yet. If your group would like to help, "Pick up one nobody's gifted yet" gives each of you one of their wishlists. You never see whose list it is.`,
            "Share this with your group if you like. No pressure: there's no draw, and nobody keeps score.",
          ]
        : []),
      "Random Acts of Santa",
    ],
    button: { label: "Open your organiser console", path: `/groups/${group.id}/manage` },
  });

/**
 * The wishlist drive (owner, 14 Nov): to each organiser of a group that
 * hasn't opened yet, once, from 15 November. Get people in with their
 * wishlists before gifting opens.
 */
export const organiserDrive = (
  userId: string,
  season: number,
  group: { id: string; name: string; kind: string; emailDomain: string | null; joinCode: string | null },
  opensAt: Date,
  counts: { members: number; ready: number },
) => {
  const link = inviteLink(group, siteUrl());
  const isOrg = group.kind === "ORG";
  return render({
    userId,
    subject: `Wishlist drive: ${group.name} opens for gifting on ${day(opensAt)}`,
    kicker: `Christmas ${season} · for organisers`,
    heading: `Fill ${group.name}'s post before ${day(opensAt)}`,
    paragraphs: [
      `Gifting opens in ${group.name} on ${day(opensAt)}. Until then it's the wishlist drive: the more people who join and add their Amazon wishlist now, the more lists there are waiting for your Santas on day one.`,
      `So far ${counts.members} ${counts.members === 1 ? "person has" : "people have"} joined, and ${counts.ready} ${counts.ready === 1 ? "has" : "have"} a wishlist in for this Christmas. ${
        isOrg ? `Colleagues join with their @${group.emailDomain} email here` : "People join here"
      }: ${link}`,
      "A message you can paste into Discord, Slack, Teams or WhatsApp:",
    ],
    quote: driveMessage(group, siteUrl(), day(opensAt)),
    after: [
      "Your organiser page shows who has joined and who has a wishlist ready, updated through the day.",
    ],
    button: { label: "Open your organiser page", path: `/groups/${group.id}/manage` },
  });
};

export type StatusSummary = {
  attention: string[];
  rows: [string, string][];
};

/**
 * 6 Nov: site admins' morning status email in launch week. Counts only:
 * never a member's name or email.
 */
export const adminStatus = (userId: string, season: number, date: Date, s: StatusSummary) =>
  render({
    userId,
    subject: `Launch status, ${day(date)}: ${
      s.attention.length ? `${s.attention.length} to look at` : "all clear"
    }`,
    kicker: `Christmas ${season} · site admins`,
    heading: s.attention.length ? "Something needs a look" : "Nothing needs attention",
    paragraphs: s.attention.length
      ? s.attention
      : ["All of Admin › Status's checks looked fine when this was sent."],
    rows: s.rows,
    after: ["Figures are for the last 24 hours, without test accounts."],
    button: { label: "Open Admin › Status", path: "/admin/status" },
  });
