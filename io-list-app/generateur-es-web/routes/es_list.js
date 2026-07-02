const express = require('express');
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
