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
function calculerEtapes(dateLecon) {
  return ETAPES_CONFIG.map((cfg, index) => {
    const d = new Date(dateLecon + "T00:00:00");
    d.setDate(d.getDate() + cfg.jours);
    return {
      label: cfg.label,
      ordre: index + 1,
      date: d.toISOString().slice(0, 10),
    };
  });
}

module.exports = { calculerEtapes };
