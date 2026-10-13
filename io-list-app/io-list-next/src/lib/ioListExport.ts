// Export de la structure I/O PLC au format « IO List » Clauger (modèle 7210), mise en forme exacte.
// Colonnes : Card type | Chanel | Address | Item | Description | Localisation | Brand | Hardware | Spare(type).
// (colonnes Test elec / Type de cable / Accessoire / Commentaire / Métré / Module retirées)
import * as XLSX from "xlsx-js-style";
import type { Carte, Rack, Signal, Slot } from "./domain";
import { buildAddressMap, addrKey } from "./addressing";

const SHORT: Record<string, string> = { TOR_E: "DI", TOR_S: "DO", ANA_E: "AI", ANA_S: "AO" };

function slotInfo(slot: Slot, catalogue: Carte[]): { type: string; nb: number } {
  if (slot.virtuel) return { type: slot.type_virtuel || "", nb: slot.nb_voies_virtuel || 0 };
  const c = catalogue.find((x) => x.id === slot.carte_id);
  return { type: c?.type || "", nb: c?.nb_voies || 0 };
}

// ─── Styles exacts relevés du modèle 7210 ───
const font = (bold = false, sz = 10) => ({ name: "Arial", sz, bold, color: { rgb: "000000" } });
const THIN = { style: "thin", color: { rgb: "000000" } };
const BOX = { top: THIN, bottom: THIN, left: THIN, right: THIN };
const C = { horizontal: "center", vertical: "center", wrapText: false };
const GREY = { patternType: "solid", fgColor: { rgb: "BFBFBF" } };

const S_TITLE = { font: font(true, 12), alignment: { horizontal: "left", vertical: "center" } };
const S_SUMHEAD = { font: font(true), fill: GREY, alignment: C, border: BOX };
const S_SUMLABEL = { font: font(true), alignment: { horizontal: "right", vertical: "center" }, border: BOX };
const S_SUMCELL = { font: font(false), alignment: C, border: BOX };
const S_SUMPCT = { font: font(false), alignment: C, border: BOX, numFmt: "0%" };
const S_HEAD = { font: font(true), fill: GREY, alignment: { ...C, wrapText: true }, border: BOX };
const S_CELL = { font: font(false), alignment: C, border: BOX };
const S_BOLD = { font: font(true), alignment: C, border: BOX };

/** Construit le classeur .xlsx (bytes) au format 7210 mis en forme. `null` s'il n'y a aucun automate. */
export function buildIoListArrayBuffer(racks: Rack[], catalogue: Carte[], signaux: Signal[]): ArrayBuffer | null {
  const addr = buildAddressMap(racks, catalogue);
  const principals = racks.filter((r) => r.type === "principal");
  if (!principals.length) return null;

  const wb = XLSX.utils.book_new();

  principals.forEach((p, idx) => {
    const autoRacks = [p, ...racks.filter((r) => r.type === "extension" && r.automate_id === p.id)];
    const rackNums = new Set(autoRacks.map((r) => r.numero));
    const sig = signaux.filter((s) => rackNums.has(s.rack));

    const ws: Record<string, unknown> = {};
    const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
    let maxR = 0;
    const NC = 9; // A(0)..J(9)
    const put = (r: number, c: number, v: string | number, s: object, num = false) => {
      ws[XLSX.utils.encode_cell({ r, c })] = { v, t: num ? "n" : "s", s };
      if (r > maxR) maxR = r;
    };

    let R = 0;
    // Titre
    put(R, 0, `PLC0${idx + 1} : ${p.nom}`, S_TITLE);
    R += 1;

    // Récap
    const total: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    const used: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    autoRacks.forEach((r) => r.slots.forEach((slot) => { const i = slotInfo(slot, catalogue); if (total[i.type] !== undefined) total[i.type] += i.nb; }));
    sig.forEach((s) => { if (used[s.type] !== undefined && !s.reserve && s.tag && s.tag.trim()) used[s.type]++; });
    ["Type", "Total", "Used", "Spare"].forEach((h, i) => put(R, 1 + i, h, S_SUMHEAD));
    R++;
    const sumLine = (label: string, t: number, u: number) => {
      put(R, 1, label, S_SUMLABEL);
      put(R, 2, t, S_SUMCELL, true);
      put(R, 3, u, S_SUMCELL, true);
      put(R, 4, t ? (t - u) / t : 0, S_SUMPCT, true);
      R++;
    };
    sumLine("DI", total.TOR_E, used.TOR_E);
    sumLine("DO", total.TOR_S, used.TOR_S);
    sumLine("AI", total.ANA_E, used.ANA_E);
    sumLine("AO", total.ANA_S, used.ANA_S);
    R += 1;

    // En-tête du tableau
    ["Card type", "Chanel", "Address", "Item", "Description", "Localisation", "Brand", "Hardware", "Spare"].forEach((h, i) => put(R, 1 + i, h, S_HEAD));
    R++;

    // Blocs de cartes
    autoRacks.forEach((rack) => rack.slots.forEach((slot, si) => {
      const info = slotInfo(slot, catalogue);
      const short = SHORT[info.type];
      if (!short || !info.nb) return;
      const card = slot.virtuel ? undefined : catalogue.find((c) => c.id === slot.carte_id);
      const blockStart = R;
      for (let v = 0; v < info.nb; v++) {
        const s = sig.find((x) => x.rack === rack.numero && x.slot === si && x.voie === v);
        const tag = (s?.tag || "").trim();
        const reserve = !tag || !!s?.reserve;
        put(R, 1, "", S_BOLD);                              // Card type (rempli/fusionné ci-dessous)
        put(R, 2, `Ch. ${v}`, S_CELL);
        put(R, 3, addr[addrKey(rack.numero, si, v)] || "", S_CELL);
        put(R, 4, tag, S_CELL);
        put(R, 5, s?.description || "", S_CELL);
        put(R, 6, s?.localisation || "", S_CELL);
        put(R, 7, card?.marque || "", S_CELL);
        put(R, 8, card?.reference || "", S_BOLD);
        put(R, 9, short + (reserve ? "®" : ""), S_CELL);
        R++;
      }
      ws[XLSX.utils.encode_cell({ r: blockStart, c: 1 })] = { v: `${info.nb}${short}`, t: "s", s: S_BOLD };
      if (info.nb > 1) merges.push({ s: { r: blockStart, c: 1 }, e: { r: R - 1, c: 1 } });
    }));

    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: NC } });
    ws["!cols"] = [3.09, 16.82, 12.82, 20.73, 31.27, 96.36, 31.27, 53.09, 26.09, 13.27].map((wch) => ({ wch }));
    ws["!merges"] = merges;
    XLSX.utils.book_append_sheet(wb, ws, `I-O PLC${idx + 1}`.slice(0, 31));
  });

  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
