// Génération d'adresse automate — port de la route /api/es/adresse (es_list.js)

export interface AdresseInput {
  marque: string;
  type_signal: string;
  rack: number;
  slot: number;
  voie: number;
}

export function genAdresse({ marque, type_signal, rack, slot, voie }: AdresseInput): string {
  if (marque === "Siemens") {
    const p = ({ TOR_E: "I", TOR_S: "Q", ANA_E: "IW", ANA_S: "QW" } as Record<string, string>)[type_signal] || "?";
    if (type_signal.includes("ANA")) {
      return `%${p}${slot * 32 + voie * 2}`;
    }
    return `%${p}${slot * 16 + Math.floor(voie / 8)}.${voie % 8}`;
  }
  if (marque === "Schneider") {
    const p = ({ TOR_E: "%I", TOR_S: "%Q", ANA_E: "%IW", ANA_S: "%QW" } as Record<string, string>)[type_signal] || "?";
    return `${p}${rack * 64 + slot * 16 + voie + 1}`;
  }
  if (marque === "Wago") {
    const p = ({ TOR_E: "%IX", TOR_S: "%QX", ANA_E: "%IW", ANA_S: "%QW" } as Record<string, string>)[type_signal] || "?";
    if (type_signal.includes("TOR")) {
      return `${p}${Math.floor(voie / 8)}.${voie % 8}`;
    }
    return `${p}${voie}`;
  }
  return "";
}
