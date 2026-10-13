# CHANGELOG — Générateur E/S Automate

Récapitulatif des fonctionnalités construites (application Next.js + MUI, réécriture de l'outil Excel/VBA d'origine).

## Fondations
- Réécriture en **Next.js 16 (App Router) + React 19 + TypeScript + MUI 9**.
- Persistance en **fichiers JSON** (catalogue partagé, racks/signaux/logs par projet).
- Pages : Accueil, Catalogue, Liste E/S, I/O PLC, Plan IP, **Panier**, Génération, Logs.

## Catalogue
- CRUD cartes + filtres (marque/type/famille) via DataGrid.
- Import/export **CSV** ; **import d'une extraction articles (.xlsx)** Schneider/Wago avec **inférence
  type/voies** depuis la description et **déduplication** par code article.
- Familles Schneider dont **STB (Advantys)** ; règles : `BMX…`→M340, `STB…`→STB, `STBNI…`→tête de station.
- Édition d'une carte en place (route `PUT /api/catalogue/[id]`, `id` conservé) — **bouton ✏️ par ligne**
  ouvrant un dialogue pré-rempli (marque, famille, référence, code article, type, voies, tension, description,
  E/S intégrées CPU).
- Nouveau type de carte **HMI (IHM)** — libellé « 🖥️ IHM », porte une **IP** (Plan IP), inféré à l'import
  d'extraction (PANEL / IHM / MTP… → HMI).
- Type **« 📦 Autre »** (`AUTRE`) : fourre-tout pour un article hors catégories standard (sélectionnable au
  catalogue, à l'édition et dans les filtres).
- Famille **« Autre »** disponible pour chaque marque (filtre « Toutes » dédoublonné).
- **Bouton « Nettoyer les doublons »** (même référence + code article) : garde le 1ᵉʳ exemplaire et
  **réaffecte les `carte_id`** dans tous les projets (racks + signaux) avant suppression.
- **Produits associés** (embases, accessoires) sur les **CPU, têtes de station et cartes E/S** : bouton 🧩
  par carte (icône + badge du nombre) ouvrant un dialogue — déclaration des embases possibles depuis le
  catalogue **ou** en référence libre, avec **quantité par carte**.
  Pour la famille **S7-1200**, seules les **cartes E/S** (modules enfichables directs, sans embase) sont exclues —
  le **CPU** S7-1200 peut porter des produits associés.
  **Copier / coller** la liste des produits associés d'une carte à l'autre (presse-papiers persistant, doublons
  ignorés) depuis le dialogue.
  **Couleur** par produit associé (transparent par défaut) : colore le **fond de la carte** dans l'arbre I/O PLC.
- **Produits associés par carte posée (I/O PLC)** — le choix dépend du type :
  - **Carte E/S : embase unique** — sélecteur pour **remplacer** l'embase parmi celles du catalogue
    (mémorisé par slot, 1ʳᵉ embase par défaut).
  - **CPU : plusieurs produits** — cases à cocher (BusAdapter, carte mémoire…), **tous cochés par défaut**,
    boutons « Tout cocher / décocher » (sélection mémorisée par slot).
  - Accès « Gérer les options » (dialogue catalogue) dans les deux cas.
- **Report au panier** : les produits associés **effectivement retenus** par slot (une embase pour une carte E/S,
  les accessoires cochés pour un CPU) sont ajoutés automatiquement — à l'ajout d'une carte et dans la nomenclature
  « depuis la structure » —, `quantité` exemplaires par carte, fusionnés par code article + référence.

## Liste E/S
- Saisie, compteurs par type, filtres, export CSV.
- **Import de listes brutes** (format EPLAN positionnel) → signaux (type déduit de l'adresse).
- **Import « IO List » Clauger** (.xlsm, feuilles « I-O PLC… ») détecté automatiquement : type depuis la
  colonne « Spare » (DI/DO/AI/AO, ® = réserve), tag/description/adresse/commentaire, localisation = armoire.
  Toutes les feuilles sont importées, **chaque feuille = un automate distinct** (mappage feuille → automate,
  rattachement par adresse dans le périmètre de l'automate → pas de collision entre PLC).
- **Bouton « Télécharger un modèle »** (.xlsx) au bon format d'import (en‑tête + exemples ignorés à la relecture).
- **Rattachement par adresse à l'import** : chaque signal importé récupère `rack / slot / voie / carte_id`
  du module dont l'adresse correspond (sélecteur d'automate cible si plusieurs). Compteurs « rattachés / non rattachés ».
  Un signal **non rattaché** (structure incomplète) conserve désormais le **rack de son automate cible** au lieu de
  retomber sur le rack 0 → plus de faux conflits d'adresse entre automates différents.
- **Colonnes Rack / Slot / Voie éditables** dans le tableau (recalcule la carte d'après la position).
- **Colonne PLC** + **rack relatif au PLC** : chaque signal affiche son PLC (PLC1, PLC2…) et un rack
  **0 = station principale, 1+ = extensions** propre à chaque PLC (la numérotation interne reste globale).
- **Conflits surlignés** (deux signaux sur le même canal, ou même adresse) + compteur + filtre
  **« Conflits seulement »**. Les adresses sont comparées **par PLC** : une même adresse sur deux PLC
  différents (espaces d'adresses séparés) n'est **pas** un conflit.

## I/O PLC (structure matérielle)
- Arbre **automate → armoire principale → cartes**, extensions imbriquées, drag & drop des slots (corrigé).
- **Multi‑automates** ; extensions rattachées à un automate (`automate_id`), (dé)rattachement.
- Ajout d'automate avec **filtre par marque** du CPU ; champ **armoire principale** ; slots virtuels (E/S CPU).
- Ajout de carte avec **sélecteur de famille** et **sélecteur de type** (filtre la liste des cartes).
- Détail carte : table des canaux, **adressage auto Siemens** (I0.0 / IW60 / offset +1000 extensions),
  colonne **Localisation**, colonnes Canal/Adresse compactées.
- **Autosave** de la saisie des canaux (item/description/localisation) : enregistrement automatique après
  une courte pause et au changement de carte ; un canal renseigné **sans tag** est conservé.
- Champ **Localisation** en **autocomplétion** (propose les localisations déjà saisies).
- **Adresses de début par rack** (I / Q / IW / QW) éditables dans la vue automate ; vide = auto.
  Les adresses des signaux sont **recalculées** en conséquence.
- **Rattachement rétroactif** : à toute modification de structure, les signaux non rattachés dont l'adresse
  correspond récupèrent automatiquement leur `rack/slot/voie/carte_id` (et les adresses stockées sont réalignées).
  Le rattachement est **scopé au PLC du signal** : un signal ne peut plus être collé sur un autre automate
  partageant la même adresse (correction d'un bug qui faisait « changer de PLC » certaines variables).
- **Fond de carte coloré** dans l'arbre selon la couleur du produit associé actif (voir Catalogue).
- **Carte supprimée du catalogue** : le détail du module affiche un avertissement et permet **quand même de la
  remplacer** (sélection parmi toutes les cartes du catalogue) au lieu de bloquer sur « Carte introuvable ».
- **Taux d'occupation par carte** affiché dans l'arbre (utilisés/total + badge % coloré).
- Champ **IP** (et **MAC**) par équipement (CPU / tête de station / switch).
- Icône automate (puce) au lieu d'un ordinateur.
- **Copier‑coller de cartes (multi)** : icône **copier directement sur chaque carte de l'arborescence**
  (ou bouton « 📋 Copier » dans le détail) **empile** la carte
  dans un presse‑papiers (plusieurs cartes différentes, puces supprimables). Le bandeau « 📥 Coller (N cartes) »
  dans la barre Structure Hardware ajoute **tout l'ensemble** dans l'armoire sélectionnée, avec un facteur
  « × (répéter) » — moyen rapide d'ajouter une ou plusieurs cartes.
- **Renommer l'automate (PLC) et son armoire principale** depuis la vue automate (champs éditables).
- **Remplacer le CPU ou une carte** depuis le détail d'un module : sélecteur d'une autre référence du
  **même type** + bouton. Les signaux rattachés (position rack/slot/voie) sont conservés ; pour un CPU, les
  slots d'E/S intégrées sont réaffectés à la nouvelle référence sans changer la structure.
- Suppression carte / extension / **automate (cascade sur ses extensions)**.
- **Export .xlsx** au format « IO List » Clauger (modèle 7210), **mise en forme fidèle au modèle** (via
  `xlsx-js-style`) : police Arial 10, tout centré, bordures fines, en-têtes récap + tableau en gris #BFBFBF gras,
  colonne « Spare » du récap en %, largeurs de colonnes exactes, « Card type » gras + fusion verticale par bloc,
  suffixe ® pour les réserves. Colonnes : Card type / Chanel / Address / Item / Description / **Localisation** /
  Brand / Hardware / Spare (Test elec / cable / Accessoire / Commentaire / Métré / Module retirées).
  Boutons dans la barre I/O PLC et dans le Bilan de l'automate.

## Plan IP
- Vue résumant les équipements réseau (CPU / tête de station / switch / IHM) avec **IP, Masque, Passerelle & MAC
  éditables** par interface.
- **IHM autonomes** (indépendantes des automates) : ajout depuis le catalogue (type HMI) + nom ; une
  **interface IP par carte réseau** (nb_voies du catalogue). Enregistrées par projet (`equipements.json`).
  Une IHM ajoutée est aussi **ajoutée au panier** (et incluse dans « depuis la structure »).
- **Export .xlsx** au format « IP Plan + Networks » (colonnes IP / Mask / Gateway / Mac…, inclut les IHM).

## Génération de code
- **Siemens TIA** : bloc **SCL** (DB IX/IW/QX/QW + fonctions **`Assign_*`**, réserves `Sp…`) et
  **XML Openness** (table de variables). Sélecteur d'automate, types d'E/S, analogique Real/Int/Word, version TIA.
- **« Enregistrer sous »** natif (boîte de dialogue système via File System Access API, repli téléchargement).
- **Paquet Openness (.zip)** : XML + SCL + **script PowerShell `Import_TIA.ps1`** (import auto tables + blocs).
- **Siemens WinCC Unified** : ressources IHM = **listes de textes** (.xlsx TextList/TextListEntry).
- **Génération par automate** (un fichier chacun, .zip pour « Tous »).
- Vue **retravaillée** : cibles **filtrées par marque** de l'automate, et **Code automate + Ressources IHM
  générables ensemble** (deux sections indépendantes).
- Cibles prévues (« à venir », en attente d'exemples) : **Schneider Control Expert**, **Vijeo/EOTE**, **Weintek (KEP)**.

## Panier
- Onglet **🛒 Panier** : constitue une liste d'articles à commander, enregistrée **par projet**.
- Ajout depuis le **catalogue** (autocomplétion) ou **depuis la structure** du projet (cartes des racks **+ IHM**).
- Prix unitaire / quantité éditables ; **export CSV au format PEPS** (Clauger) — `referenceClauger` = code article.

## Projets
- **Multi‑projets** : création, duplication, **sélection** (barre + accueil), renommage, **archivage**, suppression.
- Migration automatique de l'existant vers « Projet par défaut ». Catalogue **partagé**.
- **Archivage vers un dossier choisi**, **export** (téléchargement) et **import** d'un projet reçu
  (`.iolist.json` autonome : racks + signaux + logs + snapshot catalogue).
- Gestion des projets **sur la page d'accueil**.

## Divers
- **Lancement en mode production** (`build` + `start`) au lieu du mode développement : supprime l'overlay de
  développement de Next.js (boîte rouge « Console Error », sondes `sessionStorage`) qui apparaissait dans
  certains navigateurs verrouillés ou avec extensions, et accélère l'application. Compilation faite à
  l'installation puis à chaque lancement (incrémentale via le cache `.next`).
- **`suppressHydrationWarning`** sur `<html>`/`<body>` : neutralise le faux « hydration mismatch » causé par
  des extensions de navigateur qui injectent des attributs (ex. `data-clgcassist`) avant l'hydratation React.
- **Vérification des mises à jour** (accueil) : bouton « Vérifier les mises à jour » qui compare le dépôt local au
  dépôt GitHub (`git fetch` + comparaison des commits) et indique « à jour » ou le nombre de mises à jour disponibles
  (dernier commit distant, versions locale/GitHub, branche). Route `GET /api/update`.
- **Nom du projet dans les exports** : tout fichier exporté en **.xlsx / .csv** est préfixé par le projet actif
  (`<Projet>_…`) — IO List, Plan IP, Liste E/S, Panier (PEPS), Catalogue, et le classeur WinCC + archives de génération.
- **Script d'installation** `Installer-Generateur-ES.bat` (vérifie Node.js, `npm install`, crée le raccourci Bureau).
- Raccourci Bureau de lancement (`Lancer-Generateur-ES.bat`).
- Dépendances mises à jour (dans les plages) ; **`xlsx` basculé sur le CDN corrigé SheetJS** (vulnérabilités résolues).
- Guide de reprise : `GUIDE-DEVELOPPEMENT.md`.
