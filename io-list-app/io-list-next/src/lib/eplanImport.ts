// Parsing d'une liste E/S brute (export EPLAN « diagramme API »).
// Format positionnel SANS en-tête, colonnes :
//   A = repère module (ex. +A1-K5)   B = n° voie   C = adresse (I0.0, Q.., IW.., QW..)
//   D = groupe fonctionnel / localisation   E = description du signal   F = repère composant
import type { Carte, Rack, Signal, EsType } from "./domain";
import { buildReverseAddressMap, normalizeAdresse } from "./addressing";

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
  "tag" | "description" | "type" | "adresse" | "localisation" | "commentaire" | "voie" | "rack" | "slot" | "reserve" | "carte_id"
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
      carte_id: "",
    });
  }
  return out;
}

/**
 * Rattache chaque signal importé au bon module (rack / slot / voie / carte_id) d'après son adresse.
 * Les signaux dont l'adresse ne correspond à aucun emplacement de la structure sont laissés tels quels.
 */
export function mapImportedByAddress(
  signals: ImportedSignal[],
  racks: Rack[],
  catalogue: Carte[],
  automateId?: string
): { signaux: ImportedSignal[]; mapped: number; unmapped: number } {
  const rev = buildReverseAddressMap(racks, catalogue, automateId);
  let mapped = 0;
  let unmapped = 0;
  const signaux = signals.map((s) => {
    const hit = rev[normalizeAdresse(s.adresse)];
    if (hit) {
      mapped++;
      return { ...s, rack: hit.rack, slot: hit.slot, voie: hit.voie, carte_id: hit.carte_id };
    }
    unmapped++;
    return { ...s, carte_id: "" };
  });
  return { signaux, mapped, unmapped };
}
