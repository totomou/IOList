"""
═══════════════════════════════════════════════════════════════════════════
  INSTALLATEUR WEB — Générateur E/S Automate (Node.js + Express)
═══════════════════════════════════════════════════════════════════════════
  Crée toute l'arborescence du projet en version web classique.
  Prérequis : Node.js installé (https://nodejs.org)
═══════════════════════════════════════════════════════════════════════════
"""

import os
import shutil
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).parent.resolve()
FICHIERS_DATA = {"data/catalogue.json", "data/es_list.json",
                 "data/rack.json", "data/logs.json"}

FICHIERS = {}

# ═══════════════════════════════════════════════════════════════════════════
# package.json
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["package.json"] = '''{
  "name": "generateur-es-web",
  "version": "1.0.0",
  "description": "Générateur E/S Automate - Version Web",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "multer": "^1.4.5-lts.1"
  }
}
'''

# ═══════════════════════════════════════════════════════════════════════════
# lancer.bat
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["lancer.bat"] = '''@echo off
title Generateur E/S Automate - Web
color 0A

cd /d "%~dp0"

echo Verification de Node.js...
node --version >nul 2>nul
if errorlevel 1 (
    echo.
    echo [ERREUR] Node.js n'est pas installe.
    echo Telechargez et installez Node.js depuis https://nodejs.org
    pause
    exit /b 1
)

if not exist node_modules (
    echo Installation des dependances Node.js...
    call npm install
)

echo.
echo Demarrage du serveur sur http://localhost:3000
echo Pour arreter : Ctrl+C
echo.

start "" http://localhost:3000
node server.js
pause
'''

# ═══════════════════════════════════════════════════════════════════════════
# server.js
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["server.js"] = '''const express = require('express');
const path = require('path');
const fs = require('fs');

const app  = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Création du dossier data si absent
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// Routes
app.use('/api/catalogue', require('./routes/catalogue'));
app.use('/api/es',        require('./routes/es_list'));
app.use('/api/rack',      require('./routes/rack'));
app.use('/api/logs',      require('./routes/logs'));

// 404
app.use((req, res) => res.status(404).json({ error: 'Route inconnue' }));

app.listen(PORT, () => {
    console.log(`✅ Serveur démarré : http://localhost:${PORT}`);
});
'''

# ═══════════════════════════════════════════════════════════════════════════
# routes/logger.js (utilitaire)
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["routes/_helper.js"] = '''const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LOG_PATH = path.join(DATA_DIR, 'logs.json');
const MAX_LOGS = 500;

function readJson(fileName, defaultValue) {
    const filePath = path.join(DATA_DIR, fileName);
    if (!fs.existsSync(filePath)) return defaultValue;
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch (e) {
        console.error(`Erreur lecture ${fileName}:`, e.message);
        return defaultValue;
    }
}

function writeJson(fileName, data) {
    const filePath = path.join(DATA_DIR, fileName);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function log(message, niveau = 'INFO', module = '') {
    let logs = [];
    try {
        if (fs.existsSync(LOG_PATH)) {
            logs = JSON.parse(fs.readFileSync(LOG_PATH, 'utf-8'));
        }
    } catch (e) {}
    logs.push({
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
        niveau: niveau.toUpperCase(),
        module,
        message
    });
    if (logs.length > MAX_LOGS) logs = logs.slice(-MAX_LOGS);
    fs.writeFileSync(LOG_PATH, JSON.stringify(logs, null, 2), 'utf-8');
    console.log(`[${niveau.toUpperCase()}] ${module} — ${message}`);
}

function uuid() {
    return Math.random().toString(36).substring(2, 10).toUpperCase();
}

module.exports = { readJson, writeJson, log, uuid };
'''

# ═══════════════════════════════════════════════════════════════════════════
# routes/catalogue.js
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["routes/catalogue.js"] = '''const express = require('express');
const { readJson, writeJson, log, uuid } = require('./_helper');
const router = express.Router();

const FILE = 'catalogue.json';

function getCartes()  { return readJson(FILE, { cartes: [] }).cartes; }
function saveCartes(cartes) { writeJson(FILE, { cartes }); }

// GET toutes les cartes
router.get('/', (req, res) => {
    res.json(getCartes());
});

// POST nouvelle carte
router.post('/', (req, res) => {
    const cartes = getCartes();
    const nouvelle = {
        id: uuid(),
        marque: req.body.marque || '',
        famille: req.body.famille || '',
        reference: req.body.reference || '',
        code_article: req.body.code_article || '',
        type: req.body.type || '',
        nb_voies: parseInt(req.body.nb_voies) || 0,
        tension: req.body.tension || '',
        description: req.body.description || '',
        es_integrees_tor_e: parseInt(req.body.es_integrees_tor_e) || 0,
        es_integrees_tor_s: parseInt(req.body.es_integrees_tor_s) || 0,
        es_integrees_ana_e: parseInt(req.body.es_integrees_ana_e) || 0,
        es_integrees_ana_s: parseInt(req.body.es_integrees_ana_s) || 0,
        adresse_ip: req.body.adresse_ip || ''
    };
    cartes.push(nouvelle);
    saveCartes(cartes);
    log(`Carte ajoutée : ${nouvelle.reference}`, 'SUCCESS', 'catalogue');
    res.json(nouvelle);
});

// DELETE carte
router.delete('/:id', (req, res) => {
    const cartes  = getCartes();
    const cible   = cartes.find(c => c.id === req.params.id);
    const nouveaux = cartes.filter(c => c.id !== req.params.id);
    if (nouveaux.length < cartes.length) {
        saveCartes(nouveaux);
        log(`Carte supprimée : ${cible?.reference}`, 'WARNING', 'catalogue');
        res.json({ success: true });
    } else {
        res.status(404).json({ error: 'Carte introuvable' });
    }
});

// POST import bulk
router.post('/bulk', (req, res) => {
    const { cartes: nouvelles, mode } = req.body;
    let cartes = mode === 'replace' ? [] : getCartes();
    let nb = 0;
    for (const c of nouvelles) {
        cartes.push({
            id: uuid(),
            marque: c.marque || '',
            famille: c.famille || '',
            reference: c.reference || '',
            code_article: c.code_article || '',
            type: c.type || '',
            nb_voies: parseInt(c.nb_voies) || 0,
            tension: c.tension || '',
            description: c.description || '',
            es_integrees_tor_e: parseInt(c.es_integrees_tor_e) || 0,
            es_integrees_tor_s: parseInt(c.es_integrees_tor_s) || 0,
            es_integrees_ana_e: parseInt(c.es_integrees_ana_e) || 0,
            es_integrees_ana_s: parseInt(c.es_integrees_ana_s) || 0,
            adresse_ip: c.adresse_ip || ''
        });
        nb++;
    }
    saveCartes(cartes);
    log(`Import bulk : ${nb} cartes`, 'SUCCESS', 'catalogue');
    res.json({ imported: nb });
});

module.exports = router;
'''

# ═══════════════════════════════════════════════════════════════════════════
# routes/es_list.js
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["routes/es_list.js"] = '''const express = require('express');
const { readJson, writeJson, log, uuid } = require('./_helper');
const router = express.Router();

const FILE = 'es_list.json';

function getSignaux() { return readJson(FILE, { signaux: [] }).signaux; }
function saveSignaux(signaux) { writeJson(FILE, { signaux }); }

router.get('/', (req, res) => {
    res.json(getSignaux());
});

router.post('/', (req, res) => {
    const signaux = getSignaux();
    const nouveau = {
        id: uuid(),
        tag: req.body.tag || '',
        description: req.body.description || '',
        type: req.body.type || 'TOR_E',
        rack: parseInt(req.body.rack) || 0,
        slot: parseInt(req.body.slot) || 0,
        voie: parseInt(req.body.voie) || 0,
        carte_id: req.body.carte_id || '',
        adresse: req.body.adresse || '',
        reserve: !!req.body.reserve,
        localisation: req.body.localisation || '',
        commentaire: req.body.commentaire || ''
    };
    signaux.push(nouveau);
    saveSignaux(signaux);
    log(`Signal ajouté : ${nouveau.tag}`, 'SUCCESS', 'es_list');
    res.json(nouveau);
});

router.put('/:id', (req, res) => {
    const signaux = getSignaux();
    const s = signaux.find(x => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'Non trouvé' });
    Object.assign(s, req.body);
    saveSignaux(signaux);
    res.json(s);
});

router.delete('/:id', (req, res) => {
    const signaux = getSignaux();
    const nouveaux = signaux.filter(s => s.id !== req.params.id);
    saveSignaux(nouveaux);
    log(`Signal supprimé : ${req.params.id}`, 'WARNING', 'es_list');
    res.json({ success: true });
});

router.delete('/', (req, res) => {
    saveSignaux([]);
    log('Liste E/S vidée', 'WARNING', 'es_list');
    res.json({ success: true });
});

// Génération adresse automate (utilitaire)
router.post('/adresse', (req, res) => {
    const { marque, type_signal, rack, slot, voie } = req.body;
    let adr = '';
    if (marque === 'Siemens') {
        const p = { TOR_E:'I', TOR_S:'Q', ANA_E:'IW', ANA_S:'QW' }[type_signal] || '?';
        if (type_signal.includes('ANA')) {
            adr = `%${p}${slot*32 + voie*2}`;
        } else {
            adr = `%${p}${slot*16 + Math.floor(voie/8)}.${voie%8}`;
        }
    } else if (marque === 'Schneider') {
        const p = { TOR_E:'%I', TOR_S:'%Q', ANA_E:'%IW', ANA_S:'%QW' }[type_signal] || '?';
        adr = `${p}${rack*64 + slot*16 + voie + 1}`;
    } else if (marque === 'Wago') {
        const p = { TOR_E:'%IX', TOR_S:'%QX', ANA_E:'%IW', ANA_S:'%QW' }[type_signal] || '?';
        if (type_signal.includes('TOR')) {
            adr = `${p}${Math.floor(voie/8)}.${voie%8}`;
        } else {
            adr = `${p}${voie}`;
        }
    }
    res.json({ adresse: adr });
});

module.exports = router;
'''

# ═══════════════════════════════════════════════════════════════════════════
# routes/rack.js
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["routes/rack.js"] = '''const express = require('express');
const { readJson, writeJson, log, uuid } = require('./_helper');
const router = express.Router();

const FILE = 'rack.json';

function getRacks() { return readJson(FILE, { racks: [] }).racks; }
function saveRacks(racks) { writeJson(FILE, { racks }); }

function slotVide(numero) {
    return {
        numero,
        carte_id: null,
        occupe: false,
        verrouille: false,
        virtuel: false,
        type_virtuel: null,
        nb_voies_virtuel: 0
    };
}

router.get('/', (req, res) => {
    res.json(getRacks());
});

router.post('/', (req, res) => {
    const racks = getRacks();
    const numero = racks.length;
    const slots = [];

    if (req.body.type === 'principal' && req.body.cpu_id) {
        const slot0 = slotVide(0);
        slot0.carte_id   = req.body.cpu_id;
        slot0.occupe     = true;
        slot0.verrouille = true;
        slots.push(slot0);

        // Slots virtuels pour E/S intégrées
        const catalogue = readJson('catalogue.json', { cartes: [] }).cartes;
        const cpu = catalogue.find(c => c.id === req.body.cpu_id);
        if (cpu) {
            const mapping = [
                ['TOR_E', cpu.es_integrees_tor_e || 0],
                ['TOR_S', cpu.es_integrees_tor_s || 0],
                ['ANA_E', cpu.es_integrees_ana_e || 0],
                ['ANA_S', cpu.es_integrees_ana_s || 0]
            ];
            for (const [t, nb] of mapping) {
                if (nb > 0) {
                    const sv = slotVide(slots.length);
                    sv.carte_id         = req.body.cpu_id;
                    sv.occupe           = true;
                    sv.verrouille       = true;
                    sv.virtuel          = true;
                    sv.type_virtuel     = t;
                    sv.nb_voies_virtuel = nb;
                    slots.push(sv);
                }
            }
        }
    }

    const nouveau = {
        id: uuid(),
        numero,
        nom: req.body.nom || '',
        type: req.body.type || 'principal',
        description: req.body.description || '',
        slots
    };
    racks.push(nouveau);
    saveRacks(racks);
    log(`Rack ajouté : ${nouveau.nom}`, 'SUCCESS', 'rack');
    res.json(nouveau);
});

router.delete('/:id', (req, res) => {
    let racks = getRacks();
    const cible = racks.find(r => r.id === req.params.id);
    racks = racks.filter(r => r.id !== req.params.id);
    racks.forEach((r, i) => r.numero = i);
    saveRacks(racks);
    log(`Rack supprimé : ${cible?.nom}`, 'WARNING', 'rack');
    res.json({ success: true });
});

// Ajouter un slot à un rack
router.post('/:id/slot', (req, res) => {
    const racks = getRacks();
    const rack = racks.find(r => r.id === req.params.id);
    if (!rack) return res.status(404).json({ error: 'Rack introuvable' });

    const { carte_id, position, nombre } = req.body;
    const nb = parseInt(nombre) || 1;

    for (let i = 0; i < nb; i++) {
        const ns = slotVide(0);
        ns.carte_id = carte_id;
        ns.occupe   = true;
        if (position === undefined || position === null || position >= rack.slots.length) {
            ns.numero = rack.slots.length;
            rack.slots.push(ns);
        } else {
            const p = Math.max(1, parseInt(position) + i);
            ns.numero = p;
            rack.slots.splice(p, 0, ns);
        }
    }
    rack.slots.forEach((s, idx) => s.numero = idx);
    saveRacks(racks);
    log(`${nb} slot(s) ajouté(s) à ${rack.nom}`, 'SUCCESS', 'rack');
    res.json(rack);
});

// Supprimer un slot
router.delete('/:id/slot/:numero', (req, res) => {
    const racks = getRacks();
    const rack = racks.find(r => r.id === req.params.id);
    if (!rack) return res.status(404).json({ error: 'Rack introuvable' });
    const n = parseInt(req.params.numero);
    if (n < 0 || n >= rack.slots.length) {
        return res.status(400).json({ error: 'Numéro invalide' });
    }
    if (rack.slots[n].verrouille) {
        return res.status(403).json({ error: 'Slot verrouillé' });
    }
    rack.slots.splice(n, 1);
    rack.slots.forEach((s, i) => s.numero = i);
    saveRacks(racks);
    log(`Slot ${n} retiré de ${rack.nom}`, 'INFO', 'rack');
    res.json(rack);
});

module.exports = router;
'''

# ═══════════════════════════════════════════════════════════════════════════
# routes/logs.js
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["routes/logs.js"] = '''const express = require('express');
const { readJson, writeJson } = require('./_helper');
const router = express.Router();

router.get('/', (req, res) => {
    const logs = readJson('logs.json', []);
    const niveau = req.query.niveau;
    const module = req.query.module;
    const limit  = parseInt(req.query.limit) || 100;

    let filtered = logs;
    if (niveau && niveau !== 'Tous') {
        filtered = filtered.filter(l => l.niveau === niveau);
    }
    if (module && module !== 'Tous') {
        filtered = filtered.filter(l => l.module === module);
    }
    res.json(filtered.slice(-limit).reverse());
});

router.delete('/', (req, res) => {
    writeJson('logs.json', []);
    res.json({ success: true });
});

module.exports = router;
'''

# ═══════════════════════════════════════════════════════════════════════════
# Données initiales
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["data/catalogue.json"] = '{"cartes": []}'
FICHIERS["data/es_list.json"]   = '{"signaux": []}'
FICHIERS["data/rack.json"]      = '{"racks": []}'
FICHIERS["data/logs.json"]      = '[]'

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : CSS commun
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/css/style.css"] = '''* { box-sizing: border-box; margin: 0; padding: 0; }

body {
    font-family: 'Segoe UI', Tahoma, sans-serif;
    background: #f5f5f5;
    color: #333;
    line-height: 1.5;
}

nav {
    background: #2E75B6;
    color: white;
    padding: 12px 24px;
    display: flex;
    gap: 20px;
    align-items: center;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
}

nav a {
    color: white;
    text-decoration: none;
    padding: 6px 12px;
    border-radius: 4px;
    transition: background 0.2s;
}

nav a:hover, nav a.active { background: rgba(255,255,255,0.2); }

nav .title { font-weight: bold; font-size: 18px; margin-right: auto; }

.container { max-width: 1400px; margin: 24px auto; padding: 0 24px; }
.container-fluid { margin: 0; padding: 16px; max-width: none; }

h1 { margin-bottom: 16px; color: #2E75B6; }
h2 { margin: 20px 0 12px; color: #444; }
h3 { margin: 16px 0 8px; color: #555; }

button {
    background: #2E75B6; color: white; border: none;
    padding: 8px 16px; border-radius: 4px; cursor: pointer;
    font-size: 14px; transition: all 0.15s;
}
button:hover { background: #1d5a91; transform: translateY(-1px); }
button.secondary { background: #6c757d; }
button.secondary:hover { background: #545b62; }
button.danger { background: #dc3545; }
button.danger:hover { background: #b02a37; }
button.success { background: #28a745; }
button.success:hover { background: #1e7e34; }
button.small { padding: 4px 10px; font-size: 12px; }
button.outline { background: white; color: #333; border: 1px solid #d0d0d0; }
button.outline:hover { background: #f5f5f5; }

input, select, textarea {
    width: 100%; padding: 8px 12px;
    border: 1px solid #ccc; border-radius: 4px;
    font-size: 14px; font-family: inherit;
}
input:focus, select:focus, textarea:focus {
    outline: none; border-color: #2E75B6;
}

label { display: block; margin: 8px 0 4px; font-weight: 500; font-size: 13px; }

.card { background: white; padding: 20px; border-radius: 8px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.06); margin-bottom: 20px; }

.row { display: flex; gap: 16px; flex-wrap: wrap; }
.row > * { flex: 1; }

table { width: 100%; border-collapse: collapse; }
th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #eee; }
th { background: #f8f9fa; color: #555; font-weight: 600; font-size: 11px;
     text-transform: uppercase; letter-spacing: 0.5px; }
tr:hover { background: #f9f9f9; }

.recap-table { width: auto; }
.recap-table td { padding: 6px 12px; }
.recap-table .type { font-weight: bold; background: #E0E0E0; }
.recap-table .total { background: #D9E1F2; }
.recap-table .used { background: #C6EFCE; }
.recap-table .spare { background: #FFEB9C; }

/* ─── Layout 2 panneaux IO_PLC ─────────────────────────────────────────── */
.io-layout {
    display: grid;
    grid-template-columns: 320px 1fr;
    gap: 16px;
    height: calc(100vh - 80px);
}

.tree-panel, .detail-panel {
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
    overflow-y: auto;
}

.tree-panel { padding: 16px; }
.detail-panel { padding: 24px; }

.tree-header {
    display: flex; justify-content: space-between; align-items: center;
    margin-bottom: 12px; padding-bottom: 8px;
    border-bottom: 1px solid #eee;
}
.tree-header h3 { margin: 0; font-size: 14px; color: #333; }

.tree {
    list-style: none; padding: 0;
}
.tree-node {
    display: flex; align-items: center; gap: 6px;
    padding: 6px 8px; border-radius: 4px;
    cursor: pointer; transition: background 0.15s;
    font-size: 13px;
}
.tree-node:hover { background: #f0f4f8; }
.tree-node.selected { background: #e3f2fd; font-weight: 600; }
.tree-node.draggable { cursor: grab; }
.tree-node.draggable:active { cursor: grabbing; }
.tree-node.dragging { opacity: 0.4; }
.tree-node.drag-over-top {
    border-top: 2px solid #2E75B6;
    margin-top: -2px;
}
.tree-node.drag-over-bottom {
    border-bottom: 2px solid #2E75B6;
    margin-bottom: -2px;
}
.tree-node.locked { cursor: not-allowed; opacity: 0.7; }
.drag-handle {
    cursor: grab;
    color: #aaa;
    font-size: 14px;
    user-select: none;
}
.drag-handle:active { cursor: grabbing; }
.tree-node .arrow {
    display: inline-block; width: 12px; font-size: 10px;
    color: #888; transition: transform 0.15s;
}
.tree-node .arrow.open { transform: rotate(90deg); }
.tree-node .badge {
    display: inline-flex; align-items: center; justify-content: center;
    width: 28px; height: 22px; border-radius: 12px;
    font-size: 10px; font-weight: bold; color: white;
    flex-shrink: 0;
}
.tree-node .label { flex: 1; }
.tree-node .chan-count {
    font-size: 11px; color: #888;
}
.tree-children { padding-left: 18px; list-style: none; }

/* Couleurs badges */
.badge.TOR_E         { background: #4CAF50; }
.badge.TOR_S         { background: #F44336; }
.badge.ANA_E         { background: #2196F3; }
.badge.ANA_S         { background: #FF9800; }
.badge.CPU           { background: #9C27B0; }
.badge.ALIMENTATION  { background: #FFC107; color: #333; }
.badge.COUPLEUR      { background: #607D8B; }
.badge.COM_PROFINET  { background: #00BCD4; }
.badge.COM_MODBUS    { background: #795548; }
.badge.COM_ETHERNET  { background: #3F51B5; }
.badge.SWITCH        { background: #4DB6AC; }
.badge.IO_LINK       { background: #FF7043; }

/* Détail panneau */
.detail-title {
    font-size: 18px; font-weight: 600;
    margin-bottom: 20px; color: #333;
}
.detail-meta {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 24px;
    margin-bottom: 20px;
    padding-bottom: 20px;
    border-bottom: 1px solid #eee;
}
.detail-meta-block label {
    font-size: 11px; text-transform: uppercase;
    color: #888; letter-spacing: 0.5px; font-weight: 600;
    margin: 0 0 4px;
}
.detail-meta-block .value {
    font-size: 14px; color: #333; font-weight: 500;
}
.detail-meta-block .value.big {
    font-size: 28px; font-weight: 700;
}
.detail-meta-block .value.green { color: #28a745; }
.detail-meta-block .value.red   { color: #dc3545; }
.detail-meta-block .pill {
    display: inline-block; padding: 4px 12px;
    background: #e3f2fd; color: #1976d2;
    border-radius: 16px; font-size: 13px; font-weight: 500;
}

.channels-section h4 {
    font-size: 11px; text-transform: uppercase;
    color: #888; letter-spacing: 0.5px;
    margin: 0 0 8px;
}

.channels-table { font-size: 13px; }
.channels-table th { background: #f8f9fa; }
.channels-table tr.selected { background: #d4edda !important; }
.channels-table tr:hover { background: #f9f9f9; cursor: pointer; }
.channels-table tr.editing { background: #fff8e1; }
.channels-table input {
    border: none; background: transparent; padding: 2px 4px;
    width: 100%; font-size: 13px;
}
.channels-table input:focus { background: white; outline: 1px solid #2E75B6; }

.actions-bar {
    display: flex; gap: 8px;
    margin-top: 16px; padding-top: 16px;
    border-top: 1px solid #eee;
}

.empty-state {
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    height: 100%; color: #888;
    text-align: center; padding: 40px;
}
.empty-state .icon { font-size: 48px; margin-bottom: 12px; opacity: 0.4; }

/* Modal */
.modal-bg {
    display: none; position: fixed; top: 0; left: 0;
    width: 100%; height: 100%; background: rgba(0,0,0,0.5);
    z-index: 100; justify-content: center; align-items: center;
}
.modal-bg.active { display: flex; }
.modal {
    background: white; padding: 24px; border-radius: 8px;
    max-width: 90%; max-height: 90vh; overflow-y: auto;
    min-width: 400px; box-shadow: 0 8px 24px rgba(0,0,0,0.2);
}
.modal h2 { margin-top: 0; }
.modal-actions {
    display: flex; gap: 12px; justify-content: flex-end;
    margin-top: 20px;
}

/* Toast */
.toast {
    position: fixed; bottom: 20px; right: 20px;
    padding: 12px 20px; border-radius: 6px; color: white;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 200; animation: slideIn 0.3s;
}
.toast.success { background: #28a745; }
.toast.error   { background: #dc3545; }
.toast.warning { background: #ffc107; color: #333; }
.toast.info    { background: #17a2b8; }

@keyframes slideIn {
    from { transform: translateX(100%); opacity: 0; }
    to   { transform: translateX(0); opacity: 1; }
}

.checkbox-cell { text-align: center; }
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : JS utilitaires
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/js/utils.js"] = '''const TYPES_CARTES = [
    "TOR_E","TOR_S","ANA_E","ANA_S",
    "CPU","ALIMENTATION","COUPLEUR",
    "COM_PROFINET","COM_MODBUS","COM_ETHERNET",
    "SWITCH","IO_LINK"
];

const TYPES_ES    = ["TOR_E","TOR_S","ANA_E","ANA_S"];
const TYPES_INFRA = ["CPU","ALIMENTATION","COUPLEUR","COM_PROFINET",
                     "COM_MODBUS","COM_ETHERNET","SWITCH","IO_LINK"];

const MARQUES = ["Siemens","Schneider","Wago"];

const FAMILLES = {
    "Siemens":   ["S7-1200","S7-1500","S7-1500SP","S7-300"],
    "Schneider": ["M340","M580","Momentum"],
    "Wago":      ["750","1000"]
};

const TYPE_LABELS = {
    "TOR_E":"🟢 TOR Entrée","TOR_S":"🔴 TOR Sortie",
    "ANA_E":"🔵 ANA Entrée","ANA_S":"🟠 ANA Sortie",
    "CPU":"🖥️ CPU","ALIMENTATION":"⚡ Alim.",
    "COUPLEUR":"🔗 Tête station","COM_PROFINET":"🌐 PROFINET",
    "COM_MODBUS":"🔌 Modbus","COM_ETHERNET":"🔷 Ethernet",
    "SWITCH":"🔀 Switch","IO_LINK":"🔶 IO-Link"
};

const TYPE_LABELS_COURT = {
    "TOR_E":"DI","TOR_S":"DO","ANA_E":"AI","ANA_S":"AO",
    "CPU":"CPU","ALIMENTATION":"Alim.","COUPLEUR":"Tête station",
    "COM_PROFINET":"CP PROFINET","COM_MODBUS":"CP Modbus",
    "COM_ETHERNET":"CP Ethernet","SWITCH":"Switch","IO_LINK":"IO-Link"
};

function toast(message, type = 'info') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = message;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3000);
}

function showModal(html) {
    let bg = document.querySelector('.modal-bg');
    if (!bg) {
        bg = document.createElement('div');
        bg.className = 'modal-bg';
        document.body.appendChild(bg);
    }
    bg.innerHTML = `<div class='modal'>${html}</div>`;
    bg.classList.add('active');
    bg.onclick = (e) => { if (e.target === bg) closeModal(); };
}

function closeModal() {
    const bg = document.querySelector('.modal-bg');
    if (bg) bg.classList.remove('active');
}

function extractCpuShort(desc) {
    const m = desc?.match(/CPU\\s*\\d+[A-Z\\-]*/i);
    return m ? m[0] : null;
}

function extractCardShort(desc) {
    const m = desc?.match(/(?:DI|DQ|AI|AQ)\\s*\\d+x[^,;]+/i);
    return m ? m[0].trim() : (desc?.substring(0, 60) || '');
}
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : API wrapper
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/js/api.js"] = '''const API = {
    // Catalogue
    async getCatalogue()         { return (await fetch('/api/catalogue')).json(); },
    async addCarte(data)         { return (await fetch('/api/catalogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteCarte(id)        { return (await fetch(`/api/catalogue/${id}`, { method: 'DELETE' })).json(); },
    async importCartes(data)     { return (await fetch('/api/catalogue/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },

    // Signaux E/S
    async getSignaux()           { return (await fetch('/api/es')).json(); },
    async addSignal(data)        { return (await fetch('/api/es', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async updateSignal(id, data) { return (await fetch(`/api/es/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteSignal(id)       { return (await fetch(`/api/es/${id}`, { method: 'DELETE' })).json(); },
    async clearSignaux()         { return (await fetch('/api/es', { method: 'DELETE' })).json(); },
    async getAdresse(data)       { return (await fetch('/api/es/adresse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },

    // Racks
    async getRacks()             { return (await fetch('/api/rack')).json(); },
    async addRack(data)          { return (await fetch('/api/rack', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteRack(id)         { return (await fetch(`/api/rack/${id}`, { method: 'DELETE' })).json(); },
    async addSlot(rackId, data)  { return (await fetch(`/api/rack/${rackId}/slot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    })).json(); },
    async deleteSlot(rackId, n)  { return (await fetch(`/api/rack/${rackId}/slot/${n}`, { method: 'DELETE' })).json(); },
    async moveSlot(rackId, from, to) { return (await fetch(`/api/rack/${rackId}/slot/${from}/move`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to })
    })).json(); },

    // Logs
    async getLogs(params = {})   {
        const q = new URLSearchParams(params).toString();
        return (await fetch(`/api/logs?${q}`)).json();
    },
    async clearLogs()            { return (await fetch('/api/logs', { method: 'DELETE' })).json(); },
};
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : Page d'accueil
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/index.html"] = '''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Générateur E/S Automate</title>
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<nav>
    <span class="title">⚙️ Générateur E/S Automate</span>
    <a href="/" class="active">Accueil</a>
    <a href="/catalogue.html">🗂️ Catalogue</a>
    <a href="/liste_es.html">📋 Liste E/S</a>
    <a href="/io_plc.html">📟 I/O PLC</a>
    <a href="/logs.html">📜 Logs</a>
</nav>

<div class="container">
    <h1>Bienvenue</h1>
    <div class="card">
        <h2>Navigation</h2>
        <table>
            <tr><th>Page</th><th>Description</th></tr>
            <tr><td>🗂️ <a href="/catalogue.html">Catalogue</a></td><td>Gérer les cartes (Siemens, Schneider, Wago)</td></tr>
            <tr><td>📋 <a href="/liste_es.html">Liste E/S</a></td><td>Saisir et gérer les signaux</td></tr>
            <tr><td>📟 <a href="/io_plc.html">I/O PLC</a></td><td>Configuration racks + édition voies</td></tr>
            <tr><td>📜 <a href="/logs.html">Logs</a></td><td>Suivi des actions</td></tr>
        </table>
    </div>
    <div class="card" style="background:#e3f2fd">
        💡 Commencez par renseigner le <b>Catalogue des cartes</b>.
    </div>
</div>
</body>
</html>
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : Page Catalogue
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/catalogue.html"] = '''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Catalogue - Générateur E/S</title>
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<nav>
    <span class="title">⚙️ Générateur E/S</span>
    <a href="/">Accueil</a>
    <a href="/catalogue.html" class="active">🗂️ Catalogue</a>
    <a href="/liste_es.html">📋 Liste E/S</a>
    <a href="/io_plc.html">📟 I/O PLC</a>
    <a href="/logs.html">📜 Logs</a>
</nav>

<div class="container">
    <h1>🗂️ Catalogue des cartes E/S</h1>

    <div class="card">
        <h2>Filtres</h2>
        <div class="row">
            <div><label>Marque</label><select id="f-marque"><option>Toutes</option></select></div>
            <div><label>Type</label><select id="f-type"><option>Tous</option></select></div>
            <div><label>Famille</label><select id="f-famille"><option>Toutes</option></select></div>
        </div>
    </div>

    <div class="card">
        <h2 id="titre-table">Cartes</h2>
        <table id="table-cartes">
            <thead><tr>
                <th>Marque</th><th>Famille</th><th>Référence</th><th>Code Article</th>
                <th>Type</th><th>Voies</th><th>Tension</th><th>Description</th><th></th>
            </tr></thead>
            <tbody></tbody>
        </table>
    </div>

    <div class="card">
        <h2>➕ Ajouter une carte</h2>
        <form id="form-ajout">
            <div class="row">
                <div><label>Marque *</label><select name="marque" id="a-marque" required></select></div>
                <div><label>Famille *</label><select name="famille" id="a-famille" required></select></div>
                <div><label>Référence *</label><input name="reference" required></div>
                <div><label>Code Article</label><input name="code_article"></div>
            </div>
            <div class="row">
                <div><label>Type *</label><select name="type" id="a-type" required></select></div>
                <div><label>Voies</label><input type="number" name="nb_voies" value="16"></div>
                <div><label>Tension</label><input name="tension"></div>
            </div>
            <label>Description</label>
            <textarea name="description" rows="2"></textarea>

            <div id="bloc-cpu" style="display:none;margin-top:12px">
                <h3>🖥️ E/S intégrées CPU</h3>
                <div class="row">
                    <div><label>TOR_E</label><input type="number" name="es_integrees_tor_e" value="0"></div>
                    <div><label>TOR_S</label><input type="number" name="es_integrees_tor_s" value="0"></div>
                    <div><label>ANA_E</label><input type="number" name="es_integrees_ana_e" value="0"></div>
                    <div><label>ANA_S</label><input type="number" name="es_integrees_ana_s" value="0"></div>
                    <div><label>Adresse IP</label><input name="adresse_ip"></div>
                </div>
            </div>

            <button type="submit" class="success" style="margin-top:16px">✅ Ajouter</button>
        </form>
    </div>

    <div class="card">
        <h2>📤 Importer depuis CSV</h2>
        <p>Séparateur <code>;</code> — colonnes : marque, famille, reference, code_article, type, nb_voies, tension, description, es_integrees_*, adresse_ip</p>
        <input type="file" id="csv-file" accept=".csv">
        <div id="csv-preview" style="margin-top:12px"></div>
    </div>

    <div class="card">
        <button id="btn-export">📥 Exporter CSV</button>
    </div>
</div>

<script src="/js/utils.js"></script>
<script src="/js/api.js"></script>
<script>
let cartes = [];

async function loadCatalogue() {
    cartes = await API.getCatalogue();
    afficher();
}

function afficher() {
    // Filtres options
    const fm = document.getElementById('f-marque');
    const ft = document.getElementById('f-type');
    const ff = document.getElementById('f-famille');
    fm.innerHTML = '<option>Toutes</option>' + MARQUES.map(m => `<option>${m}</option>`).join('');
    ft.innerHTML = '<option>Tous</option>' + TYPES_CARTES.map(t => `<option value="${t}">${TYPE_LABELS[t]}</option>`).join('');

    const mq = fm.value, tp = ft.value, fa = ff.value;
    let liste = cartes;
    if (mq !== 'Toutes') liste = liste.filter(c => c.marque === mq);
    if (tp !== 'Tous')   liste = liste.filter(c => c.type === tp);
    if (fa !== 'Toutes') liste = liste.filter(c => c.famille === fa);

    document.getElementById('titre-table').textContent = `Cartes (${liste.length})`;
    const tbody = document.querySelector('#table-cartes tbody');
    tbody.innerHTML = liste.map(c => `
        <tr>
            <td>${c.marque}</td><td>${c.famille}</td>
            <td>${c.reference}</td><td>${c.code_article || ''}</td>
            <td>${TYPE_LABELS[c.type] || c.type}</td>
            <td>${c.nb_voies}</td><td>${c.tension || ''}</td>
            <td>${(c.description || '').substring(0, 60)}</td>
            <td><button class="danger" onclick="supprimer('${c.id}')">🗑️</button></td>
        </tr>`).join('');
}

async function supprimer(id) {
    if (!confirm('Supprimer cette carte ?')) return;
    await API.deleteCarte(id);
    toast('Carte supprimée', 'warning');
    loadCatalogue();
}

// Filtres famille dynamique
document.getElementById('f-marque').onchange = (e) => {
    const ff = document.getElementById('f-famille');
    const familles = FAMILLES[e.target.value] || [];
    const all = e.target.value === 'Toutes'
        ? Object.values(FAMILLES).flat() : familles;
    ff.innerHTML = '<option>Toutes</option>' + all.map(f => `<option>${f}</option>`).join('');
    afficher();
};
document.getElementById('f-type').onchange    = afficher;
document.getElementById('f-famille').onchange = afficher;

// Formulaire ajout
function initForm() {
    const am = document.getElementById('a-marque');
    const af = document.getElementById('a-famille');
    const at = document.getElementById('a-type');
    am.innerHTML = MARQUES.map(m => `<option>${m}</option>`).join('');
    at.innerHTML = TYPES_CARTES.map(t => `<option value="${t}">${TYPE_LABELS[t]}</option>`).join('');
    am.onchange = () => {
        af.innerHTML = (FAMILLES[am.value] || []).map(f => `<option>${f}</option>`).join('');
    };
    am.onchange();
    at.onchange = () => {
        document.getElementById('bloc-cpu').style.display = at.value === 'CPU' ? 'block' : 'none';
    };
}

document.getElementById('form-ajout').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd);
    await API.addCarte(data);
    toast('Carte ajoutée', 'success');
    e.target.reset();
    document.getElementById('a-marque').onchange();
    loadCatalogue();
};

// Export CSV
document.getElementById('btn-export').onclick = () => {
    const headers = Object.keys(cartes[0] || {}).filter(k => k !== 'id');
    const csv = [headers.join(';')].concat(
        cartes.map(c => headers.map(h => `"${(c[h] ?? '').toString().replace(/"/g,'""')}"`).join(';'))
    ).join('\\n');
    const blob = new Blob(['\\ufeff' + csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'catalogue.csv';
    a.click();
};

// Import CSV
document.getElementById('csv-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\\r?\\n/).filter(l => l.trim());
    if (lines.length < 2) return toast('Fichier vide', 'error');
    const headers = lines[0].split(';').map(h => h.trim().toLowerCase().replace(/"/g, ''));
    const rows = lines.slice(1).map(l => {
        const vals = l.split(';').map(v => v.replace(/^"|"$/g, '').replace(/""/g, '"'));
        const obj = {};
        headers.forEach((h, i) => obj[h] = vals[i] || '');
        return obj;
    }).filter(r => TYPES_CARTES.includes((r.type || '').toUpperCase()));

    document.getElementById('csv-preview').innerHTML = `
        <p><b>${rows.length} carte(s) détectée(s)</b></p>
        <label>Mode :</label>
        <select id="csv-mode">
            <option value="append">Ajouter aux existantes</option>
            <option value="replace">Remplacer tout</option>
        </select>
        <button class="success" onclick="confirmImport()">✅ Confirmer</button>
    `;
    window._csvRows = rows;
};

async function confirmImport() {
    const mode = document.getElementById('csv-mode').value;
    const r = await API.importCartes({ cartes: window._csvRows, mode });
    toast(`${r.imported} carte(s) importée(s)`, 'success');
    document.getElementById('csv-preview').innerHTML = '';
    document.getElementById('csv-file').value = '';
    loadCatalogue();
}

initForm();
loadCatalogue();
</script>
</body>
</html>
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : Page Liste E/S
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/liste_es.html"] = '''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Liste E/S</title>
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<nav>
    <span class="title">⚙️ Générateur E/S</span>
    <a href="/">Accueil</a>
    <a href="/catalogue.html">🗂️ Catalogue</a>
    <a href="/liste_es.html" class="active">📋 Liste E/S</a>
    <a href="/io_plc.html">📟 I/O PLC</a>
    <a href="/logs.html">📜 Logs</a>
</nav>

<div class="container">
    <h1>📋 Liste des Entrées / Sorties</h1>

    <div class="card">
        <h2>📊 Compteurs</h2>
        <div class="row" id="compteurs"></div>
    </div>

    <div class="card">
        <h2 id="titre-signaux">Signaux</h2>
        <div class="row" style="margin-bottom:12px">
            <div><label>Type</label><select id="f-type"><option>Tous</option></select></div>
            <div><label>Réserve</label><select id="f-reserve"><option>Tous</option><option>Oui</option><option>Non</option></select></div>
            <div><label>Recherche</label><input id="f-search" placeholder="tag ou description"></div>
        </div>
        <table id="table-signaux">
            <thead><tr>
                <th>Adresse</th><th>Tag</th><th>Description</th><th>Type</th><th>Localisation</th>
                <th>R/S/V</th><th>Carte</th><th>R</th><th></th>
            </tr></thead>
            <tbody></tbody>
        </table>
    </div>

    <div class="card">
        <h2>➕ Ajouter un signal</h2>
        <form id="form-ajout">
            <div class="row">
                <div><label>Adresse</label><input name="adresse"></div>
                <div><label>Tag *</label><input name="tag" required></div>
                <div><label>Description</label><input name="description"></div>
                <div><label>Type *</label><select name="type" id="a-type"></select></div>
                <div><label>Localisation</label><input name="localisation"></div>
            </div>
            <div class="row">
                <div><label>Rack</label><input type="number" name="rack" value="0"></div>
                <div><label>Slot</label><input type="number" name="slot" value="0"></div>
                <div><label>Voie</label><input type="number" name="voie" value="0"></div>
            </div>
            <label><input type="checkbox" name="reserve"> Réserve</label>
            <button type="submit" class="success" style="margin-top:12px">✅ Ajouter</button>
        </form>
    </div>

    <div class="card">
        <button id="btn-export">📥 Exporter Excel (CSV)</button>
        <button id="btn-clear" class="danger">⚠️ Vider la liste</button>
    </div>
</div>

<script src="/js/utils.js"></script>
<script src="/js/api.js"></script>
<script>
let signaux = [];
let cartes  = [];

async function load() {
    [signaux, cartes] = await Promise.all([API.getSignaux(), API.getCatalogue()]);
    afficher();
}

function afficher() {
    // Compteurs
    const stats = {};
    TYPES_ES.forEach(t => stats[t] = { used: 0, reserve: 0 });
    signaux.forEach(s => {
        if (stats[s.type]) {
            if (s.reserve) stats[s.type].reserve++;
            else           stats[s.type].used++;
        }
    });
    document.getElementById('compteurs').innerHTML = TYPES_ES.map(t => `
        <div class="card" style="margin:0;flex:1">
            <div style="font-size:12px;color:#666">${TYPE_LABELS[t]}</div>
            <div style="font-size:24px;font-weight:bold">${stats[t].used}</div>
            <div style="font-size:12px;color:#28a745">+${stats[t].reserve} réserve(s)</div>
        </div>`).join('');

    // Filtres
    const ft = document.getElementById('f-type');
    ft.innerHTML = '<option>Tous</option>' + TYPES_ES.map(t => `<option value="${t}">${TYPE_LABELS[t]}</option>`).join('');
    document.getElementById('a-type').innerHTML = TYPES_ES.map(t => `<option value="${t}">${TYPE_LABELS[t]}</option>`).join('');

    // Filtrage
    const tp = ft.value;
    const rs = document.getElementById('f-reserve').value;
    const sr = document.getElementById('f-search').value.toLowerCase();
    let liste = signaux;
    if (tp !== 'Tous')   liste = liste.filter(s => s.type === tp);
    if (rs === 'Oui')    liste = liste.filter(s => s.reserve);
    else if (rs === 'Non') liste = liste.filter(s => !s.reserve);
    if (sr) liste = liste.filter(s => (s.tag || '').toLowerCase().includes(sr) || (s.description || '').toLowerCase().includes(sr));

    document.getElementById('titre-signaux').textContent = `Signaux (${liste.length} / ${signaux.length})`;
    const tbody = document.querySelector('#table-signaux tbody');
    tbody.innerHTML = liste.map(s => {
        const c = cartes.find(x => x.id === s.carte_id) || {};
        return `<tr>
            <td>${s.adresse || ''}</td>
            <td>${s.tag}</td><td>${s.description || ''}</td>
            <td>${TYPE_LABELS[s.type] || s.type}</td>
            <td>${s.localisation || ''}</td>
            <td>${s.rack}/${s.slot}/${s.voie}</td>
            <td>${c.reference || '—'}</td>
            <td class="checkbox-cell">${s.reserve ? '✅' : ''}</td>
            <td><button class="danger" onclick="supprimer('${s.id}')">🗑️</button></td>
        </tr>`;
    }).join('');
}

async function supprimer(id) {
    if (!confirm('Supprimer ce signal ?')) return;
    await API.deleteSignal(id);
    load();
}

document.getElementById('f-type').onchange    = afficher;
document.getElementById('f-reserve').onchange = afficher;
document.getElementById('f-search').oninput   = afficher;

document.getElementById('form-ajout').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = Object.fromEntries(fd);
    data.reserve = !!data.reserve;
    await API.addSignal(data);
    toast('Signal ajouté', 'success');
    e.target.reset();
    load();
};

document.getElementById('btn-export').onclick = () => {
    const headers = ['tag','description','type','localisation','rack','slot','voie','adresse','reserve','commentaire'];
    const csv = [headers.join(';')].concat(
        signaux.map(s => headers.map(h => `"${(s[h] ?? '').toString()}"`).join(';'))
    ).join('\\n');
    const blob = new Blob(['\\ufeff' + csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'liste_es.csv';
    a.click();
};

document.getElementById('btn-clear').onclick = async () => {
    if (!confirm('Vider toute la liste E/S ?')) return;
    await API.clearSignaux();
    toast('Liste vidée', 'warning');
    load();
};

load();
</script>
</body>
</html>
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : Page I/O PLC (la principale)
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/io_plc.html"] = '''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>I/O PLC</title>
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<nav>
    <span class="title">⚙️ Générateur E/S</span>
    <a href="/">Accueil</a>
    <a href="/catalogue.html">🗂️ Catalogue</a>
    <a href="/liste_es.html">📋 Liste E/S</a>
    <a href="/io_plc.html" class="active">📟 I/O PLC</a>
    <a href="/logs.html">📜 Logs</a>
</nav>

<div class="container-fluid">
    <div class="io-layout">
        <!-- Arborescence à gauche -->
        <div class="tree-panel">
            <div class="tree-header">
                <h3>Structure Hardware</h3>
                <button class="small success" id="btn-add-card">+ Carte</button>
            </div>
            <ul class="tree" id="tree"></ul>
        </div>

        <!-- Détail à droite -->
        <div class="detail-panel" id="detail"></div>
    </div>
</div>

<script src="/js/utils.js"></script>
<script src="/js/api.js"></script>
<script>
let racks = [], catalogue = [], signaux = [];
let selectedRack = null, selectedSlot = null;
let selectedView = null;  // 'cpu' pour bilan global, ou null
let editingRows = {};

async function load() {
    [racks, catalogue, signaux] = await Promise.all([
        API.getRacks(), API.getCatalogue(), API.getSignaux()
    ]);
    renderTree();
    renderDetail();
}

// ─── Arborescence ──────────────────────────────────────────────────────────

function renderTree() {
    const tree = document.getElementById('tree');
    if (racks.length === 0) {
        tree.innerHTML = `<li style="padding:16px;color:#888;text-align:center">
            Aucune armoire<br><br>
            <button class="small success" onclick="showAddRack()">➕ Créer armoire</button>
        </li>`;
        return;
    }

    // PLC (rack principal)
    const rackP = racks.find(r => r.type === 'principal');
    const cpu0  = rackP?.slots[0] ? catalogue.find(c => c.id === rackP.slots[0].carte_id) : null;
    const nomPlc = (cpu0 && extractCpuShort(cpu0.description)) || 'PLC01';
    const selPlc = selectedView === 'cpu' ? 'selected' : '';

    let html = `<li>
        <div class="tree-node ${selPlc}" onclick="selectCpu()">
            <span class="arrow open" id="arrow-plc" onclick="event.stopPropagation();togglePlcTree()">▶</span>
            <span>🖥️</span>
            <span class="label"><b>${nomPlc} : ${rackP?.nom || ''}</b></span>
        </div>
        <ul class="tree-children" id="plc-children">`;

    racks.forEach(rack => {
        html += renderRackTree(rack);
    });

    html += `</ul></li>`;
    tree.innerHTML = html;
}

function renderRackTree(rack) {
    const isOpen = true;
    let html = `<li>
        <div class="tree-node" onclick="toggleRackTree('${rack.id}')">
            <span class="arrow ${isOpen ? 'open' : ''}" id="arrow-${rack.id}">▶</span>
            <span>🟧</span>
            <span class="label"><b>${rack.nom}</b></span>
        </div>
        <ul class="tree-children" id="children-${rack.id}">`;

    rack.slots.forEach((slot, i) => {
        const c = catalogue.find(x => x.id === slot.carte_id);
        let tc, label, nbCh;
        if (slot.virtuel) {
            tc    = slot.type_virtuel;
            nbCh  = slot.nb_voies_virtuel;
            label = `${nbCh} Digital ${tc.includes('TOR_E') ? 'Inputs' : tc.includes('TOR_S') ? 'Outputs' : tc.includes('ANA_E') ? 'Analog In' : 'Analog Out'}`;
            if (tc === 'ANA_E') label = `${nbCh} Analog Inputs`;
            if (tc === 'ANA_S') label = `${nbCh} Analog Outputs`;
            if (tc === 'TOR_E') label = `${nbCh} Digital Inputs`;
            if (tc === 'TOR_S') label = `${nbCh} Digital Outputs`;
        } else if (c) {
            tc   = c.type;
            nbCh = c.nb_voies;
            label = extractCardShort(c.description) || c.reference;
        } else {
            tc = '?'; label = '—'; nbCh = 0;
        }

        const badge = TYPE_LABELS_COURT[tc] || tc.substring(0, 2);
        const selected = selectedRack === rack.id && selectedSlot === i ? 'selected' : '';
        const editable = TYPES_ES.includes(tc);
        const verrouille = slot.verrouille;
        const draggable = !verrouille;
        const cls = `tree-node ${selected} ${draggable ? 'draggable' : 'locked'}`;

        html += `<li>
            <div class="${cls}"
                 ${draggable ? `draggable="true"
                    ondragstart="onDragStart(event, '${rack.id}', ${i})"
                    ondragend="onDragEnd(event)"` : ''}
                 ondragover="onDragOver(event, '${rack.id}', ${i})"
                 ondragleave="onDragLeave(event)"
                 ondrop="onDrop(event, '${rack.id}', ${i})"
                 onclick="${editable ? `selectSlot('${rack.id}', ${i})` : `selectSlotInfo('${rack.id}', ${i})`}">
                ${draggable ? '<span class="drag-handle" title="Glisser pour déplacer">⋮⋮</span>' : '<span style="width:14px;display:inline-block"></span>'}
                <span class="badge ${tc}">${badge}</span>
                <span class="label">${label}</span>
                <span class="chan-count">${nbCh}ch</span>
            </div>
        </li>`;
    });

    html += `</ul></li>`;
    return html;
}

function togglePlcTree() {
    const ch = document.getElementById('plc-children');
    const ar = document.getElementById('arrow-plc');
    if (ch.style.display === 'none') {
        ch.style.display = '';
        ar.classList.add('open');
    } else {
        ch.style.display = 'none';
        ar.classList.remove('open');
    }
}

function toggleRackTree(rackId) {
    const ch = document.getElementById(`children-${rackId}`);
    const ar = document.getElementById(`arrow-${rackId}`);
    if (ch.style.display === 'none') {
        ch.style.display = '';
        ar.classList.add('open');
    } else {
        ch.style.display = 'none';
        ar.classList.remove('open');
    }
}

function selectSlot(rackId, slotN) {
    selectedView = null;
    selectedRack = rackId;
    selectedSlot = slotN;
    editingRows = {};
    renderTree();
    renderDetail();
}

function selectCpu() {
    selectedView = 'cpu';
    selectedRack = null;
    selectedSlot = null;
    editingRows = {};
    renderTree();
    renderDetail();
}

function selectSlotInfo(rackId, slotN) {
    // Sélection sans édition (cartes non E/S)
    selectedView = null;
    selectedRack = rackId;
    selectedSlot = slotN;
    editingRows = {};
    renderTree();
    renderDetail();
}

// ─── DRAG & DROP ───────────────────────────────────────────────────────────

let dragSource = null;   // { rackId, slotN }

function onDragStart(e, rackId, slotN) {
    dragSource = { rackId, slotN };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${rackId}|${slotN}`);
    e.currentTarget.classList.add('dragging');
}

function onDragEnd(e) {
    e.currentTarget.classList.remove('dragging');
    document.querySelectorAll('.drag-over-top, .drag-over-bottom').forEach(el => {
        el.classList.remove('drag-over-top', 'drag-over-bottom');
    });
}

function onDragOver(e, rackId, slotN) {
    if (!dragSource || dragSource.rackId !== rackId) return;
    if (dragSource.slotN === slotN) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;

    document.querySelectorAll('.drag-over-top, .drag-over-bottom').forEach(el => {
        if (el !== target) el.classList.remove('drag-over-top', 'drag-over-bottom');
    });

    if (e.clientY < mid) {
        target.classList.add('drag-over-top');
        target.classList.remove('drag-over-bottom');
    } else {
        target.classList.add('drag-over-bottom');
        target.classList.remove('drag-over-top');
    }
}

function onDragLeave(e) {
    e.currentTarget.classList.remove('drag-over-top', 'drag-over-bottom');
}

async function onDrop(e, rackId, slotN) {
    e.preventDefault();
    if (!dragSource || dragSource.rackId !== rackId) {
        toast('Impossible de déplacer entre armoires différentes', 'error');
        return;
    }
    if (dragSource.slotN === slotN) return;

    const target = e.currentTarget;
    const rect = target.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    let to = slotN;

    // Si déposé sur la moitié basse → après ce slot
    if (e.clientY >= mid) to = slotN + 1;

    // Si la source est avant la cible, on décale (car le splice ré-aligne)
    if (dragSource.slotN < to) to -= 1;

    // Protection slot 0 verrouillé
    if (to === 0) {
        const rack = racks.find(r => r.id === rackId);
        if (rack.slots[0]?.verrouille) {
            toast('Impossible de placer avant le slot 0 (CPU)', 'error');
            target.classList.remove('drag-over-top', 'drag-over-bottom');
            return;
        }
    }

    target.classList.remove('drag-over-top', 'drag-over-bottom');

    try {
        await API.moveSlot(rackId, dragSource.slotN, to);
        toast(`Slot déplacé en position ${to}`, 'success');
        // Mettre à jour la sélection si on déplace le slot sélectionné
        if (selectedRack === rackId && selectedSlot === dragSource.slotN) {
            selectedSlot = to;
        }
        dragSource = null;
        load();
    } catch (err) {
        toast('Erreur lors du déplacement', 'error');
    }
}

// ─── Panneau de détail ─────────────────────────────────────────────────────

function renderDetail() {
    const panel = document.getElementById('detail');

    // Vue bilan global (clic sur CPU/PLC)
    if (selectedView === 'cpu') {
        return renderBilanGlobal(panel);
    }

    if (!selectedRack || selectedSlot === null) {
        panel.innerHTML = `<div class="empty-state">
            <div class="icon">📟</div>
            <div>Sélectionnez une carte dans l'arborescence</div>
            <div style="margin-top:16px;font-size:13px">
                ou <a href="#" onclick="showAddRack();return false">créez une armoire</a>
            </div>
        </div>`;
        return;
    }

    const rack = racks.find(r => r.id === selectedRack);
    const slot = rack.slots[selectedSlot];
    const c    = catalogue.find(x => x.id === slot.carte_id);
    if (!c) { panel.innerHTML = '<p>Carte introuvable</p>'; return; }

    const typeC    = slot.virtuel ? slot.type_virtuel : c.type;
    const nbVoies  = slot.virtuel ? slot.nb_voies_virtuel : c.nb_voies;
    const desc     = slot.virtuel
        ? `E/S intégrées CPU — ${nbVoies}${TYPE_LABELS_COURT[typeC]}`
        : extractCardShort(c.description) || c.description?.substring(0, 60);

    const sigsS = signaux.filter(s => s.rack === rack.numero && s.slot === selectedSlot);
    const used  = sigsS.filter(s => !s.reserve && s.tag).length;
    const sparePct = nbVoies ? Math.round((nbVoies - used) / nbVoies * 100) : 0;

    const titreModule = `Module ${selectedSlot}: ${desc}`;

    let html = `
        <div class="detail-title">${titreModule}</div>

        <div class="detail-meta">
            <div class="detail-meta-block">
                <label>TYPE</label>
                <span class="pill">${desc}</span>
            </div>
            <div class="detail-meta-block">
                <label>RÉSEAU</label>
                <div class="value">${c.famille || 'PROFINET'}</div>
            </div>
            <div class="detail-meta-block">
                <label>RÉFÉRENCE</label>
                <div class="value">${c.reference}</div>
            </div>
        </div>

        <div class="detail-meta">
            <div class="detail-meta-block">
                <label>CANAUX</label>
                <div class="value big">${nbVoies}</div>
            </div>
            <div class="detail-meta-block">
                <label>UTILISÉS</label>
                <div class="value big green">${used}</div>
            </div>
            <div class="detail-meta-block">
                <label>RÉSERVE</label>
                <div class="value big ${sparePct === 0 ? 'red' : 'green'}">${nbVoies - used} (${sparePct}%)</div>
            </div>
        </div>

        <div class="channels-section">
            <h4>CANAUX</h4>
            <table class="channels-table">
                <thead><tr>
                    <th>Canal</th><th>Adresse</th><th>Item</th>
                    <th>Description</th><th>Type</th>
                </tr></thead>
                <tbody>`;

    for (let v = 0; v < nbVoies; v++) {
        const sig = sigsS.find(s => s.voie === v);
        const isEditing = editingRows[v];
        const badge = TYPE_LABELS_COURT[typeC] || typeC.substring(0, 2);

        if (isEditing) {
            html += `<tr class="editing" data-voie="${v}">
                <td>Ch.${v}</td>
                <td><input class="i-adr" value="${sig?.adresse || ''}"></td>
                <td><input class="i-tag" value="${sig?.tag || ''}" placeholder="Tag"></td>
                <td><input class="i-desc" value="${sig?.description || ''}" placeholder="Description"></td>
                <td><span class="badge ${typeC}">${badge}</span></td>
            </tr>`;
        } else {
            const rowClass = sig?.tag ? '' : '';
            html += `<tr data-voie="${v}" onclick="editRow(${v})" class="${rowClass}">
                <td>Ch.${v}</td>
                <td>${sig?.adresse || ''}</td>
                <td>${sig?.tag || ''}</td>
                <td>${sig?.description || ''}</td>
                <td><span class="badge ${typeC}">${badge}</span></td>
            </tr>`;
        }
    }

    html += `</tbody></table>

        <div class="actions-bar">
            <button class="outline small" onclick="moveSlot(-1)">↑ Monter</button>
            <button class="outline small" onclick="moveSlot(1)">↓ Descendre</button>
            <button class="danger small" onclick="supprimerSlot()">🗑️ Supprimer</button>
            ${Object.keys(editingRows).length > 0 ? `
                <button class="success small" onclick="sauverEdits()" style="margin-left:auto">💾 Sauvegarder</button>
                <button class="secondary small" onclick="cancelEdits()">Annuler</button>
            ` : ''}
        </div>
    </div>`;

    panel.innerHTML = html;
}

function editRow(voie) {
    editingRows[voie] = true;
    renderDetail();
    // Focus sur le champ tag de la ligne éditée
    setTimeout(() => {
        const tr = document.querySelector(`tr[data-voie="${voie}"].editing`);
        const inp = tr?.querySelector('.i-tag');
        if (inp) inp.focus();
    }, 50);
}

async function sauverEdits() {
    const rack = racks.find(r => r.id === selectedRack);
    const slot = rack.slots[selectedSlot];
    const c    = catalogue.find(x => x.id === slot.carte_id);
    const typeC = slot.virtuel ? slot.type_virtuel : c.type;
    const sigsS = signaux.filter(s => s.rack === rack.numero && s.slot === selectedSlot);

    for (const voieStr of Object.keys(editingRows)) {
        const voie = parseInt(voieStr);
        const tr = document.querySelector(`tr[data-voie="${voie}"].editing`);
        if (!tr) continue;
        const tag = tr.querySelector('.i-tag').value.trim();
        const desc = tr.querySelector('.i-desc').value;
        const adr = tr.querySelector('.i-adr').value;

        const sig = sigsS.find(s => s.voie === voie);
        if (!tag && sig) {
            // Effacer le signal si vide
            await API.deleteSignal(sig.id);
        } else if (tag) {
            const data = {
                tag, description: desc, adresse: adr,
                type: typeC, rack: rack.numero,
                slot: selectedSlot, voie, carte_id: c.id,
                reserve: false, localisation: sig?.localisation || ''
            };
            if (sig) await API.updateSignal(sig.id, data);
            else     await API.addSignal(data);
        }
    }

    editingRows = {};
    toast('Modifications sauvegardées', 'success');
    load();
}

function cancelEdits() {
    editingRows = {};
    renderDetail();
}

async function supprimerSlot() {
    if (!confirm('Supprimer ce slot ?')) return;
    await API.deleteSlot(selectedRack, selectedSlot);
    selectedSlot = null;
    toast('Slot supprimé', 'warning');
    load();
}

async function moveSlot(direction) {
    // Pour l'instant pas d'API de déplacement, on prévient
    toast('Fonction de déplacement à venir', 'info');
}

// ─── MODALES ───────────────────────────────────────────────────────────────

function showAddRack() {
    const cpus = catalogue.filter(c => c.type === 'CPU');
    showModal(`
        <h2>➕ Ajouter une armoire</h2>
        <label>Nom *</label><input id="m-nom">
        <label>Type</label>
        <select id="m-type" onchange="document.getElementById('m-cpu-bloc').style.display = this.value==='principal' ? 'block':'none'">
            <option value="principal">Principal</option>
            <option value="extension">Extension</option>
        </select>
        <label>Description</label><input id="m-desc">
        <div id="m-cpu-bloc">
            <label>CPU — Slot 0 *</label>
            <select id="m-cpu">
                ${cpus.map(c => `<option value="${c.id}">${extractCpuShort(c.description) || c.reference} — ${c.reference} (${c.marque})</option>`).join('')}
            </select>
        </div>
        <div class="modal-actions">
            <button class="secondary" onclick="closeModal()">Annuler</button>
            <button class="success" onclick="creerRack()">✅ Créer</button>
        </div>
    `);
}

async function creerRack() {
    const data = {
        nom: document.getElementById('m-nom').value,
        type: document.getElementById('m-type').value,
        description: document.getElementById('m-desc').value,
        cpu_id: document.getElementById('m-cpu')?.value || ''
    };
    if (!data.nom) return toast('Nom obligatoire', 'error');
    if (data.type === 'principal' && !data.cpu_id) return toast('CPU obligatoire', 'error');
    await API.addRack(data);
    toast('Armoire créée', 'success');
    closeModal();
    load();
}

document.getElementById('btn-add-card').onclick = () => {
    if (racks.length === 0) {
        showAddRack();
        return;
    }
    showAddCarteModal();
};

function showAddCarteModal() {
    const rackSelected = selectedRack ? racks.find(r => r.id === selectedRack) : racks[0];
    const cpu0 = rackSelected.slots[0] ? catalogue.find(c => c.id === rackSelected.slots[0].carte_id) : null;
    const famille = cpu0?.famille || '';
    const marque  = cpu0?.marque || '';
    const compatibles = catalogue.filter(c =>
        c.type !== 'CPU' &&
        (!famille || c.famille === famille) &&
        (!marque  || c.marque  === marque)
    );

    const racksOpts = racks.map(r => `<option value="${r.id}" ${r.id === rackSelected.id ? 'selected' : ''}>${r.nom}</option>`).join('');

    showModal(`
        <h2>➕ Ajouter une carte</h2>
        <label>Armoire</label>
        <select id="m-rack">${racksOpts}</select>
        <p style="color:#666;font-size:13px;margin:8px 0">Compatibles avec <b>${marque} ${famille}</b></p>
        <label>Carte</label>
        <select id="m-carte">
            ${compatibles.map(c => `<option value="${c.id}">${TYPE_LABELS_COURT[c.type]} — ${extractCardShort(c.description)} — ${c.reference}</option>`).join('')}
        </select>
        <div class="row">
            <div><label>Nombre</label><input type="number" id="m-nb" value="1" min="1" max="20"></div>
        </div>
        <div class="modal-actions">
            <button class="secondary" onclick="closeModal()">Annuler</button>
            <button class="success" onclick="ajouterCarte()">✅ Ajouter</button>
        </div>
    `);
}

async function ajouterCarte() {
    const rackId  = document.getElementById('m-rack').value;
    const carteId = document.getElementById('m-carte').value;
    const nb      = parseInt(document.getElementById('m-nb').value) || 1;
    await API.addSlot(rackId, { carte_id: carteId, nombre: nb });
    toast(`${nb} carte(s) ajoutée(s)`, 'success');
    closeModal();
    load();
}

load();
</script>
</body>
</html>
'''

# ═══════════════════════════════════════════════════════════════════════════
# Frontend : Page Logs
# ═══════════════════════════════════════════════════════════════════════════
FICHIERS["public/logs.html"] = '''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Logs</title>
<link rel="stylesheet" href="/css/style.css">
</head>
<body>
<nav>
    <span class="title">⚙️ Générateur E/S</span>
    <a href="/">Accueil</a>
    <a href="/catalogue.html">🗂️ Catalogue</a>
    <a href="/liste_es.html">📋 Liste E/S</a>
    <a href="/io_plc.html">📟 I/O PLC</a>
    <a href="/logs.html" class="active">📜 Logs</a>
</nav>

<div class="container">
    <h1>📜 Logs</h1>
    <div class="card">
        <div class="row">
            <div><label>Niveau</label>
                <select id="f-niv">
                    <option>Tous</option><option>INFO</option><option>SUCCESS</option>
                    <option>WARNING</option><option>ERROR</option>
                </select>
            </div>
            <div><label>Module</label>
                <select id="f-mod">
                    <option>Tous</option><option>catalogue</option>
                    <option>es_list</option><option>rack</option>
                </select>
            </div>
            <div><label>&nbsp;</label>
                <button id="btn-refresh">🔄 Rafraîchir</button>
                <button class="danger" id="btn-clear">🗑️ Effacer</button>
            </div>
        </div>
    </div>
    <div class="card">
        <table id="table-logs">
            <thead><tr><th>Horodatage</th><th>Niveau</th><th>Module</th><th>Message</th></tr></thead>
            <tbody></tbody>
        </table>
    </div>
</div>

<script src="/js/api.js"></script>
<script>
const NIV = { INFO:'ℹ️', SUCCESS:'✅', WARNING:'⚠️', ERROR:'❌' };
const COL = {
    SUCCESS:'#C6EFCE', WARNING:'#FFEB9C',
    ERROR:'#FFC7CE',  INFO:'#E2EFDA'
};

async function load() {
    const niveau = document.getElementById('f-niv').value;
    const module = document.getElementById('f-mod').value;
    const logs = await API.getLogs({ niveau, module, limit: 200 });
    document.querySelector('#table-logs tbody').innerHTML = logs.map(l => `
        <tr style="background:${COL[l.niveau] || ''}">
            <td>${l.timestamp}</td>
            <td>${NIV[l.niveau] || ''} ${l.niveau}</td>
            <td>${l.module}</td>
            <td>${l.message}</td>
        </tr>`).join('');
}

document.getElementById('btn-refresh').onclick = load;
document.getElementById('btn-clear').onclick = async () => {
    if (!confirm('Effacer les logs ?')) return;
    await API.clearLogs();
    load();
};
document.getElementById('f-niv').onchange = load;
document.getElementById('f-mod').onchange = load;
load();
</script>
</body>
</html>
'''

# ═══════════════════════════════════════════════════════════════════════════
# INSTALLATION
# ═══════════════════════════════════════════════════════════════════════════

def horodatage():
    return datetime.now().strftime("%Y%m%d_%H%M%S")


def installer():
    print("=" * 70)
    print(" INSTALLATEUR WEB — Generateur E/S Automate (Node.js)")
    print("=" * 70)
    print(f"\n Dossier cible : {ROOT}\n")

    nb_crees = nb_maj = nb_inchanges = nb_data = 0

    for chemin_rel, contenu in FICHIERS.items():
        fichier = ROOT / chemin_rel
        fichier.parent.mkdir(parents=True, exist_ok=True)

        if chemin_rel in FICHIERS_DATA:
            if fichier.exists():
                print(f"  💾 {chemin_rel:50}  (données préservées)")
                nb_data += 1
            else:
                with open(fichier, "w", encoding="utf-8") as f:
                    f.write(contenu)
                print(f"  ✓  {chemin_rel:50}  (créé)")
                nb_crees += 1
            continue

        if not fichier.exists():
            with open(fichier, "w", encoding="utf-8") as f:
                f.write(contenu)
            print(f"  ✓  {chemin_rel:50}  (créé)")
            nb_crees += 1
        else:
            try:
                with open(fichier, "r", encoding="utf-8") as f:
                    actuel = f.read()
            except Exception:
                actuel = ""
            if actuel == contenu:
                print(f"  ⏭  {chemin_rel:50}  (inchangé)")
                nb_inchanges += 1
            else:
                old = fichier.with_suffix(fichier.suffix + f".old.{horodatage()}")
                shutil.move(str(fichier), str(old))
                with open(fichier, "w", encoding="utf-8") as f:
                    f.write(contenu)
                print(f"  🔄 {chemin_rel:50}  (MAJ + .old)")
                nb_maj += 1

    print(f"\n  📊 {nb_crees} créés, {nb_maj} MAJ, {nb_inchanges} inchangés, "
          f"{nb_data} données préservées")
    print("\n" + "=" * 70)
    print(" ✅ INSTALLATION TERMINÉE")
    print("=" * 70)
    print("""
 Pour lancer :
   1. Installez Node.js depuis https://nodejs.org (si pas déjà fait)
   2. Double-cliquez sur lancer.bat
   3. Le navigateur s'ouvre sur http://localhost:3000

 Premier lancement : npm install (téléchargement des dépendances) ~1 min
""")
    input("\n Appuyez sur ENTRÉE pour fermer...")


if __name__ == "__main__":
    installer()
