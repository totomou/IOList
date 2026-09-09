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

/** Base d'octet auto d'un rack : 0 pour un principal, +1000 par extension. */
export function rackBase(racks: Rack[], rack: Rack): number {
  if (rack.type === "principal") return 0;
  const principals = racks.filter((r) => r.type === "principal");
  const parent = principals.find((p) => p.id === rack.automate_id);
  const siblings = parent
    ? racks.filter((r) => r.type === "extension" && r.automate_id === parent.id)
    : racks.filter((r) => r.type === "extension" && !principals.some((p) => p.id === r.automate_id));
  const idx = siblings.findIndex((r) => r.id === rack.id);
  return EXTENSION_OFFSET * ((idx < 0 ? 0 : idx) + 1);
}

/** Adresses de début auto d'un rack pour une base donnée (I/Q à `base`, IW/QW à `base`+60). */
export function rackAutoStart(base: number) {
  return { di: base + DIGITAL_BASE, dq: base + DIGITAL_BASE, ai: base + ANALOG_BASE, aq: base + ANALOG_BASE };
}

/** Adresses de début effectives d'un rack : valeurs configurées si présentes, sinon calcul auto. */
export function rackStartAddresses(rack: Rack, base: number) {
  const a = rackAutoStart(base);
  return {
    di: rack.startI ?? a.di,
    dq: rack.startQ ?? a.dq,
    ai: rack.startIW ?? a.ai,
    aq: rack.startQW ?? a.aq,
  };
}

function assignRack(rack: Rack, base: number, catalogue: Carte[], map: Record<string, string>) {
  const start = rackStartAddresses(rack, base);
  let di = start.di; // octet courant entrées TOR
  let dq = start.dq; // octet courant sorties TOR
  let ai = start.ai; // octet courant entrées ANA
  let aq = start.aq; // octet courant sorties ANA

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

/** Normalise une adresse pour comparaison : majuscules, sans « % » ni espaces (%I0.0 → I0.0). */
export function normalizeAdresse(adr: string): string {
  return (adr || "").toString().trim().toUpperCase().replace(/%/g, "").replace(/\s+/g, "");
}

export interface AddressTarget { rack: number; slot: number; voie: number; carte_id: string; }

/**
 * Carte inverse : adresse normalisée → emplacement (rack.numero, slot, voie, carte_id).
 * Permet de rattacher un signal importé au bon module d'après son adresse.
 * `automateId` restreint le calcul à un automate (principal + ses extensions) pour lever
 * l'ambiguïté quand plusieurs automates partagent les mêmes adresses (I0.0 sur chacun).
 */
export function buildReverseAddressMap(racks: Rack[], catalogue: Carte[], automateId?: string): Record<string, AddressTarget> {
  const scoped = automateId ? racks.filter((r) => r.id === automateId || r.automate_id === automateId) : racks;
  const fwd = buildAddressMap(scoped, catalogue);
  const rev: Record<string, AddressTarget> = {};
  for (const [key, adr] of Object.entries(fwd)) {
    const norm = normalizeAdresse(adr);
    if (rev[norm]) continue; // premier trouvé conservé en cas de collision
    const [numero, slot, voie] = key.split(":").map(Number);
    const sl = scoped.find((r) => r.numero === numero)?.slots[slot];
    const carte_id = sl && !sl.virtuel ? (sl.carte_id || "") : "";
    rev[norm] = { rack: numero, slot, voie, carte_id };
  }
  return rev;
}
