// ============================================================================
// JJJ Tracker — logique frontend.
// Toutes les données passent par l'API (/api/...), qui parle à Postgres + MinIO.
// Structure d'une fiche renvoyée par l'API :
// {
//   id, matiere, titre, dateLecon,
//   etapes: [{ id, label: "J+1", date: "2026-08-20", fait: false }, ...],
//   fichiers: [{ id, nom, type, taille }, ...]
// }
// ============================================================================

const API = "/api";

let fiches = [];
let filtreMatiere = null; // null = toutes les matières

// ----- Utilitaires dates ----------------------------------------------------

function aujourdhui() {
  return new Date().toISOString().slice(0, 10);
}

// Compare deux dates "YYYY-MM-DD" : marche directement en comparaison de chaînes.
function estPasse(date) {
  return date < aujourdhui();
}
function estAujourdhui(date) {
  return date === aujourdhui();
}

function formatDateAffichage(iso) {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

// ----- Chargement des données -----------------------------------------------

async function chargerFiches() {
  const res = await fetch(`${API}/fiches`);
  fiches = await res.json();
  render();
}

async function chargerMatieres() {
  const res = await fetch(`${API}/matieres`);
  const matieres = await res.json();
  const datalist = document.getElementById("liste-matieres");
  datalist.innerHTML = matieres.map((m) => `<option value="${escapeHtml(m)}">`).join("");
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ----- Rendu : bloc "à réviser aujourd'hui" ---------------------------------

function render() {
  renderAReviser();
  renderChips();
  renderFiches();
}

function renderAReviser() {
  const liste = document.getElementById("liste-a-reviser");
  const messageVide = document.getElementById("rien-a-reviser");

  const echeances = [];
  for (const fiche of fiches) {
    for (const etape of fiche.etapes) {
      if (!etape.fait && !estFutur(etape.date)) {
        echeances.push({ fiche, etape, enRetard: estPasse(etape.date) });
      }
    }
  }
  // Retards d'abord, puis échéances du jour, triées par date.
  echeances.sort((a, b) => (a.etape.date < b.etape.date ? -1 : 1));

  liste.innerHTML = "";
  messageVide.hidden = echeances.length > 0;

  for (const { fiche, etape, enRetard } of echeances) {
    const li = document.createElement("li");
    li.className = "echeance" + (enRetard ? " en-retard" : "");
    li.innerHTML = `
      <span class="badge">${etape.label}</span>
      <div class="echeance-info">
        <div class="echeance-titre">${escapeHtml(fiche.titre)}</div>
        <div class="echeance-matiere">${escapeHtml(fiche.matiere)} — ${enRetard ? "en retard" : "aujourd'hui"} (${formatDateAffichage(etape.date)})</div>
      </div>
      <button data-fiche="${fiche.id}" data-etape="${etape.id}">Fait ✓</button>
    `;
    li.querySelector("button").addEventListener("click", (e) => {
      basculerEtape(e.target.dataset.fiche, e.target.dataset.etape, true);
    });
    liste.appendChild(li);
  }
}

function estFutur(date) {
  return date > aujourdhui();
}

// ----- Rendu : chips de filtre par matière ----------------------------------

function renderChips() {
  const conteneur = document.getElementById("chips-matieres");
  const matieres = [...new Set(fiches.map((f) => f.matiere))].sort();

  conteneur.innerHTML = "";
  if (matieres.length === 0) return;

  const chipToutes = document.createElement("button");
  chipToutes.className = "chip" + (filtreMatiere === null ? " actif" : "");
  chipToutes.textContent = "Toutes";
  chipToutes.addEventListener("click", () => { filtreMatiere = null; render(); });
  conteneur.appendChild(chipToutes);

  for (const matiere of matieres) {
    const chip = document.createElement("button");
    chip.className = "chip" + (filtreMatiere === matiere ? " actif" : "");
    chip.textContent = matiere;
    chip.addEventListener("click", () => { filtreMatiere = matiere; render(); });
    conteneur.appendChild(chip);
  }
}

// ----- Rendu : grille des fiches --------------------------------------------

function renderFiches() {
  const conteneur = document.getElementById("liste-fiches");
  const messageVide = document.getElementById("aucune-fiche");
  const template = document.getElementById("template-carte-fiche");

  const fichesAffichees = filtreMatiere
    ? fiches.filter((f) => f.matiere === filtreMatiere)
    : fiches;

  conteneur.innerHTML = "";
  messageVide.hidden = fichesAffichees.length > 0;

  for (const fiche of fichesAffichees) {
    const carte = template.content.cloneNode(true);

    carte.querySelector(".carte-matiere").textContent = fiche.matiere;
    carte.querySelector(".carte-titre").textContent = fiche.titre;
    carte.querySelector(".carte-date").textContent =
      `Leçon du ${formatDateAffichage(fiche.dateLecon)}`;

    // Pastilles de progression (une par étape)
    const progression = carte.querySelector(".progression");
    for (const etape of fiche.etapes) {
      const pastille = document.createElement("span");
      pastille.className = "pastille " + statutEtape(etape);
      pastille.title = `${etape.label} — ${formatDateAffichage(etape.date)}`;
      progression.appendChild(pastille);
    }

    // Liste détaillée des étapes avec bouton de validation
    const listeEtapes = carte.querySelector(".carte-etapes");
    for (const etape of fiche.etapes) {
      const li = document.createElement("li");
      const statut = statutEtape(etape);
      if (statut === "retard") li.classList.add("retard");
      li.innerHTML = `
        <span class="etape-label">${etape.label}</span>
        <span class="etape-date">${formatDateAffichage(etape.date)}</span>
        <input type="checkbox" ${etape.fait ? "checked" : ""} />
      `;
      li.querySelector("input").addEventListener("change", (e) => {
        basculerEtape(fiche.id, etape.id, e.target.checked);
      });
      listeEtapes.appendChild(li);
    }

    // Bouton supprimer la fiche
    carte.querySelector(".bouton-supprimer").addEventListener("click", () => {
      if (confirm(`Supprimer la fiche "${fiche.titre}" ?`)) supprimerFiche(fiche.id);
    });

    // Fichiers joints
    const listeFichiers = carte.querySelector(".liste-fichiers-joints");
    for (const doc of fiche.fichiers) {
      const li = document.createElement("li");
      li.innerHTML = `
        <a href="${API}/fichiers/${doc.id}" target="_blank">📎 ${escapeHtml(doc.nom)}</a>
        <button title="Supprimer ce fichier">✕</button>
      `;
      li.querySelector("button").addEventListener("click", () => supprimerFichier(doc.id, fiche.id));
      listeFichiers.appendChild(li);
    }

    // Zone de dépôt (drag & drop + clic)
    const zoneDepot = carte.querySelector(".zone-depot");
    const inputFichier = carte.querySelector(".input-fichier-cache");

    zoneDepot.addEventListener("click", () => inputFichier.click());
    inputFichier.addEventListener("change", () => {
      if (inputFichier.files[0]) deposerFichier(fiche.id, inputFichier.files[0]);
    });
    zoneDepot.addEventListener("dragover", (e) => {
      e.preventDefault();
      zoneDepot.classList.add("survol");
    });
    zoneDepot.addEventListener("dragleave", () => zoneDepot.classList.remove("survol"));
    zoneDepot.addEventListener("drop", (e) => {
      e.preventDefault();
      zoneDepot.classList.remove("survol");
      const file = e.dataTransfer.files[0];
      if (file) deposerFichier(fiche.id, file);
    });

    conteneur.appendChild(carte);
  }
}

// Détermine le statut visuel d'une étape : fait / retard / aujourd'hui / avenir
function statutEtape(etape) {
  if (etape.fait) return "fait";
  if (estPasse(etape.date)) return "retard";
  if (estAujourdhui(etape.date)) return "aujourdhui";
  return "avenir";
}

// ----- Actions API -----------------------------------------------------------

async function creerFiche(matiere, titre, dateLecon) {
  const res = await fetch(`${API}/fiches`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ matiere, titre, dateLecon }),
  });
  if (!res.ok) {
    alert("Erreur lors de la création de la fiche.");
    return;
  }
  await chargerFiches();
  await chargerMatieres();
}

async function basculerEtape(ficheId, etapeId, fait) {
  await fetch(`${API}/fiches/${ficheId}/etapes/${etapeId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fait }),
  });
  await chargerFiches();
}

async function supprimerFiche(id) {
  await fetch(`${API}/fiches/${id}`, { method: "DELETE" });
  await chargerFiches();
}

async function deposerFichier(ficheId, file) {
  const formData = new FormData();
  formData.append("fichier", file);
  const res = await fetch(`${API}/fiches/${ficheId}/fichiers`, { method: "POST", body: formData });
  if (!res.ok) {
    alert("Erreur lors du dépôt du fichier (taille max 50 Mo).");
    return;
  }
  await chargerFiches();
}

async function supprimerFichier(fichierId) {
  await fetch(`${API}/fichiers/${fichierId}`, { method: "DELETE" });
  await chargerFiches();
}

// ----- Export / Import --------------------------------------------------------

async function exporterDonnees() {
  const res = await fetch(`${API}/export`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jjj-export-${aujourdhui()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function importerDonnees(file) {
  const texte = await file.text();
  let data;
  try {
    data = JSON.parse(texte);
  } catch {
    alert("Fichier JSON invalide.");
    return;
  }
  const res = await fetch(`${API}/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    alert("Erreur lors de l'import.");
    return;
  }
  await chargerFiches();
  await chargerMatieres();
}

// ----- Initialisation ----------------------------------------------------------

document.getElementById("input-date").value = aujourdhui();

document.getElementById("form-fiche").addEventListener("submit", async (e) => {
  e.preventDefault();
  const matiere = document.getElementById("input-matiere").value.trim();
  const titre = document.getElementById("input-titre").value.trim();
  const dateLecon = document.getElementById("input-date").value;
  if (!matiere || !titre || !dateLecon) return;

  await creerFiche(matiere, titre, dateLecon);

  document.getElementById("input-matiere").value = "";
  document.getElementById("input-titre").value = "";
  document.getElementById("input-date").value = aujourdhui();
});

document.getElementById("btn-export").addEventListener("click", exporterDonnees);
document.getElementById("input-import").addEventListener("change", (e) => {
  if (e.target.files[0]) importerDonnees(e.target.files[0]);
  e.target.value = "";
});

chargerFiches();
chargerMatieres();
