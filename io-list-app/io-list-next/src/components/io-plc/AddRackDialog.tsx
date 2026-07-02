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
import { extractCpuShort } from "@/lib/constants";
import { useToast } from "@/components/common/ToastProvider";

export type RackDialogMode = "automate" | "extension";

interface Props {
  open: boolean;
  mode: RackDialogMode;
  onClose: () => void;
  catalogue: Carte[];
  racks: Rack[];
  onCreate: (data: { nom: string; type: string; description: string; cpu_id?: string; automate_id?: string; armoire?: string }) => void;
}

export default function AddRackDialog({ open, mode, onClose, catalogue, racks, onCreate }: Props) {
  const { toast } = useToast();
  const cpus = catalogue.filter((c) => c.type === "CPU");
  const automates = racks.filter((r) => r.type === "principal");

  const [nom, setNom] = React.useState("");
  const [armoire, setArmoire] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [marqueFilter, setMarqueFilter] = React.useState("Toutes");
  const [cpuId, setCpuId] = React.useState("");
  const [automateId, setAutomateId] = React.useState("");

  const marquesCpu = Array.from(new Set(cpus.map((c) => c.marque).filter(Boolean))).sort();
  const cpusFiltres = marqueFilter === "Toutes" ? cpus : cpus.filter((c) => c.marque === marqueFilter);

  React.useEffect(() => {
    if (open) {
      setNom("");
      setArmoire("");
      setDescription("");
      setMarqueFilter("Toutes");
      setCpuId(cpus[0]?.id || "");
      setAutomateId(automates[0]?.id || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Au changement de marque, sélectionne le 1er CPU correspondant
  React.useEffect(() => {
    setCpuId(cpusFiltres[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marqueFilter]);

  const isAutomate = mode === "automate";

  const create = () => {
    if (!nom) { toast("Nom obligatoire", "error"); return; }
    if (isAutomate) {
      if (!cpuId) { toast("CPU obligatoire", "error"); return; }
      if (!armoire) { toast("Armoire principale obligatoire", "error"); return; }
      onCreate({ nom, type: "principal", description, cpu_id: cpuId, armoire });
    } else {
      if (!automateId) { toast("Automate parent obligatoire", "error"); return; }
      onCreate({ nom, type: "extension", description, automate_id: automateId });
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{isAutomate ? "🎛️ Ajouter un automate" : "🟧 Ajouter une armoire d'extension"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField label="Nom *" value={nom} onChange={(e) => setNom(e.target.value)} autoFocus />
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          {isAutomate ? (
            <>
              <TextField select label="Marque" value={marqueFilter} onChange={(e) => setMarqueFilter(e.target.value)}>
                <MenuItem value="Toutes">Toutes les marques</MenuItem>
                {marquesCpu.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
              </TextField>
              <TextField select label="CPU — Slot 0 *" value={cpuId} onChange={(e) => setCpuId(e.target.value)}>
                {cpusFiltres.length === 0 && <MenuItem value="">Aucun CPU pour cette marque</MenuItem>}
                {cpusFiltres.map((c) => (
                  <MenuItem key={c.id} value={c.id}>{(extractCpuShort(c.description) || c.reference)} — {c.reference} ({c.marque})</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Armoire principale *" value={armoire} onChange={(e) => setArmoire(e.target.value)}
                helperText="Nom du coffret qui contient le CPU et ses cartes (ex. ARMOIRE SDM)"
              />
            </>
          ) : (
            <TextField select label="Automate parent *" value={automateId} onChange={(e) => setAutomateId(e.target.value)}>
              {automates.length === 0 && <MenuItem value="">Aucun automate — créez-en un d&apos;abord</MenuItem>}
              {automates.map((a) => {
                const cpu = a.slots[0] ? catalogue.find((c) => c.id === a.slots[0].carte_id) : null;
                const short = cpu ? (extractCpuShort(cpu.description) || cpu.reference) : "";
                return <MenuItem key={a.id} value={a.id}>{a.nom}{short ? ` (${short})` : ""}</MenuItem>;
              })}
            </TextField>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Annuler</Button>
        <Button variant="contained" color="success" onClick={create}>✅ Créer</Button>
      </DialogActions>
    </Dialog>
  );
}
