// Connexion unique (pool) à Postgres, réutilisée par toutes les routes.
const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

module.exports = { pool };
