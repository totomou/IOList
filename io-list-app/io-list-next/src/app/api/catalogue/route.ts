import { NextResponse } from "next/server";
import { readJson, writeJson, log, uuid } from "@/lib/storage";
import type { Carte } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "catalogue.json";
const getCartes = () => readJson<{ cartes: Carte[] }>(FILE, { cartes: [] }).cartes;
const saveCartes = (cartes: Carte[]) => writeJson(FILE, { cartes });

function normalize(body: Partial<Carte>): Carte {
  return {
    id: uuid(),
    marque: body.marque || "",
    famille: body.famille || "",
    reference: body.reference || "",
    code_article: body.code_article || "",
    type: body.type || "",
    nb_voies: parseInt(String(body.nb_voies)) || 0,
    tension: body.tension || "",
    description: body.description || "",
    es_integrees_tor_e: parseInt(String(body.es_integrees_tor_e)) || 0,
    es_integrees_tor_s: parseInt(String(body.es_integrees_tor_s)) || 0,
    es_integrees_ana_e: parseInt(String(body.es_integrees_ana_e)) || 0,
    es_integrees_ana_s: parseInt(String(body.es_integrees_ana_s)) || 0,
    adresse_ip: body.adresse_ip || "",
    produits_associes: Array.isArray(body.produits_associes) ? body.produits_associes : [],
  };
}

export async function GET() {
  return NextResponse.json(getCartes());
}

export async function POST(req: Request) {
  const body = await req.json();
  const cartes = getCartes();
  const nouvelle = normalize(body);
  cartes.push(nouvelle);
  saveCartes(cartes);
  log(`Carte ajoutée : ${nouvelle.reference}`, "SUCCESS", "catalogue");
  return NextResponse.json(nouvelle);
}
