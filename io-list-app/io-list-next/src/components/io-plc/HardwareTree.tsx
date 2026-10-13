"use client";
import * as React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowRightIcon from "@mui/icons-material/KeyboardArrowRight";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import LockIcon from "@mui/icons-material/Lock";
import MemoryIcon from "@mui/icons-material/Memory";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import Tooltip from "@mui/material/Tooltip";
import type { Carte, Rack, Slot, Signal } from "@/lib/domain";
import { TYPE_LABELS_COURT, TYPE_COLORS, extractCpuShort, extractCardShort, virtuelLabel } from "@/lib/constants";
import { selectedAssocies } from "@/lib/panier";

/** Couleur de fond d'une carte = couleur du 1er produit associé actif qui en définit une (sinon aucune). */
function cardBgColor(card: Carte | undefined, slot: Slot): string | undefined {
  if (!card) return undefined;
  const hit = selectedAssocies(card, slot).find((p) => p.couleur && p.couleur.trim());
  return hit?.couleur;
}

interface Props {
  racks: Rack[];
  catalogue: Carte[];
  signaux: Signal[];
  selectedRack: string | null;
  selectedSlot: number | null;
  selectedAutomate: string | null;
  selectedExtension: string | null;
  onSelectAutomate: (rackId: string) => void;
  onSelectExtension: (rackId: string) => void;
  onSelectSlot: (rackId: string, slot: number) => void;
  onMoveSlot: (rackId: string, from: number, to: number) => void;
  onCopyCard?: (carteId: string) => void;
}

function Badge({ type }: { type: string }) {
  const label = TYPE_LABELS_COURT[type] || type.substring(0, 2);
  return (
    <Box component="span" sx={{
      bgcolor: TYPE_COLORS[type] || "#777", color: "#fff", fontSize: 11, fontWeight: 700,
      px: 0.75, py: 0.25, borderRadius: 1, minWidth: 30, textAlign: "center", display: "inline-block",
    }}>{label}</Box>
  );
}

function slotInfo(slot: Slot, catalogue: Carte[]) {
  if (slot.virtuel) {
    const tc = slot.type_virtuel || "?";
    return { tc, label: virtuelLabel(tc, slot.nb_voies_virtuel || 0), nbCh: slot.nb_voies_virtuel || 0 };
  }
  const c = catalogue.find((x) => x.id === slot.carte_id);
  if (c) return { tc: c.type, label: extractCardShort(c.description) || c.reference, nbCh: c.nb_voies };
  return { tc: "?", label: "—", nbCh: 0 };
}

/** Couleur du taux d'occupation : vide (gris), utilisé (vert), presque plein (orange), plein (rouge). */
function occColor(pct: number): string {
  if (pct >= 100) return "#d32f2f";
  if (pct >= 75) return "#ed6c02";
  if (pct > 0) return "#2e7d32";
  return "#9e9e9e";
}

export default function HardwareTree({
  racks, catalogue, signaux, selectedRack, selectedSlot, selectedAutomate, selectedExtension,
  onSelectAutomate, onSelectExtension, onSelectSlot, onMoveSlot, onCopyCard,
}: Props) {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>({});
  const dragSource = React.useRef<{ rackId: string; from: number } | null>(null);
  const [dropTarget, setDropTarget] = React.useState<string | null>(null);

  if (racks.length === 0) {
    return <Typography sx={{ p: 2, color: "text.secondary", textAlign: "center" }}>Aucun automate</Typography>;
  }

  const principals = racks.filter((r) => r.type === "principal");
  const extensions = racks.filter((r) => r.type === "extension");
  const childrenOf = (autoId: string) => extensions.filter((e) => e.automate_id === autoId);
  const orphans = extensions.filter((e) => !principals.some((p) => p.id === e.automate_id));

  const toggle = (key: string) => setCollapsed((p) => ({ ...p, [key]: !p[key] }));

  const onDrop = (rackId: string, targetIndex: number) => {
    const src = dragSource.current;
    setDropTarget(null);
    if (!src || src.rackId !== rackId) return;
    if (src.from === targetIndex) return;
    let dest = targetIndex;
    if (src.from < targetIndex) dest = targetIndex - 1;
    onMoveSlot(rackId, src.from, dest);
    dragSource.current = null;
  };

  const renderSlots = (rack: Rack) =>
    rack.slots.map((slot, i) => {
      const { tc, label, nbCh } = slotInfo(slot, catalogue);
      const used = signaux.filter((s) => s.rack === rack.numero && s.slot === i && !s.reserve && s.tag).length;
      const pct = nbCh ? Math.round((used / nbCh) * 100) : null;
      const selected = selectedRack === rack.id && selectedSlot === i;
      const locked = slot.verrouille;
      const dtKey = `${rack.id}:${i}`;
      const card = slot.virtuel ? undefined : catalogue.find((c) => c.id === slot.carte_id);
      const bg = cardBgColor(card, slot);
      return (
        <Box
          key={i}
          draggable={!locked}
          onDragStart={() => { dragSource.current = { rackId: rack.id, from: i }; }}
          onDragOver={(e) => { if (dragSource.current?.rackId === rack.id) { e.preventDefault(); setDropTarget(dtKey); } }}
          onDragLeave={() => setDropTarget((t) => (t === dtKey ? null : t))}
          onDrop={(e) => { e.preventDefault(); onDrop(rack.id, i); }}
          onClick={() => onSelectSlot(rack.id, i)}
          sx={{
            display: "flex", alignItems: "center", gap: 0.75, px: 1, py: 0.5, cursor: "pointer", borderRadius: 1,
            borderTop: "2px solid", borderTopColor: dropTarget === dtKey ? "primary.main" : "transparent",
            bgcolor: selected ? "action.selected" : (bg || "transparent"),
            "&:hover": { bgcolor: selected ? "action.selected" : (bg || "action.hover") },
          }}
        >
          {locked
            ? <LockIcon sx={{ fontSize: 14, color: "text.disabled" }} />
            : <DragIndicatorIcon sx={{ fontSize: 16, color: "text.disabled", cursor: "grab" }} />}
          <Badge type={tc} />
          <Typography sx={{ fontSize: 13, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</Typography>
          {!slot.virtuel && slot.carte_id && onCopyCard && (
            <Tooltip title="Copier cette carte">
              <IconButton
                size="small"
                onClick={(e) => { e.stopPropagation(); onCopyCard(slot.carte_id as string); }}
                sx={{ p: 0.25, opacity: 0.45, "&:hover": { opacity: 1 } }}
              >
                <ContentCopyIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          )}
          {pct === null ? (
            <Typography sx={{ fontSize: 11, color: "text.secondary" }}>{nbCh}ch</Typography>
          ) : (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
              <Typography sx={{ fontSize: 11, color: "text.secondary", whiteSpace: "nowrap" }}>{used}/{nbCh}</Typography>
              <Box component="span" title={`Taux d'occupation : ${pct}%`} sx={{
                bgcolor: occColor(pct), color: "#fff", fontSize: 10, fontWeight: 700,
                px: 0.5, py: 0.1, borderRadius: 1, minWidth: 34, textAlign: "center",
              }}>{pct}%</Box>
            </Box>
          )}
        </Box>
      );
    });

  const renderExtension = (ext: Rack) => {
    const open = !collapsed[ext.id];
    const sel = selectedExtension === ext.id;
    return (
      <Box key={ext.id} sx={{ ml: 2 }}>
        <Box
          onClick={() => onSelectExtension(ext.id)}
          sx={{
            display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.5, cursor: "pointer", borderRadius: 1,
            bgcolor: sel ? "action.selected" : "transparent",
            "&:hover": { bgcolor: sel ? "action.selected" : "action.hover" },
          }}
        >
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggle(ext.id); }}>
            {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
          </IconButton>
          <span>🟧</span>
          <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{ext.nom}</Typography>
        </Box>
        {open && <Box sx={{ ml: 2 }}>{renderSlots(ext)}</Box>}
      </Box>
    );
  };

  const renderAutomate = (auto: Rack) => {
    const open = !collapsed[auto.id];
    const cpu0 = auto.slots[0] ? catalogue.find((c) => c.id === auto.slots[0].carte_id) : null;
    const nomCpu = (cpu0 && extractCpuShort(cpu0.description)) || "PLC";
    const sel = selectedAutomate === auto.id;
    return (
      <Box key={auto.id} sx={{ mb: 0.5 }}>
        <Box
          onClick={() => onSelectAutomate(auto.id)}
          sx={{
            display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.75, cursor: "pointer", borderRadius: 1,
            bgcolor: sel ? "primary.main" : "transparent",
            color: sel ? "primary.contrastText" : "inherit",
            "&:hover": { bgcolor: sel ? "primary.main" : "action.hover" },
          }}
        >
          <IconButton size="small" sx={{ color: "inherit" }} onClick={(e) => { e.stopPropagation(); toggle(auto.id); }}>
            {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
          </IconButton>
          <MemoryIcon sx={{ fontSize: 18, color: "inherit" }} />
          <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{nomCpu} : {auto.nom}</Typography>
        </Box>
        {open && (
          <Box sx={{ ml: 2 }}>
            {renderMainArmoire(auto)}
            {childrenOf(auto.id).map(renderExtension)}
          </Box>
        )}
      </Box>
    );
  };

  // Armoire principale = le rack principal lui-même, affiché comme niveau intermédiaire (PLC → ARMOIRE → cartes)
  const renderMainArmoire = (auto: Rack) => {
    const key = auto.id + ":arm";
    const open = !collapsed[key];
    const sel = selectedAutomate === auto.id;
    const nomArmoire = auto.armoire || auto.nom;
    return (
      <Box>
        <Box
          onClick={() => onSelectAutomate(auto.id)}
          sx={{
            display: "flex", alignItems: "center", gap: 0.5, px: 1, py: 0.5, cursor: "pointer", borderRadius: 1,
            bgcolor: sel ? "action.selected" : "transparent",
            "&:hover": { bgcolor: sel ? "action.selected" : "action.hover" },
          }}
        >
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); toggle(key); }}>
            {open ? <KeyboardArrowDownIcon fontSize="small" /> : <KeyboardArrowRightIcon fontSize="small" />}
          </IconButton>
          <span>🟧</span>
          <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{nomArmoire}</Typography>
        </Box>
        {open && <Box sx={{ ml: 2 }}>{renderSlots(auto)}</Box>}
      </Box>
    );
  };

  return (
    <Box sx={{ userSelect: "none" }}>
      {principals.map(renderAutomate)}
      {orphans.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Typography sx={{ px: 1, fontSize: 11, color: "text.secondary", textTransform: "uppercase" }}>Extensions non rattachées</Typography>
          {orphans.map(renderExtension)}
        </Box>
      )}
    </Box>
  );
}
