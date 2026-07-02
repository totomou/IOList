import { NextResponse } from "next/server";
import { log } from "@/lib/storage";
import { getRacks, saveRacks } from "@/lib/rackStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// PUT /api/rack/:id/slot/:numero/move  body { to }
// Déplace le slot `numero` vers la position `to`. (corrige le bug du drag&drop / Monter-Descendre)
export async function PUT(req: Request, ctx: { params: Promise<{ id: string; numero: string }> }) {
  const { id, numero } = await ctx.params;
  const { to } = await req.json();
  const racks = getRacks();
  const rack = racks.find((r) => r.id === id);
  if (!rack) return NextResponse.json({ error: "Rack introuvable" }, { status: 404 });

  const from = parseInt(numero);
  let dest = parseInt(String(to));
  const n = rack.slots.length;
  if (Number.isNaN(from) || from < 0 || from >= n) {
    return NextResponse.json({ error: "Position source invalide" }, { status: 400 });
  }
  // Clamp destination dans les bornes
  dest = Math.max(0, Math.min(dest, n - 1));
  if (dest === from) return NextResponse.json(rack);

  // Slot source verrouillé → interdit
  if (rack.slots[from].verrouille) {
    return NextResponse.json({ error: "Slot verrouillé" }, { status: 403 });
  }
  // Interdit de passer avant un slot 0 verrouillé (CPU)
  if (dest === 0 && rack.slots[0]?.verrouille) {
    return NextResponse.json({ error: "Impossible de placer avant le slot 0 (CPU)" }, { status: 403 });
  }

  const [moved] = rack.slots.splice(from, 1);
  rack.slots.splice(dest, 0, moved);
  rack.slots.forEach((s, i) => (s.numero = i));
  saveRacks(racks);
  log(`Slot déplacé ${from} → ${dest} dans ${rack.nom}`, "INFO", "rack");
  return NextResponse.json(rack);
}
