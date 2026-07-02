"use client";
import { createTheme } from "@mui/material/styles";

// Thème neutre (couleurs sobres type outil industriel BOCCARD)
const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#1f4e79" },   // bleu foncé "industriel"
    secondary: { main: "#546e7a" },
    success: { main: "#2e7d32" },
    warning: { main: "#ed6c02" },
    error: { main: "#c62828" },
    background: { default: "#f4f6f8", paper: "#ffffff" },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: `"Segoe UI", Roboto, Helvetica, Arial, sans-serif`,
    h1: { fontSize: "1.6rem", fontWeight: 700 },
    h2: { fontSize: "1.25rem", fontWeight: 600 },
  },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
  },
});

export default theme;
