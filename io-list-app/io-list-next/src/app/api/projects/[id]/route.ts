import { NextResponse } from "next/server";
import { updateProject, deleteProject } from "@/lib/projectStore";
import { log } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const index = updateProject(id, { name: body.name, archived: body.archived });
  log(`Projet modifié : ${id}`, "INFO", "projet");
  return NextResponse.json(index);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const index = deleteProject(id);
  log(`Projet supprimé : ${id}`, "WARNING", "projet");
  return NextResponse.json(index);
}
