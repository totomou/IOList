import { NextResponse } from "next/server";
import { log } from "@/lib/storage";
import { getRacks, saveRacks } from "@/lib/rackStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const racks = getRacks();
  const rack = racks.find((r) => r.id === id);
  if (!rack) return NextResponse.json({ error: "Rack introuvable" }, { status: 404 });

  if (body.nom !== undefined) rack.nom = body.nom;
  if (body.description !== undefined) rack.description = body.description;
  // Nom de l'armoire principale (rack principal uniquement)
  if (body.armoire !== undefined && rack.type === "principal") rack.armoire = body.armoire;
  // Rattachement à un automate (extension uniquement)
  if (body.automate_id !== undefined && rack.type === "extension") {
    rack.automate_id = body.automate_id || null;
  }
  // Adresses de début par type : nombre = valeur fixée, null/"" = retour à l'auto.
  for (const k of ["startI", "startQ", "startIW", "startQW"] as const) {
    if (body[k] !== undefined) {
      if (body[k] === null || body[k] === "") delete rack[k];
      else rack[k] = Number(body[k]);
    }
  }
  saveRacks(racks);
  log(`Armoire modifiée : ${rack.nom}`, "INFO", "rack");
  return NextResponse.json(rack);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let racks = getRacks();
  const cible = racks.find((r) => r.id === id);

  // Cascade : supprimer un automate (principal) emporte ses armoires d'extension rattachées.
  const toRemove = new Set<string>([id]);
  if (cible?.type === "principal") {
    racks.filter((r) => r.type === "extension" && r.automate_id === id).forEach((r) => toRemove.add(r.id));
  }

  racks = racks.filter((r) => !toRemove.has(r.id));
  racks.forEach((r, i) => (r.numero = i));
  saveRacks(racks);
  const extra = toRemove.size - 1;
  log(`Rack supprimé : ${cible?.nom}${extra > 0 ? ` (+${extra} extension(s))` : ""}`, "WARNING", "rack");
  return NextResponse.json({ success: true, removed: toRemove.size });
}
