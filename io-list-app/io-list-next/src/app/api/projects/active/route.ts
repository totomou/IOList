import { NextResponse } from "next/server";
import { setActive } from "@/lib/projectStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: Request) {
  const { id } = await req.json();
  return NextResponse.json(setActive(id));
}
