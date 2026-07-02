// Types métier — repris à l'identique des JSON existants (catalogue/rack/es_list/logs)

export type CarteType =
  | "TOR_E" | "TOR_S" | "ANA_E" | "ANA_S"
  | "CPU" | "ALIMENTATION" | "COUPLEUR"
  | "COM_PROFINET" | "COM_MODBUS" | "COM_ETHERNET"
  | "SWITCH" | "IO_LINK";

export type EsType = "TOR_E" | "TOR_S" | "ANA_E" | "ANA_S";

export type Marque = "Siemens" | "Schneider" | "Wago";

export interface Carte {
  id: string;
  marque: string;
  famille: string;
  reference: string;
  code_article: string;
  type: string;
  nb_voies: number;
  tension: string;
  description: string;
  es_integrees_tor_e: number;
  es_integrees_tor_s: number;
  es_integrees_ana_e: number;
  es_integrees_ana_s: number;
  adresse_ip: string;
}

export interface Slot {
  numero: number;
  carte_id: string | null;
  occupe: boolean;
  verrouille: boolean;
  virtuel?: boolean;
  type_virtuel?: string | null;
  nb_voies_virtuel?: number;
  /** Adresse IP (pour CPU, coupleur/tête de station, switch). */
  ip?: string;
  /** Adresse MAC (pour CPU, coupleur/tête de station, switch). */
  mac?: string;
}

export type RackType = "principal" | "extension";

export interface Rack {
  id: string;
  numero: number;
  nom: string;
  type: RackType;
  description: string;
  /** Pour un automate (principal) : nom de l'armoire principale qui contient le CPU et ses cartes. */
  armoire?: string;
  /** Pour une extension : id de l'automate (armoire principale) parent. */
  automate_id?: string | null;
  slots: Slot[];
}

export interface Signal {
  id: string;
  tag: string;
  description: string;
  type: string;
  rack: number;
  slot: number;
  voie: number;
  carte_id: string;
  adresse: string;
  reserve: boolean;
  localisation: string;
  commentaire: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: string;
  archivedAt: string | null;
}
export interface ProjectsIndex {
  activeId: string;
  projects: Project[];
  /** Dossier par défaut où archiver les projets (chemin local). */
  archiveFolder?: string;
}

/** Archive portable d'un projet (envoyable / réimportable). */
export interface ProjectBundle {
  format: "io-list-project";
  version: number;
  name: string;
  exportedAt: string;
  rack: { racks: Rack[] };
  es_list: { signaux: Signal[] };
  logs: LogEntry[];
  catalogue: { cartes: Carte[] };
}

export type LogNiveau = "INFO" | "SUCCESS" | "WARNING" | "ERROR";

export interface LogEntry {
  timestamp: string;
  niveau: LogNiveau | string;
  module: string;
  message: string;
}
