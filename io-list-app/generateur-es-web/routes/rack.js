const express = require('express');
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
