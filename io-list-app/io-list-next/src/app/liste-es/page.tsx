"use client";
import * as React from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import DeleteIcon from "@mui/icons-material/Delete";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { API } from "@/lib/apiClient";
import type { Carte, Signal } from "@/lib/domain";
import { TYPES_ES, TYPE_LABELS } from "@/lib/constants";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";
import * as XLSX from "xlsx";
import { parseEplanRows, type ImportedSignal } from "@/lib/eplanImport";

const EMPTY = { adresse: "", tag: "", description: "", type: "TOR_E", localisation: "", rack: "0", slot: "0", voie: "0", reserve: false };

export default function ListeEsPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [signaux, setSignaux] = React.useState<Signal[]>([]);
  const [cartes, setCartes] = React.useState<Carte[]>([]);
  const [fType, setFType] = React.useState("Tous");
  const [fReserve, setFReserve] = React.useState("Tous");
  const [search, setSearch] = React.useState("");
  const [form, setForm] = React.useState({ ...EMPTY });
  const [importRows, setImportRows] = React.useState<ImportedSignal[] | null>(null);
  const [importMode, setImportMode] = React.useState("append");
  const [importName, setImportName] = React.useState("");

  const load = React.useCallback(async () => {
    const [s, c] = await Promise.all([API.getSignaux(), API.getCatalogue()]);
    setSignaux(s); setCartes(c);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const stats: Record<string, { used: number; reserve: number }> = {};
  TYPES_ES.forEach((t) => (stats[t] = { used: 0, reserve: 0 }));
  signaux.forEach((s) => { if (stats[s.type]) { if (s.reserve) stats[s.type].reserve++; else stats[s.type].used++; } });

  const liste = signaux.filter((s) =>
    (fType === "Tous" || s.type === fType) &&
    (fReserve === "Tous" || (fReserve === "Oui" ? s.reserve : !s.reserve)) &&
    (!search || (s.tag || "").toLowerCase().includes(search.toLowerCase()) || (s.description || "").toLowerCase().includes(search.toLowerCase()))
  );

  const setF = (k: string, v: string | boolean) => setForm((p) => ({ ...p, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await API.addSignal(form as unknown as Partial<Signal>);
    toast("Signal ajouté", "success");
    setForm({ ...EMPTY });
    load();
  };

  const supprimer = async (id: string) => {
    if (!(await confirm("Supprimer ce signal ?"))) return;
    await API.deleteSignal(id);
    load();
  };

  const clearAll = async () => {
    if (!(await confirm("Vider toute la liste E/S ?"))) return;
    await API.clearSignaux();
    toast("Liste vidée", "warning");
    load();
  };

  const exportCsv = () => {
    const headers = ["tag", "description", "type", "localisation", "rack", "slot", "voie", "adresse", "reserve", "commentaire"];
    const csv = [headers.join(";")]
      .concat(signaux.map((s) => headers.map((h) => `"${String((s as unknown as Record<string, unknown>)[h] ?? "")}"`).join(";")))
      .join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "liste_es.csv";
    a.click();
  };

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false, defval: "" });
      const parsed = parseEplanRows(rows);
      if (!parsed.length) { toast("Aucune ligne E/S détectée dans le fichier", "error"); return; }
      setImportRows(parsed);
      setImportName(file.name);
    } catch {
      toast("Impossible de lire le fichier", "error");
    } finally {
      e.target.value = "";
    }
  };

  const confirmImport = async () => {
    if (!importRows) return;
    const r = await API.importSignaux({ signaux: importRows, mode: importMode });
    toast(`${r.imported} signal/aux importé(s)`, "success");
    setImportRows(null);
    setImportName("");
    load();
  };

  const importStats = importRows
    ? TYPES_ES.map((t) => ({ t, n: importRows.filter((s) => s.type === t).length })).filter((x) => x.n > 0)
    : [];

  const columns: GridColDef<Signal>[] = [
    { field: "adresse", headerName: "Adresse", width: 110 },
    { field: "tag", headerName: "Tag", width: 130 },
    { field: "description", headerName: "Description", flex: 1, minWidth: 180 },
    { field: "type", headerName: "Type", width: 130, valueGetter: (v) => TYPE_LABELS[v as string] || v },
    { field: "localisation", headerName: "Localisation", width: 120 },
    { field: "rsv", headerName: "R/S/V", width: 90, valueGetter: (_v, row) => `${row.rack}/${row.slot}/${row.voie}` },
    { field: "carte", headerName: "Carte", width: 150, valueGetter: (_v, row) => cartes.find((c) => c.id === row.carte_id)?.reference || "—" },
    { field: "reserve", headerName: "R", width: 50, renderCell: (p) => (p.row.reserve ? "✅" : "") },
    { field: "actions", headerName: "", width: 60, sortable: false, filterable: false,
      renderCell: (p) => <IconButton size="small" color="error" onClick={() => supprimer(p.row.id)}><DeleteIcon fontSize="small" /></IconButton> },
  ];

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>📋 Liste des Entrées / Sorties</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>📊 Compteurs</Typography>
        <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
          {TYPES_ES.map((t) => (
            <Paper key={t} variant="outlined" sx={{ p: 2, flex: 1, minWidth: 140 }}>
              <Typography variant="caption" color="text.secondary">{TYPE_LABELS[t]}</Typography>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>{stats[t].used}</Typography>
              <Typography variant="caption" color="success.main">+{stats[t].reserve} réserve(s)</Typography>
            </Paper>
          ))}
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>Signaux ({liste.length} / {signaux.length})</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}>
          <TextField select label="Type" size="small" value={fType} onChange={(e) => setFType(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="Tous">Tous</MenuItem>
            {TYPES_ES.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t]}</MenuItem>)}
          </TextField>
          <TextField select label="Réserve" size="small" value={fReserve} onChange={(e) => setFReserve(e.target.value)} sx={{ minWidth: 120 }}>
            {["Tous", "Oui", "Non"].map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
          <TextField label="Recherche" size="small" placeholder="tag ou description" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
        </Stack>
        <Box sx={{ width: "100%" }}>
          <DataGrid rows={liste} columns={columns} density="compact"
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            pageSizeOptions={[10, 25, 50, 100]} disableRowSelectionOnClick
            sx={{ "& .MuiDataGrid-cell": { fontSize: 13 } }} />
        </Box>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }} component="form" onSubmit={submit}>
        <Typography variant="h2" gutterBottom>➕ Ajouter un signal</Typography>
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField label="Adresse" size="small" value={form.adresse} onChange={(e) => setF("adresse", e.target.value)} />
            <TextField label="Tag *" size="small" required value={form.tag} onChange={(e) => setF("tag", e.target.value)} />
            <TextField label="Description" size="small" value={form.description} onChange={(e) => setF("description", e.target.value)} sx={{ flex: 1 }} />
            <TextField select label="Type *" size="small" value={form.type} onChange={(e) => setF("type", e.target.value)} sx={{ minWidth: 150 }}>
              {TYPES_ES.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t]}</MenuItem>)}
            </TextField>
            <TextField label="Localisation" size="small" value={form.localisation} onChange={(e) => setF("localisation", e.target.value)} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField label="Rack" size="small" type="number" value={form.rack} onChange={(e) => setF("rack", e.target.value)} />
            <TextField label="Slot" size="small" type="number" value={form.slot} onChange={(e) => setF("slot", e.target.value)} />
            <TextField label="Voie" size="small" type="number" value={form.voie} onChange={(e) => setF("voie", e.target.value)} />
            <FormControlLabel control={<Checkbox checked={form.reserve} onChange={(e) => setF("reserve", e.target.checked)} />} label="Réserve" />
          </Stack>
          <Box><Button type="submit" variant="contained" color="success">✅ Ajouter</Button></Box>
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>📥 Importer une liste E/S brute</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Fichier EPLAN / brut (.xlsx ou .csv), sans en-tête, colonnes : module · voie · adresse · groupe · description · repère.
          Le type est déduit de l&apos;adresse (I → DI, Q → DO, IW → AI, QW → AO).
        </Typography>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="outlined" component="label">
            Choisir un fichier
            <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={onImportFile} />
          </Button>
          {importName && <Typography variant="body2">{importName}</Typography>}
        </Stack>
        {importRows && (
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap", mt: 2 }}>
            <b>{importRows.length} signal(aux) détecté(s)</b>
            <Typography variant="body2" color="text.secondary">
              {importStats.map((x) => `${TYPE_LABELS[x.t]} ${x.n}`).join("  ·  ")}
            </Typography>
            <TextField select size="small" label="Mode" value={importMode} onChange={(e) => setImportMode(e.target.value)} sx={{ minWidth: 220 }}>
              <MenuItem value="append">Ajouter à la liste existante</MenuItem>
              <MenuItem value="replace">Remplacer toute la liste</MenuItem>
            </TextField>
            <Button variant="contained" color="success" onClick={confirmImport}>✅ Confirmer l&apos;import</Button>
            <Button color="inherit" onClick={() => { setImportRows(null); setImportName(""); }}>Annuler</Button>
          </Stack>
        )}
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Stack direction="row" spacing={2}>
          <Button variant="outlined" onClick={exportCsv}>📥 Exporter Excel (CSV)</Button>
          <Button variant="contained" color="error" onClick={clearAll}>⚠️ Vider la liste</Button>
        </Stack>
      </Paper>
    </Container>
  );
}
