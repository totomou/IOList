import { NextResponse } from "next/server";
import { readJson, log, uuid } from "@/lib/storage";
import { getRacks, saveRacks, slotVide } from "@/lib/rackStore";
import type { Carte, Rack, Slot } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(getRacks());
}

export async function POST(req: Request) {
  const body = await req.json();
  const racks = getRacks();
  const numero = racks.length;
  const slots: Slot[] = [];

  if (body.type === "principal" && body.cpu_id) {
    const slot0 = slotVide(0);
    slot0.carte_id = body.cpu_id;
    slot0.occupe = true;
    slot0.verrouille = true;
    slots.push(slot0);

    // Slots virtuels pour les E/S intégrées du CPU
    const catalogue = readJson<{ cartes: Carte[] }>("catalogue.json", { cartes: [] }).cartes;
    const cpu = catalogue.find((c) => c.id === body.cpu_id);
    if (cpu) {
      const mapping: [string, number][] = [
        ["TOR_E", cpu.es_integrees_tor_e || 0],
        ["TOR_S", cpu.es_integrees_tor_s || 0],
        ["ANA_E", cpu.es_integrees_ana_e || 0],
        ["ANA_S", cpu.es_integrees_ana_s || 0],
      ];
      for (const [t, nb] of mapping) {
        if (nb > 0) {
          const sv = slotVide(slots.length);
          sv.carte_id = body.cpu_id;
          sv.occupe = true;
          sv.verrouille = true;
          sv.virtuel = true;
          sv.type_virtuel = t;
          sv.nb_voies_virtuel = nb;
          slots.push(sv);
        }
      }
    }
  }

  const nouveau: Rack = {
    id: uuid(),
    numero,
    nom: body.nom || "",
    type: body.type || "principal",
    description: body.description || "",
    armoire: body.type === "principal" ? (body.armoire || body.nom || "") : undefined,
    automate_id: body.type === "extension" ? (body.automate_id || null) : null,
    slots,
  };
  racks.push(nouveau);
  saveRacks(racks);
  log(`Rack ajouté : ${nouveau.nom}`, "SUCCESS", "rack");
  return NextResponse.json(nouveau);
}
