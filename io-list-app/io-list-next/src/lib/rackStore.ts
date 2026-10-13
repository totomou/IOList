// Helpers serveur pour les racks (réutilisés par les routes rack/*)
import { readJson, writeJson, log } from "./storage";
import type { Rack, Slot, Carte, Signal } from "./domain";
import { buildAddressMap, buildReverseAddressMap, normalizeAdresse, addrKey, type AddressTarget } from "./addressing";

const FILE = "rack.json";
const CATALOGUE = "catalogue.json";
const ES = "es_list.json";

export const getRacks = (): Rack[] => readJson<{ racks: Rack[] }>(FILE, { racks: [] }).racks;

export function saveRacks(racks: Rack[]) {
  writeJson(FILE, { racks });
  syncSignauxToStructure(racks);
}

/**
 * Rattache automatiquement au bon module (rack / slot / voie / carte) les signaux
 * pas encore affectés (importés sans carte), d'après leur adresse. Appelé à chaque
 * modification de la structure : les champs manquants se remplissent dès que la
 * structure correspondante est créée. Les signaux déjà rattachés ne sont pas touchés.
 */
function syncSignauxToStructure(racks: Rack[]) {
  const data = readJson<{ signaux: Signal[] }>(ES, { signaux: [] });
  if (!data.signaux.length) return;
  const catalogue = readJson<{ cartes: Carte[] }>(CATALOGUE, { cartes: [] }).cartes;
  const fwd = buildAddressMap(racks, catalogue);

  // PLC (automate) propriétaire de chaque rack : principal = son id ; extension = automate_id.
  // Chaque PLC a son propre espace d'adresses → le rattachement par adresse doit rester DANS le PLC
  // du signal, sinon un signal se retrouve collé sur un autre automate partageant la même adresse.
  const rackPlc = new Map<number, string>();
  for (const r of racks) rackPlc.set(r.numero, r.type === "principal" ? r.id : (r.automate_id || ""));
  const revByPlc = new Map<string, Record<string, AddressTarget>>();
  const revFor = (plcId: string | undefined): Record<string, AddressTarget> | null => {
    if (!plcId) return null;
    let m = revByPlc.get(plcId);
    if (!m) { m = buildReverseAddressMap(racks, catalogue, plcId); revByPlc.set(plcId, m); }
    return m;
  };

  let changed = 0;
  const signaux = data.signaux.map((s) => {
    if (s.carte_id) {
      // Déjà rattaché : on réaligne l'adresse stockée sur l'adressage courant du module
      // (prend en compte les adresses de début configurées par rack).
      const adr = fwd[addrKey(s.rack, s.slot, s.voie)];
      if (adr && adr !== s.adresse) { changed++; return { ...s, adresse: adr }; }
      return s;
    }
    // Non rattaché : rattachement au bon module d'après l'adresse, UNIQUEMENT dans le PLC du signal.
    const rev = revFor(rackPlc.get(s.rack));
    if (!rev) return s; // PLC du signal inconnu → on ne devine pas (on ne change pas de PLC).
    const hit = rev[normalizeAdresse(s.adresse || "")];
    if (!hit) return s;
    changed++;
    return { ...s, rack: hit.rack, slot: hit.slot, voie: hit.voie, carte_id: hit.carte_id, adresse: fwd[addrKey(hit.rack, hit.slot, hit.voie)] || s.adresse };
  });
  if (changed) {
    writeJson(ES, { signaux });
    log(`Structure : ${changed} signal(aux) mis à jour (adresses / rattachement)`, "SUCCESS", "es_list");
  }
}

export function slotVide(numero: number): Slot {
  return {
    numero,
    carte_id: null,
    occupe: false,
    verrouille: false,
    virtuel: false,
    type_virtuel: null,
    nb_voies_virtuel: 0,
  };
}
