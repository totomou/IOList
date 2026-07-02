// Adressage automatique Siemens.
// Règles :
//  - TOR (digital) : zone I (entrées) / Q (sorties) à partir de l'octet 0
//  - ANA (analogique) : zone IW (entrées) / QW (sorties) à partir de l'octet 60
//  - Extensions : offset de 1000 octets par extension (1ʳᵉ = +1000, 2ᵉ = +2000, …)
// L'adresse de chaque voie dépend du cumul de la taille des modules qui précèdent
// (de même type) dans la même armoire.
import type { Carte, Rack, Slot } from "./domain";

const DIGITAL_BASE = 0;
const ANALOG_BASE = 60;
const EXTENSION_OFFSET = 1000;

function moduleInfo(slot: Slot, catalogue: Carte[]): { type: string; nb: number } {
  if (slot.virtuel) return { type: slot.type_virtuel || "", nb: slot.nb_voies_virtuel || 0 };
  const c = catalogue.find((x) => x.id === slot.carte_id);
  return { type: c?.type || "", nb: c?.nb_voies || 0 };
}

/** Clé d'une voie dans la map : `${rack.numero}:${slotIndex}:${voie}` */
export function addrKey(rackNumero: number, slot: number, voie: number): string {
  return `${rackNumero}:${slot}:${voie}`;
}

function assignRack(rack: Rack, base: number, catalogue: Carte[], map: Record<string, string>) {
  let di = base + DIGITAL_BASE; // octet courant entrées TOR
  let dq = base + DIGITAL_BASE; // octet courant sorties TOR
  let ai = base + ANALOG_BASE; // octet courant entrées ANA
  let aq = base + ANALOG_BASE; // octet courant sorties ANA

  rack.slots.forEach((slot, i) => {
    const { type, nb } = moduleInfo(slot, catalogue);
    if (!nb) return;
    for (let v = 0; v < nb; v++) {
      const key = addrKey(rack.numero, i, v);
      if (type === "TOR_E") map[key] = `I${di + Math.floor(v / 8)}.${v % 8}`;
      else if (type === "TOR_S") map[key] = `Q${dq + Math.floor(v / 8)}.${v % 8}`;
      else if (type === "ANA_E") map[key] = `IW${ai + v * 2}`;
      else if (type === "ANA_S") map[key] = `QW${aq + v * 2}`;
    }
    if (type === "TOR_E") di += Math.ceil(nb / 8);
    else if (type === "TOR_S") dq += Math.ceil(nb / 8);
    else if (type === "ANA_E") ai += nb * 2;
    else if (type === "ANA_S") aq += nb * 2;
  });
}

/** Construit la map d'adresses pour tous les automates et leurs extensions. */
export function buildAddressMap(racks: Rack[], catalogue: Carte[]): Record<string, string> {
  const map: Record<string, string> = {};
  const principals = racks.filter((r) => r.type === "principal");

  for (const p of principals) {
    assignRack(p, 0, catalogue, map);
    const exts = racks.filter((r) => r.type === "extension" && r.automate_id === p.id);
    exts.forEach((e, idx) => assignRack(e, EXTENSION_OFFSET * (idx + 1), catalogue, map));
  }

  // Extensions non rattachées : adressées avec le même principe d'offset
  const orphans = racks.filter((r) => r.type === "extension" && !principals.some((p) => p.id === r.automate_id));
  orphans.forEach((e, idx) => assignRack(e, EXTENSION_OFFSET * (idx + 1), catalogue, map));

  return map;
}
