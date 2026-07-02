const fs = require('fs');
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
