"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Divider from "@mui/material/Divider";
import FolderIcon from "@mui/icons-material/Folder";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import CheckIcon from "@mui/icons-material/Check";
import { API } from "@/lib/apiClient";
import type { ProjectsIndex } from "@/lib/domain";

const PAGES = [
  { href: "/", label: "Accueil" },
  { href: "/catalogue", label: "🗂️ Catalogue" },
  { href: "/liste-es", label: "📋 Liste E/S" },
  { href: "/io-plc", label: "📟 HW Config" },
  { href: "/plan-ip", label: "🌐 Plan IP" },
  { href: "/panier", label: "🛒 Panier" },
  { href: "/generation", label: "🛠️ Génération" },
  { href: "/logs", label: "📜 Logs" },
];

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const current = PAGES.findIndex((p) => p.href === pathname);
  const value = current === -1 ? false : current;

  const [index, setIndex] = React.useState<ProjectsIndex | null>(null);
  const [anchor, setAnchor] = React.useState<null | HTMLElement>(null);

  React.useEffect(() => { API.getProjects().then(setIndex); }, [pathname]);

  const active = index?.projects.find((p) => p.id === index.activeId);
  const actifs = index?.projects.filter((p) => !p.archivedAt) ?? [];

  const switchTo = async (id: string) => {
    setAnchor(null);
    if (id === index?.activeId) return;
    await API.setActiveProject(id);
    window.location.reload();
  };

  return (
    <AppBar position="static" color="primary">
      <Toolbar variant="dense" sx={{ gap: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1rem" }}>⚙️ Générateur E/S</Typography>
        <Box sx={{ flexGrow: 1 }}>
          <Tabs value={value} textColor="inherit" indicatorColor="secondary" variant="scrollable" scrollButtons="auto">
            {PAGES.map((p) => (
              <Tab key={p.href} label={p.label} component={Link} href={p.href} sx={{ minHeight: 48, textTransform: "none" }} />
            ))}
          </Tabs>
        </Box>
        <Button
          color="inherit" size="small" startIcon={<FolderIcon />} endIcon={<ArrowDropDownIcon />}
          onClick={(e) => setAnchor(e.currentTarget)}
          sx={{ textTransform: "none", maxWidth: 220, whiteSpace: "nowrap", overflow: "hidden" }}
          title="Projet actif"
        >
          {active?.name ?? "Projet"}
        </Button>
        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
          {actifs.map((p) => (
            <MenuItem key={p.id} selected={p.id === index?.activeId} onClick={() => switchTo(p.id)}>
              <Box component="span" sx={{ width: 24, display: "inline-flex" }}>
                {p.id === index?.activeId && <CheckIcon fontSize="small" />}
              </Box>
              {p.name}
            </MenuItem>
          ))}
          <Divider />
          <MenuItem onClick={() => { setAnchor(null); router.push("/"); }}>📁 Gérer les projets…</MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
