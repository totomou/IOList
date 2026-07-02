"use client";
import * as React from "react";
import Container from "@mui/material/Container";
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
import * as XLSX from "xlsx";
import { API } from "@/lib/apiClient";
import type { Carte, Rack } from "@/lib/domain";
import { isIpType, protocoleForMarque, TYPE_LABELS_COURT, extractCardShort } from "@/lib/constants";
import { useToast } from "@/components/common/ToastProvider";

interface Row {
  key: string; rackId: string; slotIndex: number;
  automate: string; type: string; desc: string; reference: string; protocole: string; ip: string; mac: string;
}

export default function PlanIpPage() {
  const { toast } = useToast();
  const [racks, setRacks] = React.useState<Rack[]>([]);
  const [catalogue, setCatalogue] = React.useState<Carte[]>([]);
  const [ipMap, setIpMap] = React.useState<Record<string, string>>({});
  const [macMap, setMacMap] = React.useState<Record<string, string>>({});

  const loadRacks = React.useCallback(() => API.getRacks().then(setRacks), []);
  React.useEffect(() => { loadRacks(); API.getCatalogue().then(setCatalogue); }, [loadRacks]);

  const rows = React.useMemo<Row[]>(() => {
    const out: Row[] = [];
    racks.forEach((rack) => {
      rack.slots.forEach((slot, i) => {
        if (slot.virtuel) return;
        const c = catalogue.find((x) => x.id === slot.carte_id);
        if (!c || !isIpType(c.type)) return;
        out.push({
          key: `${rack.id}:${i}`, rackId: rack.id, slotIndex: i,
          automate: rack.nom, type: c.type,
          desc: extractCardShort(c.description) || c.reference,
          reference: c.reference, protocole: protocoleForMarque(c.marque), ip: slot.ip || "", mac: slot.mac || "",
        });
      });
    });
    return out;
  }, [racks, catalogue]);

  React.useEffect(() => {
    const ip: Record<string, string> = {};
    const mac: Record<string, string> = {};
    rows.forEach((r) => { ip[r.key] = r.ip; mac[r.key] = r.mac; });
    setIpMap(ip); setMacMap(mac);
  }, [rows]);

  const saveRow = async (r: Row) => {
    const ip = ipMap[r.key] ?? "";
    const mac = macMap[r.key] ?? "";
    if (ip === r.ip && mac === r.mac) return;
    await API.updateSlot(r.rackId, r.slotIndex, { ip, mac });
    toast(`Enregistré : ${r.automate} / ${TYPE_LABELS_COURT[r.type] || r.type}`, "success");
    loadRacks();
  };

  const exportXlsx = () => {
    const ipPlan: (string)[][] = [["IP", "Mac", "Description", "Reference", "Serial Number", "Firmware", "Version", "Communication Protocol"]];
    rows.forEach((r) => ipPlan.push([ipMap[r.key] ?? r.ip, macMap[r.key] ?? r.mac, `${r.automate} - ${r.desc}`, r.reference, "", "", "", r.protocole]));
    const networks: string[][] = [["Network", "Protocol", "Address Range", "Mask", "Gateway"]];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ipPlan), "IP Plan");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(networks), "Networks");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = "Plan_IP.xlsx";
    a.click();
  };

  const filled = rows.filter((r) => (ipMap[r.key] ?? r.ip).trim()).length;

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>🌐 Plan IP</Typography>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
            {rows.length} équipement(s) réseau (CPU · tête de station · switch) — {filled} avec une IP renseignée.
            L&apos;IP est éditable ici et synchronisée avec la vue I/O PLC.
          </Typography>
          <Button variant="contained" onClick={exportXlsx} disabled={!rows.length}>📥 Exporter (.xlsx)</Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 0 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Automate / Armoire</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Description</TableCell>
              <TableCell>Référence</TableCell>
              <TableCell>Protocole</TableCell>
              <TableCell sx={{ width: 160 }}>Adresse IP</TableCell>
              <TableCell sx={{ width: 190 }}>Adresse MAC</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={7} sx={{ color: "text.secondary", textAlign: "center", py: 3 }}>Aucun équipement réseau (ajoutez un automate, une tête de station ou un switch dans la vue I/O PLC).</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.key} hover>
                <TableCell>{r.automate}</TableCell>
                <TableCell>{TYPE_LABELS_COURT[r.type] || r.type}</TableCell>
                <TableCell>{r.desc}</TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 12 }}>{r.reference}</TableCell>
                <TableCell>{r.protocole}</TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="192.168.0.10"
                    value={ipMap[r.key] ?? ""}
                    onChange={(e) => setIpMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 130 }}
                  />
                </TableCell>
                <TableCell>
                  <TextField
                    size="small" variant="standard" placeholder="00-00-00-00-00-00"
                    value={macMap[r.key] ?? ""}
                    onChange={(e) => setMacMap((p) => ({ ...p, [r.key]: e.target.value }))}
                    onBlur={() => saveRow(r)}
                    sx={{ minWidth: 170, "& input": { fontFamily: "monospace", fontSize: 12 } }}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Container>
  );
}
