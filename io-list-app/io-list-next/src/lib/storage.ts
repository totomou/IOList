// Persistance fichiers JSON. Les fichiers "projet" (rack/es_list/logs) sont routés vers
// le dossier du projet actif ; les autres (catalogue) restent partagés à la racine.
import fs from "fs";
import path from "path";
import type { LogEntry, LogNiveau } from "./domain";
import { DATA_DIR, activeProjectDir, PROJECT_FILES } from "./projectStore";

const MAX_LOGS = 500;

function filePath(fileName: string): string {
  return PROJECT_FILES.has(fileName) ? path.join(activeProjectDir(), fileName) : path.join(DATA_DIR, fileName);
}

export function readJson<T>(fileName: string, defaultValue: T): T {
  const fp = filePath(fileName);
  if (!fs.existsSync(fp)) return defaultValue;
  try {
    return JSON.parse(fs.readFileSync(fp, "utf-8")) as T;
  } catch (e) {
    console.error(`Erreur lecture ${fileName}:`, (e as Error).message);
    return defaultValue;
  }
}

export function writeJson(fileName: string, data: unknown): void {
  fs.writeFileSync(filePath(fileName), JSON.stringify(data, null, 2), "utf-8");
}

export function log(message: string, niveau: LogNiveau | string = "INFO", module = ""): void {
  const logPath = path.join(activeProjectDir(), "logs.json");
  let logs: LogEntry[] = [];
  try {
    if (fs.existsSync(logPath)) logs = JSON.parse(fs.readFileSync(logPath, "utf-8"));
  } catch {
    /* ignore */
  }
  logs.push({
    timestamp: new Date().toISOString().replace("T", " ").substring(0, 19),
    niveau: String(niveau).toUpperCase(),
    module,
    message,
  });
  if (logs.length > MAX_LOGS) logs = logs.slice(-MAX_LOGS);
  fs.writeFileSync(logPath, JSON.stringify(logs, null, 2), "utf-8");
  console.log(`[${String(niveau).toUpperCase()}] ${module} — ${message}`);
}

export function uuid(): string {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
}
