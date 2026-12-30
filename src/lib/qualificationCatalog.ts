// Electrical symbols from INRS ED 6127 and the INRS operations overview.
// Mechanical codes are examples from the internal matrix, without inferred meanings.
export const qualificationCatalog = [
  { label: "Mécanique", codes: ["M0", "M2", "MR", "MC"] },
  { label: "BT · Opération non électrique", codes: ["B0", "BF"] },
  { label: "BT · Exécutant", codes: ["B1", "B1V", "B1T", "B1N", "B1X"] },
  { label: "BT · Chargé travaux", codes: ["B2", "B2V", "B2V Essai", "B2T", "B2N", "B2X"] },
  { label: "BT · Chargé consignation", codes: ["BC"] },
  { label: "BT · Chargé d’intervention", codes: ["BR", "BS"] },
  { label: "BT · Photovoltaïque", codes: ["BP"] },
  { label: "BT · Opération spécifique", codes: ["BE Manœuvre", "BE Vérification", "BE Mesurage", "BE Essai"] },
  { label: "HTA · Opération non électrique", codes: ["H0", "H0V", "HF"] },
  { label: "HTA · Exécutant", codes: ["H1", "H1V", "H1T", "H1N", "H1X"] },
  { label: "HTA · Chargé travaux", codes: ["H2", "H2V", "H2V Essai", "H2T", "H2N", "H2X"] },
  { label: "HTA · Chargé consignation", codes: ["HC"] },
  { label: "HTA · Opération spécifique", codes: ["HE Manœuvre", "HE Vérification", "HE Mesurage", "HE Essai"] },
];
