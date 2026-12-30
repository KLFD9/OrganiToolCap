# Diffuser un annuaire et partager une carte de visite

## Parcours recommandé

Le service qui tient l’organigramme à jour corrige les coordonnées dans **Annuaire**. Il peut aussi préparer les fiches par import Excel. Les exports utilisent ces données sans créer de seconde base.

- **Accueil et équipes internes** — Trier par nom ou service, filtrer si nécessaire, vérifier le nombre indiqué près du titre puis ouvrir **Diffuser → Annuaire PDF**. La recherche porte sur plusieurs champs, y compris les responsables et les habilitations. Un filtre libre sur un service peut donc aussi trouver des correspondances ailleurs. Contrôler les lignes avant diffusion. Le repli de branches du schéma ne filtre pas l’annuaire.
- **Rendez-vous professionnel** — Dans la colonne Nom, ouvrir le QR de la personne, vérifier le nom et la fonction qui restent visibles, décocher le pôle ou les coordonnées à exclure. Transmettre uniquement son PNG et son fichier VCF à chaque titulaire. Celui-ci peut placer le PNG dans ses photos favorites et présenter le QR sans ouvrir OrganiTool.
- **Échange à distance** — Envoyer le VCF au destinataire pour import dans ses contacts. C’est aussi le recours si le lecteur de QR ne propose pas l’ajout au carnet d’adresses.

Les fichiers sont générés localement. Un QR contient le contact en clair. Il peut être copié, photographié ou retransmis. Les habilitations, portraits, responsables et liens de collaboration sont exclus. Le PDF reprend la page sélectionnée ou le titre du document et les champs cochés à l’ouverture de la diffusion. Les réglages de la carte individuelle ne modifient pas le PDF.

## Préparer une édition par entité ou par page

1. Dans l’inspecteur, renseigner **Entité** séparément du pôle. Le champ accepte un nom libre et propose les sociétés du groupe. Les documents existants restent en version 2. Une fiche sans entité apparaît dans « Sans entité ». Les imports acceptent notamment Entité, Société et Filiale. Le CSV de mise à jour conserve les identifiants. Pour le changement de CAP Marine Power vers CAP Engine Power, utiliser les identifiants, contrôler l’aperçu et ne valider que les lignes concernées.
2. Choisir une entité et, si le document a des pages explicites, la page souhaitée. Les critères se cumulent. L’appartenance à une page suit le centre de la carte. « Toutes les pages » inclut aussi les fiches hors page. Ctrl K recherche dans la vue active.
3. **À vérifier** signale les noms provisoires, les coordonnées ou entités manquantes et les e-mails partagés. Une adresse d’équipe peut être volontaire. Désactiver ce filtre avant une édition complète.
4. **Diffuser** prend une copie des lignes affichées à cet instant. Si un collègue modifie le document pendant la préparation, fermer puis rouvrir le dialogue. Contrôler les effectifs par société. Les choix de pôle, téléphone et e-mail ne modifient pas les fiches.
5. Dans **Diffuser les contacts**, décocher les entités à exclure du PDF ou du ZIP. Le total du bouton indique le nombre de fiches retenues. Le PDF reprend le logo vectoriel en couleur de chaque entité. Les numéros simples et les adresses e-mail sont cliquables selon le lecteur PDF. Vérifier les liens sur le téléphone cible avant diffusion. Le PDF commence chaque entité sur une feuille distincte et conserve le tri à l’intérieur de chaque groupe. Le format compact utilise 10 points pour le nom et le numéro, 9 points pour le détail, jusqu’à 20 fiches courtes par page. Décocher le format compact pour augmenter les espacements. Voir [l’exemple de 200 fiches fictives](apercus/annuaire.pdf).
6. **Cartes de visite** prépare un dossier numéroté par personne, avec image JPG de 720 × 1 280 pixels et contact VCF. Les homonymes ont des dossiers distincts. Les personnes sans nom définitif ou sans téléphone et e-mail disponibles sont exclues du lot. L’archive est destinée au gestionnaire. Vérifier les coordonnées avant de remettre chaque dossier individuellement.

## Mettre à jour les cartes après un import

Après une mise à jour Excel ou CSV, **Dernier import** isole les arrivées et les fiches dont le nom, le poste, le pôle, l’entité, le téléphone ou l’e-mail ont changé. Vérifier les lignes puis choisir **Diffuser → Cartes de visite**. Le filtre mémorise uniquement les identifiants concernés par cette opération pendant la session. Il ne suit ni la remise effective des cartes ni les annulations ultérieures.

L’image individuelle PNG mesure 1 080 × 1 920 pixels. La carte porte la signature By CAP et les couleurs de l’entité. Générateur, Marine Power, Rental Power, T&D et Engine Power utilisent leurs logos SVG en blanc, sans bandeau. Services généraux utilise la signature By CAP seule. Le reflet dans l’aperçu reste hors du QR et disparaît si la réduction des animations est activée. Une entité libre conserve son nom et utilise le logo du groupe. Les noms historique et actuel de Marine et Engine restent séparés. Les anciens libellés anglais de Générateur sont reconnus.

[Voir trois exemples fictifs](apercus/cartes.png) · [Essayer le QR de démonstration](apercus/carte-cap.png)

Dans **Annuaire PDF**, ouvrir **Aperçu avant impression** pour contrôler les pages et ajuster les options. Les signets du lecteur PDF permettent de passer directement à une entité. Les PDF vectoriels des organigrammes multipages comportent aussi des signets reprenant les noms des pages. Vérifier ces noms avant une diffusion externe.

## Accents au scan

Le QR précise l’encodage UTF-8 avec ECI 26 lorsque le texte le nécessite. Si un téléphone affiche encore des caractères inattendus, ouvrir **Accents mal lus au scan ?**, cocher **QR sans accents**, puis enregistrer à nouveau l’image. Ce réglage simplifie les caractères latins dans le QR uniquement. Le texte visible, le VCF et le document gardent les accents. Les images déjà envoyées doivent être remplacées.

Comparer la [carte avec accents](apercus/carte-cap.png) et la [carte de compatibilité](apercus/carte-compatibilite.png) sur le même téléphone avant de diffuser tout un lot.

## Distribution CAP sans base de données

**Préparation.** La vue Contacts réunit les coordonnées. Basculer sur Gestion pour les responsabilités, les habilitations, l’ajout de subordonnés et la suppression. Ces vues ne contrôlent pas les droits. Le lien du site ouvre l’outil, le fichier contient les données. Ne diffuser ni le fichier source ni un lien de session pour remettre une carte.

| Profil | Informations à vérifier avant remise |
| --- | --- |
| VRP | Nom, poste, mobile professionnel et e-mail. Conserver le pôle si utile au client. |
| Technicien | Préférer le numéro d’agence ou d’astreinte approuvé si le mobile est privé. Le numéro exporté reprend la fiche source. |
| Personnel habilité | Conserver les justificatifs dans le circuit interne. Vérifier aussi les champs libres, notamment le poste. Une carte ne certifie ni une habilitation ni sa validité. |

**Remise.** Vérifier les homonymes avec l’adresse professionnelle. Envoyer l’image comme fichier original en message individuel via le canal interne habituel. Utiliser un objet stable « CAP – Ma carte de visite » pour la retrouver. Le kit ZIP individuel contient aussi le VCF et le mode d’emploi. Réserver ce format à ceux qui savent décompresser une archive. Le bouton de partage natif, si le navigateur prend en charge les fichiers, ouvre la feuille de partage de l’appareil avec le PNG seul.

**Remplacement.** Le référent corrige la fiche, enregistre le document et régénère la carte. La date de production figure dans le nom des fichiers. En cas de deuxième édition le même jour, préciser l’heure dans le message. Le collaborateur remplace son favori, supprime la copie obsolète et confirme la réception. Un destinataire ayant déjà importé le VCF doit corriger son contact. À un départ, traiter le numéro et l’adresse auprès des services concernés.

**Fiche en ligne facultative.** Sur une carte individuelle, choisir « Fiche en ligne » puis coller l’adresse HTTPS permanente d’une page déjà publiée par CAP. Le QR contient uniquement cette adresse. OrganiTool ne consulte pas la page, ne la publie pas et ne conserve pas le lien après fermeture de la fiche. Éviter les liens privés ou temporaires. Vérifier le résultat sur un téléphone extérieur à l’entreprise avant diffusion.

Pour modifier la page, son gestionnaire met à jour le contenu à la même adresse. Prévoir le retrait de cette page en cas de départ. Le scan nécessite une connexion. Il faut remplacer l’image et le VCF si leurs coordonnées changent. Les lots restent hors ligne.

## Choix de conception

[Nextcloud Contacts](https://github.com/nextcloud/contacts) privilégie les propriétés vCard standard. [EnBizCard](https://github.com/vishnuraghavb/EnBizCard) et son [fork BusinessCards](https://github.com/ForkPoint/BusinessCards) associent présentation et téléchargement du contact. [QR Card Maker](https://github.com/code4fukui/qrcardmaker) illustre la génération de QR vCard 3.0 côté navigateur. [QRContact](https://github.com/danawoodman/qrcontact) met en avant l’usage hors connexion et [QR Business Card](https://github.com/overtonlabs/qr-business-card) encode directement les champs renseignés. Nous reprenons ces principes avec un rendu local et une bibliothèque QR chargée à la demande.

La carte est statique. Un changement de poste ou de numéro demande une nouvelle distribution. Les copies déjà transmises ne peuvent être révoquées. Le nom complet est conservé dans un seul champ pour éviter de découper arbitrairement les noms composés.

## Pilote et suite

1. Tester avec quelques volontaires sur iPhone et Android, en mode avion. Vérifier les accents, noms composés, numéro international, service, champs décochés et import VCF. Imprimer un annuaire de plusieurs pages avec des adresses longues.
2. Tester un lot sur un poste de travail avec les coordonnées réelles validées. Réserver le lot au gestionnaire. Éviter la diffusion de l’archive complète aux collaborateurs.
3. Étudier une page hébergée par personne seulement si les changements fréquents justifient un service de publication, un responsable des mises à jour et une procédure de retrait. Ne jamais utiliser un lien de collaboration comme lien de visite. Évaluer Wallet ou NFC après le pilote selon la demande réelle.
