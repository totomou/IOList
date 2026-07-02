const express = require('express');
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
