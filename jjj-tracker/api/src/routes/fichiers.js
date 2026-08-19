const express = require("express");
const multer = require("multer");
const { v4: uuidv4 } = require("uuid");
const { pool } = require("../db");
const { minioClient, BUCKET } = require("../minio");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 Mo par fichier
});

// POST /api/fiches/:ficheId/fichiers — dépose un fichier (PDF, image, etc.) sur une fiche
router.post("/fiches/:ficheId/fichiers", upload.single("fichier"), async (req, res) => {
  const { ficheId } = req.params;
  const file = req.file;
  if (!file) return res.status(400).json({ error: "Aucun fichier reçu" });

  const { rowCount } = await pool.query(`SELECT 1 FROM fiches WHERE id = $1`, [ficheId]);
  if (rowCount === 0) return res.status(404).json({ error: "Fiche introuvable" });

  const bucketKey = `${ficheId}/${uuidv4()}-${file.originalname}`;

  await minioClient.putObject(BUCKET, bucketKey, file.buffer, file.size, {
    "Content-Type": file.mimetype,
  });

  const { rows } = await pool.query(
    `INSERT INTO fichiers (fiche_id, nom_original, type_mime, taille_octets, bucket_key)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, nom_original, type_mime, taille_octets`,
    [ficheId, file.originalname, file.mimetype, file.size, bucketKey]
  );

  res.status(201).json({
    id: rows[0].id,
    nom: rows[0].nom_original,
    type: rows[0].type_mime,
    taille: Number(rows[0].taille_octets),
  });
});

// GET /api/fichiers/:id — télécharge le fichier (proxy depuis MinIO)
router.get("/fichiers/:id", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT bucket_key, nom_original, type_mime FROM fichiers WHERE id = $1`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: "Fichier introuvable" });

  const { bucket_key, nom_original, type_mime } = rows[0];
  res.setHeader("Content-Disposition", `attachment; filename="${nom_original}"`);
  if (type_mime) res.setHeader("Content-Type", type_mime);

  try {
    const stream = await minioClient.getObject(BUCKET, bucket_key);
    stream.pipe(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur lors de la lecture du fichier" });
  }
});

// DELETE /api/fichiers/:id — supprime un fichier joint
router.delete("/fichiers/:id", async (req, res) => {
  const { rows } = await pool.query(`SELECT bucket_key FROM fichiers WHERE id = $1`, [
    req.params.id,
  ]);
  if (rows.length === 0) return res.status(404).json({ error: "Fichier introuvable" });

  await pool.query(`DELETE FROM fichiers WHERE id = $1`, [req.params.id]);
  await minioClient.removeObject(BUCKET, rows[0].bucket_key).catch(() => {});
  res.json({ ok: true });
});

module.exports = router;
