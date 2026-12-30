# Cahier des charges — DMA Studio 3D
**Version :** 1.0 — premier jet  
**Statut :** document de cadrage à compléter et valider  
**Branche de travail :** `studio-dance-motion-lab`

---

## 1. Vision du projet

Créer pour la Danse Moderne Academy (DMA) un véritable studio de création chorégraphique en 3D. Les coachs doivent pouvoir composer, visualiser, modifier et partager des chorégraphies avec des personnages 3D capables d'exécuter des mouvements de danse précis et crédibles.

Le but n'est pas d'avoir un mannequin qui bouge simplement pour illustrer un pas. Les mouvements doivent être reconnaissables, techniquement cohérents, fluides, rythmés et adaptés au style choisi.

Le mannequin, les animations, les vêtements, les cheveux, le maquillage, les effets et les placements doivent être conçus pour fonctionner ensemble.

**Protection de l'existant :** le studio principal de DMA ne doit pas être modifié pendant la recherche et le prototypage. Le développement et les essais se font dans un environnement séparé. L'intégration au studio principal ne sera envisagée qu'après validation.

## 2. Utilisateurs et droits

- **Coach :** créer et modifier ses chorégraphies, gérer les personnages, les placements, les tenues et les mouvements.
- **Administrateur :** accès complet, gestion des ressources communes et des autorisations.
- **Danseur :** consulter et regarder les chorégraphies qui lui sont partagées ; pas de modification par défaut.

Les droits définitifs devront être raccordés aux rôles déjà utilisés dans l'application DMA.

## 3. Bibliothèque de pas de danse

### 3.1 Styles retenus pour le premier périmètre

La première bibliothèque est prévue avec **300 pas** répartis ainsi :

| Style | Nombre cible |
|---|---:|
| Hip-hop / Street | 85 |
| Modern Jazz | 55 |
| Afro | 50 |
| K-pop | 45 |
| Contemporain | 40 |
| Éveil à la danse | 10 |
| Autres styles DMA | 15 |
| **Total** | **300** |

La danse classique et le dancehall ne font pas partie de la liste actuelle.

L'objectif à plus long terme est de pouvoir atteindre environ **500 pas**, en ajoutant des mouvements réellement utiles aux styles pratiqués à la DMA. Ce chiffre est un objectif de bibliothèque, pas une obligation de remplir rapidement le catalogue.

### 3.2 Fiche obligatoire pour chaque pas

Chaque pas devra posséder :
- un identifiant stable, un nom, un style et, si nécessaire, une variante ;
- un niveau ou une indication de difficulté ;
- une ou plusieurs références vidéo fiables et le passage étudié ;
- une description de la position de départ et de la position d'arrivée ;
- le comptage musical, le tempo de référence et la durée ;
- le détail des appuis et contacts des pieds ;
- les mouvements des jambes, bras, mains, bassin, buste et tête ;
- les transferts de poids, directions et rotations ;
- les erreurs fréquentes à éviter ;
- une animation de démonstration et un statut de validation.

Un pas portant le même nom peut avoir plusieurs variantes. Elles devront être identifiées au lieu d'être mélangées.

### 3.3 Règle de qualité

Chaque pas doit avoir une animation spécifique ou une adaptation validée. Il est interdit de présenter un clip générique comme une exécution fidèle d'un pas précis. Si la référence ou le résultat n'a pas été suffisamment vérifié, le pas doit rester marqué **« à vérifier »**.

## 4. Mannequin 3D et squelette commun

Le projet doit utiliser un mannequin humanoïde de référence compatible avec les animations de la bibliothèque.

Le mannequin doit disposer au minimum des articulations suivantes :
- racine et bassin ;
- colonne vertébrale, poitrine, cou et tête ;
- épaules, bras, coudes, poignets et mains ;
- hanches, cuisses, genoux, chevilles et pieds ;
- orteils lorsque le modèle le permet.

Le squelette doit être documenté avec une pose de référence neutre et une correspondance explicite des os. Les mouvements doivent rester cohérents lorsque le personnage change d'orientation, descend au sol ou est placé tête en bas.

Le système doit prendre en charge plusieurs apparences de personnages sans devoir recréer chaque animation pour chaque modèle, sous réserve de compatibilité du squelette et des proportions.

## 5. Mouvements au sol, portés et positions inversées

Le mannequin doit pouvoir exécuter des mouvements de danse debout, au sol, en porté et dans des positions inversées.

### 5.1 Mouvements au sol
- passages fluides de debout au sol et du sol à debout ;
- positions assises et à genoux ;
- glissades et déplacements au sol ;
- roulades et transitions chorégraphiques ;
- ondulations et mouvements de bras ou de jambes au sol.

### 5.2 Portés et mouvements à plusieurs personnages
- un personnage peut être porté ou soutenu par un autre ;
- possibilité de portés impliquant plusieurs personnages ;
- positions et déplacements coordonnés pendant le porté ;
- transitions d'entrée et de sortie du porté ;
- synchronisation des personnages concernés.

Les portés doivent être créés comme des animations coordonnées avec des contacts cohérents entre les personnages, et non comme un simple déplacement du personnage dans les airs.

### 5.3 Positions inversées
- positions tête en bas ;
- équilibres renversés et appuis sur les mains ;
- rotations et transitions inversées ;
- poses acrobatiques adaptées à la chorégraphie.

### 5.4 Contrôles spécifiques
Les animations devront vérifier la cohérence des articulations, les contacts entre personnages, les collisions, les appuis et les transitions. Les mouvements complexes devront être validés visuellement avant d'être proposés dans la bibliothèque.

## 6. Vêtements 3D et personnalisation

Le coach doit pouvoir habiller les personnages avec de véritables vêtements 3D adaptés à la danse.

Exemples de vêtements à prévoir :
- pantalons, leggings, shorts et joggings ;
- jupes et robes ;
- tee-shirts, débardeurs, hauts et vestes ;
- tenues de scène et ensembles coordonnés.

Fonctions attendues :
- choisir et combiner plusieurs vêtements ;
- modifier couleurs, motifs et matières ;
- créer et enregistrer des tenues ;
- attribuer des tenues différentes aux personnages ;
- ajouter ultérieurement des vêtements compatibles à la bibliothèque.

Les vêtements doivent suivre le squelette et les mouvements du mannequin, sans déformation anormale ni traversée visible du corps. Les vêtements amples devront disposer d'une simulation ou d'une animation de tissu adaptée.

## 7. Simulation des tissus, cheveux et effets d'air

Le studio doit proposer des effets de mouvement naturels :
- tissus qui réagissent aux mouvements du personnage ;
- jupes, robes, vestes et pantalons qui accompagnent les rotations et déplacements ;
- cheveux qui réagissent aux mouvements ;
- effets de vent réglables en direction et en intensité ;
- effets de flottement et de mouvement sur les éléments adaptés.

Les effets devront rester maîtrisés et ne pas gêner la lecture des mouvements. Des réglages de qualité devront permettre d'adapter le rendu aux performances de l'appareil.

## 8. Maquillage et apparence du visage

Le coach doit pouvoir personnaliser l'apparence du visage du personnage :
- fards à paupières ;
- eye-liner ;
- rouge à lèvres ;
- couleurs, finitions et intensité ;
- paillettes et maquillage de scène.

Le maquillage doit rester correctement attaché au visage pendant les mouvements et les changements d'orientation. Il doit pouvoir être enregistré dans des looks réutilisables.

## 9. Création et édition de chorégraphies

Le coach doit pouvoir :
- créer, nommer, enregistrer, dupliquer et supprimer une chorégraphie ;
- ajouter, retirer, déplacer et réordonner les pas ;
- régler la durée, le tempo et le nombre de répétitions ;
- définir les transitions entre les mouvements ;
- prévisualiser un pas seul ou toute la chorégraphie ;
- mettre en pause, reprendre, revenir en arrière et lire au ralenti ;
- annuler et rétablir les modifications ;
- sauvegarder son travail et le rouvrir ultérieurement.

## 10. Personnages et formations de groupe

Le studio doit permettre de placer plusieurs personnages sur une scène 3D.

Fonctions attendues :
- ajouter, retirer, nommer et sélectionner les personnages ;
- déplacer, tourner et espacer chaque personnage ;
- créer des formations en ligne, cercle, diagonale, V et autres configurations ;
- enregistrer des placements ;
- faire évoluer les formations pendant la chorégraphie ;
- attribuer le même mouvement ou des mouvements différents à des personnages ou sous-groupes ;
- synchroniser les mouvements collectifs et les entrées/sorties.

Une vue de dessus de la scène est souhaitée pour faciliter les placements.

## 11. Musique et synchronisation

Le studio doit permettre :
- d'importer une piste audio prise en charge ;
- de lire, mettre en pause et repositionner la musique ;
- d'afficher une timeline ;
- de placer les mouvements sur les temps musicaux ;
- de régler les départs, durées et transitions ;
- de synchroniser les personnages entre eux et avec la musique.

La lecture doit rester cohérente lorsque le coach avance, recule ou change la vitesse de prévisualisation.

## 12. Interface et ergonomie

L'interface doit être utilisable sur ordinateur et tablette, et rester adaptée aux écrans de téléphone lorsque cela est possible.

Éléments attendus :
- une scène 3D principale ;
- une bibliothèque de pas avec recherche et filtres ;
- une timeline de chorégraphie ;
- un panneau de personnages ;
- un panneau de placements et formations ;
- un panneau de vêtements et d'apparence ;
- les commandes de lecture et de prévisualisation ;
- des vues caméra de face, de profil et de dessus.

## 13. Export et partage

Le projet devra permettre, selon les possibilités techniques retenues :
- d'enregistrer une chorégraphie modifiable dans DMA Studio ;
- de partager une chorégraphie avec les personnes autorisées ;
- d'exporter une vidéo de prévisualisation de la chorégraphie.

Les formats et limites d'export seront précisés pendant le choix technique.

## 14. Exigences de qualité et tests

Un mouvement n'est pas validé simplement parce que le personnage bouge.

Chaque animation doit être contrôlée :
- de face et de profil ;
- à vitesse normale et au ralenti ;
- avec vérification des appuis, contacts et trajectoires ;
- avec contrôle de la coordination des bras, jambes et buste ;
- avec contrôle du rythme et du comptage ;
- avec contrôle des raccords et transitions ;
- sur le mannequin de référence et, si nécessaire, sur d'autres morphologies.

Pour les vêtements et les effets :
- pas de traversée flagrante du corps ;
- pas de déformation excessive ;
- réaction cohérente aux mouvements et aux changements d'orientation ;
- performances suffisantes sur les appareils ciblés.

Pour les portés :
- contacts cohérents entre les personnages ;
- absence de pénétration visible des corps ;
- transitions coordonnées et lisibles.

Un élément non testé doit être indiqué comme **« prototype »** ou **« à vérifier »**, jamais comme terminé ou parfait.

## 15. Méthode de réalisation proposée

1. Étudier et documenter les références de pas pour les styles retenus.
2. Définir et tester le mannequin, le squelette et la correspondance des os.
3. Construire un premier lot d'animations et le valider sur le mannequin.
4. Mettre en place les mouvements au sol, portés et positions inversées.
5. Construire l'éditeur de chorégraphie, la timeline et la synchronisation musicale.
6. Ajouter les personnages multiples et les formations.
7. Ajouter les vêtements, la simulation des tissus, les cheveux, le vent et le maquillage.
8. Tester les performances, corriger les défauts et préparer l'intégration DMA.

## 16. Premier prototype à valider

Le premier prototype devra démontrer la compatibilité entre le mannequin et plusieurs mouvements représentatifs :
- Running Man ;
- V-Step ;
- Body Wave ;
- un mouvement au sol ;
- une transition vers une position inversée.

Le prototype devra permettre de tester la lecture, le ralenti, les vues de caméra et les contacts au sol. Les portés à plusieurs personnages seront développés dans une étape dédiée après validation du rig et du système de contacts.

## 17. Points restant à décider

Les choix suivants restent ouverts et devront être confirmés avant les développements concernés :
- apparence finale du mannequin : réaliste, semi-réaliste ou stylisée ;
- variété des personnages et niveau de personnalisation ;
- méthode d'animation : capture de mouvement, animation manuelle ou combinaison ;
- formats et qualité d'export vidéo ;
- niveau de simulation des tissus compatible avec les appareils visés ;
- ressources et formats autorisés pour les vêtements et animations importés.

---

**Principe directeur :** la qualité prime sur la quantité. La bibliothèque pourra viser 300 pas dans un premier grand périmètre puis environ 500 à terme, mais aucun mouvement ne devra être présenté comme fidèle tant qu'il n'aura pas été vérifié sur le mannequin cible.
