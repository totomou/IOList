# Générateur E/S Automate

Application web **locale** pour construire et exploiter des **listes d'entrées/sorties d'automates** (PLC) :
catalogue de cartes, structure matérielle, adressage, plan IP, panier d'achat et **génération de code**
(variables PLC Siemens + ressources IHM). Réécriture en Next.js de l'ancien outil Excel/VBA.

> Outil interne — usage mono‑utilisateur, données stockées en fichiers JSON locaux.

L'application se trouve dans **[`io-list-app/io-list-next`](io-list-app/io-list-next)**.

## Fonctionnalités

- **Catalogue** de cartes (Siemens / Schneider / Wago), partagé entre projets — import CSV / extraction `.xlsx`, nettoyage des doublons.
- **Structure I/O PLC** : automates → armoire principale → cartes, extensions, adressage automatique, taux d'occupation par carte, adresses de début configurables par rack.
- **Liste E/S** : signaux, import de listes brutes (EPLAN) rattachées au bon module **par adresse**, colonnes rack/slot/voie éditables, détection des conflits.
- **Plan IP** : IP / MAC des CPU, têtes de station et switches, export `.xlsx`.
- **Panier** : liste d'articles à commander par projet, export CSV au format **PEPS** (Clauger).
- **Génération de code** : Siemens **TIA Portal** (SCL / XML Openness) et ressources IHM **WinCC Unified**. Schneider / Vijeo / Weintek prévus.
- **Multi‑projets** : projets indépendants (racks/signaux/logs/panier), catalogue partagé, archivage & import.

## Installation & lancement (Windows)

**Première fois** — double‑cliquer :

```
io-list-app\io-list-next\Installer-Generateur-ES.bat
```

Il **installe Node.js (LTS) automatiquement** s'il est absent (via winget, sinon téléchargement du MSI officiel —
une autorisation Windows peut être demandée), installe les dépendances (`npm install`), **compile l'application**
(`npm run build`) et crée un raccourci **« Generateur E-S »** sur le Bureau.

**Ensuite** — lancer via le raccourci Bureau, ou :

```
io-list-app\io-list-next\Lancer-Generateur-ES.bat
```

Le lancement **compile** l'application (rapide ensuite grâce au cache) puis démarre le serveur en **mode
production** sur **http://localhost:3000** ; **Microsoft Edge** s'ouvre automatiquement
(navigateur Chromium requis pour la boîte « Enregistrer sous » de la génération).

> Le mode production évite l'overlay de développement (boîte rouge « Console Error ») qui peut apparaître
> dans un navigateur verrouillé (politique d'entreprise) ou avec certaines extensions. Les messages
> `data-clgcassist` / `sessionStorage access denied` proviennent de l'environnement du navigateur
> (extension, stockage bloqué), pas de l'application.

### En ligne de commande

```bash
cd io-list-app/io-list-next
npm install      # 1re fois
npm run dev      # développement (http://localhost:3000)
npm run build    # build de production
npx tsc --noEmit # vérification des types
```

## Pile technique

Next.js 16 (App Router) · React 19 · TypeScript · MUI 9 (+ `@mui/x-data-grid`) · SheetJS `xlsx` · JSZip.
Persistance en **fichiers JSON** côté serveur (pas de base de données).

## Données

```
io-list-app/io-list-next/data/
  catalogue.json        → catalogue de cartes (partagé, versionné)
  projects.json         → index des projets (local, non versionné)
  projects/{id}/        → rack · es_list · logs · panier par projet (local, non versionné)
```

Le catalogue est versionné ; les données de projet restent locales (voir `.gitignore`).

## Documentation

- **[Guide de développement & de reprise](io-list-app/io-list-next/GUIDE-DEVELOPPEMENT.md)** — architecture, modèle de données, API interne, recettes d'évolution.
- **[CHANGELOG](io-list-app/io-list-next/CHANGELOG.md)** — historique des fonctionnalités.
