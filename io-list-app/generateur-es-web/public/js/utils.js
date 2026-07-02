const TYPES_CARTES = [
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
    const m = desc?.match(/CPU\s*\d+[A-Z\-]*/i);
    return m ? m[0] : null;
}

function extractCardShort(desc) {
    const m = desc?.match(/(?:DI|DQ|AI|AQ)\s*\d+x[^,;]+/i);
    return m ? m[0].trim() : (desc?.substring(0, 60) || '');
}
