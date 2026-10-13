"use client";
import * as React from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Autocomplete from "@mui/material/Autocomplete";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import DeleteIcon from "@mui/icons-material/Delete";
import * as XLSX from "xlsx";
import { API } from "@/lib/apiClient";
import type { Carte, Rack, Equipement } from "@/lib/domain";
import { isIpType, protocoleForMarque, TYPE_LABELS_COURT, extractCardShort } from "@/lib/constants";
import { exportFilename } from "@/lib/projectName";
import { mergeItems, expandCarteItems } from "@/lib/panier";
import { useToast } from "@/components/common/ToastProvider";
import { useConfirm } from "@/components/common/ConfirmProvider";

interface Row {
  key: string; source: "rack" | "equip";
  rackId?: string; slotIndex?: number;
  equipId?: string; ifaceIdx?: number; ifaceCount?: number;
  who: string; type: string; desc: string; reference: string; protocole: string;
  ip: string; mac: string; masque: string; passerelle: string;
}

const newId = () => "E" + Math.random().toString(36).slice(2, 9);

export default function PlanIpPage() {
  const { toast } = useToast();
  const confirm = useConfirm();
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<Carte[]>([]);
  const [equipements, setEquipements] = React.useState<Equipement[]>([]);
  const [ipMap, setIpMap] = React.useState<Record<string, string>>({});
  const [macMap, setMacMap] = React.useState<Record<string, string>>({});
  const [maskMap, setMaskMap] = React.useState<Record<string, string>>({});
  const [gwMap, setGwMap] = React.useState<Record<string, string>>({});
  const [newHmi, setNewHmi] = React.useState<Carte | null>(null);
  const [newNom, setNewNom] = React.useState("");

  const loadRacks = React.useCallback(() => API.getRacks().then(setRacks), []);
  React.useEffect(() => {
    loadRacks();
    API.getCatalogue().then(setCatalogue);
    API.getEquipements().then(setEquipements);
  }, [loadRacks]);

  const hmis = React.useMemo(() => catalogue.filter((c) => c.type === "HMI"), [catalogue]);

  const rows = React.useMemo<Row[]>(() => {
    const out: Row[] = [];
    // Équipements réseau des racks (CPU / tête de station / switch)
    racks.forEach((rack) => {
      rack.slots.forEach((slot, i) => {
        if (slot.virtuel) return;
        const c = catalogue.find((x) => x.id === slot.carte_id);
        if (!c || !isIpType(c.type)) return;
        out.push({
          key: `${rack.id}:${i}`, source: "rack", rackId: rack.id, slotIndex: i,
          who: rack.nom, type: c.type,
          desc: extractCardShort(c.description) || c.reference,
          reference: c.reference, protocole: protocoleForMarque(c.marque),
          ip: slot.ip || "", mac: slot.mac || "", masque: slot.masque || "", passerelle: slot.passerelle || "",
        });
      });
    });
    // Équipements autonomes (IHM…) : une ligne par carte réseau
    equipements.forEach((eq) => {
      const c = catalogue.find((x) => x.id === eq.carte_id);
      const n = eq.interfaces.length;
      eq.interfaces.forEach((iface, idx) => {
        out.push({
          key: `equip:${eq.id}:${idx}`, source: "equip", equipId: eq.id, ifaceIdx: idx, ifaceCount: n,
          who: eq.nom || (c?.reference ?? "IHM"),
          type: c?.type || "HMI",
          desc: (c ? (extractCardShort(c.description) || c.reference) : eq.nom) + (n > 1 ? ` · réseau ${idx + 1}` : ""),
          reference: c?.reference || "", protocole: protocoleForMarque(c?.marque),
          ip: iface.ip || "", mac: iface.mac || "", masque: iface.masque || "", passerelle: iface.passerelle || "",
        });
      });
    });
    return out;
  }, [racks, catalogue, equipements]);

  React.useEffect(() => {
    const ip: Record<string, string> = {};
    const mac: Record<string, string> = {};
    const mask: Record<string, string> = {};
    const gw: Record<string, string> = {};
    rows.forEach((r) => { ip[r.key] = r.ip; mac[r.key] = r.mac; mask[r.key] = r.masque; gw[r.key] = r.passerelle; });
    setIpMap(ip); setMacMap(mac); setMaskMap(mask); setGwMap(gw);
  }, [rows]);

  const saveRow = async (r: Row) => {
    const ip = ipMap[r.key] ?? "";
    const mac = macMap[r.key] ?? "";
    const masque = maskMap[r.key] ?? "";
    const passerelle = gwMap[r.key] ?? "";
    if (ip === r.ip && mac === r.mac && masque === r.masque && passerelle === r.passerelle) return;
    if (r.source === "rack") {
      await API.updateSlot(r.rackId!, r.slotIndex!, { ip, mac, masque, passerelle });
      loadRacks();
    } else {
      const next = equipements.map((eq) => eq.id === r.equipId
        ? { ...eq, interfaces: eq.interfaces.map((f, i) => (i === r.ifaceIdx ? { ip, mac, masque, passerelle } : f)) }
        : eq);
      setEquipements(next);
      await API.saveEquipements(next);
    }
    toast(`Enregistré : ${r.who}`, "success");
  };

  const addHmi = async () => {
    if (!newHmi) { toast("Choisis une IHM du catalogue", "info"); return; }
    const n = Math.max(1, Number(newHmi.nb_voies) || 1);
    const eq: Equipement = { id: newId(), carte_id: newHmi.id, nom: newNom.trim() || newHmi.reference, interfaces: Array.from({ length: n }, () => ({ ip: "", mac: "" })) };
    const next = [...equipements, eq];
    setEquipements(next);
    await API.saveEquipements(next);
    // Ajoute aussi l'IHM au panier (1 exemplaire + ses produits associés).
    const panier = await API.getPanier();
    await API.savePanier(mergeItems(panier, expandCarteItems(newHmi)));
    setNewHmi(null); setNewNom("");
    toast(`IHM ajoutée (${n} carte réseau${n > 1 ? "s" : ""}) + au panier`, "success");
  };

  const removeEquip = async (equipId: string, nom: string) => {
    if (!(await confirm(`Supprimer l'IHM « ${nom} » ?`))) return;
    const next = equipements.filter((e) => e.id !== equipId);
    setEquipements(next);
    await API.saveEquipements(next);
    toast("IHM supprimée", "warning");
  };

  const exportXlsx = async () => {
    const ipPlan: string[][] = [["IP", "Mask", "Gateway", "Mac", "Description", "Reference", "Serial Number", "Firmware", "Version", "Communication Protocol"]];
    rows.forEach((r) => ipPlan.push([ipMap[r.key] ?? r.ip, maskMap[r.key] ?? r.masque, gwMap[r.key] ?? r.passerelle, macMap[r.key] ?? r.mac, `${r.who} - ${r.desc}`, r.reference, "", "", "", r.protocole]));
    const networks: string[][] = [["Network", "Protocol", "Address Range", "Mask", "Gateway"]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ipPlan), "IP Plan");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(networks), "Networks");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = await exportFilename("Plan_IP", "xlsx");
    a.click();
  };

  const filled = rows.filter((r) => (ipMap[r.key] ?? r.ip).trim()).length;

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🌐 Plan IP</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            {rows.length} interface(s) réseau (CPU · tête de station · switch · IHM) — {filled} avec une IP renseignée.
            L&apos;IP est éditable ici et synchronisée avec la vue HW Config.
          </Typography>
          <Button variant="contained" onClick={exportXlsx} disabled={!rows.length}>📥 Exporter (.xlsx)</Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h2" gutterBottom>🖥️ Ajouter une IHM (autonome)</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Les IHM sont indépendantes des automates. Le nombre de <b>cartes réseau</b> (champ « Voies » du catalogue)
          détermine le nombre d&apos;interfaces IP créées.
        </Typography>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center" }}>
          <Autocomplete
            sx={{ flex: 1, minWidth: 260 }}
            options={hmis}
            value={newHmi}
            onChange={(_e, v) => setNewHmi(v)}
            getOptionKey={(c) => c.id}
            getOptionLabel={(c) => `${c.reference}${c.code_article ? ` (${c.code_article})` : ""} — ${extractCardShort(c.description) || c.description}`}
            isOptionEqualToValue={(o, v) => o.id === v.id}
            renderInput={(params) => <TextField {...params} size="small" label="IHM du catalogue (type HMI)" />}
            noOptionsText="Aucune carte de type HMI au catalogue"
          />
          <TextField size="small" label="Nom / repère" value={newNom} onChange={(e) => setNewNom(e.target.value)} placeholder="IHM Ligne 1" sx={{ minWidth: 180 }} />
          <Button variant="contained" color="success" onClick={addHmi}>➕ Ajouter</Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 0 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 150 }}>Automate / Équipement</TableCell>
              <TableCell sx={{ width: 90 }}>Type</TableCell>
              <TableCell sx={{ width: 260 }}>Description</TableCell>
              <TableCell sx={{ width: 150, whiteSpace: "nowrap" }}>Référence</TableCell>
              <TableCell sx={{ width: 110 }}>Protocole</TableCell>
              <TableCell sx={{ width: 130 }}>Adresse IP</TableCell>
              <TableCell sx={{ width: 130 }}>Masque</TableCell>
              <TableCell sx={{ width: 130 }}>Passerelle</TableCell>
              <TableCell sx={{ width: 160 }}>Adresse MAC</TableCell>
              <TableCell sx={{ width: 48 }}></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={10} sx={{ color: "text.secondary", textAlign: "center", py: 3 }}>Aucune interface réseau — ajoutez un automate/switch dans HW Config, ou une IHM ci-dessus.</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.key} hover>
                <TableCell>{r.who}</TableCell>
                <TableCell>{TYPE_LABELS_COURT[r.type] || r.type}</TableCell>
                <TableCell>{r.desc}</TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12, whiteSpace: "nowrap" }}>{r.reference}</TableCell>
                <TableCell>{r.protocole}</TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="192.168.0.10"
                    value={ipMap[r.key] ?? ""}
                    onChange={(e) => setIpMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 120 }}
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="255.255.255.0"
                    value={maskMap[r.key] ?? ""}
                    onChange={(e) => setMaskMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 120 }}
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="192.168.0.254"
                    value={gwMap[r.key] ?? ""}
                    onChange={(e) => setGwMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 120 }}
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="00-00-00-00-00-00"
                    value={macMap[r.key] ?? ""}
                    onChange={(e) => setMacMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 160, "& input": { fontFamily: "monospace", fontSize: 12 } }}
                  />
                </TableCell>
                <TableCell>
                  {r.source === "equip" && r.ifaceIdx === 0 && (
                    <IconButton size="small" color="error" onClick={() => removeEquip(r.equipId!, r.who)} title="Supprimer l'IHM"><DeleteIcon fontSize="small" /></IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Container>
  );
}
