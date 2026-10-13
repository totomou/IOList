"use client";
import * as React from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import { API } from "@/lib/apiClient";
import type { Carte, Rack, Signal } from "@/lib/domain";
import { TYPES_ES, TYPE_LABELS, extractCpuShort } from "@/lib/constants";
import { buildAddressMap, rackBase, rackAutoStart } from "@/lib/addressing";
import { buildIoListArrayBuffer } from "@/lib/ioListExport";
import { exportFilename } from "@/lib/projectName";
import HardwareTree from "@/components/io-plc/HardwareTree";
import CardDetail from "@/components/io-plc/CardDetail";
import AddRackDialog, { type RackDialogMode } from "@/components/io-plc/AddRackDialog";
import AddCardDialog from "@/components/io-plc/AddCardDialog";
import ExtensionDetail from "@/components/io-plc/ExtensionDetail";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

export default function IoPlcPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<Carte[]>([]);
  const [signaux, setSignaux] = React.useState<Signal[]>([]);
  const [selectedRack, setSelectedRack] = React.useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = React.useState<number | null>(null);
  const [selectedAutomate, setSelectedAutomate] = React.useState<string | null>(null);
  const [selectedExtension, setSelectedExtension] = React.useState<string | null>(null);
  const [rackDialog, setRackDialog] = React.useState<{ open: boolean; mode: RackDialogMode }>({ open: false, mode: "automate" });
  const [addCardOpen, setAddCardOpen] = React.useState(false);
  const [cardClipboard, setCardClipboard] = React.useState<{ carteId: string; ref: string }[]>([]);
  const [pasteQty, setPasteQty] = React.useState("1");

  const load = React.useCallback(async () => {
    const [r, c, s] = await Promise.all([API.getRacks(), API.getCatalogue(), API.getSignaux()]);
    setRacks(r); setCatalogue(c); setSignaux(s);
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const rack = racks.find((r) => r.id === selectedRack) || null;
  const hasAutomate = racks.some((r) => r.type === "principal");
  const addressMap = React.useMemo(() => buildAddressMap(racks, catalogue), [racks, catalogue]);

  const selectAutomate = (rackId: string) => { setSelectedAutomate(rackId); setSelectedExtension(null); setSelectedRack(null); setSelectedSlot(null); };
  const selectExtension = (rackId: string) => { setSelectedExtension(rackId); setSelectedAutomate(null); setSelectedRack(null); setSelectedSlot(null); };
  const selectSlot = (rackId: string, slot: number) => { setSelectedAutomate(null); setSelectedExtension(null); setSelectedRack(rackId); setSelectedSlot(slot); };

  const openAutomateDialog = () => setRackDialog({ open: true, mode: "automate" });
  const openExtensionDialog = () => {
    if (!hasAutomate) { toast("Créez d'abord un automate", "info"); setRackDialog({ open: true, mode: "automate" }); return; }
    setRackDialog({ open: true, mode: "extension" });
  };

  const moveSlot = async (rackId: string, from: number, to: number) => {
    const res = await API.moveSlot(rackId, from, to);
    if ((res as { error?: string }).error) { toast((res as { error: string }).error, "error"); return; }
    if (selectedRack === rackId && selectedSlot === from) setSelectedSlot(to);
    toast(`Slot déplacé en position ${to}`, "success");
    load();
  };

  const onCreateRack = async (data: { nom: string; type: string; description: string; cpu_id?: string; automate_id?: string }) => {
    await API.addRack(data);
    toast(data.type === "principal" ? "Automate créé" : "Armoire créée", "success");
    setRackDialog((d) => ({ ...d, open: false }));
    load();
  };

  const onAddCard = async (rackId: string, carteId: string, nombre: number) => {
    await API.addSlot(rackId, { carte_id: carteId, nombre });
    toast(`${nombre} carte(s) ajoutée(s)`, "success");
    setAddCardOpen(false);
    load();
  };

  const deleteSelectedSlot = async () => {
    if (!selectedRack || selectedSlot === null) return;
    const res = await API.deleteSlot(selectedRack, selectedSlot);
    if ((res as { error?: string }).error) { toast((res as { error: string }).error, "error"); return; }
    setSelectedSlot(null);
    toast("Slot supprimé", "warning");
    load();
  };

  const onAddCardClick = () => {
    if (!hasAutomate) { openAutomateDialog(); return; }
    setAddCardOpen(true);
  };

  // Copier / coller de cartes : empile plusieurs cartes, colle l'ensemble (×N) dans l'armoire sélectionnée.
  const copyCard = (carteId: string) => {
    const c = catalogue.find((x) => x.id === carteId);
    if (!c) return;
    setCardClipboard((prev) => [...prev, { carteId, ref: c.reference || "carte" }]);
    toast(`Ajoutée au presse‑papiers : ${c.reference}`, "success");
  };
  // Armoire cible du collage : l'armoire du slot sélectionné, sinon l'extension / l'automate sélectionné.
  const pasteTargetId = selectedRack || selectedExtension || selectedAutomate || racks[0]?.id || "";
  const pasteCard = async () => {
    if (!cardClipboard.length) return;
    if (!pasteTargetId) { toast("Sélectionne une armoire cible", "info"); return; }
    const repeat = Math.max(1, parseInt(pasteQty) || 1);
    let total = 0;
    for (let i = 0; i < repeat; i++) {
      for (const c of cardClipboard) { await API.addSlot(pasteTargetId, { carte_id: c.carteId, nombre: 1 }); total++; }
    }
    toast(`${total} carte(s) collée(s)`, "success");
    load();
  };

  const exportXlsx = async () => {
    const buf = buildIoListArrayBuffer(racks, catalogue, signaux);
    if (!buf) { toast("Aucun automate à exporter", "info"); return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = await exportFilename("IO_List", "xlsx");
    a.click();
    toast("Export IO List (.xlsx)", "success");
  };

  const deleteExtension = async (id: string) => {
    await API.deleteRack(id);
    setSelectedExtension(null);
    toast("Armoire supprimée", "warning");
    load();
  };

  const deleteAutomate = async (auto: Rack) => {
    const exts = racks.filter((r) => r.type === "extension" && r.automate_id === auto.id);
    const msg = exts.length
      ? `Supprimer l'automate « ${auto.nom} » ainsi que ses ${exts.length} armoire(s) d'extension et toutes leurs cartes ?`
      : `Supprimer l'automate « ${auto.nom} » et toutes ses cartes ?`;
    if (!(await confirm(msg, "Supprimer l'automate"))) return;
    await API.deleteRack(auto.id);
    setSelectedAutomate(null);
    toast("Automate supprimé", "warning");
    load();
  };

  // Racks du bilan de l'automate sélectionné (principal + ses extensions)
  const bilanRacks = selectedAutomate
    ? racks.filter((r) => r.id === selectedAutomate || r.automate_id === selectedAutomate)
    : [];
  const automateSel = racks.find((r) => r.id === selectedAutomate);
  const extensionSel = racks.find((r) => r.id === selectedExtension && r.type === "extension");
  const automates = racks.filter((r) => r.type === "principal");

  return (
    <Box sx={{ display: "flex", height: "calc(100vh - 48px)" }}>
      {/* Panneau gauche : arbre */}
      <Paper square sx={{ width: 380, minWidth: 320, borderRight: "1px solid", borderColor: "divider", display: "flex", flexDirection: "column" }}>
        <Box sx={{ p: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
          <Typography variant="h6" sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>Structure Hardware</Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
            <Button size="small" variant="contained" onClick={openAutomateDialog}>🎛️ + Automate</Button>
            <Button size="small" variant="outlined" onClick={openExtensionDialog}>🟧 + Armoire</Button>
            <Button size="small" variant="contained" color="success" onClick={onAddCardClick}>+ Carte</Button>
            <Button size="small" variant="outlined" onClick={exportXlsx} disabled={!hasAutomate}>📥 Export .xlsx</Button>
          </Stack>
          {cardClipboard.length > 0 && (
            <Box sx={{ mt: 1 }}>
              <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5, mb: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center", mr: 0.5 }}>
                  Presse‑papiers ({cardClipboard.length}) :
                </Typography>
                {cardClipboard.map((c, i) => (
                  <Chip key={i} size="small" label={c.ref} onDelete={() => setCardClipboard((prev) => prev.filter((_, idx) => idx !== i))} />
                ))}
              </Stack>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                <Button size="small" variant="contained" color="secondary" onClick={pasteCard}>📥 Coller ({cardClipboard.length} carte{cardClipboard.length > 1 ? "s" : ""})</Button>
                <TextField size="small" type="number" value={pasteQty} onChange={(e) => setPasteQty(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 20 } }} sx={{ width: 72 }} label="× (répéter)" />
                <Button size="small" color="inherit" onClick={() => setCardClipboard([])} title="Vider le presse‑papiers">✕ Vider</Button>
              </Stack>
            </Box>
          )}
        </Box>
        <Box sx={{ p: 1, overflow: "auto", flex: 1 }}>
          <HardwareTree
            racks={racks} catalogue={catalogue} signaux={signaux}
            selectedRack={selectedRack} selectedSlot={selectedSlot}
            selectedAutomate={selectedAutomate} selectedExtension={selectedExtension}
            onSelectAutomate={selectAutomate} onSelectExtension={selectExtension}
            onSelectSlot={selectSlot} onMoveSlot={moveSlot} onCopyCard={copyCard}
          />
        </Box>
      </Paper>

      {/* Panneau droit : détail */}
      <Box sx={{ flex: 1, p: 3, overflow: "auto" }}>
        {extensionSel ? (
          <ExtensionDetail
            rack={extensionSel} automates={automates} catalogue={catalogue}
            onReload={load} onDelete={() => deleteExtension(extensionSel.id)}
          />
        ) : selectedAutomate && automateSel ? (
          <BilanAutomate automate={automateSel} racks={bilanRacks} catalogue={catalogue} signaux={signaux} onReload={load} onExport={exportXlsx} onDelete={() => deleteAutomate(automateSel)} />
        ) : rack && selectedSlot !== null ? (
          <CardDetail
            rack={rack} slotIndex={selectedSlot} catalogue={catalogue} signaux={signaux}
            addressMap={addressMap}
            onReload={load}
            onMove={(d) => moveSlot(rack.id, selectedSlot, selectedSlot + d)}
            onDelete={deleteSelectedSlot}
            onCopy={copyCard}
          />
        ) : (
          <Box sx={{ textAlign: "center", color: "text.secondary", mt: 8 }}>
            <Typography variant="h2">📟</Typography>
            <Typography>Sélectionnez une carte dans l&apos;arborescence</Typography>
            {!hasAutomate && (
              <Button sx={{ mt: 2 }} variant="contained" onClick={openAutomateDialog}>🎛️ Créer un automate</Button>
            )}
          </Box>
        )}
      </Box>

      <AddRackDialog
        open={rackDialog.open} mode={rackDialog.mode}
        onClose={() => setRackDialog((d) => ({ ...d, open: false }))}
        catalogue={catalogue} racks={racks} onCreate={onCreateRack}
      />
      <AddCardDialog
        open={addCardOpen} onClose={() => setAddCardOpen(false)}
        racks={racks} catalogue={catalogue} defaultRackId={selectedRack} onAdd={onAddCard}
      />
    </Box>
  );
}

function BilanAutomate({ automate, racks, catalogue, signaux, onReload, onExport, onDelete }: { automate: Rack; racks: Rack[]; catalogue: Carte[]; signaux: Signal[]; onReload: () => void; onExport: () => void; onDelete: () => void }) {
  const { toast } = useToast();
  const cpu0 = automate.slots[0] ? catalogue.find((c) => c.id === automate.slots[0].carte_id) : null;
  const nomCpu = (cpu0 && extractCpuShort(cpu0.description)) || "PLC";
  const rackNums = new Set(racks.map((r) => r.numero));

  // Renommage de l'automate (PLC) et de son armoire principale.
  const [nom, setNom] = React.useState(automate.nom);
  const [armoire, setArmoire] = React.useState(automate.armoire || "");
  React.useEffect(() => { setNom(automate.nom); setArmoire(automate.armoire || ""); }, [automate.id, automate.nom, automate.armoire]);
  const saveRename = async () => {
    if (nom.trim() === automate.nom && armoire.trim() === (automate.armoire || "")) return;
    await API.updateRack(automate.id, { nom: nom.trim() || automate.nom, armoire: armoire.trim() });
    toast("Renommé", "success");
    onReload();
  };

  const total: Record<string, number> = {};
  TYPES_ES.forEach((t) => (total[t] = 0));
  racks.forEach((r) => r.slots.forEach((slot) => {
    let tc: string, nb: number;
    if (slot.virtuel) { tc = slot.type_virtuel || ""; nb = slot.nb_voies_virtuel || 0; }
    else { const c = catalogue.find((x) => x.id === slot.carte_id); tc = c?.type || ""; nb = c?.nb_voies || 0; }
    if (total[tc] !== undefined) total[tc] += nb;
  }));

  return (
    <Box>
      <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h2" gutterBottom>Bilan E/S — {nomCpu} : {automate.nom}</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 1, alignItems: { sm: "center" } }}>
            <TextField size="small" label="Nom de l'automate (PLC)" value={nom} onChange={(e) => setNom(e.target.value)} onBlur={saveRename} sx={{ minWidth: 220 }} />
            <TextField size="small" label="Armoire principale" value={armoire} onChange={(e) => setArmoire(e.target.value)} onBlur={saveRename} placeholder={automate.nom} sx={{ minWidth: 220 }} />
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {racks.length} armoire(s) : {racks.map((r) => r.nom).join(", ")}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          <Button variant="contained" size="small" onClick={onExport}>📥 Export .xlsx</Button>
          <Button variant="contained" color="error" size="small" onClick={onDelete}>
            🗑️ Supprimer l&apos;automate
          </Button>
        </Stack>
      </Stack>
      <Paper variant="outlined" sx={{ maxWidth: 560 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Type</TableCell><TableCell align="right">Total</TableCell>
              <TableCell align="right">Utilisés</TableCell><TableCell align="right">Réserve</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {TYPES_ES.map((t) => {
              const used = signaux.filter((s) => s.type === t && !s.reserve && s.tag && rackNums.has(s.rack)).length;
              const tot = total[t];
              return (
                <TableRow key={t}>
                  <TableCell>{TYPE_LABELS[t]}</TableCell>
                  <TableCell align="right">{tot}</TableCell>
                  <TableCell align="right">{used}</TableCell>
                  <TableCell align="right">{tot - used} {tot ? `(${Math.round(((tot - used) / tot) * 100)}%)` : ""}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>

      <AdressageRacks racks={racks} onReload={onReload} />
    </Box>
  );
}

const ADDR_FIELDS = [
  { key: "startI", label: "Début I", def: "di" },
  { key: "startQ", label: "Début Q", def: "dq" },
  { key: "startIW", label: "Début IW", def: "ai" },
  { key: "startQW", label: "Début QW", def: "aq" },
] as const;

function RackAddrInput({ value, placeholder, onSave }: { value: number | undefined; placeholder: string; onSave: (raw: string) => void }) {
  const initial = value === undefined ? "" : String(value);
  const [val, setVal] = React.useState(initial);
  React.useEffect(() => { setVal(value === undefined ? "" : String(value)); }, [value]);
  return (
    <TextField
      size="small" variant="standard" type="number" value={val} placeholder={placeholder}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => { if (val !== initial) onSave(val); }}
      sx={{ width: 68 }} slotProps={{ htmlInput: { style: { textAlign: "center" } } }}
    />
  );
}

function AdressageRacks({ racks, onReload }: { racks: Rack[]; onReload: () => void }) {
  const { toast } = useToast();
  const save = async (rackId: string, key: string, raw: string) => {
    const value = raw.trim() === "" ? null : Number(raw);
    await API.updateRack(rackId, { [key]: value });
    toast("Adressage mis à jour", "success");
    onReload();
  };
  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="overline">Adresses de début par rack</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
        Octet de départ par type (I0.0 = 0, IW60 = 60). Laisser vide = adressage automatique.
        Les adresses des signaux du rack sont recalculées automatiquement.
      </Typography>
      <Paper variant="outlined" sx={{ maxWidth: 640 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Rack</TableCell>
              {ADDR_FIELDS.map((f) => <TableCell key={f.key} align="center" sx={{ whiteSpace: "nowrap" }}>{f.label}</TableCell>)}
            </TableRow>
          </TableHead>
          <TableBody>
            {racks.map((r) => {
              const auto = rackAutoStart(rackBase(racks, r));
              return (
                <TableRow key={r.id}>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{r.nom}{r.type === "extension" ? " (ext.)" : ""}</TableCell>
                  {ADDR_FIELDS.map((f) => (
                    <TableCell key={f.key} align="center">
                      <RackAddrInput value={r[f.key]} placeholder={String(auto[f.def])} onSave={(raw) => save(r.id, f.key, raw)} />
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
}
