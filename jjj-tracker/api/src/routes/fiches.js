const express = require("express");
const { pool } = require("../db");
const { calculerEtapes } = require("../dates");

const router = express.Router();

// Reconstruit la forme JSON "fiche complète" attendue par le frontend :
// { id, matiere, titre, dateLecon, etapes: [...], fichiers: [...] }
async function chargerFichesCompletes(whereClause = "", params = []) {
  const { rows: fiches } = await pool.query(
    `SELECT id, matiere, titre, date_lecon, created_at FROM fiches ${whereClause} ORDER BY created_at DESC`,
    params
  );
  if (fiches.length === 0) return [];

  const ficheIds = fiches.map((f) => f.id);
  const { rows: etapes } = await pool.query(
    `SELECT id, fiche_id, label, ordre, date, fait, reporte FROM etapes WHERE fiche_id = ANY($1) ORDER BY ordre ASC`,
    [ficheIds]
  );
  const { rows: fichiers } = await pool.query(
    `SELECT id, fiche_id, nom_original, type_mime, taille_octets, uploaded_at FROM fichiers WHERE fiche_id = ANY($1) ORDER BY uploaded_at ASC`,
    [ficheIds]
  );

  return fiches.map((f) => ({
    id: f.id,
    matiere: f.matiere,
    titre: f.titre,
    dateLecon: f.date_lecon.toISOString().slice(0, 10),
    etapes: etapes
      .filter((e) => e.fiche_id === f.id)
      .map((e) => ({
        id: e.id,
        label: e.label,
        date: e.date.toISOString().slice(0, 10),
        fait: e.fait,
        reporte: e.reporte,
      })),
    fichiers: fichiers
      .filter((doc) => doc.fiche_id === f.id)
      .map((doc) => ({
        id: doc.id,
        nom: doc.nom_original,
        type: doc.type_mime,
        taille: Number(doc.taille_octets),
      })),
  }));
}

// GET /api/fiches — liste toutes les fiches avec leurs étapes et fichiers
router.get("/fiches", async (req, res) => {
  const fiches = await chargerFichesCompletes();
  res.json(fiches);
});

// GET /api/matieres — liste des matières déjà utilisées, pour l'autocomplétion
router.get("/matieres", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT matiere FROM fiches ORDER BY matiere ASC`
  );
  res.json(rows.map((r) => r.matiere));
});

// POST /api/fiches — crée une fiche et calcule automatiquement J+1/J+3/J+7
router.post("/fiches", async (req, res) => {
  const { matiere, titre, dateLecon } = req.body;
  if (!matiere || !titre || !dateLecon) {
    return res.status(400).json({ error: "matiere, titre et dateLecon sont requis" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO fiches (matiere, titre, date_lecon) VALUES ($1, $2, $3) RETURNING id`,
      [matiere.trim(), titre.trim(), dateLecon]
    );
    const ficheId = rows[0].id;

    const etapes = calculerEtapes(dateLecon);
    for (const e of etapes) {
      // J0 correspond au jour de la leçon elle-même : déjà "fait" à la création.
      const faitInitial = e.label === "J0";
      await client.query(
        `INSERT INTO etapes (fiche_id, label, ordre, date, fait) VALUES ($1, $2, $3, $4, $5)`,
        [ficheId, e.label, e.ordre, e.date, faitInitial]
      );
    }
    await client.query("COMMIT");

    const [fiche] = await chargerFichesCompletes("WHERE id = $1", [ficheId]);
    res.status(201).json(fiche);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la création de la fiche" });
  } finally {
    client.release();
  }
});

// PATCH /api/fiches/:ficheId/etapes/:etapeId — coche/décoche une échéance,
// et/ou la décale à une nouvelle date (report d'une révision pas terminée).
router.patch("/fiches/:ficheId/etapes/:etapeId", async (req, res) => {
  const { ficheId, etapeId } = req.params;
  const { fait, date } = req.body;

  const champs = [];
  const valeurs = [];
  if (fait !== undefined) {
    champs.push(`fait = $${champs.length + 1}`);
    valeurs.push(!!fait);
    // Une fois validée, l'étape n'est plus "en retard signalé".
    if (fait) { champs.push(`reporte = $${champs.length + 1}`); valeurs.push(false); }
  }
  if (date !== undefined) {
    champs.push(`date = $${champs.length + 1}`);
    valeurs.push(date);
    // Un décalage marque l'étape comme en retard tant qu'elle n'est pas faite.
    champs.push(`reporte = $${champs.length + 1}`);
    valeurs.push(true);
  }
  if (champs.length === 0) {
    return res.status(400).json({ error: "Rien à mettre à jour" });
  }

  valeurs.push(etapeId, ficheId);
  const { rowCount } = await pool.query(
    `UPDATE etapes SET ${champs.join(", ")} WHERE id = $${valeurs.length - 1} AND fiche_id = $${valeurs.length}`,
    valeurs
  );
  if (rowCount === 0) return res.status(404).json({ error: "Étape introuvable" });
  res.json({ ok: true });
});

// DELETE /api/fiches/:id — supprime une fiche (cascade sur étapes + fichiers en DB)
// La suppression des objets dans MinIO est gérée dans routes/fichiers.js via ce même appel.
router.delete("/fiches/:id", async (req, res) => {
  const { minioClient, BUCKET } = require("../minio");
  const { rows: fichiers } = await pool.query(
    `SELECT bucket_key FROM fichiers WHERE fiche_id = $1`,
    [req.params.id]
  );
  const { rowCount } = await pool.query(`DELETE FROM fiches WHERE id = $1`, [req.params.id]);
  if (rowCount === 0) return res.status(404).json({ error: "Fiche introuvable" });

  await Promise.all(
    fichiers.map((f) => minioClient.removeObject(BUCKET, f.bucket_key).catch(() => {}))
  );
  res.json({ ok: true });
});

// GET /api/export — export JSON de toutes les fiches (métadonnées + progression)
// Note : le contenu binaire des fichiers déposés n'est pas inclus dans l'export
// (ils restent dans le bucket MinIO). L'export sert à sauvegarder/transférer la progression.
router.get("/export", async (req, res) => {
  const fiches = await chargerFichesCompletes();
  res.setHeader("Content-Disposition", `attachment; filename="jjj-export-${Date.now()}.json"`);
  res.json({ version: 1, exporteLe: new Date().toISOString(), fiches });
});

// POST /api/import — réimporte un export JSON (les fiches sont recréées, sans fichiers joints)
router.post("/import", async (req, res) => {
  const { fiches } = req.body;
  if (!Array.isArray(fiches)) {
    return res.status(400).json({ error: "Format invalide : 'fiches' doit être un tableau" });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const f of fiches) {
      const { rows } = await client.query(
        `INSERT INTO fiches (matiere, titre, date_lecon) VALUES ($1, $2, $3) RETURNING id`,
        [f.matiere, f.titre, f.dateLecon]
      );
      const ficheId = rows[0].id;
      const etapesSource = Array.isArray(f.etapes) ? f.etapes : calculerEtapes(f.dateLecon);
      for (let i = 0; i < etapesSource.length; i++) {
        const e = etapesSource[i];
        await client.query(
          `INSERT INTO etapes (fiche_id, label, ordre, date, fait) VALUES ($1, $2, $3, $4, $5)`,
          [ficheId, e.label, i + 1, e.date, !!e.fait]
        );
      }
    }
    await client.query("COMMIT");
    res.json({ ok: true, importees: fiches.length });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: "Erreur lors de l'import" });
  } finally {
    client.release();
  }
});

module.exports = router;
