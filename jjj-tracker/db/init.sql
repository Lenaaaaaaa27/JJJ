-- Schéma de la base JJJ Tracker.
-- Exécuté automatiquement au premier démarrage du conteneur Postgres.

CREATE EXTENSION IF NOT EXISTS pgcrypto; -- fournit gen_random_uuid()

CREATE TABLE fiches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    matiere TEXT NOT NULL,
    titre TEXT NOT NULL,
    date_lecon DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Une étape = une échéance de révision (J0, J1, J3, J7, J14 ou J30) pour une fiche.
CREATE TABLE etapes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fiche_id UUID NOT NULL REFERENCES fiches(id) ON DELETE CASCADE,
    label TEXT NOT NULL,       -- 'J0', 'J1', 'J3', 'J7', 'J14', 'J30'
    ordre INTEGER NOT NULL,    -- 1, 2, 3 (ordre d'affichage)
    date DATE NOT NULL,
    fait BOOLEAN NOT NULL DEFAULT false,
    reporte BOOLEAN NOT NULL DEFAULT false -- true dès qu'on a décalé cette échéance (marquée en retard tant que non faite)
);

-- Un fichier déposé (PDF, image, note...) rattaché à une fiche, stocké dans MinIO.
CREATE TABLE fichiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fiche_id UUID NOT NULL REFERENCES fiches(id) ON DELETE CASCADE,
    nom_original TEXT NOT NULL,
    type_mime TEXT,
    taille_octets BIGINT,
    bucket_key TEXT NOT NULL,  -- chemin de l'objet dans le bucket MinIO
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_etapes_fiche_id ON etapes(fiche_id);
CREATE INDEX idx_fichiers_fiche_id ON fichiers(fiche_id);
CREATE INDEX idx_fiches_matiere ON fiches(matiere);
