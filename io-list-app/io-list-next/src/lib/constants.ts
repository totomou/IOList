// Constantes & helpers — port de public/js/utils.js

export const TYPES_CARTES = [
  "TOR_E", "TOR_S", "ANA_E", "ANA_S",
  "CPU", "ALIMENTATION", "COUPLEUR",
  "COM_PROFINET", "COM_MODBUS", "COM_ETHERNET",
  "SWITCH", "HMI", "IO_LINK", "AUTRE",
] as const;

export const TYPES_ES = ["TOR_E", "TOR_S", "ANA_E", "ANA_S"] as const;

export const TYPES_INFRA = [
  "CPU", "ALIMENTATION", "COUPLEUR", "COM_PROFINET",
  "COM_MODBUS", "COM_ETHERNET", "SWITCH", "HMI", "IO_LINK",
] as const;

export const MARQUES = ["Siemens", "Schneider", "Wago"] as const;

// Types d'équipements qui portent une adresse IP (CPU, tête de station, switch, IHM)
export const IP_TYPES = ["CPU", "COUPLEUR", "SWITCH", "HMI"] as const;
export const isIpType = (t: string) => (IP_TYPES as readonly string[]).includes(t);

// Types pouvant porter des produits associés (embases, accessoires) : CPU, têtes de station, cartes E/S
export const TYPES_AVEC_ASSOCIES = ["CPU", "COUPLEUR", "TOR_E", "TOR_S", "ANA_E", "ANA_S"] as const;
// Familles dont les cartes E/S n'ont pas d'embase (ex. S7-1200 : modules enfichables directs).
// L'exclusion ne vise que les types E/S — le CPU (et autres équipements) de ces familles reste éligible.
export const FAMILLES_SANS_EMBASE_ES = ["S7-1200"] as const;
export const acceptsAssocies = (carte: { type: string; famille?: string }) => {
  if (!(TYPES_AVEC_ASSOCIES as readonly string[]).includes(carte.type)) return false;
  const estES = (TYPES_ES as readonly string[]).includes(carte.type);
  return !(estES && (FAMILLES_SANS_EMBASE_ES as readonly string[]).includes(carte.famille || ""));
};
// Types à produits associés multiples (plusieurs retenus) : CPU. Les autres = choix unique (embase).
export const isMultiAssocie = (type: string) => type === "CPU";

export function protocoleForMarque(marque?: string): string {
  if (marque === "Siemens") return "PROFINET I/O";
  if (marque === "Schneider" || marque === "Wago") return "Modbus TCP/IP";
  return "Ethernet/TCP";
}

export const FAMILLES: Record<string, string[]> = {
  Siemens: ["S7-1200", "S7-1500", "S7-1500SP", "S7-300", "Autre"],
  Schneider: ["M340", "M580", "Momentum", "STB", "Autre"],
  Wago: ["750", "1000", "Autre"],
};

export const TYPE_LABELS: Record<string, string> = {
  TOR_E: "🟢 TOR Entrée", TOR_S: "🔴 TOR Sortie",
  ANA_E: "🔵 ANA Entrée", ANA_S: "🟠 ANA Sortie",
  CPU: "🎛️ CPU", ALIMENTATION: "⚡ Alim.",
  COUPLEUR: "🔗 Tête station", COM_PROFINET: "🌐 PROFINET",
  COM_MODBUS: "🔌 Modbus", COM_ETHERNET: "🔷 Ethernet",
  SWITCH: "🔀 Switch", HMI: "🖥️ IHM", IO_LINK: "🔶 IO-Link", AUTRE: "📦 Autre",
};

export const TYPE_LABELS_COURT: Record<string, string> = {
  TOR_E: "DI", TOR_S: "DO", ANA_E: "AI", ANA_S: "AO",
  CPU: "CPU", ALIMENTATION: "Alim.", COUPLEUR: "Tête station",
  COM_PROFINET: "CP PROFINET", COM_MODBUS: "CP Modbus",
  COM_ETHERNET: "CP Ethernet", SWITCH: "Switch", HMI: "IHM", IO_LINK: "IO-Link", AUTRE: "Autre",
};

// Couleur par type (pour les badges/chips)
export const TYPE_COLORS: Record<string, string> = {
  TOR_E: "#2e7d32", TOR_S: "#c62828", ANA_E: "#1565c0", ANA_S: "#e65100",
  CPU: "#37474f", ALIMENTATION: "#6a1b9a", COUPLEUR: "#00838f",
  COM_PROFINET: "#283593", COM_MODBUS: "#4e342e", COM_ETHERNET: "#0277bd",
  SWITCH: "#455a64", HMI: "#7e57c2", IO_LINK: "#ef6c00", AUTRE: "#757575",
};

export function extractCpuShort(desc?: string): string | null {
  if (!desc) return null;
  const m = desc.match(/CPU\s*\d+[A-Z\-]*/i);
  return m ? m[0] : null;
}

export function extractCardShort(desc?: string): string {
  if (!desc) return "";
  const m = desc.match(/(?:DI|DQ|AI|AQ)\s*\d+x[^,;]+/i);
  return m ? m[0].trim() : desc.substring(0, 60);
}

export function virtuelLabel(typeVirtuel: string, nb: number): string {
  switch (typeVirtuel) {
    case "TOR_E": return `${nb} Digital Inputs`;
    case "TOR_S": return `${nb} Digital Outputs`;
    case "ANA_E": return `${nb} Analog Inputs`;
    case "ANA_S": return `${nb} Analog Outputs`;
    default: return `${nb} voies`;
  }
}
