import { NextResponse } from "next/server";
import { readJson, writeJson, log } from "@/lib/storage";
import type { Carte } from "@/lib/domain";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const FILE = "catalogue.json";

const NUM_FIELDS = new Set(["nb_voies", "es_integrees_tor_e", "es_integrees_tor_s", "es_integrees_ana_e", "es_integrees_ana_s"]);
const STR_FIELDS = ["marque", "famille", "reference", "code_article", "type", "tension", "description", "adresse_ip"];

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json();
  const cartes = readJson<{ cartes: Carte[] }>(FILE, { cartes: [] }).cartes;
  const c = cartes.find((x) => x.id === id) as unknown as Record<string, unknown> | undefined;
  if (!c) return NextResponse.json({ error: "Carte introuvable" }, { status: 404 });
  for (const k of STR_FIELDS) if (body[k] !== undefined) c[k] = body[k];
  for (const k of NUM_FIELDS) if (body[k] !== undefined) c[k] = parseInt(String(body[k])) || 0;
  if (Array.isArray(body.produits_associes)) {
    c.produits_associes = (body.produits_associes as Record<string, unknown>[]).map((p) => ({
      code_article: String(p.code_article ?? ""),
      reference: String(p.reference ?? ""),
      description: String(p.description ?? ""),
      quantite: parseInt(String(p.quantite)) || 1,
      couleur: String(p.couleur ?? ""),
    }));
  }
  writeJson(FILE, { cartes });
  log(`Carte modifiée : ${c.reference}`, "INFO", "catalogue");
  return NextResponse.json(c);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const cartes = readJson<{ cartes: Carte[] }>(FILE, { cartes: [] }).cartes;
  const cible = cartes.find((c) => c.id === id);
  const nouveaux = cartes.filter((c) => c.id !== id);
  if (nouveaux.length < cartes.length) {
    writeJson(FILE, { cartes: nouveaux });
    log(`Carte supprimée : ${cible?.reference}`, "WARNING", "catalogue");
    return NextResponse.json({ success: true });
  }
  return NextResponse.json({ error: "Carte introuvable" }, { status: 404 });
}
