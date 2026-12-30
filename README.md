# OrganiTool CAP — Éditeur d'organigrammes

Application web pour créer, modifier à plusieurs et exporter des organigrammes modernes. Conçue pour une équipe marketing non technique : le mode local reste sans compte et fichier-first ; le réseau n'est utilisé qu'après l'activation volontaire d'une session collaborative. Aucune télémétrie.

## Démarrage

```bash
npm install
npm run dev      # serveur de développement
npm run build    # build de production (dossier dist/, hébergeable en statique)
npm test         # tests unitaires (vitest)
npm run lint     # eslint
```

L'app reprend automatiquement le dernier brouillon local disponible. Au premier lancement, elle ouvre une page vierge et guide l'ajout de la première personne ; la démonstration **Société Horizon** reste accessible volontairement depuis le menu **Fichier**.

## Principes de données

- **Le fichier est la source de vérité.** Le travail s'enregistre dans un fichier `*.orgchart.json` (format versionné, validé par zod à l'ouverture). Il se rouvre à l'identique sur n'importe quel poste : nœuds, positions, styles, logos et photos (encodés en data-URI, fichier autonome).
- **Images embarquées.** Importez les logos et portraits depuis leur fichier pour les afficher et les exporter. Les adresses d’images externes présentes dans un organigramme sont conservées dans la source et ignorées au rendu.
- **Autosauvegarde de confort** dans IndexedDB (Dexie) : en cas de fermeture accidentelle, l’app restaure le brouillon au démarrage. Ce brouillon est lié au navigateur — le partage par fichier et l’archivage passent par « Enregistrer ». Après un enregistrement réussi, le brouillon est supprimé si le document n’a pas changé pendant l’écriture.
- **Collaboration volontaire** : « Partager » crée une session WebRTC temporaire par lien. Le document est synchronisé entre participants, tandis que curseurs, sélections et pseudonymes restent éphémères et ne sont jamais ajoutés au fichier.
- Enregistrement via la File System Access API quand elle est disponible (Ctrl+S silencieux après le premier « Enregistrer sous »), sinon téléchargement classique.

## Fonctionnalités

- **Diffusion par entité** — Dans l’annuaire, choisissez les sociétés à inclure dans le PDF ou le ZIP. [Voir les cartes](docs/apercus/cartes.png) et [l’annuaire de démonstration](docs/apercus/annuaire.pdf).

- **Sélectionner la branche** depuis le panneau du responsable ou par clic droit. Les sous-équipes repliées se déplient. Faites glisser les cartes sélectionnées ensemble ou utilisez les flèches. Les liens fonctionnels seuls ne rattachent personne à cette sélection. Vérifiez le cadre de page après déplacement.
- **Comparer un import** en sélectionnant un champ dans l’aperçu. Le filtre ne change pas les cases cochées. « Tout voir » permet de relire la sélection complète. La validation applique toutes les modifications des fiches cochées.
- **Relire avant export** en vérifiant les avertissements concernant « Nouveau membre » et « Poste ». Ils tiennent compte des cartes exportées et de l’affichage des postes.

- **Modifier une carte** en double-cliquant sur son nom ou son poste. Passez au champ suivant avec Tab. Entrée ou un clic à l’extérieur valide la fiche en une seule opération. Échap annule la saisie.
- **Ranger une équipe** en sélectionnant son responsable puis « Ranger la branche » dans le panneau de propriétés. Le responsable reste en place. Dépliez d’abord toute l’équipe. Le rangement est annulable et ne déplace aucune autre équipe.
- **Vérifier le tableur** avant l’import. Les lignes sans nom, les adresses suspectes et les doublons d’adresse ou d’identifiant apparaissent au-dessus de « Correspondance des colonnes ». Dépliez cette rubrique pour corriger les associations.

- **Partage en direct** : lien sans compte, pseudonyme, participants visibles, curseurs et sélections colorés, fusion des modifications et reprise locale de session. Les cinq derniers liens restent accessibles pendant 30 jours sur l’appareil utilisé et peuvent être oubliés individuellement. Les conflits de hiérarchie sont réparés automatiquement : parent unique, anti-cycle et liens fonctionnels conservés.
- **Édition** : ajout / duplication / suppression de membres, rattachement par glisser-déposer des liens (anti-cycle, un seul responsable par personne), photos et fiches détaillées (poste, pôle, e-mail), sélection multiple.
- **Édition rapide au canvas** : sélectionner une carte ou un groupe affiche sa bulle de couleur, duplication, alignement et répartition ; sélectionner un lien affiche directement son type hiérarchique/fonctionnel et le retour au tracé automatique. Le **clic droit** conserve les actions complémentaires ; **tirer la poignée d'une carte dans le vide** crée un subordonné à cet endroit ; **Tab** ajoute un subordonné et **Entrée** un collègue au membre sélectionné (façon Miro/FigJam).
- **Page de pôle en un geste** : sélectionner un responsable permet de copier sa branche dans une nouvelle page déjà rangée. La page source et ses placements restent intacts ; l'opération complète s'annule en une fois.
- **Rattachements fonctionnels (liens en pointillés)** : en plus de son responsable hiérarchique, un membre peut être rattaché fonctionnellement à d'autres (n+1 fonctionnel, mission transverse) — trait pointillé sur l'organigramme et dans les exports PDF/PPTX. Gérés depuis la fiche membre ou par clic droit sur un lien ; ils n'affectent ni les layouts, ni le repli, ni les statistiques, ni la colonne Responsable du CSV. *(Format de fichier v2 — les fichiers v1 s'ouvrent et sont migrés automatiquement.)*
- **Routage intelligent des liens** : les connecteurs orthogonaux choisissent automatiquement leurs côtés d'attache et contournent les cartes intermédiaires. Sélectionner un lien affiche une poignée pour déplacer son corridor ; un clic droit permet de revenir au tracé automatique. Le réglage est conservé dans le fichier et reproduit dans les exports PDF/PPTX.
- **Replier / déplier les branches** : chaque responsable porte un bouton de repli ; la branche masquée est résumée par un badge d'effectif (`+N`) et un rappel « Tout déplier » reste affiché. L'export suit l'affichage : replier des branches permet d'exporter une vue partielle (par direction, par pôle).
- **Statistiques d'effectifs** : effectif total, nombre d'encadrants, profondeur hiérarchique et répartition par pôle dans l'inspecteur ; taille d'équipe (directs / total) sur la fiche de chaque responsable.
- **Vue annuaire (éditable)** : table triable et filtrable de tous les membres, synchronisée avec le canvas. Un clic ou Entrée sur une cellule permet de modifier nom, poste, pôle, e-mail, téléphone ou responsable (avec garde anti-cycle). Toutes les colonnes restent accessibles par défilement horizontal, même en fenêtre étroite. Ajout, suppression et modifications restent annulables (Ctrl+Z).
- **Travailler avec Excel** : depuis l’annuaire ou le menu, choisissez « Créer depuis une liste » ou « Actualiser ce document ». Un modèle CSV d’exemple et le téléchargement de l’annuaire courant rendent le parcours explicite. Le CSV s’ouvre dans Excel ; le fichier modifié peut revenir en `.xlsx` ou `.csv`, avec un même écran de préparation des colonnes et de l’en-tête. L’annuaire téléchargé contient les identifiants des fiches et de leurs responsables : conservez-les pour modifier les e-mails et distinguer les copies multi-pages. Pour une arrivée, laissez l’identifiant vide et renseignez un e-mail unique. Les fichiers externes restent rapprochés par e-mail unique ; les ambiguïtés sont signalées. Les absents et les cellules vides sont conservés par défaut. L’effacement des cellules vides est une option explicite, prévisualisée avant application et limitée aux colonnes associées. Pour détacher une fiche dans un annuaire exporté, videz les deux colonnes du responsable. Le `.orgchart.json` reste la sauvegarde complète ; aucun classeur n’est surveillé automatiquement.
- **Affichage des cartes** : photos, intitulés de poste, badges de pôle et e-mails s'activent/désactivent globalement ; le choix est enregistré dans le fichier et respecté par l'export PowerPoint éditable.
- **Cartes adaptatives** : une fiche sans pôle, e-mail ni téléphone adopte une silhouette compacte avec l’identité recentrée ; la hauteur augmente uniquement lorsque des informations supplémentaires sont réellement affichées. Le canvas, le routage, le rangement automatique et le PDF vectoriel utilisent le même calcul de hauteur.
- **Import Excel / CSV contrôlé** : ouvrez directement un classeur `.xlsx` ou un export CSV Excel / Google Sheets. Pour Excel, choisissez la feuille, la ligne d’en-tête et la correspondance des colonnes `Nom`, `Poste`, `Pôle`, `E-mail`, `Téléphone` et `Responsable`. Avant toute modification, un aperçu local résume les personnes, responsables, racines et anomalies. Le client choisit ensuite une mise en page automatique orientée page ou l’ordre brut du fichier ; l’import ouvre un nouveau document, reste annulable et ne réutilise jamais silencieusement le chemin du fichier précédent.
- **Comparaison locale de versions** : comparez un ancien `.orgchart.json` au document actuel pour identifier arrivées, départs, changements de poste, de pôle, de coordonnées, de responsable et de rattachements fonctionnels. Le rapprochement privilégie l’identifiant puis l’e-mail et signale les identités ambiguës, sans modifier aucun fichier.
- **Layout automatique orienté page** : « Réorganiser pour la page » compare plusieurs dispositions (arbre vertical/horizontal via elkjs, compacte, grille) et applique celle qui donne le plus grand texte imprimé sur le format du document — annulable par Ctrl+Z. Le mode manuel conserve les positions dans le fichier.
- **Disposition compacte** : empile les équipes terrain sous leur responsable (liens routés « en épine ») pour rapprocher l'organigramme du format de la page — un arbre plat de ratio 5:1 redevient imprimable en A4 sans toucher au style des cartes.
- **Surface de sortie dans le canvas** : la feuille A4 standard (ou A3/A2 pour une impression grand format volontaire) est dessinée derrière l'organigramme avec ses marges, son en-tête et sa zone utile. Un badge affiche la taille de texte estimée pendant la conception. La surface choisie est enregistrée dans le fichier et partagée avec l'export.
- **Identité de page libre** : chaque page peut ajouter, remplacer, masquer ou reprendre le titre et le sous-titre du document, ainsi que remplacer les logos principal et secondaire. Un logo remplacé reprend exactement le gabarit du précédent, puis reste déplaçable et redimensionnable sur la feuille. Le contenu, les images et le style sont enregistrés dans le fichier et reproduits dans les exports PDF/PPTX.
- **Jauge de lisibilité à l'export** : avant de générer le document, l'app calcule la taille réelle du texte imprimé (en points) selon le format, l'orientation et les marges, et affiche un verdict (lisible / limite / illisible).
- **Contrôle avant export non destructif** : un diagnostic local consolidé vérifie chaque page avant diffusion (cartes hors page, pages vides, chevauchements, liens coupés entre pages, fiches sans nom, branches repliées et lisibilité) sans jamais transmettre les données ni déplacer les cartes. Les alertes permettent de rejoindre directement la page ou les cartes concernées et de déplier les branches masquées.
- **Réorganisation pour la page** : en un clic, l'app compare plusieurs dispositions candidates (arbre vertical, horizontal, compacte, **grille ajustée à la page**) et applique celle qui maximise la lisibilité sur la surface choisie. Le déplacement est visible, annulable par Ctrl+Z et n'est jamais déclenché silencieusement à l'export. Si une A4 ne suffit pas, l'app recommande d'abord plusieurs pages A4 ou une page par branche.
- **Placement PDF maîtrisé** : chaque page propose « Préserver mes placements » — espaces blancs et décalages dans la feuille sont alors reproduits à l'échelle du canvas — ou « Ajuster automatiquement » pour agrandir et centrer le contenu. Les anciens fichiers conservent ce second comportement tant que le client ne change pas le réglage. Le choix vaut pour le PDF vectoriel et le PDF avec photos.
- **PDF vectoriel natif** : le PDF reproduit fidèlement la géométrie et le style des cartes du canvas — badge de pôle, initiales, textes, bordures et connecteurs restent proportionnels et nets à toutes les échelles. Le mode « capture image » reste disponible pour les photos.
- **Templates** : Glass CAP (glassmorphisme violet), Flat Corporate, Card Outline, ou page vierge — puis personnalisation libre (accent, palette par niveau hiérarchique, police, style de nœud, arrondi, logos, par-nœud).
- **Deux destinations d’export** : un parcours compact présente d’abord **PDF** ou **Web & écran**, puis uniquement les options utiles au document. Le PDF passe par un aperçu exact avant téléchargement ; le Web propose PNG, SVG, copie directe et ZIP de pages. Les sélecteurs inutiles (page unique, logos ou pied absents) restent masqués. L'export est **WYSIWYG** : les branches repliées n'y figurent pas et le dialogue le signale.
- **Compatibilité préservée** : les moteurs PowerPoint, CSV et pack de diffusion restent maintenus et testés, mais sont masqués de l’interface pendant la phase de consolidation PDF/Web. « Ouvrir » continue d’accepter les anciens `.pptx` OrganiTool afin de préserver le round-trip.
- **Confort** : annuler/rétablir (50 niveaux), recherche de membre, regroupement visuel par pôle, mode présentation, thème clair/sombre de l'éditeur, déplacement précis au clavier (flèches), `prefers-reduced-motion` respecté.

### Raccourcis clavier

**Ctrl + Maj + K** (ou **Cmd + Maj + K**) ouvre les commandes dans les deux vues. Tapez « Excel » ou « PDF », puis utilisez les flèches et Entrée. Dans l’organigramme, **Ctrl + K** recherche aussi les membres et les pages. Le préfixe `>` limite les résultats aux commandes.

Dans les menus de la barre supérieure, utilisez ↑ et ↓ pour parcourir les commandes disponibles, Début et Fin pour aller aux extrémités, puis Entrée pour choisir. Dans la recherche de l’annuaire, Échap efface le texte sans retirer les filtres d’entité ou de page.

| Raccourci | Action |
|---|---|
| `Ctrl/Cmd + S` | Enregistrer |
| `Ctrl/Cmd + O` | Ouvrir |
| `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` | Annuler / Rétablir |
| `Ctrl/Cmd + D` (membre sélectionné) | Dupliquer la carte |
| `Tab` / `Entrée` (membre sélectionné) | Ajouter un subordonné / un collègue |
| `F2` (un membre sélectionné sur le canevas) | Modifier le nom et le poste |
| `Échap` (menu Outils ouvert) | Fermer le menu et conserver la vue en cours |
| `Suppr` / `Retour arrière` | Supprimer la sélection |
| `Flèches` (`Shift` = pas large) | Déplacer la sélection en une étape annulable |
| `Échap` | Fermer l’aperçu ou les réglages d’export, ou quitter le mode présentation |

## Stack

Vite · React · TypeScript · @xyflow/react (canvas) · elkjs (layout, chargé à la demande) · Zustand (state) · Dexie (autosave) · html-to-image + jsPDF + pptxgenjs (exports, chargés à la demande) · Tailwind CSS · zod (validation du format de fichier).

L'analyse concurrentielle et le positionnement produit sont documentés dans [`docs/ANALYSE_CONCURRENTIELLE.md`](docs/ANALYSE_CONCURRENTIELLE.md). La décision produit « Web / A4 / grand format » et l'écart WYSIWYG restant sont détaillés dans [`docs/AUDIT_SURFACES_EXPORT.md`](docs/AUDIT_SURFACES_EXPORT.md).

Les corrections et les vérifications du 25 novembre 2026 figurent dans le [suivi de développement](docs/SUIVI_DEVELOPPEMENT.md).

La découverte décentralisée, le relais privé, le secours TURN facultatif et les variables Vercel sont détaillés dans
[`docs/DEPLOIEMENT_COLLABORATION.md`](docs/DEPLOIEMENT_COLLABORATION.md).

## Architecture

```
src/
  components/   Canvas, NodeCard, Toolbar, Inspector, TemplatePicker, ExportDialog, GroupBackground
  store/        useOrgChartStore (Zustand) — sérialise vers/depuis OrgChartFile sans perte
  lib/          fileIO (ouvrir/enregistrer + zod), csvImport, pdfExport, elkLayout, nodeStyle, groups, db
  templates/    thèmes bundlés, page vierge, démo Société Horizon
  types/        schéma zod OrgChartFile (format versionné)
```

Le cahier des charges complet est dans [`docs/PROMPT_orgchart_builder.md`](docs/PROMPT_orgchart_builder.md).
