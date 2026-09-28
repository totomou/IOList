// Export de la structure I/O PLC au format « IO List » Clauger (modèle 7210).
// Une feuille par automate : titre, bandeau récap, en-tête, un bloc par carte (toutes les voies).
import type { Carte, Rack, Signal, Slot } from "./domain";
import { buildAddressMap, addrKey } from "./addressing";

export interface IoListSheet { name: string; rows: (string | number)[][]; }

const SHORT: Record<string, string> = { TOR_E: "DI", TOR_S: "DO", ANA_E: "AI", ANA_S: "AO" };

function slotInfo(slot: Slot, catalogue: Carte[]): { type: string; nb: number } {
  if (slot.virtuel) return { type: slot.type_virtuel || "", nb: slot.nb_voies_virtuel || 0 };
  const c = catalogue.find((x) => x.id === slot.carte_id);
  return { type: c?.type || "", nb: c?.nb_voies || 0 };
}

/** Construit les feuilles (AoA) au format 7210 — une par automate (principal + extensions). */
export function buildIoListSheets(racks: Rack[], catalogue: Carte[], signaux: Signal[]): IoListSheet[] {
  const addr = buildAddressMap(racks, catalogue);
  const principals = racks.filter((r) => r.type === "principal");
  const sheets: IoListSheet[] = [];

  principals.forEach((p, idx) => {
    const autoRacks = [p, ...racks.filter((r) => r.type === "extension" && r.automate_id === p.id)];
    const rackNums = new Set(autoRacks.map((r) => r.numero));
    const sig = signaux.filter((s) => rackNums.has(s.rack));

    // Récap par type
    const total: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    const used: Record<string, number> = { TOR_E: 0, TOR_S: 0, ANA_E: 0, ANA_S: 0 };
    autoRacks.forEach((r) => r.slots.forEach((slot) => {
      const info = slotInfo(slot, catalogue);
      if (total[info.type] !== undefined) total[info.type] += info.nb;
    }));
    sig.forEach((s) => { if (used[s.type] !== undefined && !s.reserve && s.tag && s.tag.trim()) used[s.type]++; });

    const rows: (string | number)[][] = [];
    rows.push([`PLC0${idx + 1} : ${p.nom}`]);
    rows.push(["", "Type", "Total", "Used", "Spare"]);
    const line = (label: string, t: number, u: number) => rows.push(["", label, t, u, t ? (t - u) / t : 0]);
    line("DI", total.TOR_E, used.TOR_E);
    line("DO", total.TOR_S, used.TOR_S);
    line("AI", total.ANA_E, used.ANA_E);
    line("AO", total.ANA_S, used.ANA_S);
    line("ASI", 0, 0); line("SW", 0, 0); line("IO_Lk", 0, 0);
    rows.push([]);

    // En-tête (aux mêmes colonnes que le modèle)
    const header: (string | number)[] = [];
    header[1] = "Card type"; header[2] = "Chanel"; header[3] = "Address"; header[4] = "Item";
    header[5] = "Description"; header[6] = "Brand"; header[7] = "Hardware"; header[8] = "Spare";
    header[20] = "Test elec"; header[21] = "Type de cable 1"; header[22] = "Type de cable 2";
    header[23] = "Accessoire"; header[24] = "Commentaire"; header[25] = "Métré (m)"; header[26] = "Module";
    rows.push(header);

    // Un bloc par carte E/S (toutes les voies)
    autoRacks.forEach((rack) => rack.slots.forEach((slot, si) => {
      const info = slotInfo(slot, catalogue);
      const short = SHORT[info.type];
      if (!short || !info.nb) return; // seules les cartes E/S
      const card = slot.virtuel ? undefined : catalogue.find((c) => c.id === slot.carte_id);
      for (let v = 0; v < info.nb; v++) {
        const s = sig.find((x) => x.rack === rack.numero && x.slot === si && x.voie === v);
        const tag = (s?.tag || "").trim();
        const reserve = !tag || !!s?.reserve;
        const row: (string | number)[] = [];
        if (v === 0) row[1] = `${info.nb}${short}`;
        row[2] = `Ch. ${v}`;
        row[3] = addr[addrKey(rack.numero, si, v)] || "";
        row[4] = tag;
        row[5] = s?.description || "";
        row[6] = card?.marque || "";
        row[7] = card?.reference || "";
        row[8] = short + (reserve ? "®" : "");
        row[24] = s?.commentaire || "";
        rows.push(row);
      }
    }));

    sheets.push({ name: `I-O PLC${idx + 1}`, rows });
  });

  return sheets;
}
