"use client";
import * as React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import { API } from "@/lib/apiClient";
import type { Carte, Rack } from "@/lib/domain";
import { extractCpuShort } from "@/lib/constants";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

interface Props {
  rack: Rack;
  automates: Rack[];
  catalogue: Carte[];
  onReload: () => void;
  onDelete: () => void;
}

function automateLabel(a: Rack, catalogue: Carte[]) {
  const cpu = a.slots[0] ? catalogue.find((c) => c.id === a.slots[0].carte_id) : null;
  const short = cpu ? (extractCpuShort(cpu.description) || cpu.reference) : "";
  return short ? `${a.nom} (${short})` : a.nom;
}

export default function ExtensionDetail({ rack, automates, catalogue, onReload, onDelete }: Props) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [nom, setNom] = React.useState(rack.nom);
  const [automateId, setAutomateId] = React.useState(rack.automate_id || "");

  React.useEffect(() => {
    setNom(rack.nom);
    setAutomateId(rack.automate_id || "");
  }, [rack.id, rack.nom, rack.automate_id]);

  const parent = automates.find((a) => a.id === rack.automate_id);
  const dirty = nom !== rack.nom || (automateId || "") !== (rack.automate_id || "");

  const save = async () => {
    await API.updateRack(rack.id, { nom, automate_id: automateId || null });
    toast(automateId ? "Extension rattachée" : "Extension détachée", "success");
    onReload();
  };

  const supprimer = async () => {
    if (!(await confirm(`Supprimer l'armoire « ${rack.nom} » et toutes ses cartes ?`))) return;
    onDelete();
  };

  return (
    <Box>
      <Typography variant="h2" gutterBottom>🟧 Armoire d&apos;extension : {rack.nom}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {rack.slots.length} carte(s) — {parent ? `rattachée à « ${parent.nom} »` : "non rattachée"}
      </Typography>

      <Paper variant="outlined" sx={{ p: 2, maxWidth: 520 }}>
        <Stack spacing={2}>
          <TextField label="Nom de l'armoire" value={nom} onChange={(e) => setNom(e.target.value)} size="small" />
          <TextField
            select label="Automate parent" size="small"
            value={automateId} onChange={(e) => setAutomateId(e.target.value)}
            helperText="Rattache cette extension à la CPU d'un automate"
          >
            <MenuItem value="">— Non rattachée —</MenuItem>
            {automates.map((a) => (
              <MenuItem key={a.id} value={a.id}>{automateLabel(a, catalogue)}</MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1}>
            <Button variant="contained" color="success" onClick={save} disabled={!dirty}>💾 Enregistrer</Button>
            <Button variant="contained" color="error" onClick={supprimer} sx={{ ml: "auto" }}>🗑️ Supprimer l&apos;armoire</Button>
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}
