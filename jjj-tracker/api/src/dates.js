// Calcul des échéances de la méthode des J (J0, J1, J3, J7, J14, J30) à partir
// de la date de la leçon. C'est LE endroit à modifier si tu veux changer les intervalles.
// J0 = jour de la leçon elle-même (considérée comme acquise dès la création de la fiche).

const ETAPES_CONFIG = [
  { label: "J0", jours: 0 },
  { label: "J1", jours: 1 },
  { label: "J3", jours: 3 },
  { label: "J7", jours: 7 },
  { label: "J14", jours: 14 },
  { label: "J30", jours: 30 },
];

// dateLecon: string "YYYY-MM-DD"
// retourne [{ label, ordre, date }] avec date au format "YYYY-MM-DD"
//
// On calcule en UTC pur (Date.UTC) plutôt qu'avec "new Date(dateLecon)" + setDate() :
// cette dernière approche interprète la date en fuseau local puis toISOString() la
// reconvertit en UTC, ce qui peut décaler le résultat d'un jour selon le fuseau du serveur.
function calculerEtapes(dateLecon) {
  const [annee, mois, jour] = dateLecon.split("-").map(Number);
  return ETAPES_CONFIG.map((cfg, index) => {
    const d = new Date(Date.UTC(annee, mois - 1, jour + cfg.jours));
    return {
      label: cfg.label,
      ordre: index + 1,
      date: d.toISOString().slice(0, 10),
    };
  });
}

module.exports = { calculerEtapes };
