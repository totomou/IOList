"use client";
import * as React from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import IconButton from "@mui/material/IconButton";
import Autocomplete from "@mui/material/Autocomplete";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import DeleteIcon from "@mui/icons-material/Delete";
import type { Carte, ProduitAssocie } from "@/lib/domain";
import { TYPE_LABELS, extractCardShort } from "@/lib/constants";
import { API } from "@/lib/apiClient";
import { useToast } from "@/components/common/ToastProvider";

interface Props {
  carte: Carte;
  catalogue: Carte[];
  onClose: () => void;
  onSaved: (produits: ProduitAssocie[]) => void;
}

// Presse-papiers partagé (copier/coller des produits associés d'une carte à l'autre).
const CLIP_KEY = "io-list:assoc-clipboard";
function readClip(): ProduitAssocie[] {
  try { const r = localStorage.getItem(CLIP_KEY); const a = r ? JSON.parse(r) : []; return Array.isArray(a) ? a : []; } catch { return []; }
}
function writeClip(list: ProduitAssocie[]) {
  try { localStorage.setItem(CLIP_KEY, JSON.stringify(list)); } catch { /* indisponible (navigation privée, etc.) */ }
}

export default function ProduitsAssociesDialog({ carte, catalogue, onClose, onSaved }: Props) {
  const { toast } = useToast();
  const [list, setList] = React.useState<ProduitAssocie[]>(() => (carte.produits_associes || []).map((p) => ({ ...p })));
  const [pick, setPick] = React.useState<Carte | string | null>(null);
  const [qty, setQty] = React.useState("1");
  const [saving, setSaving] = React.useState(false);
  const [clipCount, setClipCount] = React.useState(0);
  React.useEffect(() => { setClipCount(readClip().length); }, []);

  const copyAll = () => {
    if (!list.length) { toast("Aucun produit associé à copier", "info"); return; }
    writeClip(list);
    setClipCount(list.length);
    toast(`${list.length} produit(s) copié(s)`, "success");
  };

  const pasteAll = () => {
    const clip = readClip();
    if (!clip.length) { toast("Presse-papiers vide", "info"); return; }
    const seen = new Set(list.map((p) => `${p.code_article}||${p.reference}`));
    const additions: ProduitAssocie[] = [];
    for (const p of clip) {
      const k = `${p.code_article || ""}||${p.reference || ""}`;
      if (seen.has(k)) continue;
      seen.add(k);
      additions.push({ code_article: p.code_article || "", reference: p.reference || "", description: p.description || "", quantite: Math.max(1, Number(p.quantite) || 1) });
    }
    if (!additions.length) { toast("Produits déjà tous présents", "info"); return; }
    setList((prev) => [...prev, ...additions]);
    const skipped = clip.length - additions.length;
    toast(`${additions.length} produit(s) collé(s)${skipped ? ` · ${skipped} déjà présent(s)` : ""}`, "success");
  };

  // On ne propose pas la carte elle-même comme produit associé.
  const options = React.useMemo(() => catalogue.filter((c) => c.id !== carte.id), [catalogue, carte.id]);

  const add = () => {
    if (!pick) { toast("Choisis ou saisis un produit", "info"); return; }
    const q = Math.max(1, parseInt(qty) || 1);
    const prod: ProduitAssocie = typeof pick === "string"
      ? { code_article: "", reference: pick.trim(), description: "", quantite: q }
      : { code_article: pick.code_article || "", reference: pick.reference || "", description: pick.description || "", quantite: q };
    if (!prod.reference && !prod.code_article) { toast("Référence vide", "error"); return; }
    // Fusionne si déjà présent (même code article + référence).
    setList((prev) => {
      const i = prev.findIndex((p) => p.code_article === prod.code_article && p.reference === prod.reference);
      if (i >= 0) { const next = [...prev]; next[i] = { ...next[i], quantite: next[i].quantite + q }; return next; }
      return [...prev, prod];
    });
    setPick(null); setQty("1");
  };

  const setQ = (i: number, v: string) => setList((prev) => prev.map((p, idx) => idx === i ? { ...p, quantite: Math.max(1, parseInt(v) || 1) } : p));
  const setColor = (i: number, v: string) => setList((prev) => prev.map((p, idx) => idx === i ? { ...p, couleur: v } : p));
  const clearColor = (i: number) => setList((prev) => prev.map((p, idx) => idx === i ? { ...p, couleur: "" } : p));
  const remove = (i: number) => setList((prev) => prev.filter((_, idx) => idx !== i));

  const save = async () => {
    setSaving(true);
    try {
      await API.updateCarte(carte.id, { produits_associes: list });
      onSaved(list);
      toast("Produits associés enregistrés", "success");
      onClose();
    } catch {
      toast("Échec de l'enregistrement", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        🔧 Produits associés
        <Typography variant="body2" color="text.secondary">
          {carte.reference} · {TYPE_LABELS[carte.type] || carte.type}
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Déclare ici les produits associés possibles (embases d&apos;une carte E/S, accessoires d&apos;un CPU ou d&apos;une tête
          de station…). Dans <b>HW Config</b>, chaque carte posée retient ses produits (une <b>embase unique</b> pour une carte
          E/S, <b>plusieurs</b> pour un CPU) ; ils sont <b>reportés automatiquement au panier</b> — <code>quantité</code>
          exemplaires par carte posée.
        </Typography>

        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center", mb: 2 }}>
          <Autocomplete
            freeSolo
            sx={{ flex: 1, minWidth: 280 }}
            options={options}
            value={pick}
            onChange={(_e, v) => setPick(v)}
            onInputChange={(_e, v, reason) => { if (reason === "input") setPick(v); }}
            getOptionKey={(c) => (typeof c === "string" ? c : c.id)}
            getOptionLabel={(c) => typeof c === "string" ? c : `${c.reference}${c.code_article ? ` (${c.code_article})` : ""} — ${extractCardShort(c.description) || c.description}`}
            isOptionEqualToValue={(o, v) => typeof o !== "string" && typeof v !== "string" && o.id === v.id}
            renderInput={(params) => <TextField {...params} size="small" label="Produit du catalogue (ou référence libre)" />}
          />
          <TextField size="small" label="Qté / carte" type="number" value={qty} onChange={(e) => setQty(e.target.value)} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 1 } }} />
          <Button variant="contained" onClick={add}>➕ Ajouter</Button>
        </Stack>

        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end", mb: 1 }}>
          <Button size="small" onClick={copyAll} disabled={!list.length}>📋 Copier{list.length ? ` (${list.length})` : ""}</Button>
          <Button size="small" onClick={pasteAll} disabled={!clipCount}>📥 Coller{clipCount ? ` (${clipCount})` : ""}</Button>
        </Stack>

        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Référence</TableCell>
              <TableCell>Code article</TableCell>
              <TableCell>Description</TableCell>
              <TableCell sx={{ width: 90 }}>Qté / carte</TableCell>
              <TableCell sx={{ width: 110 }}>Couleur</TableCell>
              <TableCell sx={{ width: 48 }}></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {list.length === 0 && (
              <TableRow><TableCell colSpan={6} sx={{ textAlign: "center", color: "text.secondary", py: 3 }}>Aucun produit associé.</TableCell></TableRow>
            )}
            {list.map((p, i) => (
              <TableRow key={`${p.code_article}||${p.reference}||${i}`} hover>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{p.reference}</TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{p.code_article}</TableCell>
                <TableCell sx={{ fontSize: 13 }}>{extractCardShort(p.description) || p.description}</TableCell>
                <TableCell>
                  <TextField size="small" variant="standard" type="number" value={p.quantite}
                    onChange={(e) => setQ(i, e.target.value)} sx={{ width: 70 }} slotProps={{ htmlInput: { min: 1 } }} />
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                    <input type="color" value={p.couleur || "#ffffff"} title="Couleur de fond dans l'arbre HW Config"
                      onChange={(e) => setColor(i, e.target.value)}
                      style={{ width: 30, height: 26, border: "1px solid #ccc", borderRadius: 4, padding: 0, cursor: "pointer" }} />
                    {p.couleur
                      ? <IconButton size="small" onClick={() => clearColor(i)} title="Transparent"><DeleteIcon fontSize="small" /></IconButton>
                      : <Typography variant="caption" color="text.secondary">transp.</Typography>}
                  </Stack>
                </TableCell>
                <TableCell><IconButton size="small" color="error" onClick={() => remove(i)}><DeleteIcon fontSize="small" /></IconButton></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <Box sx={{ flex: 1, pl: 1 }}>
          <Typography variant="body2" color="text.secondary">{list.length} produit(s) associé(s)</Typography>
        </Box>
        <Button color="inherit" onClick={onClose}>Annuler</Button>
        <Button variant="contained" color="success" onClick={save} disabled={saving}>💾 Enregistrer</Button>
      </DialogActions>
    </Dialog>
  );
}
