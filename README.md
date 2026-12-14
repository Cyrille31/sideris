# Sideris — planétarium 3D en réalité virtuelle

Version 1.0.0

Application web (WebGL / Three.js) à utiliser avec un **casque de réalité virtuelle pour téléphone** (type Cardboard / VR Box) : l'écran est coupé en deux images stéréoscopiques et l'orientation de la tête est lue par les capteurs du téléphone. Elle fonctionne aussi sur ordinateur (souris + clavier) pour la préparer ou la tester.

![Planétarium en vue stéréo](docs/planetarium.jpg)
![Sur la Lune, vue stéréo](docs/lune.jpg)
![Sol lunaire : éclat d'opposition et traces de bottes](docs/lune-sol.jpg)

## Deux expériences

### 1. Planétarium (sur Terre)
Le ciel réel pour un lieu et une date donnés (catalogue HYG : ~25 800 étoiles jusqu'à la magnitude 7,5, avec leurs vraies distances).

Éléments affichables à la demande (menu de lancement **ou** menu VR) :

| Élément | Détail |
|---|---|
| Lignes des constellations | 88 constellations (Stellarium « modern ») |
| Dessins des constellations | illustrations Stellarium, calées sur les étoiles |
| Noms des étoiles | niveau réglable selon la magnitude (≤ 0,5 … ≤ 4,8) |
| Grille équatoriale | méridiens/parallèles partant des pôles célestes |
| Grille azimutale | partant du zénith, + points cardinaux |
| Écliptique | plan de l'écliptique J2000 |
| Voie lactée | contours d3-celestial (5 niveaux de densité) |
| Planètes | positions astronomy-engine, phases, textures, satellites galiléens (cachés derrière Jupiter), anneaux de Saturne avec occultation et ombres |
| Sol (la Terre) | masquable pour voir les étoiles sous l'horizon |
| Pollution lumineuse | échelle de Bortle 1→9, **plus** la lumière de la Lune (phase, hauteur, distance angulaire, modèle Krisciunas & Schaefer), le crépuscule et le jour |
| Station spatiale, satellites | TLE CelesTrak (SGP4), ombre de la Terre |
| Avions (temps réel) | trafic aérien ADS-B dans un rayon de ≈ 220 km, relevé toutes les 15 s et extrapolé entre deux relevés ; point orange fixe, indicatif, altitude et distance pour les 25 plus proches ; en touchant un avion : type, immatriculation, altitude, vitesse, cap. Montrés seulement à l'heure réelle (à 5 min près). Aussi à la voix : « affiche les avions ». Un message indique le nombre d'avions reçus, ou pourquoi aucune source ne répond. |
| Galaxies, nébuleuses, amas | vraies photographies (674 images de la collection Stellarium, placées par leurs 4 coins sur le ciel et téléchargées seulement quand l'objet devient assez grand à l'écran), dessin procédural en secours ; les photos isolées sont arrondies et fondues sur les bords, et les toucher affiche leur nom (IC, Sharpless, Barnard… ; noms usuels via OpenNGC) ; un bouton pour les objets, un autre pour leurs noms |

Autres fonctions :
- **Fondus** : chaque élément apparaît ou disparaît en 2 secondes.
- **Écart des yeux** : le réglage correspond à l'écart réel des yeux (≈ 60–64 mm) ; l'écart des deux images est corrigé d'après une mesure faite sur Samsung S23 dans un casque (il fallait auparavant régler 46 mm pour obtenir l'équivalent de 60 mm). Un ancien réglage inférieur à 52 mm est converti automatiquement.
- **Casque et téléphone en portrait** : au lancement en mode casque, l'application passe en plein écran et demande le paysage. Si l'écran reste en portrait (rotation automatique coupée, verrouillage refusé, ou suivi par la caméra ARCore démarré téléphone vertical), l'image stéréo est dessinée tournée d'un quart de tour, directement dans le rendu 3D (textes compris), et l'orientation de la tête est calculée dans ce repère tourné (capteurs, boussole et caméra). Le sens est choisi d'après la gravité, selon le côté où le téléphone est couché dans le casque.
- **Mode 2D** (écran de téléphone ou ordinateur) : le pointeur est la souris (ou le doigt) ; glisser pour déplacer le ciel (un geste rapide le lance : il continue sur son élan en ralentissant), molette ou pincement pour zoomer (le zoom se fait autour des doigts ou de la souris, et déplacer les deux doigts fait glisser le ciel en même temps), cliquer/toucher un astre pour l'identifier. Une barre de boutons en bas à gauche ouvre des menus : **Temps** (panneau compact posé en bas de l'écran, sur les boutons, pour garder le ciel dégagé : date à toucher pour la saisir, unité au choix — année, mois, semaine, jour, heure, minute, seconde — avec − / + qui se répètent en accélérant si on les garde appuyés, Maintenant · Nuit · Coucher · Lever sur une ligne, vitesse), **Lieu** (ma position, recherche de ville, carte OpenStreetMap), **Lune** (sites d'alunissage Apollo, Luna, Chang'e, Chandrayaan…), **Affichage**, **Chercher**. Le bouton ☰ (en haut à gauche, loin de la caméra frontale) ouvre le menu général : Lune, manuel ou capteurs, casque VR, plein écran, voix, dialogue avec l'équipage lunaire (la clé Claude n'apparaît que s'il est coché) et accès à l'écran d'accueil. Toucher le ciel à côté d'un menu le ferme ; l'horloge affiche les secondes, avec un petit bouton ⏸ / ▶ à côté du bouton Temps. Après une recherche, l'objet reste au centre (la vue compense la rotation du ciel) même si l'on zoome ensuite. Les tracés, dessins et noms des constellations s'estompent entre les zooms ×20 et ×40. Sans le sol, les astres sous l'horizon restent visibles. Au lancement en 2D, pas de plein écran forcé ni de message d'aide.
- **Curseurs** (bouton 🎚 en bas) : de fines poignées sur les bords de l'écran (gauche, droit, haut, bas — chaque bord reçoit le paramètre de son choix). Pendant qu'on fait glisser une poignée, tout disparaît sauf le ciel, la date, l'heure et la valeur réglée, pour voir l'effet sur tout l'écran. Paramètres : nombre d'étoiles (en continu, de 1 à toutes), heure dans la nuit (du coucher − 30 min au lever + 30 min), jour du mois (même heure), mois (parcourt l'année jour par jour, même heure), année (même jour, même mois, même heure ; bornes réglables, négatives possibles) — pour ces curseurs de temps le sol reste immobile et le ciel tourne autour des pôles, sauf si un objet recherché est verrouillé —, transparence du sol et du relief, pollution lumineuse, diamètre des étoiles, taille des noms, magnitude limite des étoiles nommées, zoom.
- **Luminosité en zoomant** : galaxies, nébuleuses et amas (photos et dessins) deviennent plus lumineux quand on zoome dessus (jusqu'à ×3,5), surtout leurs parties faibles.
- **Réglages d'affichage** : luminosité des photos (nébuleuses, amas, galaxies ; ×0,2 à ×4, aussi en curseur), diamètre apparent des étoiles et planètes (×0,7 par défaut, de ×0,3 à ×2), taille des noms des astres, opacité du sol et du relief (le relief à l'horizon s'affiche ou non indépendamment du sol ; la même transparence s'applique aux deux ; en dessous de 60 % les astres sous l'horizon restent visibles). Les dates s'affichent au format 25/12/2026.
- **Précision aux très forts zooms** : les positions de la Lune et des tuiles LROC sont calculées en double précision, ce qui supprime le tremblement de l'image au zoom maximal.
- **Même échelle en portrait et en paysage** (2D) : le champ est proportionnel à la hauteur de l'écran, donc la distance entre deux étoiles à l'écran ne change pas quand on tourne le téléphone.
- **Zoom 100 % = taille réelle** (2D) : l'écart angulaire entre les étoiles est celui du vrai ciel pour un téléphone tenu à ~30 cm de l'œil, ou un écran de PC / tablette Windows à ~50 cm (taille physique du pixel estimée : 0,159 mm sur téléphone, 0,265 mm sur PC). Le cran d'arrêt du zoom est à ce 100 %, et le zoom monte jusqu'à 15 000 000 % de cette taille réelle.
- **Grands écrans** : en 2D, les textes du HUD (nom de l'objet, messages, flèche) gardent à peu près la même taille en pixels que sur un téléphone, quels que soient la taille de la fenêtre et le réglage « Champ de vision ».
- **Paysage** (téléphone) : boutons, date, heure et lieu sur une seule ligne en bas ; les messages (phrase entendue, réponses) s'affichent au-dessus.
- **Plein écran** (menu ☰) : en 2D, sans la barre du navigateur ; redemandé au prochain toucher s'il a été perdu (écran éteint). L'application installée sur l'écran d'accueil est toujours en plein écran.
- **Commandes vocales** : l'écoute reprend d'elle-même quand l'écran est rallumé ou que l'on revient sur la page.
- **Dates** : toucher la date dans le panneau Temps ouvre des champs jour / mois / année / heure ; les années peuvent être négatives (bouton ±, numérotation astronomique : l'an 0 = 1 av. J.-C., −500 = 501 av. J.-C. ; calendrier grégorien prolongé).
- **Précession des équinoxes** : la grille équatoriale est celle de la date (précession et nutation) ; son pôle se déplace parmi les étoiles (≈ 48° de la Polaire vers −12 000, près de Véga).
- **Objet verrouillé** (« verrouille Saturne », « verrouille l'objet pointé », ou double toucher / double-clic sur l'objet) : l'objet glisse jusqu'au centre de l'écran (au double toucher, il reste là où il est sur l'écran) et y reste quand on zoome et quand le temps passe, même si l'on était en mode capteurs (on passe alors en mode manuel ; le mode d'avant revient au déverrouillage). Le zoom ne change pas. L'objet verrouillé est forcément visible (une étoile hors des étoiles affichées reçoit un repère lumineux) et très lumineux (photo ou dessin d'une nébuleuse, quel que soit le réglage de luminosité). On peut encore le déplacer en le faisant glisser. Tant qu'un objet est verrouillé (ou zoomé), le sol et le relief sont retirés. Déverrouillage : double toucher sur le ciel vide (un double toucher sur un autre objet verrouille celui-ci), ou « déverrouille », « arrête le verrouillage »… Un simple toucher ne fait que désigner un objet. Quand on touche un avion, son propre nom est masqué pour ne pas se superposer à l'étiquette.
- **Barre du bas** : le bouton ✋ Manuel / 📱 Capteurs bascule entre la vue aux doigts (ou à la souris) et la vue qui suit les mouvements du téléphone ; la Lune (sites, station, jeep) est dans le menu ☰. Le champ de la clé API Claude n'apparaît dans le menu que si « Réponses de l'équipage » est cochée. Sans vrais capteurs (PC), le pointeur central n'est pas affiché.
- **Changements de date** (Maintenant, Nuit, Lever, Coucher) : un écart de moins de 4 heures est parcouru en 1 à 2 secondes, en douceur ; au-delà, on y va directement, sans faire tourner le ciel.
- **Lieu** : tapez le lieu désiré (ville, adresse, lieu-dit, recherche OpenStreetMap pendant la frappe) ou directement des coordonnées « 43.6, 1.44 » ; aussi sur l'écran de lancement.
- **Grilles graduées** : la grille équatoriale est graduée en heures (ascension droite) et en degrés (déclinaison), la grille azimutale en degrés avec les points cardinaux. En zoomant, des sous-graduations apparaissent en fondu (30 min, 10 min… jusqu'à la seconde ; 5°, 1°, 10′… jusqu'à la seconde d'arc), avec leurs valeurs écrites près du centre de la vue.
- **Soir, nuit, lever / coucher du Soleil** (boutons, menu du casque « 🌙 Nuit » ou voix : « montre-moi le ciel ce soir », « la nuit », « coucher du soleil ») : le menu s'efface et l'on y va progressivement, en voyant le ciel tourner et la lumière baisser.
- **Temps** : pause, accélérer ou remonter le temps jusqu'à 1000 ans/s, ±1 h, +1 j, « Maintenant ». À partir d'un jour par seconde, le ciel reste figé sur les étoiles lointaines et l'on voit les planètes, le Soleil et la Lune se déplacer devant elles (ciel nocturne forcé). Sur des milliers d'années, les étoiles proches bougent selon leur vrai mouvement dans l'espace (vitesses du catalogue HYG) : les lignes des constellations se déforment (les dessins restent fixes) et l'éclat change quand une étoile s'approche ou s'éloigne.
- **Relief** (activé / désactivé) : les étoiles proches se détachent du fond selon leurs vraies distances (vision stéréo).
- **Étoiles à l'écran** : un curseur limite le nombre d'étoiles dessinées (50, 100, 200… ou toutes ; 200 par défaut, sur Terre comme sur la Lune) : seules les plus brillantes du champ restent, ce qui rend les constellations plus lisibles. Aussi à la voix : « seulement 200 étoiles », « plus d'étoiles ».
- **Noms cliquables** (mode 2D) : cliquer sur le nom d'une galaxie, d'une nébuleuse ou d'une étoile la sélectionne, même quand l'objet lui-même se distingue mal.
- **Satellites et avions selon la date** : les orbites des satellites ne valent que pour quelques semaines ; ils sont masqués à plus d'un mois de la date actuelle, et quand le temps défile plus de 10 fois trop vite (sinon ils sautent d'un bout à l'autre du ciel entre deux images). Les avions ne sont montrés qu'à l'heure actuelle. Dans ▸ Affichage, une ligne sous chaque case dit ce qu'il en est (nombre reçu, source, ou raison du masquage).
- **Zoom** : en 2D, on peut aussi dézoomer en dessous de 100 % (champ jusqu'à 150°), avec un petit arrêt en passant 100 % ; le pourcentage de zoom s'affiche en bas à droite. Molette et pincement restent actifs sur un objet recherché (la vue continue de le suivre). Jusqu'à ×4000 — on voit les satellites de Jupiter, les anneaux de Saturne, les cratères de la Lune (carte de normales).
- **Lune en très haute résolution** : en zoomant sur la Lune, des images de la sonde LRO se chargent par tuiles (mosaïque rapide de la face visible, mosaïque WAC globale près des bords, puis images NAC de la caméra haute résolution), des plus grossières aux plus fines, en commençant par le centre de la vue. Leur luminosité est étirée pour correspondre à la Lune vue à l'œil. Un sablier avec barre de progression indique le chargement en cours. Seules les tuiles réellement visibles sont demandées (1024 × 1024 pixels, et 2048 × 2048 pour les images NAC des forts zooms afin d'en demander quatre fois moins, à la résolution de l'écran), une fois le zoom arrivé, en commençant par celle du centre de l'écran (2 tuiles NAC à la fois, jusqu'à 2 minutes chacune) ; celles qui sortent de la vue sont annulées. Le zoom monte jusqu'à 15 000 000 % ; la finesse des tuiles est plafonnée à ≈ 1,3 m par pixel (résolution typique des images NAC), donc au-delà les tuiles grandissent à l'écran et il en faut moins. En 2D, à partir de ×4, la vue compense la rotation du ciel comme une monture motorisée de télescope (et suit la Lune ou la planète au centre) : l'objet ne file plus hors de l'écran. Dès que la Lune dépasse la taille de l'écran, elle est montrée entièrement éclairée (photo LROC), même à la nouvelle lune. Les images LROC sont calculées à la demande par le serveur de la NASA/ASU : la première tuile peut prendre une à quelques secondes, les tuiles NAC jusqu'à une minute.
- **Recherche** (« cherche la Lune », menu Chercher) : avec les capteurs, une flèche indique l'objet et reste jusqu'à « fin de recherche », « arrête de rechercher »… ; sans capteurs, la vue tourne jusqu'à l'objet et le verrouille au centre. Le nom peut être incomplet (« nébuleuse tête de cheval »). Les objets connus par leurs photos (IC 434 Tête de Cheval, Sharpless, Barnard…) et quelques noms usuels (nébuleuses de la Rosette, du Cœur, de l'Âme, de l'Amérique du Nord, du Pélican) sont aussi cherchables.
- **Ciel de jour zoomé** : en grossissant, le fond de ciel s'assombrit vite, comme dans l'oculaire d'une lunette, et les étoiles brillantes réapparaissent. La liste « À voir » propose la Lune, le système Jupiter, Saturne, la galaxie d'Andromède, l'anneau de la Lyre, etc. ; le bouton « Annuler la recherche » est en haut et le bouton touché change de couleur.

### 2. Sur la Lune
- Le même ciel (sans atmosphère : étoiles visibles en plein jour), avec la **Terre** (phases, lumières des villes la nuit) et le Soleil.
- Sol lunaire procédural inspiré des photos Apollo : cratères anciens adoucis et quelques cratères jeunes, micro-relief grumeleux, ombre de votre cosmonaute (scaphandre, casque, sac dorsal, jambes qui bougent quand vous marchez, assis dans la jeep), éclat « d'opposition » du régolithe (sol plus clair dos au Soleil), roches anguleuses à demi enfouies (brèches claires à fragments, basaltes sombres vésiculés, micro-cratères, poussière sur le dessus) (plus nombreuses autour des cratères jeunes), courbure de la Lune, ombres dures.
- Une **base lunaire habitable** (24 × 8 m, toit recouvert de régolithe contre les radiations) dans laquelle on entre à pied : **sas** à deux portes coulissantes automatiques et scaphandres suspendus, **pièce de vie** (cuisine, table, canapé face à un écran montrant la Terre, culture hydroponique, vélo d'exercice), **deux chambres** (lits, bureaux, casiers, posters), **laboratoire** (paillasses, boîte à gants, microscope, plateaux d'échantillons, carottes de forage, écrans). Deux membres d'équipage animés vous suivent du regard et vous saluent. Murs et meubles ont des collisions, le Soleil entre par les fenêtres. Panneaux solaires qui suivent le Soleil, antenne. Menu, barre d'outils ou voix (« entre dans la station ») pour y aller directement.
- **Suivi par la caméra (Android avec ARCore, option du casque)** : la caméra arrière du téléphone, qui dépasse du casque, et ses capteurs donnent la position réelle de la tête : on se déplace et on s'accroupit vraiment dans la pièce (le calcul est fait par ARCore). La marche sur place reste possible pour aller plus loin.
- **S'accroupir** : en vous baissant, la hauteur des yeux suit votre mouvement (accélération verticale ramenée dans le repère du monde grâce au gyroscope ; seuls les mouvements complets et cohérents sont pris en compte, ce qui évite la dérive) et, en regardant le sol, l'image se grossit comme lorsqu'on s'approche (touche C au clavier).
- **Marche** : marchez sur place, le téléphone détecte vos pas (accélération verticale, seuil adapté au bruit mesuré, recalage automatique à l'arrêt) et vous avancez dans la direction du regard d'exactement une foulée (0,72 m) par pas, à la cadence de vos pas. Sans pas, vous restez immobile. Chaque pas laisse une **empreinte de botte**. Le nombre de pas détectés s'affiche dans le menu ▸ 👓 Casque.
- **Jeep** : modèle détaillé du Lunar Roving Vehicle d'Apollo 15-17 (dimensions réelles, pneus en maille d'acier à chevrons de titane, garde-boue en fibre de verre, châssis en aluminium à plancher nervuré, couvertures thermiques et isolant doré, console à cadrans, sièges à sangles, antenne parabolique toujours tournée vers la Terre, caméra de télévision, porte-outils). Regardez-la et fixez « Monter dans la jeep ». Un pavé tactile translucide est fixé devant vous, juste sous l'horizon (on voit la route au-dessus) : placez le pointeur dessus — haut = avancer, bas = reculer, gauche/droite = tourner. Les roues laissent des **traces**.
- **Le temps passe** : un jour lunaire dure 29,5 jours terrestres, et à vitesse réelle les ombres ne bougent presque pas. À l'arrivée, le temps est donc accéléré (1 h par seconde par défaut : les ombres des cailloux s'allongent, la nuit lunaire arrive en quelques minutes). Menu Lune : temps réel, 10 min/s, 1 h/s, 6 h/s, 1 j/s, ou « 🌑 Nuit lunaire ».
- **Parler à l'équipage (Claude)** : Malik (ingénieur) et Léa (géologue) répondent grâce à Claude, l'IA d'Anthropic. Ajoutez votre clé API (menu ☰ ou écran de lancement ; elle reste sur l'appareil et n'est envoyée qu'à api.anthropic.com, usage facturé par Anthropic). Dans le casque, approchez-vous d'eux et parlez, ou commencez par « Malik, … » / « Léa, … » ; en 2D, menu Lune ▸ Parler à l'équipage. Ils connaissent la situation (site, date, hauteur du Soleil et de la Terre, intérieur ou extérieur) et répondent à voix haute, chacun avec sa voix.
- Sites : Mer de la Tranquillité (Apollo 11), Copernic, Mer des Pluies, pôle Sud (Terre rasant l'horizon).

## Commandes vocales
Un petit interprète local (sans service externe) comprend des formulations variées : il repère l'objet, l'élément d'affichage, les nombres et les durées, puis compare la phrase à quelques centaines d'exemples d'ordres. Activées par défaut (Chrome Android, Safari iOS, connexion Internet nécessaire ; le micro est demandé au lancement). Exemples :
« indique-moi la direction de Jupiter », « zoom sur Jupiter et ses lunes », « zoom sur Saturne », « montre-moi la galaxie du Tourbillon », « où est Bételgeuse », « montre M31 », « affiche les constellations », « cache la grille », « affiche les dessins », « accélère le temps », « pause », « avance de 3 heures », « maintenant », « pollution 7 », « zoom fois 10 », « dézoome », « va sur la Lune », « monte dans la jeep », « retour à la station », « entre dans la station », « aide ». La phrase reconnue et la réponse s'affichent sous le pointeur (lecture à voix haute désactivée par défaut : « Réponses parlées », ou dire « parle » / « tais-toi »). « C'est quoi ? » donne le nom et les caractéristiques de l'objet visé.
Ordres reconnus directement : « zoom à 100 % » (100 % = taille réelle ; « zoom fois 10 » = 1 000 %), « change de lieu pour Toulouse », « va à Lyon », « place-toi où je suis » (géolocalisation), « va à 2 heures du matin », « mets 22 h 30 », « à minuit », « transparence du sol à 2 % » ou « opacité du sol à 50 % ». Les villes de la liste sont trouvées sans réseau, les autres via OpenStreetMap.
Navigation à la voix : « cherche X » (flèche avec les capteurs, verrouillage sans capteurs), « fin de recherche » ; « verrouille X » ou « verrouille l'objet pointé », « déverrouille » ; « zoom sur Mars » (verrouille puis zoome jusqu'à ce que l'objet occupe l'écran ; au déverrouillage, retour au zoom d'avant), « zoom sur l'objet pointé », « zoom sur l'objet verrouillé ». « Saturne » cadre la planète seule ; « système Saturne » ou « Saturne avec ses satellites » cadre la planète et ses lunes (de même pour Jupiter, Mars…). « Zoom » ou « dézoome » seuls : un pas fixe (×2 par défaut, réglable dans ▸ Affichage) — le centre de l'écran reste en place, ou, sur ordinateur, la zone sous la souris ; « zoom 100 % » : taille réelle. « Mode capteurs » / « mode manuel » ; « désactive le relief » / « active le relief » (relief à l'horizon). « Zoom sur la station spatiale » (ISS, Tiangong, Hubble) marche même si la case ISS ou Satellites est décochée ; s'il est sous l'horizon, l'application le dit.
En casque, l'objet verrouillé reste au centre de la vue malgré les mouvements de la tête, jusqu'au déverrouillage.

## Utilisation dans le casque
- **Identification** : quand le pointeur passe près d'une étoile connue, d'une planète, d'un objet du ciel profond ou d'un satellite, quatre petits traits l'encadrent et son nom s'affiche ; en option, ses caractéristiques (magnitude, distance, type, taille, phase…).
- **Pointeur** : distance réglable (0,6 m à l'infini) dans le menu ▸ 👓 Casque ; sur la Lune, il se place à la distance de ce qu'il vise (sol, rocher, station, jeep), et à l'infini sur le ciel ; la flèche de recherche est une petite flèche placée juste à côté du pointeur.
- **Pointeur** : le réticule au centre de la vue. Fixez un bouton ~1,4 s (réglable) pour l'activer, ou touchez l'écran / appuyez sur un bouton de la manette Bluetooth.
- **Menu** : baissez les yeux sous l'horizon (sur la Lune : fixez le bouton « ☰ Menu » qui apparaît quand on regarde le sol).
- **Orientation** : la caméra (ARCore) ou le gyroscope donnent la fluidité ; quand la caméra décroche (regard vers le zénith, plafond uni, saut brusque), le gyroscope prend le relais et l'inclinaison est recalée sur la gravité. La boussole recale en permanence le nord, quelle que soit la position du téléphone (même tête levée). « Caler le nord devant moi » si la boussole est perturbée.
- **Quitter le casque** : bouton « 📱 Quitter le casque » du menu pour revenir à l'écran 2D.
- Manette Bluetooth : le stick sert à marcher ou conduire.

Sur ordinateur : glisser la souris (ou flèches) pour regarder, Z/Q/S/D (ou W/A/S/D) pour marcher ou conduire, clic pour valider, Échap pour revenir au menu.

## Installation / lancement

```bash
npm install
npm run dev        # serveur de développement
npm run build      # version statique dans dist/
```

Les capteurs d'orientation du téléphone exigent **HTTPS**. Le plus simple : GitHub Pages (workflow fourni dans `.github/workflows/pages.yml`, à activer dans *Settings → Pages → Source : GitHub Actions* ; il se déclenche à chaque push sur `main`). Ouvrez ensuite l'URL dans Chrome (Android) ou Safari (iOS), appuyez sur **Lancer** puis placez le téléphone dans le casque.

## Organisation du code

```
src/
  main.js            menu de lancement
  app.js             scènes, rendu stéréo (ciel / monde / HUD), zoom, recherche
  astro.js           repères Terre & Lune, positions des astres (astronomy-engine)
  sky/               étoiles, constellations, dessins, étiquettes, grilles, Voie lactée,
                     ciel profond, planètes, satellites, atmosphère/pollution, sol terrestre
  vr/                capteurs de tête, panneau à fixation, menu VR, pointeur et flèche
  moon/              terrain, matériaux (régolithe, empreintes, traces), rochers, station, jeep, podomètre, monde
scripts/build_data.py  génération des données compactes de public/data
```

## Licence

Logiciel libre, sous **licence MIT** — vous pouvez l'utiliser, le copier, le modifier et le partager, y compris à titre commercial. S'y ajoute la **BAL 1.0, Bonne Action License**, qui n'est pas une contrainte juridique mais un vœu sur l'honneur : en échange, une seule chose vous est demandée, sur l'honneur : faire une bonne action chaque jour. Aider un voisin, sourire à un inconnu, ramasser un papier… c'est vous qui voyez.

Copyright (c) 2026 Cyrille Gindre / CGExcel. Texte complet dans [LICENSE](LICENSE).

## Données de tiers
Elles gardent leur propre licence (détail dans [LICENSE](LICENSE)) :
- Positions précises des objets du ciel profond et noms usuels des photos : [OpenNGC](https://github.com/mattiaverga/OpenNGC) (Mattia Verga) — CC BY-SA 4.0.
- Photos de galaxies et nébuleuses : collection « nebulae/default » de [Stellarium](https://github.com/Stellarium/stellarium/tree/master/nebulae/default) (Adam Block / Mount Lemmon SkyCenter, ESO, NASA/ESA Hubble, DSS, SDSS, nombreux astrophotographes) ; elles ne sont pas copiées dans ce dépôt mais chargées depuis celui de Stellarium, et le crédit de chaque image s'affiche avec les caractéristiques de l'objet.
- Étoiles : [HYG Database v4.1](https://codeberg.org/astronexus/hyg) — CC BY-SA 4.0.
- Constellations et textures planétaires : [Stellarium](https://stellarium.org) — GPL ; dessins des constellations de Johan Meuris — Licence Art Libre.
- Voie lactée, objets Messier : [d3-celestial](https://github.com/ofrohn/d3-celestial) — BSD-3.
- Terre : textures des exemples three.js (NASA).
- Avions : positions ADS-B en temps réel. Les sites ouverts ([adsb.lol](https://adsb.lol) (ODbL), [adsb.fi](https://adsb.fi), [OpenSky Network](https://opensky-network.org)) répondent, mais n'autorisent pas une page web à lire leurs données (en-tête CORS absent). Deux solutions, à régler dans ▸ Affichage, sous la case Avions :
  - **Relais personnel gratuit** (recommandé) : sur [dash.cloudflare.com](https://dash.cloudflare.com) (compte gratuit), Workers & Pages ▸ Créer ▸ Worker « Hello World » ▸ Déployer, puis « Modifier le code » : remplacer le contenu par celui de [`tools/relais-avions-worker.js`](tools/relais-avions-worker.js), Déployer. Copier l'adresse `https://….workers.dev` dans Sideris. Le relais interroge adsb.lol (puis adsb.fi) à la place du navigateur ; l'offre gratuite permet 100 000 requêtes par jour (un relevé toutes les 15 s = 5 760 par jour).
  - **Clé [airplanes.live](https://airplanes.live)** : ce service autorise les pages web quand une clé est fournie.
- Calculs : [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT), [satellite.js](https://github.com/shashwatak/satellite-js) (MIT), éléments orbitaux [CelesTrak](https://celestrak.org).
