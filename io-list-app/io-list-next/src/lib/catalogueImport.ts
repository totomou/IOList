// Import d'une "extraction" articles (Schneider / WAGO) vers le catalogue.
// Colonnes attendues (par feuille) : Code-Article | N° article Fabricant | Part Description | Actif
// Le type et le nombre de voies sont déduits de la description.
import type { Carte } from "./domain";

export function inferType(desc: string): { type: string; voies: number } {
  const d = (desc || "").toUpperCase();
  const num = (re: RegExp) => { const m = d.match(re); return m ? parseInt(m[1]) : 0; };
  if (/\bIHM\b|\bHMI\b|PANEL|PUPITRE|AFFICHEUR|\bMTP\d|\bKTP\d|\bTP\d{3}/.test(d)) return { type: "HMI", voies: 0 };
  if (/PROCESSEUR|\bCPU\b/.test(d)) return { type: "CPU", voies: 0 };
  if (/\bSWITCH\b/.test(d)) return { type: "SWITCH", voies: 0 };
  if (/CONTROLEUR ETHERNET|COUPLEUR|TETE DE STATION|BUS COUPLER|INTERFACE RESEAU|\bNIM\b/.test(d)) return { type: "COUPLEUR", voies: 0 };
  if (/ALIMENTATION/.test(d)) return { type: "ALIMENTATION", voies: 0 };
  if (/ANALOG/.test(d)) {
    if (/SORTIE/.test(d)) return { type: "ANA_S", voies: num(/(\d+)\s*SORTIE/) };
    if (/ENTREE/.test(d)) return { type: "ANA_E", voies: num(/(\d+)\s*ENTREE/) };
  }
  if (/SORTIE/.test(d) && /(TOR|DIGITAL)/.test(d)) return { type: "TOR_S", voies: num(/(\d+)\s*SORTIE/) };
  if (/ENTREE/.test(d) && /(TOR|DIGITAL|24\s*V)/.test(d)) return { type: "TOR_E", voies: num(/(\d+)\s*ENTREE/) };
  return { type: "", voies: 0 };
}

const tensionFromDesc = (d: string) => (/24\s*V/i.test(d) ? "24VDC" : "");
const familleFor = (marque: string, ref: string) =>
  marque === "Schneider"
    ? (/^BMX/i.test(ref) ? "M340" : /^STB/i.test(ref) ? "STB" : "")
    : (/^(750|852)/.test(ref) ? "750" : "");

/** Convertit une ligne d'extraction [code, ref, description, actif] en carte catalogue (ou null si inactive/vide). */
export function extractionRowToCard(row: unknown[], marque: string): Partial<Carte> | null {
  const code = String(row[0] ?? "").trim();
  const ref = String(row[1] ?? "").trim();
  const descRaw = String(row[2] ?? "").trim();
  const actif = String(row[3] ?? "").trim();
  if (!ref || actif.toLowerCase() === "non") return null;
  const description = descRaw.split("||")[0].trim();
  const inf = inferType(description);
  // Filet de sécurité : les NIM STB (STBNI...) sont des têtes de station
  const type = inf.type || (/^STBNI/i.test(ref) ? "COUPLEUR" : "");
  return {
    marque,
    famille: familleFor(marque, ref),
    reference: ref,
    code_article: code,
    type,
    nb_voies: inf.voies,
    tension: tensionFromDesc(description),
    description,
    adresse_ip: "",
  };
}
