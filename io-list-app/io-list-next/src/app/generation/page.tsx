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
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { API } from "@/lib/apiClient";
import type { Rack, Signal, EsType } from "@/lib/domain";
import { extractCpuShort, TYPES_ES, TYPE_LABELS } from "@/lib/constants";
import { genSclDb, genTiaTagXml, type AnalogType, type SiemensGenOptions } from "@/lib/generators/siemens";
import { genOpennessScript, opennessReadme } from "@/lib/generators/openness";
import { winccTextLists, winccPreview, type WinccData } from "@/lib/generators/wincc";
import { useToast } from "@/components/common/ToastProvider";

type Target = "tia" | "wincc";
type Format = "scl" | "xml";

interface Groupe { key: string; label: string; fileBase: string; plcName: string; signaux: Signal[]; }

const sanitizeFile = (s: string) => (s || "automate").replace(/[^A-Za-z0-9_\-]+/g, "_").replace(/^_+|_+$/g, "") || "automate";

export default function GenerationPage() {
  const { toast } = useToast();
  const [signaux, setSignaux] = React.useState<Signal[]>([]);
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<{ id: string; description: string }[]>([]);
  const [target, setTarget] = React.useState<Target>("tia");
  const [format, setFormat] = React.useState<Format>("scl");
  const [analogType, setAnalogType] = React.useState<AnalogType>("Real");
  const [tiaVersion, setTiaVersion] = React.useState("V17");
  const [includeUntagged, setIncludeUntagged] = React.useState(false);
  const [selection, setSelection] = React.useState("ALL");
  const [selectedTypes, setSelectedTypes] = React.useState<EsType[]>([...TYPES_ES]);
  const [output, setOutput] = React.useState("");

  const toggleType = (t: EsType) =>
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  React.useEffect(() => {
    Promise.all([API.getSignaux(), API.getRacks(), API.getCatalogue()]).then(([s, r, c]) => {
      setSignaux(s); setRacks(r); setCatalogue(c);
    });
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
      const sig = signaux.filter((s) => nums.has(s.rack));
      res.push({ key: p.id, label: cpuShort ? `${cpuShort} : ${p.nom}` : p.nom, fileBase: sanitizeFile(p.nom), plcName: p.nom, signaux: sig });
    }
    const orphan = signaux.filter((s) => !assigned.has(s.rack));
    if (orphan.length) res.push({ key: "ORPHAN", label: "Non rattaché", fileBase: "Non_rattache", plcName: "PLC", signaux: orphan });
    return res;
  }, [racks, signaux, catalogue]);

  const ext = format === "scl" ? "scl" : "xml";
  const optsTia = (g: Groupe): SiemensGenOptions => ({ analogType, includeUntagged, name: g.fileBase, tiaVersion, types: selectedTypes });
  const winccData = (g: Groupe): WinccData => winccTextLists(g.signaux, { plcName: g.plcName, types: selectedTypes });

  const fileName = (g: Groupe) => (target === "tia" ? `${g.fileBase}.${ext}` : `${g.fileBase}_WinCC.xlsx`);

  const genText = (g: Groupe): string =>
    target === "tia"
      ? (format === "scl" ? genSclDb(g.signaux, optsTia(g)) : genTiaTagXml(g.signaux, optsTia(g)))
      : winccPreview(winccData(g));

  const winccArrayBuffer = (g: Groupe): ArrayBuffer => {
    const data = winccData(g);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.textList), "TextList");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data.textListEntry), "TextListEntry");
    return XLSX.write(wb, { type: "array", bookType: "xlsx" });
  };

  const groupHasSel = (g: Groupe) => g.signaux.some((s) => selectedTypes.includes(s.type as EsType));
  const selectedGroupes = selection === "ALL" ? groupes.filter(groupHasSel) : groupes.filter((g) => g.key === selection);
  const totalSelSig = selectedGroupes.reduce((n, g) => n + g.signaux.filter((s) => selectedTypes.includes(s.type as EsType)).length, 0);
  const selCount = (g: Groupe) => g.signaux.filter((s) => selectedTypes.includes(s.type as EsType)).length;

  const generate = () => {
    if (!selectedGroupes.length) { toast("Aucun signal pour cette sélection", "error"); return; }
    if (selection === "ALL") {
      const parts = selectedGroupes.map((g) => `// ===== Automate : ${g.label} → ${fileName(g)} (${selCount(g)} E/S) =====\r\n\r\n${genText(g)}`);
      setOutput(parts.join("\r\n\r\n\r\n"));
      toast(`${selectedGroupes.length} fichier(s) prêts`, "success");
    } else {
      setOutput(genText(selectedGroupes[0]));
      toast(`${selCount(selectedGroupes[0])} E/S`, "success");
    }
  };

  const opennessZip = async () => {
    if (!selectedGroupes.length) { toast("Aucun signal pour cette sélection", "error"); return; }
    const zip = new JSZip();
    selectedGroupes.forEach((g) => {
      zip.file(`${g.fileBase}_tags.xml`, genTiaTagXml(g.signaux, optsTia(g)));
      zip.file(`${g.fileBase}.scl`, genSclDb(g.signaux, optsTia(g)));
    });
    zip.file("Import_TIA.ps1", genOpennessScript({ tiaVersion, plcName: "" }));
    zip.file("LISEZ-MOI.txt", opennessReadme(tiaVersion));
    const blob = await zip.generateAsync({ type: "blob" });
    triggerDownload(blob, `Openness_TIA_${tiaVersion}.zip`);
    toast("Paquet Openness téléchargé (XML + SCL + script)", "success");
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };

  const groupBlob = (g: Groupe): Blob =>
    target === "tia"
      ? new Blob([genText(g)], { type: "text/plain;charset=utf-8" })
      : new Blob([winccArrayBuffer(g)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });

  const download = async () => {
    if (!selectedGroupes.length) { toast("Aucun signal pour cette sélection", "error"); return; }
    if (selection === "ALL" && selectedGroupes.length > 1) {
      const zip = new JSZip();
      selectedGroupes.forEach((g) => zip.file(fileName(g), target === "tia" ? genText(g) : winccArrayBuffer(g)));
      const blob = await zip.generateAsync({ type: "blob" });
      triggerDownload(blob, `Generation_${target === "tia" ? "TIA_" + format : "WinCC"}.zip`);
      toast(`${selectedGroupes.length} fichiers (zip)`, "success");
    } else {
      const g = selectedGroupes[0];
      triggerDownload(groupBlob(g), fileName(g));
    }
  };

  const isAll = selection === "ALL" && selectedGroupes.length > 1;

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🛠️ Génération de code</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>Source</Typography>
        <Typography variant="body2" color="text.secondary">
          {signaux.length} signal(aux) · {groupes.filter((g) => g.key !== "ORPHAN").length} automate(s)
          {groupes.some((g) => g.key === "ORPHAN") ? " · des signaux non rattachés" : ""}
        </Typography>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Box sx={{ mb: 2 }}>
          <Typography variant="caption" color="text.secondary">Cible</Typography>
          <Box>
            <ToggleButtonGroup exclusive size="small" value={target} onChange={(_e, v) => { if (v) { setTarget(v); setOutput(""); } }}>
              <ToggleButton value="tia">Siemens TIA — variables PLC</ToggleButton>
              <ToggleButton value="wincc">Siemens WinCC Unified — listes de textes</ToggleButton>
            </ToggleButtonGroup>
          </Box>
        </Box>

        <Stack spacing={2}>
          <TextField select size="small" label="Automate à générer" value={selection} onChange={(e) => setSelection(e.target.value)} sx={{ minWidth: 320 }}>
            <MenuItem value="ALL">Tous (un fichier par automate → .zip)</MenuItem>
            {groupes.map((g) => (
              <MenuItem key={g.key} value={g.key}>{g.label} ({g.signaux.length} E/S)</MenuItem>
            ))}
          </TextField>

          <Box>
            <Typography variant="caption" color="text.secondary">Types d&apos;E/S à générer</Typography>
            <Stack direction="row" sx={{ flexWrap: "wrap" }}>
              {TYPES_ES.map((t) => (
                <FormControlLabel key={t} control={<Checkbox size="small" checked={selectedTypes.includes(t)} onChange={() => toggleType(t)} />} label={TYPE_LABELS[t]} />
              ))}
            </Stack>
          </Box>

          {target === "tia" ? (
            <>
              <Box>
                <Typography variant="caption" color="text.secondary">Format</Typography>
                <Box>
                  <ToggleButtonGroup exclusive size="small" value={format} onChange={(_e, v) => v && setFormat(v)}>
                    <ToggleButton value="scl">Bloc SCL (.scl)</ToggleButton>
                    <ToggleButton value="xml">XML (Openness)</ToggleButton>
                  </ToggleButtonGroup>
                </Box>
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
              {format === "xml" && (
                <FormControlLabel control={<Checkbox checked={includeUntagged} onChange={(e) => setIncludeUntagged(e.target.checked)} />} label="Inclure les voies sans tag (réserves) — XML" />
              )}
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Sortie : classeur <b>.xlsx</b> (feuilles <b>TextList</b> + <b>TextListEntry</b>) importable dans WinCC Unified.
              Le préfixe de liste est le nom de l&apos;automate (ex. <code>{groupes[0]?.plcName || "PLC01"}\EntreesTOR_IHM</code>).
              Texte : <code>localisation-description(tag)</code>, et <code>-reserve(adresse)</code> pour les réserves.
            </Typography>
          )}

          <Stack direction="row" spacing={2}>
            <Button variant="contained" onClick={generate} disabled={!totalSelSig}>⚙️ Générer ({totalSelSig} E/S)</Button>
            <Button variant="outlined" onClick={download} disabled={!totalSelSig}>📥 Télécharger{isAll ? " (.zip)" : ""}</Button>
            {target === "tia" && (
              <Button variant="outlined" color="secondary" onClick={opennessZip} disabled={!totalSelSig} title="XML + SCL + script PowerShell d'import dans TIA Portal">
                📦 Paquet Openness (.zip)
              </Button>
            )}
          </Stack>
        </Stack>
      </Paper>

      {output && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="h2" gutterBottom>Aperçu{target === "wincc" ? " (entrées des listes)" : ""}</Typography>
          <Box component="pre" sx={{ m: 0, p: 2, bgcolor: "#1e1e1e", color: "#d4d4d4", borderRadius: 1, overflow: "auto", maxHeight: 480, fontSize: 12, fontFamily: "Consolas, monospace" }}>{output}</Box>
        </Paper>
      )}
    </Container>
  );
}
