# Laboratoire de mouvements 3D — DMA

Branche isolée : `studio-dance-motion-lab`

## Objectif
Construire une bibliothèque de mouvements de danse réels et réutilisables, puis les jouer sur un mannequin humanoïde commun. Le studio principal et les fichiers de production ne sont pas modifiés dans cette branche.

## Constat sur le studio de test existant
- Le personnage GLTF intégré vérifie actuellement la présence d'un squelette de 65 os.
- Le code construit aussi un rig procédural de secours.
- Plusieurs identifiants de pas sont associés à des clips génériques (par exemple « Dance Groove », « Dance Shuffle », « Dance Sway »). Un nom de pas précis ne doit plus être redirigé vers un clip générique présenté comme fidèle.
- Les mouvements procéduraux actuels ne constituent pas une capture de mouvement et ne peuvent pas être qualifiés de parfaits sans validation visuelle.

## Contrat du mannequin cible
Le mannequin de référence doit être humanoïde, en pose neutre documentée (A-pose ou T-pose), pieds au sol, orienté vers l'avant. Le rig doit fournir au minimum :
- Root / Hips
- Spine, Chest, Neck, Head
- Shoulder, UpperArm, ForeArm, Hand des deux côtés
- UpLeg, Leg, Foot des deux côtés
- Toes des deux côtés si disponibles

Les noms du fichier source peuvent différer : un tableau de correspondance explicite est requis. Les côtés gauche et droit doivent être vérifiés depuis le point de vue du personnage, pas celui de la caméra.

## Format de chaque mouvement
Chaque mouvement doit être décrit avec :
- identifiant stable, nom, style, niveau et variantes ;
- source de référence et segment temporel étudié ;
- comptage musical et durée de cycle ;
- pose de départ et pose de fin ;
- séquence de contacts au sol (pied gauche/droit, talon/avant-pied si observable) ;
- trajectoire des pieds, genoux, bassin, buste, épaules, coudes et mains ;
- transfert d'appui, direction et rotation du corps ;
- critères de validation et défauts connus.

## Pipeline d'animation
1. Étudier plusieurs démonstrations du même mouvement et distinguer les variantes.
2. Capturer ou obtenir une animation squelettique de référence exploitable.
3. Nettoyer les trajectoires et les contacts (glissement, pieds qui traversent le sol, tremblements, dérive du bassin).
4. Retargeter vers le mannequin cible avec correspondance d'os et pose de référence vérifiées.
5. Contrôler le résultat sur le mannequin, de face et de profil, à vitesse normale et ralentie.
6. N'activer le mouvement dans la bibliothèque DMA qu'après validation.

## Critères de validation
Un mouvement n'est pas « validé » uniquement parce que le personnage bouge.
- Les appuis correspondent à la référence et restent stables quand le pied doit être posé.
- Pas de glissement visible, de pied qui traverse le sol ou de genou qui se déforme anormalement.
- Bras, jambes et buste sont coordonnés au bon moment.
- Le rythme et le nombre de temps sont respectés.
- La boucle se raccorde proprement ou la transition vers le mouvement suivant est travaillée.
- Le résultat reste lisible sur le mannequin cible, pas seulement sur le squelette source.

## Premier lot à traiter
1. Running Man — vérifier l'alternance des jambes, le pied qui recule, les contacts et les bras opposés.
2. V-Step — vérifier les pas diagonaux avant/arrière, l'écartement et le retour des pieds au centre.
3. Body Wave — vérifier l'onde séquentielle du bassin vers le thorax, les épaules et la tête, sans mouvement global artificiel.

## Règle de qualité
Si aucune référence animée fiable ou aucune validation visuelle n'est disponible, le mouvement reste marqué « à vérifier ». Ne pas annoncer qu'un pas est parfait sur la seule base d'une animation procédurale.
