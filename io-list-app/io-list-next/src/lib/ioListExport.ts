// Export de la structure I/O PLC au format « IO List » Clauger (modèle 7210), avec mise en forme.
// Colonnes : Card type | Chanel | Address | Item | Description | Brand | Hardware | Spare(type).
// (colonnes Test elec / Type de cable / Accessoire / Commentaire / Métré / Module retirées)
import * as XLSX from "xlsx-js-style";
import type { Carte, Rack, Signal, Slot } from "./domain";
import { buildAddressMap, addrKey } from "./addressing";

const SHORT: Record<string, string> = { TOR_E: "DI", TOR_S: "DO", ANA_E: "AI", ANA_S: "AO" };
const TYPE_FILL: Record<string, string> = { DI: "2E7D32", DO: "C62828", AI: "1565C0", AO: "E65100" };

function slotInfo(slot: Slot, catalogue: Carte[]): { type: string; nb: number } {
  if (slot.virtuel) return { type: slot.type_virtuel || "", nb: slot.nb_voies_virtuel || 0 };
  const c = catalogue.find((x) => x.id === slot.carte_id);
  return { type: c?.type || "", nb: c?.nb_voies || 0 };
}

// ─── styles ───
const THIN = { style: "thin", color: { rgb: "9AA7B0" } };
const BOX = { top: THIN, bottom: THIN, left: THIN, right: THIN };
const titleStyle = { font: { bold: true, sz: 13, color: { rgb: "FFFFFF" } }, fill: { patternType: "solid", fgColor: { rgb: "263238" } }, alignment: { horizontal: "left", vertical: "center" } };
const sumHeadStyle = { font: { bold: true, sz: 11 }, fill: { patternType: "solid", fgColor: { rgb: "CFD8DC" } }, alignment: { horizontal: "center", vertical: "center" }, border: BOX };
const sumCellStyle = (n = false) => ({ font: { sz: 10, bold: n }, alignment: { horizontal: "center", vertical: "center" }, border: BOX, ...(n ? { numFmt: "0%" } : {}) });
const headStyle = { font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } }, fill: { patternType: "solid", fgColor: { rgb: "37474F" } }, alignment: { horizontal: "center", vertical: "center", wrapText: true }, border: BOX };
const cellStyle = (opts: { center?: boolean; bold?: boolean; mono?: boolean } = {}) => ({
  font: { sz: 10, bold: !!opts.bold, ...(opts.mono ? { name: "Consolas" } : {}) },
  alignment: { horizontal: opts.center ? "center" : "left", vertical: "center", wrapText: false },
  border: BOX,
});
const typeCellStyle = (short: string) => ({ font: { bold: true, sz: 10, color: { rgb: "FFFFFF" } }, fill: { patternType: "solid", fgColor: { rgb: TYPE_FILL[short] || "607D8B" } }, alignment: { horizontal: "center", vertical: "center" }, border: BOX });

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
    const NC = 8; // colonnes A(0)..I(8) : A marge + B..I
    const put = (r: number, c: number, v: string | number, s: object, num = false) => {
      ws[XLSX.utils.encode_cell({ r, c })] = { v, t: num ? "n" : "s", s };
      if (r > maxR) maxR = r;
    };
    const blank = (r: number, c: number, s: object) => put(r, c, "", s);

    let R = 0;
    // Titre
    put(R, 0, `PLC0${idx + 1} : ${p.nom}`, titleStyle);
    for (let c = 1; c <= NC; c++) blank(R, c, titleStyle);
    merges.push({ s: { r: R, c: 0 }, e: { r: R, c: NC } });
    R += 2;

    // Récap
    const total: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    const used: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    autoRacks.forEach((r) => r.slots.forEach((slot) => { const i = slotInfo(slot, catalogue); if (total[i.type] !== undefined) total[i.type] += i.nb; }));
    sig.forEach((s) => { if (used[s.type] !== undefined && !s.reserve && s.tag && s.tag.trim()) used[s.type]++; });
    ["Type", "Total", "Used", "Spare"].forEach((h, i) => put(R, 1 + i, h, sumHeadStyle));
    R++;
    const sumLine = (label: string, t: number, u: number) => {
      put(R, 1, label, sumCellStyle());
      put(R, 2, t, sumCellStyle(), true);
      put(R, 3, u, sumCellStyle(), true);
      put(R, 4, t ? (t - u) / t : 0, sumCellStyle(true), true);
      R++;
    };
    sumLine("DI", total.TOR_E, used.TOR_E);
    sumLine("DO", total.TOR_S, used.TOR_S);
    sumLine("AI", total.ANA_E, used.ANA_E);
    sumLine("AO", total.ANA_S, used.ANA_S);
    R += 1;

    // En-tête du tableau
    const HEAD = ["Card type", "Chanel", "Address", "Item", "Description", "Brand", "Hardware", "Spare"];
    HEAD.forEach((h, i) => put(R, 1 + i, h, headStyle));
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
        blank(R, 1, cellStyle({ center: true, bold: true }));       // Card type (fusionné plus bas)
        put(R, 2, `Ch. ${v}`, cellStyle({ center: true }));
        put(R, 3, addr[addrKey(rack.numero, si, v)] || "", cellStyle({ center: true, mono: true }));
        put(R, 4, tag, cellStyle({ bold: true }));
        put(R, 5, s?.description || "", cellStyle());
        put(R, 6, card?.marque || "", cellStyle());
        put(R, 7, card?.reference || "", cellStyle({ mono: true }));
        put(R, 8, short + (reserve ? "®" : ""), typeCellStyle(short));
        R++;
      }
      // Card type sur la 1re ligne + fusion verticale du bloc
      ws[XLSX.utils.encode_cell({ r: blockStart, c: 1 })] = { v: `${info.nb}${short}`, t: "s", s: cellStyle({ center: true, bold: true }) };
      if (info.nb > 1) merges.push({ s: { r: blockStart, c: 1 }, e: { r: R - 1, c: 1 } });
    }));

    ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: NC } });
    ws["!cols"] = [{ wch: 3 }, { wch: 12 }, { wch: 8 }, { wch: 16 }, { wch: 30 }, { wch: 50 }, { wch: 20 }, { wch: 24 }, { wch: 10 }];
    ws["!merges"] = merges;
    ws["!freeze"] = undefined;
    XLSX.utils.book_append_sheet(wb, ws, `I-O PLC${idx + 1}`.slice(0, 31));
  });

  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
