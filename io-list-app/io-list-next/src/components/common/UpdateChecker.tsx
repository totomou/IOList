"use client";
import * as React from "react";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import { API } from "@/lib/apiClient";

type Result = Awaited<ReturnType<typeof API.checkUpdate>>;

const fmtDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
};

export default function UpdateChecker() {
  const [loading, setLoading] = React.useState(false);
  const [res, setRes] = React.useState<Result | null>(null);
  const [err, setErr] = React.useState<string>("");

  const check = async () => {
    setLoading(true);
    setErr("");
    try {
      const r = await API.checkUpdate();
      // "Pas un dépôt git" n'est pas une erreur : on l'affiche comme une info (res.notGit), pas en rouge.
      if (!r.ok && !r.notGit) setErr(r.error || "Vérification impossible.");
      setRes(r);
    } catch {
      setErr("Impossible de contacter le serveur local.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ p: 2, mb: 3 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography variant="h2" sx={{ fontSize: "1.1rem" }}>🔄 Mises à jour</Typography>
          <Typography variant="body2" color="text.secondary">
            Vérifie si une nouvelle version de l&apos;application est disponible sur GitHub.
          </Typography>
        </Box>
        <Button variant="contained" onClick={check} disabled={loading}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}>
          {loading ? "Vérification…" : "Vérifier les mises à jour"}
        </Button>
      </Stack>

      {err && <Alert severity="error" sx={{ mt: 2 }}>{err}</Alert>}

      {res?.notGit && (
        <Alert severity="info" sx={{ mt: 2 }}>
          {res.error}
          <Box sx={{ mt: 1 }}>
            Pour bénéficier de la vérification automatique et des mises à jour en un clic, installe l&apos;application
            via <code>git clone</code> du dépôt (plutôt qu&apos;une copie/ZIP). Sinon, demande la dernière version au
            responsable de l&apos;outil.
          </Box>
        </Alert>
      )}

      {res?.ok && (
        <Box sx={{ mt: 2 }}>
          {!res.fetched && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              Impossible de contacter GitHub (réseau ou droits d&apos;accès) — comparaison avec la dernière référence connue.
              {res.fetchError ? ` [${res.fetchError}]` : ""}
            </Alert>
          )}

          {res.upToDate ? (
            <Alert severity="success">
              Application à jour{res.ahead > 0 ? ` (${res.ahead} commit(s) local(aux) non poussé(s))` : ""}.
            </Alert>
          ) : (
            <Alert severity="info">
              <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                {res.behind} mise(s) à jour disponible(s).
              </Typography>
              Dernière version : <b>{res.latestMsg}</b>{res.latestDate ? ` — ${fmtDate(res.latestDate)}` : ""}.
              <Box sx={{ mt: 1 }}>
                Pour mettre à jour : fermer l&apos;application, lancer <code>git pull</code> à la racine du dépôt, puis relancer.
              </Box>
            </Alert>
          )}

          <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: "wrap", alignItems: "center" }}>
            <Chip size="small" label={`Branche : ${res.branch}`} />
            <Chip size="small" label={`Version locale : ${res.local}`} variant="outlined" />
            {res.hasRemote && <Chip size="small" label={`Version GitHub : ${res.remote}`} variant="outlined" />}
            <Typography variant="caption" color="text.secondary">
              Local : {res.localMsg}{res.localDate ? ` (${fmtDate(res.localDate)})` : ""}
            </Typography>
          </Stack>
        </Box>
      )}
    </Paper>
  );
}
