# "Fully gifted" email to organisers (draft, waiting for the owner's approval, 13 Dec 2026)

Built and tested, but sending is off (`GROUP_FULLY_GIFTED_APPROVED = false` in
`src/server/email/launch.ts`) until the owner approves the wording.

**Who:** each organiser of an open group (workplace, community or friends)
where everyone taking part this Christmas has had a gift. Only groups with at
least 3 people taking part. Once per organiser per group per season. The
usual opt-out, quiet hours (08:00 to 21:00 UK) and daily limit apply.

**When:** any time gifting is open, as soon as the group's last list gets a gift.

**Subject:** Everyone in Book Club has had a gift 🎉

> **Nobody left out**
>
> Hi Sam,
>
> All 8 people taking part in Book Club have had a gift this Christmas. Thank
> you for bringing them together.
>
> 5 people in other groups haven't had a gift yet. If your group would like
> to help, "Pick up one nobody's gifted yet" gives each of you one of their
> wishlists. You never see whose list it is.
> *(only while lists in other groups are waiting)*
>
> Share this with your group if you like. No pressure: there's no draw, and
> nobody keeps score.
>
> Random Acts of Santa
>
> **[Open your organiser console]**

It never names anyone or any other group. It depends on #138 ("Pick up one
nobody's gifted yet"): merge #138 first.
