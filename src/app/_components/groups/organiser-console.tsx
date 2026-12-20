"use client";

import { MoreHorizontalIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import {
  driveMessage,
  inviteLink,
  inviteMessage,
  lastOrderMessage,
  lateWelcomeLine,
  launchMessage,
  stillWaitingMessage,
} from "~/lib/invite-message";
import { api, type RouterOutputs } from "~/trpc/react";
import { WallCard } from "../share/wall-card";
import { BannersCard } from "./banners-card";
import { DiscordLinkEditor } from "./discord-link-editor";
import { LaunchDateEditor } from "./launch-date-editor";

type Console = RouterOutputs["groups"]["manage"];

const KIND = {
  ORG: "Workplace",
  FRIENDS: "Friends group",
  COMMUNITY: "Community",
  TEAM: "Team",
} as const;
const STATUS = {
  PENDING: "Waiting for approval",
  ACTIVE: "Live",
  DISABLED: "Closed",
} as const;
const day = (d: Date) =>
  new Date(d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const RECENT_MS = 30 * 24 * 3600_000;

/**
 * Day 16: one place per group for its organisers: members, the "Bring your
 * team" invite kit, and settings. Built on shadcn/ui.
 */
export function OrganiserConsole({ groupId }: { groupId: string }) {
  // live during launch (10 Nov): today's numbers refresh every minute
  const { data: g, isLoading, error, dataUpdatedAt } = api.groups.manage.useQuery(
    { groupId },
    { refetchInterval: 60_000, refetchIntervalInBackground: false },
  );
  if (isLoading) return <p className="text-frost-soft">Loading…</p>;
  if (error || !g)
    return <p className="text-frost">{error?.message ?? "Group not found."}</p>;

  return (
    <div className="flex w-full max-w-5xl flex-col gap-8">
      <header className="flex flex-col gap-3">
        <Link
          href="/groups"
          className="text-frost-soft text-sm underline underline-offset-4"
        >
          ← Your groups
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="label-caps text-frost-soft">
            {KIND[g.kind]} · organiser
          </span>
          <Badge
            variant={g.status === "ACTIVE" ? "secondary" : "outline"}
            // frost text only on the outline badge, which sits on the night sky
            className={g.status === "ACTIVE" ? undefined : "text-frost"}
          >
            {STATUS[g.status]}
          </Badge>
          {g.status === "ACTIVE" && !g.launch.open && new Date(g.launch.opensAt) > new Date() && (
            <Badge variant="outline" className="text-frost">
              Gifting opens{" "}
              {new Date(g.launch.opensAt).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                timeZone: "Europe/London",
              })}
            </Badge>
          )}
        </div>
        <h1 className="font-expanded text-frost text-4xl leading-none font-extrabold break-words uppercase sm:text-5xl">
          {g.name}
        </h1>
        <dl className="border-frost/25 text-frost grid grid-cols-2 border-y sm:grid-cols-4">
          {[
            ["Members", g.stats.members],
            ["Joined in first 48 hours", g.stats.joinedFirst48h],
            ["Joined this week", g.stats.joinedLast7d],
            [
              g.kind === "ORG" ? "Gifts (all teams)" : "Wishlists gifted",
              g.kind === "ORG" ? "—" : `${g.stats.gifted} of ${g.stats.picked}`,
            ],
          ].map(([k, v]) => (
            <div key={k} className="py-3">
              <dt className="text-frost-soft text-sm">{k}</dt>
              <dd className="font-expanded tabular text-2xl font-extrabold">
                {v}
              </dd>
            </div>
          ))}
        </dl>
        <TodayLine g={g} updatedAt={dataUpdatedAt} />
      </header>

      {g.launch.open && <LastOrders g={g} />}

      {g.launch.open && g.stats.waiting > 0 && <StillWaiting g={g} />}

      <WallCard groupId={g.id} groupName={g.name} />

      <Tabs defaultValue="members" className="w-full">
        <TabsList>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="invite">Bring your team</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="members">
          <Members g={g} />
        </TabsContent>
        <TabsContent value="invite">
          <Invite g={g} />
        </TabsContent>
        <TabsContent value="settings">
          <Settings g={g} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/**
 * Launch morning (owner, 10 Nov): "is it working?" at a glance. Today's
 * joiners, pick-ups and gifts (UK day) and this Christmas's check-ins,
 * refreshed every minute while the page is open.
 */
function TodayLine({ g, updatedAt }: { g: Console; updatedAt: number }) {
  const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
  const parts = [
    n(g.stats.today.joined, "joined", "joined"),
    `${g.stats.checkedIn} of ${g.stats.members} checked in for Christmas`,
    n(g.stats.today.picked, "wishlist picked up", "wishlists picked up"),
    n(g.stats.today.gifted, "gift sent", "gifts sent"),
  ];
  const time = updatedAt
    ? new Date(updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })
    : null;
  return (
    <p className="text-frost-soft flex flex-wrap items-baseline gap-x-2 text-sm">
      <span className="label-caps text-gold-soft">Today</span>
      <span className="text-frost tabular-nums">{parts.join(" · ")}</span>
      {time && <span className="tabular-nums">(updated {time})</span>}
    </p>
  );
}

/**
 * Last orders (3 Dec): in the last-order countdown (from 10 December) and on
 * the day itself, the date and a message for the group's chat. The same
 * notice as the Santas' banner (season.status, worked out on the server).
 */
function LastOrders({ g }: { g: Console }) {
  const { data } = api.season.status.useQuery();
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const notice = data?.lastOrder;
  if (!notice || notice.state === "late") return null;
  const message = lastOrderMessage(origin, notice, g.stats.waiting);
  const copy = async () => {
    await navigator.clipboard.writeText(message);
    toast.success("Message copied");
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {notice.state === "last-day"
            ? "Today is the last day to order for Christmas delivery"
            : `${notice.daysLeft} ${notice.daysLeft === 1 ? "day" : "days"} left to order for Christmas delivery`}
        </CardTitle>
        <CardDescription>
          Amazon&apos;s last order date for Christmas is {notice.date}. A reminder in your group&apos;s chat
          now catches the Santas who meant to pick one up.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="last-order-message">Last orders message</FieldLabel>
          <textarea
            id="last-order-message"
            readOnly
            value={message}
            rows={6}
            className="border-input text-foreground rounded-label w-full border bg-white p-3"
          />
        </Field>
        <Button type="button" className="self-start" onClick={() => void copy()}>
          Copy message
        </Button>
      </CardContent>
    </Card>
  );
}

/**
 * Still waiting (1 Dec): once gifting is open, members taking part who
 * haven't had a gift yet, and a message for the group's chat. It reaches
 * people who stopped the reminder emails. Counts only, never names.
 */
function StillWaiting({ g }: { g: Console }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const late = g.stats.lateWelcome;
  const message = stillWaitingMessage(g, origin, g.stats.waiting, late);
  const copy = async () => {
    await navigator.clipboard.writeText(message);
    toast.success("Message copied");
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {g.stats.waiting === 1
            ? "1 member is still waiting for a first gift"
            : `${g.stats.waiting} members are still waiting for a first gift`}
        </CardTitle>
        <CardDescription>
          They&apos;re taking part this Christmas, and nobody has sent them anything yet. A nudge
          in your group&apos;s chat often does it: pick-ups hand out the lists with the fewest gifts
          first.
          {late !== null && late > 0 && (
            <>
              {" "}
              <span className="text-foreground font-medium">
                {lateWelcomeLine(g.stats.waiting, late)}.
              </span>{" "}
              Their lists go out first now.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="waiting-message">Message for your group&apos;s chat</FieldLabel>
          <textarea
            id="waiting-message"
            readOnly
            value={message}
            rows={5}
            className="border-input text-foreground rounded-label w-full border bg-white p-3"
          />
        </Field>
        <Button type="button" className="self-start" onClick={() => void copy()}>
          Copy message
        </Button>
      </CardContent>
    </Card>
  );
}

function Members({ g }: { g: Console }) {
  const utils = api.useUtils();
  const [removing, setRemoving] = useState<Console["members"][number] | null>(
    null,
  );
  const refresh = () => utils.groups.manage.invalidate({ groupId: g.id });
  const setRole = api.groups.setMemberRole.useMutation({
    onSuccess: async () => {
      toast.success("Role updated");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = api.groups.removeMember.useMutation({
    onSuccess: async () => {
      toast.success("Removed");
      setRemoving(null);
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  // only workplaces have an email column (owner, 26 and 27 Oct); site admins
  // still see emails everywhere
  const showEmail = g.kind === "ORG" || g.members.some((m) => m.email);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members</CardTitle>
        <CardDescription>
          Newest first. Joining is on trust, so check the newcomers; removing
          someone keeps their account.
          {g.kind !== "ORG"
            ? ` Members' emails stay private in ${g.kind === "FRIENDS" ? "friends groups" : "communities"}.`
            : g.status !== "ACTIVE" && " Emails show once we've approved the group."}
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              {showEmail && <TableHead className="hidden sm:table-cell">Email</TableHead>}
              <TableHead>Joined</TableHead>
              <TableHead>Wishlist</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {g.members.map((m) => {
              const recent =
                Date.now() - new Date(m.joinedAt).getTime() < RECENT_MS;
              return (
                <TableRow key={m.userId}>
                  <TableCell className="font-semibold">
                    <span className="flex items-center gap-2">
                      {m.name}
                      {recent && <Badge variant="secondary">New</Badge>}
                    </span>
                    {/* on phones the email sits under the name, so the table fits */}
                    {showEmail && m.email && (
                      <span className="text-muted-foreground block max-w-48 truncate text-xs font-normal sm:hidden">
                        {m.email}
                      </span>
                    )}
                  </TableCell>
                  {showEmail && (
                    <TableCell className="text-muted-foreground hidden max-w-56 truncate sm:table-cell">
                      {m.email ?? "—"}
                    </TableCell>
                  )}
                  <TableCell className="whitespace-nowrap">
                    {day(m.joinedAt)}
                  </TableCell>
                  <TableCell>{m.hasWishlist ? "Added" : "Not yet"}</TableCell>
                  <TableCell>
                    <Badge variant={m.role === "ADMIN" ? "default" : "outline"}>
                      {m.role === "ADMIN" ? "Organiser" : "Member"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Actions for ${m.name}`}
                        >
                          <MoreHorizontalIcon />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuGroup>
                          <DropdownMenuItem
                            onSelect={() =>
                              setRole.mutate({
                                groupId: g.id,
                                userId: m.userId,
                                role: m.role === "ADMIN" ? "MEMBER" : "ADMIN",
                              })
                            }
                          >
                            {m.role === "ADMIN"
                              ? "Make a member"
                              : "Make an organiser"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setRemoving(m)}
                          >
                            Remove from group
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>

      <AlertDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They leave {g.name} and their open pick-ups here are cancelled.
              Their account and wishlist stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                removing &&
                remove.mutate({ groupId: g.id, userId: removing.userId })
              }
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function Invite({ g }: { g: Console }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  // workplaces have their own memorable link: raosanta.uk/<domain> (23 Oct)
  const link = inviteLink(g, origin);
  const message = inviteMessage(g, origin);
  // the day gifting opens in this group (its own date or the season's)
  const opensOn = new Date(g.launch.opensAt).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  });
  const launch = launchMessage(g, origin, opensOn);
  // before the group opens: the wishlist drive (owner, 14 Nov)
  const drive = driveMessage(g, origin, opensOn);

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Send an invite</CardTitle>
          <CardDescription>
            Groups that get going in the first 48 hours take off. Send this
            wherever your people already talk.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="invite-message">Message</FieldLabel>
            <textarea
              id="invite-message"
              readOnly
              value={message}
              rows={6}
              className="border-input text-foreground rounded-label w-full border bg-white p-3"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void copy(message, "Message")}>
              Copy message
            </Button>
            <Button asChild variant="outline">
              <a
                href={`mailto:?subject=${encodeURIComponent("Join us on Random Acts of Santa")}&body=${encodeURIComponent(message)}`}
              >
                Email
              </a>
            </Button>
            <Button asChild variant="outline">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void copy(message, "Message for Teams or Slack")}
            >
              Teams / Slack
            </Button>
          </div>
        </CardContent>
      </Card>

      {!g.launch.open && (
        <Card>
          <CardHeader>
            <CardTitle>Wishlist drive message</CardTitle>
            <CardDescription>
              Until gifting opens on {opensOn}, the most useful thing is getting
              people in with their wishlists. Send this now; the &ldquo;Today&rdquo;
              line above shows who has checked in.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Field>
              <FieldLabel htmlFor="drive-message">Wishlist drive message</FieldLabel>
              <textarea
                id="drive-message"
                readOnly
                value={drive}
                rows={7}
                className="border-input text-foreground rounded-label w-full border bg-white p-3"
              />
            </Field>
            <Button type="button" className="self-start" onClick={() => void copy(drive, "Wishlist drive message")}>
              Copy wishlist drive message
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Launch day message</CardTitle>
          <CardDescription>
            Pin this in your group&apos;s chat when gifting opens, on {opensOn}.
            It answers most first-day questions before they&apos;re asked.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="launch-message">Launch day message</FieldLabel>
            <textarea
              id="launch-message"
              readOnly
              value={launch}
              rows={8}
              className="border-input text-foreground rounded-label w-full border bg-white p-3"
            />
          </Field>
          <Button type="button" className="self-start" onClick={() => void copy(launch, "Launch day message")}>
            Copy launch day message
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Poster for the kitchen</CardTitle>
          <CardDescription>
            A printable A4 poster with a QR code to join. Pin it where people
            queue for the kettle.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm break-all">{link}</p>
          {g.joinCode && (
            <p className="font-expanded text-primary text-2xl font-extrabold tracking-[0.2em]">
              {formatCode(g.joinCode)}
            </p>
          )}
          <Button asChild className="self-start">
            <Link href={`/groups/${g.id}/poster`} target="_blank">
              Open printable poster
            </Link>
          </Button>
        </CardContent>
      </Card>

      <BannersCard
        groupId={g.id}
        people={g.kind === "ORG" ? "colleagues" : g.kind === "FRIENDS" ? "friends" : "members"}
      />
    </div>
  );
}

function Settings({ g }: { g: Console }) {
  const utils = api.useUtils();
  const [name, setName] = useState(g.name);
  const [team, setTeam] = useState("");
  const refresh = () => utils.groups.manage.invalidate({ groupId: g.id });
  const rename = api.groups.rename.useMutation({
    onSuccess: async () => {
      toast.success("Renamed");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const newCode = api.groups.newCode.useMutation({
    onSuccess: async () => {
      toast.success("New code made. Old links stop working.");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const orgCode = api.groups.setOrgCode.useMutation({
    onSuccess: async () => {
      toast.success("Join code updated");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const addTeam = api.groups.addTeam.useMutation({
    onSuccess: async () => {
      toast.success("Team added");
      setTeam("");
      await refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const isOrg = g.kind === "ORG";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Gifting dates</CardTitle>
          <CardDescription>
            {g.kind === "ORG"
              ? "When your workplace (and its teams) can start picking up wishlists."
              : "When your group can start picking up wishlists."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LaunchDateEditor groupId={g.id} launch={g.launch} siteAdmin={g.siteAdmin} />
        </CardContent>
      </Card>

      {!isOrg && (
        <Card>
          <CardHeader>
            <CardTitle>Name</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                rename.mutate({ groupId: g.id, name });
              }}
            >
              <Field>
                <FieldLabel htmlFor="group-name">Group name</FieldLabel>
                <Input
                  id="group-name"
                  value={name}
                  maxLength={60}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                className="self-start"
                disabled={name.trim() === g.name || rename.isPending}
              >
                Save name
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{isOrg ? "Join code" : "Invite code"}</CardTitle>
          <CardDescription>
            {isOrg
              ? "Optional: ask new members for a code as well as their work email."
              : "Anyone with the code or link can join. Make a new one if it has spread too far."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="font-expanded text-2xl font-extrabold tracking-[0.2em]">
            {g.joinCode ? formatCode(g.joinCode) : "No code needed"}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() =>
                isOrg
                  ? orgCode.mutate({ groupId: g.id, enabled: true })
                  : newCode.mutate({ groupId: g.id })
              }
            >
              {g.joinCode ? "Make a new code" : "Require a code"}
            </Button>
            {isOrg && g.joinCode && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  orgCode.mutate({ groupId: g.id, enabled: false })
                }
              >
                Stop requiring a code
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {g.kind === "COMMUNITY" && (
        <Card>
          <CardHeader>
            <CardTitle>Discord</CardTitle>
          </CardHeader>
          <CardContent>
            <DiscordLinkEditor
              groupId={g.id}
              guildId={g.discordGuildId}
              pending={g.status === "PENDING"}
              returnTo={`/groups/${g.id}/manage`}
            />
          </CardContent>
        </Card>
      )}

      {isOrg && (
        <Card>
          <CardHeader>
            <CardTitle>Teams</CardTitle>
            <CardDescription>
              Members pick their team; their team&apos;s wishlists are offered
              first. A team lead looks after one team from its page: make
              someone lead there.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {g.teams.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {g.teams.map((t) => (
                  <li
                    key={t.id}
                    className="border-rule flex items-center justify-between gap-4 border-b py-2 last:border-b-0"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{t.name}</span>
                      <span className="text-muted-foreground text-sm">
                        {t.members} {t.members === 1 ? "member" : "members"}
                        {t.leads.length > 0 ? ` · led by ${t.leads.join(", ")}` : " · no lead yet"}
                      </span>
                    </span>
                    <Button asChild variant="link" className="shrink-0">
                      <Link href={`/groups/${t.id}/manage`} aria-label={`Open ${t.name}'s team page`}>
                        Team page
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No teams yet.</p>
            )}
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                addTeam.mutate({ groupId: g.id, name: team });
              }}
            >
              <Field>
                <FieldLabel htmlFor="new-team">New team</FieldLabel>
                <Input
                  id="new-team"
                  value={team}
                  maxLength={100}
                  onChange={(e) => setTeam(e.target.value)}
                  placeholder="e.g. Finance"
                />
                <FieldDescription>
                  Teams are only visible inside your organisation.
                </FieldDescription>
              </Field>
              <Button
                type="submit"
                className="self-start"
                disabled={!team.trim() || addTeam.isPending}
              >
                Add team
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
