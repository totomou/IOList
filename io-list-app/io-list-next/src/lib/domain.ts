// Types métier — repris à l'identique des JSON existants (catalogue/rack/es_list/logs)

export type CarteType =
  | "TOR_E" | "TOR_S" | "ANA_E" | "ANA_S"
  | "CPU" | "ALIMENTATION" | "COUPLEUR"
  | "COM_PROFINET" | "COM_MODBUS" | "COM_ETHERNET"
  | "SWITCH" | "IO_LINK";

export type EsType = "TOR_E" | "TOR_S" | "ANA_E" | "ANA_S";

export type Marque = "Siemens" | "Schneider" | "Wago";

/** Produit associé à une carte (ex. embase d'une carte E/S, accessoire CPU / tête de station). */
export interface ProduitAssocie {
  code_article: string;
  reference: string;
  description: string;
  /** Quantité par carte (une carte posée ⇒ `quantite` exemplaires de l'accessoire). */
  quantite: number;
  /** Couleur de fond de la carte dans l'arbre I/O PLC (hex, ex. "#ffcc00"). Vide ⇒ transparent. */
  couleur?: string;
}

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
  /** Produits associés (embases, accessoires…) remontés automatiquement dans le panier. */
  produits_associes?: ProduitAssocie[];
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
  /** Masque de sous-réseau. */
  masque?: string;
  /** Passerelle par défaut. */
  passerelle?: string;
  /** Carte E/S (choix unique) : référence de l'embase choisie parmi celles du catalogue.
   *  Absent ⇒ la première embase de la carte. */
  produitAssocieRef?: string;
  /** CPU (choix multiple) : références des produits associés retenus pour cette carte posée.
   *  Absent ⇒ tous les produits associés du catalogue. */
  produitsAssociesRefs?: string[];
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
  /** Adresses de début (octet) par type pour ce rack. Si absent → adressage auto. */
  startI?: number;   // entrées TOR (I)
  startQ?: number;   // sorties TOR (Q)
  startIW?: number;  // entrées ANA (IW)
  startQW?: number;  // sorties ANA (QW)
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

/** Ligne du panier d'achat (export PEPS). */
export interface PanierItem {
  id: string;
  code_article: string;   // referenceClauger
  reference: string;      // referenceFournisseur
  description: string;
  quantite: number;
  prixUnitaireAchat: number;
}

/** Équipement réseau autonome (ex. IHM) — indépendant des automates. */
export interface Equipement {
  id: string;
  carte_id: string;  // référence catalogue (type HMI…)
  nom: string;
  /** Une entrée par carte réseau de l'équipement (nb_voies du catalogue). */
  interfaces: { ip: string; mac: string; masque?: string; passerelle?: string }[];
}

export type LogNiveau = "INFO" | "SUCCESS" | "WARNING" | "ERROR";

export interface LogEntry {
  timestamp: string;
  niveau: LogNiveau | string;
  module: string;
  message: string;
}
