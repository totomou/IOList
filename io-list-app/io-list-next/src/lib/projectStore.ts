// Gestion multi-projets (server-side).
// - Catalogue partagé : data/catalogue.json (racine)
// - Données par projet : data/projects/{id}/{rack,es_list,logs}.json
// - Index : data/projects.json { activeId, projects[] }
import fs from "fs";
import path from "path";
import type { Project, ProjectsIndex, ProjectBundle, Carte, Rack, Signal } from "./domain";

function resolveDataDir(): string {
  if (process.env.IO_DATA_DIR) return process.env.IO_DATA_DIR;
  const candidates = [
    path.join(process.cwd(), "data"),
    path.join(process.cwd(), "io-list-app", "io-list-next", "data"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(path.join(c, "catalogue.json")) || fs.existsSync(path.join(c, "projects.json"))) return c;
  }
  return candidates[0];
}

export const DATA_DIR = resolveDataDir();
const PROJECTS_DIR = path.join(DATA_DIR, "projects");
const INDEX_PATH = path.join(DATA_DIR, "projects.json");
/** Fichiers spécifiques à un projet (le reste — catalogue — est partagé à la racine). */
export const PROJECT_FILES = new Set(["rack.json", "es_list.json", "logs.json", "panier.json", "equipements.json"]);

function newId(): string {
  return "P" + Math.random().toString(36).substring(2, 8).toUpperCase();
}
function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PROJECTS_DIR)) fs.mkdirSync(PROJECTS_DIR, { recursive: true });
}

export function writeIndex(index: ProjectsIndex): void {
  ensureDirs();
  fs.writeFileSync(INDEX_PATH, JSON.stringify(index, null, 2), "utf-8");
}

/** Lit l'index, en l'initialisant au premier appel (migration des fichiers existants vers un projet par défaut). */
export function readIndex(): ProjectsIndex {
  ensureDirs();
  if (fs.existsSync(INDEX_PATH)) {
    try {
      const idx = JSON.parse(fs.readFileSync(INDEX_PATH, "utf-8")) as ProjectsIndex;
      if (idx.projects?.length) return idx;
    } catch { /* recréer */ }
  }
  // Bootstrap : projet par défaut + migration des fichiers legacy de la racine
  const id = newId();
  const dir = path.join(PROJECTS_DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of PROJECT_FILES) {
    const src = path.join(DATA_DIR, f);
    const dst = path.join(dir, f);
    if (fs.existsSync(src) && !fs.existsSync(dst)) {
      try { fs.renameSync(src, dst); } catch { fs.copyFileSync(src, dst); }
    }
  }
  const index: ProjectsIndex = {
    activeId: id,
    projects: [{ id, name: "Projet par défaut", createdAt: new Date().toISOString(), archivedAt: null }],
  };
  writeIndex(index);
  return index;
}

export function activeProjectDir(): string {
  const index = readIndex();
  const dir = path.join(PROJECTS_DIR, index.activeId);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function createProject(name: string, activate = true): { index: ProjectsIndex; project: Project } {
  const index = readIndex();
  const id = newId();
  fs.mkdirSync(path.join(PROJECTS_DIR, id), { recursive: true });
  const project: Project = { id, name: name?.trim() || "Nouveau projet", createdAt: new Date().toISOString(), archivedAt: null };
  index.projects.push(project);
  if (activate) index.activeId = id;
  writeIndex(index);
  return { index, project };
}

/** Duplique un projet (copie ses fichiers de données). */
export function duplicateProject(sourceId: string, name: string, activate = true): { index: ProjectsIndex; project: Project } {
  const { index, project } = createProject(name, activate);
  const srcDir = path.join(PROJECTS_DIR, sourceId);
  const dstDir = path.join(PROJECTS_DIR, project.id);
  if (fs.existsSync(srcDir)) {
    for (const f of PROJECT_FILES) {
      const s = path.join(srcDir, f);
      if (fs.existsSync(s)) fs.copyFileSync(s, path.join(dstDir, f));
    }
  }
  return { index, project };
}

export function setActive(id: string): ProjectsIndex {
  const index = readIndex();
  const p = index.projects.find((x) => x.id === id);
  if (p) { index.activeId = id; if (p.archivedAt) p.archivedAt = null; writeIndex(index); }
  return index;
}

export function updateProject(id: string, patch: { name?: string; archived?: boolean }): ProjectsIndex {
  const index = readIndex();
  const p = index.projects.find((x) => x.id === id);
  if (p) {
    if (patch.name !== undefined) p.name = patch.name.trim() || p.name;
    if (patch.archived !== undefined) p.archivedAt = patch.archived ? new Date().toISOString() : null;
    if (p.archivedAt && index.activeId === id) {
      const alt = index.projects.find((x) => x.id !== id && !x.archivedAt);
      if (alt) index.activeId = alt.id;
    }
    writeIndex(index);
  }
  return index;
}

const CATALOGUE_PATH = path.join(DATA_DIR, "catalogue.json");
function projectFile(id: string, name: string): string { return path.join(PROJECTS_DIR, id, name); }
function readFileJson<T>(fp: string, def: T): T {
  if (!fs.existsSync(fp)) return def;
  try { return JSON.parse(fs.readFileSync(fp, "utf-8")) as T; } catch { return def; }
}

export function setArchiveFolder(folder: string): ProjectsIndex {
  const index = readIndex();
  index.archiveFolder = folder;
  writeIndex(index);
  return index;
}

/** Construit l'archive portable d'un projet (données + snapshot catalogue). */
export function buildBundle(id: string): ProjectBundle {
  const index = readIndex();
  const p = index.projects.find((x) => x.id === id);
  return {
    format: "io-list-project",
    version: 1,
    name: p?.name || id,
    exportedAt: new Date().toISOString(),
    rack: readFileJson(projectFile(id, "rack.json"), { racks: [] }),
    es_list: readFileJson(projectFile(id, "es_list.json"), { signaux: [] }),
    logs: readFileJson(projectFile(id, "logs.json"), []),
    catalogue: readFileJson(CATALOGUE_PATH, { cartes: [] }),
  };
}

/** Écrit l'archive d'un projet dans un dossier choisi, marque le projet archivé. */
export function archiveToFolder(id: string, folder: string): { path: string; index: ProjectsIndex } {
  const bundle = buildBundle(id);
  if (!fs.existsSync(folder)) fs.mkdirSync(folder, { recursive: true });
  const safe = (bundle.name || "projet").replace(/[^A-Za-z0-9_\-]+/g, "_") || "projet";
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const file = path.join(folder, `${safe}_${ts}.iolist.json`);
  fs.writeFileSync(file, JSON.stringify(bundle, null, 2), "utf-8");
  const index = readIndex();
  index.archiveFolder = folder;
  const p = index.projects.find((x) => x.id === id);
  if (p) {
    p.archivedAt = new Date().toISOString();
    if (index.activeId === id) {
      const alt = index.projects.find((x) => x.id !== id && !x.archivedAt);
      if (alt) index.activeId = alt.id;
    }
  }
  writeIndex(index);
  return { path: file, index };
}

/** Crée un nouveau projet à partir d'une archive reçue (fusionne le catalogue). */
export function importBundle(bundle: ProjectBundle, activate = true): { index: ProjectsIndex; project: Project } {
  const { project } = createProject(bundle?.name ? `${bundle.name} (importé)` : "Projet importé", activate);
  const dir = path.join(PROJECTS_DIR, project.id);
  fs.writeFileSync(path.join(dir, "rack.json"), JSON.stringify(bundle?.rack ?? { racks: [] }, null, 2), "utf-8");
  fs.writeFileSync(path.join(dir, "es_list.json"), JSON.stringify(bundle?.es_list ?? { signaux: [] }, null, 2), "utf-8");
  fs.writeFileSync(path.join(dir, "logs.json"), JSON.stringify(bundle?.logs ?? [], null, 2), "utf-8");
  if (bundle?.catalogue?.cartes?.length) {
    const cur = readFileJson<{ cartes: { id: string }[] }>(CATALOGUE_PATH, { cartes: [] });
    const ids = new Set(cur.cartes.map((c) => c.id));
    let added = 0;
    for (const c of bundle.catalogue.cartes) { if (!ids.has(c.id)) { cur.cartes.push(c); ids.add(c.id); added++; } }
    if (added) fs.writeFileSync(CATALOGUE_PATH, JSON.stringify(cur, null, 2), "utf-8");
  }
  return { index: readIndex(), project };
}

/**
 * Supprime les doublons du catalogue partagé (même référence + code article).
 * On conserve le premier exemplaire ; les `carte_id` qui pointaient vers un doublon
 * sont réaffectés vers l'exemplaire conservé dans TOUS les projets (racks + signaux),
 * pour ne casser aucune structure.
 */
export function dedupeCatalogue(): { removed: number; remapped: number } {
  const norm = (s?: string) => (s || "").trim().toLowerCase();
  const catalogue = readFileJson<{ cartes: Carte[] }>(CATALOGUE_PATH, { cartes: [] });
  const seen = new Map<string, string>();   // clé → id conservé
  const remap = new Map<string, string>();  // id supprimé → id conservé
  const kept: Carte[] = [];
  for (const c of catalogue.cartes) {
    if (!norm(c.reference)) { kept.push(c); continue; } // sans référence : on ne touche pas
    const key = `${norm(c.reference)}||${norm(c.code_article)}`;
    const canonical = seen.get(key);
    if (canonical) remap.set(c.id, canonical);
    else { seen.set(key, c.id); kept.push(c); }
  }
  const removed = catalogue.cartes.length - kept.length;
  if (!removed) return { removed: 0, remapped: 0 };
  fs.writeFileSync(CATALOGUE_PATH, JSON.stringify({ cartes: kept }, null, 2), "utf-8");

  // Réaffecte les références dans tous les projets
  let remapped = 0;
  const projectDirs = fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR) : [];
  for (const pid of projectDirs) {
    const rackPath = projectFile(pid, "rack.json");
    const rackData = readFileJson<{ racks: Rack[] }>(rackPath, { racks: [] });
    let rackChanged = false;
    for (const r of rackData.racks) for (const slot of r.slots || []) {
      if (slot.carte_id && remap.has(slot.carte_id)) { slot.carte_id = remap.get(slot.carte_id)!; rackChanged = true; remapped++; }
    }
    if (rackChanged) fs.writeFileSync(rackPath, JSON.stringify(rackData, null, 2), "utf-8");

    const esPath = projectFile(pid, "es_list.json");
    const esData = readFileJson<{ signaux: Signal[] }>(esPath, { signaux: [] });
    let esChanged = false;
    for (const s of esData.signaux) {
      if (s.carte_id && remap.has(s.carte_id)) { s.carte_id = remap.get(s.carte_id)!; esChanged = true; remapped++; }
    }
    if (esChanged) fs.writeFileSync(esPath, JSON.stringify(esData, null, 2), "utf-8");
  }
  return { removed, remapped };
}

export function deleteProject(id: string): ProjectsIndex {
  let index = readIndex();
  index.projects = index.projects.filter((p) => p.id !== id);
  const dir = path.join(PROJECTS_DIR, id);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  if (index.activeId === id) {
    const alt = index.projects.find((p) => !p.archivedAt) || index.projects[0];
    index.activeId = alt ? alt.id : "";
  }
  if (!index.projects.length) {
    // garantir au moins un projet
    const nid = newId();
    fs.mkdirSync(path.join(PROJECTS_DIR, nid), { recursive: true });
    index = { activeId: nid, projects: [{ id: nid, name: "Projet par défaut", createdAt: new Date().toISOString(), archivedAt: null }] };
  }
  writeIndex(index);
  return index;
}
