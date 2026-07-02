const express = require('express');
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
