import { NextResponse } from "next/server";
import { setArchiveFolder } from "@/lib/projectStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: Request) {
  const { archiveFolder } = await req.json();
  return NextResponse.json(setArchiveFolder(String(archiveFolder ?? "")));
}
