/**
 * A group's invite link and ready-to-paste invite message: the organiser
 * console's "Bring your team" kit (Day 16) and the organisers' "we're live"
 * email (6 Nov) use the same words.
 */
type InviteGroup = {
  kind: string;
  name: string;
  emailDomain: string | null;
  joinCode: string | null;
};

const formatCode = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

/** Workplaces have their own memorable link, raosanta.uk/<domain> (23 Oct); others a join link. */
export function inviteLink(g: InviteGroup, origin: string) {
  if (g.kind === "ORG" && g.emailDomain) return `${origin}/${g.emailDomain}`;
  return g.joinCode ? `${origin}/join/${g.joinCode}` : origin;
}

export function inviteMessage(g: InviteGroup, origin: string) {
  const link = inviteLink(g, origin);
  return g.kind === "ORG"
    ? `Christmas is coming! I've set us up on Random Acts of Santa: no draw, just share your Amazon wishlist and pick up a colleague's whenever you're ready. Join here with your @${g.emailDomain} email: ${link}${g.joinCode ? ` (join code ${formatCode(g.joinCode)})` : ""}`
    : `Christmas is coming! Join ${g.name} on Random Acts of Santa: no draw, just share your Amazon wishlist and pick up someone's whenever you're ready. Join here: ${link}`;
}

/**
 * A team lead's invite (7 Nov): the workplace's link, joining straight into
 * their team.
 */
type Workplace = Omit<InviteGroup, "kind">;

export function teamInviteLink(workplace: Workplace, team: { id: string }, origin: string) {
  const link = inviteLink({ ...workplace, kind: "ORG" }, origin);
  return `${link}${link.includes("?") ? "&" : "?"}team=${encodeURIComponent(team.id)}`;
}

export function teamInviteMessage(workplace: Workplace, team: { id: string; name: string }, origin: string) {
  const link = teamInviteLink(workplace, team, origin);
  return `Christmas is coming! ${team.name} is doing Random Acts of Santa this year: no draw, just share your Amazon wishlist and pick up a colleague's whenever you're ready. Join here with your @${workplace.emailDomain} email and you'll be in ${team.name}: ${link}${workplace.joinCode ? ` (join code ${formatCode(workplace.joinCode)})` : ""}`;
}

/**
 * Launch day (owner's idea list, 11 Nov): a short "how it works" to pin in
 * the group's own chat when gifting opens, since most launch-day questions
 * come from people who never read the site's instructions.
 */
export function launchMessage(g: InviteGroup, origin: string, opensOn: string) {
  const link = inviteLink(g, origin);
  const who = g.kind === "ORG" ? "a colleague's" : "someone's";
  return [
    `🎁 Gifting is open on Random Acts of Santa${opensOn ? ` from ${opensOn}` : ""}!`,
    `1. Sign in and check your Amazon wishlist is up to date (that's your check-in for Christmas).`,
    `2. Pick up ${who} wishlist whenever you're ready, as many as you like.`,
    `3. Order something from it on Amazon and mark it gifted. Nobody sees an address.`,
    `No draw, no deadline: anyone can pick up, and anyone can be picked.`,
    `${g.kind === "ORG" ? `Not joined yet? Use your @${g.emailDomain} email here` : "Not joined yet? Start here"}: ${link}`,
  ].join("\n");
}

/**
 * The wishlist drive (owner, 14 Nov): from 15 November until gifting opens
 * (the last Friday in November by default), groups gather wishlists. A
 * message for organisers to pin before their group opens.
 */
export function driveMessage(g: InviteGroup, origin: string, opensOn: string) {
  const link = inviteLink(g, origin);
  const who = g.kind === "ORG" ? "colleague" : "person";
  return [
    `🎁 Random Acts of Santa: gifting opens on ${opensOn}, and the wishlist drive is on now.`,
    `Before then: join, add your Amazon wishlist and check in for Christmas, so there's a list waiting for every Santa on day one.`,
    `Then from ${opensOn}, pick up a ${who}'s wishlist whenever you're ready, as many as you like. No draw, no deadline, no addresses shared.`,
    `${g.kind === "ORG" ? `Join with your @${g.emailDomain} email here` : "Join here"}: ${link}`,
  ].join("\n");
}


/**
 * Still waiting (1 Dec): for organisers to post in the group's chat once
 * gifting is open, when members are still waiting for a first gift.
 * Pick-ups hand out the fewest-gifted wishlists first, so one more reaches
 * them. Never names anyone.
 */
export function stillWaitingMessage(
  g: InviteGroup,
  origin: string,
  waiting: number,
  /** after last orders: how many of them welcome a gift after Christmas (20 Dec) */
  lateWelcome: number | null = null,
) {
  const who = waiting === 1 ? "1 of us is" : `${waiting} of us are`;
  return [
    `🎁 ${who} still waiting for a first gift on Random Acts of Santa.`,
    ...(lateWelcome ? [`${lateWelcomeLine(waiting, lateWelcome)}, so it's not too late.`] : []),
    `Fancy picking up one more? Wishlists with the fewest gifts are handed out first, so yours would reach one of them.`,
    `No draw, no pressure: ${origin}`,
  ].join("\n");
}

/**
 * After last orders (20 Dec): "3 of them are happy to get a gift after
 * Christmas" (or "They're all…"), for the organiser's still-waiting card.
 */
export function lateWelcomeLine(waiting: number, lateWelcome: number) {
  const who =
    lateWelcome >= waiting
      ? waiting === 1
        ? "They're"
        : "They're all"
      : lateWelcome === 1
        ? "1 of them is"
        : `${lateWelcome} of them are`;
  return `${who} happy to get a gift after Christmas`;
}

/**
 * Last orders (3 Dec): for organisers to post in the group's chat in the
 * last-order countdown (from 10 December) and on the day itself, with
 * anyone still waiting for a first gift. Never names anyone.
 */
export function lastOrderMessage(
  origin: string,
  notice: { state: "countdown"; date: string; daysLeft: number } | { state: "last-day"; date: string },
  waiting: number,
) {
  const when =
    notice.state === "last-day"
      ? "🎄 Today's the last day to order for Christmas delivery on Random Acts of Santa."
      : `🎄 ${notice.daysLeft} ${notice.daysLeft === 1 ? "day" : "days"} left to order for Christmas delivery on Random Acts of Santa: order by ${notice.date}.`;
  return [
    when,
    ...(waiting > 0 ? [`${waiting === 1 ? "1 of us is" : `${waiting} of us are`} still waiting for a first gift.`] : []),
    `Pick up a wishlist whenever you're ready: ${origin}`,
  ].join("\n");
}
