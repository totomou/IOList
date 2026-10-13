"use client";
import * as React from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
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
import { API } from "@/lib/apiClient";
import type { Carte, Rack, PanierItem, Equipement } from "@/lib/domain";
import { buildPanierFromRacks, expandCarteItems, mergeItems, selectedAssocies, panierCsv } from "@/lib/panier";
import { extractCardShort } from "@/lib/constants";
import { exportFilename } from "@/lib/projectName";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

export default function PanierPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [items, setItems] = React.useState<PanierItem[]>([]);
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<Carte[]>([]);
  const [equipements, setEquipements] = React.useState<Equipement[]>([]);

  React.useEffect(() => {
    Promise.all([API.getPanier(), API.getRacks(), API.getCatalogue(), API.getEquipements()]).then(([p, r, c, e]) => { setItems(p); setRacks(r); setCatalogue(c); setEquipements(e); });
  }, []);

  const persist = (next: PanierItem[]) => { setItems(next); API.savePanier(next); };
  const saveNow = () => API.savePanier(items);

  const addCarte = (card: Carte | null) => {
    if (!card) return;
    const nAssoc = selectedAssocies(card).length;
    const extra = nAssoc ? ` (+${nAssoc} produit(s) associé(s))` : "";
    persist(mergeItems(items, expandCarteItems(card)));
    toast(`Ajouté au panier${extra}`, "success");
  };

  const updateItem = (id: string, patch: Partial<PanierItem>) => setItems((p) => p.map((it) => it.id === id ? { ...it, ...patch } : it));
  const removeItem = (id: string) => persist(items.filter((it) => it.id !== id));

  const genFromRacks = async () => {
    if (items.length && !(await confirm("Remplacer le panier par la nomenclature du projet (cartes des racks + IHM) ?"))) return;
    const next = buildPanierFromRacks(racks, catalogue, equipements);
    if (!next.length) { toast("Aucune carte dans la structure du projet", "warning"); return; }
    persist(next);
    toast(`${next.length} article(s) depuis la structure`, "success");
  };

  const clear = async () => {
    if (!items.length) return;
    if (!(await confirm("Vider le panier ?"))) return;
    persist([]);
  };

  const exportCsv = async () => {
    const blob = new Blob([panierCsv(items)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = await exportFilename("Panier_PEPS", "csv");
    a.click();
    toast("CSV PEPS exporté", "success");
  };

  const totalQty = items.reduce((n, it) => n + (Number(it.quantite) || 0), 0);

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🛒 Panier d&apos;achat</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Constitue la liste d&apos;articles à commander (référence Clauger = code article), puis exporte un CSV au format PEPS.
        Le panier est enregistré dans le projet actif.
      </Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center" }}>
          <Autocomplete
            sx={{ flex: 1, minWidth: 280 }}
            options={catalogue}
            getOptionKey={(c) => c.id}
            getOptionLabel={(c) => `${c.reference}${c.code_article ? ` (${c.code_article})` : ""} — ${extractCardShort(c.description) || c.description}`}
            renderInput={(params) => <TextField {...params} size="small" label="Ajouter une carte du catalogue" />}
            onChange={(_e, v) => addCarte(v)}
            value={null}
            blurOnSelect clearOnBlur isOptionEqualToValue={(o, v) => o.id === v.id}
          />
          <Button variant="outlined" onClick={genFromRacks}>🧩 Depuis la structure du projet</Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 0, mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Réf. Clauger</TableCell>
              <TableCell>Réf. fournisseur</TableCell>
              <TableCell>Description</TableCell>
              <TableCell sx={{ width: 120 }}>Prix unit.</TableCell>
              <TableCell sx={{ width: 100 }}>Quantité</TableCell>
              <TableCell sx={{ width: 48 }}></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {items.length === 0 && (
              <TableRow><TableCell colSpan={6} sx={{ textAlign: "center", color: "text.secondary", py: 3 }}>Panier vide — ajoute une carte ou génère depuis la structure du projet.</TableCell></TableRow>
            )}
            {items.map((it) => (
              <TableRow key={it.id} hover>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{it.code_article}</TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{it.reference}</TableCell>
                <TableCell sx={{ fontSize: 13 }}>{extractCardShort(it.description) || it.description}</TableCell>
                <TableCell>
                  <TextField size="small" variant="standard" type="number" value={it.prixUnitaireAchat}
                    onChange={(e) => updateItem(it.id, { prixUnitaireAchat: parseFloat(e.target.value) || 0 })} onBlur={saveNow} sx={{ width: 90 }} />
                </TableCell>
                <TableCell>
                  <TextField size="small" variant="standard" type="number" value={it.quantite}
                    onChange={(e) => updateItem(it.id, { quantite: parseInt(e.target.value) || 0 })} onBlur={saveNow} sx={{ width: 70 }} />
                </TableCell>
                <TableCell><IconButton size="small" color="error" onClick={() => removeItem(it.id)}><DeleteIcon fontSize="small" /></IconButton></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{items.length} article(s) · {totalQty} pièce(s)</Typography>
          <Button variant="contained" onClick={exportCsv} disabled={!items.length}>📥 Exporter CSV (PEPS)</Button>
          <Button variant="outlined" color="error" onClick={clear} disabled={!items.length}>Vider</Button>
        </Stack>
      </Paper>
    </Container>
  );
}
