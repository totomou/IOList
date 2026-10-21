import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const pexec = promisify(execFile);

/** Exécute une commande git dans le dépôt (cwd = dossier de l'app, sous la racine du dépôt). */
async function git(args: string[], timeout = 15000): Promise<string> {
  const { stdout } = await pexec("git", args, {
    cwd: process.cwd(),
    timeout,
    windowsHide: true,
    // Évite que git bloque sur une invite d'identifiants (dépôt privé sans creds en cache).
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  return stdout.trim();
}

/**
 * Vérifie si des mises à jour sont disponibles : compare le dépôt local au distant (origin).
 * Renvoie l'état (à jour / N commits de retard), le commit courant et le dernier commit distant.
 */
export async function GET() {
  // Pré-vérification : l'app est-elle bien un dépôt Git ? (installations par copie/ZIP : non)
  try {
    await git(["rev-parse", "--is-inside-work-tree"]);
  } catch (e) {
    const msg = (e as Error).message || "";
    const gitAbsent = /ENOENT|not recognized|introuvable|command not found/i.test(msg);
    return NextResponse.json({
      ok: false,
      notGit: true,
      reason: gitAbsent ? "git-absent" : "pas-de-depot",
      error: gitAbsent
        ? "Git n'est pas installé sur ce poste."
        : "Cette installation n'est pas un dépôt Git (copie / ZIP) : la vérification automatique n'est pas possible.",
    });
  }

  try {
    const branch = await git(["rev-parse", "--abbrev-ref", "HEAD"]);

    // Récupère les dernières références distantes (réseau + droits requis).
    let fetched = true;
    let fetchError = "";
    try {
      await git(["fetch", "--quiet", "origin", branch], 25000);
    } catch (e) {
      fetched = false;
      fetchError = (e as Error).message.split("\n").slice(-3).join(" ").trim();
    }

    const local = await git(["rev-parse", "HEAD"]);
    const localMsg = await git(["log", "-1", "--format=%s", "HEAD"]);
    const localDate = await git(["log", "-1", "--format=%cI", "HEAD"]);

    let remote = local;
    let behind = 0;
    let ahead = 0;
    let latestMsg = localMsg;
    let latestDate = localDate;
    let hasRemote = false;
    try {
      remote = await git(["rev-parse", `origin/${branch}`]);
      hasRemote = true;
      behind = parseInt(await git(["rev-list", "--count", `HEAD..origin/${branch}`]), 10) || 0;
      ahead = parseInt(await git(["rev-list", "--count", `origin/${branch}..HEAD`]), 10) || 0;
      latestMsg = await git(["log", "-1", "--format=%s", `origin/${branch}`]);
      latestDate = await git(["log", "-1", "--format=%cI", `origin/${branch}`]);
    } catch {
      // Pas de référence distante connue (jamais fetch) → on reste sur le local.
    }

    return NextResponse.json({
      ok: true,
      branch,
      fetched,
      fetchError,
      hasRemote,
      local: local.slice(0, 7),
      remote: remote.slice(0, 7),
      behind,
      ahead,
      upToDate: behind === 0,
      localMsg,
      localDate,
      latestMsg,
      latestDate,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
