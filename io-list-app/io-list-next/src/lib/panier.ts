// Panier d'achat → export CSV au format PEPS (Clauger).
import type { Carte, Rack, Slot, PanierItem, ProduitAssocie, Equipement } from "./domain";
import { isMultiAssocie } from "./constants";

/** Produit associé effectif d'une carte E/S : celui choisi (par référence) sinon le premier du catalogue. */
export function chosenAssocie(card: Carte, ref?: string): ProduitAssocie | undefined {
  const list = card.produits_associes || [];
  if (!list.length) return undefined;
  if (ref) { const m = list.find((p) => p.reference === ref); if (m) return m; }
  return list[0];
}

/** Produits associés retenus pour une carte posée.
 *  - CPU (choix multiple) : ceux cochés (`produitsAssociesRefs`) sinon tous.
 *  - E/S (choix unique) : l'embase choisie (`produitAssocieRef`) sinon la première. */
export function selectedAssocies(card: Carte, slot?: Pick<Slot, "produitAssocieRef" | "produitsAssociesRefs">): ProduitAssocie[] {
  const list = card.produits_associes || [];
  if (!list.length) return [];
  if (isMultiAssocie(card.type)) {
    const refs = slot?.produitsAssociesRefs;
    if (refs === undefined) return list;          // défaut : tous
    return list.filter((p) => refs.includes(p.reference));
  }
  const one = chosenAssocie(card, slot?.produitAssocieRef);
  return one ? [one] : [];
}

export const PEPS_VERSION = "1.82.0";
const HEADER = ["description", "ifsGroupeAchat", "prixUnitaireAchat", "quantite", "referenceClauger", "referenceFournisseur", "remise", "coutAdditionnel", "udmAchat", "udmPrix", "pepsVersion"];

function newId(): string { return "L" + Math.random().toString(36).substring(2, 9); }

/** Clé de regroupement d'un article (code article + référence fournisseur). */
const itemKey = (code_article: string, reference: string) => `${(code_article || "").trim()}||${(reference || "").trim()}`;

/** Ajoute `qty` exemplaires d'un article dans l'accumulateur (fusion par code article + référence). */
function accumulate(acc: Map<string, PanierItem>, code_article: string, reference: string, description: string, qty: number) {
  const key = itemKey(code_article, reference);
  const cur = acc.get(key);
  if (cur) cur.quantite += qty;
  else acc.set(key, { id: newId(), code_article: code_article || "", reference: reference || "", description: description || "", quantite: qty, prixUnitaireAchat: 0 });
}

/** Une carte + ses produits associés retenus (`sel`) pour `qty` cartes posées. */
function addCarteAndAssocies(acc: Map<string, PanierItem>, card: Carte, qty: number, sel: ProduitAssocie[]) {
  accumulate(acc, card.code_article || "", card.reference || "", card.description || "", qty);
  for (const p of sel) {
    const q = (Number(p.quantite) || 0) * qty;
    if (q > 0) accumulate(acc, p.code_article, p.reference, p.description, q);
  }
}

/** Nomenclature : agrège les cartes utilisées dans les racks + les équipements autonomes (IHM) + leurs
 *  produits associés retenus (hors slots virtuels). */
export function buildPanierFromRacks(racks: Rack[], catalogue: Carte[], equipements: Equipement[] = []): PanierItem[] {
  const acc = new Map<string, PanierItem>();
  for (const r of racks) {
    for (const s of r.slots) {
      if (s.virtuel || !s.carte_id) continue;
      const c = catalogue.find((x) => x.id === s.carte_id);
      if (!c) continue;
      addCarteAndAssocies(acc, c, 1, selectedAssocies(c, s));
    }
  }
  // Équipements autonomes (IHM) : 1 exemplaire par équipement.
  for (const eq of equipements) {
    const c = catalogue.find((x) => x.id === eq.carte_id);
    if (!c) continue;
    addCarteAndAssocies(acc, c, 1, selectedAssocies(c));
  }
  return [...acc.values()].sort((a, b) => (a.reference || "").localeCompare(b.reference || ""));
}

export function carteToItem(card: Carte, quantite = 1): PanierItem {
  return { id: newId(), code_article: card.code_article || "", reference: card.reference || "", description: card.description || "", quantite, prixUnitaireAchat: 0 };
}

/** Une carte + ses produits associés par défaut (CPU : tous ; E/S : la 1ʳᵉ embase), prêts à fusionner. */
export function expandCarteItems(card: Carte, quantite = 1): PanierItem[] {
  const acc = new Map<string, PanierItem>();
  addCarteAndAssocies(acc, card, quantite, selectedAssocies(card));
  return [...acc.values()];
}

/** Fusionne des articles dans un panier (somme des quantités par code article + référence). */
export function mergeItems(items: PanierItem[], additions: PanierItem[]): PanierItem[] {
  const acc = new Map<string, PanierItem>();
  for (const it of items) {
    const key = itemKey(it.code_article, it.reference);
    const cur = acc.get(key);
    if (cur) cur.quantite += it.quantite;
    else acc.set(key, { ...it });
  }
  for (const a of additions) accumulate(acc, a.code_article, a.reference, a.description, a.quantite);
  return [...acc.values()];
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
