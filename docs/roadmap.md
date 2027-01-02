# Roadmap: proof of concept by Nov 15, 2026; monetise in 2027

## Goals (from the owner, 15 Oct)

1. **Think beyond the brief.** Propose and build improvements the owner may not
   have thought of (see [Ideas backlog](#ideas-backlog)).
2. **Many kinds of group.** Work orgs (verified by email domain) *and* communities
   and friend groups whose members have unrelated emails, e.g. large Discord
   communities.
3. **Good UX on desktop and mobile.**
4. **Proof of concept this year, with a monetisation plan for next year**
   (subscriptions and/or affiliate revenue).

## How the work runs

- A nightly run starts around 04:50 UK time. The day's change is on `dev`,
  deployed to https://dev.raosanta.uk and tested end to end by 09:00.
- **At most one fundamental aspect of the site changes per day.** Small fixes
  found along the way can ride along.
- Each day ends with a PR into `main` and an update in the Claude chat. Nothing
  merges into `main` or deploys to prod without the owner's explicit approval.
- `dev` has its own database. Prod data is never used for testing.
- The owner's feedback on a PR takes priority over this plan.

| | Branch | Easypanel service | Database |
|---|---|---|---|
| Prod | `main` | `ras/raosanta-uk` (https://raosanta.uk) | `ras/database` → `ras` |
| Dev | `dev` | `ras/raosanta-dev` (https://dev.raosanta.uk) | `ras/database-dev` → `ras_dev` |

## Where the product is today

- **One user, one place.** `User.domain` and `User.departmentId` tie each person
  to a single work domain and department, so nobody can be in their company
  *and* a Discord server.
- **The mechanic is "random acts", not a classic draw.** Users are handed random
  wishlists (`WishlistAssignment`, optionally cross-department) and can get
  several; buying one creates a `Purchase`, and gifts get public `Kudos`.
- **Sign-in:** Google, Discord, Twitch, GitHub, Reddit and magic-link email,
  configurable from the admin pages.
- **Wishlists** are a single Amazon URL per user, with no item data on the site.

## Target model

- **Group**: `type` = `ORG` | `COMMUNITY` | `FRIENDS`. An org joins by verified
  email domain (today's Domain/Department flow); a community joins by Discord
  server membership (optionally a role); friends join by invite link or code.
- **Membership**: user ↔ group, with role (`MEMBER`, `MODERATOR`, `ADMIN`).
  One person can be in many groups.
- **Christmas season (site-wide, yearly)**: the site is exclusively for
  Christmas. One season a year, open from **mid-November to early January**
  (defaults about 15 Nov → 6 Jan, adjustable by the site admin). Groups don't
  set their own dates; they only choose a suggested budget and mixing rules.
  It keeps the **Random Acts** model, the site's key selling point: **not** a
  classic Secret Santa. There's no closed draw and no fixed 1:1 pairing: people
  pick up a random wishlist whenever they're ready and can do as many acts of
  kindness as they like.
  - *Off-season*: a countdown to opening. People can still create or join
    groups and get their wishlist ready, but no lists are handed out.
  - *Season end*: assignments are archived (the existing `archived` flag) and
    each group gets a recap; next year starts fresh.
  - Other occasions (birthdays, other holidays) belong to a separate sister
    project in future, not this site.
- **Wishlist** (one or more per user): Amazon, Throne, Etsy or any URL; Amazon
  item data read from public lists where possible.
- Existing prod data migrates into one `ORG` group per enabled domain, with
  departments kept as sub-groups.

## Plan

### Week 1: foundations and a clear view of the UX (16–20 Oct)
| Day | Date | Focus |
|---|---|---|
| 1 | Fri 16 Oct | Dev-only test login (env-gated) + Playwright smoke suite, with desktop and mobile screenshots of every page |
| 2 | Sat 17 Oct | Dev seed data: an org with departments and users, wishlists, assignments, purchases and kudos, loaded through a gated `/api/test-auth/seed` route (there's no direct DB access from CI), plus e2e tests of the wishlist flow |
| 3 | Sat 17 Oct | Prisma migrations baseline from the prod schema, so prod schema changes go through `migrate deploy` (needed before Week 2). **Pulled forward a day at the owner's request; every later day moved one day earlier.** |
| 4 | Sun 18 Oct | **Brand mark and sky (owner feedback, 17 Oct).** Rethink the logo for 2026 for design and readability while keeping the name "Random Acts of Santa", and replace or redraw the background and hanging baubles if something better suits the Christmas Post world. Use the impeccable skill and present directions before building. **Inserted at the owner's request: every later day moved one day later, using up the spare day.** |
| 5 | Sun 18 Oct | UX audit report (desktop + mobile) with screenshots, plus quick wins that don't touch the data model **Pulled forward to Sun 18 Oct at the owner's request; every later day moved one day earlier and the spare day is back.** |
| 6 | Sun 18 Oct | **Pulled forward to Sun 18 Oct at the owner's request; no run on Mon 19 Oct (weekly allowance), Day 7 was then also done on 18 Oct.** Security pass: server-side admin gating, remove or gate `/success` (shows thank-you posters' first names publicly; found in the Day 5 audit), `/debug` and `/pwa-test`; admin-only `wishlist.getAllReports` (any signed-in member can read every report with reporters' names), authorisation on every tRPC procedure, rate limits |
| 7 | Sun 18 Oct | **Done early on 18 Oct at the owner's request; every later day moved one day earlier and a second spare day added.** CI on PRs (typecheck, lint, build, e2e); a single deploy trigger so pushes stop cancelling each other |

### Week 2: groups and onboarding (18–25 Oct), the core change
*Re-planned 18 Oct (owner): profile/onboarding rework added as Day 12, shadcn/ui adoption and a two-part admin rework added as Days 15–17; later days moved accordingly. Days 6–11 were done early on 18 Oct.*

| Day | Date | Focus |
|---|---|---|
| 8 | Sun 18 Oct | **Done early on 18 Oct at the owner's request.** Data model: Group, Membership, yearly Season, plus a migration of existing domains/departments into ORG groups (rehearsed on an anonymised copy; confirm prod DB backups first) |
| 9 | Sun 18 Oct | **Done early on 18 Oct at the owner's request.** Scope every query to a group and season; tenant-isolation tests |
| 10 | Sun 18 Oct | **Done early on 18 Oct at the owner's request.** Create a group + invite links/codes (friends groups) |
| 11 | Sun 18 Oct | **Done early on 18 Oct at the owner's request.** **Org joining on trust (owner, 18 Oct: verifying work emails won't work, many organisations block outside email).** Members keep typing their work email, moved onto the new model, with lighter safeguards: an optional join code the organiser can share, organisers see who joined recently and can remove people, and a new organisation needs a site admin's OK before it goes live (**owner confirmed 18 Oct**: required while the service is free; later tied to the paid plans) |
| 12 | Mon 19 Oct | **Done (nightly run, 19 Oct).** **Profile and onboarding rework (owner, 18 Oct).** Your profile is just you and your wishlist. Nothing is ever created from an email address alone. After the profile, two journeys: **(a) Join a group**: enter an invite code or link (friends and communities), use Discord (Day 13), or enter a work email for an organisation that already exists (plus its join code when it has one). If the work email's domain isn't linked to any organisation yet, offer to **start one** (journey b); if it's a public email domain (gmail.com, outlook.com, icloud.com and the like), don't offer an organisation and point them to joining or starting a **community or friends group** instead. **(b) Start a group**: an organisation (claims a non-public email domain, waits for site-admin approval) or a friends or community group (invite code, also waits for approval). People can be in several groups and add more any time from "Your groups". The work email becomes a detail of the organisation membership, not the profile. Existing members carry on unchanged: their organisation is already a membership. Also: the existing gmail.com (and any other public-domain) "organisation" is wound down with its members kept, and membership join dates from the Day 8 backfill are re-dated from each person's earliest activity (assignments, purchases, thank-yous) or the 2025 season start, so long-standing members stop showing as recent joiners. |
| 13 | Tue 20 Oct | **Done early (19 Oct, owner asked to run Days 13–15 back to back).** **Discord joining by server.** Organisers link a community group to a Discord server (optionally a role). Members sign in with Discord and can join any linked server they belong to. Server membership uses the `guilds` scope; role checks use `guilds.members.read`; no bot needed. |
| 14 | Wed 21 Oct | **Done early (19 Oct, back to back with 13 and 15).** **Group switcher and per-group home** (mobile-first), including picking up wishlists inside friends and community groups. |
| 15 | Thu 22 Oct | **Done early (19 Oct, back to back with 13 and 14).** **Adopt shadcn/ui (owner, 18 Oct).** Init on Tailwind v4, map the Christmas Post tokens (night, label, post, gold, pine, Archivo) onto its theme, add the core components (button, input, form, dialog, alert-dialog, tabs, table, dropdown, badge, toast) and move the profile window onto it as the first real use. Document component usage in DESIGN.md. |
| 16 | Fri 23 Oct | **Done early (20 Oct, at the owner's request).** **Admin rework 1: group organiser console**, built with shadcn/ui in the Christmas Post design. One place per group: members and roles, join code, recent joiners and removal, teams (the old departments), moderation and totals. Includes **"Bring your team" (owner, 19 Oct)**: when someone starts an organisation or group, give them a ready-to-send invite message (email, Teams/Slack, WhatsApp) with their link and code, plus a printable A4 poster with a QR code for the office kitchen or noticeboard, and a simple "joined in the first 48 hours" count so organisers (and the monetisation case) can see which groups take off. **First (owner feedback, 20 Oct): Discord linking without Developer Mode.** Replace the server/role ID fields with "Connect Discord" (OAuth), then a dropdown of servers the organiser manages (owner, Administrator or Manage Server permission), shown with name and icon. **Remove the role requirement** (owner, 20 Oct): drop the role field and role checks; anyone in a linked server can join. (The `discordRoleId` column can stay unused until a bot exists.) |
| 17 | Sat 24 Oct | **Done early (nightly run, 20 Oct).** **Admin rework 2: site admin console.** Approvals, all groups and users (proper data table), sign-in providers and health. The legacy Domains and Departments screens, and the legacy domain/department/admin-scope columns, are retired once nothing reads them (with a migration). *(The screens are retired; the columns still have about 300 readers, so their removal moved to the backlog as its own change.)* |
| 18 | Sun 25 Oct | **Done early (bonus day, 20 Oct).** Yearly Christmas season: site-wide open/close (default ~15 Nov → ~6 Jan), off-season countdown and wishlist prep, end-of-season archive; per-group budget and mixing rules Includes (owner, 18 Oct): **automatically archive wishlist pick-ups from previous seasons**, so 2025 assignments stop showing on dashboards, while past gifts stay in the stamp album and totals. Also **yearly re-onboarding (owner, 19 Oct)**: keep all past data, but at the start of each season put every member, new or returning, through the same onboarding: confirm name, refresh or re-confirm the wishlist link, and confirm or change groups (workplace, team, friends, communities). Nobody picks up or is handed out until they have checked in for the current season, so lists and groups are always current. |

### Week 3: the Christmas season and wishlists (26–31 Oct)
| Day | Date | Focus |
|---|---|---|
| 19 | Mon 26 Oct | **Done (21 Oct; the nightly run was missed and run by hand in the evening).** Fair-share assignment: hand out the wishlists that have had the fewest gifts or views first, so nobody is left out; sensible limits on how many lists one person holds |
| 20 | Tue 27 Oct | **Dropped by the owner (22 Oct): built, then rolled back before merging; replaced by reminder emails (from Day 24), done 22 Oct.** Was: **Re-planned 20 Oct (Amazon Associates rules: no scraping, prices only from Amazon, no cached images).** Wish ideas without scraping: members add a few gift ideas or interests to their profile (shown, anonymously, on the gift page), and organisers set a suggested budget band per group |
| 21 | Wed 28 Oct | **Removed by the owner (22 Oct): not needed, as Santas buy from the wishlist itself and Amazon marks bought items.** Now a spare day |
| 22 | Thu 29 Oct | **Done early (bonus day, 20 Oct): affiliate links.** Freed day: confirm the gift-page approach with Amazon Associates support, then the season's tracking IDs per group |
| 23 | Fri 30 Oct | **Removed by the owner (22 Oct): anonymous questions aren't needed, for the same reason.** Now a spare day |
| 24 | Sat 31 Oct | **Email part done early (22 Oct); the "new lists to pick up" email done 24 Oct.** Still open: PWA push (needs VAPID keys set on dev and prod by the owner) |

### Week 4: engagement and launch prep (1–7 Nov)
| Day | Date | Focus |
|---|---|---|
| 25 | Sun 1 Nov | **Done early (bonus day, 22 Oct).** Public landing page refresh (mobile-first); onboarding itself moved to Day 12 |
| 26 | Mon 2 Nov | **Done early (25 and 27 Oct).** Gift-received confirmation (25 Oct) and a thank-you feed for each friends and Discord group (27 Oct) |
| 27 | Tue 3 Nov | **Done early (28 Oct).** Privacy-friendly analytics for the monetisation case: affiliate clicks, funnel, group growth |
| 28 | Wed 4 Nov | **Done early (29 Oct).** Accessibility + mobile pass |
| 29 | Thu 5 Nov | **Done early (30 Oct).** Performance pass |
| 30 | Fri 6 Nov | **Done early (31 Oct).** Privacy and legal: data export/delete, terms, affiliate disclosure, cookies. Privacy policy commitments (18 Oct): automatic deletion of accounts not signed into for 24 months, self-service data export and delete, and a 16+ confirmation at sign-up. |

### Week 5: launch (8–15 Nov)
| Day | Date | Focus |
|---|---|---|
| 31 | Sat 7 Nov | **Done early (1 Nov).** Full regression on dev + launch checklist |
| 32 | Sun 8 Nov | **Done early (2 Nov).** Fixes from regression |
| 33 | Mon 9 Nov | Release candidate → prod (with the owner's approval) |
| 34 | Tue 10 Nov | **Done early (2 Nov). Wall of Kindness (owner, 27 Oct).** A group's thank-yous turned into a shareable page and image, under festive names only (no real names, no gifts' details), for organisers to post on Discord, Slack or LinkedIn. Works for every kind of group, any time in the season ("so far") and as the end-of-season recap. Builds on the share cards and the per-group thank-you feed. Organisers only; small groups (under 3 thank-yous) can't make one |
| 35 | Wed 11 Nov | **Spare day** (gained by working ahead on 18 Oct): launch support, last fixes, or an extra feature from the backlog |
| 36 | Thu 12 Nov | **Spare day** (gained by working ahead on 18 Oct): launch support, last fixes, or an extra feature from the backlog |
| 37 | Fri 13 Nov | **Spare day** (gained by working ahead on 18 Oct): launch support, last fixes, or an extra feature from the backlog |
| 38 | Sat 14 Nov | **Spare day** (Amazon-only this year, owner 18 Oct): launch support, last fixes, or an extra feature from the backlog |
| 39 | Sun 15 Nov | **Spare day** (Discord bot moved to the backlog, owner 20 Oct) |

## Monetisation (2027; this year only collects the evidence)

- **Affiliate**: tag outbound Amazon links (and other retailers with programmes).
  The data this year (clicks per member, conversion where reported) shows what
  that revenue is worth. Constraints to respect: Amazon disclosure rules, and no
  affiliate links in emails.
- **Free tier**: friend groups and small communities, so the site grows by word of mouth.
- **Paid "Community" tier** (e.g. large Discord servers): Discord bot,
  role-gated joining, custom branding, sub-groups, moderation tools.
- **Paid "Workplace" tier** (per org, per Christmas season): SSO/domain verification,
  department mixing, admin reports, charity/CSR wishlists, Slack/Teams reminders,
  invoicing.
- **Optional extras**: supporter tips, sponsored charity drives.
- Decide in January using this year's numbers. Stripe integration is a 2027 task,
  not part of the proof of concept.

- **New organisations and pricing (owner, 18 Oct).** While Random Acts of Santa
  is free, every new organisation needs the site owner's approval before it
  goes live. Once paid plans exist, approval should come with choosing a plan
  instead.

## Ideas backlog

- **Auto-approve rules** (idea, 20 Oct): approve friends groups straight away
  while they are small (say under 15 members), and keep manual approval for
  workplaces and communities, so the November rush doesn't queue behind one
  admin.

- **Discord bot (owner, 20 Oct: backlog, owner is considering a bot with
  wider functionality).** Would enable: a role dropdown and role-gated
  joining for community groups, `/santa join` and `/santa status`, and
  reminders posted in a channel. Not in the 2026 plan.

- **2027: wishlists beyond Amazon** (Throne, Etsy, any URL), taken off the 2026 plan by the owner on 18 Oct.

Suggestions beyond the brief, to schedule when the owner agrees:
- **Address privacy as a selling point**: Amazon wishlists can ship to the owner
  without showing the address; make that the default and explain it.
- **Throne support**: Throne is widely used by streamers and Discord creators,
  so it fits the communities target well.
- **Charity wishlists**: orgs add a shelter's or school's wishlist to the pool
  (good for workplace CSR and the paid tier).
- **Budget bands / gift ideas**: built and dropped by the owner on 22 Oct
  (Santas buy from the list itself). Kept instead: a tip to list-makers to
  add things at a range of prices.
- **Calendar (.ics) export** for season opening, last-order-for-Christmas and season close.
- **"Shipped / arrived" tracking** with a nudge if nothing has arrived by a date.
- **Streaks and badges** for Random Acts (gentle gamification, opt-in).
- **Slack/Teams app** for the workplace tier.
- **Stale-wishlist detection**: private, empty or broken lists, plus a nudge to the owner.
- **Year-in-review recap** each January: gifts given per group, kudos highlights, an "opens again in November" reminder (good for return visits and next year's sign-ups).
- **Shareable "Wall of Kindness"**: scheduled as Day 34 (owner, 27 Oct).
- **Mobile header**: the floating "Join Santa" button covers headings on phones;
  the cookie banner fills half the screen (Day 4).
- **Copy refresh**: done on the 2026 design day (17 Oct).
- **Session refresh race**: Auth.js refreshes a session's expiry once a day; parallel
  requests at that moment can briefly read as signed out (seen in testing). Worth a
  retry in the client session provider, or a longer `updateAge` (Day 5).
- **Stamp album (yearly)**: built 18 Oct (see the log). Still to do: a 2027 stamp
  design each year, a sponsored stamp in 2027, and possibly showing a member's
  album to their group.
- **Share cards**: built on 18 Oct (see the log). Next: an "I collected the 2026
  stamp" card, and counting clicks back from shared links.
- **Hero cancellation mark**: strike a gold cancellation across the hero stamp's
  corner, to bring the franking device back into the lockup (finish-review idea,
  18 Oct).
- **Nobody left out**: highlight wishlists with no gifts yet as the season ends, and let generous members (or the org, via CSR budget) pick them up.
- **Late gifts welcome**: built 16 Dec (see the log), as a priority rather
  than a filter.
- **Late-gift count for organisers**: built 20 Dec (see the log).

## Log

- **Day 0 (15 Oct):** created `ras/database-dev`; dev env now points at it with
  `PRISMA_DB_PUSH_ON_START=true`; reset `dev` to `main` (old dev saved as
  `dev-backup-2026-10-15`); fixed the Next 16 / next-auth dependency conflict
  that had broken every deploy since March (#16), plus the dev DB setup (#17).
  Both merged and deployed to prod (`434cc10`): healthy, 158 users intact.
  Goals expanded (above) and the plan rewritten around them. Owner: Random Acts
  (not a classic Secret Santa) is the key selling point, so there is no draw mode;
  the site is Christmas-only, with one season a year (mid-Nov → early Jan). Other
  occasions belong to a future sister project.
- **Day 1 (16 Oct):** dev-only test login (`/api/test-auth/login`, gated by
  `ENABLE_TEST_LOGIN` + `TEST_LOGIN_SECRET`, limited to `@e2e.raosanta.test`
  users, 404 otherwise) and a Playwright suite (desktop 1280×800 + Pixel 7):
  30/30 passing on dev. Run with `E2E_TEST_LOGIN_SECRET=… npm run test:e2e`.
  Note: full-page screenshots don't extend the fixed dark background, so
  lower sections look faded; the UX audit uses viewport screenshots.

- **Day 2 (17 Oct):** `/api/test-auth/seed` (same gate) creates a deterministic
  org: 3 departments, 15 members with wishlists, 30 assignments, 15 purchases,
  kudos, plus a "giver" for tests. Seed data stays on dev for browsing. New e2e
  tests: request 3 wishlists → mark one gifted; kudos feed; admin with data.
  The tests found two real bugs, both fixed: (1) `/api/auth/session` sent the
  httpOnly **session token** and the full user record to the browser
  (security); (2) on mobile the cookie banner covered modal buttons, so
  "Confirm Purchase" couldn't be tapped until cookies were dismissed.
- **Day 3 (17 Oct, pulled forward):** versioned Prisma migrations. Baseline
  `0_init` from the current schema; `PRISMA_SCHEMA_SYNC=migrate` runs
  `migrate deploy` on start and baselines an existing `db push` database only if
  it exactly matches the schema (otherwise reports drift and changes nothing).
  Dev switched to `migrate` and baselined cleanly (`/api/health` shows `0_init`).
  Prod still unset; switching it on is a one-line env change for the owner to approve.
  Guide: `docs/DATABASE_MIGRATIONS.md`. All later days moved one day earlier.
- **Extra day (17 Oct): 2026 design, "Christmas Post"** (#25, waiting for
  approval). Done with the impeccable skill: PRODUCT.md, a chosen direction,
  the build, the design detector, an independent finish review, then DESIGN.md.
  - **Look.** Night-navy sky and baubles kept, cream parcel-label surfaces,
    postal red for actions only, gold postmarks with the 2026 season mark,
    Archivo in place of Inter.
  - **Public home.** Live rounded totals (under 10 hidden). The server now
    decides signed-in vs signed-out, so the marketing no longer flashes.
  - **Signed-in home.** Wishlists shown as parcel labels; kudos as postcards.
  - **Checks.** 36/36 e2e pass on dev. The e2e run caught a stacking bug: the
    new cookie strip covered the buttons in mobile dialogs. Fixed.
  - **Admin.** Pages are not restyled yet; they're a candidate for the UX
    audit day.
- **17 Oct, late:** the owner merged #24 (project skills) and #25 (design).
  Prod auto-deployed from `main` and serves the new design; `/api/health` is
  healthy with 158 users. Owner feedback: the logo may be rethought for design
  and readability as long as the name stays "Random Acts of Santa", and the
  background or baubles can change if something better suits 2026. That became
  Day 4. Every later day moved one day later, which uses up the spare day.
- **Day 4 (18 Oct): brand mark and sky** (#26, waiting for approval). This
  answers the owner's message: rethink the logo but keep the name, and the
  background can change.
  - **Options.** Three logo directions (stamp, postmark roundel, gift tag) and
    three skies (current baubles, quiet night, hanging post) were drawn side by
    side. The owner was asleep, so A + 3 were built and the others are in the
    PR to choose from.
  - **Logo.** A perforated stamp with a red bauble. The name sits beside it in
    mixed case on two lines, and the year is on the stamp.
  - **Icons.** New icons and favicon replace the Santa emoji (a third-party
    Twemoji image). Also a social preview image and Open Graph tags.
  - **Sky.** Hanging-post clusters pinned to the edges (about 11 KB, was 186 KB).
  - **Plumbing.** `scripts/brand/build.mjs` generates every asset. The service
    worker cache is bumped, and the manifest no longer says "Secret Santa".
  - **Found along the way.** The corner postmark caused sideways scroll at
    1024px and 360px. Fixed.
  - **Review.** The finish review needed two rounds; the first was rejected for
    unclean screenshots. All fixes applied: the phone sky clears Sign in, the
    year is never under 10px, the lockup fits from 320px, and the label header
    is one title.
  - **Checks.** 36/36 e2e on dev.

### Tomorrow: Day 5 (Mon 19 Oct), UX audit
A desktop and mobile walk-through of every page, signed out, signed in and as
an admin. It ends with a written report and screenshots, then the quick wins
that don't touch the data model. Known items to include:
- admin pages still in the old style;
- the sign-in modal's leftover grey skeleton styles;
- dev offers only Google sign-in, so the email option is untested there;
- the "Domain" scope label in the kudos feed (call it "Organisation").
- **Extra (18 Oct, at the owner's request): stamp album.** The owner's choices:
  build it now, collect a stamp by giving *or* thanking, and back-fill 2025.
  - **The album.** One stamp per season on the signed-in home: 2025 is the star,
    2026 the bauble, and there's an empty "next Christmas" slot. A toast fires
    when this season's stamp is collected.
  - **How seasons are worked out.** From purchase and thank-you dates, with a
    season running 1 August to 31 July, so there's no schema change. Hidden
    kudos don't count. It moves onto the Season model when that lands
    (Week 3).
  - **Plumbing.** `stamps.getMyAlbum` returns your own activity only. The seed
    gives the test giver a December 2025 thank-you, and the e2e test checks the
    album before and after a gift.
- **Extra (18 Oct, at the owner's request): share cards.** Two cards, both
  1200×630 images generated on the server.
  - **Giving card.** Offered right after marking a gift as Gifted: a parcel
    label to a colleague, from Santa, address withheld, franked SENT.
  - **Thank-you card.** Offered after posting kudos: the message plus the first
    photo. Its public page shows every photo.
  - **Pages and links.** Public pages at `/sent/<code>` and `/thanks/<code>`
    carry previews for Slack, Teams and Discord, are noindex, and count views.
    Hidden thank-yous return 404.
  - **Database.** A new `ShareCard` table (additive migration
    `add_share_cards`). Cards never show names, departments, the gift or an
    address.
  - **Sharing later.** "Share this act" on gifted parcels and "Share" on your
    own postcards.
  - **Checks.** e2e: 38/38 on dev. A thank-you with a real photo upload was
    checked on dev.
  - **Group totals (same PR, at the owner's request).** Organisers (site
    admins, the organisation's domain admin, the department's admin) see "Your
    Christmas so far" on the home page.
  - **What the organisation or team card shows.** This season's rounded gifts,
    thank-yous and members (under 10 shows as "Under 10" and can't be shared),
    under a name the organiser chooses.
  - **Live link.** The card at `/team/<code>` is live, so the same link always
    shows the latest total.
  - **Database.** A second additive migration, `share_card_groups`, adds
    `groupKey` and `label` and extends the kind enum.
- **Day 5 (18 Oct, pulled forward): UX audit.** Report in
  `docs/ux-audit-2026-10-18.md`.
  - **Coverage.** Every page on desktop and Pixel 7, in four states (signed
    out, new member, member with gifts, admin), plus an axe scan of each.
  - **Fixed today.** Pinch-zoom was blocked on every page; the privacy policy
    text was near-invisible; the thank-you photo picker was unlabelled and
    unreachable by keyboard. Also: a branded 404 page, the email sign-in pages
    restyled, "Domain" renamed to "Organisation", and small contrast fixes.
  - **Moved on.** `/success` publicly shows thank-you posters' first names,
    added to Day 6. The admin area is still in the 2025 style, proposed for its
    own day or folded into Day 13. The privacy policy is a 2025 template, for
    Day 29 with the owner's wording.
- **Extra (18 Oct, at the owner's request): privacy policy.** A new UK GDPR
  policy written from what the code actually does.
  - **Owner's choices.** Controller: the owner, contact privacy@raosanta.uk.
    Users must be 16+. Accounts are kept until deleted, or after 24 months
    without a sign-in. Hosting and photo storage are in the UK or EU.
  - **Cookie banner.** No analytics run, so it is now an essential-cookies
    notice; the old "accept optional analytics" choice is gone.
  - **Sign-in window.** It no longer refers to terms of service that don't
    exist.
  - **Data minimisation.** The wishlist API no longer sends a wishlist owner's
    name to the member buying for them.
  - **Owner actions.** Create the privacy@raosanta.uk mailbox, cap server log
    retention at 30 days in Easypanel, and check whether the ICO data
    protection fee applies.
- **Day 6 (18 Oct, pulled forward; no run on Mon 19 Oct): security pass.**
  - **Holes closed.** Any signed-in member could make themselves an
    organisation admin, list every user with emails, see every wishlist link,
    and create, edit, disable or delete organisations and departments. All
    organiser APIs now refuse members and check the target is in the
    organiser's own organisation or department. Domain and department admins
    can no longer act on fellow or more senior organisers, or on themselves.
  - **Public feed.** The kudos feed sent posters' real names, profile photos,
    departments and private purchase notes to anyone, even though the page
    only showed festive names. It now sends none of that; organisers still
    see names for posts they can moderate.
  - **Removed.** `/success`, `/debug`, `/pwa-test`, `/api/test-logging` and
    unused procedures, including `wishlist.getAllReports`. `/admin` is gated
    on the server (members get the 404 page).
  - **Rate limits.** Per person, in memory (single container): 60 mutations a
    minute overall, plus hourly caps on wishlist requests, reports, thank-yous,
    share cards and new-organisation setup.
  - **Still open.** Anyone can join an organisation, or set up a new one and
    become its admin, by typing a work email they don't own. The owner decided
    against email verification (most organisations block outside email); Day 11
    adds trust-based safeguards instead. `/api/images/*` serves any key in the photo bucket.
- **Day 7 (18 Oct, pulled forward): CI.** One workflow, `.github/workflows/ci.yml`,
  replaces "Lint Code" (which pushed auto-fix commits to PR branches) and
  "Auto Deploy".
  - **Every PR and push:** typecheck, lint, Prisma schema check and build.
  - **Pushes to dev/main:** deploy only after the checks pass, one deploy per
    branch at a time. The deploy job waits until `/api/health` reports a
    process started after its webhook call, so a second push queues behind
    the first instead of cancelling its build.
  - **Pushes to dev:** the Playwright suite (desktop + Pixel 7) runs against
    dev once it's live; the report is kept for 14 days.
  - **Needs the owner:** add the `E2E_TEST_LOGIN_SECRET` repo secret (the same
    value as dev's `TEST_LOGIN_SECRET`); until then only the public e2e tests
    run in CI. Claude can't set GitHub secrets.
  - **Owner decision (18 Oct):** no work-email verification; Day 11 is now
    trust-based joining with lighter safeguards.
- **Owner decision (18 Oct, after Day 7):** new organisations need a site
  admin's approval before they go live, while the service is free; later this
  ties into the paid plans. Built on Day 11.
- **Day 8 (18 Oct, pulled forward): groups data model.** Additive migration
  `groups_and_seasons`: new `Season`, `Group` (kinds ORG, TEAM, COMMUNITY,
  FRIENDS; status PENDING, ACTIVE, DISABLED; optional join code) and
  `Membership` (MEMBER or ADMIN) tables. Nothing existing is changed or
  removed.
  - **Backfill, in the migration.** Every organisation becomes an ORG group:
    enabled ones ACTIVE, disabled ones DISABLED, and domains used by members
    or departments with no organisation record PENDING. Each department
    becomes a TEAM group under its organisation; members and their admin
    roles become memberships. Seasons 2025 and 2026 (15 Nov to 6 Jan).
  - **Rehearsal.** On a scratch MariaDB with deliberately messy data
    (mixed-case and padded domains, orphan departments, admins of groups
    they aren't in, a department with no domain) and re-run to prove it is
    idempotent. No anonymised prod copy: Claude has no prod database access.
  - **Kept in step until Day 9.** `src/server/groups.ts` mirrors profile
    saves, new organisations, admin department and role changes, and
    organisation enable, disable or delete into groups. The old fields stay
    the source of truth until Day 9 moves queries over.
  - **Before prod.** The owner confirms a fresh prod database backup before
    this merges; the migration runs on prod's next start.
- **Day 9 (18 Oct, pulled forward): scoping by group.** Who people give to,
  read and manage now comes from group memberships, not the legacy domain
  and department columns (still kept in step for the admin screens).
  - **One module:** `src/server/scope.ts`, plus admin permissions rebuilt on
    ADMIN memberships (site admin stays a flag on the user).
  - **Wishlist hand-outs.** Team first, then the rest of the organisation,
    then strangers. Strangers come only from other *approved* (ACTIVE)
    organisations, and members of a pending or disabled organisation can't
    pick up lists or post thank-yous.
  - **Also on groups:** team and organisation kudos feeds, which organisers
    see real names, moderation, the admin member and link lists, and the
    organisation and team share-card totals.
  - **Isolation tests** (`e2e/isolation.spec.ts`): the seed adds a rival
    approved organisation and a member of a pending one. Tests prove:
    - hand-outs stay inside the organisation until you ask for strangers;
    - feeds never cross organisations;
    - a rival organiser can't list or change the other organisation's
      members;
    - pending members can't take part.
  - **Seasons.** Group totals and stamps were already per season;
    per-season wishlists and archiving are Day 15 (season open and close),
    to avoid hiding last Christmas's lists before the season machinery
    exists.
- **Day 10 (18 Oct, pulled forward): start a group and invite people.**
  `/groups` lets anyone signed in start a friends or community group, join
  one with a code or link, and (as organiser) share the invite, make a new
  code or leave. `/join/<code>` is the invite page: signed-out visitors can
  sign in and come straight back (email sign-in now returns to the page you
  were on). Codes are 8 characters with no look-alike letters, shown as
  XXXX-XXXX, and accepted with or without the dash, in any case, or as a
  pasted link.
  - **Approval.** New groups start PENDING (owner's rule while it's free).
    People can join, but gifting waits for a site admin.
    `groups.setStatus` exists; the approval screen is Day 11.
  - **Limits.** Up to 10 groups per person; per-person rate limits on
    starting groups (5 an hour) and joining (20 an hour).
  - **Not yet.** Picking up wishlists inside a friends or community group
    comes with the group switcher (Day 13).
  - **Tests.** `e2e/groups.spec.ts`: start a group, invite page signed out,
    a friend joins with a lower-case dashed code, organiser-only code, wrong
    code 404.
- **Day 11 (18 Oct, pulled forward): organisations on trust.** No email
  verification (owner, 18 Oct); instead:
  - **Approval.** New organisations wait for a site admin. Setting one up
    now creates it as waiting, not live. The new `/admin/approvals` screen
    lists waiting, live and closed organisations and friends or community
    groups, with Approve, Close and Re-open. Approving an organisation also
    switches on its legacy Domain row, so the older screens agree.
    Members of a waiting organisation see a "waiting for approval" note and
    can't pick up lists yet.
  - **Join code.** Optional: organisers can require a code from new members
    (Admin overview: "Require a join code", "Make a new code", "Stop
    requiring a code"). Profile setup asks for it only when the
    organisation has one. Existing members are never asked.
  - **Recent joiners.** Organisers see who joined their groups in the last
    30 days and can remove someone from the organisation. Their account
    stays; their organisation, department, admin role and open wishlist
    pick-ups are cleared.
  - **Closed organisations** can't be joined.
  - **Tests.** `e2e/org-trust.spec.ts`: code required (rejected without,
    accepted lower-case and dashed), joiner listed and removed, and a new
    organisation is waiting (412 on hand-outs), then approved on the
    Approvals screen.
- **Re-plan (owner, 18 Oct evening).** The profile is too tied to work email
  for friends and communities, so Day 12 is now the profile and onboarding
  rework: profile = you and your wishlist, then "Join a group" by work email,
  invite code or Discord, with several groups allowed. shadcn/ui is adopted
  on its own day (15) before a two-part admin rework (16 organiser console,
  17 site admin console, legacy Domains/Departments retired). Everything
  else moved three days later; the release candidate is now Wed 11 Nov with
  four spare days after it.
- **Owner decision (18 Oct):** Amazon wishlists only this year. "Wishlists
  beyond Amazon" is off the 2026 plan (backlog for 2027); later days moved
  one day earlier and the freed day is a fifth spare day.
- **Owner feedback (18 Oct, after Day 11 went live).**
  - "Joined in the last 30 days" lists members from 2025: the Day 8 backfill
    gave memberships without a profile-completion date the backfill time.
  - A gmail.com "organisation" exists because people entered personal email
    as work email.
  - Both are fixed in Day 12. Last season's pick-ups still on dashboards are
    archived by the season work on Day 18.
- **Owner decision (18 Oct): two onboarding journeys.** Never create an
  organisation automatically from an email. After the profile (you and your
  wishlist): join a group (invite code, Discord, or a work email for an
  existing organisation), or start one. An unlinked work domain prompts
  "start an organisation?", but public email domains are pointed to
  community or friends groups instead. Written into Day 12.
- **Day 12 (Mon 19 Oct, nightly): profile and onboarding rework.**
  - **Profile is just you and your wishlist.** The profile window (name and
    Amazon wishlist) replaces the old one that mixed in work email,
    departments and setting up domains. Saving it the first time takes you
    to Your groups.
  - **Join your workplace** (on Your groups): enter a work email to join an
    existing organisation, plus its join code when it has one; a wrong code
    gets a clear message. If the domain isn't on the site, it offers "Start
    <domain>": you become its organiser and it waits for approval. Personal
    email providers (gmail.com, outlook.com, icloud.com and about 40 more)
    get "That's a personal email address" and are pointed to friends and
    community groups.
  - **Never automatic.** Organisations are never created from an email
    address any more: syncing a profile only joins existing ones. Once in a
    workplace you can pick your team or leave it.
  - **Home without a live organisation** shows "Join a group to start
    gifting", or "waiting for approval" for a pending one.
  - **API.** Removed `profile.completeProfile`, `updateProfile` and
    `setupNewDomain`. Added `profile.saveProfile` and
    `groups.myOrganisation`, `joinOrganisation`, `startOrganisation`,
    `setMyTeam` and `leaveOrganisation`.
  - **Data migration `onboarding_cleanup`** (rehearsed on a scratch
    MariaDB):
    - re-dates the Day 8 backfilled memberships from each person's earliest
      activity (2025 season start if none), so long-standing members stop
      showing as recent joiners;
    - removes public-email-domain "organisations" (e.g. gmail.com), with
      their departments and Domain rows. Members keep their accounts,
      wishlists and history; site admins keep their role.
  - **Tests.** New `e2e/onboarding.spec.ts`: profile, then join workplace
    and pick team; personal email pointed to communities; unknown domain,
    then start an organisation, which is waiting. `org-trust.spec.ts`
    moved to the new API.
  - **Still single-workplace.** One organisation per person for now (the
    legacy domain column); any number of friends and community groups.
    Multiple workplaces would come with retiring the legacy columns (Day 17)
    if wanted.
  - **Next: Day 13 (Tue 20 Oct), Discord joining by server.**
- **Day 12 merged to prod (19 Oct, owner approved).** The `onboarding_cleanup`
  migration ran on prod. Owner liked the "Bring your team" idea: added to
  Day 16 (organiser console).
- **Owner decision (19 Oct): yearly re-onboarding.** Keep old data; every
  member re-does onboarding each season (wishlist and groups confirmed)
  before taking part. Added to Day 18 (Christmas season).
- **Day 13 (19 Oct, pulled forward): Discord joining by server.**
  - **Organisers** of a community group link it to a Discord server ID (and
    optionally a required role ID) from its card on Your groups. One server
    links to one group; ids are validated.
  - **Members** get "Join with Discord" on Your groups. "Find my Discord
    communities" lists linked servers they're in and joins with one click,
    re-checking the server and role. If Discord isn't connected (or was
    connected before the new permission), "Connect Discord" links it to the
    current account and comes back.
  - **Under the hood.** Discord sign-in now asks for `guilds` and
    `guilds.members.read`; tokens are saved on every Discord sign-in and
    refreshed when they expire. Migration `group_discord` adds
    `Group.discordGuildId` (unique) and `discordRoleId`.
  - **Privacy policy** updated (19 Oct): we check servers and roles only
    when asked and don't keep the list.
  - **Testing.** Dev has no Discord sign-in, so e2e covers linking (valid,
    invalid, duplicate, non-organiser) and the "connect Discord" prompt; the
    real server check needs a manual try on prod.
  - **Later.** A server picker instead of pasting ids (needs the
    organiser's managed servers), and a bot for channel reminders (Day 25).
- **Day 14 (19 Oct, pulled forward): group switcher and gifting in friends
  and community groups.**
  - **Switcher.** The home page has a "Gifting in" tab row when you're in
    any friends or community group: Workplace (if you have one) and each
    group. The last choice is remembered per browser.
  - **Group home.** Each group's tab shows its name and member count, a
    "Pick up a wishlist" button (fewest-gifted first, never yourself or
    someone you already hold), and your parcels from that group with "Open
    wishlist" and "Mark as gifted". Waiting or closed groups explain why
    there's no button.
  - **Under the hood.** `wishlist.requestFromGroup`; `getMyAssignments`
    takes an optional group (default: workplace pick-ups only). Migration
    `assignment_group` adds `WishlistAssignment.groupId`.
  - **Tests.** `e2e/group-home.spec.ts`: a friends group can't hand out
    while waiting (412), a friend joins with the code, a site admin
    approves, then a member switches tab, picks up, gifts, and gets "no
    more wishlists" once the group is exhausted.
  - **Later.** Thank-yous and totals per friends/community group (Day 27
    kudos per group); fair-share limits (Day 19).
- **Day 15 (19 Oct, pulled forward): adopt shadcn/ui.**
  - **Init.** `shadcn init` with the Radix base and "nova" style
    (`components.json`, `src/lib/utils.ts` on clsx + tailwind-merge).
  - **Theme on our tokens.** shadcn's theme variables are mapped onto the
    Christmas Post tokens in `globals.css` (label-stock surfaces, post-red
    primary, rule borders, gold focus ring, 6px radius; one theme). Init's
    global base overrides (body background, default border colour, Geist
    font) were removed so the rest of the site is unchanged.
  - **Components:** button, input, label, field, dialog, alert-dialog, tabs,
    table, dropdown-menu, badge and separator, with buttons and inputs
    resized to 44px.
  - **First real use:** the profile window is now a shadcn `Dialog` with
    `Field`s. A first-time profile can't be dismissed (Escape and clicking
    outside are blocked); editing can.
  - **DESIGN.md** documents when and how to use the components.
  - **Fixed along the way.** The CLI added a bogus `cn` npm package and
    imported from it; removed and pointed at `~/lib/utils`.
  - **Not yet.** Toasts stay on react-hot-toast; the admin rework (Days 16
    and 17) is the first big consumer.
  - **Next: Day 16 (nightly), the group organiser console, including "Bring
    your team".**
- **Owner feedback (20 Oct, 01:41): Discord linking.** Pasting IDs with
  Developer Mode is too technical. Day 16 starts with a "Connect Discord"
  button and a dropdown of manageable servers; a role dropdown needs a bot
  (Day 25), since user OAuth can't list role names.
- **Owner decision (20 Oct): no Discord bot for now.** Remove the Discord role
  requirement (Day 16); the Discord bot day comes off the plan and goes to the
  backlog, and the freed day becomes a spare.
- **Day 16 (20 Oct, pulled forward): organiser console and "Bring your
  team".**
  - **Discord linking without Developer Mode.** Organisers press "Connect
    Discord" and pick from a dropdown of the servers they own or manage
    (name and icon; checked with Discord when saving). The role requirement
    is gone and the scope is now just `identify email guilds`.
  - **Organiser console** at `/groups/<id>/manage` (shadcn/ui), reached from
    "Manage group" and "Manage workplace" buttons:
    - **Members:** newest first with a "New" badge (last 30 days), email,
      joined date and wishlist status; make or unmake organiser (friends
      and community groups; at least one organiser is kept); remove with a
      confirmation (a workplace removal takes them out of the organisation,
      account kept).
    - **Bring your team:** a ready-made invite message (copy, email,
      WhatsApp, Teams/Slack) and a printable A4 poster with a QR code
      (`/groups/<id>/poster`).
    - **Stats:** members, joined in the first 48 hours, joined this week, and
      wishlists gifted in friends and community groups.
    - **Settings:** rename (friends and community), invite or join code,
      Discord, and teams for workplaces (list and add).
  - **Privacy policy** updated (20 Oct) for the Discord change.
  - **Tests.** New `e2e/organiser-console.spec.ts` (manage members, invite
    message, poster QR, non-organisers blocked); `discord.spec.ts` rewritten
    for the picker (connect first, own servers only).
  - **Next: Day 17 (nightly), the site admin console;** the legacy Domains
    and Departments screens are retired.
- **Day 16 merged to prod (20 Oct, owner approved).**
- **Day 17 (20 Oct, nightly run): site admin console.**
  - **Site admins only.** `/admin` is now just for site admins. An organiser
    who opens it goes to their own console (Day 16); anyone else gets the
    404. The top-right "Admin" button is now "Site admin" and only shows for
    site admins.
  - **Rebuilt on shadcn/ui** with a ruled tab bar: Overview, Approvals,
    Groups, People, Wishlists, Kudos and Sign-in.
    - **Overview:** groups waiting for approval and reported wishlist
      problems, with links; people, wishlists, joined this week, picked up and
      gifts sent; groups by kind (live, waiting, closed); health (database,
      migrations, schema sync, running since); sign-in options on or off.
    - **Approvals:** cards with confirm-before-close and a link to each
      group's console.
    - **Groups:** every group except teams, with search, kind and status
      filters, members, who started it, and actions (open console, approve,
      close).
    - **People:** search by name or email, 25 a page, their groups (organiser
      marked), wishlist, pick-ups and gifts; make or remove a site admin and
      delete an account, both confirmed. You can't change or delete yourself.
  - **Retired:** the Domains and Departments screens, the old users screen
    (department and admin-scope editing) and the old overview with its
    per-domain table. The Wishlists, Kudos and Sign-in pages are unchanged
    inside the new frame; restyling them is a polish item.
  - **Legacy columns** are not dropped yet (about 300 readers); see the
    backlog.
  - **Tests.** New `e2e/admin-console.spec.ts` (overview, groups search to
    console, people actions, access rules). `org-trust`, `signed-in` and
    `wishlist` specs updated for the new screens.
  - **Next: Day 18, the Christmas season** (open and close, archive last
    season's pick-ups, yearly re-onboarding).
- **Day 17 merged to prod (20 Oct, owner merged).**
- **Bonus day (20 Oct, owner's request): legacy organisation model retired.**
  - **Gone:** the `Domain` and `Department` tables, `User.domain`,
    `departmentId` and `adminScope`, the DOMAIN and DEPARTMENT admin levels,
    and `Group.departmentId`. Workplaces and teams are only groups and
    memberships now; organisers are ADMIN memberships, and `adminLevel` is
    just SITE or USER.
  - **Migration `retire_legacy_org`:**
    1. Archives the old rows into `_legacy_Domain`, `_legacy_Department` and
       `_legacy_UserOrg`, which keep their data and have no foreign keys.
    2. Re-runs the Day 8 backfill as a safety net.
    3. Moves group share cards onto group ids.
    4. Drops the old schema.

    It was rehearsed on a scratch MariaDB with organisers, team admins, a
    missing team and a missing membership. All were carried over correctly,
    and the database matched the schema afterwards.
  - **Code:**
    - The old `user` and `domain` admin routers are deleted.
    - Joining, starting and leaving a workplace and choosing a team write
      memberships directly. `groups.addTeam` replaces `profile.createDepartment`.
    - Kudos feed scopes are now team, workplace and site.
    - Wishlist "from" labels and stats, sharing, the admin wishlist list and the
      dev seed read groups. The compiler confirms nothing reads the old fields.
  - **Behaviour changes:**
    - Leaving a workplace now only deactivates workplace pick-ups; friends and
      community pick-ups stay.
    - The kudos moderation badge reads "Organiser" or "Site admin".
  - **Later:** drop the `_legacy_*` archive tables after the 2026 season (one
    small migration).
- **Faster CI merged (20 Oct, #45).** Desktop and mobile e2e run in
  parallel, each in its own test email subdomain. A dev run takes about
  5½ minutes, down from 13–15.
- **Bonus day (20 Oct, owner's request): Amazon affiliate links.**
  - **Rules followed (Associates operating agreement and policies):**
    - Tagged links sit only on public pages, and the full referring page
      address is sent with the click.
    - An "Affiliate link" label and the disclosure sit next to every link,
      and the pages around links have real content.
    - No redirects through our own site.
    - No rewards for using links, and no commission sharing.
    - The owner's own friends groups stay off.
  - **Gift pages** (`/gift/<token>`): one fixed, unguessable, signed-out page
    per wishlist, group and season. It shows the tagged link, the
    disclosure and gifting guidance. It shows no names, groups or emails,
    and it never 404s during the season.
  - **Admin (`/admin/affiliate`):**
    - a master switch (off until the owner turns it on);
    - the default tracking ID `raosanta04-21`;
    - defaults by kind (workplaces off, communities and friends on);
    - per-group On/Off/Default and a tracking ID per group and season.
    Tracking IDs are created by hand in Associates Central.
  - **Members** see a note on group pages explaining the links. A site
    footer and the privacy policy carry the disclosure.
  - **Owner decisions (20 Oct):** only site admins switch it for now; a
    paid opt-out for communities may come in 2027. Gift pages stay fixed
    rather than expiring.
  - **To do:** confirm with Amazon Associates support that a public gift
    page at an unguessable, unindexed address counts as publicly
    available. Days 20 and 21 were re-planned so nothing reads or scrapes
    wishlists.
- **Affiliate compliance pass merged (20 Oct, #47).**
  - "Ad · Affiliate link" labels sit above the link.
  - Live tracking IDs are used only on raosanta.uk.
  - Gift pages are `noindex, follow`.
  - `docs/AFFILIATE_COMPLIANCE.md` lists the rules and where each is handled.
  - The owner sent Amazon an example gift page.
- **Bonus day (20 Oct, owner's request): Day 18, the Christmas season.**
  - **Season dates:** 15 Nov to 6 Jan by default, editable on
    `/admin/season`, which also shows how many members have checked in.
    - Before the season opens, members see a countdown and get their
      wishlist ready, but pick-ups are refused.
    - Site admins can open a group early from the Groups tab menu, for
      testing or for the owner's Amazon example group.
  - **Yearly check-in (owner, 19–20 Oct).**
    - Every member, including those who joined in October, confirms their
      wishlist ("keep" or "use a different one") and reviews their groups
      once a season.
    - Until then they can't pick up and their list isn't handed out.
    - A new member's first profile counts as their check-in.
  - **Archiving:**
    - Pick-ups from before 1 Aug 2026 were archived by migration. The app
      keeps archiving lazily as seasons roll over.
    - Within a season, nobody is given the same list twice.
    - Past gifts stay in the stamp album.
  - **Gift pages are untouched** by dates, check-ins and archiving, so the
    example sent to Amazon stays live. A page whose owner deletes their
    account now says the list is gone instead of returning 404.
  - **Not built yet** from the original Day 18: per-group budgets and
    mixing rules. Budgets move to Day 20, which already has organiser
    budget bands; mixing rules go to the backlog.
  - **Next: Day 19 (nightly), fair-share assignment.**
- **Day 18 merged to prod (20 Oct, owner approved).**
- **Two independent reviews (20 Oct, owner's request), then pre-season fixes.**
  - Two separate read-only reviewers each checked the code against the
    owner's decisions. Both confirmed the main rules hold:
    - no draw;
    - organisations only started explicitly, then approved;
    - `/admin` access;
    - the legacy model fully gone;
    - where tagged links appear;
    - season and check-in guards on every pick-up route.
  - **Critical:** a wishlist could only ever be given to a person once, so
    returning members' pick-ups would have failed from 15 Nov. Now it's once
    per season (migration `pre_season_fixes`).
  - **Also fixed:**
    - buyers no longer receive owner IDs, which an organiser could map to
      names;
    - emptied groups close instead of being deleted, so gift pages survive;
    - the default tracking ID can't be shared with a group;
    - strangers' lists only come from open workplaces;
    - leaving a group releases your pick-ups;
    - wishlist links lose their query string, so nobody's own `?tag=`
      rides along;
    - `/api/health` no longer shows exact counts;
    - "open early" lasts one season;
    - removing someone from a workplace only removes them from that one;
    - thank-yous can only be tied to a gift you received;
    - season dates are validated.
  - **Owner decisions:** gift pages keep the wishlist they were made for, and
    members' emails stay hidden from organisers until a group is approved.
  - **Not changed (noted):** a few legacy members may still hold two
    workplace memberships; this needs a look at prod data.
- **Day 19 (21 Oct, nightly run done by hand in the evening): fair-share
  hand-outs.**
  - **One shared picker for every route:** initial, additional, other
    teams, other organisations, and friends and community groups. It hands
    out lists in this order:
    1. fewest gifts received this season;
    2. then fewest current holders;
    3. then at random, so ties don't always favour the same person.

    Previously each route sorted by current holders only, with no random
    tie-break on the workplace routes, so the same lists came up first
    every time.
  - **Holding limit:** at most 5 un-gifted lists per person at once, across
    all groups. Pick-ups are trimmed to the room left and refused with a
    clear message when full; gifting frees a place.
  - **Not done:** "views" as a fairness signal. We don't record when lists
    are opened (gift pages are deliberately untracked). Gifts and holders
    cover the intent.
  - **Built on #49**, the pre-season fixes, which is still waiting for
    approval: both change the same pick-up code.
  - **Tests:** new `e2e/fair-share.spec.ts` with an eight-person group. A
    gifted list waits behind the ones with no gifts; a sixth pick-up is
    refused; gifting frees a place.
  - **Next: Day 20, gift ideas and budget bands** (re-planned 20 Oct).
    Members add a few gift ideas to their profile, shown anonymously on the
    gift page, and organisers set a suggested budget band per group.
- **Day 19 and pre-season fixes merged to prod (21 Oct, owner approved).**
  #49, then #50; the `pre_season_fixes` migration ran cleanly on prod.
- **Day 20, gift ideas and budgets (22 Oct, nightly): built, then dropped.**
  - PR #51 was closed unmerged. The owner's reasoning: Santas buy what's on
    the wishlist, so neither is needed. What's kept is a tip, shown where
    members add their list, to include things at a range of prices.
  - **Dev repair:** reverting removed Day 20's migration file, but the dev
    database had applied it. On startup, schema sync then reported
    "foreign-history" and refused to migrate (the public health e2e caught
    it). Dev now carries two dev-only migrations, the restored file and a
    drop of its two columns, so its history is recognisable and its schema
    matches main. They are never merged into main.
  - **Lesson:** never revert an applied migration by deleting its file. Undo
    it with a new migration on the same branch.
- **Reminder emails (22 Oct, owner's choice to replace Day 20; pulled
  forward from Day 24).**
  - **Hourly job inside the app**, started from `src/instrumentation.ts`, so
    there's no external scheduler and prod needs no new secret. It sends:
    - from two weeks before gifting opens, a nudge to members who haven't
      checked in for this Christmas (otherwise their list isn't handed out);
    - in gifting's first week, "gifting is open" (worded for checked-in or
      not);
    - a gift check-in: 4 to 14 days after a Santa marked a gift to
      someone's list, if they haven't posted a thank-you since, a gentle
      "has anything turned up?" email. It's at most one a fortnight, and
      never goes to people nobody has sent anything. (First built as an
      email on the day of the gift; the owner changed it the same evening
      because that spoils the surprise. Migration `gift_check_in` renames
      the email kind.)
  - **Safety:**
    - every email is claimed in `EmailLog` before it's sent, so it goes once
      even if the job overlaps itself;
    - at most 100 per kind per run;
    - test and `.test` addresses are never emailed;
    - dev has no SMTP, so it only logs.
  - **Opting out:**
    - each email has a signed "Stop reminder emails" link (the page needs a
      button press, so mail scanners can't unsubscribe anyone);
    - one-click `List-Unsubscribe` for mail apps;
    - a "Reminder emails" checkbox in the profile.

    Sign-in links always go. The privacy policy now covers reminders.
  - **Small:**
    - `markPurchase` no longer returns the list owner's id to the buyer;
    - the shadcn Checkbox was added (the shadcn CLI keeps adding a stray `cn`
      package and import, so that's fixed by hand each time).
  - **Migration** `email_reminders`, rehearsed on a scratch MariaDB.
  - **Tests:** `e2e/email-reminders.spec.ts` drives the job at pretend dates
    through a test-only endpoint. It checks:
    - the nudge goes only to people who haven't checked in, once;
    - "gifting is open" skips anyone who opted out;
    - nothing goes on the day of a gift, nor to someone who already said
      thanks, nor to anyone nobody has sent anything; the check-in goes
      once, days later;
    - the stop link and one-click work;
    - the profile checkbox works.
  - **Owner, 22 Oct: Days 21 (duplicate-gift claims) and 23 (anonymous
    questions) are removed.** Santas buy from the wishlist itself. Both are
    now spare days.
  - Day 25 was then done the same evening as a bonus day (below).
- **Day 25 early (22 Oct, bonus day, owner's request): landing page refresh.**
  - **Owner's choices:** lead with everyone through three ways in, and show
    the season dates on the parcel label.
  - **Hero:**
    - "Send someone a Christmas gift without ever knowing their address";
      the body names workplace, community and friends.
    - The label reads "To: Someone in your group" and gains a Posting row
      ("Opens 15 November", then "Open until 6 January", then "Closed until
      next November"), all read live from the season settings.
    - Under the buttons: "Been before? Sign in and check in for Christmas
      2026…", where "Sign in" opens sign-in.
  - **Three ways in:** a new label-stock sheet for workplace, Discord
    community and friends, each with its Group and Join with field rows, plus
    "Organising one? … Start a group".
  - **Route and small print brought up to date:**
    - no departments; start with up to three from your team; hold up to
      five at a time;
    - thank-you postcards and the yearly stamp;
    - new answers for "When does it run?" and "Is it free?" (affiliate
      links, stated plainly);
    - the closing line follows the season.
  - **Phones:** the opening line is shorter and the paragraph is normal
    size, so the label's airmail edge shows on the first screen.
  - **Finish review** (impeccable's reviewer) made six fixes:
    - no kicker above door titles;
    - the proof line went back under the buttons, clear of the postmark;
    - the inline Sign in works;
    - pick-up and join-code copy matches the code;
    - PRODUCT.md, DESIGN.md and the surface brief now record the owner's
      22 Oct decisions.
  - **Next (nightly, 23 Oct): Day 24's remainder,** PWA push notifications
    and a "new lists to pick up" email. Then Day 26 onwards as planned.
- **Home page rethink (22 Oct, same evening, owner's request): the stamp rack.**
  - **Owner's ask:** think past last year's copy; ask visitors what they're
    there for and pitch to them; scroll animation; the sell matters most.
  - **Concept:** chosen from three structures dealt by impeccable's concept
    roll.
  - **The rack:** "Who's posting?" with two rows of rubber stamps. First,
    which group: workplace, Discord server, or friends and family. Second,
    "I've been invited" or "I'm organising it". That gives six audiences
    (owner: each kind of group has organisers and users).
  - **What each combination re-prints:** the parcel label's To line (franked
    again), the headline, four worries answered, four steps, the button,
    and the small print (minus anything already answered).
  - **Shareable:** `?for=<group>-<join|run>` opens on one pitch, so a Discord
    admin can post the members' version. Older `?for=` values still work.
  - **Motion:**
    - stamps press;
    - the pitch re-prints;
    - sections are posted in as they scroll into view, and the route's line
      draws station by station;
    - reduced motion shows everything at rest.

    DESIGN.md's motion rules are updated to match.
  - **Phones:** a compact address strip under the rack carries the To line
    and the frank, because the label is below the fold.
  - **Also:**
    - signed-out visitors no longer see an empty "No thank-yous yet" box;
    - copy claims were checked against the code, which removed a Discord
      role-gating claim (role gating isn't built yet).
  - **Finish review:** two rounds, all fixes applied.
- **Any Amazon store (22 Oct, owner):** wishlists from every Amazon store
  are now accepted (.com, .de, .fr, .co.jp, .com.au and the rest), not just
  amazon.co.uk. Copy says "Amazon wishlist" everywhere.
  - Only amazon.co.uk links carry the affiliate tag (it's a UK Associates
    account); other stores' lists open straight on Amazon, with no gift
    page.
  - Look-alike domains are refused.
  - There was no earlier record of an international check: the code had
    accepted amazon.co.uk only.
- **Amazon.com affiliate links (23 Oct, owner's request).**
  - The owner opened a US Associates account (default `raosanta-20`, plus
    `raosanta01-20` to `09-20`).
  - Lists on amazon.com now open from gift pages tagged with the group's
    US ID, or the US default.
  - Admins set a UK and a US ID per group per season, and both defaults.
  - The pool holds both stores, told apart by the -21 or -20 ending.
  - Migration `affiliate_us_store` adds the store to group IDs, the US
    default and the owner's US IDs.
  - This is 23 Oct's one fundamental change, so the 04:50 nightly run does
    wrap-up only.
- **US affiliate links merged to prod (23 Oct, owner approved),** as #54. The
  `affiliate_us_store` migration ran cleanly.
- **Wishlist opens and the store report (23 Oct, owner's request).**
  - **What's counted:** clicking a link to Amazon (from a parcel, or the
    gift page's button) sends a beacon to `/api/track/open`. It records the
    Amazon store, whether the group had affiliate links on, whether the link
    was tagged, and whether it came from a gift page.
  - **Privacy and compliance:** no cookies and no third parties. Links are
    untouched (no redirect, so the referrer stays visible, as the Associates
    rules require). The same click within 30 seconds counts once.
  - **Admin › Affiliate › Wishlist opens:** a table of stores (lists on
    file, opens, tagged, missed) sorted by missed, so the top row is the next
    Associates programme worth joining. Also the most-opened groups, and
    opens versus pick-ups.
  - **Privacy policy and cookie banner** now say this ("No tracking cookies").
  - **Migration:** `wishlist_opens`.
  - **Fundamental changes:** this is a second one on 23 Oct, at the owner's
    request.
- **Invite routes (23 Oct, owner's request; bonus).** Each kind of group has
  its own way in, and the invite is carried through sign-in and the profile.
  - **Workplace:** a memorable link, `raosanta.uk/<domain>` (e.g.
    raosanta.uk/acme.co.uk). The work email is the first and biggest
    question, plus the join code if the organisation requires one (the
    `?code=` in a link pre-fills it).
    - Then sign-in (the email-link option is pre-filled with the work
      email), then auto-join, then the profile, then "You're in", with a
      nudge to other groups.
    - Owner: no emailed verification code, because company mail filters
      often block it. Unknown domains are the usual 404.
  - **Discord community** (`/join/CODE` of a server-linked group):
    - "Continue with Discord" only, with "Sign in another way" for existing
      accounts;
    - joined automatically if you're in the server; otherwise told to join
      the server and retry;
    - then other communities on your servers are suggested.
    - Joining such a group by code alone is now refused, because the code
      skipped the server check.
  - **Friends:** joined automatically from the code, with no button; then
    the profile, without leaving the invite.
  - **Also:** organiser invite messages and the workplace poster use the new
    links.
  - **Invite routes PR #56** opened (built on #55, so merge #55 first),
    awaiting approval. Dev e2e passed 16/16 on desktop and mobile. The
    Discord route needs one manual try on dev.
- **Open tracking PR #55** opened, awaiting approval (checks green).
- **Nightly run, 23 Oct 04:50:** spent on the owner's bonus work above (no
  roadmap item).
  - **Next (nightly, 24 Oct):** Day 24's remainder, PWA push notifications
    and a "new lists to pick up" email.
- **Merged and live on prod (23 Oct, owner approved):** #55 open tracking,
  #56 invite routes, and #57, a warning when someone signs in to a workplace
  invite with their work email ("most companies block emails from us").
  The sign-in box is no longer prefilled with the work email.
- **Nightly run, 24 Oct: Day 24's "new lists to pick up" email.**
  - While gifting is open, people who have picked up a list this season hear
    about new members' wishlists that haven't had a gift yet.
    - A list counts as new if its owner joined or checked in since the last
      email; it doesn't count if they already hold it.
    - At most one a week, and never within a week of "gifting is open".
    - Never to people who only receive: giving stays optional and nobody is
      chased.
  - Runs with the hourly reminders. Migration `20261024040000_new_lists_email`
    adds the `NEW_LISTS` email kind. Profile and privacy copy mention it.
  - **PR #58** opened, awaiting approval. Dev e2e passed on desktop and
    mobile; the new spec and the reminders spec passed 20/20 against dev.
  - PWA push left for later: it needs VAPID keys in dev's and prod's
    environment (an owner action), so it isn't scheduled until those exist.
  - **Next (nightly, 25 Oct): Day 26,** gift-received confirmation and a
    per-group thank-you feed. This includes a one-tap "Something arrived"
    from the gift check-in email, which tells the Santa their gift landed
    without asking for a written thank-you.
- **Merged and live on prod (24 Oct, owner approved):** #58, the weekly
  "new wishlists to pick up" email (migration applied on prod 25 Oct).
- **Nightly run, 25 Oct: Day 26's gift-received confirmation.**
  - A few days after a Santa marks a gift (never on the day), the person it
    was for sees "A Santa sent you something" on their home page. Each gift
    has "It's arrived" and "Say thank you". The card shows dates and status
    only, never the Santa or their note.
  - The Santa's parcel then says "It arrived. Thank you, Santa!" (group
    view) or "Arrived" (workplace view).
  - A thank-you for a gift also marks it arrived. The thank-you form is now
    linked to the gift (before, it never passed one).
  - The gift check-in email's button is now "Something's arrived". It's a
    signed link to /arrived, where a button confirms without signing in
    (opening the link changes nothing). There's no check-in for a gift
    already confirmed.
  - Migration `20261025050000_gift_received` adds `Purchase.receivedAt`.
    The privacy policy is updated.
  - New e2e spec `gift-arrived.spec.ts`. Dev CI is green (91 passed on
    desktop).
  - **Next (nightly, 26 Oct): Day 26's remainder,** a thank-you feed for
    each friends and Discord group, then Day 27 (analytics for the
    monetisation case).
  - **Backlog idea:** "landed" as the headline number. Gifts that arrived,
    not just gifts marked, for the homepage counter, organisers' share cards
    ("38 parcels landed at Acme") and the 2027 monetisation pitch.
  - **Backlog idea:** a "last order date" nudge before each Amazon store's
    Christmas delivery cut-off, for lists still waiting, sent only to
    people who are gifting.
- **Pre-launch review (26 Oct evening, owner's request; nightly routine moved
  into the owner's chat).** A careful read of everything shipped since the
  20 Oct review (#49 to #59): fair-share, reminder and new-lists emails,
  "It's arrived" links, invite routes, UK/US affiliate links and open
  tracking. No draw, group isolation and the affiliate rules still hold.
  - **Fixed (PR into main):**
    - **Reminder emails could be lost for the whole season.** A reminder was
      logged as handled even when it wasn't sent: with no SMTP server set
      (logged "skipped") or when sending failed. The check-in nudge and
      "gifting is open" go once a season, so a missing or broken mail
      setting on 1 Nov would have used them up. Now nothing is logged
      without SMTP, a failed send is retried next hour, and three failures
      in a row stop the run until the next hour. The server log warns at
      start-up when SMTP isn't set.
    - **The five-list limit is gone (owner, 26 Oct).** The review found it
      could be dodged by archiving; the owner then asked where it came from.
      It wasn't theirs: "sensible limits on how many lists one person
      holds" was written into the Day 19 plan on 15 Oct. People can now pick
      up and gift as many lists as they like; lists with the fewest gifts
      still go first. Home page and PRODUCT.md copy updated.
    - **The public thank-you feed linked a thank-you to its gift.** It sent
      each post's gift id, so a Santa could match it to their own gift and
      learn the recipient's account id (the 20 Oct review hid that id from
      Santas). The gift id and the moderator's id now only go to people who
      can moderate the post. The line under a thank-you now says "Thanking
      their Santa for a gift" (it named the poster themselves before).
    - Thank-you photos are capped at about 2 MB each on the server (the
      form already shrinks them to 0.5 MB), so oversized uploads can't tie
      the server up.
    - **Friends invites (owner, 26 Oct).** Since 23 Oct, opening a friends
      invite link while signed in joined you with no button, and organisers
      of approved groups saw every member's sign-in email. Now a signed-in
      visitor taps "Join <group>", and friends groups never show members'
      emails to organisers (site admins still see them). Discord invites
      still join on arrival, because the server check decides.
    - **Reminder emails only to this season's members (owner, 26 Oct).**
      Last year's members never agreed to today's data handling, so no
      reminder goes to anyone until they have checked in for this Christmas
      or signed up during it. The check-in nudge now only reaches people who
      signed up this season without adding a wishlist. Privacy policy
      updated.
  - **For the owner:**
    - **Prod email settings.** Reminders send through `EMAIL_SERVER_HOST`
      and `EMAIL_FROM` in prod's environment, not the sign-in email set up
      in the admin pages. Check both are set on ras/raosanta-uk before the
      check-in nudges start on 1 Nov.
  - **Noted, not fixed (low risk):**
    - Two workplace pick-up requests at the same moment (one person, two
      tabs) can fail with an error if both pick the same list.
    - `raosanta.uk/<domain>` shows whether a company is on the site and how
      many colleagues have joined, including organisations still waiting for
      approval.
    - Anyone can open a gift page's Amazon link repeatedly to inflate the
      open counts (one per page every 30 seconds).
    - Picking up strangers' lists loads every member of every other
      organisation into memory: fine now, worth a look in the Day 29
      performance pass.
    - Undo purchase works on any past gift, including ones that arrived and
      were thanked.
  - **For Day 30 (privacy):** last year's members who don't come back now
    get no emails at all. Their accounts still hold their data; the planned
    24-month inactive deletion covers them, and the Day 30 run should say
    so in the policy.
  - **Next (nightly, 27 Oct):** Day 26's remainder, a thank-you feed for
    each friends and Discord group.
- **Merged and live on prod (26 Oct evening, owner merged #60):** the
  pre-launch review fixes and the owner's three decisions.
- **Nightly run, 27 Oct: Day 26's remainder, a thank-you feed for each
  friends and Discord group.**
  - The thank-you feed on the home page now has a tab for each approved
    friends or community group you're in, next to Team, Organisation (now
    only shown if you have a workplace) and Site.
  - A group's tab shows thank-yous for gifts given in that group, plus
    thank-yous its members posted without naming a gift. A thank-you for a
    gift from someone's other group stays out of it.
  - Only the group's members (and site admins) can read a group's feed;
    anyone else gets a 404.
  - The feed follows the gifting tabs: pick a group to gift in and the
    feed switches to that group's thank-yous.
  - Feed tabs are 44px tall now (touch target rule) and scroll sideways
    when there are many groups.
  - Also fixed: after joining a group still waiting for approval, the
    "waiting for approval" note no longer shows twice.
  - New e2e spec `group-thanks.spec.ts`.
  - Also fixed a flaky test: `gift-arrived` built its "tampered" link by
    swapping the token's first character for an x, which left it valid
    whenever the token already started with x (about 1 run in 64).
  - **Open question for the owner (from 26 Oct):** should Discord
    community organisers stop seeing members' emails too, like friends
    groups?
  - **Backlog idea:** let friends and community organisers hide thank-yous
    in their own group's feed. Today only workplace organisers and site
    admins can moderate.
  - **Next (nightly, 28 Oct): Day 27,** privacy-friendly analytics for the
    monetisation case: affiliate clicks, the sign-up funnel and group
    growth, with no cookies or third parties.
- **Merged and live on prod (27 Oct, owner approved #61):** the thank-you
  feed for each friends and Discord group.
- **Owner decisions (27 Oct evening):**
  - **Discord community organisers no longer see members' emails**, like
    friends groups. Only workplace organisers do (once approved), and site
    admins everywhere. Small change, PR into main.
  - **Wall of Kindness** goes on the plan as Day 34 (Tue 10 Nov), so it's
    ready when gifting opens on 15 Nov.
- **Merged and live on prod (28 Oct, owner approved #62):** community
  organisers no longer see members' emails.
- **Email fixes (28 Oct, owner's request).**
  - **Reminder emails now use the same email account as sign-in links.**
    Sign-in links send with the email sign-in set up in Admin › Settings
    (Gmail OAuth2 on prod); reminders only read the `EMAIL_SERVER_*`
    environment variables, which prod doesn't have, so they would never
    have sent. Both now share `src/server/email/smtp.ts`: the environment
    variables if set, otherwise the Admin › Settings account. Changes there
    are picked up within 5 minutes.
  - **Daily cap on reminders:** at most 300 in any 24 hours
    (`REMINDER_DAILY_LIMIT`), so they never use up the mailbox's sending
    allowance (a free Gmail account sends about 500 a day) and block
    sign-in links. The rest wait for the next hourly run.
  - **Gmail authorisation in Admin › Settings was broken twice over.**
    - It asked Google to return to `/admin/settings`, which isn't a
      registered redirect URI, so Google refused ("redirect URI is wrong").
      It now always uses `/oauth2/callback` (the page built for this) and
      shows the address to register.
    - Coming back from Google, the page only finished if a flag set before
      the trip was still on, which a page load always clears, so the new
      login was dropped. It now finishes on return and saves the token
      straight onto the email sign-in.
  - **Owner action:** in Google Cloud › APIs & Services › Credentials,
    open the OAuth client (the one sign-in uses, ending `…ddshn6bt`) and
    add `https://raosanta.uk/oauth2/callback` and
    `https://dev.raosanta.uk/oauth2/callback` under Authorised redirect
    URIs. Checked 28 Oct: only `/api/auth/callback/google` is registered.
  - **The Google OAuth app is in "Testing" (owner, 28 Oct).** While it is,
    only listed test users can use "Sign in with Google" on prod, and the
    Gmail token expires 7 days after it's issued. Owner action: publish it
    (Google Auth Platform › Audience › Publish app), then re-authorise Gmail
    once in Admin › Settings, clicking through Google's "unverified app"
    warning for the restricted Gmail permission (only the owner sees it).
    Sign in with Google needs no review.
  - **Suggested before 15 Nov (owner to decide):** send email from a
    raosanta.uk address through a transactional email service (Resend,
    Postmark or SES; SPF and DKIM in DNS), or at least a Gmail App
    Password, instead of Gmail OAuth: higher limits, better delivery, no
    expiring token. Works with the existing Basic SMTP option.
  - **Noted:** if an email account is ever set up on dev, dev would send
    real reminder emails to dev's users. Dev has none today.
- **Nightly run, 28 Oct: Day 27, Admin › Insights.**
  - A site-admin page for the 2027 monetisation case, counted from what
    the site already records. Nothing new is tracked: no cookies, no
    third parties, no events, counts only.
  - **The season's funnel:** members, checked in, in a group, picked up,
    gifted, received, said it arrived, thanked; each person once per step,
    with the share of the step before and of those checked in.
  - **By kind of group** (workplaces, communities, friends): groups live
    and started, groups that "took off" (5+ members in their first 48
    hours), members, Santas, gifts, gifts per member, arrived, tagged
    opens. This is the evidence for the Workplace and Community plans.
  - **Week by week** from a few weeks before gifting opens: new members,
    group joins, new groups, check-ins, pick-ups, gifts, arrivals,
    thank-yous, wishlist opens, tagged opens.
  - **Affiliate opens:** total, tagged, from gift pages, missed. Purchases
    and earnings stay in Amazon's Associates Central.
  - **Past seasons** can be picked (2025 has pick-ups); "Download CSV"
    exports it all for the January decision.
  - Privacy policy: a line on these totals.
  - New e2e spec `insights.spec.ts`.
  - **Not done (on purpose):** no visitor or page-view counts. That would
    need new tracking; the sign-up funnel starts at a finished profile.
    If page views are wanted later, a cookieless self-hosted counter
    (e.g. Plausible or Umami, self-hosted on Easypanel) is the option.
  - Also fixed a flaky test: the dev server's own hourly reminder run
    (3 minutes after each deploy) could land mid-test and send a gift
    check-in the test said shouldn't go. Scheduled runs now leave e2e test
    users to the test-only route.
  - Dev CI was slow on the first run (10 minutes, 2 retries) after the
    Easypanel server restarted at about 02:57 UTC; a re-run of the same
    commit took the usual 4 to 6 minutes.
  - **Past seasons (owner, 28 Oct):** 2025 can be read too. Counts that
    didn't exist yet show as "not recorded" (—), never 0: check-ins (from
    2026), "it arrived" (25 Oct 2026) and wishlist opens (23 Oct 2026).
    The funnel skips those steps, and "In a group" isn't used for past
    seasons (today's memberships). A note on the page says what's missing
    and that 2025 group joins are estimated (dated from each person's first
    activity, or 1 Nov 2025, when groups replaced domains).
  - **Next (nightly, 29 Oct): Day 28,** accessibility and mobile pass.
- **Merged and live on prod (28 Oct, owner approved #64):** Admin ›
  Insights, including past seasons.
  - Dev CI for its last commit failed on page-load timeouts across
    unrelated tests (16 to 21 minutes instead of 4). A re-run of the same
    commit passed (99/99 mobile, 98/99 desktop), so the code was fine. The
    shared Easypanel server stalls requests now and then (one plain GET to
    dev took 60 s, one to prod 6.5 s) while its CPU is idle. Suspects for
    the owner to check: the `cloudflare-tunnel` container (reconnects), and
    traffic to the `websites/cezz` WordPress site and its database (about
    300 MB each in a few hours, possibly a crawler).
- **Fix (28 Oct): the wishlist-opens report skips deleted groups before
  ranking.** Opens keep a deleted group's id, so its top-30 list could fill
  with deleted groups (dev deletes its test groups) and drop live ones;
  this made `opens.spec.ts` flaky. Prod never deletes groups, so its report
  was right, but now the top places only go to groups that exist.
- **Merged and live on prod (28 Oct, owner merged #65):** the opens
  report only ranks groups that still exist.
- **Nightly run, 29 Oct: Day 28, accessibility and mobile pass.**
  - **New e2e spec `a11y.spec.ts`:** axe (WCAG 2.2 A/AA, which includes
    24px touch targets) on every main page at desktop and Pixel 7. That
    covers the home page (three of the six pitches), privacy, invites
    (friends and workplace), 404, a member's home and groups, the profile
    window, the organiser console (all tabs) and poster, and all ten admin
    pages. It also checks that no page scrolls sideways on a phone. Serious
    or critical problems fail CI from now on, and every finding is written
    to `test-results/a11y/<project>.json` in the CI artifact.
  - **Found and fixed (all were serious or critical):**
    - Organiser console: the "Live" badge was near-white on cream.
    - Tabs everywhere (shared component): inactive tabs were ink at 60%;
      now the muted ink, 5.7:1.
    - Admin › Approvals: the selected tab pointed at a panel that didn't
      exist; the list now sits in the active tab's panel.
    - Admin › Wishlists: the workplace filter was white text on white.
    - Admin › Kudos: Hide buttons were white on yellow-600 (2.9:1); now
      yellow-700 (4.9:1).
    - Tables (shared component): wide tables that scroll sideways (Insights
      and Affiliate on phones) couldn't be scrolled from the keyboard; a
      table now takes focus while it overflows.
  - **Checked by hand:** the palette's contrast. Everything used for text
    passes; gold ink (3.5:1 on label) is only used for postmark graphics.
    Keyboard on the public home page: every control can be reached in
    order with a visible focus ring, each stamp row is one stop with arrow
    keys, and nothing traps focus.
  - Public pages already passed every rule, including best practices.
  - **Next (nightly, 30 Oct): Day 29,** performance pass.
- **Nightly run, 30 Oct: Day 29, performance pass.**
  - **Measured first** (prod, public home page, empty cache): 418 KB of
    script (one 360 KB "vendors" file holding every library, admin-only
    ones included), six `/api/auth/session` calls, and thank-you photos
    fetched at 828px wide for 350px cards. Server time is small: about
    250 ms from the test machine for any page or API call, nearly all of
    it the network. Signed in, the home page loaded its data as a chain
    of round trips after the page arrived: the session, then the season,
    then the groups, then the lists.
  - **Changed:**
    - Removed the custom webpack setting that forced every library into
      that one file; Next splits scripts per page again. Public home
      page: 418 KB to 310 KB of script (-26%); admin-only code no longer
      loads for visitors.
    - One SessionProvider (there were two, nested), given the server's
      session: no session calls on load (was six).
    - `getSession()`: one session lookup per page render, shared by the
      layout, the page and server-side tRPC calls (was up to three).
    - The signed-in home page fetches what it shows on the server (season,
      profile, groups, lists, stats, gifts to you, stamps, totals), so it
      arrives with the page. The browser's query client now uses the
      shared setup (superjson, 30 s before data counts as stale), which is
      what lets it pick that data up.
    - Thank-you photos ask for the size they're shown at (384px on
      desktop rather than 828px, about a quarter of the bytes).
  - **Found on the way:** the first try streamed the prefetches still
    pending, so the server rendered "loading" and the browser the page:
    React hydration errors on every signed-in page (e2e caught all 10).
    The server now waits for them (fast local reads). The wishlist panel
    read `window` while rendering, and showed dates in the browser's time
    zone; both fixed.
  - **Not changed (and why):** the database. Every page and API call
    answers in about the network's round trip, so queries aren't the
    bottleneck today. Picking up strangers' lists still loads every
    candidate into memory; worth a look if the site grows a lot. Pages
    that were static (privacy, sign-in screens) now render per request,
    because the layout reads the session; they're cheap.
  - **Tests:** dev CI 105/105 on desktop and on mobile (run 41008803145).
    The first deploy failed with a network error downloading npm packages
    on the server; one re-run built fine.
  - **Next (nightly, 31 Oct): Day 30,** privacy and legal: data export and
    delete, terms, affiliate disclosure, cookies, 24-month inactive
    deletion, 16+ confirmation.
- **Nightly run, 31 Oct: Day 30, privacy and legal.**
  - **Your data (`/account`, linked from the footer and the privacy
    policy):** download everything held about you as one JSON file
    (profile, sign-in methods, groups, check-ins, pick-ups and gifts, gifts
    sent to you, thank-yous and photos, share cards, reminder emails).
    Nobody else is named in it and no sign-in tokens are included. Delete
    your account by typing "delete": it goes straight away with everything
    in it, including thank-you photos in storage and the wishlist link on
    old gift pages. Groups you started stay for their members. Site admins
    must hand over admin access first. The admin console's delete now does
    the same clean-up (it used to leave photos in storage).
  - **16+ confirmation:** a first profile needs "I'm 16 or over" (stored as
    `ageConfirmedAt`). Existing members aren't forced; they can confirm it
    when they edit their profile.
  - **24-month inactive deletion:** new `lastSeenAt`, refreshed at most once
    a day when a signed-in session is used. Existing members are backfilled
    from their latest activity (session, profile, pick-up, gift, thank-you,
    check-in), no earlier than 1 Nov 2025, so the first deletions can't
    happen before Nov 2027. The hourly schedule deletes up to 50 at a time;
    site admins and test users are never touched by it.
  - **Terms (`/terms`):** a plain-English draft: who it's for, how gifting
    works, being kind, groups, affiliate links, liability (with the
    consumer-law carve-outs), leaving, England and Wales law. **Owner:
    please read before it goes to prod.**
  - **Privacy policy (31 Oct):** rights now point to self-service export
    and delete; retention explains the 24-month rule and how existing
    members are counted (and that last year's members who don't return get
    no emails); the age section says new members confirm it; "what we
    collect" lists the two new dates.
  - **Already in place, checked:** the Amazon Associates disclosure is in
    the footer, on gift pages and in the policy; cookies are essential-only
    and listed.
  - **Migration:** `20261031050000_privacy` (two nullable columns, a
    backfill, an index). Applied on dev ("migrated").
  - **Found on the way:** the first dev run had profile saves failing
    (500) on a new member's first request: the unawaited last-seen update
    raced the save on the same row. Signing in now sets `lastSeenAt` and
    the daily refresh is awaited. The 16+ error also stayed visible after
    ticking the box; fixed.
  - **Tests:** new `account.spec.ts` (16+ rule, export, self-delete, admins
    can't, 24-month clean-up deletes only the stale account); a11y now
    covers `/terms` and `/account`. Dev CI 110/110 on desktop and on
    mobile (run 41173630507). Screenshots in `e2e-screenshots/privacy/`.
  - **Backlog idea:** email people a month before the 24-month deletion
    ("still want your account?"), once the first deletions are close
    (2027).
  - **Next (nightly, 1 Nov): Day 31,** full regression on dev and the
    launch checklist.
- **Nightly run, 1 Nov: Day 31, full regression and launch checklist.**
  - **Regression crawl (`e2e/regression.spec.ts`), now part of every dev
    run:** signed out, as a member with gifts, as an organiser and as a site
    admin, at desktop and Pixel 7, it follows every link on the site (two
    pages per kind of address) and fails on server errors, script errors,
    console errors, failed requests and broken links. First run: 40 pages
    per device, **no findings**; pages loaded in 0.7 to 1.7 s from the CI
    runner. Findings, timings and a screenshot of every kind of page are in
    the CI artifact. Full suite 115/115 on desktop and on mobile (run
    41274791838).
  - **Checked on prod from outside:** healthy, migrations applied, the
    test-only routes are off (404), security headers present, season dates
    15 Nov to 6 Jan.
  - **Database backups:** a daily 02:00 backup of prod's `ras` database is
    scheduled and enabled in Easypanel, but the only backup runs on record
    are manual (17 Oct 2026 and Jun 2025). **Owner: confirm recent backup
    files exist and try a restore.**
  - **Launch checklist:** `docs/launch-checklist.md` (what's checked, and
    the owner's items: publish the Google app and re-authorise Gmail,
    backups, privacy mailbox, ICO fee, log retention, a second site admin,
    Associates switched on, the server stalls).
  - **Found by eye in the screenshots, for Day 32:**
    - The thank-you form says "Drag & drop images here" on phones.
    - The thank-you preview shows a large empty "Photo preview" box when
      there's no photo.
    - Admin › People on phones cuts the Groups column off (it scrolls, but
      it's cramped).
  - **Next (nightly, 2 Nov): Day 32,** fixes from the regression (the three
    above), then any owner feedback.
- **Nightly run, 2 Nov: Day 32, fixes from the regression.**
  - The thank-you form no longer says "Drag & drop": it says "Add photos"
    and "Up to 5 photos, 0.5 MB each" (dropping files on the box still
    works on a computer). A mouse-only hint was tried first, but the phone
    emulator in CI reports a mouse too, so it couldn't be checked.
  - The thank-you preview no longer shows a large empty "Photo preview"
    box without photos; it looks like a thank-you without photos does in
    the feed.
  - Admin › People on phones: each person's groups sit under their name
    instead of in a cramped column; long group names are cut short (the
    full name is in the tooltip).
  - Branched from Day 31 (PR #69, not merged yet), so this PR includes it.
  - The regression crawl's tests now have 4 minutes each: one hit the
    60-second default on mobile (ten pages plus full-page screenshots).
  - Dev CI: 115/115 on desktop; 115/115 on mobile with two passing on
    retry: the crawl timeout above, and `group-home` waiting more than 15 s
    for a pick-up during a slow run (8.7 minutes against the usual 5; the
    server stalls again). The next run caught a race in the crawl itself:
    the admin crawl opened the other device's test group just as that run
    deleted it. The admin crawl now leaves group consoles to the organiser
    crawl. Final run: 115/115 on desktop and on mobile, no retries (run
    41395478405).
  - **Next (nightly, 3 Nov): spare day.** Options for the owner to pick:
    the admin launch-day status page (idea, 1 Nov), auto-approve for small
    friends groups (backlog, 20 Oct), or the "unclaimed lists" nudge for
    organisers (idea, 31 Oct). Without a pick, the run takes the status
    page, as it helps the 15 Nov launch most. The Wall of Kindness stays on
    10 Nov.
- **2 Nov (evening, owner: "tackle as many of the remaining actions today
  as we can", in parallel).** Merged #69 and #70 (Days 31 and 32) to prod
  first. Then three parallel pieces, each on its own branch, put through
  dev one at a time:
  - **Wall of Kindness (Day 34), PR from `feat/wall-of-kindness`.** An
    organiser (3+ visible thank-yous, approved group) makes a public page
    and image of the group's thank-yous under festive names: no names,
    emails, gifts or photos, noindex, one per group, live all season.
    Hidden thank-yous never show; under 3 or not live takes it down (404).
    In the organiser console, and on the home page's "Your Christmas so
    far" cards for workplaces and teams. Migration
    `20261102050000_wall_of_kindness` (adds `WALL` to `ShareCardKind`).
    Counts are rounded like other public totals ("10+"); messages are shown
    as written. **Found by e2e:** Cloudflare kept the image for 10 minutes,
    so a hidden thank-you stayed in it; the image is no longer cached.
  - **Admin › Status, PR from `feat/admin-status`.** One page for launch
    week: sign-ups (finished profiles), check-ins, joins, active members
    (24 h, 7 days); groups waiting and the longest wait; reminder emails by
    kind and status against the daily limit, and where email is set up;
    today's pick-ups, gifts and thank-yous; season; app health; a "needs
    attention" list. Counts only, site admins only, test users left out.
    **Gap found:** a failed reminder email deletes its log row (so it can
    be retried), so failures never show anywhere; the page says so. Worth
    keeping a failure count before 15 Nov (owner to decide).
  - **Ops investigation (read-only, no changes).**
    - **Prod backups had never run on schedule** (only manual backups, the
      latest 17 Oct). The owner made a backup (2 Nov 19:02 UTC, done) and
      moved the schedule to new storage; check the 02:00 run on 3 Nov.
      `ras/database-dev` has no backups.
    - **Stalls:** CPU, not memory (33% used) or the tunnel. Host CPU hit
      84 to 93% during dev builds and 100% at 08:01, 11:16 and 18:01 UTC
      (the owner confirms: techshorts rendering videos). Options: a 1-CPU
      limit on techshorts, rendering at night, and building the app image
      in GitHub Actions instead of on the host. The owner stopped the
      cezz.co.uk WordPress site (known exploits, constant load). The host
      also rebooted at 03:03 UTC on 2 Nov (cause unknown); Easypanel's log
      collection is off.
    - **Security note:** some read-only Easypanel connector queries return
      secrets in plain text (storage keys, the tunnel token, WordPress
      database passwords). The owner may want to rotate them.
- **Nightly run, 3 Nov: failed reminder emails are kept (launch prep).**
  - A failed send used to delete its log row (so the next run could
    retry), so failures showed nowhere. Now the row is kept as FAILED with
    the error, moved off the claim (`ref` becomes `!failed:<id>`), so the
    next hourly run still retries. Every "has this person had this email?"
    check ignores FAILED rows. Admin › Status counts them and shows the
    latest error. Checked with the mailer pointed at a closed port: two
    attempts, two FAILED rows, no duplicate block. Dev CI 125/125 on
    desktop and on mobile (run 41580875410).
  - Built on Admin › Status (PR #72, not merged), so this PR includes it.
  - **Ops (read-only):**
    - **The 02:00 database backup didn't run again** (3 Nov): the only
      new backup is the owner's manual one from 2 Nov 19:02. The schedule
      itself seems broken; recreating it (or a different storage) is the
      owner's to try.
    - **Prod and dev both restarted at about 03:06 UTC**, as on 2 Nov
      (03:03): something on the host restarts nightly (OS updates?).
  - **Next (nightly, 4 Nov): spare day,** owner's pick. Suggested: the
    "first gift" moment (idea, 2 Nov) or auto-approve for small friends
    groups (backlog, 20 Oct); without a pick, small fixes and a fresh
    regression run.
- **Nightly run, 4 Nov: spare day, no owner pick (catch-up and checks).**
  - All of #71 to #74 were merged and deployed on 3 Nov (Wall of Kindness,
    Admin › Status, failed emails kept, this season's reports only). Prod
    has 21 migrations, latest `20261102050000_wall_of_kindness`.
  - `dev` brought level with `main` (it lacked only #71 and #74's docs:
    the code had already been through dev, so that push didn't run CI).
  - **CI: a manual "Run workflow"** (workflow_dispatch): checks always; on
    dev it reruns the whole e2e suite against the dev site as it stands.
    It never deploys (deploys stay push-only). Usable once this is on
    `main`, from GitHub › Actions › CI.
  - **Regression:** full dev run 125/125 on desktop and on mobile
    (run 41778948689); the crawl visited 39 pages per device with no
    findings.
  - **Backups (read-only):** the owner recreated the schedule on 3 Nov
    09:03 and took a manual backup, but the 02:00 run on 4 Nov still
    didn't happen. At 02:00 Easypanel ran the four scheduled *volume*
    backups (mcwales) and no *database* backup, so its scheduler works and
    skips database backups: likely an Easypanel bug. Workarounds for the
    owner: a volume backup of `ras/database`'s data volume, or a small
    cron service that runs `mysqldump` nightly to IDrive e2, until
    Easypanel's database schedule works. Until then, a manual backup each
    evening.
  - **03:06 UTC restarts** (2, 3 and 4 Nov): no Easypanel action at that
    time, so it's the host (OS updates or Docker). Harmless at that hour.
  - **techshorts** now renders on a second server (owner, 3 Nov), which
    should end the CPU spikes behind the stalls.
  - **Weekly reminder: VAPID keys** for push notifications (dev and prod)
    are still unset; PWA push stays off until they are.
  - **Next (nightly, 5 Nov): spare day,** owner's pick: the "first gift"
    moment, auto-approve for small friends groups, or the "we're live"
    email to organisers on 15 Nov (idea, 3 Nov). Day 33 (release candidate)
    is effectively done: prod already runs everything.
- **4 Nov (owner: "Let's do it"): the first-gift moment.**
  - A Santa's first gift of the season opens its own share window: the
    season's stamp drops in and is franked "2026 COLLECTED", the heading is
    "Your first random act of Christmas 2026" ("Your very first random
    act", with a welcome, for a first gift ever), and the share card is
    ready to post. Later gifts get the everyday window (workplaces) or the
    toast (groups). Friends and community groups had no share window after
    a gift at all; they now get this one for a first gift.
  - `markPurchase` also returns `first` ("ever", "season" or null), the
    season and its stamp artwork: counts of the Santa's own gifts, nothing
    about the owner. The album's own "stamp collected" toast is skipped
    when the window has already shown it.
  - **CI fix, own PR:** #75's manual trigger let dev e2e start before the
    deploy finished (the first run tested the old build). `ci.yml` is back
    to its earlier gating; the manual rerun is now its own workflow,
    "E2E on dev (manual)", which only runs the tests.
  - Dev CI also hit two `ECONNRESET`s from dev during e2e on 4 Nov
    evening (connection dropped mid-request; retries passed): worth a
    look at the tunnel if it keeps happening.
- **Nightly run, 5 Nov: admin overview shows this Christmas (owner's 3 Nov
  principle: don't lead with past years).**
  - The overview's gifting figures were all-time (291 gifts, 334 kudos,
    pick-ups of every year). Now: **Checked in** (new), **Picked up** and
    **Gifts sent** count this season, and thank-yous this Christmas; the
    all-time gifts total stays as small print. People and Wishlists stay
    as they are (they describe today, not a season).
  - **Backups:** still none since the manual one on 3 Nov 09:03; the 02:00
    schedule didn't run again on 5 Nov. Owner: a manual backup now, and a
    fallback (volume backup or `mysqldump` cron) before launch.
  - **Restarts:** prod and dev restarted at 03:06 UTC again (fourth night).
  - **Next (nightly, 6 Nov): spare day,** owner's pick (auto-approve small
    friends groups, the "we're live" organiser email on 15 Nov, or the
    morning status email to the owner during launch week).
- **Nightly run, 6 Nov: dependency security before launch (no owner pick
  for the spare day).**
  - `npm audit` (production): 18 known issues (12 high). Updated what's
    safe before launch:
    - **nodemailer 7.0.13 to 8.0.11** (sign-in links and reminders): fixes
      SMTP and header injection (CRLF) and the OAuth2 TLS check. 8's only
      breaking change is an error code rename (`NoAuth` to `ENOAUTH`),
      which the site doesn't use. Auth.js accepts `^7.0.7 || ^8.0.5`.
    - **sharp 0.34 to 0.35.5** (thank-you photos, share cards): libvips,
      libheif and librsvg fixes; Next already ran 0.35.5 in the same image.
    - `npm audit fix`: body-parser; the shadcn CLI 4.22.1 to 4.23.0.
  - **Left for after launch, on purpose:** the remaining nodemailer
    advisories are address-parser bugs fixed only in 10.x, which Auth.js
    doesn't accept yet; zod's fix is in zod 4 (a major upgrade touching
    every validator); Prisma's `deepmerge-ts` is in its config loader
    (build time, not the running site); the rest are the shadcn CLI's own
    tools. Now 16 (10 high).
  - **Email can't be tested on dev** (no email server there): after this
    reaches prod, the owner sends themself a sign-in link once to confirm.
  - **Backups:** the owner took a manual backup on 6 Nov 01:58; the 02:00
    schedule still hasn't run on its own.
  - **Next (nightly, 7 Nov): spare day,** owner's pick (auto-approve small
    friends groups, the "we're live" organiser email, the morning status
    email, or the last-order countdown from 10 Dec).
- **Owner, 6 Nov: "let's do all 4 of those ideas now".** Three PRs, tested
  together on dev:
  - **Friends groups go live straight away** (`feat/auto-approve-friends`).
    Workplaces and communities still wait. Admin › Approvals lists friends
    groups past 15 members ("Large friends groups to check", also an
    attention item on Admin › Status) and those started in the last 7
    days, each with Close. One person can start 5 friends groups a
    season; group creation is limited to 10 an hour. Friends groups
    already waiting stay waiting until approved.
  - **Owner, 6 Nov: communities linked to Discord go live too** (same
    branch). Linking a Discord server the organiser owns or manages
    (checked with Discord) puts a waiting community live; one a site admin closed stays closed, and
    unlinking keeps it live. Site admins see what Discord tells the
    organiser about the server (no bot): name, icon, rough member and
    online counts, when it was made (from its id; one made in the last 30
    days is flagged "New server"), Partner/Verified/Discovery/Community
    features, and whether the organiser owns it, is an admin or a manager.
    Stored when it's linked (migrations `20261106070000_discord_names`,
    `20261106080000_discord_details`) and refreshed whenever the organiser
    opens their console, which also fills it in for servers linked before.
    Shown on Admin › Approvals (each card, plus "Communities on Discord":
    those linked in the last 7 days) and Admin › Groups. Privacy policy
    says so. e2e links through a test-only route, since dev has no Discord
    sign-in.
  - **Launch emails** (`feat/launch-emails`, migration
    `20261106050000_launch_emails`): organisers of live groups get "Gifting
    is open in <group>" once, from 15 Nov (with their invite link and a
    paste-ready message); site admins get a morning status email from
    14 Nov to 22 Nov, from 07:00 UK. Both use the reminders' daily limit,
    opt-out and failure rules. Privacy policy mentions them.
  - **Last-order countdown** (`feat/last-order`, migration
    `20261106060000_last_order`): Admin › Season › "Last order for
    Christmas". From 10 Dec (or 9 days before, if the date is earlier)
    members who are gifting see "Order by Saturday 19 December for
    Christmas delivery · N days left" on home and group pages, "Last day
    to order" on the day, then "Gifts that arrive in the New Year are
    still random acts". No date, no banner. Owner: set the date once
    Amazon UK publishes it.
- **Owner, 7 Nov: launch dates per group** (`feat/group-launch-dates`,
  migration `20261107050000_group_launch`). Every group opens on the
  season's date (15 Nov) unless its organiser (console › Settings ›
  Gifting dates) or a site admin (Admin › Groups › Gifting date…) picks
  another day, earlier or later: a community joining after the 15th can
  agree its own start. Organisers can pick today or later, and only until
  their group opens; site admins any day of the season. Closing stays
  site-wide. Teams follow their workplace; an own date lapses next season.
  - Replaces "open early": groups opened early became an own date of
    1 August (the migration fills it in); "Open now" on Admin › Groups
    does the same. `openEarlySeason` is no longer read, and is kept until
    after the season for a rollback.
  - Follows the group's date: picking up (and the error saying when it
    opens), the workplace pool (other workplaces join once open), group
    home ("Gifting opens in this group on …", no pick-up button yet), the
    group card and console badges, the home countdown (your first group to
    open), the last-order banner, "new wishlists" emails (open groups
    only), "gifting is open" (when the season opens, to members who can
    pick up somewhere; others when their first group opens) and the
    organisers' "we're live" (on their group's own date).
  - Admin › Season lists groups with their own date, with "Use the
    season's date".
- **Owner, 7 Nov: workplace organisers and team leads** (`feat/workplace-roles`,
  no migration).
  - Workplace organisers (and site admins) can now make a colleague an
    organiser, or not, from the console's Members tab, as friends groups
    and communities already could. It used to say "managed in the admin
    area", which had no such option.
  - Team leads (owner's picks: a team page; appointed by organisers, site
    admins and leads). A lead is an ADMIN member of a team. They get the
    team's page (`/groups/<team>/manage`, linked as "Manage your team" on
    /groups and "Team page" on the workplace console's Teams list): its
    members, this season's pick-ups and gifts by them, an invite link that
    joins people straight into the team (`/<domain>?team=<id>`), renaming
    it, adding a co-lead, stepping down, and moving someone out of the team
    (they stay in the workplace). Only organisers and site admins take
    another lead off or move them out. Leads already moderated their
    team's thank-yous.
- **Nightly run, 7 Nov: friends and community organisers moderate their
  group's feed (spare day; backlog idea from 27 Oct).** Friends groups and
  Discord-linked communities now go live without a site admin, so their
  organisers need to look after their own feed before the 15 Nov rush.
  - An organiser of a friends or community group can hide (and unhide) a
    thank-you for a gift picked up in their group. Not general thank-yous
    (they belong to the writer's other groups too: someone could otherwise
    start a group just to hide another person's posts site-wide), not
    other groups' gifts, and no deleting (still site admins and workplace
    organisers). They keep seeing thank-yous under festive names.
  - In their own group's feed they also see what they've hidden, marked
    Hidden, so they can bring it back. A hidden thank-you leaves the group
    feed, the site feed and the Wall of Kindness.
  - The feed now says, per thank-you, what you can do to it, so the
    "Moderate this thank-you" menu no longer asks the server once per post.
    The menu shows "Your group's organiser" and no Delete for them.
  - Terms (updated 7 November): "Organisers can remove members from their
    groups and hide thank-yous posted there". The privacy policy already
    said organisers can hide thank-yous.
  - New e2e test in `group-thanks.spec.ts`; screenshot `group-moderation`.
  - **Next (nightly, 8 Nov): launch-week regression refresh.** A lot changed
    this week (launch dates, team pages, Discord approvals, launch
    emails); point the regression crawl at the new pages (team page,
    console › Gifting dates, Admin › Status and Season) and bring
    `docs/launch-checklist.md` up to date for the release on 9 Nov.
- **Nightly run, 8 Nov: launch-week regression refresh.**
  - The regression crawl (`e2e/regression.spec.ts`) now also signs in as a
    workplace organiser (the seed's rival1) and starts from their workplace
    console, a team's page and the poster. The visitor crawl opens a team
    lead's invite link (`/<domain>?team=…`), and the site admin's crawl
    starts at Admin › Status too.
  - `docs/launch-checklist.md` refreshed: prod at 26 migrations; backups
    still not running on schedule; Gmail now also carries the launch
    emails; a new "Launch week" section (last order date, gifting dates for
    groups that agreed one, checking Approvals' friends and Discord lists,
    second organisers and team leads).
  - **Backups (checked 8 Nov):** the 02:00 database schedule has still
    never run on its own; the last backup is the owner's manual one on
    6 Nov 01:58, before five migrations reached prod.
  - **Next (nightly, 9 Nov): Day 33, release candidate.** Prod already has
    everything merged, so: a read-only smoke check of prod (health, public
    pages, sign-in page), then launch-email quiet hours (hold non-urgent
    emails until 08:00 UK so the 15 Nov burst doesn't trip Gmail's limits)
    unless the owner picks something else.
- **Nightly run, 9 Nov: Day 33, release candidate + email quiet hours.**
  - **Release candidate:** prod already runs everything merged, so this
    was a read-only smoke check from outside: every public page loads
    (under a second), account export and admin are closed to visitors,
    all test-only routes are 404 (including `discord-link`), security
    headers are in place, and the home page shows 15 November to 6
    January. Prod's sign-in offers Google, Discord and an email link;
    Twitch, GitHub and Reddit aren't set up there (checklist updated).
  - **Quiet hours** (the 7 Nov idea): the hourly schedule now holds
    members' and organisers' emails outside 08:00–21:00 UK. On 15 Nov
    gifting opens at midnight; "gifting is open" and "we're live" now go
    from 08:00 instead of 00:05, when hundreds at once would risk Gmail's
    limits and land unread. Site admins' status email keeps 07:00; sign-in
    links aren't affected. `runReminders(…, { quietHours })` is used by the
    schedule; the test route can ask for it.
  - New e2e test in `email-reminders.spec.ts`.
  - **Next (nightly, 10 Nov): spare day,** owner's pick. Without one: the
    organiser's live launch-morning counter on the console (idea, 8 Nov),
    or small launch fixes.
- **Nightly run, 10 Nov: launch-morning counter + launch day runbook (spare
  day, no owner pick; the 8 and 9 Nov ideas).**
  - **Organiser console "Today" line:** today's joiners (UK day), this
    Christmas's check-ins out of the members, today's wishlists picked up
    and gifts sent, with the time it was last updated. The console
    refreshes every minute while it's open, so on 15 Nov organisers can
    see their group getting going without asking. A workplace's pick-ups
    are counted by its members as Santas (they have no group).
  - **`docs/launch-day-runbook.md`:** the night before, what happens on its
    own (00:00 opening, 07:00 status email, 08:00 member emails, the
    nightly restart), the checks through the day, and what to do when
    emails fail, the site stalls, a group or thank-you looks wrong, or a
    fix is needed.
  - e2e: the console test checks the Today line.
  - **Next (nightly, 11 Nov): spare day,** owner's pick; without one,
    small launch fixes from the runbook walk-through.
- **Nightly run, 11 Nov: runbook walk-through: quiet hours on Admin ›
  Status (spare day, no owner pick).**
  - Walking the launch day runbook, the first thing that would worry the
    owner is 07:00 on 15 Nov: the status email and Admin › Status would
    show no "gifting is open" emails sent, because quiet hours hold them
    until 08:00. Admin › Status now says so ("Quiet hours now: members'
    and organisers' emails are waiting until 08:00. Nothing is wrong if
    none have gone yet."), its email card says when emails go, and the
    status email's "Reminder emails sent" row adds "(members' emails wait
    for 08:00, quiet hours)" before 08:00.
  - The quiet-hours rule moved to `src/server/email/rules.ts` so Admin ›
    Status can use it without a circular import.
  - Stacked on #89 (`feat/launch-counter`) to keep the roadmap log in one
    line of history.
  - **Next (nightly, 12 Nov): spare day,** owner's pick; without one, keep
    walking the runbook (the night-before checks on dev).
- **Nightly run, 12 Nov: a launch day message for organisers (spare day,
  no owner pick; the 11 Nov idea).**
  - The console's "Bring your team" tab gets a **Launch day message** card:
    a short "how it works" to pin in the group's own chat when gifting
    opens (its own date or the season's), with the group's link: check
    your wishlist, pick up whenever you're ready, mark it gifted; no draw,
    no deadline, no addresses. Workplaces get the @domain line. One copy
    button.
  - e2e: the console test checks the message; two other tests' "Message"
    lookups are now exact (there are two message boxes on that tab).
  - Stacked on #90 (and so #89): **merge #89, then #90, then this.**
  - **Next (nightly, 13 Nov): spare day,** owner's pick; without one, no
    new features before launch: dependency and security re-check, and the
    runbook's night-before checks on dev.
- **Nightly run, 13 Nov: pre-launch checks, no new features.**
  - **Dependencies:** `npm audit --omit=dev` shows the same 16 advisories
    (10 high, 0 critical) as on 6 Nov, nothing new; all were already
    judged after-launch work (nodemailer fixed only in 10.x, zod 4,
    Prisma's build-time `deepmerge-ts`, the shadcn CLI). Next has patch
    releases (16.4.1 → 16.4.6) with no advisory against 16.4.1: left for
    after launch rather than changing the framework two days out.
  - **Prod smoke check (read-only):** public pages load, admin and the data
    export are closed to visitors, every test-only route is 404, sign-in
    offers Google, Discord and an email link.
  - **Backups:** the newest is still the owner's manual one on 8 Nov 18:25;
    the 02:00 schedule has never run on its own.
  - **Open:** #89, #90 and #91 (stacked; merge in that order) await the
    owner.
  - **Next (nightly, 14 Nov): the night before launch,** no new features:
    check the 07:00 status email went (it needs Gmail), prod health, and
    remind the owner of the evening backup and the runbook.
- **Nightly run, 14 Nov: the night before launch, no changes.**
  - Prod and dev healthy (restarted at 03:06 again, as every night since
    2 Nov). Season dates unchanged: gifting opens 00:00 on 15 Nov.
  - **Backups:** the newest is still the owner's manual one on 8 Nov
    18:25; the 02:00 schedule has never run on its own. A manual backup
    this evening is the launch restore point.
  - **Email can't be checked from here:** Easypanel's log collection is off
    (`getLogsSettings` is empty, so service logs can't be queried), and the
    status page needs a site admin's sign-in. The 07:00 status email
    arriving in the owner's inbox is the check that Gmail works.
  - **Still open:** #89, #90, #91 (stacked; merge in order). Without #90,
    Admin › Status shows no "gifting is open" emails sent until 08:00 on
    launch morning (quiet hours), which is expected.
  - **Next (nightly, 15 Nov): launch day.** Read-only: prod health, public
    pages, and (if log collection is on by then) the first reminder runs;
    report to the owner by 08:30 UK.

- **14 Nov (owner's request, daytime): gifting moves to Fri 27 Nov; 15–26 Nov is the wishlist drive.**
  - The owner: "push the launch date back to the last Friday in November
    instead of 15th with period from 15th to that Friday focusing on
    recruiting people to add their wishlists."
  - The code's default opening is now the last Friday in November (27 Nov
    this year). Prod's Season row overrides it: the owner sets Admin ›
    Season › Gifting opens = 27/11/2026.
  - Drive: the countdown, home page and pitch say "wishlist drive: add
    yours now" and point at inviting people; organisers' consoles get a
    "Wishlist drive message" to copy; from 15 Nov each organiser of a group
    still to open gets one email (new `ORGANISER_DRIVE` kind, migration
    `20261114120000_wishlist_drive`) with how many members have added a
    wishlist. Quiet hours apply, and it shows on Admin › Status.
  - Runbook and checklist moved to 27 Nov; privacy page mentions the email.
- **Nightly run, 15 Nov: wishlist drive day 1; season calendar file.**
  - Owner set prod's gifting date to 27 Nov at about 00:18 UK, so gifting
    was open for the first ~18 minutes of 15 Nov. No emails went out in
    that time (quiet hours until 08:00, and the opening emails no longer
    qualify). #92 merged at 00:19 and is live: 27 migrations, latest
    `20261114120000_wishlist_drive`; the home page reads "Opens 27
    November · Wishlist drive: add yours now".
  - Prod smoke check: home, privacy, terms 200; admin 404 to visitors;
    test-only routes 404. Dev healthy.
  - **Backups:** the newest is still the owner's manual one on 8 Nov 18:25;
    the 02:00 schedule has never run on its own.
  - **Built (backlog "Calendar (.ics) export"):** `/api/calendar` serves
    the season's dates (gifting opens, last order day if set, season's last
    day) as all-day events on UK days, with folded lines per RFC 5545.
    Linked as "Add 27 November to your calendar" on the public home page
    before gifting opens, and "Add it to your calendar" on the signed-in
    countdown when the member's date is the site's (a group with its own
    date doesn't get the site's file). e2e in `public.spec.ts`.
  - **Next (nightly, 16 Nov):** drive day 2. Check the drive emails went
    (Admin › Status needs the owner; logs are off), then the next backlog
    item the owner picks. (Correction, 16 Nov: Day 26's remainder was
    already done on 27 Oct.)
- **Nightly run, 16 Nov: a launch rehearsal on dev.**
  - With no backlog item picked, rehearsed 27 Nov instead: set dev's Season
    to open on 15 Nov (so gifting was open) and ran the whole e2e suite
    against it: 278 passed, 4 failed (2 tests × desktop and mobile).
  - **Real gap found:** once the site's date has passed, a new group opens
    the moment it's made, and its organiser could never set the day their
    members agreed ("already opened"): only a site admin could. That's the
    case the owner asked for on 7 Nov (a community joining after launch).
    Now organisers can set or move the date until the first wishlist is
    picked up in the group (`organiserCanMove`), and the console says so.
  - **Test that would have gone red on 27 Nov:** "gifting is open" goes to
    people who finished their profile before opening; test users made after
    the real opening didn't count. The reminders test seam takes
    `beforeOpening` to date them a week before opening.
  - Dev's Season went back to 27 Nov after the CI run; the two specs were
    run again in the "before" phase.
  - **Next (nightly, 17 Nov):** drive day 3; the backlog item the owner
    picks.
- **16-17 Nov (owner, in chat): the promo channel's figures.** The owner is
  starting a promo channel, **raosanta.uk** on Instagram and YouTube, made by
  the TechNews-Bot repo (plan: its `docs/SANTA_PLAN.md`): tutorials, pitches
  for each kind of group, season updates, Christmas quizzes and thank-you
  postcards, one every 22 hours.
  - **Built:** `GET /api/promo/stats`, server to server
    (`Authorization: Bearer $PROMO_API_TOKEN`, 32+ characters; without the
    setting the route is a 404). It returns:
    - the season's phase (off-season, drive, open, closed), its dates and
      day counts;
    - all-time and this-season members, gifts, gifts in the last 7 days and
      thank-yous;
    - live workplaces, communities and friends groups.
    Every count goes through `roundForPublic`, as on the home page: under 10
    is hidden, never a raw number, never a name or one group's figures.
    e2e in `promo-stats.spec.ts`; the data check runs when the
    `E2E_PROMO_API_TOKEN` secret is set.
  - **Owner to do:** set `PROMO_API_TOKEN` on prod (`ras/raosanta-uk`) when
    this reaches `main`, and give the same value to the bot (`RAOSANTA_API_TOKEN`).
  - **Next for this thread:** kudos for social media. Every kudos posted
    before the opt-in exists counts as consented (an older privacy policy
    covered it); new ones need the poster's tick; every one needs a site
    admin's approval first.
- **17 Nov: security update.** Next.js 16.4.1 → **16.4.6** for GHSA-mfr8-8qww-v76h (moderate:
  information disclosure across root params when a `'use cache'` function runs through
  `unstable_cache()`). The site uses `unstable_cache` but no `'use cache'`, so it probably wasn't
  exposed. tsc, eslint and build pass.
  `npm audit --omit=dev` still lists, for the owner to decide (each is a major upgrade or blocked):
  - **nodemailer 8.0.11** (high: four advisories, fixed in 9.1+). `next-auth` 5 beta's
    `@auth/core` only accepts nodemailer 7 or 8, so this waits for a next-auth release that
    allows 9 (or a swap of the email sender).
  - **zod 3** (high: memory exhaustion on oversized collections; fixed in 4.6.6, a major) via
    `@t3-oss/env-nextjs`. It only validates our own env at start-up, so low real risk.
  - **prisma 6.19.3** (high, via deepmerge-ts in `@prisma/config`; tooling, not request handling).
  - **shadcn CLI** (moderate, via minimatch; a dev tool, not served).
- **Nightly run, 17 Nov: dev e2e was broken by the runner image.**
  - The two dev CI runs on the evening of 16 Nov (another session's promo
    stats endpoint and the Next 16.4.6 security bump) failed before any
    test ran: GitHub's `ubuntu-latest` moved to Ubuntu 26.04, and this
    Playwright can't install Chromium there. Not those changes' fault.
  - Fix: the e2e jobs (CI and the manual e2e workflow) run on
    `ubuntu-24.04` until Playwright supports 26.04. Checks and deploy jobs
    stay on `ubuntu-latest`.
  - **Closing-week rehearsal:** dev's Season set to open 1 Nov and close
    18 Nov, the whole e2e suite run against it: 292 passed. The 2 failures
    (× desktop and mobile) were the tests choosing launch dates after that
    artificial close, which the app rightly refuses. With the real close
    (6 Jan), `group-launch.spec`'s "three days ahead" date would do the same
    from 4 Jan: fine to leave, worth knowing if CI goes red then. Dev's
    Season is back to 27 Nov – 6 Jan.
  - **Next (nightly, 18 Nov):** drive day 4; the backlog item the owner
    picks.
- **17 Nov (owner, in chat): promotional banners for every group.**
  - The owner asked for a sign-up banner (the Sensee example,
    raosanta.uk/sensee.co.uk) and then for it to be programmatic, so any
    workplace or community gets theirs from its dashboard.
  - **Built:** `/groups/<id>/banners/<size>` draws the group's banner as a
    PNG at twice its size (next/og, like the share cards), in four web sizes:
    1200×628 (social, intranet, email), 728×90, 300×250 and 320×100.
    Organisers and site admins only, like the poster (it carries the join
    link); `?download=1` saves it as a file.
  - What it says follows the group: workplaces get raosanta.uk/<domain>,
    "Everyone @domain" and "colleagues"; communities and friends groups
    their join link, "Everyone in <group>" and "members"/"friends". The
    date line follows the group's own launch date ("Opens Fri 27 November",
    then "Open now until …"). The proof line is members who were in before
    this season, rounded as on the public pages ("130+ joined in last
    year"), and left off under 10: this season's numbers are too early to
    boast about (owner).
  - "Bring your team" on the organiser console has a Banners card: a preview
    and a download for each size. e2e in `group-banners.spec.ts`.
- **17 Nov (owner report): returning members stuck on "work email already in use".**
  - **Cause:** a work email belongs to one account. Returning members who
    sign in differently from last year (the workplace page suggests a
    personal address or a social account, as company mail blocks our links)
    get a new account; joining then fails because last year's account still
    holds the work email, and the workplace page only offers the wishlist
    after joining, so they were stuck. Reproduced on dev.
  - **Fix (owner chose 1 and 3, then 2):**
    - If the account holding the work email hasn't been used this season
      (not signed in since 1 August, not checked in, not a site admin), the
      work email moves to the new account with its workplace role and team;
      last year's account keeps everything else (`claimWorkEmail`).
    - If it has been used this season, the message says how: "Sign out,
      then sign in with Google (p•••@gmail.com) instead."
    - The workplace page offers "Add your wishlist anyway" when joining
      fails, so nobody is left unable to add a wishlist.
  - **Magic links on prod:** a sign-in link request on prod ends in
    `error=Configuration`, which is Auth.js's answer when sending throws
    (prod offers email sign-in; dev has none). The sign-in modal swallowed
    it, so people saw the button come back and no email. The modal now says
    the link couldn't be sent. The send failure itself needs the owner:
    most likely the Gmail authorisation (Admin › Settings › Email). Logs
    can't be read from here (Easypanel log collection is off).
- **Nightly run, 18 Nov: Next.js security update to main; weekly e2e.**
  - Prod and dev healthy. Sign-in links on prod still fail
    (`error=Configuration`): waiting on the owner's Gmail re-authorisation.
  - **Next.js 16.4.1 → 16.4.6** (GHSA-mfr8-8qww-v76h), the other session's
    commit from 16 Nov, carried to main on its own: it has run on dev since
    then with CI green. Builds on 16.4.1 now stop with a security notice.
  - **Weekly e2e:** the e2e workflow also runs every Monday at 05:17 UTC
    against dev, in its own test namespace (`weekly-desktop`,
    `weekly-mobile`), so a breakage outside our code shows within a week.
  - **Next (nightly, 19 Nov):** drive day 5; the backlog item the owner
    picks.
- **Nightly run, 19 Nov: "lists ready" during the wishlist drive.**
  - Prod and dev healthy. Sign-in links on prod still fail
    (`error=Configuration`): waiting on the owner's Gmail re-authorisation.
    #98 (Next.js security update, weekly e2e) awaits the owner.
  - **Built:** before a group opens, members see how many lists are ready
    for opening day: "12 lists ready so far: invite people so there are
    more waiting." On a friends or community group's home tab, and on the
    "Your workplace" card for workplaces. Ready means checked in this season
    with a wishlist, the same rule that decides who gets handed out.
    `groups.mine` and `groups.myOrganisation` return `ready` (null once
    open). Exact counts, but only to members of that group.
  - **Next (nightly, 20 Nov):** drive day 6; the backlog item the owner
    picks.
- **19 Nov (owner): "Send test email"; logs go to the log service, not the database.**
  - Sign-in links still fail on prod after the owner re-authorised Gmail,
    and the host's log collection is a paid extra. Ruled out: prod has no
    `EMAIL_SERVER_*` variables (it uses Admin › Settings), the settings
    reload every 5 minutes, the Gmail authorisation asks for the right
    scope, and the default server is smtp.gmail.com:587.
  - An in-app log table was built on dev, then dropped on the owner's
    question: logs belong in a log service. The app already sends them to
    Better Stack when `BETTERSTACK_SOURCE_TOKEN` is set; dev has it, prod
    doesn't. (Dev keeps that migration and a dev-only one that drops it.)
  - **Built:** Admin › Settings › **Send test email**: checks the saved
    settings (no secrets shown), connects, sends to you, and shows the step
    that failed and the mail server's reply. The sign-in email error now
    logs the server's code and reply; Auth.js errors log their cause.
  - **Removed:** the Better Stack token fallback in the code and docs.
  - **Owner:** add `BETTERSTACK_SOURCE_TOKEN` and `BETTERSTACK_ENDPOINT` to
    prod's environment; make a new Better Stack token, as the old one was in
    the repository; then use Send test email.
- **19 Nov (owner): returning groups' numbers are this season's.**
  - The owner: sensee.co.uk "says it has 150 involved, but that figure may
    be wrong for this year … reframe the 150+ to ever involved and add a
    number of how many checked in this year."
  - **Changed:**
    - Workplace landing page, invite page, a group's home tab and its card
      on Your groups: "150 colleagues so far · 23 checked in for Christmas
      2026" (`memberCounts`, `checkedInMembers`).
    - "Your Christmas so far" share totals: **Taking part** now counts
      members checked in for that season (it counted everyone who ever
      joined, as did the share card image).
  - Organisers' consoles already show "N of M checked in"; unchanged.
- **19 Nov evening (owner: "do tonight's nightly now"): heartbeats, and monitoring set up.**
  - **Monitoring (done with the Better Stack and Easypanel MCPs, owner's
    go-ahead):** log sources "RAoSanta Prod" and "RAoSanta Dev" (the old
    token was in the repository; the old source is deleted); a Better Stack
    Collector as the Easypanel compose service `ras/bs-collector` (host and
    container metrics; tracing off; about 0.17 cores); the "RAoSanta"
    dashboard (prod errors, host CPU/memory/disk, CPU and memory by
    service) with alerts (3+ prod errors in 10 min; disk over 85%, CPU or
    memory over 90%); monitors on prod and dev `/api/health`, the database
    and sign-in; the status page shows them with the host charts.
  - **Built:** the hourly schedule reports to Better Stack heartbeats:
    `HEARTBEAT_REMINDERS_URL` after each reminder run (or `/fail`), and
    `HEARTBEAT_EMAIL_URL` after checking that the email server accepts our
    login (connects and signs in, sends nothing). Without the URL nothing is
    sent, so only prod reports. The email check would have caught the 15-19
    Nov sign-in email outage within the hour.
  - **Owner:** add the two URLs to `ras/raosanta-uk` once merged (values in
    the chat); the heartbeats are paused until prod reports.
- **20 Nov nightly:** no change (the owner moved it to 19 Nov evening: #102).
  The heartbeats worked at once: the email heartbeat went down after the
  first check (00:24 UTC 20 Nov). Every hourly check since, and every
  sign-in email (35 by 05:00 UTC 21 Nov), ends "Connection closed
  unexpectedly" (`command: CONN`). Note: nodemailer gives every hang-up
  `CONN`, also one after the greeting or during the login, so this alone
  doesn't say where it stops.
- **Nightly run, 21 Nov: where the connection to the mail server stops.**
  - **Built:** `src/server/email/smtp-probe.ts` opens plain sockets to each
    of the mail server's addresses (2 IPv4, 1 IPv6) on its port and on the
    other Gmail port (587 ↔ 465), and records the outcome: greeting, closed,
    reset, refused or timeout. On 587 it also says EHLO: Gmail's reply names
    the address it sees us connecting from. No login, no mail.
  - It runs after a failed hourly email check (the log gets `probe` and a
    one-line `probeSummary`), after a failed "Send test email" at the
    connect step, and from the new Admin › Settings button "Check the
    connection only" (Gmail's server when none is saved, as on dev).
  - A failed hourly check now tries once more with the SMTP conversation
    kept (logins removed, as in "Send test email") and logs it as
    `conversation`, so the log shows the step where Gmail hangs up.
  - **Result on dev (same host as prod), 21 Nov 05:10 UTC:** Gmail greets on
    587 and 465 and sees us as `130.162.177.109`; IPv6 is unreachable
    (ENETUNREACH; nodemailer tries IPv4 first, so no matter). The host's
    network and address are fine: the problem is in prod's conversation
    with Gmail (most likely the login), not the connection.
  - **Owner:** press "Send test email" on prod now (it shows the
    conversation today), or merge this and read the next hourly check in
    Better Stack.
  - **Next (nightly, 22 Nov):** act on the probe result; then the backlog
    item the owner picks.
- **21 Nov (owner): Gmail re-authorisation fixes email "for a bit".**
  - **Cause:** Admin › Settings saves Gmail's access token with the refresh
    token, and `serverFromEmailConfig` passed both to nodemailer. Without an
    expiry time nodemailer treats the access token as valid forever, but
    Gmail's last about an hour. After that Gmail refuses it and hangs up
    before nodemailer can retry with a new one: "Connection closed
    unexpectedly". Each re-authorisation saved a fresh token, so email
    worked for about an hour each time (22:27 → broken by 00:24 on 19/20 Nov;
    the same pattern on 15-19 Nov). Not Google's 7-day test-mode limit.
  - **Fixed:** the saved access token is no longer passed; nodemailer gets a
    new one from the refresh token for each connection. Reproduced locally
    with a fake Gmail (stale token → the same error; fix → OK).
- **21 Nov (owner): the Gmail code exchange runs once.** Coming back from
  Google, the code was exchanged twice; Google accepts each code once, so
  the second call failed with `invalid_grant` and logged an error although
  Gmail was connected. The server now shares one exchange per code (for 10
  minutes), the settings page sends each code once per browser session
  (sessionStorage, so a remount can't resend it), and Google's refusal is
  logged once instead of twice. The log no longer holds the start of the code.
- **Nightly run, 22 Nov (spare day, no owner pick; the 21 Nov idea): sign-in
  says when email is down.**
  - **Why:** from 15 to 21 Nov sign-in links failed for hours at a time (35
    on 20 Nov alone) and people only found out after waiting for a link.
  - **Built:** `src/server/email/status.ts` remembers whether email is
    getting out: the hourly email check and every sign-in email report to
    it (a rejected recipient doesn't count; a failure older than 2 hours
    counts as unknown). `/api/email-status` (public: `down` and `since`
    only). While email is down, the sign-in window says "Email sign-in
    links aren't getting through right now" and points to the other
    options; email sign-in stays available.
  - **Small fix (backlog "session refresh race"):** two requests refreshing
    the same session (or last-seen date) at once hit MariaDB's error 1020
    (twice on 21 Nov). The session refresh now retries once and then lets
    the lost race go, and the database log calls it a warning, so it
    can't trip the "3+ errors" alert. The env-config sign-in path no
    longer logs the full email address.
  - **Checked:** the 03:05 UTC reboot on 22 Nov raised no alert (the
    maintenance window works); no email errors since the 21 Nov fixes.
  - **Next (nightly, 23 Nov):** gifting opens Fri 27 Nov: re-check the
    launch rehearsal on dev (Season row, launch emails, banners), then the
    backlog item the owner picks.
- **Nightly run, 23 Nov: launch rehearsal for Fri 27 Nov (no code change).**
  - **Rehearsal:** the weekly e2e run (05:23 UTC) passed with the season
    still before opening (162 desktop, 162 mobile). Then dev's Season was
    set to open on 20 Nov and the full suite run again with gifting open:
    162 passed on desktop and 162 on mobile. The home page reads "Open
    until 6 January" and "Pick up a wishlist any time"; the "gifts sent so
    far" figure is all-time (all purchases), so it isn't empty on launch
    morning. Dev's Season is back on 27 Nov 00:00 UTC.
  - **Prod (from outside):** healthy; the home page says "Opens 27
    November"; no reboot alert on 22 or 23 Nov (the maintenance window
    works); no email errors since the 21 Nov fixes.
  - **Backups (owner, 23 Nov): handled outside Easypanel** by the owner's
    service `ras/db-backup` (Easypanel charges for scheduled backups), so
    Easypanel's Backups list only shows manual ones. **Don't remind about
    backups** in nightly runs or updates.
  - **Found: Google OAuth "Testing"?** If the Google app is still in
    Testing, the Gmail authorisation from 21 Nov ends on 28 Nov. Owner to
    confirm it's published (checklist).
  - The "last chance to add your wishlist" idea (22 Nov) already exists:
    members who haven't checked in get CHECK_IN_NUDGE in the 14 days before
    opening.
  - **Weekly reminder: VAPID keys** for push notifications (dev and prod)
    are still unset; PWA push stays off until they are.
  - **VAPID keys set (owner, 23 Nov)** on dev and prod (a pair each:
    `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
    The weekly reminder stops. PWA push is built after launch day (not in
    opening week), unless the owner asks sooner.
  - **After the season:** dev and prod share `AUTH_SECRET` (and dev has the
    test login); give each its own.
  - **Next (nightly, 24 Nov):** the backlog item the owner picks; otherwise
    a small launch-week polish. (Google app: the owner believes it's
    published and will re-authorise if the email heartbeat fires.)
- **Nightly run, 24 Nov (launch-week polish): sign-in links that "don't work".**
  - **Seen on prod (23 Nov 19:12 UTC):** a member opened an already-used
    sign-in link 3 times, then the sign-in address without a token twice,
    and got Auth.js's unbranded error page each time.
  - **Cause found:** the email's Outlook-only button (VML) linked the raw
    one-time sign-in URL; every other link goes through `/auth/magic`, the
    page with a "Click to Sign In" button that link scanners don't press.
    Outlook's link scanning (Safe Links) opens the raw link first and uses
    it up. Fixed: the Outlook button uses the landing page too.
  - **Built:** `/auth/error`, our own page for a failed sign-in (Auth.js
    `pages.error`). A used or expired link says what happened ("Each link
    works once, within 24 hours"; work email systems may open links first)
    and its button opens the usual sign-in window; other errors get a plain
    message and a retry. Never a dead end.
  - **Logs:** a used link and a request with no token are the member's side,
    so they're warnings now (Auth.js "Verification"/"UnknownAction" and the
    adapter's "no record for verificationToken.delete"), not errors that
    count towards the "3+ errors" alert.
  - **Owner, 24 Nov: "lots of failed sign-ons" with company emails.** The
    work-email warning only showed on a workplace's own invite page (the
    one place the domain was known). Now any email sign-in checks the
    address's domain (`/api/email-domain`: the domain only, yes or no;
    subdomains count) against registered workplaces (live or pending), and
    before sending asks "Is that your work email?", with "Use my personal
    email" (clears the box) or "Send to my work email". The check never
    blocks sign-in: if it fails, the link is sent.
  - **Next (nightly, 25 Nov):** the backlog item the owner picks; otherwise
    a final look over opening day (27 Nov) and the gifting emails.
- **25 Nov (owner, in chat): screen-recorded tutorials for the promo channel.**
  - **Built:** `scripts/promo-clips/record.mjs` films six flows at Pixel 7 size with the test login
    and the e2e seed (namespace `promo`), so no real member appears:
    - a new member's profile and wishlist;
    - joining a workplace and picking a team;
    - picking up three wishlists;
    - marking one Gifted;
    - posting a thank-you;
    - starting a friends group and its invite code.
  - **How it films:** frames come from Chrome's screencast at full pixel density (1080×2400). Taps
    show as ripples. The test domain reads "elfworks.co.uk" and the host reads raosanta.uk.
  - **Use:** run it against dev (`E2E_TEST_LOGIN_SECRET`) or a local copy, and copy the MP4s into
    TechNews-Bot's `assets/santa/clips/`. Re-record when the UI changes.
  - Not part of the app; no deploy needed.
- **Owner decisions, 24 Nov:** keep the work-email question's wording as
  built ("Is that your work email?" / "Use my personal email" / "Send to my
  work email"). It asks **only for registered workplaces' domains**, never
  for any non-personal domain: the owner doesn't want false positives
  (personal custom domains, companies not on the site).
- **Nightly run, 25 Nov: opening-day check (no code change).**
  - Used sign-in links: 8 on 24 Nov, all before #109 reached prod (23:00
    UTC); none since. Email up; prod and dev healthy.
  - **Opening emails:** "Gifting is open" goes 100 per hourly run from
    08:10 UK on Fri 27 Nov (quiet hours), only to people who checked in or
    signed up this season, so it fits the 300-in-24-hours cap alongside
    the organisers' "we're live" and the admins' status email. If Admin ›
    Status ever shows emails held, `REMINDER_DAILY_LIMIT` raises the cap
    without a code change (Workspace Gmail allows about 2,000 a day).
  - **The switch at midnight:** the home page is never cached (`no-store`)
    and the season's dates are read on each request, so it opens at 00:00.
  - **Next (nightly, 26 Nov):** the backlog item the owner picks; otherwise
    a last check of dev and prod the day before opening. Claude checks the
    opening emails on Fri 27 Nov at about 09:30 UTC.
- **Nightly run, 26 Nov: URGENT, every link in reminder emails was broken.**
  - **Found:** prod logged requests to `/api/auth/api/email/unsubscribe` and
    `/api/auth/unsubscribe` (25 Nov 11:10 UTC). `siteUrl()` (links in
    emails) used `AUTH_URL` whole, and AUTH_URL is Auth.js's address,
    `https://raosanta.uk/api/auth` (dev: the same). So every reminder
    email's button ("Pick up a wishlist", "Check in", "Something's
    arrived"), its "Stop reminder emails" link, the one-click unsubscribe
    header and organisers' invite links went to `/api/auth/...`, which
    Auth.js answers with an error. Sign-in links were fine (Auth.js builds
    them itself).
  - **Fixed:** `siteUrl()` uses AUTH_URL's origin only. The e2e reminders
    test now checks the unsubscribe link exactly as the email has it (the
    tests built their own paths before, so they never saw this).
  - **Needs merging and deploying before 08:10 UK on Fri 27 Nov**, when
    "Gifting is open" goes to everyone.
  - **Next (nightly, 27 Nov, opening day):** watch the opening (Claude's
    check at 09:30 UTC); the backlog item the owner picks.
- **26 Nov (owner): full audit after the broken email links.** Report:
  `docs/audit-2026-11-26.md`. Fixed: sign-in emails had no limit (a script
  could use up the Gmail allowance); `/auth/magic` put our sign-in button on
  any address (phishing). Everything else checked is sound. Biggest
  recommendation: a test mailbox on dev so e2e covers real emails.
- **26 Nov (owner): a test mailbox on dev.** New Easypanel service
  `ras/mailpit` (Mailpit `axllent/mailpit:v1.21`, internal only: SMTP
  `ras_mailpit:1025`, API `:8025`; it accepts any login and delivers
  nothing). Dev's environment now sends all email there (`EMAIL_SERVER_*`,
  `EMAIL_FROM=noreply@dev.raosanta.uk`, `MAILPIT_API_URL`); prod is
  unchanged. `/api/test-auth/mailbox` (test gate, test addresses only) reads
  an address's emails with their links, sends one of our real reminder
  templates to it, or clears it. New `e2e/mailbox.spec.ts`: a real sign-in
  link end to end (landing page, button, signed in), and every link in the
  "gifting is open", check-in and gift check-in emails opens a page of ours.
  Reminders still skip test addresses in the email log, as before.
- **Nightly run, 27 Nov (opening day): no code change.** Gifting opened at
  00:00 UK: prod reads "Open until 6 January"; no errors or incidents
  overnight; email up. Wrote `docs/marketing/outreach-drafts.md` (owner's
  growth plan, 26 Nov): the organiser "know another group?" email, a Discord
  moderator message and announcement, and a founder post for remote-work
  communities (LinkedIn is out: no access). New daily routine (26 Nov,
  owner): read-only Reddit research and drafts at 07:23 UK, notes on the
  `marketing/reddit` branch; the Reddit API key is still refused (401: check
  the app type and Reddit's API access approval).
  - **Next (nightly, 28 Nov):** the organiser referral email in the app
    (wording above, once approved) and the "bring your other group" prompt
    after a member's first gift.
- **27 Nov (owner): two bugs in friends and community groups.**
  - **"To a colleague" on a Discord or friends gift:** the share card for a
    sent gift (its image, page, preview text and footer) always said
    colleague. Share cards now carry who the gift went to, from the kind of
    group it was picked up in: "A colleague" (workplace), "A community
    member" (Discord community), "A friend" (friends group). Thank-you
    cards too.
  - **No way to report a problem with a list in a friends or community
    group:** the workplace page had "Report issue"; the group page only had
    "Open wishlist" and "Mark as gifted". Group pick-ups now have "Report a
    problem" (no delivery address, empty list, broken link, something else,
    with an optional note), show "Problem reported", and "It's fixed now"
    clears it. The list's owner sees it in the site-wide alert next time they
    visit; they never see who reported it.
- **27 Nov (owner): email the owner when two or more Santas report a
  problem with their wishlist,** so they don't miss out. New email kind
  `WISHLIST_PROBLEM` (migration `20261127120000_wishlist_problem`), sent by
  the hourly reminder run (quiet hours, daily cap and opt-out apply) when two
  different Santas have open reports on the owner's ungifted lists this
  season. It names each problem with its fix (no delivery address, empty,
  link doesn't open) and points to "Resolve All". One email per problem: the
  ref is the oldest open report, so after the owner resolves everything a
  new problem can email again. The owner's alert now shows the problems in
  plain words, not "NO_ADDRESS".
- **27 Nov (owner): friends and community parcels work like the workplace's.**
  The group page had its own flat cards ("Parcel 1", "Gifted. Thank you!",
  one list at a time). The workplace card, its Gifted and Report windows,
  the share window and its actions (share, undo, archive, unassign) are now
  one shared component, `src/app/_components/parcels/parcel-board.tsx`,
  used by both pages, so they can't drift apart again. Group cards say the
  group's name under "Wishlist No. 01"; the SENT postmark shows the season's
  year (it said 2026 always). A first pick-up in a group gives up to 3 lists
  ("Pick up 3 wishlists"), then "Pick up another", as at work. The group
  page's own "Report a problem" form (added earlier on 27 Nov) is replaced by
  the shared "Report issue" window.
- **27 Nov (owner): admin pages up to the standard of the newer ones,
  starting with Admin › Wishlists.** The old page sorted people into
  "workplace › team" (community and friends members all landed in "No
  company", and anyone in several groups showed in one), counted every
  year, and loaded every purchase on the site. Rebuilt like Admin › Groups
  (`src/server/admin-wishlists.ts`, `admin.wishlists`/`admin.wishlistGroups`):
  search; filter by any group (workplaces, teams, communities, friends
  groups); show everyone, problems reported, not checked in, or checked in
  but not picked up; one row per person with every group as a label, this
  season's check-in, picked up and gifted (this season), open problems in
  place; actions: open or copy the wishlist, email about the problems.
  - **Admin › Kudos** next (owner, 27 Nov), rebuilt the same way
    (`src/server/admin-kudos.ts`, `admin.kudos`): it showed the public
    feed's newest 30. Now every thank-you (newest 200 at a time), search by
    message, name or email, filter by any group (the gift's group, or the
    author's workplace or team for workplace thank-yous) and by visible,
    hidden or with photos; photos as thumbnails; who hid it and when; hide,
    show again, and delete after a confirmation. The group filter is one
    shared admin component (`_components/group-filter.tsx`).
  - **Last admin page on the old look:** Settings / Sign-in (providers and
    email setup, ~1,000 lines).
- **27 Nov (owner): a "join a group" email for people with a wishlist but no
  group** (9 on prod that day). Nobody can pick their list up until they're
  in a group. `NO_GROUP` (migration `20261127200000_no_group`): once a
  season, 3 days (`NO_GROUP_DAYS`) after the profile and wishlist were
  saved, until gifting closes; a switched-off group doesn't count as one.
  Same rules as the other reminders (opt-out, quiet hours, daily limit).
  Button: "Join or start a group" to `/groups`. Spec `no-group-email.spec.ts`;
  the mailbox spec checks its links.
- **Nightly run, 28 Nov: "Know another group?" after a member's first gift**
  (growth plan, 26 Nov). The first-gift share window (first ever, or first
  this season) now ends with a short band: "Your Discord server, another
  team or a group of friends can do this too…", with "Start a group" (to
  `/groups`) and "Copy site link". Shown on the first gift only; later
  gifts keep the plain share window. Specs: `group-home` (it shows, links
  to `/groups`) and `wishlist` (not on a second gift).
  - **Waiting on the owner:** merge #119 (the "join a group" email for the 9
    people with a wishlist and no group); approve the organiser "know
    another group?" email wording in `docs/marketing/outreach-drafts.md`
    before it's built.
  - **Next (nightly, 29 Nov):** the organiser referral email once its wording
    is approved; otherwise the backlog item the owner picks, or Settings /
    Sign-in (the last admin page on the old look).
- **28 Nov (owner): merged #119 and #120; approved the organiser "know another
  group?" email wording, and it's built.** `ORGANISER_REFERRAL` (migration
  `20261128080000_organiser_referral`), wording exactly as approved in
  `docs/marketing/outreach-drafts.md` §1 (the closing date comes from the
  season). Once a season per organiser, about the first group they organised
  (one email even for someone running several), once that group has been
  open 2 days (`REFERRAL_AFTER_DAYS`), so it never lands on top of "we're
  live". Same rules as the other reminders (opt-out, quiet hours, daily
  limit). Button: "Open your organiser console". Spec
  `organiser-referral.spec.ts`: a group open 3 days emails its organiser
  once; a group opened today doesn't; every link in the real email opens.
  - **Note:** the email asks organisers to forward it. A forwarded copy keeps
    the organiser's own "Stop reminder emails" link, which asks for a
    confirmation first.
- **28 Nov (owner): Better Stack alert "4 errors in 10 minutes" (12:15 UTC).**
  No email went twice, and nothing was down. The wishlist-problem email
  (27 Nov) retried owners it had already emailed on every hourly run; the
  email log's once-only claim refused each retry, as designed, but Prisma
  logged every refusal as a database error (1–2 an hour since 08:09). The
  two deploys that day each started an extra run, so 6 landed in 15 minutes.
  Fixed: the sender skips problems it already emailed about, and a refused
  claim on `emailLog.create` logs as info ("Email already sent"), not error.
- **28 Nov (owner): the workplace dashboard numbers count this Christmas.**
  They counted every year, site-wide: "not yet picked up" read 114 because it
  included last year's members who haven't come back (their lists are never
  handed out). Now: taking part (checked in for this Christmas, new sign-ups
  included), have had a gift, gifts sent, in your organisation, in your team,
  not yet picked up, all this season; a footnote gives all years' members and
  gifts. Checked: every pick-up (workplace first 3, more, other teams,
  groups) only hands out lists checked in for this season; a new profile with
  a wishlist checks in.
- **Nightly run, 29 Nov: the Christmas recap email, built and switched off**
  (backlog "Year-in-review recap"). When gifting closes (6 January), each
  member who took part hears their own year once: wishlists picked up, gifts
  sent, gifts Santas sent them (only those old enough to show), thank-yous
  posted, the site's rounded total, and "opens again in November". If they
  received a gift and haven't thanked, the button is "Post a thank-you".
  `SEASON_RECAP` (migration `20261129060000_season_recap`); 14 days from
  close; the usual opt-out, quiet hours and daily limit. **Off until the owner
  approves the wording** in `docs/marketing/season-recap.md`
  (`RECAP_APPROVED`). Spec `season-recap.spec.ts`: nothing while open,
  nothing before approval, one each after close; the mailbox spec opens its
  links.
  - Settings / Sign-in (the last admin page on the old look) is held until
    after the season: it holds the Gmail sign-in that sends every email, and
    e2e can't test Google's consent screen.
  - **Waiting on the owner:** merge #123 (this Christmas's dashboard
    numbers); approve the recap wording.
  - **Next (nightly, 30 Nov):** the backlog item the owner picks; otherwise
    check how the "join a group" and organiser emails did on their first days.
- **29 Nov (owner): community and friends members couldn't post a thank-you
  from the home page.** The "Say thank you" form above the thank-you feed
  showed only for members of an approved workplace (`/api/kudos/allowed`),
  so someone only in a Discord community or a friends group could thank only
  through a specific gift, once it showed. Now any member of an approved
  group (workplace, community or friends) sees it; their thank-you lands in
  their group's feed. Workplaces awaiting approval still can't. Spec:
  `group-thanks` (a friends-only member sees the form).
- **29 Nov (owner): the Wall of Kindness shows photos.** It showed text only:
  Day 34 left photos out on purpose, but the public thank-you feed already
  shows them under festive names. Each thank-you on the wall page now shows
  up to 3 of its photos above the message, through our image proxy. The
  shareable wall image (card.png) stays text only. Still never a real name, an
  email or the gift. New test-only route `/api/test-auth/kudos-photos` gives a
  test thank-you photo links without uploading; spec `wall-of-kindness`.
- **29 Nov (owner): recap wording approved; the recap is switched on.**
  `RECAP_APPROVED = true`: it sends from when gifting closes (6 January), for
  14 days. Spec `season-recap` updated (on by default; switching it off per
  run still sends nothing).
- **Nightly run, 30 Nov: "still waiting" email, built and switched off**
  (idea from 29 Nov). From 10 December until the last-order date, Santas who
  have gifted this Christmas hear once how many people in their open groups
  haven't had a gift yet; pick-ups hand out the fewest-gifted lists first, so
  one more pick-up reaches them. `STILL_WAITING` (migration
  `20261130060000_still_waiting`). **Off until the owner approves the wording**
  in `docs/marketing/still-waiting.md` (`STILL_WAITING_APPROVED`). Spec
  `still-waiting.spec.ts`; the mailbox spec opens its links.
  - Checked: the "4 errors in 10 minutes" alert's cause is gone. All 29 prod
    errors in the last two days were already-sent email claims, the last at
    20:23 UTC on 28 Nov, before #122 deployed; none since.
  - Only warnings and errors reach Better Stack, so the new emails' counts are
    in Admin › Status, not the logs.
  - **Waiting on the owner:** merge #127 (recap on); approve the "still
    waiting" wording.
  - **Next (nightly, 1 Dec):** the backlog item the owner picks.
- **30 Nov (owner): "still waiting" wording approved and switched on**
  (`STILL_WAITING_APPROVED = true`, in #128): it starts on 10 December.
  Merged #127, so the recap is on too (from 6 January).
  - Dev e2e caught the wall test's made-up photo links leaking into the
    home page's site-wide feed (a 500 from `/_next/image` in the regression
    spec). Fixed: the photo proxy answers 404 for a photo that isn't in
    storage (it was a 500 with an error log), and the wall test sets the
    links only while it checks the wall.
- **Nightly run, 1 Dec: "still waiting" on the organiser console** (idea from
  30 Nov). Once a group is open, its console shows how many members taking
  part this Christmas haven't had a gift yet, with a message for the group's
  chat ("2 of us are still waiting for a first gift… wishlists with the
  fewest gifts are handed out first"). Counts only, never names. It reaches
  members who stopped the reminder emails. Spec: `organiser-console`.
  - Small fix: "Too many sign-in emails" (our own limit doing its job) logs
    as a warning, not an error that counts towards the alert.
  - **For the owner:** 13 "sign-in link already used" in 24 hours (about 2 a
    day before), in two bursts (10:42–10:48 and 19:41–20:17 UTC on 30 Nov),
    the second ending at the per-address email limit: people opening an old
    link again and again. Option: let a sign-in link work more than once for
    a few minutes after its first use (a security trade-off, the owner's
    call).
  - **Next (nightly, 2 Dec):** the owner's choice on reusable sign-in links;
- **Nightly run, 2 Dec: a used sign-in link no longer stops someone already
  signed in.** "Sign-in link already used" ran at about a dozen a day for a
  second day, in bursts. Some of those are people opening the same link again
  in the browser it already signed in: they're in, so `/auth/error` now sends
  them straight home instead. No change to how links work (each still works
  once); reusable links stay the owner's call. Spec: `sign-in-error`.
  - Small fix: the sign-in window no longer asks authjs.dev for an email icon
    it doesn't have (a 404 and a warning each time); ours is built in.
  - **Waiting on the owner:** merge #129 (organiser "still waiting" card);
    yes or no to reusable sign-in links.
  - **Next (nightly, 3 Dec):** reusable sign-in links if the owner says yes;
    otherwise the backlog item the owner picks.
- **2 Dec (owner): reusable sign-in links.** A sign-in link used to work
  once; about a dozen people a day opened theirs again (phone after laptop,
  another browser, or after a work email scanner) and hit "already used".
  Now the first use works as before and shortens the link's life to 10
  minutes from then (`REUSE_MINUTES`, `src/server/sign-in-links.ts`, wrapping
  the Auth.js adapter's `useVerificationToken`); within those 10 minutes it
  works again, then it stops. An unused link still lasts 24 hours. No
  database change. The used-link page says so. Spec: `mailbox` (a real link
  signs in twice).
  - Also on 2 Dec (owner): Better Stack was at 80% of its quota. Nearly all
    of it was the Easypanel host collector, not the app: logs from every
    service on the server, and metrics growing about 2.25 GB a day. Turned
    off the collector's own logs and Traefik's access logs (about 60% fewer
    logs), and the heavy metric feeds RAoSanta doesn't use (eBPF, service
    map, process counts, Kubernetes, Postgres, Elasticsearch, PgBouncer,
    Nginx, Apache). Metrics retention stays at 30 days (owner).
- **Nightly run, 3 Dec: "last orders" on the organiser console** (idea from
  1 Dec, as a message rather than an image card). In the last-order countdown
  (from 10 December, the same notice as the Santas' banner) and on the day,
  an open group's console shows "N days left to order for Christmas
  delivery" with a message for the group's chat, including how many members
  are still waiting for a first gift. Spec: `last-order` (the organiser sees
  it). Shows only once an admin has set the last-order date (Admin › Season).
  - Better Stack: stored metrics now grow about 0.85 GB a day (2.25 GB
    before the 2 Dec collector change), about 62% less.
  - **Waiting on the owner:** merge #131 (reusable sign-in links); set the
    last-order date in Admin › Season if it isn't set.
  - **Next (nightly, 4 Dec):** the backlog item the owner picks.
- **3 Dec (owner): thank-yous failed with "Access denied".** The photo storage
  (iDrive E2) was over its 10 GB trial and refused every upload, so a
  thank-you with photos failed, and its previews stayed under the form so it
  looked posted. The owner upgraded E2 to 500 GB, and is adding a lifecycle
  rule for the database backups in the E2 dashboard (most of the space; the
  photos are small). Fallback built: a photo that can't be saved no longer
  stops the thank-you. It's posted without that photo, the member is told,
  and the failure is logged (`photo_upload_failed`). Spec `kudos-photos`.
  - Better Stack stopped receiving data on 3 Dec (06:54 UTC app, about 09:30
    collector): over quota. Waiting on the owner's choice (upgrade, 7-day
    metrics, or pause the collector's metrics).
- **4 Dec (owner): Admin overview counted reports, not wishlists.** It read
  "27 wishlist problems reported" for 7 wishlists (several Santas can report
  one list, or one Santa twice). Now: "7 wishlists with problems reported ·
  27 reports". Spec: `admin-console`.
- **Nightly run, 5 Dec: an hourly error summary to site admins.** Better
  Stack has taken no data since 3 Dec (over quota; the collector and its
  29 GB were deleted on 4 Dec and usage is now 0, but ingestion is still
  blocked: an owner action with Better Stack). So errors reached nobody. Now
  the app counts the errors it logs per hour in memory
  (`src/utils/betterstack-logger.ts`), and each hourly run emails site admins
  the hour before's errors (total, top 5 messages), only when there were
  any, day or night, once per admin per hour. `ERROR_DIGEST` (migration
  `20261205060000_error_digest`). Test route `/api/test-auth/log-error`;
  spec `error-digest`.
  - **Waiting on the owner:** ask Better Stack (Billing, or support) to lift
    the ingestion block now that usage is back under the limit.
  - **Next (nightly, 6 Dec):** confirm Better Stack is taking data; then the
    backlog item the owner picks.
- **Nightly run, 6 Dec: the overview's problem count opens the problems.**
  "See them" goes to Admin › Wishlists with "Problems reported" already
  chosen (`/admin/links?show=problems`). Spec: `admin-wishlists`.
  - Better Stack is taking data again (since 5 Dec, 07:57 UTC). Since
    reusable sign-in links (#131), "sign-in link already used": 0 (was about
    12 a day). Only warnings: slow Discord calls (Discord's API, 1 to 2 s;
    left uncached so a member who just joined a server can join its group
    straight away).
  - **Next (nightly, 7 Dec):** the backlog item the owner picks.
- **Nightly run, 7 Dec: Google and Discord sign-ins that lose their check.**
  The 6 Dec error summary (09:00 to 10:00 UK) held two Auth.js errors, about a
  minute apart: `InvalidCheck` ("pkceCodeVerifier cookie was missing") and a
  Google `CallbackRouteError` ("iss" missing), most likely one person: sign-in
  finished in another browser or app, then a retry with the old link. The only
  two of either kind in 30 days.
  - `InvalidCheck` now logs as a warning (the member's side, like a used link),
    so it stays out of the hourly error summary. The Google "iss" error stays
    an error: if it repeats, it can be a real Google set-up problem.
  - `/auth/error?error=Configuration` (where Auth.js sends both) now says
    "We couldn't finish signing you in" and tells the member to start again
    in this browser. Spec `sign-in-error`.
  - **Next (nightly, 8 Dec):** the backlog item the owner picks.
- **Nightly run, 8 Dec (owner, 7 Dec): "Nobody left out".** From 14 December,
  next to "Pick up another" (workplace and every friends/community group):
  **"Pick up one nobody's gifted yet"**. It hands out a list with no gift this
  Christmas: from the group you're in first; when every list there has a gift,
  from any other open group (shown as "Another group", never named). Within
  that: lists nobody has reported a problem with first, then the fewest
  people holding it, then at random. `wishlist.claimUngifted`,
  `src/server/nobody-left-out.ts`. Test users get it early on dev (test login
  on); real members and prod only from 14 Dec. Spec `nobody-left-out`.
  - The workplace label "Another organisation" is now "Another group" (a list
    from elsewhere can now be a community's).
  - **Email campaign, built but off** (`NOBODY_LEFT_OUT_APPROVED = false`,
    migration `20261208060000_nobody_left_out`): once from 14 Dec to members
    in an open group, with how many lists are waiting in their groups and in
    others. Wording for approval: `docs/marketing/nobody-left-out.md`.
  - **Waiting on the owner:** (1) approve the email wording; (2) confirm that
    friends and community lists may go to members of other groups (the owner
    asked for it on 7 Dec; until now they stayed in their group). One line in
    `pickUngifted` limits "elsewhere" to workplaces if not.
  - **Next (nightly, 9 Dec):** the owner's answers on the above; otherwise
    the backlog item the owner picks.
- **9 to 12 Dec: no nightly runs** (the session was offline). Prod stayed
  healthy: no errors logged, monitors up; the 8 Dec backup failed once and
  ran from 9 Dec.
- **Nightly run, 13 Dec: "fully gifted" email to organisers (built, off).**
  When everyone taking part in an open group (3 or more people) has had a
  gift this Christmas, each organiser hears once, with how many lists in
  other groups are still waiting and the "Pick up one nobody's gifted yet"
  button. `GROUP_FULLY_GIFTED` (migration `20261213060000_group_fully_gifted`),
  `groupFullyGiftedEmails` in `launch.ts`, off
  (`GROUP_FULLY_GIFTED_APPROVED = false`). Wording for approval:
  `docs/marketing/group-fully-gifted.md`. Spec `group-fully-gifted`. Built on
  #138, so its PR includes #138.
  - **Waiting on the owner:** #138's two decisions and merge (it starts on
    14 Dec); then this email's wording.
  - **Next (nightly, 14 Dec):** check "Nobody left out" went live on prod if
    #138 is merged; otherwise the owner's answers.
- **13 Dec (owner): #138 and #139 merged**, deployed to prod (35
  migrations). Both emails stay off until the owner approves their wording.
- **Nightly run, 14 Dec: the "still waiting" counter.** "Nobody left out" is
  live on prod (no errors since the deploy). Beside its button, one line:
  "**N people** still waiting for a first gift: X here, Y in other groups"
  (you're never counted), or "Everyone taking part has had a gift. Nobody
  left out!" when N is 0. `wishlist.waitingCounts`, `waitingCounts` in
  `src/server/nobody-left-out.ts`; it updates after each pick-up. Shown only
  while the button is on. Spec `nobody-left-out`.
  - **Waiting on the owner:** the wording of the two emails
    (`docs/marketing/nobody-left-out.md`, `docs/marketing/group-fully-gifted.md`).
  - **Next (nightly, 15 Dec):** the owner's answers; otherwise the backlog
    item the owner picks.
- **14 Dec (owner): #140 merged** (the "still waiting" counter), deployed to
  prod (healthy, 35 migrations).
- **Nightly run, 15 Dec: full regression on dev, no new feature.** No owner
  answers and no backlog item picked, and the backlog is nearly empty (the
  calendar file, session refresh race, share-card views and arrival tracking
  are all built). So a quiet day before the Christmas peak:
  - Full e2e suite against dev (`a8fa936`, the same code as prod): 388
    passed on desktop and mobile, none failed.
  - Prod, last 24 hours: no errors. Warnings: 3 "harmless race" database
    write conflicts and 3 Auth.js "Cannot parse action at /api/auth/config"
    (requests to a path Auth.js doesn't serve; already a warning).
  - Runner note: dev's `TEST_LOGIN_SECRET` is stored in quotes; strip them
    before passing it as `E2E_TEST_LOGIN_SECRET`, or every test-login call
    gets a 404.
  - **Waiting on the owner:** the wording of the two emails
    (`docs/marketing/nobody-left-out.md`, `docs/marketing/group-fully-gifted.md`).
    The "nobody left out" email stops by itself at the last-order date, so
    it is only useful if approved before then.
  - **Next (nightly, 16 Dec):** the owner's answers; otherwise the backlog
    item the owner picks (suggested: "late gifts welcome", below).
- **Nightly run, 16 Dec: "late gifts welcome"** (the 15 Dec backlog idea,
  changed). From 14 December, a member with a wishlist in an approved group
  sees "After Christmas is fine too" on the home page, with one tickbox,
  "Happy to get a gift after Christmas". From the day after the last-order
  date, "Pick up one nobody's gifted yet" puts those lists first (after "no
  reported problem", before "fewest holders"). Nobody's list is held back.
  - **Changed from the idea:** the idea was to hand out *only* those lists
    after last orders. The site already tells Santas then that "Gifts that
    arrive in the New Year are still random acts", so a filter would go
    against it and leave people out. A priority does not.
  - **No surprise spoiled:** the card shows whether or not a gift is on its
    way (gifts to you stay hidden for a few days), so it never hints at one.
  - Saved per Christmas (`User.lateGiftsSeason`, migration
    `20261216060000_late_gifts`), so next year starts unticked.
    `profile.lateGifts`, `profile.setLateGifts`, `pastLastOrder` and
    `rankUngifted` in `src/server/nobody-left-out.ts`. Spec `late-gifts`.
    The ranking was checked with a script against `rankUngifted`; the
    last-order date is global on dev, so the spec doesn't move it.
  - **Fix found along the way (also on prod):** a pick-up made while a
    group tab's first parcel load was still on its way came back empty
    until a reload. React Query reuses a load that has no data yet instead
    of fetching again, and that load was sent before the pick-up. Now the
    load is cancelled first (`refresh` in `groups/group-home.tsx`). Seen as
    a dev CI failure in `group-home`; reproduced with spec `pick-up-race`,
    which holds that load's answer back.
  - **Waiting on the owner:** merge #141 (roadmap) and this PR; the wording
    of the two emails (`docs/marketing/nobody-left-out.md`,
    `docs/marketing/group-fully-gifted.md`).
  - **Next (nightly, 17 Dec):** the owner's answers; otherwise the backlog
    item the owner picks.
- **18 Dec (owner): "Approve and Merge".** #142 merged (late gifts welcome,
  the group pick-up race fix); #141 closed (its roadmap change was in #142).
  Both email wordings approved: "Nobody left out" (`NOBODY_LEFT_OUT_APPROVED`,
  sends once, until the last-order date) and "Everyone in your group has had
  a gift" to organisers (`GROUP_FULLY_GIFTED_APPROVED`) are switched on.
  - **Next (nightly, 19 Dec):** check the first sends of both emails on prod
    (Admin › Status, errors); then the backlog item the owner picks.
- **19 Dec (owner): Better Stack errors after the emails went on.**
  - **Reminder emails, 10:45 UTC:** the first run with "nobody left out" on
    tried a batch of emails, and Gmail answered `454 4.7.0 Too many login
    attempts` for every one: the reminder mailer had no pool, so nodemailer
    logged in to Gmail again for each message. The run stopped after 3
    failures, the hourly email-server check hit the same block, and both
    heartbeats went down. Sign-in links use the same Gmail account, so they
    were at risk while the block lasted. Fix: one pooled connection, one
    login, up to 100 messages, at most 30 a minute (`POOL` in
    `src/server/email/mailer.ts`). Checked against a local SMTP server: 10
    emails took 10 logins before, 1 after.
  - **Sign-in errors, 11:02 UTC:** a scanner opened the Google and email-link
    sign-in callbacks with nothing in them, twice in ten seconds (4 errors:
    the alert). A Google callback with no parameters, or a link with no
    token, is now a warning (`emptyCallback` in `src/server/auth-dynamic.ts`).
    A Google reply with parameters but no "iss" stays an error.
  - **Waiting on the owner:** merge #144. **Done 19 Dec (owner): merged and
    live on prod.** Both heartbeats were already back up at 11:43 UTC,
    before the deploy: Gmail's block lifted by itself. No errors since.
- **Nightly run, 20 Dec: late-gift count for organisers** (the 16 Dec
  backlog idea). After the last-order date, the organiser console's "still
  waiting" card says how many of those members are happy to get a gift
  after Christmas ("1 of them is happy to get a gift after Christmas. Their
  lists go out first now."), and the message for the group's chat gets a
  line: "…so it's not too late." Counts only, never names. Before last
  orders nothing changes.
  - `stats.lateWelcome` in `groups.manage` (null until the UK day after the
    last-order date, `pastLastOrder`), `lateWelcomeLine` and
    `stillWaitingMessage` in `src/lib/invite-message.ts`. New test in spec
    `last-order` (it moves dev's last-order date and puts it back).
  - Prod overnight (19 Dec 15:58 to 20 Dec 04:50 UTC): no errors, no
    warnings; all three heartbeats up; no open incidents. The first sends of
    the two new emails can't be counted from here (prod logs only warnings
    and errors): Admin › Status shows them.
  - **Next (nightly, 21 Dec):** the owner's answers; otherwise the backlog
    item the owner picks.

- **20 Dec (owner): who gifted, on Admin › Wishlists.** The "Gifted" number
  is now a button. It opens each gift behind it: the Santa (name and
  email), when they marked it gifted, the group it was picked up in, when it
  arrived (if the member said so), and the Santa's note, or "No note". Site
  admins only, like the rest of the page; members still never see who
  gifted them or the notes. `gifts` on each row of `adminWishlists`
  (`src/server/admin-wishlists.ts`), `GiftsButton` in
  `src/app/admin/links/page.tsx`. New test in spec `admin-wishlists`.
- **Nightly run, 21 Dec: Boxing Day "thank your Santa" email, built switched
  off.** No owner pick, so the idea from the 20 Dec update. From 10:00 UK on
  26 December until 31 December, once, to members sent a gift this Christmas
  who haven't thanked for it: "Did a mystery Santa make your Christmas?",
  with a "Post a thank-you" button. Only gifts old enough to show on the site
  count; anyone who posted a thank-you since their latest gift is skipped.
  - `BOXING_DAY_APPROVED = false` and `sendBoxingDayThanks` in
    `src/server/email/reminders.ts`, template `boxingDayThanks`, email kind
    `BOXING_DAY_THANKS` (migration `20261221060000_boxing_day_thanks`), label
    on Admin › Status. Spec `boxing-day-thanks`. The hourly run's log line
    now also counts "nobody left out", "fully gifted" and this email.
  - Prod, 20 Dec 04:50 to 21 Dec 04:50 UTC: no errors. The scanner came back
    7 times; its empty sign-in callbacks are now warnings (the 19 Dec fix
    works), so no alert. All heartbeats up; no incidents.
  - **Waiting on the owner:** the wording in
    `docs/marketing/boxing-day-thanks.md`, by 25 December for it to go on
    Boxing Day; and merging this PR.
  - **Next (nightly, 22 Dec):** the owner's answers; otherwise the backlog
    item the owner picks.
- **22 Dec (owner): #147 merged** (Boxing Day thanks, built off), live on prod
  (37 migrations). The owner then approved the wording: `BOXING_DAY_APPROVED`
  is now `true`, so it sends from 10:00 UK on 26 December.
  - **Next (nightly, 27 Dec):** check the Boxing Day sends on prod (Admin ›
    Status, errors).
- **Nightly run, 22 Dec: full regression on dev, no new feature** (Christmas
  week, #148 waiting). Full e2e suite against dev (`0c2dc24`: prod plus the
  Boxing Day switch): 395 passed, 4 skipped, 2 failed. Both failures were in
  the tests, not the site; both fixed and run 3 times each on desktop and
  mobile (18 of 18 passed):
  - `pick-up-race`: the held parcel load was still on its way when the test
    ended ("route.fetch: Target page ... has been closed"). The test now
    removes its route handlers at the end, ignoring that error.
  - `nobody-left-out`: the thank-you feed now has a tab per group with the
    same name as the group's gifting tab, so "the tab named E2E Left Out"
    matched two. The test now picks it in the "Gifting in" tab list.
  - Prod, 21 Dec 04:50 to 22 Dec 04:50 UTC: no errors; 73 Auth.js warnings,
    all from the scanner (now warnings, no alert). Heartbeats up; no incidents.
  - **Waiting on the owner:** merge #148 (switches the Boxing Day email on)
    by 25 December; merge this PR (tests only).
  - **Next (nightly, 23 Dec):** the owner's answers; otherwise a quiet day
    (Christmas): health checks only.
- **Nightly run, 23 Dec: quiet day (Christmas), health checks only.** Prod
  and dev healthy (37 and 41 migrations). Prod, 22 Dec 04:50 to 23 Dec 04:50
  UTC: no errors; 31 Auth.js warnings, all from the scanner. Heartbeats up; no
  incidents. #148 and #149 still open, both green and clean, no comments.
  - **Waiting on the owner:** merge #148 by 25 December (Boxing Day email
    sends from 10:00 UK on 26 December); merge #149 (tests only).
  - **Next (nightly, 24 Dec):** the owner's answers; otherwise health checks
    only.
- **Nightly run, 24 Dec: quiet day (Christmas), health checks only.** Prod
  and dev healthy. Heartbeats up; no incidents. #148 and #149 still open,
  green and clean, no comments.
  - Prod, 23 Dec 04:50 to 24 Dec 04:50 UTC: 1 error, 1 harmless write race,
    24 scanner warnings. The error (19:29 UTC) was Auth.js
    `OAuthAccountNotLinked`: a Google or Discord account already linked to a
    different member. The member saw our error page ("That email address
    already has an account"). One sign-in only, so no change today.
  - **Backlog:** that page's wording fits a new account with a known email,
    but this case is usually a member signed in as one account who connects a
    Google or Discord account that belongs to another. Add a line such as "or
    sign out first, then sign in with that account".
  - **Waiting on the owner:** merge #148 by 25 December (the Boxing Day email
    sends from 10:00 UK on 26 December); merge #149 (tests only).
  - **Next (nightly, 25 Dec):** health checks only.
- **Nightly run, 25 Dec: quiet day (Christmas Day), health checks only.**
  Prod and dev healthy. Heartbeats up; no incidents. Prod, 24 Dec 04:50 to
  25 Dec 04:50 UTC: no errors; 2 slow tRPC calls; 52 scanner warnings
  (probes for `.env`, `.git/config`, `config.json` under `/api/auth`, all
  answered by Auth.js with nothing). #148 and #149 still open, green and
  clean, no comments.
  - **Correction on the #148 deadline:** the Boxing Day email sends from
    10:00 UK on 26 December until 31 December (`boxingDayUntil`). Merged
    later than 25 December, it still goes out, just from the first hourly run
    after the deploy (in sending hours, 08:00 to 21:00 UK).
  - **Waiting on the owner:** merge #148 (best before 10:00 UK on 26
    December); merge #149 (tests only).
  - **Next (nightly, 26 Dec):** health checks; if #148 is live, check the
    first Boxing Day sends (Admin › Status, errors).
- **Nightly run, 26 Dec: health checks; one backup failure.** Prod and dev
  healthy (37 and 41 migrations). Prod, 25 Dec 04:50 to 26 Dec 04:50 UTC: no
  errors; 1 harmless write race; 14 scanner warnings.
  - **Backup failure (owner to check):** the nightly backup (`ras/db-backup`,
    outside Easypanel) reported `fail` to its heartbeat at 03:13 UTC.
    Better Stack incident 1075777498 is open, and the owner was emailed. The
    prod database itself is up. The backup script and its env are the
    owner's, so the routine didn't open them.
  - #148 not merged yet, so no Boxing Day emails at 10:00 UK. Merged any time
    up to 31 December, it sends from the next hourly run in sending hours.
  - **Waiting on the owner:** check the backup; merge #148 and #149.
  - **Next (nightly, 27 Dec):** health checks; whether the backup ran; if
    #148 is live, the first Boxing Day sends.
- **Nightly run, 27 Dec: health checks only.** Prod and dev healthy.
  - **Backup recovered:** incident 1075777498 (26 Dec 03:13 UTC, "fail")
    resolved itself at 02:37 UTC on 27 Dec, when the next backup reported
    success. One missed night; no action from the routine. Why it failed is
    still unknown (the backup is the owner's).
  - Prod, 26 Dec 04:50 to 27 Dec 04:50 UTC: no log lines at all (no errors,
    no warnings, not even the scanner). To check logging still works, the
    routine made one request that logs a warning
    (`/api/auth/log-check-27dec`); it reached Better Stack within seconds.
  - #148 and #149 still open, green and clean, no comments. The Boxing Day
    email can still go out until 31 December once #148 is live.
  - **Waiting on the owner:** merge #148 and #149.
  - **Next (nightly, 28 Dec):** health checks; if #148 is live, the first
    Boxing Day sends.
- **Nightly run, 28 Dec: health checks only.** Prod and dev healthy. All
  heartbeats up (the backup ran again); no incidents. Prod, 27 Dec 04:52 to
  28 Dec 04:50 UTC: no errors; 1 harmless write race; 65 scanner warnings
  (one visit at 20:26 UTC). #148 and #149 still open, green and clean.
  - **Waiting on the owner:** merge #148 (Boxing Day email, can go out until
    31 December) and #149 (tests only).
  - **Next (nightly, 29 Dec):** health checks; if #148 is live, the sends.
- **28 Dec (owner): #148 and #149 merged**, live on prod at 13:42 UTC. The
  Boxing Day email is on; the 13:45 UTC run and every run since had no errors.
  The count of sends shows on Admin › Status ("Boxing Day thanks").
- **Nightly run, 29 Dec: clearer "account already in use" sign-in page**
  (backlog from 24 Dec). Prod healthy: no errors, 29 scanner warnings,
  heartbeats up, no incidents.
  - `OAuthAccountNotLinked` (`src/app/auth/error/page.tsx`): title "That
    account is already in use here" (was "That email address already has an
    account"), plus a line for members who are already signed in: "Already
    signed in? That Google or Discord account belongs to another account here.
    Sign out first, then sign in with it."
  - New e2e test in `e2e/sign-in-error.spec.ts`.
  - **Waiting on the owner:** merge this PR.
  - **Next (nightly, 30 Dec):** health checks; Boxing Day sends end 31 Dec.
- **Nightly run, 30 Dec: health checks only.** Prod and dev healthy. All
  heartbeats up (backup ran); no incidents. Prod, 29 Dec 04:50 to 30 Dec
  04:50 UTC: no errors; 1 harmless write race; 30 scanner warnings (one visit,
  22:03 UTC). Boxing Day emails: every hourly run clean; last day 31 Dec.
  - **Waiting on the owner:** merge #150 (sign-in error wording).
  - **Next (nightly, 31 Dec):** health checks; the last Boxing Day sends.
- **Nightly run, 31 Dec: health checks only.** Prod and dev healthy. All
  heartbeats up (backup ran); no incidents. Prod, 30 Dec 04:50 to 31 Dec
  04:50 UTC: no errors; 7 scanner warnings (one visit, 10:32 UTC). Boxing Day
  emails: every run clean; today is the last day they can go out.
  - The season closes on 6 January by default (`season.ts`, unless an admin
    set another date).
  - **Waiting on the owner:** merge #150 (sign-in error wording).
  - **Next (nightly, 1 Jan):** health checks; plan for the season's close.
- **Nightly run, 1 Jan 2027: health checks; season-close check.** Prod and
  dev healthy. All heartbeats up (backup ran); no incidents. Prod, 31 Dec
  04:50 to 1 Jan 04:50 UTC: no errors; 1 harmless write race; 22 scanner
  warnings. Boxing Day emails ended 31 Dec 23:59 UTC with no errors.
  - **Season close (6 Jan 23:59 UTC by default):** checked the code. The
    season year runs 1 Aug to 31 Jul (`seasonYearOf`), so New Year didn't
    close it early. At close, pick-ups stop (`giftingOpen`), reminder emails
    stop (their windows end at `closesAt`), and invite posters say "Back next
    November". Gift pages stay live. `e2e/season.spec.ts` covers this.
  - **Question for the owner:** after 6 January there is little to watch.
    Keep the nightly routine, or change it to weekly health checks until the
    2027 work starts?
  - **Waiting on the owner:** merge #150 (sign-in error wording).
  - **Next (nightly, 2 Jan):** health checks.
- **Nightly run, 2 Jan: health checks only.** Prod and dev healthy. All
  heartbeats up (backup ran); no incidents. Prod, 1 Jan 04:50 to 2 Jan 04:50
  UTC: no errors; 2 harmless write races; 72 scanner warnings (one visit,
  02:03 UTC).
  - **Waiting on the owner:** merge #150; answer on the routine's pace after
    6 January (nightly or weekly).
  - **Next (nightly, 3 Jan):** health checks.
