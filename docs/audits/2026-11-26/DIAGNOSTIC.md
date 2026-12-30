# Diagnostic — annuaire, Excel et mise à jour

Analyse du 26 novembre 2026. Périmètre : parcours Excel/CSV, rapprochement des personnes, répétitions et affichage de l’annuaire. Aucun changement du fonctionnement de l’application à ce stade.

## Preuves et limites

- Lecture de Toolbar, SpreadsheetImportDialog, CsvImportDialog, ChangeReviewDialog, Directory, csvImport, csvExport, xlsxImport, peopleUpdate et des opérations de duplication du store.
- Inspection de l’application locale déjà ouverte, en thème sombre et fenêtre étroite (captures de 578 × 651 px). Le document présent a été conservé ; aucune mise à jour n’a été appliquée.
- Le sélecteur de fichiers n’a pas été récupéré par l’outil navigateur. Le parcours après sélection est donc analysé dans le code et les tests existants, sans validation visuelle de ses dialogues. Ce blocage d’outillage ne prouve pas un bug de l’application.
- Les défauts de disposition des cartes/PDF, les grands annuaires et le thème clair restent à vérifier séparément. Aucune conformité d’accessibilité globale n’est revendiquée.

## Parcours observé

1. **Trouver la commande — à clarifier.** Le menu juxtapose « Excel / CSV » et « Mettre à jour depuis Excel / CSV ». La première commande crée un autre document ; cette conséquence n’est pas expliquée dans le menu compact. Le second libellé occupe trois lignes et déséquilibre la grille.

![Menu compact : import et mise à jour](01-menu.jpg)

2. **Préparer les données dans l’annuaire — incomplet.** Le tableau est utilisable et son défilement est prévu. Mais aucun téléchargement de l’annuaire ni modèle n’est proposé ; la colonne e-mail est absente à cette largeur. Le retour à l’organigramme est proposé dans l’en-tête en plus du sélecteur de vue global.

![Annuaire : e-mail absent en fenêtre étroite](02-annuaire.jpg)

3. **Sélectionner puis examiner le fichier — vérification visuelle bloquée.** Le code prévoit une correspondance de colonnes pour XLSX puis un aperçu des changements. Pour CSV, la correspondance est automatique sans écran de réglage. L’application ne surveille aucun classeur : chaque mise à jour nécessite une sélection manuelle.

## Comment cela fonctionne aujourd’hui

On peut préparer soi-même un fichier `.xlsx` ou `.csv`. Aucun modèle précis n’est imposé. Pour XLSX, l’utilisateur choisit la feuille, l’en-tête et les colonnes. Les champs proposés sont Nom, Poste, Pôle/service, E-mail, Téléphone et Responsable.

**Création et mise à jour n’ont pas les mêmes exigences.** La création exige le nom. La mise à jour exige de fait un e-mail renseigné et unique dans le fichier entrant et le document actuel. Le nom sert à bloquer certaines associations suspectes, pas à reconnaître automatiquement une personne sans e-mail.

Les changements sont présentés avant application ; les arrivées sont décochées par défaut. Les personnes absentes restent dans le document. Les cellules vides conservent les valeurs actuelles. Les positions, portraits et styles des fiches existantes sont préservés ; les nouvelles cartes attendent hors des pages explicites.

## Frictions prioritaires

| Priorité | Constat et preuve | Conséquence | Amélioration recommandée |
|---|---|---|---|
| P1 | Export CSV existant mais non relié à une commande visible (`csvExport.ts`, Toolbar et Directory). | Impossible de découvrir le cycle préparer → modifier → réimporter. | Ajouter « Télécharger l’annuaire pour Excel » et un modèle d’exemple avant le choix du fichier. Un CSV compatible Excel suffit pour une première livraison clairement libellée. |
| P1 | Reconnaissance par e-mail uniquement ; sans e-mail, la ligne est ignorée (`planPeopleUpdate`). L’écran XLSX n’exige pourtant que le nom. | Un fichier valide pour créer paraît valide pour mettre à jour, puis ne produit aucun changement. | Expliquer la règle avant sélection ; exiger la colonne e-mail en mode mise à jour tant qu’aucun identifiant stable n’existe. Afficher les lignes ignorées et leur raison. |
| P1 | `duplicateFrame` et `copyBranch` copient les données, dont l’e-mail ; `planPeopleUpdate` refuse plusieurs fiches portant le même e-mail. | Une personne représentée sur deux pages devient ambiguë pour la mise à jour. | Prévoir un choix explicite des occurrences à actualiser. À terme, distinguer une personne de ses représentations graphiques ; ne pas fusionner automatiquement les homonymes. |
| P1 | L’e-mail est aussi le critère de reconnaissance. Un e-mail modifié avec le même nom est ignoré ; un nom et un e-mail tous deux modifiés peuvent apparaître comme une arrivée. | Impossible de traiter de façon fiable un changement d’adresse depuis le fichier seul. | Pour l’annuaire exporté, ajouter un identifiant technique stable conservé au retour ; pour les fichiers externes, proposer un rapprochement manuel des cas ambigus. |
| P2 | Valeur vide ignorée ; aucun responsable vide n’est proposé comme retrait de lien (`peopleUpdate.ts`). | Impossible d’effacer un téléphone/poste ou de rendre une personne autonome via Excel. | Distinguer colonne absente, cellule vide à conserver et effacement volontaire. Prévisualiser les effacements et les détachements. |
| P2 | Responsable exporté par nom avant e-mail (`buildPeopleCsv`), malgré la prise en charge des e-mails à l’import. | Les responsables homonymes rendent le retour ambigu. La promesse de round-trip CSV n’est pas générale. | Exporter une référence stable du responsable, à défaut son e-mail unique. Le CSV ne doit pas être présenté comme une sauvegarde complète du document. |
| P2 | XLSX permet de choisir les colonnes/en-tête ; CSV exige des intitulés reconnus sur la première ligne utile. XLSX ne permet de choisir que parmi les 12 premières lignes. | Deux fichiers contenant les mêmes données demandent des manipulations différentes ; certains exports RH nécessitent un nettoyage externe. | Partager un seul écran de préparation XLSX/CSV ; conserver l’auto-détection, permettre sa correction et une ligne d’en-tête plus éloignée. |
| P2 | La colonne e-mail est `hidden lg:table-cell` ; aucun téléphone dans le tableau (`Directory.tsx`). | L’utilisateur ne peut pas facilement préparer et contrôler toutes les données importables. | Colonnes choisissables, e-mail accessible à toute largeur, téléphone disponible ; conserver un défilement horizontal explicite. |
| P2 | L’édition de cellule n’est ouverte que par double-clic ; aucun déclenchement Entrée/F2 dans l’état bouton (`EditableCell`). | Commande difficile à découvrir, à utiliser au clavier et sur écran tactile. | Action « Modifier » accessible au clavier et au clic ; garder le double-clic comme raccourci. |
| P2 | Dialogue XLSX en `div aria-modal`, sans gestion locale du focus ni d’Échap ; aperçu final en dialogue natif. | Comportement clavier incohérent ; risque d’interaction avec l’arrière-plan. | Utiliser une même base de dialogue avec focus initial, confinement, Échap et restitution du focus. À confirmer par test clavier. |
| P3 | Menu compact et menu large maintiennent deux listes de commandes avec des libellés et possibilités différents (`Toolbar.tsx`). | L’espace disponible change aussi l’aide et l’accès aux fonctions, au-delà de la présentation. | Définir les commandes une seule fois et adapter leur présentation. Préserver les aides de création/mise à jour en mode compact. |
| P3 | Avertissements peu actionnables ; sélection par personne, pas par champ ; les fiches inchangées ne sont pas comptées dans le bilan. | L’utilisateur distingue difficilement absence de modification et lignes ignorées. | Bilan « reconnues / inchangées / modifiées / nouvelles / ignorées », filtres et renvoi aux lignes source ; sélection par champ ensuite si utile. |

## Parcours recommandé

Depuis l’annuaire, proposer « Travailler avec Excel », avec deux intentions clairement séparées :

1. **Créer depuis une liste** : télécharger un exemple facultatif ou sélectionner un fichier existant ; voir les colonnes, anomalies et conséquences avant de créer le nouveau document.
2. **Actualiser cet organigramme** : télécharger l’annuaire courant ou choisir un fichier externe ; expliquer immédiatement comment les personnes sont reconnues ; contrôler les changements avant application.

Étapes communes : choisir le fichier → régler les colonnes → vérifier les écarts → appliquer → voir le bilan et accéder aux arrivées à placer. Expliquer le sort des cellules vides et des absents avant validation. Garder le `.orgchart.json` comme sauvegarde complète ; le tableur sert à modifier les données des personnes.

## Ordre de réalisation conseillé

1. **Rendre le parcours compréhensible** : téléchargement de l’annuaire, exemple, explications avant sélection, libellés « Créer »/« Actualiser », e-mail accessible et bilan des lignes ignorées.
2. **Fiabiliser les identités** : résoudre les occurrences multi-pages, références stables personne/responsable et changement d’e-mail. Tester ce lot avant d’encourager les mises à jour de masse.
3. **Unifier et alléger** : préparation commune CSV/XLSX, dialogues cohérents, édition clavier et suppression des répétitions de commandes.

Scénarios d’acceptation : fichier sans e-mail ; e-mail modifié ; homonymes ; personne copiée sur deux pages ; responsable absent d’une liste partielle ; cellule à effacer ; retrait d’un responsable ; arrivée non sélectionnée utilisée comme responsable ; annuler puis enregistrer/réouvrir ; fenêtre étroite et navigation clavier. Conserver anti-cycle, liens fonctionnels, positions, styles, portraits et undo/redo.

## Vérifications exécutées

- `npm test` : 36 fichiers de tests réussis, 295 tests réussis ; deux suites ne démarrent pas, car `yjs` et `pdf-lib` sont absents de l’installation locale. Le résultat global est donc en échec, sans modification du code applicatif.
- Tests d’infrastructure exécutés séparément : 2 réussis.
- `npm run lint` : réussi.

## Améliorations réalisées après l’analyse

- Entrée Excel/CSV commune au menu et à l’annuaire, avec choix explicite entre création et actualisation avant sélection du fichier.
- Modèle d’exemple CSV et téléchargement de l’annuaire courant, compatibles Excel. L’annuaire courant ajoute les identifiants existants des fiches et de leurs responsables, sans modifier le format du fichier organigramme. Chaque copie de fiche dispose de sa propre ligne : elle peut être actualisée séparément, même sans e-mail ou après changement d’adresse.
- Préparation commune CSV/XLSX : détection des colonnes et de l’en-tête, correction manuelle, aperçu et sélection d’un en-tête au-delà des douze premières lignes.
- Contrôle des identifiants inconnus ou répétés et des lignes visant une même fiche. Les fichiers externes sans identifiants restent rapprochés par e-mail unique ; les ambiguïtés sont conservées comme avertissements, sans fusion automatique ni choix manuel d’identité dans cette livraison.
- Cellules vides conservées par défaut ; option explicite d’effacement des seuls champs associés. Les retraits de responsables sont prévisualisés et ne retirent pas les liens fonctionnels.
- Bilan des fiches modifiées, inchangées, nouvelles et des lignes ignorées, avec raisons et numéros de ligne pour les identités rejetées.
- Annuaire éditable au clic ou au clavier, téléphone disponible, e-mail accessible à toute largeur par défilement horizontal. La saisie d’un nom vide conserve une chaîne valide pour le format de fichier.
- Dialogues natifs pour l’entrée, la préparation et la création : confinement du focus, Échap et retour au contrôle d’ouverture.

Validation finale : `npm test` réussi (314 tests unitaires et 2 tests d’infrastructure), `npm run lint` et `npm run build` réussis après restauration des dépendances locales manquantes. Aucune dépendance ajoutée au projet. Le dialogue d’entrée a été inspecté visuellement en fenêtre étroite ; le contrôle navigateur du téléchargement a rencontré un blocage d’outillage. Le parcours complet de sélection/application n’a donc pas été validé visuellement ; les conversions et les mises à jour sont couvertes par les tests unitaires.

![Parcours Excel après amélioration](03-parcours-excel.jpg)
