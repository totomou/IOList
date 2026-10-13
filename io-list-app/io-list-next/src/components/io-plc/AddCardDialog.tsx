"use client";
import * as React from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import type { Carte, Rack } from "@/lib/domain";
import { TYPE_LABELS_COURT, TYPE_LABELS, extractCardShort } from "@/lib/constants";

interface Props {
  open: boolean;
  onClose: () => void;
  racks: Rack[];
  catalogue: Carte[];
  defaultRackId: string | null;
  onAdd: (rackId: string, carteId: string, nombre: number) => void;
}

export default function AddCardDialog({ open, onClose, racks, catalogue, defaultRackId, onAdd }: Props) {
  const [rackId, setRackId] = React.useState(defaultRackId || racks[0]?.id || "");
  const [carteId, setCarteId] = React.useState("");
  const [nombre, setNombre] = React.useState("1");
  const [familleFilter, setFamilleFilter] = React.useState("Toutes");
  const [typeFilter, setTypeFilter] = React.useState("Tous");

  const rackSel = racks.find((r) => r.id === rackId) || racks[0];
  // L'automate de référence : le rack lui-même s'il est principal, sinon son automate parent.
  const automateRef = rackSel?.type === "extension"
    ? racks.find((r) => r.id === rackSel.automate_id)
    : rackSel;
  const cpu0 = automateRef?.slots[0] ? catalogue.find((c) => c.id === automateRef.slots[0].carte_id) : null;
  const cpuFamille = cpu0?.famille || "";
  const marque = cpu0?.marque || "";

  // Familles disponibles pour cette marque (toutes les cartes non-CPU)
  const familles = React.useMemo(() => {
    const set = new Set<string>();
    catalogue.forEach((c) => { if (c.type !== "CPU" && (!marque || c.marque === marque) && c.famille) set.add(c.famille); });
    if (cpuFamille) set.add(cpuFamille);
    return Array.from(set).sort();
  }, [catalogue, marque, cpuFamille]);

  // Types disponibles pour la marque/famille courante (hors CPU) → options du filtre Type.
  const typesDispo = React.useMemo(() => {
    const set = new Set<string>();
    catalogue.forEach((c) => {
      if (c.type !== "CPU" && (!marque || c.marque === marque) && (familleFilter === "Toutes" || c.famille === familleFilter) && c.type) set.add(c.type);
    });
    return Array.from(set).sort();
  }, [catalogue, marque, familleFilter]);

  const compatibles = catalogue.filter((c) =>
    c.type !== "CPU" &&
    (!marque || c.marque === marque) &&
    (familleFilter === "Toutes" || c.famille === familleFilter) &&
    (typeFilter === "Tous" || c.type === typeFilter)
  );

  React.useEffect(() => {
    if (open) {
      setRackId(defaultRackId || racks[0]?.id || "");
      setNombre("1");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Famille par défaut = celle du CPU (sinon Toutes), recalculée au changement d'armoire/ouverture
  React.useEffect(() => {
    setFamilleFilter(cpuFamille || "Toutes");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rackId, open]);

  // Réinitialise le filtre Type (Tous) au changement d'armoire/famille ou à l'ouverture.
  React.useEffect(() => {
    setTypeFilter("Tous");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rackId, familleFilter, open]);

  React.useEffect(() => {
    setCarteId(compatibles[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rackId, familleFilter, typeFilter, open]);

  const add = () => {
    if (!rackId || !carteId) return;
    onAdd(rackId, carteId, parseInt(nombre) || 1);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>➕ Ajouter une carte</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField select label="Armoire" value={rackId} onChange={(e) => setRackId(e.target.value)}>
            {racks.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                {r.type === "principal" ? (r.armoire || r.nom) : r.nom}
                {r.type === "extension" ? " (extension)" : ""}
              </MenuItem>
            ))}
          </TextField>
          <TextField select label="Famille" value={familleFilter} onChange={(e) => setFamilleFilter(e.target.value)}
            helperText={marque ? `Marque : ${marque}${cpuFamille ? ` — CPU en ${cpuFamille}` : ""}` : "Toutes marques"}>
            <MenuItem value="Toutes">Toutes les familles</MenuItem>
            {familles.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
          </TextField>
          <TextField select label="Type de carte" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <MenuItem value="Tous">Tous les types</MenuItem>
            {typesDispo.map((t) => <MenuItem key={t} value={t}>{TYPE_LABELS[t] || t}</MenuItem>)}
          </TextField>
          <TextField select label="Carte" value={carteId} onChange={(e) => setCarteId(e.target.value)}>
            {compatibles.length === 0 && <MenuItem value="">Aucune carte</MenuItem>}
            {compatibles.map((c) => (
              <MenuItem key={c.id} value={c.id}>{TYPE_LABELS_COURT[c.type] || c.type} — {extractCardShort(c.description)} — {c.reference}</MenuItem>
            ))}
          </TextField>
          <TextField label="Nombre" type="number" value={nombre} onChange={(e) => setNombre(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 20 } }} sx={{ width: 120 }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Annuler</Button>
        <Button variant="contained" color="success" onClick={add}>✅ Ajouter</Button>
      </DialogActions>
    </Dialog>
  );
}
