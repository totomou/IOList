import { NextResponse } from "next/server";
import { readJson, writeJson, log, uuid } from "@/lib/storage";
import type { Signal } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "es_list.json";
const getSignaux = () => readJson<{ signaux: Signal[] }>(FILE, { signaux: [] }).signaux;
const saveSignaux = (signaux: Signal[]) => writeJson(FILE, { signaux });

export async function GET() {
  return NextResponse.json(getSignaux());
}

export async function POST(req: Request) {
  const body = await req.json();
  const signaux = getSignaux();
  const nouveau: Signal = {
    id: uuid(),
    tag: body.tag || "",
    description: body.description || "",
    type: body.type || "TOR_E",
    rack: parseInt(String(body.rack)) || 0,
    slot: parseInt(String(body.slot)) || 0,
    voie: parseInt(String(body.voie)) || 0,
    carte_id: body.carte_id || "",
    adresse: body.adresse || "",
    reserve: !!body.reserve,
    localisation: body.localisation || "",
    commentaire: body.commentaire || "",
  };
  signaux.push(nouveau);
  saveSignaux(signaux);
  log(`Signal ajouté : ${nouveau.tag}`, "SUCCESS", "es_list");
  return NextResponse.json(nouveau);
}

export async function DELETE() {
  saveSignaux([]);
  log("Liste E/S vidée", "WARNING", "es_list");
  return NextResponse.json({ success: true });
}
