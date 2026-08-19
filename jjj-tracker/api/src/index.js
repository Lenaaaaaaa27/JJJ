const path = require("path");
const express = require("express");
const { ensureBucket } = require("./minio");
const fichesRouter = require("./routes/fiches");
const fichiersRouter = require("./routes/fichiers");

const app = express();
app.use(express.json());

app.use("/api", fichesRouter);
app.use("/api", fichiersRouter);

// Sert le frontend statique (web/) — le fichier a été copié dans l'image par le Dockerfile
app.use(express.static(path.join(__dirname, "..", "..", "web")));

const PORT = process.env.PORT || 3000;

async function start() {
  // Réessaie tant que MinIO n'est pas prêt (au tout premier démarrage du compose)
  for (let i = 0; i < 20; i++) {
    try {
      await ensureBucket();
      break;
    } catch (err) {
      console.log("En attente de MinIO...", err.message);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`JJJ Tracker disponible sur http://localhost:${PORT}`);
  });
}

start();
