import { NextResponse } from "next/server";
import { readJson, writeJson, log, uuid } from "@/lib/storage";
import type { Signal } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "es_list.json";

export async function POST(req: Request) {
  const { signaux: nouveaux, mode } = await req.json();
  let signaux: Signal[] = mode === "replace" ? [] : readJson<{ signaux: Signal[] }>(FILE, { signaux: [] }).signaux;
  let nb = 0;
  for (const s of (nouveaux || []) as Partial<Signal>[]) {
    signaux.push({
      id: uuid(),
      tag: s.tag || "",
      description: s.description || "",
      type: s.type || "TOR_E",
      rack: parseInt(String(s.rack)) || 0,
      slot: parseInt(String(s.slot)) || 0,
      voie: parseInt(String(s.voie)) || 0,
      carte_id: s.carte_id || "",
      adresse: s.adresse || "",
      reserve: !!s.reserve,
      localisation: s.localisation || "",
      commentaire: s.commentaire || "",
    });
    nb++;
  }
  writeJson(FILE, { signaux });
  log(`Import liste E/S : ${nb} signaux (${mode === "replace" ? "remplacement" : "ajout"})`, "SUCCESS", "es_list");
  return NextResponse.json({ imported: nb });
}
