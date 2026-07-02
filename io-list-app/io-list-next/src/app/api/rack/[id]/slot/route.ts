import { NextResponse } from "next/server";
import { log } from "@/lib/storage";
import { getRacks, saveRacks, slotVide } from "@/lib/rackStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { carte_id, position, nombre } = await req.json();
  const racks = getRacks();
  const rack = racks.find((r) => r.id === id);
  if (!rack) return NextResponse.json({ error: "Rack introuvable" }, { status: 404 });

  const nb = parseInt(String(nombre)) || 1;
  for (let i = 0; i < nb; i++) {
    const ns = slotVide(0);
    ns.carte_id = carte_id;
    ns.occupe = true;
    if (position === undefined || position === null || position >= rack.slots.length) {
      ns.numero = rack.slots.length;
      rack.slots.push(ns);
    } else {
      const p = Math.max(1, parseInt(String(position)) + i);
      ns.numero = p;
      rack.slots.splice(p, 0, ns);
    }
  }
  rack.slots.forEach((s, idx) => (s.numero = idx));
  saveRacks(racks);
  log(`${nb} slot(s) ajouté(s) à ${rack.nom}`, "SUCCESS", "rack");
  return NextResponse.json(rack);
}
