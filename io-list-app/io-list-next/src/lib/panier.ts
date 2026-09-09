// Panier d'achat → export CSV au format PEPS (Clauger).
import type { Carte, Rack, PanierItem } from "./domain";

export const PEPS_VERSION = "1.82.0";
const HEADER = ["description", "ifsGroupeAchat", "prixUnitaireAchat", "quantite", "referenceClauger", "referenceFournisseur", "remise", "coutAdditionnel", "udmAchat", "udmPrix", "pepsVersion"];

function newId(): string { return "L" + Math.random().toString(36).substring(2, 9); }

/** Nomenclature : agrège les cartes réellement utilisées dans les racks du projet (hors slots virtuels). */
export function buildPanierFromRacks(racks: Rack[], catalogue: Carte[]): PanierItem[] {
  const byCard = new Map<string, { card: Carte; qty: number }>();
  for (const r of racks) {
    for (const s of r.slots) {
      if (s.virtuel || !s.carte_id) continue;
      const c = catalogue.find((x) => x.id === s.carte_id);
      if (!c) continue;
      const cur = byCard.get(s.carte_id) || { card: c, qty: 0 };
      cur.qty += 1;
      byCard.set(s.carte_id, cur);
    }
  }
  return [...byCard.values()]
    .sort((a, b) => (a.card.reference || "").localeCompare(b.card.reference || ""))
    .map(({ card, qty }) => ({ id: newId(), code_article: card.code_article || "", reference: card.reference || "", description: card.description || "", quantite: qty, prixUnitaireAchat: 0 }));
}

export function carteToItem(card: Carte, quantite = 1): PanierItem {
  return { id: newId(), code_article: card.code_article || "", reference: card.reference || "", description: card.description || "", quantite, prixUnitaireAchat: 0 };
}

const esc = (v: unknown) => { const s = String(v ?? ""); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

/** CSV PEPS : en-tête + une ligne par article. */
export function panierCsv(items: PanierItem[]): string {
  const lines = [HEADER.join(";")];
  for (const it of items) {
    lines.push([
      esc(it.description), "", esc(it.prixUnitaireAchat ?? 0), esc(it.quantite ?? 0),
      esc(it.code_article), esc(it.reference), "0", "0", "", "", PEPS_VERSION,
    ].join(";"));
  }
  return lines.join("\r\n");
}
