import { NextResponse } from "next/server";
import { readIndex, createProject, duplicateProject } from "@/lib/projectStore";
import { log } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(readIndex());
}

export async function POST(req: Request) {
  const body = await req.json();
  const name = body.name || "Nouveau projet";
  if (body.duplicateFrom) {
    const { index, project } = duplicateProject(body.duplicateFrom, name, body.activate !== false);
    log(`Projet dupliqué : ${project.name}`, "SUCCESS", "projet");
    return NextResponse.json({ index, project });
  }
  const { index, project } = createProject(name, body.activate !== false);
  log(`Projet créé : ${project.name}`, "SUCCESS", "projet");
  return NextResponse.json({ index, project });
}
