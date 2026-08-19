# Le cahier JJJ

Application de suivi de révisions par répétition espacée (méthode des J (J0, J1, J3, J7, J14, J30)).

## Stack

- **Frontend** : HTML/CSS/JS vanilla (`web/`), servi par le serveur Node.
- **API** : Node.js + Express (`api/`).
- **Base de données** : PostgreSQL (les fiches, étapes, matières).
- **Stockage de fichiers** : MinIO (bucket compatible S3) pour les PDF/images/notes déposés sur une fiche.
- Le tout orchestré par Docker Compose.

## Démarrer l'application

Il faut [Docker Desktop](https://www.docker.com/products/docker-desktop/) installé et lancé.

Depuis le dossier `jjj-tracker/` :

```bash
docker compose up --build
```

Premier démarrage : Docker télécharge les images et installe les dépendances (peut prendre 1-2 minutes). Les fois suivantes, `docker compose up` suffit (sans `--build`) et c'est quasi instantané.

Une fois démarré, ouvre ton navigateur sur :

```
http://localhost:3000
```

Pour y accéder depuis un autre appareil (ex: ton téléphone) connecté au **même réseau Wi-Fi**, remplace `localhost` par l'adresse IP locale de ton ordinateur (ex: `http://192.168.1.23:3000`). Tu peux trouver cette IP avec `ipconfig getifaddr en0` (Mac) dans un terminal.

Pour arrêter l'application :

```bash
docker compose down
```

Tes données (base de données + fichiers déposés) sont conservées entre deux démarrages grâce aux volumes Docker (`db_data`, `minio_data`), même après `docker compose down`. Pour tout effacer et repartir de zéro, utilise `docker compose down -v` (⚠️ supprime les volumes, donc toutes les données).

## Utilisation

1. **Ajouter une fiche** : renseigne la matière (autocomplétion sur les matières déjà utilisées), le titre/chapitre et la date de la leçon. Les échéances J0, J1, J3, J7, J14 et J30 sont calculées automatiquement (J0 est marqué fait d’office : c’est le jour de la leçon).
2. **Réviser** : le bloc "À réviser aujourd'hui" en haut de page liste toutes les échéances dues (en retard en rouge, du jour en orange). Clique sur "Fait ✓" pour valider.
3. **Déposer un fichier de cours** : sur chaque fiche, glisse-dépose un fichier (PDF, photo, notes...) dans la zone prévue, ou clique dessus pour choisir un fichier depuis ton appareil. Il est stocké dans MinIO et reste lié à la fiche.
4. **Filtrer** : clique sur les chips de matière au-dessus de la liste des fiches.
5. **Exporter / Importer** : le bouton "Exporter mes données" télécharge un fichier `.json` avec toutes tes fiches, étapes et leur progression (les fichiers joints eux-mêmes restent dans MinIO, pas dans l'export — sauvegarde ton dossier `minio_data` en plus si tu veux les garder). "Importer" recharge un export JSON.

## Structure du projet

```
jjj-tracker/
  docker-compose.yml     # orchestration des 3 services (db, minio, app)
  db/init.sql             # schéma Postgres (fiches, etapes, fichiers)
  api/                     # serveur Node/Express
    src/
      index.js            # point d'entrée, sert aussi le frontend statique
      db.js                # connexion Postgres
      minio.js             # connexion MinIO
      dates.js             # ⚙️ calcul des échéances J0/J1/J3/J7/J14/J30 — à modifier ici
      routes/fiches.js     # CRUD fiches + étapes + export/import
      routes/fichiers.js   # upload/download/suppression des fichiers joints
  web/                     # frontend statique
    index.html
    style.css
    script.js
```

## Modifier les intervalles de révision

Le calcul des échéances (J0, J1, J3, J7, J14, J30) se trouve dans [`api/src/dates.js`](api/src/dates.js), dans le tableau `ETAPES_CONFIG`. Tu peux y changer les intervalles (ex: ajouter un J21) — redémarre avec `docker compose up --build` après modification.

## Vie privée

Aucune donnée ne sort de ta machine : pas de compte, pas d'API externe, pas de cloud. Tout tourne dans des conteneurs Docker locaux.
