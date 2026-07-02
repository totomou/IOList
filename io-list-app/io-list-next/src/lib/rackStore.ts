// Helpers serveur pour les racks (réutilisés par les routes rack/*)
import { readJson, writeJson } from "./storage";
import type { Rack, Slot } from "./domain";

const FILE = "rack.json";

export const getRacks = (): Rack[] => readJson<{ racks: Rack[] }>(FILE, { racks: [] }).racks;
export const saveRacks = (racks: Rack[]) => writeJson(FILE, { racks });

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
