import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { isTestAuthAuthorised } from "~/server/utils/test-auth";
import { createChildLogger } from "~/utils/logger";

const logger = createChildLogger("e2e");

/**
 * Test-only (same gate as ../login): log one error, so e2e can check the
 * site admins' hourly error summary (5 Dec). POST { message } -> { ok }
 */
const body = z.object({ message: z.string().min(1).max(200) });

export async function POST(req: NextRequest) {
  if (!isTestAuthAuthorised(req))
    return new NextResponse("Not Found", { status: 404 });
  const input = body.safeParse(await req.json().catch(() => ({})));
  if (!input.success)
    return NextResponse.json({ error: input.error.message }, { status: 400 });
  logger.error({ errorType: "e2e_test" }, input.data.message);
  return NextResponse.json({ ok: true });
}
