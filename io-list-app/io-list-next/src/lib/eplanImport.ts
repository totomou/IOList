// Parsing d'une liste E/S brute (export EPLAN « diagramme API »).
// Format positionnel SANS en-tête, colonnes :
//   A = repère module (ex. +A1-K5)   B = n° voie   C = adresse (I0.0, Q.., IW.., QW..)
//   D = groupe fonctionnel / localisation   E = description du signal   F = repère composant
import type { Signal, EsType } from "./domain";

export function typeFromAdresse(adr: string): EsType | null {
  const a = (adr || "").toString().trim().toUpperCase().replace("%", "");
  if (a.startsWith("IW")) return "ANA_E";
  if (a.startsWith("QW")) return "ANA_S";
  if (/^I\d/.test(a)) return "TOR_E";
  if (/^Q\d/.test(a)) return "TOR_S";
  return null;
}

export type ImportedSignal = Pick<
  Signal,
  "tag" | "description" | "type" | "adresse" | "localisation" | "commentaire" | "voie" | "rack" | "slot" | "reserve"
>;

/** Convertit des lignes brutes (tableau de tableaux) en signaux. Ignore en-têtes / lignes sans adresse valide. */
export function parseEplanRows(rows: unknown[][]): ImportedSignal[] {
  const out: ImportedSignal[] = [];
  for (const r of rows) {
    if (!Array.isArray(r)) continue;
    const moduleRef = String(r[0] ?? "").trim();
    const voieRaw = String(r[1] ?? "").trim();
    const adresse = String(r[2] ?? "").trim();
    const fonction = String(r[3] ?? "").trim();
    const description = String(r[4] ?? "").trim();
    const device = String(r[5] ?? "").replace(/[()]/g, "").trim();

    const type = typeFromAdresse(adresse);
    if (!type) continue; // ligne d'en-tête, vide, ou hors I/O → ignorée

    const voie = parseInt(voieRaw);
    out.push({
      tag: device,
      description,
      type,
      adresse,
      localisation: fonction,
      commentaire: moduleRef,
      voie: Number.isNaN(voie) ? 0 : voie,
      rack: 0,
      slot: 0,
      reserve: false,
    });
  }
  return out;
}
