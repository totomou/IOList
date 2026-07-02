// Génération de ressources IHM Siemens WinCC Unified : listes de textes (TextList + TextListEntry).
// Sortie = classeur .xlsx à 2 feuilles, importable dans WinCC Unified.
import type { Signal, EsType } from "../domain";

export interface WinccGenOptions {
  plcName: string;   // préfixe / nom PLC (ex. "PLC01") → "PLC01\EntreesTOR_IHM"
  types: EsType[];
}

interface ListeDef { type: EsType; name: string; cfr: string; cen: string; }

const LISTES: ListeDef[] = [
  { type: "TOR_E", name: "EntreesTOR", cfr: "Digital input", cen: "Digital input" },
  { type: "TOR_S", name: "SortiesTOR", cfr: "Digital output", cen: "Digital output" },
  { type: "ANA_E", name: "EntreesANA", cfr: "Analog input", cen: "Analog input" },
  { type: "ANA_S", name: "SortiesANA", cfr: "Analog output", cen: "Analog output" },
];

function addrKey(adresse: string): number {
  const m = (adresse || "").replace(/^%/, "").match(/(\d+)(?:\.(\d+))?/);
  if (!m) return 0;
  return m[2] !== undefined ? parseInt(m[1]) * 8 + parseInt(m[2]) : parseInt(m[1]);
}

/** Texte d'une entrée : "localisation-description(tag)" ou "-reserve(adresse)" pour une réserve. */
export function winccText(s: Signal): string {
  const tag = (s.tag || "").trim();
  if (!tag) return `-reserve(${(s.adresse || "").replace(/^%/, "")})`;
  const loc = (s.localisation || "").trim();
  const desc = (s.description || "").trim();
  return `${loc}-${desc}(${tag})`;
}

export interface WinccData {
  textList: (string | number)[][];
  textListEntry: (string | number)[][];
}

/** Construit les 2 feuilles (tableaux de lignes, en-têtes inclus) pour WinCC Unified. */
export function winccTextLists(signals: Signal[], opts: WinccGenOptions): WinccData {
  const textList: (string | number)[][] = [["Name", "ListRange", "Comment [fr-FR]", "Comment [en-US]"]];
  const textListEntry: (string | number)[][] = [["Name", "Parent", "DefaultEntry", "Value", "Text [fr-FR]", "Text [en-US]", "FieldInfos"]];

  for (const L of LISTES) {
    if (!opts.types.includes(L.type)) continue;
    const sigs = signals.filter((s) => s.type === L.type).sort((a, b) => addrKey(a.adresse) - addrKey(b.adresse));
    if (!sigs.length) continue;
    const parent = `${opts.plcName}\\${L.name}_IHM`;
    textList.push([parent, "Decimal", L.cfr, L.cen]);
    sigs.forEach((s, i) => {
      const txt = winccText(s);
      textListEntry.push([`Entrée_liste_textes_${i}`, parent, "", i, txt, txt, ""]);
    });
  }
  return { textList, textListEntry };
}

/** Aperçu texte lisible des entrées générées. */
export function winccPreview(data: WinccData): string {
  const lines: string[] = [];
  let parent = "";
  for (let i = 1; i < data.textListEntry.length; i++) {
    const r = data.textListEntry[i];
    if (r[1] !== parent) { parent = String(r[1]); lines.push(``, `===== ${parent} =====`); }
    lines.push(`[${r[3]}] ${r[4]}`);
  }
  return lines.join("\r\n").trimStart();
}

export function winccCount(signals: Signal[], opts: WinccGenOptions): number {
  return signals.filter((s) => opts.types.includes(s.type as EsType)).length;
}
