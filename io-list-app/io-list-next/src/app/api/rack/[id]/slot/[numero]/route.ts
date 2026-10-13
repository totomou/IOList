import { NextResponse } from "next/server";
import { log } from "@/lib/storage";
import { getRacks, saveRacks } from "@/lib/rackStore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(req: Request, ctx: { params: Promise<{ id: string; numero: string }> }) {
  const { id, numero } = await ctx.params;
  const body = await req.json();
  const racks = getRacks();
  const rack = racks.find((r) => r.id === id);
  if (!rack) return NextResponse.json({ error: "Rack introuvable" }, { status: 404 });
  const n = parseInt(numero);
  if (n < 0 || n >= rack.slots.length) return NextResponse.json({ error: "Numéro invalide" }, { status: 400 });
  if (body.ip !== undefined) rack.slots[n].ip = body.ip;
  if (body.mac !== undefined) rack.slots[n].mac = body.mac;
  if (body.masque !== undefined) rack.slots[n].masque = body.masque;
  if (body.passerelle !== undefined) rack.slots[n].passerelle = body.passerelle;
  if (body.produitAssocieRef !== undefined) {
    rack.slots[n].produitAssocieRef = body.produitAssocieRef ? String(body.produitAssocieRef) : undefined;
  }
  if (body.produitsAssociesRefs !== undefined) {
    rack.slots[n].produitsAssociesRefs = Array.isArray(body.produitsAssociesRefs)
      ? body.produitsAssociesRefs.map((r: unknown) => String(r))
      : undefined;
  }
  // Remplacement de la carte d'un slot (CPU ou carte E/S). On change seulement la référence :
  // les index de slots et les signaux rattachés sont préservés. Pour un CPU, les slots virtuels
  // (E/S intégrées) sont réaffectés à la nouvelle référence.
  if (body.carte_id !== undefined && !rack.slots[n].virtuel) {
    const ancien = rack.slots[n].carte_id;
    const nouveau = body.carte_id || null;
    rack.slots[n].carte_id = nouveau;
    rack.slots[n].occupe = !!nouveau;
    if (ancien) {
      for (const s of rack.slots) if (s.virtuel && s.carte_id === ancien) s.carte_id = nouveau;
    }
  }
  saveRacks(racks);
  log(`Slot ${n} modifié (${rack.nom})`, "INFO", "rack");
  return NextResponse.json(rack);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; numero: string }> }) {
  const { id, numero } = await ctx.params;
  const racks = getRacks();
  const rack = racks.find((r) => r.id === id);
  if (!rack) return NextResponse.json({ error: "Rack introuvable" }, { status: 404 });

  const n = parseInt(numero);
  if (n < 0 || n >= rack.slots.length) {
    return NextResponse.json({ error: "Numéro invalide" }, { status: 400 });
  }
  if (rack.slots[n].verrouille) {
    return NextResponse.json({ error: "Slot verrouillé" }, { status: 403 });
  }
  rack.slots.splice(n, 1);
  rack.slots.forEach((s, i) => (s.numero = i));
  saveRacks(racks);
  log(`Slot ${n} retiré de ${rack.nom}`, "INFO", "rack");
  return NextResponse.json(rack);
}
