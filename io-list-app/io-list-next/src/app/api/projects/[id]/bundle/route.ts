import { NextResponse } from "next/server";
import { buildBundle } from "@/lib/projectStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return NextResponse.json(buildBundle(id));
}
