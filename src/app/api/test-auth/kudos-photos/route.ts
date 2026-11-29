import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "~/server/db";
import { isTestAuthAuthorised, testDomain } from "~/server/utils/test-auth";

/**
 * Test-only (same gate as ../login): give one of this run's thank-yous photo
 * links without uploading anything (29 Nov: the Wall of Kindness shows
 * photos). Uploads would write to real storage, so tests set the links.
 *
 * POST { kudosId, photos: string[] } -> { ok }
 */
const body = z.object({ kudosId: z.string(), photos: z.array(z.string().url()).max(5) });

export async function POST(req: NextRequest) {
  if (!isTestAuthAuthorised(req)) return new NextResponse("Not Found", { status: 404 });
  const input = body.safeParse(await req.json().catch(() => ({})));
  if (!input.success) return NextResponse.json({ error: input.error.message }, { status: 400 });
  const r = await db.kudos.updateMany({
    where: { id: input.data.kudosId, user: { email: { endsWith: `@${testDomain(req)}` } } },
    data: { images: JSON.stringify(input.data.photos) },
  });
  return NextResponse.json({ ok: r.count === 1 });
}
