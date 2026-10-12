// Nom de projet pour les fichiers exportés (xlsx/csv) : chaque export est préfixé par le projet actif.
import { API } from "./apiClient";

/** Nettoie une chaîne pour en faire un nom de fichier valide (sans caractères interdits). */
export function sanitizeFilename(s: string): string {
  return (s || "")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .replace(/^[-_]+|[-_]+$/g, "")
    || "projet";
}

/** Nom du projet actif (vide si indisponible). */
export async function activeProjectName(): Promise<string> {
  try {
    const idx = await API.getProjects();
    return idx.projects.find((p) => p.id === idx.activeId)?.name || "";
  } catch {
    return "";
  }
}

/** Construit un nom de fichier préfixé par le projet actif : « <Projet>_<base>.<ext> ». */
export async function exportFilename(base: string, ext: string): Promise<string> {
  const projet = sanitizeFilename(await activeProjectName());
  return `${projet}_${base}.${ext}`;
}
