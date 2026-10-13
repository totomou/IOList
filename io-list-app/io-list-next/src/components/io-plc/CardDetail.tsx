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
import MenuItem from "@mui/material/MenuItem";
import Autocomplete from "@mui/material/Autocomplete";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Checkbox from "@mui/material/Checkbox";
import FormGroup from "@mui/material/FormGroup";
import FormControlLabel from "@mui/material/FormControlLabel";
import { API } from "@/lib/apiClient";
import type { Carte, Rack, Signal, Slot, ProduitAssocie } from "@/lib/domain";
import { TYPE_LABELS_COURT, TYPE_COLORS, extractCardShort, isIpType, acceptsAssocies, isMultiAssocie } from "@/lib/constants";
import ProduitsAssociesDialog from "@/components/catalogue/ProduitsAssociesDialog";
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
  onCopy?: (carteId: string) => void;
}

function MetaBlock({ label, children, color }: { label: string; children: React.ReactNode; color?: string }) {
  return (
    <Box sx={{ flex: 1, minWidth: 120 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", letterSpacing: 0.5 }}>{label}</Typography>
      <Box sx={{ color }}>{children}</Box>
    </Box>
  );
}

export default function CardDetail({ rack, slotIndex, catalogue, signaux, addressMap, onReload, onMove, onDelete, onCopy }: Props) {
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

  if (!slot) return <Typography sx={{ p: 2 }}>Slot introuvable</Typography>;

  // Carte introuvable au catalogue (supprimée) : on affiche un panneau minimal permettant
  // tout de même de la remplacer par une carte valide (ou de supprimer le slot).
  if (!c) {
    return (
      <Box>
        <Typography variant="h2" gutterBottom>Module {slotIndex}</Typography>
        <Alert severity="warning" sx={{ mb: 3 }}>
          La carte de ce module est <b>introuvable au catalogue</b> (supprimée). Choisis une carte de remplacement ci-dessous.
        </Alert>
        {!slot.virtuel && (
          <RemplacerCarte card={undefined} rackId={rack.id} slotIndex={slotIndex} catalogue={catalogue} onReload={onReload} />
        )}
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Button size="small" variant="outlined" onClick={() => onMove(-1)} disabled={slot.verrouille}>↑ Monter</Button>
          <Button size="small" variant="outlined" onClick={() => onMove(1)} disabled={slot.verrouille}>↓ Descendre</Button>
          <Button size="small" variant="contained" color="error" disabled={slot.verrouille}
            onClick={async () => { if (await confirm("Supprimer ce slot ?")) onDelete(); }}>🗑️ Supprimer</Button>
        </Stack>
      </Box>
    );
  }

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

      {!slot.virtuel && (
        <RemplacerCarte card={c} rackId={rack.id} slotIndex={slotIndex} catalogue={catalogue} onReload={onReload} />
      )}

      {!slot.virtuel && acceptsAssocies(c) && (
        <AssociesSlotBlock card={c} slot={slot} rackId={rack.id} slotIndex={slotIndex} catalogue={catalogue} onReload={onReload} />
      )}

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
        {!slot.virtuel && onCopy && (
          <Button size="small" variant="outlined" color="secondary" onClick={() => onCopy(c.id)}>📋 Copier</Button>
        )}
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

/** Remplace la carte d'un slot. Carte du même type par défaut ; si la carte d'origine est
 *  absente/supprimée (`card` indéfinie), on propose toutes les cartes du catalogue. Signaux préservés. */
function RemplacerCarte({ card, rackId, slotIndex, catalogue, onReload }: {
  card?: Carte; rackId: string; slotIndex: number; catalogue: Carte[]; onReload: () => void;
}) {
  const { toast } = useToast();
  const [sel, setSel] = React.useState<Carte | null>(null);
  const estCpu = card?.type === "CPU";
  const options = React.useMemo(
    () => (card ? catalogue.filter((x) => x.type === card.type && x.id !== card.id) : catalogue),
    [catalogue, card],
  );

  const replace = async () => {
    if (!sel) return;
    await API.updateSlot(rackId, slotIndex, { carte_id: sel.id });
    toast(estCpu ? "CPU remplacé" : "Carte remplacée", "success");
    setSel(null);
    onReload();
  };

  const label = estCpu ? "Autre CPU du catalogue" : (card ? "Autre carte (même type)" : "Carte de remplacement");

  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="overline">{estCpu ? "Remplacer le CPU" : "Remplacer la carte"}</Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Autocomplete
          sx={{ flex: 1, minWidth: 300 }} options={options} value={sel}
          onChange={(_e, v) => setSel(v)} getOptionKey={(o) => o.id}
          getOptionLabel={(o) => `${TYPE_LABELS_COURT[o.type] || o.type} — ${o.reference}${o.code_article ? ` (${o.code_article})` : ""} — ${extractCardShort(o.description) || o.description}`}
          isOptionEqualToValue={(o, v) => o.id === v.id}
          renderInput={(params) => <TextField {...params} size="small" label={label} />}
          noOptionsText={card ? `Aucune autre carte de type ${card.type} au catalogue` : "Aucune carte au catalogue"}
        />
        <Button variant="outlined" onClick={replace} disabled={!sel}>🔀 Remplacer</Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {estCpu
          ? "Les E/S intégrées conservent leur disposition ; seule la référence du CPU est réaffectée."
          : "Les signaux rattachés (position rack/slot/voie) sont conservés."}
      </Typography>
    </Box>
  );
}

const assocLabel = (p: ProduitAssocie) =>
  `${p.reference}${p.code_article ? ` (${p.code_article})` : ""}${p.quantite > 1 ? ` ×${p.quantite}` : ""}`;

/** Produits associés d'une carte posée : choix unique (embase E/S) ou multiple (accessoires CPU). */
function AssociesSlotBlock({ card, slot, rackId, slotIndex, catalogue, onReload }: {
  card: Carte; slot: Slot; rackId: string; slotIndex: number; catalogue: Carte[]; onReload: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const list = card.produits_associes || [];
  const multi = isMultiAssocie(card.type);

  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="overline">{multi ? "Produits associés" : "Produit associé (embase)"}</Typography>
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        {list.length === 0 ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
              Aucun produit associé pour cette carte au catalogue.
            </Typography>
            <Button size="small" variant="outlined" onClick={() => setOpen(true)}>＋ Ajouter</Button>
          </Stack>
        ) : multi ? (
          <MultiAssocies card={card} slot={slot} rackId={rackId} slotIndex={slotIndex} onReload={onReload} onManage={() => setOpen(true)} />
        ) : (
          <SingleAssocie card={card} slot={slot} rackId={rackId} slotIndex={slotIndex} onReload={onReload} onManage={() => setOpen(true)} />
        )}
      </Paper>
      {open && (
        <ProduitsAssociesDialog
          carte={card} catalogue={catalogue}
          onClose={() => setOpen(false)}
          onSaved={() => { setOpen(false); onReload(); }}
        />
      )}
    </Box>
  );
}

/** E/S : une seule embase, remplaçable parmi les options du catalogue. */
function SingleAssocie({ card, slot, rackId, slotIndex, onReload, onManage }: {
  card: Carte; slot: Slot; rackId: string; slotIndex: number; onReload: () => void; onManage: () => void;
}) {
  const { toast } = useToast();
  const list = card.produits_associes || [];
  const currentRef = slot.produitAssocieRef && list.some((p) => p.reference === slot.produitAssocieRef)
    ? slot.produitAssocieRef
    : (list[0]?.reference || "");

  const choose = async (ref: string) => {
    await API.updateSlot(rackId, slotIndex, { produitAssocieRef: ref });
    toast("Produit associé remplacé", "success");
    onReload();
  };

  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      {list.length > 1 ? (
        <TextField select size="small" label="Embase utilisée" value={currentRef}
          onChange={(e) => choose(e.target.value)} sx={{ minWidth: 320 }}>
          {list.map((p) => <MenuItem key={p.reference} value={p.reference}>{assocLabel(p)}</MenuItem>)}
        </TextField>
      ) : (
        <Chip label={assocLabel(list[0])} color="primary" variant="outlined" sx={{ fontFamily: "monospace" }} />
      )}
      <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
        {list.length > 1
          ? `${list.length} embases associées au catalogue — sélectionnez celle utilisée (reportée dans le panier).`
          : "Reportée automatiquement dans le panier."}
      </Typography>
      <Button size="small" variant="outlined" onClick={onManage}>🔧 Gérer les options</Button>
    </Stack>
  );
}

/** CPU : plusieurs produits associés, cochés (défaut : tous) → reportés dans le panier. */
function MultiAssocies({ card, slot, rackId, slotIndex, onReload, onManage }: {
  card: Carte; slot: Slot; rackId: string; slotIndex: number; onReload: () => void; onManage: () => void;
}) {
  const { toast } = useToast();
  const list = card.produits_associes || [];
  // Références cochées : celles du slot si définies, sinon toutes (défaut).
  const checked = slot.produitsAssociesRefs ?? list.map((p) => p.reference);

  const toggle = async (ref: string) => {
    const next = checked.includes(ref) ? checked.filter((r) => r !== ref) : [...checked, ref];
    await API.updateSlot(rackId, slotIndex, { produitsAssociesRefs: next });
    onReload();
  };
  const setAll = async (on: boolean) => {
    await API.updateSlot(rackId, slotIndex, { produitsAssociesRefs: on ? list.map((p) => p.reference) : [] });
    toast(on ? "Tous les produits associés retenus" : "Aucun produit associé retenu", "info");
    onReload();
  };

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {checked.length}/{list.length} produit(s) retenu(s) — cochez ceux fournis avec ce CPU (reportés dans le panier).
        </Typography>
        <Button size="small" onClick={() => setAll(true)}>Tout cocher</Button>
        <Button size="small" onClick={() => setAll(false)}>Tout décocher</Button>
        <Button size="small" variant="outlined" onClick={onManage}>🔧 Gérer les options</Button>
      </Stack>
      <FormGroup>
        {list.map((p) => (
          <FormControlLabel key={p.reference}
            control={<Checkbox size="small" checked={checked.includes(p.reference)} onChange={() => toggle(p.reference)} />}
            label={<Typography variant="body2">{assocLabel(p)}{p.description ? ` — ${extractCardShort(p.description) || p.description}` : ""}</Typography>}
          />
        ))}
      </FormGroup>
    </Stack>
  );
}
