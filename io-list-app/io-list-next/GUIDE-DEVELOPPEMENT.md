# Générateur E/S Automate — Guide de développement & de reprise

Ce document permet de **reprendre et faire évoluer l'application par soi‑même** (manuellement ou en
guidant un assistant IA type Claude Code). Il décrit l'architecture, les données, où se trouve chaque
chose, et donne des **recettes pas‑à‑pas** pour les évolutions les plus courantes.

---

## 1. À quoi sert l'app

Outil **local** (mono‑utilisateur) pour construire et exploiter des **listes d'E/S d'automates** :
- **Catalogue** de cartes (Siemens / Schneider / Wago), partagé entre projets.
- **Structure matérielle** (I/O PLC) : automates → armoire principale → cartes ; extensions ; adressage auto.
- **Liste E/S** (signaux) avec import de listes brutes (EPLAN…).
- **Plan IP** (IP/MAC des CPU, têtes de station, switches) + export.
- **Génération de code** : variables PLC Siemens (SCL / XML Openness) et ressources IHM (WinCC). Cibles
  Schneider / Vijeo / Weintek prévues (« à venir »).
- **Panier** : liste d'articles à commander par projet, export CSV au format PEPS (Clauger).
- **Projets** : plusieurs projets (racks/signaux/logs/panier propres), catalogue partagé, archivage & import.

---

## 2. Lancer / prérequis

- **Node.js** installé (ajouté au PATH). L'app tourne en local sur `http://localhost:3000`.
- **Première installation** : double‑cliquer **`Installer-Generateur-ES.bat`** → vérifie Node.js, lance
  `npm install`, puis crée le raccourci **« Generateur E-S »** sur le Bureau.
- Ensuite, Raccourci Bureau **« Generateur E-S »** → lance `Lancer-Generateur-ES.bat` (démarre le serveur + ouvre **Microsoft Edge** — Chromium requis pour « Enregistrer sous »).
- En ligne de commande, depuis `D:\projets\io-list-app\io-list-next` :
  ```bash
  npm install        # 1re fois seulement
  npm run dev        # mode développement (rechargement à chaud)
  ```
- **Après chaque modif de code**, le serveur `dev` recharge tout seul. Garde la console ouverte.

### Commandes utiles
```bash
npx tsc --noEmit     # vérifie les types SANS lancer le serveur (à faire après toute modif)
npm run build        # build de production (vérif complète)
npm outdated         # dépendances à mettre à jour
npm update           # met à jour dans les plages (mineur/patch) — sûr
```

---

## 3. Stack & organisation

- **Next.js 16** (App Router) + **React 19** + **TypeScript** + **MUI 9** (+ `@mui/x-data-grid`).
- **Persistance = fichiers JSON** (pas de base de données). Écrits/lus côté serveur via des *Route Handlers*.
- **SheetJS `xlsx`** (lecture/écriture Excel) et **JSZip** (zips) côté navigateur.

### Arborescence (`src/`)
```
app/
  page.tsx                → Accueil = gestion des Projets (ProjectsManager)
  layout.tsx, providers.tsx, theme.ts
  catalogue/page.tsx      → Catalogue de cartes (+ import CSV / extraction .xlsx)
  liste-es/page.tsx       → Liste des signaux E/S (+ import EPLAN/brut)
  io-plc/page.tsx         → Structure matérielle (arbre + détail carte + adresses de début par rack)
  plan-ip/page.tsx        → Plan IP (IP/MAC, export .xlsx)
  panier/page.tsx         → Panier d'achat (export CSV PEPS)
  generation/page.tsx     → Génération code PLC + ressources IHM (+ « Enregistrer sous »)
  logs/page.tsx           → Journal
  api/                    → toutes les routes serveur (voir §5)
components/
  common/     NavBar, ToastProvider, ConfirmProvider
  io-plc/     HardwareTree (arbre + taux d'occupation), CardDetail (autosave), ExtensionDetail, AddRackDialog, AddCardDialog
  projects/   ProjectsManager
lib/
  domain.ts          → TYPES métier (Carte, Rack, Slot, Signal, PanierItem, Project, ProjectBundle…)
  constants.ts       → types de cartes, marques, familles, libellés, helpers (IP_TYPES, protocoleForMarque…)
  storage.ts         → lecture/écriture JSON (route vers le projet actif)
  projectStore.ts    → multi‑projets (index, dossier actif, archive/import, dedupeCatalogue)
  rackStore.ts       → helpers racks + syncSignauxToStructure (rattachement/réalignement par adresse)
  apiClient.ts       → wrappers fetch côté navigateur (API.xxx)
  addressing.ts      → adressage auto Siemens (I0.0, IW60, +1000 ext.) + adresses de début par rack + carte inverse
  adresse.ts         → génération d'adresse (Siemens/Schneider/Wago) — utilitaire liste E/S
  eplanImport.ts     → parsing liste E/S brute EPLAN + mapImportedByAddress
  catalogueImport.ts → parsing "extraction articles" (Schneider/Wago) + inférence type/voies
  panier.ts          → nomenclature depuis les racks + export CSV PEPS
  generators/
    siemens.ts   → genSclDb (bloc SCL), genTiaTagXml (XML Openness)
    wincc.ts     → winccTextLists (listes de textes WinCC Unified .xlsx)
    openness.ts  → genOpennessScript (script PowerShell d'import TIA) + readme
```

---

## 4. Modèle de données (`lib/domain.ts`)

- **Carte** (catalogue) : `marque, famille, reference, code_article, type, nb_voies, tension, description,
  es_integrees_tor_e/s, es_integrees_ana_e/s, adresse_ip`. `type` ∈ `TYPES_CARTES` (TOR_E, TOR_S, ANA_E,
  ANA_S, CPU, ALIMENTATION, COUPLEUR, COM_*, SWITCH, IO_LINK).
- **Rack** : `id, numero, nom, type ('principal'|'extension'), description, armoire?, automate_id?,
  startI?/startQ?/startIW?/startQW?, slots[]`. Un **automate** = rack `principal` (avec CPU en slot 0).
  Une **extension** est rattachée via `automate_id`. Les `start*` = octets de début par type (vide = auto).
- **Slot** : `numero, carte_id, occupe, verrouille, virtuel?, type_virtuel?, nb_voies_virtuel?, ip?, mac?`.
  (les E/S intégrées d'un CPU = slots `virtuel`).
- **Signal** (E/S) : `tag, description, type, rack (numero), slot, voie, carte_id, adresse, reserve,
  localisation, commentaire`.
- **PanierItem** : `id, code_article, reference, description, quantite, prixUnitaireAchat`.
- **Project / ProjectsIndex / ProjectBundle** : multi‑projets et archive portable.

### Où sont stockées les données
```
data/
  catalogue.json            → PARTAGÉ entre tous les projets
  projects.json             → index { activeId, projects[], archiveFolder? }
  projects/{id}/
    rack.json, es_list.json, logs.json, panier.json   → propres à chaque projet
```
Le routage « fichier partagé vs projet » est dans `lib/storage.ts` / `projectStore.ts` (`PROJECT_FILES`).

---

## 5. API interne (Route Handlers, `app/api/**`)

Toutes appelées via `lib/apiClient.ts` (`API.xxx`). Principales :
- **Catalogue** : `GET/POST /api/catalogue`, `PUT/DELETE /api/catalogue/[id]`, `POST /api/catalogue/bulk`,
  `POST /api/catalogue/dedupe` (nettoyage des doublons).
- **Signaux** : `GET/POST/DELETE /api/es`, `PUT/DELETE /api/es/[id]`, `POST /api/es/bulk`, `POST /api/es/adresse`.
- **Racks** : `GET/POST /api/rack`, `PUT/DELETE /api/rack/[id]` (nom/description/rattachement + `start*`),
  `POST /api/rack/[id]/slot`, `PUT/DELETE /api/rack/[id]/slot/[numero]`, `PUT …/slot/[numero]/move`.
  Toute écriture de rack (`saveRacks`) déclenche `syncSignauxToStructure` (rattachement/réalignement des signaux par adresse).
- **Panier** : `GET/PUT /api/panier`.
- **Projets** : `GET/POST /api/projects`, `PUT /api/projects/active`, `PUT/DELETE /api/projects/[id]`,
  `POST /api/projects/[id]/archive`, `GET /api/projects/[id]/bundle`, `POST /api/projects/import`,
  `PUT /api/projects/settings`.
- **Logs** : `GET/DELETE /api/logs`.

Chaque route : `export const dynamic="force-dynamic"; export const runtime="nodejs";` puis lit/écrit via
`storage.ts`. Les paramètres d'URL sont `await ctx.params` (Next 15+).

---

## 6. La génération de code (le cœur évolutif)

Page **`app/generation/page.tsx`**. Ergonomie : on choisit **un automate** (sa **marque** est déduite du
CPU), les **types d'E/S**, puis on active indépendamment **🎛️ Code automate** et/ou **🖥️ Ressources IHM**.
Un seul « Générer / **Enregistrer sous** » sort **tout ce qui est coché** (zip si plusieurs fichiers).

Cibles filtrées par marque :
| | Code automate | Ressources IHM |
|---|---|---|
| Siemens | TIA Portal (SCL/XML) ✅ | WinCC ✅ · Weintek ⏳ |
| Schneider | Control Expert (XML) ⏳ | Vijeo/EOTE ⏳ · Weintek ⏳ |

Générateurs existants (fonctions pures, faciles à tester) :
- `generators/siemens.ts` : `genSclDb(signaux, opts)` (4 DB IX/IW/QX/QW + fonctions **`Assign_*`**),
  `genTiaTagXml(signaux, opts)` (table de variables XML Openness).
- `generators/wincc.ts` : `winccTextLists(signaux, {plcName, types})` → 2 feuilles `TextList` + `TextListEntry`.
- `generators/openness.ts` : `genOpennessScript({tiaVersion, plcName})` → `.ps1` qui importe les `*.xml`
  (variables) et `*.scl` (blocs) dans TIA Portal.

---

## 7. Recettes d'évolution

### 7.a — Ajouter une CIBLE de génération (ex. Schneider Control Expert, Vijeo, Weintek)
1. **Obtenir un fichier exemple** de l'export réel (XML variables Control Expert, CSV Weintek EasyBuilder,
   export Vijeo…). C'est indispensable pour coller au format d'import de l'outil cible.
2. Créer un générateur pur dans `lib/generators/<cible>.ts` : une fonction
   `gen<Cible>(signaux: Signal[], opts): string | { …feuilles… }` qui produit le format. S'inspirer de
   `siemens.ts` (texte) ou `wincc.ts` (xlsx multi‑feuilles).
3. Le **tester** hors app avec un petit script Node (voir §8) sur des données réelles avant de câbler l'UI.
4. Dans `generation/page.tsx` :
   - passer la cible de `ready:false` à `ready:true` (tableau `HMI_TARGETS`, ou la logique PLC pour le code) ;
   - l'ajouter dans `itemsFor(g)` (produit `{name, text}` pour du texte, `{name, buffer}` pour un binaire) ;
   - gérer la marque (`g.brand === 'Schneider'`, etc.).
5. `npx tsc --noEmit`, puis vérifier dans le navigateur.

### 7.b — Ajouter un IMPORT de format (liste E/S, extraction catalogue…)
- Modèle existant : `lib/eplanImport.ts` (liste E/S) et `lib/catalogueImport.ts` (extraction articles).
- Écrire une fonction de parsing pure `parseXxx(rows): Partial<Signal|Carte>[]`.
- Câbler dans la page concernée (`liste-es/page.tsx` ou `catalogue/page.tsx`) via `XLSX.read` + un aperçu +
  un bouton qui appelle l'API `bulk` correspondante (`API.importSignaux` / `API.importCartes`).

### 7.c — Améliorer l'inférence de type du catalogue
- Fichier `lib/catalogueImport.ts`, fonction `inferType(description)` (regex sur le libellé) et
  `extractionRowToCard` (règles par référence, ex. `STBNI…` → COUPLEUR).

### 7.d — Ajouter une famille / un type de carte
- `lib/constants.ts` : `FAMILLES` (par marque), `TYPES_CARTES`, `TYPE_LABELS`, `TYPE_COLORS`.

### 7.e — Modifier l'adressage auto Siemens
- `lib/addressing.ts` (`buildAddressMap`) : bases 0 (TOR), 60 (ANA), offset `+1000` par extension.
- **Adresses de début par rack** : `rackBase`, `rackAutoStart`, `rackStartAddresses` (les champs `start*`
  du rack priment sur le calcul auto). L'UI est dans `io-plc/page.tsx` (composant `AdressageRacks`).
- **Carte inverse** adresse → emplacement : `buildReverseAddressMap` (+ `normalizeAdresse`), utilisée par
  l'import (`mapImportedByAddress`) et le rattachement rétroactif (`rackStore.syncSignauxToStructure`).

### 7.f — Ajouter une cible d'export « Enregistrer sous »
- `generation/page.tsx` : helpers `pickSaveHandle` / `writeHandle` (File System Access API). **Ouvrir le
  sélecteur AVANT tout `await`** (geste utilisateur), puis générer le fichier, puis écrire ; repli
  `triggerDownload` si l'API est absente.

---

## 8. Tester un générateur/parseur hors app (rapide)

Créer un fichier temporaire, ex. `test.js`, et lancer `node test.js`. Exemple lecture d'un xlsx :
```js
const XLSX = require("D:/projets/io-list-app/io-list-next/node_modules/xlsx");
const wb = XLSX.readFile("C:/chemin/fichier.xlsx");
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
console.log(rows.slice(0, 5));
```
Pour tester contre l'app qui tourne : `fetch("http://localhost:3000/api/...")` (Node 24 a `fetch`).

---

## 9. Comment guider un assistant IA pour continuer

L'app a été construite ainsi. Pour la faire évoluer avec un assistant (Claude Code) :
1. **Ouvre le projet** `D:\projets\io-list-app\io-list-next` et **pointe‑lui ce fichier** (`GUIDE-DEVELOPPEMENT.md`).
2. Formule une demande précise **et joins un fichier exemple** quand il s'agit d'un format d'import/export
   (c'est ce qui a permis de coller exactement au `.scl`, au WinCC, à l'extraction catalogue…).
3. Demande‑lui de **vérifier `npx tsc --noEmit`** après chaque changement et de tester dans le navigateur.
4. Rappelle les principes : **fichiers JSON** pour les données, **générateurs = fonctions pures** dans
   `lib/generators`, **catalogue partagé** / **racks & signaux par projet**.

---

## 10. Points ouverts / feuille de route

- **Génération Schneider Control Expert** (XML variables) — attend un **fichier exemple** d'export.
- **IHM Schneider Vijeo / EcoStruxure OTE** — attend un exemple.
- **IHM Weintek (KEP) EasyBuilder Pro** — attend un exemple (bibliothèque de tags / CSV).
- Option « **un clic depuis l'app** » pour lancer le script Openness (au lieu du `.ps1` manuel).
- **Dépendances majeures** non montées (risque de rupture) : TypeScript 7, `@types/node` 26.
- **Audit** : `xlsx` corrigé (CDN SheetJS). Restent 3 alertes dans des deps transitives de Next
  (`next`, `postcss`, `sharp`) — faible impact en local.

---

## 11. Sauvegarde / partage de projets

- Un projet est **archivable** vers un dossier au choix (bouton *Archiver* → `.iolist.json` autonome :
  racks + signaux + logs + snapshot catalogue).
- **Exporter** (télécharger) un projet pour l'envoyer ; **Ouvrir un projet reçu** pour l'importer.
- Le tout depuis l'**Accueil** (section *Archivage & échange*).

*(Document généré pour faciliter la reprise — à mettre à jour au fil des évolutions.)*
