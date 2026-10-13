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
import type { Carte, Rack, Signal } from "@/lib/domain";
import { TYPES_ES, TYPE_LABELS } from "@/lib/constants";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";
import * as XLSX from "xlsx";
import { parseEplanRows, parseIoList, mapImportedByAddress, type ImportedSignal } from "@/lib/eplanImport";
import { normalizeAdresse } from "@/lib/addressing";
import { exportFilename } from "@/lib/projectName";

const EMPTY = { adresse: "", tag: "", description: "", type: "TOR_E", localisation: "", rack: "0", slot: "0", voie: "0", reserve: false };

export default function ListeEsPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [signaux, setSignaux] = React.useState<Signal[]>([]);
  const [cartes, setCartes] = React.useState<Carte[]>([]);
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [fType, setFType] = React.useState("Tous");
  const [fReserve, setFReserve] = React.useState("Tous");
  const [fConflict, setFConflict] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [form, setForm] = React.useState({ ...EMPTY });
  const [rawImport, setRawImport] = React.useState<ImportedSignal[] | null>(null);
  const [ioSheets, setIoSheets] = React.useState<{ name: string; signaux: ImportedSignal[] }[] | null>(null);
  const [sheetAutomate, setSheetAutomate] = React.useState<Record<string, string>>({}); // feuille → automate cible
  const [importAutomate, setImportAutomate] = React.useState("");
  const [importMode, setImportMode] = React.useState("append");
  const [importName, setImportName] = React.useState("");

  const load = React.useCallback(async () => {
    const [s, c, r] = await Promise.all([API.getSignaux(), API.getCatalogue(), API.getRacks()]);
    setSignaux(s); setCartes(c); setRacks(r);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const automates = React.useMemo(() => racks.filter((r) => r.type === "principal"), [racks]);
  React.useEffect(() => {
    if (!importAutomate && automates.length) setImportAutomate(automates[0].id);
  }, [automates, importAutomate]);

  // Par défaut : chaque feuille IO List → un automate distinct (dans l'ordre). Initialisé une seule
  // fois par feuille (clé absente) pour éviter toute boucle de rendu.
  React.useEffect(() => {
    if (!ioSheets) return;
    setSheetAutomate((prev) => {
      let changed = false;
      const next = { ...prev };
      ioSheets.forEach((s, i) => { if (!(s.name in next)) { next[s.name] = automates[i]?.id || automates[0]?.id || ""; changed = true; } });
      return changed ? next : prev;
    });
  }, [ioSheets, automates]);

  // Rattachement des signaux importés au bon module d'après l'adresse.
  // IO List : chaque feuille est mappée dans le périmètre de son automate (pas de collision d'adresses).
  const mapping = React.useMemo(() => {
    if (ioSheets) {
      const bySheet = ioSheets.map((s) => ({ name: s.name, count: s.signaux.length, ...mapImportedByAddress(s.signaux, racks, cartes, sheetAutomate[s.name] || undefined) }));
      return {
        signaux: bySheet.flatMap((b) => b.signaux),
        mapped: bySheet.reduce((n, b) => n + b.mapped, 0),
        unmapped: bySheet.reduce((n, b) => n + b.unmapped, 0),
        bySheet,
      };
    }
    return rawImport ? { ...mapImportedByAddress(rawImport, racks, cartes, importAutomate || undefined), bySheet: null } : null;
  }, [ioSheets, sheetAutomate, rawImport, racks, cartes, importAutomate]);

  const stats: Record<string, { used: number; reserve: number }> = {};
  TYPES_ES.forEach((t) => (stats[t] = { used: 0, reserve: 0 }));
  signaux.forEach((s) => { if (stats[s.type]) { if (s.reserve) stats[s.type].reserve++; else stats[s.type].used++; } });

  // Informations PLC : chaque PLC (automate principal) a sa station principale en rack relatif 0,
  // ses extensions en racks relatifs 1, 2, … (la numérotation interne reste globale et unique).
  const plcInfo = React.useMemo(() => {
    const principals = racks.filter((r) => r.type === "principal").slice().sort((a, b) => a.numero - b.numero);
    const label = new Map<string, string>();       // principalId -> "PLC1"
    const plcOfRack = new Map<number, string>();    // numéro global -> principalId
    const relOfRack = new Map<number, number>();    // numéro global -> rack relatif au PLC
    const racksOfPlc = new Map<string, number[]>(); // principalId -> [numéros globaux ordonnés]
    principals.forEach((p, i) => {
      label.set(p.id, `PLC${i + 1}`);
      const exts = racks.filter((r) => r.type === "extension" && r.automate_id === p.id).slice().sort((a, b) => a.numero - b.numero);
      const nums = [p, ...exts].map((r) => r.numero);
      racksOfPlc.set(p.id, nums);
      nums.forEach((n, idx) => { plcOfRack.set(n, p.id); relOfRack.set(n, idx); });
    });
    return { principals, label, plcOfRack, relOfRack, racksOfPlc };
  }, [racks]);

  const plcIdOf = React.useCallback((rack: number) => plcInfo.plcOfRack.get(rack) ?? plcInfo.principals[0]?.id ?? "", [plcInfo]);

  // Conflits : deux signaux qui viseraient le même canal.
  //  - signaux placés (avec carte) : même rack/slot/voie
  //  - signaux d'un même PLC : même adresse (ex. doublons d'import). Les adresses identiques
  //    sur des PLC DIFFÉRENTS ne sont pas en conflit (espaces d'adresses séparés).
  const conflictIds = React.useMemo(() => {
    const byPos: Record<string, string[]> = {};
    const byAddr: Record<string, string[]> = {};
    for (const s of signaux) {
      if (s.carte_id) {
        const k = `${s.rack}:${s.slot}:${s.voie}`;
        (byPos[k] ??= []).push(s.id);
      }
      const a = normalizeAdresse(s.adresse || "");
      if (a) {
        const plc = plcInfo.plcOfRack.get(s.rack) ?? "";
        (byAddr[`${plc}::${a}`] ??= []).push(s.id);
      }
    }
    const ids = new Set<string>();
    for (const arr of Object.values(byPos)) if (arr.length > 1) arr.forEach((id) => ids.add(id));
    for (const arr of Object.values(byAddr)) if (arr.length > 1) arr.forEach((id) => ids.add(id));
    return ids;
  }, [signaux, plcInfo]);
  const isConflict = (s: Signal) => conflictIds.has(s.id);
  const nbConflicts = conflictIds.size;

  const liste = signaux.filter((s) =>
    (fType === "Tous" || s.type === fType) &&
    (fReserve === "Tous" || (fReserve === "Oui" ? s.reserve : !s.reserve)) &&
    (!fConflict || isConflict(s)) &&
    (!search || (s.tag || "").toLowerCase().includes(search.toLowerCase()) || (s.description || "").toLowerCase().includes(search.toLowerCase()))
  );

  // Édition inline de PLC / rack / slot / voie : on persiste et on recalcule la carte d'après la position.
  // La carte n'est rattachée que si l'emplacement cible porte réellement une carte E/S (jamais le CPU).
  const processRowUpdate = async (newRow: Signal) => {
    const rack = Number(newRow.rack) || 0;
    const slot = Number(newRow.slot) || 0;
    const voie = Number(newRow.voie) || 0;
    const targetSlot = racks.find((r) => r.numero === rack)?.slots[slot];
    let carte_id = "";
    if (targetSlot && !targetSlot.virtuel && targetSlot.carte_id) {
      const card = cartes.find((c) => c.id === targetSlot.carte_id);
      if (card && (TYPES_ES as readonly string[]).includes(card.type)) carte_id = targetSlot.carte_id;
    }
    const patch = { rack, slot, voie, carte_id };
    await API.updateSignal(newRow.id, patch);
    const updated = { ...newRow, ...patch };
    setSignaux((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    return updated;
  };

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

  const exportCsv = async () => {
    const headers = ["tag", "description", "type", "localisation", "rack", "slot", "voie", "adresse", "reserve", "commentaire"];
    const csv = [headers.join(";")]
      .concat(signaux.map((s) => headers.map((h) => `"${String((s as unknown as Record<string, unknown>)[h] ?? "")}"`).join(";")))
      .join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = await exportFilename("liste_es", "csv");
    a.click();
  };

  const downloadTemplate = () => {
    // Modèle au format attendu par l'import brut (colonnes A→F). La ligne d'en-tête
    // et les lignes d'exemple sont ignorées à l'import (aucune adresse I/O valide sur l'en-tête).
    const rows: (string | number)[][] = [
      ["Module (repère)", "Voie", "Adresse", "Groupe / Localisation", "Description", "Repère composant"],
      ["+A1-K5", 0, "I0.0", "Armoire A1", "Arrêt d'urgence", "-S1"],
      ["+A1-K5", 1, "I0.1", "Armoire A1", "Réarmement", "-S2"],
      ["+A1-K6", 0, "Q0.0", "Armoire A1", "Voyant marche", "-H1"],
      ["+A1-K7", 0, "IW64", "Local technique", "Sonde température", "-B1"],
      ["+A1-K8", 0, "QW80", "Local technique", "Commande vanne", "-Y1"],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 16 }, { wch: 6 }, { wch: 10 }, { wch: 22 }, { wch: 28 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Liste ES");
    XLSX.writeFile(wb, "modele_liste_es.xlsx");
    toast("Modèle téléchargé", "success");
  };

  const onImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false, defval: "" });
      // 1) Format « IO List » (modèle .xlsm : feuilles « I-O PLC… » avec en-tête Address/Item)
      const io = wb.SheetNames
        .map((n) => ({ name: n, signaux: parseIoList(XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, blankrows: false, defval: "" })) }))
        .filter((s) => s.signaux.length);
      if (io.length) {
        setIoSheets(io);
        setRawImport(io.flatMap((s) => s.signaux));
        setImportName(file.name);
        return;
      }
      // 2) Sinon : liste brute EPLAN (1re feuille, positionnel, sans en-tête)
      const parsed = parseEplanRows(rows);
      if (!parsed.length) { toast("Aucune ligne E/S détectée dans le fichier", "error"); return; }
      setIoSheets(null);
      setRawImport(parsed);
      setImportName(file.name);
    } catch {
      toast("Impossible de lire le fichier", "error");
    } finally {
      e.target.value = "";
    }
  };

  const confirmImport = async () => {
    if (!mapping) return;
    const r = await API.importSignaux({ signaux: mapping.signaux, mode: importMode });
    toast(`${r.imported} signal/aux importé(s) — ${mapping.mapped} rattaché(s)${mapping.unmapped ? `, ${mapping.unmapped} non rattaché(s)` : ""}`, "success");
    setRawImport(null);
    setIoSheets(null);
    setSheetAutomate({});
    setImportName("");
    load();
  };

  const importStats = mapping
    ? TYPES_ES.map((t) => ({ t, n: mapping.signaux.filter((s) => s.type === t).length })).filter((x) => x.n > 0)
    : [];

  const columns: GridColDef<Signal>[] = [
    { field: "adresse", headerName: "Adresse", width: 110 },
    { field: "tag", headerName: "Tag", width: 130 },
    { field: "description", headerName: "Description", flex: 1, minWidth: 180 },
    { field: "type", headerName: "Type", width: 130, valueGetter: (v) => TYPE_LABELS[v as string] || v },
    { field: "localisation", headerName: "Localisation", width: 120 },
    {
      field: "plc", headerName: "PLC", width: 80, align: "center", headerAlign: "center", sortable: true,
      valueGetter: (_v, row) => plcInfo.label.get(plcIdOf(row.rack)) ?? "—",
      cellClassName: (p) => (isConflict(p.row) ? "cellConflict" : ""),
    },
    {
      // Rack RELATIF au PLC (affichage) : 0 = station principale, 1+ = extensions.
      field: "rack", headerName: "Rack", type: "number", width: 64, align: "center", headerAlign: "center",
      valueGetter: (_v, row) => plcInfo.relOfRack.get(row.rack) ?? 0,
      cellClassName: (p) => (isConflict(p.row) ? "cellConflict" : ""),
    },
    { field: "slot", headerName: "Slot", type: "number", width: 64, editable: true, align: "center", headerAlign: "center", cellClassName: (p) => (isConflict(p.row) ? "cellConflict" : "") },
    { field: "voie", headerName: "Voie", type: "number", width: 64, editable: true, align: "center", headerAlign: "center", cellClassName: (p) => (isConflict(p.row) ? "cellConflict" : "") },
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
        <Stack direction="row" spacing={2} sx={{ alignItems: "baseline", flexWrap: "wrap" }}>
          <Typography variant="h2" gutterBottom>Signaux ({liste.length} / {signaux.length})</Typography>
          {nbConflicts > 0 && (
            <Typography variant="body2" sx={{ color: "error.main", fontWeight: 600 }}>
              ⚠️ {nbConflicts} signal(aux) en conflit (même canal, ou même adresse au sein d&apos;un automate)
            </Typography>
          )}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          Colonnes <b>PLC</b> et <b>Rack</b> (0 = station principale, 1+ = extensions) relatives à chaque PLC.
          Double-cliquez une cellule <b>Slot / Voie</b> pour la modifier.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 2 }}>
          <TextField select label="Type" size="small" value={fType} onChange={(e) => setFType(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="Tous">Tous</MenuItem>
            {TYPES_ES.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t]}</MenuItem>)}
          </TextField>
          <TextField select label="Réserve" size="small" value={fReserve} onChange={(e) => setFReserve(e.target.value)} sx={{ minWidth: 120 }}>
            {["Tous", "Oui", "Non"].map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
          <FormControlLabel
            control={<Checkbox size="small" checked={fConflict} onChange={(e) => setFConflict(e.target.checked)} />}
            label={`Conflits seulement${nbConflicts ? ` (${nbConflicts})` : ""}`}
            sx={{ whiteSpace: "nowrap", color: nbConflicts ? "error.main" : "text.secondary" }}
          />
          <TextField label="Recherche" size="small" placeholder="tag ou description" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ flex: 1 }} />
        </Stack>
        <Box sx={{ width: "100%" }}>
          <DataGrid rows={liste} columns={columns} density="compact"
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            pageSizeOptions={[10, 25, 50, 100]} disableRowSelectionOnClick
            processRowUpdate={processRowUpdate}
            onProcessRowUpdateError={() => toast("Échec de la mise à jour du signal", "error")}
            getRowClassName={(p) => (isConflict(p.row as Signal) ? "rowConflict" : "")}
            sx={{
              "& .MuiDataGrid-cell": { fontSize: 13 },
              "& .rowConflict": { bgcolor: "rgba(211,47,47,0.10)" },
              "& .rowConflict:hover": { bgcolor: "rgba(211,47,47,0.18)" },
              "& .cellConflict": { color: "error.main", fontWeight: 700 },
            }} />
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
        <Typography variant="h2" gutterBottom>📥 Importer une liste E/S</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Deux formats détectés automatiquement : <b>IO List Clauger</b> (.xlsm, feuilles « I-O PLC… » — sélection
          de la feuille/PLC à l&apos;import) ou <b>liste brute EPLAN</b> (.xlsx/.csv positionnel : module · voie ·
          adresse · groupe · description · repère). Le type vient de la colonne « Spare » (DI/DO/AI/AO, ® = réserve)
          ou de l&apos;adresse. Chaque signal est rattaché au module correspondant d&apos;après son adresse.
        </Typography>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="outlined" component="label">
            Choisir un fichier
            <input type="file" accept=".xlsm,.xlsx,.xls,.csv" hidden onChange={onImportFile} />
          </Button>
          <Button variant="text" onClick={downloadTemplate}>📄 Télécharger un modèle</Button>
          {importName && <Typography variant="body2">{importName}</Typography>}
        </Stack>
        {mapping && (
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <b>{mapping.signaux.length} signal(aux) détecté(s)</b>
              <Typography variant="body2" color="text.secondary">
                {importStats.map((x) => `${TYPE_LABELS[x.t]} ${x.n}`).join("  ·  ")}
              </Typography>
            </Stack>
            {mapping.bySheet ? (
              <Stack spacing={0.75}>
                <Typography variant="caption" color="text.secondary">Une feuille = un automate distinct :</Typography>
                {mapping.bySheet.map((b) => (
                  <Stack key={b.name} direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                    <b style={{ minWidth: 96 }}>{b.name}</b>
                    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 70 }}>{b.count} sig.</Typography>
                    <TextField select size="small" label="Automate" value={sheetAutomate[b.name] || ""} onChange={(e) => setSheetAutomate((p) => ({ ...p, [b.name]: e.target.value }))} sx={{ minWidth: 200 }}>
                      {automates.length === 0 && <MenuItem value="">(aucun automate)</MenuItem>}
                      {automates.map((a) => <MenuItem key={a.id} value={a.id}>{a.nom}</MenuItem>)}
                    </TextField>
                    <Typography variant="body2" sx={{ color: "success.main" }}>✅ {b.mapped}</Typography>
                    {b.unmapped > 0 && <Typography variant="body2" sx={{ color: "warning.main" }}>⚠️ {b.unmapped} non rattaché(s)</Typography>}
                  </Stack>
                ))}
                {automates.length === 0 && (
                  <Typography variant="body2" sx={{ color: "warning.main" }}>Aucun automate dans le projet — crée d&apos;abord la structure (HW Config) ; les signaux seront importés non rattachés.</Typography>
                )}
              </Stack>
            ) : (
              <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                {automates.length > 1 && (
                  <TextField select size="small" label="Automate cible" value={importAutomate} onChange={(e) => setImportAutomate(e.target.value)} sx={{ minWidth: 200 }}>
                    {automates.map((a) => <MenuItem key={a.id} value={a.id}>{a.nom}</MenuItem>)}
                  </TextField>
                )}
                <Typography variant="body2" sx={{ color: "success.main" }}>✅ {mapping.mapped} rattaché(s) à un module</Typography>
                {mapping.unmapped > 0 && (
                  <Typography variant="body2" sx={{ color: "warning.main" }}>⚠️ {mapping.unmapped} adresse(s) sans module correspondant</Typography>
                )}
              </Stack>
            )}
            <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <TextField select size="small" label="Mode" value={importMode} onChange={(e) => setImportMode(e.target.value)} sx={{ minWidth: 220 }}>
                <MenuItem value="append">Ajouter à la liste existante</MenuItem>
                <MenuItem value="replace">Remplacer toute la liste</MenuItem>
              </TextField>
              <Button variant="contained" color="success" onClick={confirmImport}>✅ Confirmer l&apos;import</Button>
              <Button color="inherit" onClick={() => { setRawImport(null); setIoSheets(null); setSheetAutomate({}); setImportName(""); }}>Annuler</Button>
            </Stack>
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
