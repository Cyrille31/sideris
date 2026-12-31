// Balades sidérales : visites guidées et racontées du ciel. À chaque étape, la vue va sur une
// constellation, une étoile ou un objet, le cadre, et le texte s'affiche (et peut être lu à voix haute).
import * as A from 'astronomy-engine';
import { Apollo8 } from '../sky/ship.js';
import { BlackHole } from '../sky/blackhole.js';
import { LocalGroup, KM, AU, PC } from '../sky/localgroup.js';
import { Voyage, MONTH, T_END } from '../sky/voyage.js';
import { bodyOrientation } from '../astro.js';
import { state, setState } from '../state.js';
import { Narrator, bestVoice } from './narrator.js';

import { SEASONS } from './seasons.js';
import { DEEPSKY } from './deepsky.js';
import { radecToLocal } from '../astro.js';
import { NEBTOUR } from './nebtour.js';
import { MOONTOURS } from './moontours.js';
import { SkyGuide } from '../sky/guide.js';

// step : { t: nom de l'objet, k: 'const' | 'star' | 'dso' | 'body', z: zoom en % (sinon cadrage auto), text }
export const TOURS = [
  ...SEASONS,
  ...DEEPSKY,
  NEBTOUR,
  ...MOONTOURS,
  {
    id: 'andromede', title: 'Andromède, Persée et le monstre marin', icon: '⛓',
    sub: 'Le grand mythe du ciel d\'automne : Cassiopée, Céphée, Andromède, Persée, Pégase…',
    steps: [
      { t: 'Cassiopée', k: 'const', text: 'Voici Cassiopée, reconnaissable à son grand W. Dans la légende grecque, c\'est la reine d\'Éthiopie. Elle se vantait d\'être plus belle que les Néréides, les nymphes de la mer. Offensé, Poséidon envoya un monstre marin ravager les côtes du royaume.' },
      { t: 'Céphée', k: 'const', text: 'Juste à côté, Céphée, le roi, son époux : ses étoiles dessinent une petite maison au toit pointu. Pour sauver son peuple, un oracle lui ordonna de livrer sa fille, Andromède, au monstre.' },
      { t: 'Andromède', k: 'const', text: 'Andromède fut enchaînée à un rocher face à la mer. Dans le ciel, elle forme deux longues chaînes d\'étoiles qui partent d\'un coin du grand carré de Pégase.' },
      { t: 'M31', k: 'dso', text: 'Dans Andromède se cache la galaxie d\'Andromède, M31 : une immense spirale de plusieurs centaines de milliards d\'étoiles, à 2,5 millions d\'années-lumière. C\'est l\'objet le plus lointain visible à l\'œil nu, une petite tache floue par une nuit bien noire.' },
      { t: 'Baleine', k: 'const', text: 'Le monstre marin, Cétus, c\'est la Baleine : une grande constellation peu brillante, plus bas dans le ciel. Elle abrite Mira, « la merveilleuse », une étoile géante dont l\'éclat varie beaucoup en une dizaine de mois.' },
      { t: 'Persée', k: 'const', text: 'Le héros Persée revenait de son combat contre la Gorgone Méduse, dont le regard changeait les êtres en pierre. Il aperçut Andromède, brandit la tête de Méduse vers le monstre et le pétrifia. Puis il épousa Andromède.' },
      { t: 'Algol', k: 'star', z: 300, text: 'L\'étoile Algol, « la tête du démon » en arabe, représente l\'œil de Méduse. Tous les 2 jours et 21 heures, elle faiblit pendant quelques heures : une étoile compagne passe devant elle. Les anciens la disaient « clignante ».' },
      { t: 'Pégase', k: 'const', text: 'Pégase, le cheval ailé né du sang de Méduse, complète le tableau ; son grand carré est le repère du ciel d\'automne. Quant à Cassiopée, Poséidon la plaça près du pôle pour la punir : elle passe une partie de la nuit la tête en bas.' },
    ],
  },
  {
    id: 'ourses', title: 'Les deux Ourses et l\'étoile Polaire', icon: '🐻',
    sub: 'Callisto et Arcas, la Polaire, Mizar et Alcor, le Dragon, Arcturus',
    steps: [
      { t: 'Grande Ourse', k: 'const', text: 'La Grande Ourse, avec sa célèbre casserole de sept étoiles. Pour les Grecs, c\'était Callisto, une nymphe chasseresse, compagne d\'Artémis, aimée de Zeus. Héra, jalouse, la changea en ourse.' },
      { t: 'Petite Ourse', k: 'const', text: 'Des années plus tard, son fils Arcas, devenu chasseur, rencontra l\'ourse sans la reconnaître et faillit la tuer. Zeus arrêta son geste et les plaça tous deux dans le ciel : l\'ourse et son petit, la Petite Ourse.' },
      { t: 'Polaris', k: 'star', z: 150, text: 'Au bout de la queue de la Petite Ourse brille l\'étoile Polaire, presque exactement au-dessus du pôle Nord : tout le ciel semble tourner autour d\'elle. Pour la trouver, prolongez environ cinq fois l\'écart entre les deux étoiles du bord de la casserole.' },
      { t: 'Mizar', k: 'star', z: 800, text: 'Au milieu du manche de la casserole, Mizar a une petite voisine, Alcor. On raconte que les Arabes s\'en servaient pour éprouver la vue des guerriers : une bonne vue sépare les deux étoiles.' },
      { t: 'Dragon', k: 'const', text: 'Entre les deux Ourses serpente le Dragon : Ladon, le gardien des pommes d\'or du jardin des Hespérides, vaincu par Héraclès. Il y a 4 700 ans, son étoile Thuban était l\'étoile polaire, à l\'époque des pyramides d\'Égypte.' },
      { t: 'Bouvier', k: 'const', text: 'En suivant la courbe du manche, on arrive à Arcturus, l\'étoile orangée du Bouvier : son nom veut dire « le gardien de l\'ourse ». Héra obtint que les deux Ourses ne se baignent jamais dans l\'océan : vues de France, elles ne se couchent jamais.' },
    ],
  },
  {
    id: 'orion', title: 'Orion le chasseur et le ciel d\'hiver', icon: '🏹',
    sub: 'Orion, sa nébuleuse, Sirius, le Taureau, les Pléiades et le Scorpion',
    steps: [
      { t: 'Orion', k: 'const', text: 'Voici Orion, le géant chasseur, fils de Poséidon, avec ses trois étoiles alignées : la ceinture. Il se vantait de pouvoir tuer tous les animaux de la Terre.' },
      { t: 'Betelgeuse', k: 'star', z: 300, text: 'À son épaule, Bételgeuse, une supergéante rouge : placée à la place du Soleil, elle engloutirait la Terre et Mars. En fin de vie, elle explosera un jour en supernova. À l\'opposé, à son pied, Rigel est une supergéante bleue.' },
      { t: 'M42', k: 'dso', text: 'Sous la ceinture pend l\'épée d\'Orion, avec la grande nébuleuse d\'Orion : un nuage de gaz à 1 350 années-lumière où naissent des étoiles. Une simple paire de jumelles la montre.' },
      { t: 'Grand Chien', k: 'const', text: 'Le chasseur est suivi de ses chiens. Dans le Grand Chien brille Sirius, l\'étoile la plus brillante de la nuit, à 8,6 années-lumière seulement. Chez les Égyptiens, son retour à l\'aube annonçait la crue du Nil.' },
      { t: 'Taureau', k: 'const', text: 'Face à Orion charge le Taureau : Zeus lui-même, changé en taureau blanc pour enlever la princesse Europe. Son œil rouge est l\'étoile Aldébaran.' },
      { t: 'M45', k: 'dso', text: 'Sur le dos du Taureau, les Pléiades : les sept filles d\'Atlas, poursuivies par Orion, que Zeus changea en colombes puis en étoiles. C\'est un amas de jeunes étoiles bleues ; à l\'œil nu, on en compte six ou sept.' },
      { t: 'Scorpion', k: 'const', text: 'Pour punir l\'orgueil d\'Orion, la déesse de la Terre envoya un scorpion qui le piqua au talon. Zeus les plaça aux deux bouts du ciel : quand le Scorpion se lève à l\'est, Orion se couche à l\'ouest. On ne les voit jamais ensemble.' },
    ],
  },
  {
    id: 'ete', title: 'Le triangle d\'été et la rivière d\'argent', icon: '🌌',
    sub: 'Véga, Deneb, Altaïr : Orphée, le cygne de Zeus, et la Tisserande et le Bouvier',
    steps: [
      { t: 'Lyre', k: 'const', text: 'Voici la Lyre, l\'instrument d\'Orphée, dont la musique charmait les bêtes et même les pierres. Il descendit aux Enfers chercher son épouse Eurydice, mais se retourna trop tôt et la perdit pour toujours.' },
      { t: 'Vega', k: 'star', z: 300, text: 'Véga, l\'étoile de la Lyre, est à 25 années-lumière. Avec Deneb et Altaïr, elle forme le grand triangle d\'été. Dans 12 000 ans, à cause de la lente oscillation de l\'axe de la Terre, ce sera elle l\'étoile polaire.' },
      { t: 'M57', k: 'dso', text: 'Entre deux étoiles de la Lyre se cache l\'anneau de la Lyre, M57 : la bulle de gaz soufflée par une étoile en fin de vie. Notre Soleil finira ainsi, dans cinq milliards d\'années.' },
      { t: 'Cygne', k: 'const', text: 'Le Cygne vole le long de la Voie lactée, ses ailes en croix : c\'est la Croix du Nord. Pour certains Grecs, c\'est Zeus déguisé en cygne. Sa queue, Deneb, est une supergéante si lumineuse qu\'on la voit à plus de 2 000 années-lumière.' },
      { t: 'Albireo', k: 'star', z: 2500, text: 'À la tête du Cygne, Albireo : dans une petite lunette, elle se dédouble en une étoile dorée et une étoile bleue, l\'un des plus beaux contrastes de couleurs du ciel.' },
      { t: 'Aigle', k: 'const', text: 'L\'Aigle est l\'oiseau de Zeus, qui enleva le jeune Ganymède pour en faire l\'échanson des dieux. Son étoile Altaïr, à 17 années-lumière, tourne sur elle-même en neuf heures à peine, au point d\'en être aplatie.' },
      { t: 'Altair', k: 'star', z: 60, text: 'En Chine et au Japon, Véga est la Tisserande et Altaïr le Bouvier, deux amoureux séparés par la rivière d\'argent, la Voie lactée. Une seule nuit par an, le septième jour du septième mois, des pies forment un pont pour qu\'ils se retrouvent : c\'est la fête de Qixi, ou Tanabata.' },
    ],
  },
  {
    id: 'planetes', title: 'Les planètes du système solaire', icon: '🪐', dated: true, show: { ecliptic: true, planets: true, iss: false, satellites: false, starlink: false, aircraft: false },
    sub: 'La Lune, Mercure, Vénus, Mars, Jupiter et ses lunes, Saturne, Uranus, Neptune',
    steps: [
      { t: 'Lune', k: 'body', best: 'Moon', text: 'Commençons par la Lune, à 384 000 kilomètres. Elle tourne sur elle-même dans le même temps qu\'elle fait le tour de la Terre, 27 jours et un tiers : elle nous montre donc toujours la même face. Ses phases viennent de la part de sa moitié éclairée par le Soleil que nous voyons depuis la Terre.' },
      { t: 'Mercure', k: 'body', best: 'Mercury', text: 'Mercure, la plus proche du Soleil, en fait le tour en 88 jours. Dans notre ciel, elle ne s\'en éloigne jamais beaucoup : on ne la voit que bas sur l\'horizon, juste après le coucher du Soleil ou juste avant son lever. Les Romains lui ont donné le nom du messager des dieux, rapide comme elle. Au télescope, elle montre des phases, comme la Lune.' },
      { t: 'Vénus', k: 'body', best: 'Venus', text: 'Vénus est l\'astre le plus brillant après le Soleil et la Lune : c\'est l\'« étoile du berger », visible le soir ou le matin. Ses épais nuages renvoient la lumière du Soleil et emprisonnent sa chaleur : 465 degrés au sol, plus que sur Mercure. Elle porte le nom de la déesse romaine de l\'amour. Au télescope, on la voit en quartier ou en croissant : ces phases, observées par Galilée, ont montré qu\'elle tourne autour du Soleil.' },
      { t: 'Mars', k: 'body', best: 'Mars', text: 'Mars, la planète rouge, doit sa couleur à la rouille de ses poussières, de l\'oxyde de fer. Elle abrite Olympus Mons, le plus grand volcan connu du système solaire, haut d\'environ 22 kilomètres. Sa couleur de sang lui a valu le nom du dieu de la guerre, et ses deux petites lunes s\'appellent Phobos et Deimos : la peur et la terreur.' },
      { t: 'Jupiter', k: 'body', best: 'Jupiter', spot: true, text: 'Jupiter, la géante, pèse plus de deux fois toutes les autres planètes réunies. On voit ses bandes de nuages et la Grande Tache rouge, une tempête plus large que la Terre, observée depuis près de deux siècles. Jupiter tourne sur elle-même en moins de dix heures : c\'est la journée la plus courte du système solaire.' },
      { t: 'Système Jupiter', k: 'body', best: 'Jupiter', speed: 3600, rad: 10, follow: true, wait: 14, text: 'Reculons un peu, et accélérons le temps à une heure par seconde pour voir le ballet de ses quatre grandes lunes, découvertes par Galilée en 1610. Io, la plus proche, fait le tour de Jupiter en un jour et dix-huit heures, Europe en trois jours et demi, Ganymède en une semaine et Callisto en près de dix-sept jours. Tout ne tourne donc pas autour de la Terre !' },
      { t: 'Saturne', k: 'body', best: 'Saturn', text: 'Saturne et ses anneaux, faits de milliards de morceaux de glace, de la taille d\'un grain de poussière à celle d\'une maison. Ils s\'étendent sur plus de 270 000 kilomètres mais ne font souvent que quelques dizaines de mètres d\'épaisseur. Saturne est si peu dense qu\'elle flotterait sur l\'eau.' },
      { t: 'Saturne', k: 'body', best: 'Saturn', speed: 3600, rad: 9.5, radP: 6.8, follow: true, wait: 14, text: 'Reculons un peu, et accélérons le temps à une heure par seconde pour voir le ballet de ses lunes. Au plus près des anneaux, Mimas fait le tour de Saturne en 23 heures, et Encelade en un jour et neuf heures. Puis viennent Téthys, en près de deux jours, Dioné, en un peu moins de trois, et Rhéa, en quatre jours et demi. Titan, la plus grosse, passe bien plus loin : il lui faut seize jours.' },
      { t: 'Uranus', k: 'body', best: 'Uranus', text: 'Uranus fut la première planète découverte au télescope, par William Herschel en 1781 : les Anciens ne la connaissaient pas. Elle tourne couchée sur le côté, son axe presque dans le plan de son orbite, peut-être à la suite d\'une collision géante dans sa jeunesse.' },
      { t: 'Neptune', k: 'body', best: 'Neptune', text: 'Neptune, à 4,5 milliards de kilomètres, a été trouvée par le calcul avant d\'être vue. En 1846, le Français Urbain Le Verrier calcula sa position d\'après les perturbations de l\'orbite d\'Uranus ; l\'Allemand Johann Galle la trouva le soir même où il reçut sa lettre. On y mesure les vents les plus rapides du système solaire.' },
    ],
  },
  {
    id: 'zodiaque', title: 'Le tour du zodiaque', icon: '♈', show: { ecliptic: true },
    sub: 'Les treize constellations que traverse le Soleil, et leurs légendes',
    steps: [
      { t: 'Bélier', k: 'const', text: 'Le zodiaque est la bande du ciel où le Soleil, la Lune et les planètes semblent se déplacer ; la ligne de l\'écliptique, affichée pendant cette balade, en marque le milieu. Voici le Bélier, le bélier à la toison d\'or que Jason et les Argonautes partirent chercher. Il y a deux mille ans, le Soleil s\'y trouvait à l\'équinoxe de printemps.' },
      { t: 'Taureau', k: 'const', text: 'Le Taureau, avec Aldébaran, son œil rouge, et les Pléiades sur son épaule. Zeus prit la forme d\'un taureau blanc pour enlever la princesse Europe et l\'emmener jusqu\'en Crète.' },
      { t: 'Gémeaux', k: 'const', text: 'Les Gémeaux, Castor et Pollux, les frères d\'Hélène de Troie. Quand Castor, mortel, fut tué, Pollux, immortel, refusa de vivre sans lui. Zeus leur permit de rester ensemble, un jour sur l\'Olympe, un jour aux Enfers.' },
      { t: 'Cancer', k: 'const', text: 'Le Cancer, le crabe envoyé par Héra pour gêner Héraclès pendant son combat contre l\'Hydre ; le héros l\'écrasa du pied. Peu brillant, il abrite l\'amas de la Ruche, M44 : une tache floue faite de centaines d\'étoiles.' },
      { t: 'Lion', k: 'const', text: 'Le Lion de Némée, à la peau impénétrable, étouffé par Héraclès lors du premier de ses douze travaux. Sa crinière dessine un point d\'interrogation à l\'envers, terminé par Régulus, « le petit roi ».' },
      { t: 'Vierge', k: 'const', text: 'La Vierge, la plus grande constellation du zodiaque, souvent associée à Déméter, déesse des moissons, ou à sa fille Perséphone. Elle tient un épi de blé : c\'est son étoile Spica, « l\'épi ». Dans sa direction se trouve l\'amas de galaxies de la Vierge, plus d\'un millier de galaxies.' },
      { t: 'Balance', k: 'const', text: 'La Balance est le seul signe qui ne soit pas un être vivant. Ses étoiles formaient autrefois les pinces du Scorpion, comme le rappellent leurs noms arabes, Zubenelgenubi et Zubeneschamali : la pince du sud et la pince du nord.' },
      { t: 'Scorpion', k: 'const', text: 'Le Scorpion fut envoyé pour tuer Orion, le chasseur trop vantard. Les dieux les placèrent aux deux bouts du ciel : quand le Scorpion se lève, Orion se couche. Son cœur est Antarès, « la rivale de Mars », une supergéante rouge.' },
      { t: 'Ophiuchus', k: 'const', text: 'Entre le Scorpion et le Sagittaire, le Soleil traverse aussi Ophiuchus, le Serpentaire : le guérisseur Asclépios tenant un serpent. C\'est le treizième signe oublié de l\'astrologie ; le Soleil y passe environ 18 jours, de fin novembre à mi-décembre.' },
      { t: 'Sagittaire', k: 'const', text: 'Le Sagittaire, un centaure archer. Ses étoiles les plus brillantes dessinent une théière. Dans sa direction, à 26 000 années-lumière, se trouve le centre de notre Galaxie et son trou noir géant, Sagittarius A étoile.' },
      { t: 'Capricorne', k: 'const', text: 'Le Capricorne, une chèvre à queue de poisson : le dieu Pan, surpris par le monstre Typhon, sauta dans le Nil et sa moitié immergée devint poisson. Il y a deux mille ans, le Soleil y était au solstice d\'hiver, d\'où le nom du tropique du Capricorne.' },
      { t: 'Verseau', k: 'const', text: 'Le Verseau, l\'échanson Ganymède qui verse l\'eau de sa cruche. Il règne sur une région du ciel pleine de constellations aquatiques : Poissons, Baleine, Capricorne… Le flot de sa cruche coule jusqu\'à Fomalhaut, la bouche du Poisson austral.' },
      { t: 'Poissons', k: 'const', text: 'Les Poissons : Aphrodite et son fils Éros, changés en poissons pour fuir Typhon, et attachés par une corde pour ne pas se perdre. C\'est aujourd\'hui dans les Poissons que le Soleil se trouve à l\'équinoxe de printemps : avec la lente précession de l\'axe de la Terre, ce point glisse vers le Verseau, où il entrera vers l\'an 2600.' },
    ],
  },
  {
    // étapes à horaire : time (début), until (fin : la balade attend cet instant), speed (secondes par seconde)
    id: 'eclipse', title: 'L\'éclipse totale de 2026 à Saragosse', icon: '🌑', timed: true, place: { lat: 41.6488, lon: -0.8891, placeName: 'Saragosse' },
    sub: '12 août 2026 : d\'abord de loin (30 s par seconde), puis au plus près du Soleil (1 min par seconde)',
    show: { constLines: false, constNames: false, constArt: false, ground: true, planets: true, realSun: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false },
    steps: [
      { look: 'Sun', time: '2026-08-12T18:22:20Z', until: '2026-08-12T18:33:00Z', speed: 30, text: 'Saragosse, en Espagne, le soir du 12 août 2026. Tout près de l\'horizon, il ne reste du Soleil qu\'un croissant, qui s\'amenuise. Le ciel pourtant reste clair. Et soudain, la nuit tombe : c\'est la totalité. Puis la lumière revient, aussi brusquement.' },
      { zoom: 'Sun', wide: 2.7, time: '2026-08-12T18:16:00Z', until: '2026-08-12T18:28:45Z', speed: 60, text: 'Revivons-la, au plus près du Soleil. La Lune, invisible, grignote le disque : on ne voit que le croissant, de plus en plus fin.' },
      { zoom: 'Sun', wide: 4.2, time: '2026-08-12T18:28:45Z', until: '2026-08-12T18:30:24Z', speed: 3, text: 'La couronne solaire apparaît : une atmosphère de gaz à plus d\'un million de degrés, que l\'éclat du disque nous cache d\'habitude. Au bord de la Lune, ces petites flammes roses sont les protubérances, des nuages de gaz plus grands que la Terre.' },
      { zoom: 'Sun', wide: 2.7, time: '2026-08-12T18:30:24Z', until: '2026-08-12T18:40:00Z', speed: 60, text: 'À Saragosse, la totalité dure un peu moins d\'une minute et demie. Un premier éclat jaillit au bord de la Lune : c\'est l\'anneau de diamant. Le Soleil se couchera avant la fin de l\'éclipse.' },
    ],
  },
  {
    id: 'apollo8', title: 'Apollo 8 : le premier voyage vers la Lune', icon: '🚀', timed: true, ship: true,
    sub: 'Décembre 1968, vu de la fusée : devant vous, là où elle va ; derrière vous, d\'où elle vient',
    show: { constLines: false, constNames: false, constArt: false, planets: true, realSun: false, gridAz: false, gridEq: false, aurora: false, placeName: 'Apollo 8' },
    steps: [
      { view: 'front', time: '1968-12-21T14:20:00Z', until: '1968-12-21T14:55:00Z', speed: 60, text: '21 décembre 1968. Frank Borman, Jim Lovell et Bill Anders ont décollé de Floride il y a une heure et demie, au sommet d\'une fusée Saturn 5. Les voici en orbite, à 185 kilomètres au-dessus de la Terre. Devant vous, la direction du vol. Sous vous, la Terre défile.' },
      { view: 'front', time: '1968-12-21T15:41:00Z', until: '1968-12-21T16:00:00Z', speed: 40, text: 'Le troisième étage se rallume pendant cinq minutes. La vitesse passe de 28 000 à près de 39 000 kilomètres par heure. Pour la première fois, des êtres humains quittent l\'orbite de la Terre.' },
      { view: 'back', time: '1968-12-21T16:05:00Z', until: '1968-12-21T19:30:00Z', speed: 400, text: 'Retournez-vous : voici d\'où nous venons. La Terre rapetisse, et bientôt elle tient tout entière dans le regard. Personne ne l\'avait encore jamais vue ainsi de ses propres yeux.' },
      { view: 'front', time: '1968-12-21T19:30:00Z', until: '1968-12-24T03:00:00Z', speed: 5000, text: 'Devant, la Lune. Le voyage dure presque trois jours, moteurs éteints : accélérons le temps. La Terre retient le vaisseau, qui ralentit peu à peu, jusqu\'à moins de 4 000 kilomètres par heure. Puis l\'attraction de la Lune l\'emporte, et il accélère de nouveau.' },
      { view: 'front', time: '1968-12-24T03:00:00Z', until: '1968-12-24T09:15:00Z', speed: 700, text: 'La Lune grandit. En réalité, les trois hommes la voyaient à peine : leur vaisseau volait dans une autre position, et elle se perdait dans la lumière du Soleil. Il faut maintenant passer derrière elle, à une centaine de kilomètres à peine de sa surface.' },
      { view: 'front', time: '1968-12-24T09:15:00Z', until: '1968-12-24T10:15:00Z', speed: 90, text: 'Derrière la Lune, plus aucune radio. Seul, le vaisseau allume son moteur pendant quatre minutes pour freiner. Sur Terre, on attend en silence. S\'il réapparaît à l\'heure prévue, c\'est qu\'il est en orbite. Et il réapparaît.' },
      { view: 'front', time: '1968-12-24T12:00:00Z', until: '1968-12-24T13:00:00Z', speed: 120, text: 'Dix tours de la Lune, deux heures par tour. Des cratères à perte de vue, et la face cachée, que nul n\'avait jamais vue de ses yeux. Jim Lovell la décrit grise, sans couleur, comme du plâtre ou du sable de plage.' },
      { view: 'front', rise: true, zoomK: 2.4, pitch: -0.13, time: '1968-12-24T16:20:00Z', speed: 20, text: 'Regardez l\'horizon, droit devant. Au quatrième tour, la Terre se lève au-dessus de la Lune. Bill Anders attrape un appareil photo : ce lever de Terre deviendra l\'une des images les plus célèbres du siècle. Venus explorer la Lune, ils ont découvert la Terre.' },
      { view: 'front', time: '1968-12-25T02:00:00Z', until: '1968-12-25T02:40:00Z', speed: 60, text: 'La veille de Noël, en direct à la télévision, l\'équipage lit les premières lignes de la Genèse, pendant que le paysage lunaire défile. C\'est l\'une des émissions les plus regardées de son temps.' },
      { view: 'back', time: '1968-12-25T06:08:00Z', until: '1968-12-25T09:30:00Z', speed: 350, text: 'Nouvel allumage, encore une fois derrière la Lune : il faut absolument que le moteur démarre pour rentrer. À la sortie, Jim Lovell annonce à la Terre que le père Noël existe. Derrière nous, la Lune s\'éloigne.' },
      { view: 'front', time: '1968-12-25T09:30:00Z', until: '1968-12-27T09:00:00Z', speed: 5000, text: 'Devant, la Terre, une petite bille bleue dans le noir. Deux jours et demi de chute libre, de plus en plus vite, pour viser une fine couche d\'atmosphère. Trop haut, on rebondit vers l\'espace. Trop bas, on brûle.' },
      { view: 'front', time: '1968-12-27T09:00:00Z', until: '1968-12-27T15:38:00Z', speed: 800, text: 'Le vaisseau entre dans l\'atmosphère à près de 40 000 kilomètres par heure, et se pose dans l\'océan Pacifique le 27 décembre, à 15 h 51, temps universel. Sept mois plus tard, Apollo 11 se posera sur la Lune.' },
    ],
  },
  {
    id: 'voyage', title: 'Sortie du système solaire', icon: '🌌', timed: true, ship: true, voyage: true,
    sub: 'À un mois par seconde, jusqu\'à 5 fois la distance de Neptune, puis retour sur Terre',
    show: { constLines: false, constNames: false, constArt: false, planets: true, realSun: false, gridAz: false, gridEq: false, ecliptic: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false, starNames: false, dso: false, placeName: 'Espace' },
    steps: [
      { view: 'front', at: 0, to: 16, text: 'Nous quittons la Terre, de plus en plus vite. Chaque seconde dure un mois : la Lune fait donc un tour par seconde. Derrière chaque astre, un tracé lumineux montre le chemin parcouru.' },
      { view: 'front', at: 16, to: 29, text: 'Nous montons au-dessus du plan des planètes. Mercure, Vénus, la Terre et Mars se serrent déjà autour du Soleil. Voici les géantes : Jupiter, puis Saturne et Uranus.' },
      { view: 'front', at: 29, to: 41, text: 'Tout au bord, Neptune. À notre rythme, Mercure fait le tour du Soleil en trois secondes. Neptune, elle, mettrait trente-trois minutes.' },
      { view: 'front', at: 41, to: 52, text: 'Arrêtons-nous. Nous sommes à cinq fois la distance de Neptune : la lumière du Soleil met près de vingt et une heures à venir jusqu\'ici. La Terre se perd dans son éclat.' },
      { view: 'front', at: 52, to: 73, text: 'Il est temps de rentrer. Nous redescendons vers le plan des planètes, de plus en plus vite. Les orbites des géantes s\'ouvrent autour de nous.' },
      { view: 'front', at: 73, to: 92, text: 'Le Soleil grandit, et la Terre reparaît, un point bleu parmi les autres. Notre voyage a duré plus de sept ans. Nous voici de retour à la maison.' },
    ],
  },
  {
    // vue large -> zoom sur le couple -> temps accéléré -> dézoom (voir stepPairs) ; speed : années par seconde
    id: 'doubles', title: 'Les étoiles doubles', icon: '👯', timed: true, pairs: true, night: true,
    sub: 'Sirius, Alpha du Centaure, Capella… : on les situe dans le ciel, puis on les voit tourner l\'une autour de l\'autre',
    show: { constLines: true, constNames: true, constArt: false, starNames: true, starOrbits: false, planets: false, realSun: false, gridAz: false, gridEq: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false },
    steps: [
      { hip: 32349, speed: 4, text: 'Voici Sirius, l\'étoile la plus brillante de la nuit, dans le Grand Chien. Approchons-nous : elles sont deux. La petite est une naine blanche, le cœur d\'une étoile morte, aussi lourde que le Soleil mais pas plus grosse que la Terre. Elles font le tour l\'une de l\'autre en cinquante ans.' },
      { hip: 71683, speed: 6, text: 'Alpha du Centaure, dans le ciel du Sud : nos plus proches voisines, à un peu plus de quatre années-lumière. Deux étoiles semblables au Soleil, qui tournent en quatre-vingts ans. Nous voyons leur ronde presque par la tranche.' },
      { hip: 24608, speed: 0.022, text: 'Capella, dans le Cocher. Ici, tout va plus vite : deux étoiles géantes, plus proches l\'une de l\'autre que la Terre ne l\'est du Soleil. Un tour complet ne dure que cent quatre jours.' },
      { hip: 61941, speed: 12, text: 'Porrima, dans la Vierge. Deux jumelles sur une orbite très allongée. Pendant des dizaines d\'années, elles s\'éloignent lentement. Puis elles retombent l\'une vers l\'autre, se frôlent, et repartent. Un tour dure cent soixante-neuf ans.' },
      { hip: 36850, speed: 32, text: 'Castor, dans les Gémeaux. Deux étoiles blanches qui prennent leur temps : plus de quatre siècles et demi pour un tour. Et chacune d\'elles est elle-même une étoile double, trop serrée pour être vue ici.' },
      { hip: 104214, speed: 45, text: '61 du Cygne, une étoile discrète. C\'est la première dont on a mesuré la distance, en 1838. Ses deux naines orangées tournent en près de sept siècles. Plus de la moitié des étoiles semblables au Soleil vivent seules ; beaucoup d\'autres, comme celles-ci, vivent à deux.' },
    ],
  },
  {
    // cam : distance (UA), hauteur et azimut (degrés) de l'observateur autour du trou noir ; speed : secondes par seconde
    id: 'trounoir', title: 'Le trou noir au centre de la Galaxie', icon: '🕳️', timed: true, hole: true, night: true,
    sub: 'Sagittarius A* : les étoiles qui tournent autour de lui sur leurs vraies orbites, puis une plongée jusqu\'à son ombre (en relief dans le casque)',
    show: { constLines: true, constNames: true, constArt: false, planets: false, realSun: false, gridAz: false, gridEq: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false },
    steps: [
      { sky: true, text: 'Regardez vers le Sagittaire. Là, derrière d\'épais nuages de poussière, à vingt-six mille années-lumière, se trouve le centre de notre Galaxie. Nos yeux n\'y voient rien, mais l\'infrarouge traverse la poussière. Allons-y.' },
      { cam: { d: 5200, el: 0, az: 0 }, cut: { d: 60000, el: 0, az: 0 }, dur: 7, date: '1998-01-01T00:00:00Z', speed: 1.5 * 31557600, text: 'Voici ce que les astronomes ont observé pendant trente ans : des étoiles qui tournent autour d\'un point invisible. Une seconde dure ici un an et demi. Ces orbites sont les vraies, mesurées une à une.' },
      { cam: { d: 4200, el: 38, az: 50 }, dur: 16, speed: 1.5 * 31557600, text: 'Tournons autour d\'elles. Les orbites partent dans tous les sens, comme un essaim. Pour retenir des étoiles aussi rapides, il faut au centre quatre millions de fois la masse du Soleil, dans un volume minuscule : un trou noir, Sagittarius A étoile.' },
      { cam: { d: 1500, el: 25, az: 80 }, dur: 6, date: '2017-06-15T00:00:00Z', until: '2019-06-01T00:00:00Z', speed: 0.075 * 31557600, text: 'Suivez S2. En mai 2018, elle plonge à cent vingt fois la distance de la Terre au Soleil, à plus de sept mille kilomètres par seconde. À cette vitesse, on ferait le tour de la Terre en cinq secondes.' },
      { cam: { d: 2.3, el: 12, az: 80 }, dur: 14, speed: 200, text: 'Plongeons vers le centre. Le trou noir est dix mille fois plus petit que ces orbites. Le voici : un disque de gaz brûlant, et au milieu, son ombre, d\'où la lumière ne revient pas. L\'image est une vue d\'artiste, mais la lumière y est courbée selon les lois d\'Einstein.' },
      { cam: { d: 1.75, el: -50, az: 0 }, dur: 16, speed: 200, text: 'Passons presque dans le plan du disque. Sa partie arrière semble se dresser au-dessus de l\'ombre : le trou noir replie sa lumière vers nous. Le côté où le gaz vient vers nous est plus brillant. Et les étoiles du fond s\'étirent en arcs.' },
      { cam: { d: 6500, el: 20, az: -40 }, dur: 14, speed: 1.5 * 31557600, text: 'Éloignons-nous. En 2022, un réseau de radiotélescopes grand comme la Terre a montré la première image de cette ombre. Notre Soleil aussi tourne autour de ce centre, avec toute la Galaxie : un tour en deux cent trente millions d\'années.' },
    ],
  },
  {
    // cam : lieu visé (at), distance (d, en kiloparsecs), hauteur et azimut (degrés) ; f : repère (écliptique ou plan de la Galaxie)
    id: 'amaslocal', title: 'Voyage intergalactique : l\'amas local', icon: '🌠', timed: true, hole: true, cosmos: true,
    sub: 'De la Terre à la Voie lactée vue de l\'extérieur, puis le tour de l\'amas local, Andromède, le Triangle, et retour (en relief dans le casque)',
    show: { constLines: false, constNames: false, constArt: false, planets: true, realSun: false, gridAz: false, gridEq: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false },
    steps: [
      { cam: { at: 'terre', d: 26000 * KM, el: 14, az: 48, sun: 1, f: 'ecl' }, cut: { at: 'terre', d: 19000 * KM, el: 8, az: 36, sun: 1, f: 'ecl' }, dur: 9, speed: 1, text: 'Voici la Terre. Nous allons la quitter, puis quitter le système solaire, puis la Galaxie elle-même. Aucun vaisseau ne pourrait faire ce voyage, même à la vitesse de la lumière : il y faudrait des millions d\'années. Nous le ferons en quelques minutes.' },
      { cam: { at: 'soleil', d: 75 * AU, el: 34, az: 75, sun: 1, f: 'ecl' }, dur: 15, speed: 1, text: 'La Terre devient un point. Voici le Soleil, et les orbites des planètes, jusqu\'à Neptune. La lumière met quatre heures pour aller du Soleil à Neptune. Retenez ce chiffre, car la suite se compte en années.' },
      { cam: { at: 'soleil', d: 22 * PC, el: 20, az: 130, sun: 1, f: 'ecl' }, dur: 15, speed: 1, text: 'Le Soleil n\'est plus qu\'une étoile parmi d\'autres. Celles que vous voyez sont les vraies, chacune à sa vraie distance. La plus proche, Alpha du Centaure, est à un peu plus de quatre années-lumière.' },
      { cam: { at: 'vl', d: 40, el: 48, az: 40, near: 1 }, dur: 17, speed: 1, text: 'Nous sortons du disque. Toutes les étoiles visibles à l\'œil nu tiennent dans un petit coin de cette image. Voici la Voie lactée, notre Galaxie : cent mille années-lumière de large, et plus de cent milliards d\'étoiles. Le Soleil est là, à mi-chemin entre le centre et le bord.' },
      { cam: { at: 'vl', d: 125, el: 14, az: 110 }, dur: 16, speed: 1, text: 'Vue presque par la tranche, la Galaxie est mince comme une crêpe. De petites galaxies l\'accompagnent. Les plus belles sont les deux Nuages de Magellan, visibles à l\'œil nu depuis l\'hémisphère sud, à cent soixante mille et deux cent mille années-lumière.' },
      { cam: { at: 'groupe', d: 1150, el: 24, az: 180 }, dur: 17, speed: 1, text: 'Prenons beaucoup de recul. Voici l\'amas local, que les astronomes appellent le Groupe local. Deux grandes galaxies le dominent : la nôtre, et celle d\'Andromède, à deux millions et demi d\'années-lumière. À cette échelle, les galaxies seraient minuscules : elles sont grossies ici deux fois et demie.' },
      { cam: { at: 'groupe', d: 1250, el: 12, az: 360 }, dur: 30, speed: 1, text: 'Faisons le tour. Le Groupe local compte plus de quatre-vingts galaxies connues, presque toutes naines. Les unes entourent la Voie lactée, d\'autres entourent Andromède, et quelques-unes, comme la galaxie du Toucan ou celle du Verseau, voyagent seules. Tout ce petit monde est tenu ensemble par la gravité.' },
      { cam: { at: 'barnard', d: 4.4, el: 38, az: 395 }, visit: 'Galaxie de Barnard (NGC 6822)', dur: 15, speed: 1, text: 'Tous ces petits points sont bien des galaxies naines. Beaucoup portent le nom de la constellation où on les voit depuis la Terre : le Dragon, le Sculpteur, le Toucan. Approchons-nous de l\'une d\'elles, la galaxie de Barnard, à un million et demi d\'années-lumière. Pas de spirale : un nuage d\'étoiles sans forme, avec des taches roses où de nouvelles étoiles s\'allument. Vous pouvez aussi toucher une autre galaxie pour aller la voir.' },
      { cam: { at: 'm31', d: 66, face: 'M31', tilt: 38, near: 1 }, dur: 17, speed: 1, text: 'Approchons-nous d\'Andromède. Elle est plus grande que notre Galaxie. Elle avance vers nous, à cent dix kilomètres par seconde. On a longtemps cru la collision certaine. Des calculs de 2025 lui donnent environ une chance sur deux, dans les dix milliards d\'années à venir.' },
      { cam: { at: 'm33', d: 25, face: 'M33', tilt: 25, near: 1 }, dur: 15, speed: 1, text: 'Tout près d\'elle, la galaxie du Triangle, la troisième du groupe. Elle est bien plus petite, avec des bras en désordre, pleins de jeunes étoiles bleues et de nuages roses où naissent d\'autres étoiles.' },
      { cam: { at: 'vl', d: 46, el: 38, az: 200, near: 1 }, dur: 17, speed: 1, text: 'Rentrons. Derrière nous, d\'autres groupes et d\'autres amas continuent, par milliards de galaxies. Devant, une spirale qui ressemble aux autres, mais c\'est la nôtre.' },
      { cam: { at: 'terre', d: 24000 * KM, el: 14, az: 42, sun: 1, f: 'ecl', near: 1 }, dur: 26, speed: 1, text: 'Un bras de la spirale, une étoile ordinaire, une petite planète bleue. La lumière que nous recevons ce soir d\'Andromède est partie il y a deux millions et demi d\'années, quand nos lointains ancêtres taillaient leurs premiers outils. Bienvenue à la maison.' },
    ],
  },
  {
    id: 'chine', group: 'monde', title: 'Le ciel chinois', icon: '🐉', cultures: ['chinese'],
    sub: 'Le Boisseau du Nord, la Cité pourpre, la Tisserande et le Bouvier, Shēn et Shāng, le Loup céleste',
    steps: [
      { t: 'chinese:039', k: 'cul', text: 'Bienvenue dans le ciel chinois, l\'un des plus anciens et des plus riches : plus de 300 petits groupes d\'étoiles, qui reproduisent l\'empire, sa cour et ses fonctionnaires. Voici Běidǒu, le Boisseau du Nord, notre Grande Casserole : le char de l\'Empereur céleste. Au crépuscule, son manche indique la saison : vers l\'est le printemps, vers le sud l\'été, vers l\'ouest l\'automne, vers le nord l\'hiver.' },
      { t: 'chinese:032', k: 'cul', text: 'Autour du pôle, deux murailles d\'étoiles enferment l\'Enceinte pourpre interdite, Zǐwēi, le palais de l\'Empereur céleste. Il y siège immobile pendant que tout le ciel tourne autour de lui. Le palais des empereurs à Pékin en a pris le nom : la Cité pourpre interdite.' },
      { t: 'chinese:304', k: 'cul', text: 'Voici Zhīnǚ, la Tisserande, avec Véga : la fille de l\'Empereur céleste, qui tissait les nuages. Elle tomba amoureuse de Niúláng, un jeune bouvier, et délaissa son métier. Furieux, son père les sépara par le Fleuve d\'argent, la Voie lactée.' },
      { t: 'chinese:093', k: 'cul', text: 'De l\'autre côté du fleuve, Hégǔ, le Tambour de la rivière, avec Altaïr : c\'est le Bouvier, entouré de leurs deux enfants. Une seule nuit par an, le septième jour du septième mois lunaire, toutes les pies du monde forment un pont pour réunir la famille : c\'est la fête de Qīxī.' },
      { t: 'chinese:003', k: 'cul', text: 'Shēn, les Trois Étoiles : le baudrier et le corps d\'Orion. C\'est l\'une des 28 loges lunaires, les étapes où la Lune fait halte chaque nuit dans son tour du ciel. La légende raconte que deux frères, Shíchén et Èbó, se disputaient sans cesse ; leur père, l\'empereur, envoya l\'un garder l\'étoile Shēn et l\'autre l\'étoile Shāng.' },
      { t: 'chinese:026', k: 'cul', text: 'Shāng, c\'est Antarès, au milieu de Xīn, le Cœur du Dragon azur, l\'animal qui garde l\'est du ciel. Orion et le Scorpion sont à l\'opposé l\'un de l\'autre : quand l\'un se lève, l\'autre se couche, et on ne les voit jamais ensemble. Le poète Du Fu en a fait l\'image des amis qui ne se revoient plus : « comme Shēn et Shāng ».' },
      { t: 'chinese:097', k: 'cul', text: 'Sirius est Tiānláng, le Loup céleste, présage de pillages et d\'invasions. Juste en dessous, l\'Arc et la Flèche, Húshǐ, pointe sa flèche vers lui pour protéger l\'empire. Le poète Su Shi écrivait : « Je bandrai mon arc comme la pleine lune, je viserai au nord-ouest, et je tirerai sur le Loup céleste. »' },
    ],
  },
  {
    id: 'vikings', group: 'monde', title: 'Le ciel des Vikings', icon: '⚔', cultures: ['norse'],
    sub: 'Les chariots, l\'orteil d\'Aurvandil, la gueule du loup, les yeux du géant Thjazi',
    steps: [
      { t: 'norse:005', k: 'cul', text: 'Les Vikings ont laissé peu de traces de leur ciel : quelques noms seulement nous sont parvenus, par les poèmes et les calendriers islandais du Moyen Âge. Voici Karlvagn, le Chariot de l\'Homme : notre Grande Casserole, parfois appelée aussi le char d\'Odin.' },
      { t: 'norse:004', k: 'cul', text: 'Tout près, Kvennavagn, le Chariot de la Femme : notre Petite Ourse. Son étoile du bout, la Polaire, était Leiðarstjarna, « l\'étoile qui guide » : elle aidait les marins à garder le cap en haute mer.' },
      { t: 'norse:001', k: 'cul', text: 'Une histoire de l\'Edda de Snorri : Thor revenait du pays des géants en portant le héros Aurvandil dans un panier sur son dos, à travers des fleuves glacés. Un orteil d\'Aurvandil dépassait et gela. Thor le cassa et le lança dans le ciel, où il devint une étoile. On ne sait pas laquelle : on la place ici sur la Couronne boréale.' },
      { t: 'norse:002', k: 'cul', text: 'Úlfs kjaftr, la Gueule du Loup : les Hyades, en forme de V autour d\'Aldébaran, comme une mâchoire ouverte. Elle fait penser à Fenrir, le loup géant enchaîné par les dieux, qui doit se libérer à la fin du monde, le Ragnarök.' },
      { t: 'norse:003', k: 'cul', text: 'Fiskikarlar, les Pêcheurs : les trois étoiles du baudrier d\'Orion, peut-être des pêcheurs alignés dans leur barque.' },
      { t: 'norse:006', k: 'cul', text: 'Ásar bardagi, le Champ de bataille des Ases, les dieux d\'Odin, autour de Capella, dans le Cocher. Non loin, selon l\'Edda, Odin lança dans le ciel les yeux du géant Thjazi, tué par les dieux, pour en faire deux étoiles ; on y voit souvent Castor et Pollux.' },
    ],
  },
  {
    id: 'ameriques', group: 'monde', title: 'Ciels amérindiens : Pieds-Noirs et Navajos', icon: '🪶', cultures: ['blackfoot', 'navajo'],
    sub: 'Les sept frères, l\'Homme-Araignée, l\'Homme et la Femme qui tournent, Dilyéhé',
    steps: [
      { t: 'blackfoot:001', k: 'cul', text: 'Chez les Pieds-Noirs, peuple des grandes plaines d\'Amérique du Nord, la Grande Casserole, ce sont les Sept Frères et leur Sœur. Poursuivis par un ours, les enfants montèrent au ciel pour lui échapper. La petite sœur est Alcor, la petite étoile collée à Mizar.' },
      { t: 'blackfoot:004', k: 'cul', text: 'La Couronne boréale est la Hutte de l\'Homme-Araignée : le cercle de pierres posées pour tenir le bord d\'un tipi.' },
      { t: 'blackfoot:003', k: 'cul', text: 'Juste à côté, des étoiles d\'Hercule sont les doigts de l\'Homme-Araignée, qui tissent un fil pour faire redescendre du ciel la Femme-Plume, Só-at-sa-ki. Pour les Pieds-Noirs, les âmes des morts montent au ciel et deviennent des étoiles : leur nombre ne cesse de grandir.' },
      { t: 'blackfoot:002', k: 'cul', text: 'Castor et Pollux sont deux jumeaux, Chef-des-Cendres et Resté-Derrière : leur histoire explique l\'origine d\'un motif peint sur les tipis.' },
      { t: 'navajo:001', k: 'cul', text: 'Chez les Navajos, dans le sud-ouest des États-Unis, la Grande Ourse est Náhookǫs Bikąʼ, l\'Homme qui tourne. Avec la Femme qui tourne, il fait le tour de la Polaire, le feu central, comme une famille autour du foyer du hogan, la maison traditionnelle.' },
      { t: 'navajo:002', k: 'cul', text: 'La Femme qui tourne, Náhookǫs Baʼáadii, c\'est Cassiopée, toujours de l\'autre côté du feu. Ensemble, ils enseignent qu\'un seul couple doit vivre autour d\'un même foyer.' },
      { t: 'navajo:005', k: 'cul', text: 'Dilyéhé, les Pléiades, servait de calendrier : il fallait avoir semé avant qu\'elles ne disparaissent le soir à l\'ouest, au printemps. Selon la légende, le Dieu Noir plaçait soigneusement chaque étoile ; Coyote, impatient, secoua la couverture et éparpilla les dernières au hasard dans le ciel.' },
    ],
  },
  {
    id: 'egypte', group: 'monde', title: 'Le ciel de l\'Égypte ancienne', icon: '🏺', cultures: ['egyptian'],
    sub: 'Sah et Osiris, Sopdet et la crue du Nil, la Cuisse de Seth, le zodiaque de Dendérah',
    steps: [
      { t: 'egyptian:005', k: 'cul', text: 'Pour les anciens Égyptiens, Orion était Sah, une forme d\'Osiris, le dieu des morts et de la renaissance. Les textes des pyramides disent que le roi défunt monte au ciel pour rejoindre Sah.' },
      { t: 'egyptian:008', k: 'cul', text: 'Sirius était Sopdet, liée à Isis, l\'épouse d\'Osiris. Après 70 jours d\'absence, sa réapparition à l\'aube, juste avant le lever du Soleil, annonçait la crue du Nil, qui fertilisait les champs : c\'était le début de l\'année.' },
      { t: 'egyptian:001', k: 'cul', text: 'La Grande Casserole était Meskhetiu, la patte du taureau, arrachée au dieu Seth, meurtrier d\'Osiris. Ses étoiles ne se couchent jamais : elles faisaient partie des « Impérissables », que le roi espérait rejoindre après sa mort. On s\'en servait pour orienter les temples vers le nord.' },
      { t: 'egyptian:017', k: 'cul', text: 'Près d\'elle, l\'Hippopotame, une déesse protectrice proche de Taouret, celle des naissances, qui tient Seth enchaîné pour l\'empêcher de nuire.' },
      { t: 'egyptian:003', k: 'cul', text: 'Au temps des Ptolémées, l\'Égypte adopte le zodiaque des Babyloniens et des Grecs, mais le dessine à sa façon : le plafond du temple de Dendérah, aujourd\'hui au Louvre, montre ce Lion, et un scarabée à la place du Cancer. Les planètes y étaient les « étoiles qui ne connaissent pas le repos ».' },
    ],
  },
  {
    id: 'inuit', group: 'monde', title: 'Le ciel des Inuits', icon: '❄', cultures: ['inuit'],
    sub: 'Les caribous, le retour du Soleil, les chasseurs, les chiens et l\'ours',
    steps: [
      { t: 'inuit:006', k: 'cul', text: 'Dans l\'Arctique canadien, la nuit d\'hiver dure des semaines, et les Inuits lisaient l\'heure et la saison dans les étoiles. La Grande Casserole est Tukturjuit, les Caribous, le gibier qui faisait vivre les familles.' },
      { t: 'inuit:001', k: 'cul', text: 'Altaïr et Tarazed forment Aagjuuk, les Deux Rayons de soleil. Quand ils réapparaissaient à l\'aube, en plein hiver, ils annonçaient le retour prochain du Soleil après la longue nuit polaire ; pour beaucoup de communautés, c\'était le début d\'une nouvelle année.' },
      { t: 'inuit:009', k: 'cul', text: 'Les trois étoiles du baudrier d\'Orion sont Ullaktut, les Coureurs : des chasseurs lancés à la poursuite d\'un ours polaire, qui se sont perdus et sont montés au ciel.' },
      { t: 'inuit:003', k: 'cul', text: 'Devant eux, les Hyades sont Qimmiit, les Chiens de traîneau, qui encerclent l\'ours Nanurjuk : l\'étoile rouge Aldébaran.' },
      { t: 'inuit:008', k: 'cul', text: 'Les Pléiades sont Sakiattiak, le Sternum, un groupe serré comme les os de la poitrine.' },
      { t: 'inuit:004', k: 'cul', text: 'Capella et Menkalinan d\'un côté, Castor et Pollux de l\'autre, forment Quturjuuk, les Clavicules. Ces repères servaient aussi de boussole aux chasseurs sur la banquise, quand le Soleil restait sous l\'horizon.' },
    ],
  },
  {
    id: 'azteques', group: 'monde', title: 'Le ciel des Aztèques', icon: '🌞', cultures: ['aztec'],
    sub: 'Le Feu nouveau tous les 52 ans, le Marché, le jeu de balle, le Scorpion',
    steps: [
      { t: 'aztec:001', k: 'cul', text: 'Pour les Aztèques, au Mexique, le baudrier d\'Orion était Mamalhuaztli, les bâtons à feu, que l\'on fait tourner l\'un contre l\'autre pour allumer une flamme.' },
      { t: 'aztec:002', k: 'cul', text: 'Les Pléiades étaient Tianquiztli, le Marché, peut-être pour leur foule d\'étoiles. Tous les 52 ans, à la fin d\'un « siècle » aztèque, on éteignait tous les feux. Sur le mont de l\'Étoile, les prêtres guettaient le passage des Pléiades au sommet du ciel à minuit : le monde continuerait, et l\'on rallumait le Feu nouveau.' },
      { t: 'aztec:003', k: 'cul', text: 'Les Gémeaux étaient Citlaltlachtli, le jeu de balle des étoiles. Ce jeu sacré, joué avec une balle de caoutchouc, évoquait la course du Soleil et de la Lune.' },
      { t: 'aztec:004', k: 'cul', text: 'La Petite Ourse était Xonecuilli, du nom d\'un objet tordu en forme de S, porté par certains dieux.' },
      { t: 'aztec:005', k: 'cul', text: 'Le Scorpion était déjà un scorpion pour les Aztèques : Colotlixayac, la Face du scorpion. Une coïncidence étonnante avec les Babyloniens, à l\'autre bout du monde.' },
    ],
  },
  {
    id: 'boorong', group: 'monde', title: 'Le ciel des Aborigènes Boorong', icon: '🦘', cultures: ['boorong'],
    sub: 'Le leipoa, le kangourou et ses chasseurs, l\'aigle, le corbeau, l\'émeu',
    steps: [
      { t: 'boorong:Nln', k: 'cul', text: 'Les Boorong vivaient près du lac Tyrrell, dans le Victoria, en Australie, et se disaient les meilleurs astronomes de toutes les tribus. Véga et la Lyre sont Neilloan, le Leipoa, un oiseau qui couve ses œufs sous un grand tas de feuilles : son apparition indiquait la saison de la ponte.' },
      { t: 'boorong:Pur', k: 'cul', text: 'Capella est Purra, le Kangourou roux. Deux chasseurs le poursuivent et le tuent au début des grandes chaleurs : la fumée du feu où ils le font cuire, c\'est le mirage qui tremble au-dessus du sol en été.' },
      { t: 'boorong:Yur', k: 'cul', text: 'Ces deux chasseurs sont Yurree, le Cacatoès, c\'est Castor, et Wanjel, la Tortue à long cou, c\'est Pollux.' },
      { t: 'boorong:Wpl', k: 'cul', text: 'Sirius est Warepil, l\'Aigle à queue en coin, l\'un des plus grands rapaces du monde.' },
      { t: 'boorong:War', k: 'cul', text: 'Canopus, la deuxième étoile la plus brillante du ciel, est War, le Corbeau : c\'est lui qui aurait apporté le feu aux Aborigènes.' },
      { t: 'boorong:Tch', k: 'cul', text: 'Tchingal, l\'Émeu, est une tache sombre près de la Croix du Sud, le Sac à Charbon : un nuage de poussière qui cache les étoiles. Beaucoup de peuples d\'Australie voient tout un émeu dans les nuages sombres de la Voie lactée.' },
    ],
  },

];

const DSO_ID = (n) => n.split(' ')[0];

export class Tours {
  constructor(app) {
    this.app = app;
    this.tour = null;
    this.i = 0;
    this.playing = false;
    this.timer = null;
    this.el = null;
    this.narrator = new Narrator();
    this.narrator.onPhrase = (s, dur) => this.cue(s, dur);
    // étape à horaire : on attend aussi que le temps simulé soit arrivé à la fin de la scène
    this.adv = () => { if (this.end || (this.tour && this.tour.cosmos && this.hole && this.hole.gt < this.hole.dur)) this.timer = setTimeout(this.adv, 400); else if (this.tour && this.tour.voyage && this.i === this.tour.steps.length - 1 && !this.landed) { this.landed = true; this.timer = setTimeout(this.adv, 5000); } // (un moment devant la Terre avant de finir)
      else { this.auto = true; this.next(); this.auto = false; } };
  }

  find(step) {
    const app = this.app, all = app.allTargets || [];
    if (step.k === 'xy') { // position et cadre donnés
      const ph = step.p && app.eso && app.eso.get(step.p), d = ph ? ph.dir : radecToLocal(step.ra, step.dec), r = ph ? ph.r * 0.92 : step.r * Math.PI / 180;
      return { name: step.t, label: step.t, kind: 'dso', photo: true, details: () => [], dir: () => app.sky.localToWorldDir(d), fit: () => r * 2.1, size: () => r };
    }
    if (step.k === 'cul') { const c = app.cultures && app.cultures.get(step.t); return c ? app.cultures.target(c) : null; }
    if (step.k === 'dso') return all.find((x) => x.kind === 'dso' && x.name === step.t) || all.find((x) => x.kind === 'dso' && (DSO_ID(x.name) === step.t || x.name.startsWith(step.t + ' '))) || null;
    const t = all.find((x) => x.kind === step.k && x.name === step.t);
    if (t) return t;
    if (step.k === 'star' && app.stars && app.stars.names) {
      const e = app.stars.names.find((n) => n[1] === step.t);
      if (e) { const i = e[0]; return { name: e[1], kind: 'star', dir: () => app.sky.localToWorldDir(app.stars.dir(i)), fit: () => null, size: () => 0.004 }; }
    }
    return null;
  }

  ui() {
    if (this.el) return this.el;
    const el = document.createElement('div');
    el.id = 'tourBox';
    el.innerHTML = `<div class="tourHead"><b id="tourTitle"></b><span id="tourStep"></span><button id="tourT" title="Afficher ou masquer le texte">💬</button><button id="tourX" title="Arrêter la balade">✕</button></div>
      <div id="tourInfo"></div><div id="tourText"></div>
      <div class="tourBtns"><button id="tourPrev">◀</button><button id="tourPlay">⏸</button><button id="tourNext">▶</button>
        <label><input type="checkbox" id="tourVoice"> 🔊 Lire</label><button id="tourTest" title="Tester la voix">Tester</button></div>
      <div id="tourDiag"></div>`;
    document.body.appendChild(el);
    for (const ev of ['pointerdown', 'touchstart', 'click', 'dblclick', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    el.querySelector('#tourX').onclick = () => this.stop();
    el.querySelector('#tourT').onclick = () => this.showText(state.tourText === false);
    el.querySelector('#tourPrev').onclick = () => this.go(this.i - 1);
    el.querySelector('#tourNext').onclick = () => this.next();
    el.querySelector('#tourPlay').onclick = () => (this.playing ? this.pause() : this.resume());
    const v = el.querySelector('#tourVoice');
    v.checked = state.tourVoice !== false;
    v.onchange = () => { setState({ tourVoice: v.checked }); if (!v.checked) this.hush(); else this.speak(this.tour.steps[this.i].text); };
    const dg = el.querySelector('#tourDiag');
    this.narrator.onDiag = (t) => { dg.textContent = t; };
    el.querySelector('#tourTest').onclick = () => {
      // test direct dans le geste (toucher) : écarte le blocage « sans geste » du navigateur
      try { speechSynthesis.cancel(); speechSynthesis.resume(); } catch (e) { /* ignore */ }
      const u = new SpeechSynthesisUtterance('Bonjour, je suis la voix des balades.');
      const bv = bestVoice(); u.lang = (bv && bv.lang) || 'fr-FR'; if (bv) u.voice = bv; u.volume = 1;
      const nv = speechSynthesis.getVoices().length, t0 = performance.now();
      const vc = this.app.voice;
      const micOn = !!(vc && vc.enabled);
      const fin = () => { if (vc && vc.resumeMic && micOn) vc.resumeMic(); };
      u.onstart = () => { dg.textContent = `🔊 test en cours · ${bv ? bv.name : 'voix par défaut'} · ${nv} voix`; };
      u.onend = () => { fin(); dg.textContent = `✔ test terminé en ${((performance.now() - t0) / 1000).toFixed(1)} s · ${bv ? bv.name : 'voix par défaut'} · ${nv} voix${micOn ? ' · micro arrêté pendant le test' : ''}`; };
      u.onerror = (e) => { fin(); dg.textContent = `⚠ test : erreur « ${e.error} » · ${bv ? bv.name : 'voix par défaut'} · ${nv} voix${micOn ? ' · micro arrêté pendant le test' : ' · micro coupé'}${e.error === 'synthesis-failed' ? ' — moteur de synthèse du téléphone en échec (Paramètres ▸ Gestion globale ▸ Synthèse vocale)' : ''}`; };
      dg.textContent = micOn ? '… arrêt du micro, puis test' : '… test';
      if (vc && vc.pauseMic && micOn) vc.pauseMic(() => speechSynthesis.speak(u)); else speechSynthesis.speak(u);
    };
    this.el = el;
    return el;
  }

  start(id) {
    let tour = TOURS.find((x) => x.id === id);
    if (!tour) return false;
    // étapes triées de la plus proche de l'endroit pointé (ou de l'objet verrouillé) à la plus lointaine
    if (tour.near && state.mode !== 'moon') {
      const from = this.app.restDir(), far = (s) => this.app.sky.localToWorldDir(radecToLocal(s.ra, s.dec)).angleTo(from);
      const c = this.app.pointedConstellation(from);
      tour = { ...tour, from: c && c.fr, steps: tour.steps.map((s) => [far(s), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]) };
    }
    if (this.tour) this.stop(true);
    const app = this.app;
    this.frozen = false;
    if (tour.lunar && state.mode === 'moon') { app.switchMode('earth').then(() => { this.start(id); this.backMoon = true; }); return true; }
    if (tour.timed || tour.dated) {
      // balade à horaire : on part de la Terre ; date, vitesse, lieu et vue sont rétablis à la fin
      if (state.mode === 'moon') { app.switchMode('earth').then(() => { this.start(id); if (this.keep) this.keep.moon = true; }); return true; }
      if (tour.voyage) this.ship = new Voyage(app.simTime);
      else if (tour.ship && !(this.ship instanceof Apollo8)) {
        app.showToast && app.showToast('Apollo 8 : calcul de la trajectoire…', 2500);
        new Apollo8().load(app.base).then((s) => { this.ship = s; this.start(id); }).catch((e) => app.showToast && app.showToast(`Balade indisponible : ${e.message}`, 4000));
        return true;
      }
      app.releaseHold(true); app.setTarget && app.setTarget(null); app.timeAnim = null;
      const real = !state.paused && state.timeSpeed === 1;
      this.keep = { sim: app.simTime, off: real ? app.simTime - Date.now() : null, yaw: app.head.mouse.yaw, pitch: app.head.mouse.pitch, yo: app.head.yawOffset, zoom: app.manualZoom };
    }
    this.tour = tour; document.body.classList.toggle('lunarTour', !!tour.lunar);
    if (this.oldGuide) { this.oldGuide.dispose(); this.oldGuide = null; } // (balade relancée pendant le fondu de la précédente)
    if (tour.guide) this.guide = new SkyGuide(app, state);
    app.bodies.nakedEye = !!tour.guide; document.body.classList.toggle('guideTour', !!tour.guide);
    // tracés, noms et dessins des constellations pendant la balade (rétablis à la fin)
    const west = !tour.cultures;
    const set = { constLines: west, constNames: west, constArt: west, ...(tour.place || {}), ...(tour.show || {}), ...(tour.guide ? { bortle: Math.min(state.bortle, 4), ...(state.lat < 30 || state.lat > 60 ? { lat: 43.6045, lon: 1.444, placeName: 'Toulouse' } : {}) } : {}) };
    this.saved = {}; for (const k in set) this.saved[k] = state[k];
    if (tour.timed || tour.dated) { this.saved.timeSpeed = state.timeSpeed; this.saved.paused = state.paused; }
    try { localStorage.setItem('sideris.tourSaved', JSON.stringify(this.saved)); } catch (e) { /* ignore */ } // page fermée en pleine balade
    setState(set);
    if (tour.ship) { if (!tour.voyage) app.simTime = Date.parse(tour.steps[0].time); app.setShip(this.ship); if (state.stereo || state.sensors2d) app.head.alignYawTo(0); }
    app.lockZoom0 = null;
    // centre de la Galaxie : début juillet, quand le Sagittaire est opposé au Soleil (en décembre, le Soleil est devant)
    if (tour.id === 'trounoir') app.simTime = Date.UTC(new Date(app.simTime).getUTCFullYear(), 6, 1, 12) - state.lon / 15 * 3600e3;
    // balade sur Terre en plein jour ou au crépuscule : on va d'abord à la nuit (sans animation)
    if ((!tour.timed || tour.night) && !tour.dated && !tour.lunar && state.mode !== 'moon' && this.sunAlt(app.simTime) > -12) {
      const msg = app.goTime('night');
      if (app.timeAnim) { app.simTime = app.timeAnim.to; app.timeAnim = null; }
      this.nightMsg = msg;
      const d = new Date(app.simTime);
      if (app.showToast) app.showToast(`Balade de nuit : on avance au ${d.toLocaleDateString('fr-FR')} à ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`, 4000);
    } else this.nightMsg = null;
    this.zoom0 = app.manualZoom;
    this.ui(); this.syncBox();
    this.el.querySelector('#tourTitle').textContent = `${tour.icon} ${tour.title}`;
    if (tour.guide) {
      app.simTime = this.seasonNight(tour);
      if (set.placeName && app.showToast) app.showToast('Ce ciel est montré depuis Toulouse.', 4000);
    }
    this.setPlaying(true, true);
    if (tour.cultures && app.cultures) {
      this.el.querySelector('#tourText').textContent = 'Chargement du ciel…';
      app.cultures.show(tour.cultures, tour.steps.filter((x) => x.k === 'cul').map((x) => x.t)).then(() => { if (this.tour === tour) this.go(0); }).catch(() => { if (this.tour === tour) this.go(0); });
    } else this.go(0);
    return true;
  }

  // hauteur du Soleil calculée pour l'instant voulu (celle du ciel affiché peut dater d'une balade précédente)
  sunAlt(t) {
    const T = A.MakeTime(new Date(t)), o = new A.Observer(state.lat, state.lon, 0), e = A.Equator('Sun', T, o, true, true);
    return A.Horizon(T, o, e.ra, e.dec, null).altitude;
  }

  go(i) {
    const tour = this.tour;
    if (!tour) return;
    i = Math.max(0, Math.min(tour.steps.length - 1, i));
    this.i = i; this.paused = false;
    this.el.querySelector('#tourInfo').textContent = '';
    const step = tour.steps[i];
    const app = this.app;
    const t = tour.timed || tour.lunar ? null : this.find(step);
    clearTimeout(this.timer);
    let note = '';
    if (tour.lunar) this.enterLunar(step);
    if (tour.timed) this.enter(step);
    else if (tour.dated) this.setDate(step);
    if (app.cultures) app.cultures.focus(step.k === 'cul' ? app.cultures.get(step.t) : null);
    if (t) {
      app.setTarget && app.setTarget(null);
      const z0 = app.lockZoom0;
      app.holdObject(t, !step.z && !step.rad);
      if (step.p && app.eso) app.eso.pin = app.eso.get(step.p) || null;
      if (tour.hd && !state.stereo) { // l'objet entier, sans passer sous le panneau ni les boutons
        const z = ((app.fly && app.fly.lockAfter && app.fly.zoomTo) || app.zoomTarget) * (window.innerWidth < window.innerHeight ? 0.68 : 0.82) * (step.f || 1);
        if (app.fly && app.fly.lockAfter) app.fly.zoomTo = z; else app.manualZoom = app.zoomTarget = z;
      }
      if (step.z || step.rad) {
        let z = app.zoomUnit() * step.z / 100 * (state.stereo ? 0.7 : 1);
        if (step.rad) {
          // planète et ses lunes proches : le cadre s'étend à « rad » rayons de la planète de chaque côté
          const asp = state.stereo ? 0.8 : Math.min(1.15, window.innerWidth / Math.max(1, window.innerHeight)), b = app.sky.bodies[step.best];
          z = Math.min(app.maxZoom(), app.baseFov() * Math.PI / 180 * asp / (2 * ((asp < 1 && step.radP) || step.rad) * b.angRadius));
        }
        if (app.fly && app.fly.lockAfter) app.fly.zoomTo = z; else app.manualZoom = app.zoomTarget = z;
      }
      if ((tour.dated || tour.hd) && !state.stereo && !state.sensors2d) { app.trackGoal = this.goal(); app.trackCenter = true; } // à côté du panneau de texte, ou dessous
      // zoom à retrouver en fin de balade : celui d'avant la première étape
      app.lockZoom0 = z0 ?? this.zoom0;
      const d = t.dir && t.dir();
      if (d && d.y < 0 && state.mode === 'earth') note = ' (sous l\'horizon en ce moment : le sol est retiré pour la voir)';
    }
    this.el.querySelector('#tourStep').textContent = ` · ${i + 1}/${tour.steps.length}`;
    if (tour.from && !i) note = ` (Départ : ${tour.from}.)${note}`;
    this.el.querySelector('#tourText').textContent = step.text + note;
    this.el.querySelector('#tourPrev').disabled = i === 0;
    this.el.querySelector('#tourNext').textContent = i === tour.steps.length - 1 ? '✔' : '▶';
    this.syncBox();
    // casque : le panneau HTML n'est pas visible dans les deux yeux, le texte s'affiche dans le ciel
    if (state.stereo && state.tourText !== false && app.showToast) app.showToast(`${tour.icon} ${i + 1}/${tour.steps.length} · ${step.text}`, step.rise ? 18000 : Math.max(9000, step.text.length * 70)); // (lever de Terre : texte effacé avant qu'elle apparaisse)
    this.speak(step.text);
    this.schedule();
  }

  // balade des planètes : date où l'astre est bien visible, puis vitesse du temps
  setDate(step) {
    const app = this.app;
    app.timeAnim = null;
    if (!(step.follow && this.dateBody === step.best)) {
      app.simTime = this.goodDate(step.best); app.frameLock = null;
      if (step.spot) app.simTime = this.redSpot(app.simTime);
      // positions calculées tout de suite : le zoom et la direction en dépendent
      app.sky.update(new Date(app.simTime), state.mode, app.site());
    }
    this.dateBody = step.best;
    // temps accéléré : le ciel est figé sur les étoiles, sinon l'image tournerait avec la rotation de la Terre
    this.frozen = (step.speed || 1) > 1;
    setState({ timeSpeed: step.speed || 1, paused: false });
  }

  // instant de nuit le plus proche où la Grande Tache rouge (de la carte de Jupiter) est face à la Terre
  redSpot(t0) {
    const obs = new A.Observer(state.lat, state.lon, 0), lon = -49.5 * Math.PI / 180, lat = -20 * Math.PI / 180;
    const alt = (b, T) => { const e = A.Equator(b, T, obs, true, true); return A.Horizon(T, obs, e.ra, e.dec, 'normal').altitude; };
    let best = t0, top = -9;
    for (let k = 0; k < 432; k++) { // trois jours, toutes les dix minutes
      const t = t0 + k * 6e5, T = A.MakeTime(new Date(t)), g = A.GeoVector('Jupiter', T, true), L = g.Length();
      const v = this.app.stars.dir(0).clone().set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).transformDirection(bodyOrientation('Jupiter', T));
      const c = -(v.x * g.x + v.y * g.z - v.z * g.y) / L;
      if (c <= top || c < 0.8 || alt('Sun', T) > -12 || alt('Jupiter', T) < 20) continue;
      best = t; top = c;
      if (c > 0.92) break;
    }
    return best;
  }

  // prochaine date (à partir du début de la balade) où l'astre se voit bien depuis le lieu choisi :
  // Mercure et Vénus en quartier ou en croissant, au crépuscule ; les autres, hautes dans la nuit noire
  goodDate(name) {
    this.dates = this.dates || {};
    const key = `${name}|${state.lat}|${state.lon}|${Math.round(this.keep.sim / 864e5)}`;
    if (this.dates[key]) return this.dates[key];
    const obs = new A.Observer(state.lat, state.lon, 0), DAY = 864e5, inner = name === 'Mercury' || name === 'Venus';
    const alt = (b, t) => { const T = A.MakeTime(new Date(t)), e = A.Equator(b, T, obs, true, true); return A.Horizon(T, obs, e.ra, e.dec, 'normal').altitude; };
    const start = Math.floor((this.keep.sim + state.lon / 15 * 36e5) / DAY) * DAY - state.lon / 15 * 36e5 + DAY / 2; // midi solaire
    let best = null, seen = 0;
    const want = name === 'Venus' ? 12 : name === 'Mercury' ? 6 : 28;
    for (let d = 0; d < 800 && seen < 150; d++) {
      const t = start + d * DAY, T = A.MakeTime(new Date(t)), el = A.AngleFromSun(name, T);
      let cand = [];
      if (inner) {
        const f = A.Illumination(name, T).phase_fraction;
        if (name === 'Venus' ? f < 0.15 || f > 0.65 || el < 25 : f < 0.25 || f > 0.62 || el < 15) continue;
        for (const dir of [-1, 1]) { const s = A.SearchAltitude('Sun', obs, dir, T, 1, name === 'Venus' ? -7 : -5); if (s) cand.push(s.date.getTime()); }
      } else {
        if (el < 50) continue;
        if (name === 'Moon') { const f = A.Illumination('Moon', T).phase_fraction; if (f < 0.3 || f > 0.8) continue; }
        for (let h = 3; h <= 21; h++) if (alt('Sun', t + h * 36e5) < -12) cand.push(t + h * 36e5);
      }
      seen++;
      let top = null;
      for (const c of cand) { const a = alt(name, c); if (!top || a > top.a) top = { a, t: c }; }
      if (top && (!best || top.a > best.a)) best = top;
      if (top && top.a >= want) { best = top; break; }
    }
    return (this.dates[key] = best ? best.t : this.keep.sim);
  }

  // balade lunaire : vol au-dessus du globe 3D ; dans le casque, zoom sur la vraie Lune
  enterLunar(step) {
    const app = this.app, G = app.globe, z0 = app.lockZoom0;
    app.setTarget && app.setTarget(null);
    if (!state.stereo) {
      if (!G.on && !G.start()) return;
      app.lockZoom0 = z0 ?? this.zoom0;
      G.setMarks(step.m || []);
      G.flyTo(step.p, step.w, step.wide, this.goal());
      return;
    }
    const moon = app.bodyTarget('Moon'), mf = app.moonFeat;
    G.turnTo(step.flat ? step.p : null);
    const o = step.w && !step.flat ? mf.target({ name: step.t, lon: step.p[0], lat: step.p[1], size: step.w * 0.7, type: 'LF' }) : null;
    if (o) { o.name = o.label = step.t; const b = app.sky.bodies.Moon; o.fit = () => step.w / (b.distKm - 1737.4); }
    if (!o || !app.holdObject(o, true)) app.holdObject(moon, true);
    // cadrage : w km (ou la Lune entière) dans la partie centrale de l'image
    const b = app.sky.bodies.Moon, z = Math.tan(app.baseFov() * Math.PI / 360) * 1.1 / (step.w ? step.w / (b.distKm - 1737.4) : 2.2 * b.angRadius);
    if (app.fly && app.fly.lockAfter) app.fly.zoomTo = z; else app.manualZoom = app.zoomTarget = z;
    app.lockZoom0 = z0 ?? this.zoom0;
  }

  // étape à horaire : date, vitesse, direction de la vue
  enter(step) {
    const app = this.app;
    if (this.tour.guide) { this.enterGuide(step); return; }
    if (this.tour.pairs || step.sky) { this.enterPair(step); return; }
    if (this.tour.hole) { this.enterHole(step); return; }
    if (this.tour.voyage) {
      this.landed = false;
      // vol d'une seule traite, à un mois par seconde : le texte change sans arrêter le voyage
      const a = this.ship.timeOf(step.at), b = this.ship.timeOf(step.to);
      this.end = b;
      if (!this.auto && !(app.simTime >= a - 1000 && app.simTime < b)) app.simTime = a;
      app.timeAnim = null;
      setState({ timeSpeed: app.simTime >= this.ship.timeOf(T_END) ? 1 : MONTH / 1000, paused: false });
      if (this.auto && this.i) return;
      app.lockZoom0 = null; app.manualZoom = app.zoomTarget = 1;
      if (app.heldObject()) app.releaseHold(true);
      app.setTarget(null);
      this.turn = state.stereo || state.sensors2d ? null : { yaw: 0, pitch: 0 };
      return;
    }
    const t0 = Date.parse(step.time);
    // étape enchaînée : le temps continue sans saut
    if (!(app.simTime >= t0 - 1000 && app.simTime < t0 + 180e3)) app.simTime = t0;
    app.timeAnim = null;
    this.end = step.until ? Date.parse(step.until) : null;
    if (step.rise) { const r = this.earthrise(t0); app.simTime = r - 500e3; this.end = r + 400e3; }
    setState({ timeSpeed: step.speed, paused: false });
    this.turn = null;
    app.bodies.labels.uniforms.uCatOn.value[2] = step.zoom || step.look ? 0 : 1; // pas de noms sur le disque
    if (step.zoom) {
      const b = app.bodyTarget(step.zoom), ang = app.sky.bodies[step.zoom];
      if (this.heldWide !== step.wide || !app.heldObject()) { app.holdObject({ ...b, fit: () => ang.angRadius * 2 * step.wide * (state.stereo ? 0.6 : 1) }, true); this.heldWide = step.wide; } // (casque : cadrage plus serré)
      if (!state.stereo) { app.trackGoal = this.goal(); app.trackCenter = true; } // sous le panneau de texte
      return;
    }
    this.heldWide = null;
    if (app.heldObject()) app.releaseHold(true);
    app.lockZoom0 = null; app.manualZoom = app.zoomTarget = state.stereo || state.sensors2d ? 1 : step.zoomK || 1;
    const free = state.stereo || state.sensors2d; // la tête ou le téléphone oriente la vue : une flèche indique où regarder
    if (step.look) {
      if (!state.stereo) app.manualZoom = app.zoomTarget = app.zoomUnit() * 0.75; // champ assez large pour voir les astres qui apparaissent à la totalité
      if (state.stereo) {
        // casque : champ grossi ×10 (sinon le croissant est trop petit) ; on vise 2° sous le Soleil :
        // l'horizon reste visible et le pointeur ne recouvre pas le croissant
        const sun = app.bodyTarget(step.look);
        const dir = () => {
          const d = sun.dir(); if (!d) return d;
          const az = Math.atan2(d.x, d.z), al = Math.asin(Math.max(-1, Math.min(1, d.y))) - 2 * Math.PI / 180, c = Math.cos(al);
          return d.clone().set(Math.sin(az) * c, Math.sin(al), Math.cos(az) * c);
        };
        app.holdObject({ name: 'Soleil', kind: 'scene', dir, details: () => [], radius: () => 0.001, li: -1, keepGround: true, noMark: true });
        app.manualZoom = app.zoomTarget = 10;
        return;
      }
      if (free) { if (!app.target) app.setTarget(app.bodyTarget(step.look)); return; }
      const obs = new A.Observer(state.lat, state.lon, 0), d = new Date((t0 + this.end) / 2);
      const e = A.Equator(step.look, d, obs, true, true), z = A.Horizon(d, obs, e.ra, e.dec, 'normal');
      // horizon presque en bas de l'écran, juste au-dessus des boutons, en gardant le Soleil dans la vue
      const H = window.innerHeight, wideScr = window.innerWidth > H, tv = Math.tan(app.baseFov() * Math.PI / 360) / app.manualZoom, low = 1 - 2 * Math.min(125, H * 0.17) / H;
      this.turn = { keep: true, yaw: -z.azimuth * Math.PI / 180 + (wideScr && state.tourText !== false ? Math.atan(0.55 * tv * window.innerWidth / H) : 0), pitch: Math.max(Math.atan(low * tv), (z.altitude + 1) * Math.PI / 180 - Math.atan(0.8 * tv)) };
    } else if (step.view) {
      if (free) { app.setTarget(step.view === 'back' ? app.bodyTarget(app.simTime < Date.parse('1968-12-24T00:00:00Z') ? 'Earth' : 'Moon') : null); return; }
      this.turn = step.view === 'back' ? { body: app.simTime < Date.parse('1968-12-24T00:00:00Z') ? 'Earth' : 'Moon' } : { yaw: 0, pitch: step.pitch || 0 };
    }
  }

  // soirée de la saison où le ciel est dans la position voulue (heure sidérale), nuit noire et si possible sans Lune
  seasonNight(tour) {
    const now = new Date(this.app.simTime), y = now.getUTCFullYear(), Y = y < 1900 || y > 2100 ? new Date().getUTCFullYear() : y;
    const obs = new A.Observer(state.lat, state.lon, 0), mod = (x) => ((x % 24) + 36) % 24 - 12;
    const alt = (b, d) => { const e = A.Equator(b, d, obs, true, true); return A.Horizon(d, obs, e.ra, e.dec, 'normal').altitude; };
    let best = null;
    for (let k = -18; k <= 8; k++) {
      const m = Date.UTC(Y, tour.date[0] - 1, tour.date[1] + k + 1) - state.lon * 240e3; // minuit solaire
      const d = new Date(m + mod(tour.lst - A.SiderealTime(new Date(m)) - state.lon / 15) * 3590.17e3);
      const s = Math.max(0, alt('Sun', d) + 17) * 3 + (alt('Moon', d) > -2 ? 1 + 20 * A.Illumination('Moon', d).phase_fraction : 0) + Math.abs(k) * 0.03;
      if (!best || s < best.s) best = { s, t: d.getTime() };
    }
    return best.t;
  }

  // étape d'une balade de saison : l'affichage repart de celui de la fin de l'étape précédente
  enterGuide(step) {
    const app = this.app, G = this.guide;
    this.end = null; this.turn = null; app.timeAnim = null; app.zoomUser = false;
    setState({ timeSpeed: 1, paused: false });
    G.want = G.empty();
    for (let k = 0; k < this.i; k++) for (const m of this.tour.steps[k].marks) G.apply(m.cmd);
    this.cueC = 0; this.cueK = 0; this.cueT = 0; this.cued = false;
    // (le panneau, en bas de l'écran, doit avoir sa hauteur définitive avant de cadrer le ciel)
    this.syncBox(); this.el.querySelector('#tourText').textContent = step.text; this.placeBox();
    this.aimGuide(step.v);
  }

  // panneau posé juste au-dessus de la barre de boutons : le haut du ciel reste dégagé
  placeBox() { const t = document.getElementById('toolbar'), h = t && t.offsetHeight ? window.innerHeight - t.getBoundingClientRect().top : 70; document.body.style.setProperty('--tbTop', `${Math.round(h + 8)}px`); }

  aimGuide(v) {
    const app = this.app, F = this.guide.frame(v), base = Math.tan(app.baseFov() * Math.PI / 360), tr = Math.tan(Math.min(1.1, F.r * 1.08 + 0.03));
    const o = { name: this.tour.title, kind: 'scene', dir: () => app.sky.localToWorldDir(F.dir), details: () => [], radius: () => 0.001, li: -1, keepGround: true, noMark: true };
    const H = Math.max(1, window.innerHeight), asp = window.innerWidth / H, top = 46;
    const low = !state.stereo && state.tourText !== false ? this.el.getBoundingClientRect().top : H - 80;
    const goal = { x: 0, y: 1 - (top + low) / H }, tv = Math.max(tr / (0.92 * asp), tr / Math.max(0.2, 0.92 * (low - top) / H));
    // le nombre d'étoiles (« maxStars ») se compte dans la partie du ciel que le panneau de texte laisse libre
    this.guide.free = state.stereo ? [-1, 1] : [1 - 2 * low / H, 1];
    // (jamais au-delà de 100 % : le ciel garde la taille qu'il a à l'œil nu)
    const z = state.stereo ? Math.max(0.7, Math.min(1, base * 0.8 / tr)) : Math.min(app.zoomUnit(), base / Math.min(2.2, tv));
    this.gz = { a: app.zoom, b: z, t: 0, dur: 2.5 };
    app.lockZoom0 = null; app.manualZoom = app.zoomTarget = app.zoom;
    app.holdObject(o);
    app.lockZoom0 = null; app.manualZoom = app.zoomTarget = this.gz.a;
    if (!state.stereo) app.trackGoal = goal;
    if (app.manual2d) {
      const m = app.head.mouse, ang = app.skyCam.position.clone().set(0, 0, -1).applyQuaternion(app.qView).angleTo(o.dir());
      app.track = null; app.trackNdc = null; app.trackCenter = false;
      this.gz.dur = Math.min(4.5, 1.6 + ang * 1.2);
      app.fly = { t: 0, dur: this.gz.dur, from: { yaw: m.yaw, pitch: m.pitch }, target: o, lockAfter: true, zoomTo: null };
    }
  }

  // phrase commencée par le conteur : les repères se recalent sur sa voix
  cue(s, dur) {
    if (!this.guide || !this.tour) return;
    const text = this.tour.steps[this.i].text;
    if (s) { const k = text.indexOf(s.slice(0, 14).trim(), Math.max(0, this.cueP || 0)); if (k >= 0) { this.cueC = k; this.cueP = k + 1; } }
    this.cueR = s ? 0 : dur > 0 ? text.length / dur : 0; this.cued = true;
  }

  stepGuide(dt) {
    const app = this.app, G = this.guide, step = this.tour.steps[this.i], q = this.gz;
    G.tick(dt);
    if (q) {
      q.t += dt; const x = Math.min(1, q.t / q.dur), e = x * x * (3 - 2 * x);
      app.manualZoom = app.zoomTarget = Math.exp(Math.log(q.a) + (Math.log(q.b) - Math.log(q.a)) * e);
      if (app.manual2d) app.zoom = app.manualZoom;
      if (x >= 1 || app.zoomUser) this.gz = null;
    }
    if (!state.paused) {
      this.cueT += dt;
      // lecture à voix haute : on attend la première phrase (6 s au plus)
      if (!(this.speaking && !this.cued && this.cueT < 6)) this.cueC += dt * (this.cueR || (this.speaking ? 14 * (state.tourRate || 1) : 14));
      while (this.cueK < step.marks.length && (step.marks[this.cueK].c <= this.cueC)) G.apply(step.marks[this.cueK++].cmd);
    }
    const now = performance.now(), el = this.el && this.el.querySelector('#tourInfo');
    if (el && now - (this.infoT || 0) > 400) {
      this.infoT = now;
      const f = app.skyCam.position.clone().set(0, 0, -1).applyQuaternion(app.qView), d = new Date(app.simTime);
      const az = (Math.atan2(f.x, -f.z) * 180 / Math.PI + 360) % 360, al = Math.asin(f.y) * 180 / Math.PI;
      el.textContent = `${d.toLocaleDateString('fr-FR')} · ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')} · ${al > 72 ? 'presque au-dessus de vous' : `vers ${['le nord', 'le nord-est', 'l\'est', 'le sud-est', 'le sud', 'le sud-ouest', 'l\'ouest', 'le nord-ouest'][Math.round(az / 45) % 8]}, ${al > 50 ? 'très haut' : al > 25 ? 'à mi-hauteur' : 'bas sur l\'horizon'}`}`;
    }
  }

  // cible d'une étape vue de la Terre : étoile double, ou centre de la Galaxie
  pairTarget(step) {
    const app = this.app;
    if (step.sky) {
      const ra = 266.4168 * Math.PI / 180, de = -29.0078 * Math.PI / 180, l = app.stars.dir(0).clone().set(Math.cos(de) * Math.cos(ra), Math.sin(de), -Math.cos(de) * Math.sin(ra));
      return { name: 'Centre de la Galaxie', kind: 'scene', dir: () => app.sky.localToWorldDir(l), fit: () => 0.02, details: () => [], radius: () => 0.01, li: -1 };
    }
    const i = app.stars.hipIndex.get(step.hip), s = app.binaries.byIdx.get(i);
    return { name: s.name, kind: 'star', dir: () => app.sky.localToWorldDir(app.binaries.dir(i)), fit: () => app.binaries.fit(i), details: () => [], radius: () => 0.003, li: -1, noMark: true, pair: s };
  }

  // étape en trois temps : dézoom, vue large centrée sur l'étoile, zoom ; puis le temps s'accélère (stepPairs)
  enterPair(step) {
    const app = this.app, wide = state.stereo ? 0.75 : app.zoomUnit() * 0.55;
    if (app.ship) app.setShip(null);
    this.turn = null; this.end = Infinity;
    app.zoomUser = false;
    // (dézoom : le temps ralentit à un jour par seconde, le ciel reste figé sur les étoiles)
    if (state.timeSpeed > 86400) setState({ timeSpeed: 86400 });
    if (state.paused) setState({ paused: false });
    const far = app.zoom / wide;
    this.ph = { step, wide, k: far > 1.3 ? 'out' : 'aim', t: 0, z0: app.zoom, dur: far > 1.3 ? Math.min(5, 1.5 + Math.log(far) * 0.4) : 0, o: this.pairTarget(step) };
    if (this.ph.k === 'aim') this.aimPair();
  }

  aimPair() {
    const app = this.app, p = this.ph; p.k = 'aim'; p.t = 0;
    // retour à l'instant exact où le ciel a été figé : il ne saute pas
    if (this.sim0 != null) app.simTime = this.sim0; this.sim0 = null;
    app.timeAnim = null; setState({ timeSpeed: 1, paused: false });
    app.lockZoom0 = null; app.manualZoom = app.zoomTarget = p.wide;
    app.holdObject(p.o);
    if (!state.stereo) app.trackGoal = this.goal();
    if (app.manual2d) {
      // un seul mouvement, lent au départ et à l'arrivée, sans changer de zoom en route
      const m = app.head.mouse, ang = app.skyCam.position.clone().set(0, 0, -1).applyQuaternion(app.qView).angleTo(p.o.dir());
      app.track = null; app.trackNdc = null; app.trackCenter = false;
      app.manualZoom = app.zoomTarget = p.wide;
      app.fly = { t: 0, dur: Math.min(4.5, 1.6 + ang * 1.2), from: { yaw: m.yaw, pitch: m.pitch }, target: p.o, lockAfter: true, zoomTo: null };
    }
  }

  stepPairs(dt) {
    const app = this.app, p = this.ph; if (!p || state.paused) return;
    const ease = (x) => { x = Math.min(1, x); return x * x * (3 - 2 * x); }, zoom = (a, b) => { app.manualZoom = app.zoomTarget = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * ease(p.t / p.dur)); };
    p.t += dt;
    if (p.k === 'out') { zoom(p.z0, p.wide); if (p.t > p.dur + 0.8) this.aimPair(); }
    else if (p.k === 'aim') {
      if (app.fly) p.t = 0; // la vue tourne encore vers l'étoile
      if (p.t > 4.5) {
        p.k = 'in'; p.t = 0; p.z0 = app.manualZoom;
        const port = Math.min(1, window.innerWidth / Math.max(1, window.innerHeight));
        p.z1 = Math.min(app.maxZoom(), app.baseFov() * Math.PI / 180 * 0.75 / (p.o.fit() || 0.01) * (state.stereo ? 0.6 : state.tourText === false || port < 1 ? 1 : 0.8));
        p.dur = p.step.sky ? 7 : 6;
      }
    } else if (p.k === 'in') {
      zoom(p.z0, p.z1);
      if (p.t > p.dur + 1) {
        p.k = 'run'; p.t = 0;
        if (p.step.sky) { this.end = null; return; }
        this.sim0 = app.simTime;
        setState({ timeSpeed: p.step.speed * 31557600 });
        this.end = app.simTime + p.o.pair.P * 1.25 * 31557600e3; // un peu plus d'un tour
      }
    } else if (this.end && app.simTime >= this.end) this.end = null; // (elles continuent de tourner jusqu'à la fin du texte)
  }

  // scène du trou noir : trajet de la caméra, date et vitesse
  enterHole(step) {
    const app = this.app, H = this.hole || (this.hole = this.tour.cosmos ? new LocalGroup(app) : new BlackHole()), first = !app.holeOn();
    this.ph = null; this.turn = null;
    if (first) {
      if (app.heldObject()) app.releaseHold(true);
      app.setTarget(null); app.setShip(H); H.fade = 0; H.az = H.up = 0;
      this.aimHole();
      if (state.stereo || state.sensors2d) app.head.alignYawTo(0);
    }
    app.lockZoom0 = null; app.manualZoom = app.zoomTarget = app.zoom = 1; app.timeAnim = null;
    // écran en hauteur : on se tient un peu plus loin, pour voir toute la largeur
    const k = !state.stereo && window.innerHeight > window.innerWidth ? 1.35 : 1, cam = { ...step.cam, d: step.cam.d * (k > 1 && step.cam.at === 'groupe' ? 1.55 : state.stereo && this.tour.cosmos && (step.cam.at === 'groupe' || step.cam.d > 100) ? 0.68 : k) };
    H.go(cam, step.dur, step.cut && first ? { ...step.cut, d: step.cut.d * k } : this.tour.cosmos ? (first ? { ...cam, d: cam.d * 3 } : null) : step.cut || (first ? { d: cam.d * 6, el: cam.el, az: cam.az } : null));
    if (step.visit) H.visit = H.marks.find((m) => m.t === step.visit);
    if (step.date) app.simTime = Date.parse(step.date);
    else if (first && !this.tour.cosmos) app.simTime = Date.parse('2010-01-01T00:00:00Z');
    this.end = step.until ? Date.parse(step.until) : null; this.holeStep = step;
    setState({ timeSpeed: step.speed, paused: false });
  }

  visitGalaxy(m) {
    this.hush(); this.setPlaying(false); this.paused = true; setState({ paused: false });
    this.hole.approach(m, !state.stereo && window.innerHeight > window.innerWidth ? 1.35 : 1);
    this.app.showToast(`${m.t} : on s'approche. ⏯ pour reprendre la balade`, 3500);
  }

  // 2D : la scène est au centre d'un grand écran ; sur un téléphone, elle est placée à côté du panneau de texte
  aimHole() {
    const app = this.app, m = app.head.mouse, tv = Math.tan(app.baseFov() * Math.PI / 360), port = window.innerHeight > window.innerWidth, on = state.tourText !== false && !state.stereo;
    m.yaw = on && !port && window.innerWidth < 1000 ? Math.atan(0.4 * tv * window.innerWidth / window.innerHeight) : 0; m.pitch = on && port ? Math.atan(0.2 * tv) : 0;
  }

  // instant où la Terre passe l'horizon de la Lune, vue du vaisseau, après t (ms)
  earthrise(t) {
    let was = null;
    for (let k = 0; k < 150; k++) {
      const d = new Date(t + k * 60e3), o = this.ship.at(d).observerEqj, m = A.GeoMoon(d);
      const v = [m.x - o.x, m.y - o.y, m.z - o.z], L = Math.hypot(...v), E = Math.hypot(o.x, o.y, o.z);
      const c = -(v[0] * o.x + v[1] * o.y + v[2] * o.z) / (L * E), hid = Math.acos(c) < Math.asin(1737.4 / 149597870.7 / L);
      if (was && !hid) return d.getTime();
      was = hid;
    }
    return t;
  }

  // à chaque image : fin de l'étape à horaire, rotation douce de la vue, distances
  tick() {
    const app = this.app;
    if (this.tour && this.tour.dated) { this.infoDate(); return; }
    if (this.tour && this.tour.lunar) { const el = this.el && this.el.querySelector('#tourInfo'), c = 'Images : NASA/LROC, Lunar QuickMap'; if (el && el.textContent !== c) el.textContent = c; return; }
    if (!this.tour || !this.tour.timed) return;
    const tn = performance.now(), dtr = Math.min(0.1, (tn - (this.tickT || tn)) / 1000); this.tickT = tn;
    if (this.guide) { this.stepGuide(dtr); return; }
    if (this.tour.pairs || this.ph) this.stepPairs(dtr);
    if (this.tour.hole && !this.ph && this.end && app.simTime >= this.end) this.end = null;
    if (this.tour.pairs || this.tour.hole) { this.infoPairs(); return; }
    if (this.end && app.simTime >= this.end) { this.end = null; if (state.timeSpeed !== 1 && this.playing && (!this.tour.voyage || app.simTime >= this.ship.timeOf(T_END))) setState({ timeSpeed: this.tour.ship ? 10 : 1 }); }
    if (this.turn && app.manual2d) {
      const m = app.head.mouse, B = this.turn.body && app.sky.bodies[this.turn.body];
      // « retournez-vous » : la vue vise l'astre et le suit, jusqu'à ce qu'on fasse glisser le ciel
      if (B) { const d = app.sky.localToWorldDir(B.local); this.turn.yaw = Math.atan2(-d.x, -d.z); this.turn.pitch = Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, d.y))) + 0.12)); }
      const dy = Math.atan2(Math.sin(this.turn.yaw - m.yaw), Math.cos(this.turn.yaw - m.yaw)), dp = this.turn.pitch - m.pitch;
      const dt = Math.min(0.1, (performance.now() - (this.turnT || 0)) / 1000), k = 1 - Math.exp(-dt * 2.5);
      this.turnT = performance.now(); m.yaw += dy * k; m.pitch += dp * k;
      if (!B && !this.turn.keep && Math.abs(dy) + Math.abs(dp) < 0.004) this.turn = null;
    }
    const now = performance.now();
    if (now - (this.infoT || 0) > 250) {
      this.infoT = now;
      const el = this.el && this.el.querySelector('#tourInfo'); if (!el) return;
      const d = new Date(app.simTime), p = (n) => String(n).padStart(2, '0'), km = (x) => `${Math.max(0, Math.round(x < 2000 ? x : x / 100) * (x < 2000 ? 1 : 100)).toLocaleString('fr-FR')} km`;
      const i = this.tour.ship && this.ship.info;
      if (this.tour.voyage) {
        const n = (x, k) => x.toLocaleString('fr-FR', { maximumFractionDigits: k });
        el.textContent = `${p(d.getMonth() + 1)}/${d.getFullYear()} · Soleil à ${n(i.sun, i.sun < 10 ? 1 : 0)} UA (${n(i.sun * 0.1495978707, i.sun < 10 ? 2 : 1)} milliards de km)${state.timeSpeed > 1e6 ? ' · 1 mois par seconde' : ''}`;
        return;
      }
      el.textContent = i ? `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC · Terre ${km(i.earth)} · Lune ${km(i.moon)} · ×${state.timeSpeed}`
        : `Heure de Saragosse : ${p((d.getUTCHours() + 2) % 24)}:${p(d.getUTCMinutes())} · Soleil visible à ${Math.round((app.sky.sunVis ?? 1) * 100)} % · ×${state.timeSpeed}`;
    }
  }

  // date montrée, partie éclairée de l'astre, vitesse du temps
  infoDate() {
    const app = this.app, now = performance.now(), el = this.el && this.el.querySelector('#tourInfo');
    if (!el || now - (this.infoT || 0) < 250) return;
    this.infoT = now;
    const d = new Date(app.simTime), p = (n) => String(n).padStart(2, '0'), b = this.tour.steps[this.i].best;
    const f = ['Moon', 'Mercury', 'Venus'].includes(b) ? ` · éclairée à ${Math.round(A.Illumination(b, d).phase_fraction * 100)} %` : '';
    el.textContent = `Vue du ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} à ${p(d.getHours())}:${p(d.getMinutes())}${f}${this.frozen && !state.paused ? ' · 1 heure par seconde' : ''}`;
  }

  infoPairs() {
    const app = this.app, now = performance.now(), el = this.el && this.el.querySelector('#tourInfo');
    if (!el || now - (this.infoT || 0) < 250) return;
    this.infoT = now;
    const p = this.ph, n = (x, k = 0) => x.toLocaleString('fr-FR', { maximumFractionDigits: k }), d = new Date(app.simTime);
    if (p) {
      const s = p.o.pair, v = p.step.speed;
      el.textContent = !s ? `${p.o.name} · 26 000 années-lumière` : p.k === 'run' ? `${v < 1 ? `${String(d.getMonth() + 1).padStart(2, '0')}/` : ''}${d.getFullYear()} · ${v < 1 ? `${n(v * 365.25)} jours` : `${n(v)} ans`} par seconde · un tour en ${app.binaries.period(s)} · écart ${n(app.binaries.sepNow(s), 2)}″` : s.name;
      return;
    }
    const i = app.ship && app.ship.info; if (!i) return;
    if (i.txt) { el.textContent = i.txt; return; }
    const v = state.timeSpeed / 31557600;
    el.textContent = `${v > 0.01 ? `${v < 1 ? `${String(d.getMonth() + 1).padStart(2, '0')}/` : ''}${d.getFullYear()} · ${v < 1 ? `${n(v * 365.25)} jours` : `${n(v, 1)} an`} par seconde` : '3 min 20 s par seconde'} · trou noir à ${i.d > 100 ? n(Math.round(i.d / 100) * 100) : n(i.d, 1)} UA${v > 0.01 && v < 1 ? ` · S2 : ${n(i.r)} UA, ${n(Math.round(i.v / 10) * 10)} km/s` : ''}`;
  }

  // panneau HTML : caché en mode casque
  syncBox() { if (!this.el) return; this.el.style.display = this.tour && !state.stereo ? (state.tourText === false ? 'flex' : 'block') : 'none'; this.el.classList.toggle('mini', state.tourText === false); }

  // place de l'objet zoomé : à côté du panneau de texte, ou au centre s'il est masqué
  // (grand écran : le plus près possible du centre, sans passer sous le panneau)
  goal() {
    const W = window.innerWidth, H = window.innerHeight;
    return state.tourText === false ? { x: 0, y: 0 } : H > W ? { x: 0, y: -0.22 } : { x: Math.max(0, Math.min(0.55, (480 + 0.38 * H) / (W / 2) - 1)), y: 0 };
  }

  // fenêtre de texte affichée, ou réduite à une petite barre de boutons
  showText(on) {
    setState({ tourText: on }); this.syncBox();
    if (!on && state.stereo && this.tour) this.app.toastUntil = 0; // casque : texte déjà affiché dans le ciel
    const st = this.tour && this.tour.steps[this.i];
    if (this.app.holeOn()) this.aimHole();
    if (this.tour && this.tour.lunar && !state.stereo && this.app.globe.on && !this.app.zoomUser) this.app.globe.flyTo(st.p, st.w, false, this.goal());
    if (this.tour && this.tour.dated && !state.stereo && !state.sensors2d) { this.app.trackGoal = this.goal(); this.app.trackCenter = true; }
    if (this.guide && this.tour && !this.app.zoomUser) this.aimGuide(st.v);
    if (this.tour && this.tour.timed && st && (st.zoom || this.ph) && !state.stereo) { this.app.trackGoal = this.goal(); this.app.trackCenter = true; }
  }

  next() {
    if (!this.tour) return;
    if (this.i >= this.tour.steps.length - 1) { this.stop(); return; }
    this.go(this.i + 1);
  }

  setPlaying(on, quiet) {
    this.playing = on;
    if (this.el) this.el.querySelector('#tourPlay').textContent = on ? '⏸' : '⏯';
    if (!quiet) { if (on) this.schedule(); else clearTimeout(this.timer); }
  }

  // étape suivante : à la fin de la lecture (+ 3 s), ou après un temps de lecture du texte
  schedule(afterSpeech) {
    clearTimeout(this.timer);
    if (!this.playing || !this.tour) return;
    const step = this.tour.steps[this.i], text = step.text, more = (step.wait || 0) * 1000;
    // (sécurité si la lecture ne se termine jamais)
    if (this.speaking && !afterSpeech) { this.timer = setTimeout(this.adv, 30000 + text.length * 120); return; }
    const ms = more + (afterSpeech ? 3000 : (this.voiceOn() ? 15000 + text.length * 80 : this.tour.guide ? 7000 + text.length * 75 : 5000 + text.length * 55));
    this.timer = setTimeout(this.adv, ms);
  }

  // (son coupé ou volume nul : sur Android la phrase « muette » se termine aussitôt et la balade défilerait ;
  // on rythme alors la balade sur le temps de lecture)
  voiceOn() { return state.tourVoice !== false && !state.muted && (state.volume ?? 1) > 0.02; }

  speak(text) {
    this.hush();
    if (state.tourVoice !== false && !this.voiceOn() && !this.mutedWarned) { this.mutedWarned = true; this.app.showToast && this.app.showToast('🔇 Son coupé : le texte n\'est pas lu. Dites « Sideris, remets le son » ou touchez 🔊.', 5000); }
    if (!this.voiceOn()) return;
    const v = this.app.voice;
    this.speaking = true; this.cueP = 0; this.cueR = 0;
    const tok = (this.speakTok = (this.speakTok || 0) + 1);
    const t0 = performance.now();
    const run = () => {
      if (tok !== this.speakTok || !this.speaking) return;
      const nxt = this.tour && this.tour.steps[this.i + 1];
      this.narrator.prefetch(nxt && nxt.text);
      this.narrator.speak(text, (ok) => {
        this.speaking = false;
        if (v && v.resumeMic) v.resumeMic();
        // lecture ratée : on laisse quand même le temps de lire le texte à l'écran
        if (!ok) { clearTimeout(this.timer); const ms = Math.max(0, 5000 + text.length * 55 - (performance.now() - t0)); if (this.playing && this.tour) this.timer = setTimeout(this.adv, ms); return; }
        this.schedule(true);
      }, (msg) => { this.app.showToast && this.app.showToast(`Voix du conteur indisponible (${msg}) : voix du téléphone`, 4000); });
    };
    // Android : le micro et la voix du téléphone ne peuvent pas fonctionner ensemble ; le micro est
    // complètement arrêté avant la lecture (pour agir pendant ce temps : panneau de balade, toucher, boutons)
    if (v && v.pauseMic) v.pauseMic(run); else run();
  }

  // pause : le conteur se tait (le micro du téléphone revient alors s'il était coupé) ; reprise : l'étape est relue
  pause() { if (!this.tour) return; if (this.tour.timed || this.tour.dated) setState({ paused: true }); this.hush(); this.setPlaying(false); this.paused = true; }
  resume() { if (!this.tour) return; this.paused = false; this.setPlaying(true, true); this.go(this.i); }
  hush() {
    this.narrator.stop();
    if (this.speaking && this.app.voice) { if (this.app.voice.resumeMic) this.app.voice.resumeMic(); else this.app.voice.speaking = false; }
    this.speaking = false;
  }

  stop(silent) {
    if (!this.tour) return;
    clearTimeout(this.timer);
    this.hush();
    this.tour = null; this.frozen = false; this.dateBody = null;
    if (this.el) this.el.style.display = 'none';
    if (this.saved) { setState(this.saved); this.saved = null; }
    this.app.bodies.nakedEye = false; document.body.classList.remove('guideTour');
    if (this.guide) { this.guide.end(state); this.oldGuide = this.guide; this.guide = null; this.gz = null; }
    try { localStorage.removeItem('sideris.tourSaved'); } catch (e) { /* ignore */ }
    if (this.app.cultures) this.app.cultures.hide();
    this.app.releaseHold();
    if (this.app.globe.on) this.app.globe.stop();
    this.app.globe.turnTo(null); document.body.classList.remove('lunarTour');
    if (this.backMoon) { this.backMoon = false; if (!silent) this.app.switchMode('moon'); }
    const K = this.keep;
    if (K) {
      const app = this.app; this.keep = null; this.end = null; this.ph = null; this.sim0 = null; this.turn = null; this.heldWide = null;
      app.bodies.labels.uniforms.uCatOn.value[2] = 1;
      app.setTarget(null); app.timeAnim = null;
      app.simTime = K.off != null ? Date.now() + K.off : K.sim;
      app.lockZoom0 = null; app.manualZoom = app.zoomTarget = K.zoom;
      app.head.mouse.yaw = K.yaw; app.head.mouse.pitch = K.pitch; app.head.yawOffset = K.yo;
      app.setShip(null);
      if (this.hole) { this.hole.dispose(); this.hole = null; }
      if (K.moon) app.switchMode('moon');
    }
    if (!silent && this.app.showToast) this.app.showToast('Fin de la balade', 2000);
  }
}
