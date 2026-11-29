import { NextResponse } from "next/server";
import { getAuth } from "~/server/auth-dynamic";
import { db } from "~/server/db";

/**
 * Who sees the "Say thank you" form above the thank-you feed: members of any
 * approved (ACTIVE) group, a workplace, a community or a friends group. It
 * was workplaces only, so someone only in a Discord community or a friends
 * group had no way to post one (owner, 29 Nov). Their thank-you shows in
 * their group's feed (groupFeed). Teams count through their workplace.
 */
export async function GET() {
  try {
    const auth = await getAuth();
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ allowed: false });
    }

    const member = await db.membership.findFirst({
      where: { userId: session.user.id, group: { status: "ACTIVE", kind: { not: "TEAM" } } },
      select: { id: true },
    });
    return NextResponse.json({ allowed: !!member });
  } catch {
    return NextResponse.json({ allowed: false });
  }
}
