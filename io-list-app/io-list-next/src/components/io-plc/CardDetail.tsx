"use client";
import * as React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import { API } from "@/lib/apiClient";
import type { Carte, Rack, Signal } from "@/lib/domain";
import { TYPE_LABELS_COURT, TYPE_COLORS, extractCardShort, isIpType } from "@/lib/constants";
import { addrKey } from "@/lib/addressing";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

interface Props {
  rack: Rack;
  slotIndex: number;
  catalogue: Carte[];
  signaux: Signal[];
  addressMap: Record<string, string>;
  onReload: () => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
}

function MetaBlock({ label, children, color }: { label: string; children: React.ReactNode; color?: string }) {
  return (
    <Box sx={{ flex: 1, minWidth: 120 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", letterSpacing: 0.5 }}>{label}</Typography>
      <Box sx={{ color }}>{children}</Box>
    </Box>
  );
}

export default function CardDetail({ rack, slotIndex, catalogue, signaux, addressMap, onReload, onMove, onDelete }: Props) {
  const { toast } = useToast();
  const confirm = useConfirm();
  const slot = rack.slots[slotIndex];
  const c = catalogue.find((x) => x.id === slot?.carte_id);
  const [editing, setEditing] = React.useState<Record<number, { tag: string; description: string; localisation: string }>>({});
  const [ip, setIp] = React.useState("");
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved">("idle");
  const flushRef = React.useRef<() => Promise<boolean>>(async () => false);

  // Localisations déjà saisies dans le projet (pour la proposition à la saisie).
  const localisationOptions = React.useMemo(
    () => [...new Set(signaux.map((s) => s.localisation).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [signaux]
  );

  // Valeurs dérivées (sûres même si la carte est introuvable)
  const typeC = slot?.virtuel ? (slot.type_virtuel || "?") : (c?.type || "?");
  const nbVoies = slot?.virtuel ? (slot.nb_voies_virtuel || 0) : (c?.nb_voies || 0);
  const sigsS = signaux.filter((s) => s.rack === rack.numero && s.slot === slotIndex);
  const adresseDe = (voie: number) => addressMap[addrKey(rack.numero, slotIndex, voie)] || "";

  // Écrit les modifications en attente vers le backend. Retourne true si quelque chose a changé.
  const doFlush = async (): Promise<boolean> => {
    if (!c) return false;
    const keys = Object.keys(editing);
    if (!keys.length) return false;
    let changed = false;
    for (const voieStr of keys) {
      const voie = parseInt(voieStr);
      const { tag, description, localisation } = editing[voie];
      const sig = sigsS.find((s) => s.voie === voie);
      const tagT = tag.trim();
      // On conserve la ligne dès qu'un champ (item, description ou localisation) est renseigné.
      const hasContent = !!(tagT || description.trim() || localisation.trim());
      if (!hasContent && sig) {
        await API.deleteSignal(sig.id);
        changed = true;
      } else if (hasContent) {
        const data = {
          tag: tagT, description, adresse: adresseDe(voie), type: typeC, rack: rack.numero,
          slot: slotIndex, voie, carte_id: c.id, reserve: false, localisation,
        };
        if (sig) await API.updateSignal(sig.id, data);
        else await API.addSignal(data);
        changed = true;
      }
    }
    return changed;
  };

  // Garde flushRef à jour avec les valeurs du dernier rendu committé (sans deps : à chaque commit).
  React.useEffect(() => { flushRef.current = doFlush; });

  // Autosave : enregistre automatiquement après une courte pause de saisie.
  React.useEffect(() => {
    if (!Object.keys(editing).length) return;
    const t = setTimeout(() => {
      setSaveState("saving");
      flushRef.current().then((changed) => {
        setSaveState("saved");
        if (changed) onReload();
      });
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // Au changement de carte / démontage : on enregistre d'abord les modifs en attente, puis on réinitialise.
  React.useEffect(() => {
    setEditing({});
    return () => {
      flushRef.current().then((changed) => {
        if (changed) { toast("Modifications enregistrées", "success"); onReload(); }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rack.id, slotIndex]);

  React.useEffect(() => {
    const fromCard = c?.adresse_ip && c.adresse_ip !== "nan" && c.adresse_ip !== "XXX.XXX.XXX.XXX" ? c.adresse_ip : "";
    setIp(slot?.ip ?? fromCard);
  }, [rack.id, slotIndex, slot?.ip, c?.adresse_ip]);

  if (!slot || !c) return <Typography sx={{ p: 2 }}>Carte introuvable</Typography>;

  const desc = slot.virtuel
    ? `E/S intégrées CPU — ${nbVoies}${TYPE_LABELS_COURT[typeC]}`
    : (extractCardShort(c.description) || c.description?.substring(0, 60));

  const used = sigsS.filter((s) => !s.reserve && s.tag).length;
  const sparePct = nbVoies ? Math.round(((nbVoies - used) / nbVoies) * 100) : 0;
  const badge = TYPE_LABELS_COURT[typeC] || typeC.substring(0, 2);
  const isInfra = isIpType(typeC);

  const saveIp = async () => {
    await API.updateSlot(rack.id, slotIndex, { ip });
    toast("Adresse IP enregistrée", "success");
    onReload();
  };

  const startEdit = (voie: number) => {
    const sig = sigsS.find((s) => s.voie === voie);
    setSaveState("idle");
    setEditing((p) => ({ ...p, [voie]: { tag: sig?.tag || "", description: sig?.description || "", localisation: sig?.localisation || "" } }));
  };

  const setEditField = (voie: number, field: "tag" | "description" | "localisation", value: string) =>
    setEditing((p) => ({ ...p, [voie]: { ...p[voie], [field]: value } }));

  const supprimer = async () => {
    if (!(await confirm("Supprimer ce slot ?"))) return;
    onDelete();
  };

  return (
    <Box>
      <Typography variant="h2" gutterBottom>Module {slotIndex}: {desc}</Typography>

      <Stack direction="row" spacing={2} sx={{ mb: 2, flexWrap: "wrap" }}>
        <MetaBlock label="TYPE">
          <Box component="span" sx={{ bgcolor: "#e3f2fd", px: 1, py: 0.25, borderRadius: 1, fontSize: 13 }}>{desc}</Box>
        </MetaBlock>
        <MetaBlock label="RÉSEAU"><Typography>{c.famille || "PROFINET"}</Typography></MetaBlock>
        <MetaBlock label="RÉFÉRENCE"><Typography>{c.reference}</Typography></MetaBlock>
      </Stack>
      <Stack direction="row" spacing={2} sx={{ mb: 3, flexWrap: "wrap" }}>
        <MetaBlock label="CANAUX"><Typography variant="h4" sx={{ fontWeight: 700 }}>{nbVoies}</Typography></MetaBlock>
        <MetaBlock label="UTILISÉS"><Typography variant="h4" sx={{ fontWeight: 700, color: "success.main" }}>{used}</Typography></MetaBlock>
        <MetaBlock label="RÉSERVE">
          <Typography variant="h4" sx={{ fontWeight: 700, color: sparePct === 0 ? "error.main" : "success.main" }}>
            {nbVoies - used} ({sparePct}%)
          </Typography>
        </MetaBlock>
      </Stack>

      {isInfra && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 3, flexWrap: "wrap" }}>
          <TextField size="small" label="Adresse IP" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="192.168.0.10" sx={{ minWidth: 220 }} />
          <Button size="small" variant="contained" onClick={saveIp}>💾 Enregistrer l&apos;IP</Button>
        </Stack>
      )}

      {nbVoies > 0 && (<>
      <Typography variant="overline">Canaux</Typography>
      <Paper variant="outlined" sx={{ mb: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 56, whiteSpace: "nowrap" }}>Canal</TableCell>
              <TableCell sx={{ width: 80, whiteSpace: "nowrap" }}>Adresse</TableCell>
              <TableCell>Item</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Localisation</TableCell>
              <TableCell>Type</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {Array.from({ length: nbVoies }).map((_, v) => {
              const sig = sigsS.find((s) => s.voie === v);
              const ed = editing[v];
              const adr = adresseDe(v);
              return (
                <TableRow key={v} hover onClick={() => !ed && startEdit(v)} sx={{ cursor: ed ? "default" : "pointer" }}>
                  <TableCell sx={{ width: 56, whiteSpace: "nowrap" }}>Ch.{v}</TableCell>
                  <TableCell sx={{ width: 80, fontFamily: "monospace", color: "primary.main", whiteSpace: "nowrap" }}>{adr}</TableCell>
                  {ed ? (
                    <>
                      <TableCell><TextField size="small" variant="standard" placeholder="Tag" value={ed.tag} onChange={(e) => setEditField(v, "tag", e.target.value)} autoFocus /></TableCell>
                      <TableCell><TextField size="small" variant="standard" placeholder="Description" value={ed.description} onChange={(e) => setEditField(v, "description", e.target.value)} fullWidth /></TableCell>
                      <TableCell>
                        <Autocomplete
                          freeSolo disableClearable size="small" options={localisationOptions}
                          inputValue={ed.localisation}
                          onInputChange={(_e, val) => setEditField(v, "localisation", val)}
                          sx={{ minWidth: 140 }}
                          renderInput={(params) => <TextField {...params} variant="standard" placeholder="Localisation" />}
                        />
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell>{sig?.tag || ""}</TableCell>
                      <TableCell>{sig?.description || ""}</TableCell>
                      <TableCell>{sig?.localisation || ""}</TableCell>
                    </>
                  )}
                  <TableCell>
                    <Box component="span" sx={{ bgcolor: TYPE_COLORS[typeC] || "#777", color: "#fff", fontSize: 11, fontWeight: 700, px: 0.75, py: 0.25, borderRadius: 1 }}>{badge}</Box>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>
      </>)}

      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Button size="small" variant="outlined" onClick={() => onMove(-1)} disabled={slot.verrouille}>↑ Monter</Button>
        <Button size="small" variant="outlined" onClick={() => onMove(1)} disabled={slot.verrouille}>↓ Descendre</Button>
        <Button size="small" variant="contained" color="error" onClick={supprimer} disabled={slot.verrouille}>🗑️ Supprimer</Button>
        {Object.keys(editing).length > 0 && (
          <Typography variant="caption" sx={{ ml: "auto", color: saveState === "saved" ? "success.main" : "text.secondary" }}>
            {saveState === "saving" ? "💾 Enregistrement…" : saveState === "saved" ? "✓ Enregistré automatiquement" : "Enregistrement automatique activé"}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
