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
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import ExtensionIcon from "@mui/icons-material/Extension";
import Badge from "@mui/material/Badge";
import Tooltip from "@mui/material/Tooltip";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { API } from "@/lib/apiClient";
import type { Carte, ProduitAssocie } from "@/lib/domain";
import ProduitsAssociesDialog from "@/components/catalogue/ProduitsAssociesDialog";
import EditCarteDialog from "@/components/catalogue/EditCarteDialog";
import { exportFilename } from "@/lib/projectName";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import * as XLSX from "xlsx";
import { MARQUES, FAMILLES, TYPES_CARTES, TYPE_LABELS, acceptsAssocies } from "@/lib/constants";
import { extractionRowToCard } from "@/lib/catalogueImport";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

const EMPTY_FORM = {
  marque: "Siemens", famille: "S7-1500", reference: "", code_article: "",
  type: "TOR_E", nb_voies: "16", tension: "", description: "",
  es_integrees_tor_e: "0", es_integrees_tor_s: "0", es_integrees_ana_e: "0",
  es_integrees_ana_s: "0", adresse_ip: "",
};

export default function CataloguePage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [cartes, setCartes] = React.useState<Carte[]>([]);
  const [fMarque, setFMarque] = React.useState("Toutes");
  const [fType, setFType] = React.useState("Tous");
  const [fFamille, setFFamille] = React.useState("Toutes");
  const [form, setForm] = React.useState({ ...EMPTY_FORM });
  const [csvRows, setCsvRows] = React.useState<Record<string, string>[] | null>(null);
  const [csvMode, setCsvMode] = React.useState("append");
  const [extractCards, setExtractCards] = React.useState<Partial<Carte>[] | null>(null);
  const [extractName, setExtractName] = React.useState("");
  const [withAccessories, setWithAccessories] = React.useState(false);
  const [assocCarte, setAssocCarte] = React.useState<Carte | null>(null);
  const [editCarte, setEditCarte] = React.useState<Carte | null>(null);

  const load = React.useCallback(async () => setCartes(await API.getCatalogue()), []);
  React.useEffect(() => { load(); }, [load]);

  const famillesDispo = fMarque === "Toutes" ? [...new Set(Object.values(FAMILLES).flat())] : FAMILLES[fMarque] || [];

  const liste = cartes.filter((c) =>
    (fMarque === "Toutes" || c.marque === fMarque) &&
    (fType === "Tous" || c.type === fType) &&
    (fFamille === "Toutes" || c.famille === fFamille)
  );

  const supprimer = async (id: string) => {
    if (!(await confirm("Supprimer cette carte ?"))) return;
    await API.deleteCarte(id);
    toast("Carte supprimée", "warning");
    load();
  };

  // Doublons = même référence + code article.
  const dupCount = React.useMemo(() => {
    const norm = (s?: string) => (s || "").trim().toLowerCase();
    const seen = new Set<string>();
    let d = 0;
    for (const c of cartes) {
      if (!norm(c.reference)) continue;
      const k = `${norm(c.reference)}||${norm(c.code_article)}`;
      if (seen.has(k)) d++; else seen.add(k);
    }
    return d;
  }, [cartes]);

  const dedupe = async () => {
    if (!dupCount) { toast("Aucun doublon dans le catalogue", "info"); return; }
    if (!(await confirm(`Supprimer ${dupCount} doublon(s) du catalogue ? Les cartes utilisées dans les projets seront redirigées vers l'exemplaire conservé.`, "Nettoyer les doublons"))) return;
    const r = await API.dedupeCatalogue();
    toast(`${r.removed} doublon(s) supprimé(s)${r.remapped ? ` · ${r.remapped} référence(s) réaffectée(s)` : ""}`, "success");
    load();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await API.addCarte(form as unknown as Partial<Carte>);
    toast("Carte ajoutée", "success");
    setForm({ ...EMPTY_FORM, marque: form.marque, famille: form.famille });
    load();
  };

  const setF = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const exportCsv = async () => {
    if (!cartes.length) return;
    const headers = Object.keys(cartes[0]).filter((k) => k !== "id");
    const csv = [headers.join(";")]
      .concat(cartes.map((c) => headers.map((h) => `"${String((c as unknown as Record<string, unknown>)[h] ?? "").replace(/"/g, '""')}"`).join(";")))
      .join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = await exportFilename("catalogue", "csv");
    a.click();
  };

  const onCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) { toast("Fichier vide", "error"); return; }
    const headers = lines[0].split(";").map((h) => h.trim().toLowerCase().replace(/"/g, ""));
    const rows = lines.slice(1).map((l) => {
      const vals = l.split(";").map((v) => v.replace(/^"|"$/g, "").replace(/""/g, '"'));
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => (obj[h] = vals[i] || ""));
      return obj;
    }).filter((r) => (TYPES_CARTES as readonly string[]).includes((r.type || "").toUpperCase()));
    setCsvRows(rows);
  };

  const confirmImport = async () => {
    if (!csvRows) return;
    const r = await API.importCartes({ cartes: csvRows as unknown as Partial<Carte>[], mode: csvMode });
    toast(`${r.imported} carte(s) importée(s)`, "success");
    setCsvRows(null);
    load();
  };

  // ── Import d'une extraction articles (.xlsx) Schneider/WAGO ──
  const onExtractionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const out: Partial<Carte>[] = [];
      for (const sheet of wb.SheetNames) {
        const marque = /wago/i.test(sheet) ? "Wago" : /schneider/i.test(sheet) ? "Schneider" : sheet;
        const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, blankrows: false, defval: "" });
        for (let i = 1; i < rows.length; i++) {
          const c = extractionRowToCard(rows[i], marque);
          if (c) out.push(c);
        }
      }
      if (!out.length) { toast("Aucune carte détectée dans le fichier", "error"); return; }
      setExtractCards(out);
      setExtractName(file.name);
    } catch {
      toast("Impossible de lire le fichier", "error");
    }
  };

  const extractToImport = React.useMemo(() => {
    if (!extractCards) return [];
    const existing = new Set(cartes.map((c) => c.code_article).filter(Boolean));
    return extractCards
      .filter((c) => withAccessories || c.type) // sans type = accessoire
      .filter((c) => !c.code_article || !existing.has(c.code_article));
  }, [extractCards, cartes, withAccessories]);

  const confirmExtraction = async () => {
    if (!extractToImport.length) return;
    const r = await API.importCartes({ cartes: extractToImport, mode: "append" });
    toast(`${r.imported} carte(s) ajoutée(s) au catalogue`, "success");
    setExtractCards(null); setExtractName("");
    load();
  };

  const columns: GridColDef<Carte>[] = [
    { field: "marque", headerName: "Marque", width: 110 },
    { field: "famille", headerName: "Famille", width: 120 },
    { field: "reference", headerName: "Référence", width: 170 },
    { field: "code_article", headerName: "Code Article", width: 120 },
    { field: "type", headerName: "Type", width: 140, valueGetter: (v) => TYPE_LABELS[v as string] || v },
    { field: "nb_voies", headerName: "Voies", width: 80, type: "number" },
    { field: "tension", headerName: "Tension", width: 90 },
    { field: "description", headerName: "Description", flex: 1, minWidth: 200 },
    {
      field: "produits_associes", headerName: "Produits associés", width: 130, sortable: false, filterable: false,
      renderCell: (p) => {
        if (!acceptsAssocies(p.row)) return null;
        const n = p.row.produits_associes?.length || 0;
        return (
          <Tooltip title={n ? `${n} produit(s) associé(s) — cliquer pour gérer` : "Ajouter des produits associés (embases, accessoires…)"}>
            <IconButton size="small" color={n ? "primary" : "default"} onClick={() => setAssocCarte(p.row)}>
              <Badge badgeContent={n} color="primary"><ExtensionIcon fontSize="small" /></Badge>
            </IconButton>
          </Tooltip>
        );
      },
    },
    {
      field: "actions", headerName: "", width: 96, sortable: false, filterable: false,
      renderCell: (p) => (
        <>
          <Tooltip title="Modifier la carte">
            <IconButton size="small" onClick={() => setEditCarte(p.row)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Supprimer la carte">
            <IconButton size="small" color="error" onClick={() => supprimer(p.row.id)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </>
      ),
    },
  ];

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🗂️ Catalogue des cartes E/S</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>Filtres</Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
          <TextField select label="Marque" size="small" value={fMarque}
            onChange={(e) => { setFMarque(e.target.value); setFFamille("Toutes"); }} sx={{ minWidth: 150 }}>
            <MenuItem value="Toutes">Toutes</MenuItem>
            {MARQUES.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
          </TextField>
          <TextField select label="Type" size="small" value={fType}
            onChange={(e) => setFType(e.target.value)} sx={{ minWidth: 170 }}>
            <MenuItem value="Tous">Tous</MenuItem>
            {TYPES_CARTES.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t]}</MenuItem>)}
          </TextField>
          <TextField select label="Famille" size="small" value={fFamille}
            onChange={(e) => setFFamille(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="Toutes">Toutes</MenuItem>
            {famillesDispo.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
          </TextField>
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", mb: 1, flexWrap: "wrap" }}>
          <Typography variant="h2" sx={{ flex: 1 }}>Cartes ({liste.length})</Typography>
          {dupCount > 0 && (
            <Typography variant="body2" sx={{ color: "warning.main" }}>⚠️ {dupCount} doublon(s)</Typography>
          )}
          <Button variant="outlined" color="warning" size="small" onClick={dedupe} disabled={!dupCount}>
            🧹 Nettoyer les doublons{dupCount ? ` (${dupCount})` : ""}
          </Button>
        </Stack>
        <Box sx={{ width: "100%" }}>
          <DataGrid
            rows={liste}
            columns={columns}
            density="compact"
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            pageSizeOptions={[10, 25, 50, 100]}
            disableRowSelectionOnClick
            sx={{ "& .MuiDataGrid-cell": { fontSize: 13 } }}
          />
        </Box>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }} component="form" onSubmit={submit}>
        <Typography variant="h2" gutterBottom>➕ Ajouter une carte</Typography>
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField select label="Marque *" size="small" value={form.marque}
              onChange={(e) => { setF("marque", e.target.value); setF("famille", (FAMILLES[e.target.value] || [])[0] || ""); }} sx={{ minWidth: 130 }}>
              {MARQUES.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
            </TextField>
            <TextField select label="Famille *" size="small" value={form.famille}
              onChange={(e) => setF("famille", e.target.value)} sx={{ minWidth: 130 }}>
              {(FAMILLES[form.marque] || []).map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
            </TextField>
            <TextField label="Référence *" size="small" required value={form.reference} onChange={(e) => setF("reference", e.target.value)} />
            <TextField label="Code Article" size="small" value={form.code_article} onChange={(e) => setF("code_article", e.target.value)} />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField select label="Type *" size="small" value={form.type}
              onChange={(e) => setF("type", e.target.value)} sx={{ minWidth: 170 }}>
              {TYPES_CARTES.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t]}</MenuItem>)}
            </TextField>
            <TextField label={form.type === "HMI" ? "Cartes réseau" : "Voies"} size="small" type="number" value={form.nb_voies} onChange={(e) => setF("nb_voies", e.target.value)} />
            <TextField label="Tension" size="small" value={form.tension} onChange={(e) => setF("tension", e.target.value)} />
          </Stack>
          <TextField label="Description" size="small" multiline rows={2} value={form.description} onChange={(e) => setF("description", e.target.value)} />

          {form.type === "CPU" && (
            <Box sx={{ p: 2, bgcolor: "#f0f4f8", borderRadius: 1 }}>
              <Typography variant="subtitle2" gutterBottom>🎛️ E/S intégrées CPU</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="TOR_E" size="small" type="number" value={form.es_integrees_tor_e} onChange={(e) => setF("es_integrees_tor_e", e.target.value)} />
                <TextField label="TOR_S" size="small" type="number" value={form.es_integrees_tor_s} onChange={(e) => setF("es_integrees_tor_s", e.target.value)} />
                <TextField label="ANA_E" size="small" type="number" value={form.es_integrees_ana_e} onChange={(e) => setF("es_integrees_ana_e", e.target.value)} />
                <TextField label="ANA_S" size="small" type="number" value={form.es_integrees_ana_s} onChange={(e) => setF("es_integrees_ana_s", e.target.value)} />
                <TextField label="Adresse IP" size="small" value={form.adresse_ip} onChange={(e) => setF("adresse_ip", e.target.value)} />
              </Stack>
            </Box>
          )}
          <Box><Button type="submit" variant="contained" color="success">✅ Ajouter</Button></Box>
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>📥 Importer une extraction articles (.xlsx)</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Fichier d&apos;extraction (feuilles par marque, colonnes : Code-Article · N° fabricant · Description · Actif).
          Le type et le nombre de voies sont déduits de la description ; les doublons (code article déjà présent) sont ignorés.
        </Typography>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="outlined" component="label">
            Choisir une extraction
            <input type="file" accept=".xlsx,.xls" hidden onChange={onExtractionFile} />
          </Button>
          {extractName && <Typography variant="body2">{extractName}</Typography>}
        </Stack>
        {extractCards && (
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap", mt: 2 }}>
            <b>{extractToImport.length} carte(s) à ajouter</b>
            <Typography variant="body2" color="text.secondary">
              ({extractCards.length} lues, {extractCards.filter((c) => !c.type).length} accessoires sans type)
            </Typography>
            <FormControlLabel control={<Checkbox checked={withAccessories} onChange={(e) => setWithAccessories(e.target.checked)} />} label="Inclure les accessoires (sans type E/S)" />
            <Button variant="contained" color="success" onClick={confirmExtraction} disabled={!extractToImport.length}>✅ Ajouter au catalogue</Button>
            <Button color="inherit" onClick={() => { setExtractCards(null); setExtractName(""); }}>Annuler</Button>
          </Stack>
        )}
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>📤 Importer / Exporter CSV</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Séparateur <code>;</code> — colonnes : marque, famille, reference, code_article, type, nb_voies, tension, description, es_integrees_*, adresse_ip
        </Typography>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="outlined" component="label">
            Choisir un CSV
            <input type="file" accept=".csv" hidden onChange={onCsvFile} />
          </Button>
          <Button variant="outlined" onClick={exportCsv}>📥 Exporter CSV</Button>
        </Stack>
        {csvRows && (
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", mt: 2 }}>
            <b>{csvRows.length} carte(s) détectée(s)</b>
            <TextField select size="small" label="Mode" value={csvMode} onChange={(e) => setCsvMode(e.target.value)} sx={{ minWidth: 200 }}>
              <MenuItem value="append">Ajouter aux existantes</MenuItem>
              <MenuItem value="replace">Remplacer tout</MenuItem>
            </TextField>
            <Button variant="contained" color="success" onClick={confirmImport}>✅ Confirmer</Button>
          </Stack>
        )}
      </Paper>

      {assocCarte && (
        <ProduitsAssociesDialog
          carte={assocCarte}
          catalogue={cartes}
          onClose={() => setAssocCarte(null)}
          onSaved={(produits: ProduitAssocie[]) => {
            setCartes((prev) => prev.map((c) => c.id === assocCarte.id ? { ...c, produits_associes: produits } : c));
          }}
        />
      )}

      {editCarte && (
        <EditCarteDialog
          carte={editCarte}
          onClose={() => setEditCarte(null)}
          onSaved={load}
        />
      )}
    </Container>
  );
}
