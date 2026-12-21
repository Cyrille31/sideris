// Balades sidérales : visites guidées et racontées du ciel. À chaque étape, la vue va sur une
// constellation, une étoile ou un objet, le cadre, et le texte s'affiche (et peut être lu à voix haute).
import { state, setState } from '../state.js';
import { Narrator, bestVoice } from './narrator.js';

// step : { t: nom de l'objet, k: 'const' | 'star' | 'dso' | 'body', z: zoom en % (sinon cadrage auto), text }
export const TOURS = [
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
    id: 'planetes', title: 'Les planètes du système solaire', icon: '🪐', show: { ecliptic: true, planets: true },
    sub: 'La Lune, Mercure, Vénus, Mars, Jupiter et ses lunes, Saturne, Uranus, Neptune',
    steps: [
      { t: 'Lune', k: 'body', text: 'Commençons par la Lune, à 384 000 kilomètres. Elle tourne sur elle-même dans le même temps qu\'elle fait le tour de la Terre, 27 jours et un tiers : elle nous montre donc toujours la même face. Ses phases viennent de la part de sa moitié éclairée par le Soleil que nous voyons depuis la Terre.' },
      { t: 'Mercure', k: 'body', text: 'Mercure, la plus proche du Soleil, en fait le tour en 88 jours. Dans notre ciel, elle ne s\'en éloigne jamais beaucoup : on ne la voit que bas sur l\'horizon, juste après le coucher du Soleil ou juste avant son lever. Les Romains lui ont donné le nom du messager des dieux, rapide comme elle.' },
      { t: 'Vénus', k: 'body', text: 'Vénus est l\'astre le plus brillant après le Soleil et la Lune : c\'est l\'« étoile du berger », visible le soir ou le matin. Ses épais nuages renvoient la lumière du Soleil et emprisonnent sa chaleur : 465 degrés au sol, plus que sur Mercure. Elle porte le nom de la déesse romaine de l\'amour.' },
      { t: 'Mars', k: 'body', text: 'Mars, la planète rouge, doit sa couleur à la rouille de ses poussières, de l\'oxyde de fer. Elle abrite Olympus Mons, le plus grand volcan connu du système solaire, haut d\'environ 22 kilomètres. Sa couleur de sang lui a valu le nom du dieu de la guerre, et ses deux petites lunes s\'appellent Phobos et Deimos : la peur et la terreur.' },
      { t: 'Système Jupiter', k: 'body', text: 'Jupiter, la géante, pèse plus de deux fois toutes les autres planètes réunies. Les points qui l\'accompagnent sont ses quatre grandes lunes, découvertes par Galilée en 1610 : Io, Europe, Ganymède et Callisto. Les voir tourner autour d\'une autre planète a montré que tout ne tourne pas autour de la Terre.' },
      { t: 'Jupiter', k: 'body', text: 'De plus près, on voit ses bandes de nuages et la Grande Tache rouge, une tempête plus large que la Terre, observée depuis près de deux siècles. Jupiter tourne sur elle-même en moins de dix heures, la journée la plus courte du système solaire.' },
      { t: 'Saturne', k: 'body', text: 'Saturne et ses anneaux, faits de milliards de morceaux de glace, de la taille d\'un grain de poussière à celle d\'une maison. Ils s\'étendent sur plus de 270 000 kilomètres mais ne font souvent que quelques dizaines de mètres d\'épaisseur. Saturne est si peu dense qu\'elle flotterait sur l\'eau.' },
      { t: 'Uranus', k: 'body', text: 'Uranus fut la première planète découverte au télescope, par William Herschel en 1781 : les Anciens ne la connaissaient pas. Elle tourne couchée sur le côté, son axe presque dans le plan de son orbite, peut-être à la suite d\'une collision géante dans sa jeunesse.' },
      { t: 'Neptune', k: 'body', text: 'Neptune, à 4,5 milliards de kilomètres, a été trouvée par le calcul avant d\'être vue. En 1846, le Français Urbain Le Verrier calcula sa position d\'après les perturbations de l\'orbite d\'Uranus ; l\'Allemand Johann Galle la trouva le soir même où il reçut sa lettre. On y mesure les vents les plus rapides du système solaire.' },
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
  }

  find(step) {
    const app = this.app, all = app.allTargets || [];
    if (step.k === 'cul') { const c = app.cultures && app.cultures.get(step.t); return c ? app.cultures.target(c) : null; }
    if (step.k === 'dso') return all.find((x) => x.kind === 'dso' && DSO_ID(x.name) === step.t) || null;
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
    el.innerHTML = `<div class="tourHead"><b id="tourTitle"></b><span id="tourStep"></span><button id="tourX" title="Arrêter la balade">✕</button></div>
      <div id="tourText"></div>
      <div class="tourBtns"><button id="tourPrev">◀</button><button id="tourPlay">⏸</button><button id="tourNext">▶</button>
        <label><input type="checkbox" id="tourVoice"> 🔊 Lire</label><button id="tourTest" title="Tester la voix">Tester</button></div>
      <div id="tourDiag"></div>`;
    document.body.appendChild(el);
    for (const ev of ['pointerdown', 'touchstart', 'click', 'dblclick', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
    el.querySelector('#tourX').onclick = () => this.stop();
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
    const tour = TOURS.find((x) => x.id === id);
    if (!tour) return false;
    if (this.tour) this.stop(true);
    const app = this.app;
    this.tour = tour;
    // tracés, noms et dessins des constellations pendant la balade (rétablis à la fin)
    const west = !tour.cultures;
    const set = { constLines: west, constNames: west, constArt: west, ...(tour.show || {}) };
    this.saved = {}; for (const k in set) this.saved[k] = state[k];
    setState(set);
    app.lockZoom0 = null;
    // balade sur Terre en plein jour ou au crépuscule : on va d'abord à la nuit (sans animation)
    if (state.mode !== 'moon' && app.sky && app.sky.sunWorld && Math.asin(Math.max(-1, Math.min(1, app.sky.sunWorld.y))) * 180 / Math.PI > -12) {
      const msg = app.goTime('night');
      if (app.timeAnim) { app.simTime = app.timeAnim.to; app.timeAnim = null; }
      this.nightMsg = msg;
      const d = new Date(app.simTime);
      if (app.showToast) app.showToast(`Balade de nuit : on avance au ${d.toLocaleDateString('fr-FR')} à ${String(d.getHours()).padStart(2, '0')} h ${String(d.getMinutes()).padStart(2, '0')}`, 4000);
    } else this.nightMsg = null;
    this.zoom0 = app.manualZoom;
    this.ui(); this.syncBox();
    this.el.querySelector('#tourTitle').textContent = `${tour.icon} ${tour.title}`;
    this.setPlaying(true, true);
    if (tour.cultures && app.cultures) {
      this.el.querySelector('#tourText').textContent = 'Chargement du ciel…';
      app.cultures.show(tour.cultures, tour.steps.filter((x) => x.k === 'cul').map((x) => x.t)).then(() => { if (this.tour === tour) this.go(0); }).catch(() => { if (this.tour === tour) this.go(0); });
    } else this.go(0);
    return true;
  }

  go(i) {
    const tour = this.tour;
    if (!tour) return;
    i = Math.max(0, Math.min(tour.steps.length - 1, i));
    this.i = i; this.paused = false;
    const step = tour.steps[i];
    const app = this.app;
    const t = this.find(step);
    clearTimeout(this.timer);
    let note = '';
    if (app.cultures) app.cultures.focus(step.k === 'cul' ? app.cultures.get(step.t) : null);
    if (t) {
      app.setTarget && app.setTarget(null);
      const z0 = app.lockZoom0;
      app.holdObject(t, !step.z);
      if (step.z) { const z = app.zoomUnit() * step.z / 100 * (state.stereo ? 0.7 : 1); if (app.fly && app.fly.lockAfter) app.fly.zoomTo = z; else app.manualZoom = app.zoomTarget = z; }
      // zoom à retrouver en fin de balade : celui d'avant la première étape
      app.lockZoom0 = z0 ?? this.zoom0;
      const d = t.dir && t.dir();
      if (d && d.y < 0 && state.mode === 'earth') note = ' (sous l\'horizon en ce moment : le sol est retiré pour la voir)';
    }
    this.el.querySelector('#tourStep').textContent = ` · ${i + 1}/${tour.steps.length}`;
    this.el.querySelector('#tourText').textContent = step.text + note;
    this.el.querySelector('#tourPrev').disabled = i === 0;
    this.el.querySelector('#tourNext').textContent = i === tour.steps.length - 1 ? '✔' : '▶';
    this.syncBox();
    // casque : le panneau HTML n'est pas visible dans les deux yeux, le texte s'affiche dans le ciel
    if (state.stereo && app.showToast) app.showToast(`${tour.icon} ${i + 1}/${tour.steps.length} · ${step.text}`, Math.max(9000, step.text.length * 70));
    this.speak(step.text);
    this.schedule();
  }

  // panneau HTML : caché en mode casque
  syncBox() { if (this.el) this.el.style.display = this.tour && !state.stereo ? 'block' : 'none'; }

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
    const text = this.tour.steps[this.i].text;
    // (sécurité si la lecture ne se termine jamais)
    if (this.speaking && !afterSpeech) { this.timer = setTimeout(() => this.next(), 30000 + text.length * 120); return; }
    const ms = afterSpeech ? 3000 : (this.voiceOn() ? 15000 + text.length * 80 : 5000 + text.length * 55);
    this.timer = setTimeout(() => this.next(), ms);
  }

  // (son coupé ou volume nul : sur Android la phrase « muette » se termine aussitôt et la balade défilerait ;
  // on rythme alors la balade sur le temps de lecture)
  voiceOn() { return state.tourVoice !== false && !state.muted && (state.volume ?? 1) > 0.02; }

  speak(text) {
    this.hush();
    if (state.tourVoice !== false && !this.voiceOn() && !this.mutedWarned) { this.mutedWarned = true; this.app.showToast && this.app.showToast('🔇 Son coupé : le texte n\'est pas lu. Dites « Sideris, remets le son » ou touchez 🔊.', 5000); }
    if (!this.voiceOn()) return;
    const v = this.app.voice;
    this.speaking = true;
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
        if (!ok) { clearTimeout(this.timer); const ms = Math.max(0, 5000 + text.length * 55 - (performance.now() - t0)); if (this.playing && this.tour) this.timer = setTimeout(() => this.next(), ms); return; }
        this.schedule(true);
      }, (msg) => { this.app.showToast && this.app.showToast(`Voix du conteur indisponible (${msg}) : voix du téléphone`, 4000); });
    };
    // Android : le micro et la voix du téléphone ne peuvent pas fonctionner ensemble ; le micro est
    // complètement arrêté avant la lecture (pour agir pendant ce temps : panneau de balade, toucher, boutons)
    if (v && v.pauseMic) v.pauseMic(run); else run();
  }

  // pause : le conteur se tait (le micro du téléphone revient alors s'il était coupé) ; reprise : l'étape est relue
  pause() { if (!this.tour) return; this.hush(); this.setPlaying(false); this.paused = true; }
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
    this.tour = null;
    if (this.el) this.el.style.display = 'none';
    if (this.saved) { setState(this.saved); this.saved = null; }
    if (this.app.cultures) this.app.cultures.hide();
    this.app.releaseHold();
    if (!silent && this.app.showToast) this.app.showToast('Fin de la balade', 2000);
  }
}
