import { NextResponse } from "next/server";
import { readJson, writeJson, log, uuid } from "@/lib/storage";
import type { Carte } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "catalogue.json";

export async function POST(req: Request) {
  const { cartes: nouvelles, mode } = await req.json();
  let cartes: Carte[] = mode === "replace" ? [] : readJson<{ cartes: Carte[] }>(FILE, { cartes: [] }).cartes;
  let nb = 0;
  for (const c of nouvelles as Partial<Carte>[]) {
    cartes.push({
      id: uuid(),
      marque: c.marque || "",
      famille: c.famille || "",
      reference: c.reference || "",
      code_article: c.code_article || "",
      type: c.type || "",
      nb_voies: parseInt(String(c.nb_voies)) || 0,
      tension: c.tension || "",
      description: c.description || "",
      es_integrees_tor_e: parseInt(String(c.es_integrees_tor_e)) || 0,
      es_integrees_tor_s: parseInt(String(c.es_integrees_tor_s)) || 0,
      es_integrees_ana_e: parseInt(String(c.es_integrees_ana_e)) || 0,
      es_integrees_ana_s: parseInt(String(c.es_integrees_ana_s)) || 0,
      adresse_ip: c.adresse_ip || "",
    });
    nb++;
  }
  writeJson(FILE, { cartes });
  log(`Import bulk : ${nb} cartes`, "SUCCESS", "catalogue");
  return NextResponse.json({ imported: nb });
}
