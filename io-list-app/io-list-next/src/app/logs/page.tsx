"use client";
import * as React from "react";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import { API } from "@/lib/apiClient";
import type { LogEntry } from "@/lib/domain";
import { useConfirm } from "@/components/common/ConfirmProvider";

const NIV: Record<string, string> = { INFO: "ℹ️", SUCCESS: "✅", WARNING: "⚠️", ERROR: "❌" };
const COL: Record<string, string> = { SUCCESS: "#C6EFCE", WARNING: "#FFEB9C", ERROR: "#FFC7CE", INFO: "#E2EFDA" };

export default function LogsPage() {
  const confirm = useConfirm();
  const [logs, setLogs] = React.useState<LogEntry[]>([]);
  const [niveau, setNiveau] = React.useState("Tous");
  const [module, setModule] = React.useState("Tous");

  const load = React.useCallback(async () => {
    setLogs(await API.getLogs({ niveau, module, limit: 200 }));
  }, [niveau, module]);

  React.useEffect(() => { load(); }, [load]);

  const clear = async () => {
    if (!(await confirm("Effacer les logs ?"))) return;
    await API.clearLogs();
    load();
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h1" gutterBottom>📜 Logs</Typography>
      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "flex-end" }}>
          <TextField select label="Niveau" size="small" value={niveau} onChange={(e) => setNiveau(e.target.value)} sx={{ minWidth: 140 }}>
            {["Tous", "INFO", "SUCCESS", "WARNING", "ERROR"].map((n) => <MenuItem key={n} value={n}>{n}</MenuItem>)}
          </TextField>
          <TextField select label="Module" size="small" value={module} onChange={(e) => setModule(e.target.value)} sx={{ minWidth: 140 }}>
            {["Tous", "catalogue", "es_list", "rack"].map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
          </TextField>
          <Button variant="outlined" onClick={load}>🔄 Rafraîchir</Button>
          <Button variant="contained" color="error" onClick={clear}>🗑️ Effacer</Button>
        </Stack>
      </Paper>
      <Paper sx={{ p: 0 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Horodatage</TableCell><TableCell>Niveau</TableCell>
              <TableCell>Module</TableCell><TableCell>Message</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {logs.map((l, i) => (
              <TableRow key={i} sx={{ backgroundColor: COL[l.niveau] || "transparent" }}>
                <TableCell sx={{ whiteSpace: "nowrap" }}>{l.timestamp}</TableCell>
                <TableCell>{NIV[l.niveau] || ""} {l.niveau}</TableCell>
                <TableCell>{l.module}</TableCell>
                <TableCell>{l.message}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Container>
  );
}
