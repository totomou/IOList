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
import MenuItem from "@mui/material/MenuItem";
import type { Carte } from "@/lib/domain";
import { MARQUES, FAMILLES, TYPES_CARTES, TYPE_LABELS } from "@/lib/constants";
import { API } from "@/lib/apiClient";
import { useToast } from "@/components/common/ToastProvider";

interface Props {
  carte: Carte;
  onClose: () => void;
  onSaved: () => void;
}

type FormState = {
  marque: string; famille: string; reference: string; code_article: string;
  type: string; nb_voies: string; tension: string; description: string;
  es_integrees_tor_e: string; es_integrees_tor_s: string;
  es_integrees_ana_e: string; es_integrees_ana_s: string; adresse_ip: string;
};

const fromCarte = (c: Carte): FormState => ({
  marque: c.marque || "",
  famille: c.famille || "",
  reference: c.reference || "",
  code_article: c.code_article || "",
  type: c.type || "",
  nb_voies: String(c.nb_voies ?? 0),
  tension: c.tension || "",
  description: c.description || "",
  es_integrees_tor_e: String(c.es_integrees_tor_e ?? 0),
  es_integrees_tor_s: String(c.es_integrees_tor_s ?? 0),
  es_integrees_ana_e: String(c.es_integrees_ana_e ?? 0),
  es_integrees_ana_s: String(c.es_integrees_ana_s ?? 0),
  adresse_ip: c.adresse_ip || "",
});

export default function EditCarteDialog({ carte, onClose, onSaved }: Props) {
  const { toast } = useToast();
  const [form, setForm] = React.useState<FormState>(() => fromCarte(carte));
  const [saving, setSaving] = React.useState(false);
  const setF = (k: keyof FormState, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const famillesDispo = FAMILLES[form.marque] || [];

  const save = async () => {
    if (!form.reference.trim()) { toast("La référence est obligatoire", "error"); return; }
    setSaving(true);
    try {
      await API.updateCarte(carte.id, form as unknown as Partial<Carte>);
      toast("Carte modifiée", "success");
      onSaved();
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
        ✏️ Modifier la carte
        <Typography variant="body2" color="text.secondary">{carte.reference}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
            <TextField select label="Marque *" size="small" value={form.marque}
              onChange={(e) => { setF("marque", e.target.value); setF("famille", (FAMILLES[e.target.value] || [])[0] || ""); }} sx={{ minWidth: 130 }}>
              {MARQUES.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
            </TextField>
            <TextField select label="Famille *" size="small" value={form.famille}
              onChange={(e) => setF("famille", e.target.value)} sx={{ minWidth: 130 }}>
              {famillesDispo.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
            </TextField>
            <TextField label="Référence *" size="small" required value={form.reference} onChange={(e) => setF("reference", e.target.value)} fullWidth />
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
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>Annuler</Button>
        <Button variant="contained" color="success" onClick={save} disabled={saving}>💾 Enregistrer</Button>
      </DialogActions>
    </Dialog>
  );
}
