// Client API côté navigateur — port de public/js/api.js
import type { Carte, Rack, Signal, LogEntry, Project, ProjectsIndex, ProjectBundle, PanierItem, Equipement } from "./domain";

async function jget<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  return r.json();
}
async function jsend<T>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return r.json();
}

export const API = {
  // Catalogue
  getCatalogue: () => jget<Carte[]>("/api/catalogue"),
  addCarte: (data: Partial<Carte>) => jsend<Carte>("/api/catalogue", "POST", data),
  updateCarte: (id: string, data: Partial<Carte>) => jsend<Carte>(`/api/catalogue/${id}`, "PUT", data),
  deleteCarte: (id: string) => jsend<{ success: boolean }>(`/api/catalogue/${id}`, "DELETE"),
  importCartes: (data: { cartes: Partial<Carte>[]; mode: string }) =>
    jsend<{ imported: number }>("/api/catalogue/bulk", "POST", data),
  dedupeCatalogue: () => jsend<{ removed: number; remapped: number }>("/api/catalogue/dedupe", "POST"),

  // Signaux E/S
  getSignaux: () => jget<Signal[]>("/api/es"),
  addSignal: (data: Partial<Signal>) => jsend<Signal>("/api/es", "POST", data),
  updateSignal: (id: string, data: Partial<Signal>) => jsend<Signal>(`/api/es/${id}`, "PUT", data),
  deleteSignal: (id: string) => jsend<{ success: boolean }>(`/api/es/${id}`, "DELETE"),
  clearSignaux: () => jsend<{ success: boolean }>("/api/es", "DELETE"),
  importSignaux: (data: { signaux: Partial<Signal>[]; mode: string }) =>
    jsend<{ imported: number }>("/api/es/bulk", "POST", data),
  getAdresse: (data: { marque: string; type_signal: string; rack: number; slot: number; voie: number }) =>
    jsend<{ adresse: string }>("/api/es/adresse", "POST", data),

  // Racks
  getRacks: () => jget<Rack[]>("/api/rack"),
  addRack: (data: { nom: string; type: string; description: string; cpu_id?: string; automate_id?: string; armoire?: string }) =>
    jsend<Rack>("/api/rack", "POST", data),
  updateRack: (id: string, data: { nom?: string; description?: string; armoire?: string; automate_id?: string | null; startI?: number | null; startQ?: number | null; startIW?: number | null; startQW?: number | null }) =>
    jsend<Rack>(`/api/rack/${id}`, "PUT", data),
  deleteRack: (id: string) => jsend<{ success: boolean }>(`/api/rack/${id}`, "DELETE"),
  addSlot: (rackId: string, data: { carte_id: string; nombre?: number; position?: number }) =>
    jsend<Rack>(`/api/rack/${rackId}/slot`, "POST", data),
  deleteSlot: (rackId: string, n: number) =>
    jsend<Rack | { error: string }>(`/api/rack/${rackId}/slot/${n}`, "DELETE"),
  updateSlot: (rackId: string, n: number, data: { ip?: string; mac?: string; masque?: string; passerelle?: string; produitAssocieRef?: string | null; produitsAssociesRefs?: string[] | null; carte_id?: string | null }) =>
    jsend<Rack | { error: string }>(`/api/rack/${rackId}/slot/${n}`, "PUT", data),
  moveSlot: (rackId: string, from: number, to: number) =>
    jsend<Rack | { error: string }>(`/api/rack/${rackId}/slot/${from}/move`, "PUT", { to }),

  // Projets
  getProjects: () => jget<ProjectsIndex>("/api/projects"),
  createProject: (name: string, duplicateFrom?: string) =>
    jsend<{ index: ProjectsIndex; project: Project }>("/api/projects", "POST", { name, duplicateFrom }),
  setActiveProject: (id: string) => jsend<ProjectsIndex>("/api/projects/active", "PUT", { id }),
  updateProject: (id: string, data: { name?: string; archived?: boolean }) =>
    jsend<ProjectsIndex>(`/api/projects/${id}`, "PUT", data),
  deleteProject: (id: string) => jsend<ProjectsIndex>(`/api/projects/${id}`, "DELETE"),
  setArchiveFolder: (archiveFolder: string) => jsend<ProjectsIndex>("/api/projects/settings", "PUT", { archiveFolder }),
  archiveProject: (id: string, folder: string) =>
    jsend<{ path?: string; error?: string; index?: ProjectsIndex }>(`/api/projects/${id}/archive`, "POST", { folder }),
  getProjectBundle: (id: string) => jget<ProjectBundle>(`/api/projects/${id}/bundle`),
  importProject: (bundle: ProjectBundle) =>
    jsend<{ index: ProjectsIndex; project: Project }>("/api/projects/import", "POST", { bundle }),

  // Panier
  getPanier: () => jget<PanierItem[]>("/api/panier"),
  savePanier: (items: PanierItem[]) => jsend<{ success: boolean; count: number }>("/api/panier", "PUT", { items }),

  // Équipements autonomes (IHM…)
  getEquipements: () => jget<Equipement[]>("/api/equipements"),
  saveEquipements: (equipements: Equipement[]) => jsend<{ success: boolean; count: number }>("/api/equipements", "PUT", { equipements }),

  // Mises à jour (comparaison dépôt local ↔ GitHub)
  checkUpdate: () => jget<{
    ok: boolean; error?: string; notGit?: boolean; reason?: string;
    branch: string; fetched: boolean; fetchError: string; hasRemote: boolean;
    local: string; remote: string; behind: number; ahead: number; upToDate: boolean;
    localMsg: string; localDate: string; latestMsg: string; latestDate: string;
  }>("/api/update"),

  // Logs
  getLogs: (params: Record<string, string | number> = {}) => {
    const q = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)])
    ).toString();
    return jget<LogEntry[]>(`/api/logs?${q}`);
  },
  clearLogs: () => jsend<{ success: boolean }>("/api/logs", "DELETE"),
};
