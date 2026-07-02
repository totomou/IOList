const express = require('express');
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
