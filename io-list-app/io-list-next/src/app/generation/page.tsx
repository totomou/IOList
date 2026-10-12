"use client";
import * as React from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Divider from "@mui/material/Divider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Switch from "@mui/material/Switch";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { API } from "@/lib/apiClient";
import type { Rack, Signal, EsType } from "@/lib/domain";
import { extractCpuShort, TYPES_ES, TYPE_LABELS } from "@/lib/constants";
import { genSclDb, genTiaTagXml, type AnalogType, type SiemensGenOptions } from "@/lib/generators/siemens";
import { genOpennessScript, opennessReadme } from "@/lib/generators/openness";
import { winccTextLists, winccPreview, type WinccData } from "@/lib/generators/wincc";
import { useToast } from "@/components/common/ToastProvider";
import { activeProjectName, sanitizeFilename } from "@/lib/projectName";

type Format = "scl" | "xml";
// Cibles IHM disponibles par marque (ready = format implémenté)
const HMI_TARGETS = [
  { id: "wincc", label: "Siemens WinCC Unified (listes de textes)", brands: ["Siemens"], ready: true },
  { id: "vijeo", label: "Schneider Vijeo / EcoStruxure OTE", brands: ["Schneider"], ready: false },
  { id: "weintek", label: "Weintek (KEP) — EasyBuilder Pro", brands: ["Siemens", "Schneider", "Wago"], ready: false },
];

interface Groupe { key: string; label: string; fileBase: string; plcName: string; brand: string; signaux: Signal[]; }
interface GenItem { name: string; text?: string; buffer?: ArrayBuffer; }
const sanitizeFile = (s: string) => (s || "automate").replace(/[^A-Za-z0-9_\-]+/g, "_").replace(/^_+|_+$/g, "") || "automate";

// ─── « Enregistrer sous » via File System Access API (Chrome/Edge), repli téléchargement ───
type SaveHandle = { createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> };
type SavePicker = (opts: { suggestedName?: string; id?: string; startIn?: string; types?: { description: string; accept: Record<string, string[]> }[] }) => Promise<SaveHandle>;

function acceptFor(filename: string): { description: string; accept: Record<string, string[]> } {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  const map: Record<string, { description: string; accept: Record<string, string[]> }> = {
    ".zip": { description: "Archive ZIP", accept: { "application/zip": [".zip"] } },
    ".xlsx": { description: "Classeur Excel", accept: { "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"] } },
    ".scl": { description: "Source SCL", accept: { "text/plain": [".scl"] } },
    ".xml": { description: "Fichier XML", accept: { "application/xml": [".xml"] } },
  };
  return map[ext] || { description: "Fichier", accept: { "application/octet-stream": [ext || ".dat"] } };
}

/** Ouvre le sélecteur « Enregistrer sous ». À appeler AVANT tout await (geste utilisateur).
 *  Retourne un handle, "fallback" (API absente) ou null (annulé par l'utilisateur). */
async function pickSaveHandle(filename: string): Promise<SaveHandle | "fallback" | null> {
  const picker = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  if (!picker) return "fallback";
  try {
    // `id` fait mémoriser le dernier dossier par le navigateur ; `startIn` = dossier initial sinon.
    return await picker({ suggestedName: filename, id: "io-list-gen", startIn: "downloads", types: [acceptFor(filename)] });
  } catch (e) {
    if ((e as DOMException)?.name === "AbortError") return null; // annulé
    return "fallback";
  }
}

async function writeHandle(handle: SaveHandle, blob: Blob): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

export default function GenerationPage() {
  const { toast } = useToast();
  const [signaux, setSignaux] = React.useState<Signal[]>([]);
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<{ id: string; description: string; marque: string }[]>([]);
  const [selection, setSelection] = React.useState("ALL");
  const [selectedTypes, setSelectedTypes] = React.useState<EsType[]>([...TYPES_ES]);
  // Code automate
  const [genPlc, setGenPlc] = React.useState(true);
  const [format, setFormat] = React.useState<Format>("scl");
  const [analogType, setAnalogType] = React.useState<AnalogType>("Real");
  const [tiaVersion, setTiaVersion] = React.useState("V17");
  const [includeUntagged, setIncludeUntagged] = React.useState(false);
  // Ressources IHM
  const [genHmi, setGenHmi] = React.useState(false);
  const [hmiTargetId, setHmiTargetId] = React.useState("wincc");
  const [output, setOutput] = React.useState("");
  const [projet, setProjet] = React.useState("");

  const toggleType = (t: EsType) => setSelectedTypes((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));

  React.useEffect(() => {
    Promise.all([API.getSignaux(), API.getRacks(), API.getCatalogue()]).then(([s, r, c]) => { setSignaux(s); setRacks(r); setCatalogue(c); });
    activeProjectName().then((n) => setProjet(sanitizeFilename(n)));
  }, []);

  const groupes = React.useMemo<Groupe[]>(() => {
    const principals = racks.filter((r) => r.type === "principal");
    const res: Groupe[] = [];
    const assigned = new Set<number>();
    for (const p of principals) {
      const nums = new Set<number>([p.numero, ...racks.filter((r) => r.type === "extension" && r.automate_id === p.id).map((r) => r.numero)]);
      nums.forEach((n) => assigned.add(n));
      const cpu = p.slots[0] ? catalogue.find((c) => c.id === p.slots[0].carte_id) : null;
      const cpuShort = (cpu && extractCpuShort(cpu.description)) || "";
      res.push({ key: p.id, label: cpuShort ? `${cpuShort} : ${p.nom}` : p.nom, fileBase: sanitizeFile(p.nom), plcName: p.nom, brand: cpu?.marque || "", signaux: signaux.filter((s) => nums.has(s.rack)) });
    }
    const orphan = signaux.filter((s) => !assigned.has(s.rack));
    if (orphan.length) res.push({ key: "ORPHAN", label: "Non rattaché", fileBase: "Non_rattache", plcName: "PLC", brand: "", signaux: orphan });
    return res;
  }, [racks, signaux, catalogue]);

  const groupHasSel = (g: Groupe) => g.signaux.some((s) => selectedTypes.includes(s.type as EsType));
  const selectedGroupes = selection === "ALL" ? groupes.filter(groupHasSel) : groupes.filter((g) => g.key === selection);
  const brands = Array.from(new Set(selectedGroupes.map((g) => g.brand).filter(Boolean)));
  const singleBrand = brands.length === 1 ? brands[0] : "";

  // Cible PLC (déterminée par la marque)
  const plcTargetLabel = singleBrand === "Siemens" ? "Siemens TIA Portal" : singleBrand === "Schneider" ? "Schneider Control Expert (à venir)" : brands.length > 1 ? "selon la marque de chaque automate" : "—";
  const plcReady = (b: string) => b === "Siemens"; // seul TIA est implémenté

  // Cibles IHM disponibles (filtrées par marque)
  const hmiTargets = HMI_TARGETS.filter((t) => brands.length === 0 || brands.every((b) => t.brands.includes(b)));
  const hmiTarget = HMI_TARGETS.find((t) => t.id === hmiTargetId);
  React.useEffect(() => {
    if (!hmiTargets.some((t) => t.id === hmiTargetId)) setHmiTargetId((hmiTargets.find((t) => t.ready) || hmiTargets[0])?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, groupes.length]);

  const optsTia = (g: Groupe): SiemensGenOptions => ({ analogType, includeUntagged, name: g.fileBase, tiaVersion, types: selectedTypes });
  const winccData = (g: Groupe): WinccData => winccTextLists(g.signaux, { plcName: g.plcName, types: selectedTypes });
  const winccBuffer = (g: Groupe): ArrayBuffer => {
    const d = winccData(g);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(d.textList), "TextList");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(d.textListEntry), "TextListEntry");
    return XLSX.write(wb, { type: "array", bookType: "xlsx" });
  };

  // Items produits pour un automate (code + IHM selon cases cochées et marque)
  const itemsFor = (g: Groupe): GenItem[] => {
    const items: GenItem[] = [];
    if (genPlc && g.brand === "Siemens") {
      const text = format === "scl" ? genSclDb(g.signaux, optsTia(g)) : genTiaTagXml(g.signaux, optsTia(g));
      items.push({ name: `${g.fileBase}.${format === "scl" ? "scl" : "xml"}`, text });
    }
    if (genHmi && hmiTargetId === "wincc" && g.brand === "Siemens") {
      items.push({ name: `${projet ? projet + "_" : ""}${g.fileBase}_WinCC.xlsx`, buffer: winccBuffer(g), text: winccPreview(winccData(g)) });
    }
    return items;
  };

  const totalSelSig = selectedGroupes.reduce((n, g) => n + g.signaux.filter((s) => selectedTypes.includes(s.type as EsType)).length, 0);
  const allItems = selectedGroupes.flatMap((g) => itemsFor(g).map((it) => ({ g, it })));
  const canGen = totalSelSig > 0 && allItems.length > 0;

  // Avertissements (cases cochées mais cibles non prêtes)
  const plcSkipped = genPlc && selectedGroupes.some((g) => g.brand && !plcReady(g.brand));
  const hmiSkipped = genHmi && (!hmiTarget?.ready || selectedGroupes.some((g) => g.brand === "Schneider"));

  const generate = () => {
    if (!canGen) { toast("Rien à générer (coche une sortie prête et sélectionne des E/S)", "error"); return; }
    const parts = allItems.map(({ g, it }) => `// ===== ${g.label} → ${it.name} =====\r\n\r\n${it.text ?? "(fichier binaire .xlsx)"}`);
    setOutput(parts.join("\r\n\r\n\r\n"));
    toast(`${allItems.length} fichier(s) prêts`, "success");
  };

  const triggerDownload = (blob: Blob, filename: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); };
  // BOM UTF-8 sur les fichiers texte lus en ANSI par défaut (TIA/éditeurs Windows) → accents corrects.
  // Le XML n'en a pas besoin (il déclare encoding="utf-8").
  const withBom = (name: string, text: string) => (/\.(scl|ps1|txt)$/i.test(name) ? "﻿" + text : text);
  const itemBlob = (it: GenItem): Blob => it.buffer ? new Blob([it.buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }) : new Blob([withBom(it.name, it.text ?? "")], { type: "text/plain;charset=utf-8" });

  const download = async () => {
    if (!canGen) return;
    const single = allItems.length === 1;
    const name = single ? allItems[0].it.name : `${projet ? projet + "_" : ""}Generation.zip`;
    const handle = await pickSaveHandle(name); // ouvrir le sélecteur d'abord (geste utilisateur)
    if (handle === null) return; // annulé
    let blob: Blob;
    if (single) blob = itemBlob(allItems[0].it);
    else {
      const zip = new JSZip();
      allItems.forEach(({ it }) => zip.file(it.name, it.buffer ?? withBom(it.name, it.text ?? "")));
      blob = await zip.generateAsync({ type: "blob" });
    }
    if (handle === "fallback") { triggerDownload(blob, name); toast("Navigateur sans « Enregistrer sous » : fichier téléchargé (dossier Téléchargements)", "info"); }
    else { await writeHandle(handle, blob); toast("Enregistré", "success"); }
  };

  const opennessZip = async () => {
    const siemensGroups = selectedGroupes.filter((g) => g.brand === "Siemens");
    if (!siemensGroups.length || !totalSelSig) { toast("Aucun automate Siemens sélectionné", "error"); return; }
    const name = `${projet ? projet + "_" : ""}Openness_TIA_${tiaVersion}.zip`;
    const handle = await pickSaveHandle(name); // ouvrir le sélecteur d'abord (geste utilisateur)
    if (handle === null) return; // annulé
    const zip = new JSZip();
    siemensGroups.forEach((g) => {
      zip.file(`${g.fileBase}_tags.xml`, genTiaTagXml(g.signaux, optsTia(g)));
      zip.file(`${g.fileBase}.scl`, withBom(`${g.fileBase}.scl`, genSclDb(g.signaux, optsTia(g))));
    });
    zip.file("Import_TIA.ps1", withBom("Import_TIA.ps1", genOpennessScript({ tiaVersion, plcName: "" })));
    zip.file("LISEZ-MOI.txt", withBom("LISEZ-MOI.txt", opennessReadme(tiaVersion)));
    const blob = await zip.generateAsync({ type: "blob" });
    if (handle === "fallback") { triggerDownload(blob, name); toast("Navigateur sans « Enregistrer sous » : paquet téléchargé (dossier Téléchargements)", "info"); }
    else { await writeHandle(handle, blob); toast("Paquet Openness enregistré", "success"); }
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🛠️ Génération de code</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack spacing={2}>
          <TextField select size="small" label="Automate à générer" value={selection} onChange={(e) => setSelection(e.target.value)} sx={{ minWidth: 340 }}>
            <MenuItem value="ALL">Tous (un fichier par automate)</MenuItem>
            {groupes.map((g) => <MenuItem key={g.key} value={g.key}>{g.label}{g.brand ? ` · ${g.brand}` : ""} ({g.signaux.length} E/S)</MenuItem>)}
          </TextField>
          {brands.length > 0 && (
            <Box>{brands.map((b) => <Chip key={b} size="small" label={b} sx={{ mr: 1 }} />)}{brands.length > 1 && <Typography component="span" variant="body2" color="text.secondary">marques mixtes</Typography>}</Box>
          )}
          <Box>
            <Typography variant="caption" color="text.secondary">Types d&apos;E/S</Typography>
            <Stack direction="row" sx={{ flexWrap: "wrap" }}>
              {TYPES_ES.map((t) => <FormControlLabel key={t} control={<Checkbox size="small" checked={selectedTypes.includes(t)} onChange={() => toggleType(t)} />} label={TYPE_LABELS[t]} />)}
            </Stack>
          </Box>
        </Stack>
      </Paper>

      {/* Section CODE AUTOMATE */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <FormControlLabel
          control={<Switch checked={genPlc} onChange={(e) => setGenPlc(e.target.checked)} />}
          label={<Typography variant="h2" sx={{ m: 0 }}>🎛️ Code automate</Typography>}
        />
        {genPlc && (
          <Box sx={{ pl: 1, mt: 1 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Cible : <b>{plcTargetLabel}</b></Typography>
            {singleBrand === "Siemens" || brands.length === 0 ? (
              <Stack spacing={2}>
                <Box>
                  <ToggleButtonGroup exclusive size="small" value={format} onChange={(_e, v) => v && setFormat(v)}>
                    <ToggleButton value="scl">Bloc SCL (.scl)</ToggleButton>
                    <ToggleButton value="xml">XML (Openness)</ToggleButton>
                  </ToggleButtonGroup>
                </Box>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField select size="small" label="Type analogique (AI/AO)" value={analogType} onChange={(e) => setAnalogType(e.target.value as AnalogType)} sx={{ minWidth: 200 }}>
                    {["Real", "Int", "Word"].map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                  </TextField>
                  {format === "xml" && (
                    <TextField select size="small" label="Version TIA" value={tiaVersion} onChange={(e) => setTiaVersion(e.target.value)} sx={{ minWidth: 140 }}>
                      {["V15_1", "V16", "V17", "V18", "V19", "V20"].map((v) => <MenuItem key={v} value={v}>{v.replace("_", ".")}</MenuItem>)}
                    </TextField>
                  )}
                </Stack>
                {format === "xml" && <FormControlLabel control={<Checkbox checked={includeUntagged} onChange={(e) => setIncludeUntagged(e.target.checked)} />} label="Inclure les voies sans tag (réserves) — XML" />}
                <Box><Button size="small" variant="outlined" color="secondary" onClick={opennessZip} disabled={!totalSelSig}>📦 Paquet Openness (XML + SCL + script) — enregistrer sous</Button></Box>
              </Stack>
            ) : (
              <Alert severity="info">Génération code <b>{singleBrand || "cette marque"}</b> pas encore implémentée — envoie un export XML de variables Control Expert et je l&apos;ajoute.</Alert>
            )}
          </Box>
        )}
      </Paper>

      {/* Section RESSOURCES IHM */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <FormControlLabel
          control={<Switch checked={genHmi} onChange={(e) => setGenHmi(e.target.checked)} />}
          label={<Typography variant="h2" sx={{ m: 0 }}>🖥️ Ressources IHM</Typography>}
        />
        {genHmi && (
          <Box sx={{ pl: 1, mt: 1 }}>
            <TextField select size="small" label="IHM cible" value={hmiTargetId} onChange={(e) => setHmiTargetId(e.target.value)} sx={{ minWidth: 340 }}>
              {hmiTargets.length === 0 && <MenuItem value="">Aucune IHM pour cette marque</MenuItem>}
              {hmiTargets.map((t) => <MenuItem key={t.id} value={t.id}>{t.label}{t.ready ? "" : " — à venir"}</MenuItem>)}
            </TextField>
            {hmiTarget && !hmiTarget.ready && (
              <Alert severity="info" sx={{ mt: 1 }}>IHM <b>{hmiTarget.label}</b> — format à finaliser. Envoie un export exemple ({hmiTargetId === "weintek" ? "variables Weintek EasyBuilder Pro" : "Vijeo/EOTE"}) et je l&apos;ajoute.</Alert>
            )}
          </Box>
        )}
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="contained" onClick={generate} disabled={!canGen}>⚙️ Générer ({allItems.length} fichier(s))</Button>
          <Button variant="outlined" onClick={download} disabled={!canGen}>💾 Enregistrer sous{allItems.length > 1 ? " (.zip)" : ""}</Button>
        </Stack>
        {(plcSkipped || hmiSkipped) && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            Certaines sorties ne sont pas encore disponibles pour la marque sélectionnée et seront ignorées
            {plcSkipped ? " (code Schneider)" : ""}{hmiSkipped ? " (IHM non prête)" : ""}.
          </Alert>
        )}
      </Paper>

      {output && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h2" gutterBottom>Aperçu</Typography>
          <Box component="pre" sx={{ m: 0, p: 2, bgcolor: "#1e1e1e", color: "#d4d4d4", borderRadius: 1, overflow: "auto", maxHeight: 480, fontSize: 12, fontFamily: "Consolas, monospace" }}>{output}</Box>
        </Paper>
      )}
    </Container>
  );
}
