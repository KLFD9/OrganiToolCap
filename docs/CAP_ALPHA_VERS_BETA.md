# Cap produit : de l’alpha entreprise à une bêta fiable

Évaluation du 6 septembre 2026, fondée sur le code et la documentation du dépôt. Ce document ne constitue ni une certification de sécurité ni une estimation financière.

## Décision de direction

Faire d’OrganiTool CAP une référence pour **concevoir, mettre à jour et diffuser des organigrammes institutionnels sans dépendre d’un compte**. Le fichier durable, la reprise locale, les pages maîtrisées et les exports fidèles forment une proposition cohérente. La collaboration temporaire reste une action explicite.

Le prochain palier de valeur dépend d’abord de la confiance dans le travail enregistré et dans les données diffusées. Ajouter des fonctions avant de sécuriser ces parcours augmenterait la charge de support d’une alpha déjà utilisée en entreprise.

## Diagnostic et correctifs de cette itération

| Parcours | Défaut observé dans le code | Correction |
|---|---|---|
| Enregistrer | Une écriture asynchrone pouvait marquer comme enregistré un document modifié ou remplacé pendant l’écriture. | Accusé d’enregistrement lié à une session de document et à son contenu ; modifications ultérieures conservées comme non enregistrées ; écritures concurrentes bloquées. |
| Reprendre le travail | Un délai de brouillon survivait à l’enregistrement ou à l’ouverture d’un autre fichier ; une restauration tardive pouvait écraser une action récente. | Annulation du délai, capture du document au moment de la programmation, garde de restauration et opérations IndexedDB ordonnées. |
| Échec du brouillon | Les erreurs de stockage n’étaient pas prises en charge dans l’autosave. | Message persistant et action directe pour enregistrer le fichier ; validation/migration du brouillon avant reprise. |
| Clavier | Annulation native des champs détournée ; suppression depuis des panneaux ; Maj+Tab pouvait créer une carte. | Priorité aux champs et dialogues, commandes de cartes limitées au canvas, panneaux fermés retirés de la navigation. |
| Ouvrir | Annuler le sélecteur de secours laissait une promesse en attente. L’exemple remplaçait le travail sans avertissement. | Annulation explicite et nettoyage du sélecteur ; confirmation avant remplacement par l’exemple. |
| Diffuser un PDF | La source complète était jointe par défaut, même lorsque certaines pages ou données étaient masquées. | Inclusion volontaire et libellé précisant le périmètre complet des données jointes. |
| PDF modifiable | La source jointe pouvait être lue après une modification collaborative intervenue pendant la génération. | Source figée avant génération ; capture avec photos refusée si le document a changé pendant la capture. |

Les modifications de collaboration déjà présentes dans le dossier ont été conservées. Aucun changement incompatible du format de fichier n’est introduit.

## Direction d’interface

Conserver les repères CAP : violet profond `#472F74`, violet médian `#6D4AAE`, fond clair `#FAF9F6`, fond sombre `#09090B`, avertissement ambre et succès vert. Conserver les polices locales existantes ; Inter pour les commandes et états de l’éditeur, thèmes du document indépendants.

Organisation : document et commandes principales en haut ; pages à gauche ; canvas central ; propriétés à droite. Les informations d’enregistrement appartiennent aux commandes du fichier ; un échec de reprise mérite une ligne persistante avec une action, plutôt qu’une notification qui disparaît. Le texte d’export doit expliquer ce que le destinataire recevra.

Une refonte décorative du canvas n’est pas justifiée par cette revue de code. Chaque modification de carte devra être comparée à son PDF, car l’apparence constitue aussi une promesse de fidélité.

## Conditions de passage en bêta

1. **Enregistrement démontré.** Modifier pendant une écriture lente, changer de document et annuler le sélecteur ; rouvrir le fichier et retrouver exactement son contenu enregistré. Tester aussi le téléchargement de secours hors navigateur compatible avec les sélecteurs natifs.
2. **Diffusion maîtrisée.** Un PDF standard ne contient aucune source jointe. Une copie de travail choisie explicitement restaure le document complet, y compris les données masquées annoncées. Vérifier un exemple comportant deux pages, des portraits et une branche repliée.
3. **Qualité visuelle mesurée.** Constituer des références canvas/PDF pour chaque style réellement présent dans le schéma, les orientations A4, les pages multiples et les formats avancés. Les tests de primitives PDF actuels ne remplacent pas une comparaison de rendu.
4. **Livraison reproductible.** Le workflow `.github/workflows/quality.yml` ajouté dans cette itération exécute installation verrouillée, tests, lint et build sur Linux et Windows. Il reste à le faire exécuter sur GitHub puis à rendre ses contrôles obligatoires dans les règles de protection de branche avant mise en production. Aucun déploiement automatique n’est ajouté.
5. **Recette entreprise.** Vérifier clavier, zoom, contrastes, petits écrans et absence de réseau documentaire en mode local. Pour le mode partagé, qualifier effectivement le relais/TURN dédié et les droits de diffusion avant élargissement du pilote.

## Prochains lots, par valeur client

| Priorité | Livrable | Preuve d’acceptation |
|---|---|---|
| 1 | Sécuriser les remplacements pendant une ouverture ou une opération de mise en page asynchrone. | Une modification faite pendant l’attente ne disparaît pas silencieusement. |
| 2 | Références visuelles d’export et contrôles CI. | Une dérive de carte ou d’en-tête casse un contrôle avant livraison ; preuves conservées avec la version. |
| 3 | « Une page par direction », déjà priorisé dans la roadmap. | Aperçu du nombre de pages/cartes, copies indépendantes, source intacte et annulation en une étape. |
| 4 | Mise à jour mensuelle contrôlée depuis Excel. | Accepter ou ignorer les changements par groupe en conservant une annulation complète. |

## Limites de cette revue

Validation locale finale : `npm test` réussit (290 tests Vitest dans 38 fichiers, plus 2 tests du service TURN), `npm run lint` et `npm run build` réussissent. Le build signale encore des chunks volumineux, notamment les moteurs chargés à la demande. L’installation a été restaurée avec `npm ci` ; aucun changement de dépendance ni du fichier lock. Le workflow CI est préparé mais n’a pas été exécuté sur GitHub.

L’inspection porte sur le code local, les tests et les parcours critiques décrits ci-dessus. L’accès à l’aperçu local a été bloqué par le navigateur intégré (`ERR_BLOCKED_BY_CLIENT`) : aucune capture d’écran ni recette visuelle ne sont revendiquées. Le relais de production, les échanges entre plusieurs postes, la charge réelle et les usages des salariés n’ont pas été audités.

La généralisation des rôles, de la révocation et de l’historique d’équipe relève d’un lot distinct. Une certification d’accessibilité, une garantie de fidélité universelle et une hausse de valorisation ne peuvent pas être déduites de ces seuls correctifs.
