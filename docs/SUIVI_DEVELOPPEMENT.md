# Suivi de développement


## 25 novembre 2026 — Accès aux actions de sélection

- Le bouton « Modifier la fiche » ouvre Propriétés et place le focus sur Poste. « Ajouter un subordonné » ouvre la nouvelle fiche et sélectionne son nom. Les touches de la barre d’actions restent dans ce contrôle pour éviter une création de carte involontaire.
- Quand la fenêtre est étroite, la barre se place en bas du canevas et conserve les deux libellés principaux. Le contour blanc et violet repère la carte sélectionnée sur fonds clairs ou sombres. Les boutons de la barre ont un contour de focus dédié.
- Le rail affiche « Format » sur la page sélectionnée et ouvre directement le choix du format PDF. Le dialogue d’export rappelle le nombre de pages et le type de PDF à côté de l’aperçu.
- Recette navigateur sur un document fictif. Focus vérifié sur Format PDF puis Poste, lisibilité des deux libellés dans une fenêtre de 320 px, ajout au clavier avec sélection du nom. Le contrôle a porté sur ces interactions ciblées. [Repères WCAG pour le contraste](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · [Focus visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html)

## 25 novembre 2026 — Affinage de la recherche, des imports et des exports

- La recherche privilégie les noms exacts et les débuts de nom. Les résultats de même pertinence gardent l’ordre du document. La première pression sur Flèche bas atteint le premier résultat. L’appartenance aux pages est calculée à la création de l’index de recherche.
- Les aperçus d’import indiquent le nombre de choix par groupe et proposent de tout sélectionner ou désélectionner. Les ajouts de cartes et les associations de portraits requièrent une sélection explicite. Les mises à jour reconnues sont proposées cochées.
- Le PDF et le ZIP Web ont chacun leur sélection de pages durant un export. « Tout sélectionner » évite de cocher chaque page et les actions de téléchargement sont désactivées quand le périmètre ne contient aucun membre. Changer la définition PNG retire l’ancien aperçu.
- Recette sur document fictif à deux pages. Contrôle de la navigation au clavier entre homonymes, de l’indépendance PDF/Web et du compteur du ZIP. Cette recette d’interface est une vérification experte. Les aperçus d’import restent à vérifier avec les sélecteurs natifs et les parcours à observer auprès de l’équipe marketing.

## 25 novembre 2026 — Recherche, composition et diffusion

| Parcours | Commande livrée |
|---|---|
| Retrouver une personne ou une page | Recherche commune dans la barre, également accessible avec Ctrl/Cmd+K. Classement stable et indication de page pour les fiches. |
| Composer une équipe | « Ajouter un subordonné » et « Voir cette équipe » dans la bulle de carte. « Tout afficher » revient à l’ensemble. |
| Préparer des pages | « Une page par direction » dans le rail. Aperçu des branches, copies indépendantes, génération annulable en une action. Les équipes qui dépassent le format sont signalées. |
| Diffuser | « PDF à diffuser » par défaut, « PDF de travail » pour retrouver la source complète. Périmètre de pages choisi dans l’export PDF et le ZIP Web. |
| Actualiser depuis un tableur | « Mettre à jour depuis Excel / CSV » dans Fichier ou Outils. Prévisualisation des fiches reconnues et des arrivées, correspondance par e-mail unique. Les cellules vides et les absents laissent les données en place. Les arrivées sont à placer sur les feuilles explicites. |
| Associer des portraits | « Importer des portraits » dans Annuaire. Aperçu des correspondances par identifiant, e-mail ou nom unique. Les fichiers en conflit sont écartés. |

La génération de pages conserve l’appartenance géométrique. La mise à jour conserve les positions, styles et portraits des fiches reconnues, les pages et les liens fonctionnels. Les rattachements sont vérifiés en lot contre les cycles.

Recette navigateur sur document fictif : recherche de page et de membre au clavier, bouton de création d’un subordonné, retour depuis une vue d’équipe, création d’une page par direction, aperçu PDF à diffuser et PDF de travail sur une page choisie. Les commandes Recherche, Enregistrer et Exporter restent visibles à 320 px. La session du sélecteur natif a expiré pendant l’envoi du fichier de test. Les moteurs de rapprochement et d’association restent couverts par des tests automatisés.

## 25 novembre 2026 — Simplification du panneau Propriétés

### Recherche et décisions

| Source | Application à OrganiTool CAP |
|---|---|
| Putkonen et al., 2025. Étude oculométrique sur 900 interfaces réelles avec 84 participants. La présence de la cible et le type d’indice ont pesé davantage sur le temps de recherche que la complexité visuelle. [Article](https://acris.aalto.fi/ws/portalfiles/portal/177471983/Understanding_visual_search_in_graphical_user_interfaces.pdf) | Laisser les commandes fréquentes en vue et nommer précisément les sections secondaires. « Marges et placement » est un repère plus direct qu’un paragraphe dans « Surface de sortie ». |
| Forsey et al., 2025. L’expérience sur une interface militaire complexe a relevé des tendances favorables à la présentation progressive, sans effet significatif établi sur la performance ou la découverte. [Article](https://journals.sagepub.com/doi/10.1177/10648046241273291) | Essayer un seul niveau de sections repliables. L’accès aux tâches courantes se fait directement, tandis que les réglages secondaires restent signalés par leur intitulé. |
| W3C. Le guide des interrupteurs précise que le libellé reste stable quand l’état change. Les critères de taille de cible et de redistribution donnent des repères pour le clavier et l’écran étroit. [Interrupteurs](https://www.w3.org/WAI/ARIA/apg/patterns/switch/) · [Taille de cible](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [Redistribution](https://www.w3.org/WAI/WCAG22/Understanding/reflow) | Une ligne entière déclenche chaque interrupteur. Le curseur est ancré dans le rail et le focus est visible. Le panneau se rétracte avec la fenêtre. |

Les choix d’ordre reflètent les tâches identifiées dans le produit. Leur facilité de découverte reste à mesurer auprès de l’équipe marketing.

### Parcours

1. **Première personne et fiche.** La création ouvre les propriétés sur le nom. Les champs Nom, Poste et Pôle et l’ajout d’un subordonné sont en accès direct. Coordonnées, photo, couleur et liens fonctionnels ont chacun leur entrée.
2. **Page.** Nom dans le navigateur, titre imprimé, ajout d’un texte ou d’une image, format PDF et orientation sont accessibles directement. Les marges, les logos et l’ordre d’export ont chacun leur section. Les choix de placement et de reprise d’un texte du document restent explicites.
3. **Organigramme et sélection multiple.** « Afficher sur les cartes » regroupe les cinq interrupteurs. Les onglets visuels Cartes, Style et Document utilisent la même présentation. Le sélecteur de couleur de groupe propose une action unique sans afficher une couleur commune supposée. Les portraits et logos utilisent le même contrôle d’import, de remplacement et de retrait.

### Recette

- Cas vérifiés dans le navigateur sur des documents locaux de test. Création de la première personne avec sélection du nom, saisie d’une adresse, ajout d’un subordonné, accès aux réglages de style et de document, changement du placement PDF, reprise du titre hérité et génération de l’aperçu PDF.
- L’interrupteur E-mails accepte Espace et Entrée. Le curseur garde 2 px entre son bord et l’extrémité du rail dans chaque état. Au réglage de fenêtre de 320 px, le panneau n’avait aucun défilement horizontal.
- `npm test` réussit avec 284 tests, ainsi que `npm run lint` et `npm run build`.
- Cette recette technique est distincte d’une étude avec des utilisateurs. Trois tâches courtes permettraient de mesurer la découverte des réglages secondaires. Changer le logo d’une page, ajouter un lien fonctionnel et choisir le placement dans le PDF.

## 25 novembre 2026 — Revue de fiabilité de l’éditeur

### Parcours examinés

| Étape | Observation et résultat |
|---|---|
| 1. Démarrer et reprendre | L’accueil propose une page vierge, un import ou un modèle. L’état « Enregistré » pouvait apparaître avant toute écriture. Le libellé indique désormais l’absence de modifications. Le chargement d’un brouillon en retard laisse le document déjà modifié en place. |
| 2. Éditer et consulter l’annuaire | La première carte apparaît dans le canevas et dans l’annuaire. L’annulation d’une saisie reste locale au champ. Maj+Tab conserve la navigation arrière et le panneau Propriétés replié est retiré de la navigation clavier. |
| 3. Composer des pages et ranger | Le navigateur permet de retrouver chaque page. Une feuille vide n’affiche plus de taille de texte fictive. Les moteurs arbre, compact et grille mesurent les cartes selon leurs champs visibles. Un résultat asynchrone est abandonné si le document change pendant le calcul. |
| 4. Ouvrir, importer et enregistrer | Un enregistrement achevé ne marque le document comme propre que si le contenu sauvegardé est encore courant. Le brouillon en attente est annulé lors de l’enregistrement ou du remplacement. Un changement de modèle ou l’ouverture de l’exemple demande confirmation en présence de modifications. Un import SmartArt ouvre un document annulable, avec ses propres cartes et une page implicite. |
| 5. Exporter | L’aperçu PDF multipage et l’aperçu Web ont été générés sur le build local. Le dialogue isole le focus, Échap revient aux réglages puis à la barre d’outils. Le libellé PDF indique que la source intégrée comprend aussi les données masquées. |
| 6. Partager | La fenêtre précise l’usage du réseau et le droit d’édition donné par le lien. L’ouverture de cette fenêtre a été vérifiée seule. Aucune session réelle n’a été ouverte pendant la recette. |

### Moteur et dépendances

- Le rangement et la jauge emploient les dimensions visibles des cartes. Les opérations de placement calculées en différé vérifient l’état du document avant d’écrire. Les rattachements fonctionnels restent hors du calcul hiérarchique.
- Les portraits, logos et images de page sont rendus à partir de données image embarquées. Une adresse distante présente dans un fichier historique reste dans sa source, mais ne déclenche plus de chargement dans l’éditeur ou les exports.
- Le registre npm est passé de 23 alertes sur l’arbre verrouillé à zéro. Vite, Vitest et Zod ont notamment été mis à jour. Happy DOM 21 concerne les tests. Les contraintes ciblées sur les dépendances transitives évitent de rétrograder le moteur PowerPoint. Le moteur interne de placement a été corrigé avec ELK 0.11.1 et React Flow 12.11.0.
- Le format `.orgchart.json` reste en version 2. Le fichier reste la source de vérité et l’appartenance des cartes aux pages reste géométrique.

### Recette et limites

- `npm test` passe avec 282 tests Vitest et 2 tests TURN. Il couvre le store, les migrations v1/v2, les opérations de hiérarchie, les pages, les importations CSV, les allers-retours PowerPoint et PDF ainsi que la logique de collaboration et les identifiants TURN.
- `npm run lint` et `npm run build` passent. Vite conserve un avertissement de taille pour deux modules chargés à la demande.
- Le contrôle navigateur a porté sur l’accueil, la création d’une carte, l’annuaire, le canevas multipage, le retour depuis une alerte d’export vers la page vide, les aperçus PDF et Web et la fenêtre de partage. Les téléchargements effectifs, les imports de fichiers via les sélecteurs natifs, l’impression physique, le tactile, les grands organigrammes et la session entre deux réseaux restent à vérifier en recette dédiée.
