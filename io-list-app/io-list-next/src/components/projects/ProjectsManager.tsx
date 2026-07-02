"use client";
import * as React from "react";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { API } from "@/lib/apiClient";
import type { Project, ProjectsIndex, ProjectBundle } from "@/lib/domain";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

export default function ProjectsManager() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [index, setIndex] = React.useState<ProjectsIndex | null>(null);
  const [newName, setNewName] = React.useState("");
  const [dup, setDup] = React.useState(false);
  const [names, setNames] = React.useState<Record<string, string>>({});
  const [folder, setFolder] = React.useState("");

  const load = React.useCallback(async () => {
    const idx = await API.getProjects();
    setIndex(idx);
    const m: Record<string, string> = {};
    idx.projects.forEach((p) => (m[p.id] = p.name));
    setNames(m);
    setFolder(idx.archiveFolder ?? "");
  }, []);
  React.useEffect(() => { load(); }, [load]);

  if (!index) return null;
  const activeId = index.activeId;
  const sorted = [...index.projects].sort((a, b) =>
    (a.archivedAt ? 1 : 0) - (b.archivedAt ? 1 : 0) || (a.id === activeId ? -1 : b.id === activeId ? 1 : 0) || a.name.localeCompare(b.name)
  );

  const download = (blob: Blob, filename: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };
  const safe = (s: string) => (s || "projet").replace(/[^A-Za-z0-9_\-]+/g, "_") || "projet";

  const create = async () => {
    const r = await API.createProject(newName.trim() || "Nouveau projet", dup ? activeId : undefined);
    setIndex(r.index);
    setNewName(""); setDup(false);
    toast(dup ? "Projet dupliqué — rechargement…" : "Projet créé — rechargement…", "success");
    setTimeout(() => window.location.reload(), 400);
  };

  const activate = async (id: string) => {
    setIndex(await API.setActiveProject(id));
    toast("Projet activé — rechargement…", "success");
    setTimeout(() => window.location.reload(), 400);
  };

  const rename = async (p: Project) => {
    const v = (names[p.id] ?? "").trim();
    if (!v || v === p.name) return;
    setIndex(await API.updateProject(p.id, { name: v }));
    toast("Projet renommé", "success");
  };

  const saveFolder = async () => {
    setIndex(await API.setArchiveFolder(folder.trim()));
  };

  const exportProject = async (p: Project) => {
    const bundle = await API.getProjectBundle(p.id);
    download(new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }), `${safe(p.name)}.iolist.json`);
    toast("Projet exporté (téléchargement)", "success");
  };

  const archive = async (p: Project) => {
    if (!folder.trim()) { toast("Renseignez d'abord le dossier d'archivage", "error"); return; }
    const r = await API.archiveProject(p.id, folder.trim());
    if (r.error) { toast(r.error, "error"); return; }
    toast(`Archivé : ${r.path}`, "success");
    load();
  };

  const unarchive = async (p: Project) => {
    setIndex(await API.updateProject(p.id, { archived: false }));
    toast("Projet désarchivé", "success");
  };

  const remove = async (p: Project) => {
    if (!(await confirm(`Supprimer définitivement le projet « ${p.name} » et toutes ses données (racks, signaux) ? Cette action est irréversible.`, "Supprimer le projet"))) return;
    setIndex(await API.deleteProject(p.id));
    toast("Projet supprimé", "warning");
    load();
  };

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const bundle = JSON.parse(await file.text()) as ProjectBundle;
      if (bundle.format !== "io-list-project") { toast("Fichier de projet non reconnu", "error"); return; }
      await API.importProject(bundle);
      toast("Projet importé — rechargement…", "success");
      setTimeout(() => window.location.reload(), 400);
    } catch {
      toast("Impossible de lire le fichier projet", "error");
    }
  };

  const fmt = (iso: string) => { try { return new Date(iso).toLocaleString("fr-FR"); } catch { return iso; } };

  return (
    <>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>➕ Nouveau projet</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center" }}>
          <TextField size="small" label="Nom du projet" value={newName} onChange={(e) => setNewName(e.target.value)} sx={{ minWidth: 260 }} />
          <FormControlLabel control={<Checkbox checked={dup} onChange={(e) => setDup(e.target.checked)} />} label="Dupliquer le projet actif" />
          <Button variant="contained" color="success" onClick={create}>Créer</Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>📦 Archivage & échange</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <TextField
            size="small" label="Dossier d'archivage" value={folder}
            onChange={(e) => setFolder(e.target.value)} onBlur={saveFolder}
            placeholder="D:\\Archives\\Projets" sx={{ minWidth: 320, flex: 1 }}
            helperText="Dossier local où le bouton « Archiver » écrit les fichiers .iolist.json"
          />
          <Button variant="outlined" component="label">
            📂 Ouvrir un projet reçu…
            <input type="file" accept=".json,.iolist.json" hidden onChange={onImportFile} />
          </Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 0 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ minWidth: 220 }}>Nom</TableCell>
              <TableCell>Créé le</TableCell>
              <TableCell>Statut</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.map((p) => {
              const isActive = p.id === activeId;
              const archived = !!p.archivedAt;
              return (
                <TableRow key={p.id} hover sx={{ opacity: archived ? 0.65 : 1, bgcolor: isActive ? "action.selected" : undefined }}>
                  <TableCell>
                    <TextField size="small" variant="standard" value={names[p.id] ?? ""}
                      onChange={(e) => setNames((m) => ({ ...m, [p.id]: e.target.value }))}
                      onBlur={() => rename(p)} sx={{ minWidth: 200 }} />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap", fontSize: 13 }}>{fmt(p.createdAt)}</TableCell>
                  <TableCell>
                    {isActive ? <Chip size="small" color="primary" label="Actif" />
                      : archived ? <Chip size="small" label="Archivé" />
                      : <Chip size="small" variant="outlined" label="—" />}
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end", flexWrap: "wrap" }}>
                      {!isActive && !archived && <Button size="small" variant="outlined" onClick={() => activate(p.id)}>Activer</Button>}
                      <Button size="small" color="inherit" onClick={() => exportProject(p)} title="Télécharger un fichier projet à envoyer">💾 Exporter</Button>
                      {archived
                        ? <Button size="small" color="inherit" onClick={() => unarchive(p)}>Désarchiver</Button>
                        : <Button size="small" color="inherit" onClick={() => archive(p)} title="Écrire l'archive dans le dossier choisi">📦 Archiver</Button>}
                      <Button size="small" color="error" disabled={isActive} onClick={() => remove(p)} title={isActive ? "Activez un autre projet d'abord" : ""}>Supprimer</Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
        Le <b>catalogue de cartes</b> est partagé entre tous les projets. Les <b>racks</b>, <b>signaux E/S</b> et <b>logs</b> sont propres à chaque projet.
        <b> Exporter</b> télécharge un fichier projet (pour l&apos;envoyer) ; <b>Archiver</b> l&apos;écrit dans le dossier d&apos;archivage ; <b>Ouvrir un projet reçu</b> importe un fichier <code>.iolist.json</code>.
      </Typography>
    </>
  );
}
