// Balades en photos : trois thèmes à travers les images haute définition (voir sky/hdphotos.js)
const show = { dso: true, photos: true, hdPhotos: true, constArt: false, constLines: true, planets: false, gridAz: false, gridEq: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false };

export const DEEPSKY = [
  {
    id: 'vie', title: 'La vie des étoiles', icon: '🌟', hd: true, night: true, show,
    sub: 'De la naissance dans un nuage à l\'explosion finale, en photos : Piliers de la création, disques où naissent des planètes, Hélice, Crabe…',
    steps: [
      { t: 'Falaises cosmiques', k: 'dso', text: 'Tout commence dans un nuage de gaz et de poussière. Voici les Falaises cosmiques, dans la Carène, vues par le télescope Hubble. D\'un côté, de jeunes étoiles brûlantes rongent le nuage et y creusent une immense bulle.' },
      { t: 'Piliers de la création', k: 'dso', text: 'Les Piliers de la création, dans la nébuleuse de l\'Aigle. Ces colonnes mesurent plusieurs années-lumière. Au bout de leurs doigts, le gaz est si dense qu\'il s\'effondre sous son propre poids : des étoiles s\'y forment.' },
      { t: 'L1527', k: 'dso', text: 'Voici un bébé étoile, dans le Taureau, à 460 années-lumière. Il n\'a que cent mille ans. On ne le voit pas : il est caché au centre du sablier, dans un disque de poussière qui le nourrit. Notre Soleil a dû ressembler à cela.' },
      { t: 'HH 211', k: 'dso', text: 'Une étoile qui naît avale beaucoup de matière, mais elle en recrache aussi. Deux jets partent à toute vitesse, dans deux directions opposées, et percutent le gaz alentour en le faisant briller.' },
      { t: 'HH 30', k: 'dso', text: 'Ici, le disque se présente par la tranche. C\'est la bande sombre entre les deux nuages clairs. L\'étoile est cachée derrière, et un jet très fin s\'en échappe à angle droit.' },
      { t: 'AS 209', k: 'dso', text: 'Le même genre de disque, vu presque de face, par les antennes du réseau ALMA, au Chili. Il a environ un million d\'années. Les sillons sombres ont sans doute été creusés par des planètes en train de naître.' },
      { t: 'Anneau de Fomalhaut', k: 'dso', text: 'Quelques centaines de millions d\'années plus tard, le disque s\'est presque vidé. Autour de Fomalhaut, une étoile bien visible à l\'œil nu, il reste un fin anneau de débris glacés, un peu comme notre ceinture de Kuiper.' },
      { t: 'M45', k: 'dso', text: 'Les étoiles naissent rarement seules. Les Pléiades sont des sœurs d\'environ cent millions d\'années. Elles vont maintenant passer l\'essentiel de leur vie à briller tranquillement. Pour notre Soleil, cela dure dix milliards d\'années.' },
      { t: 'NGC 7293', f: 2, k: 'dso', text: 'Une étoile comme le Soleil finit en douceur. Elle gonfle, puis souffle ses couches de gaz dans l\'espace. Voici la nébuleuse de l\'Hélice. Au centre, il ne reste qu\'une braise de la taille de la Terre : une naine blanche.' },
      { t: 'WR 124', k: 'dso', text: 'Les étoiles très massives, elles, vivent vite et finissent mal. Celle-ci, une trentaine de fois plus lourde que le Soleil au départ, perd déjà son enveloppe par grandes bouffées. Un jour, elle explosera.' },
      { t: 'M1', k: 'dso', text: 'En l\'an 1054, des astronomes chinois ont noté une étoile nouvelle, visible en plein jour. C\'était une explosion. En voici les débris : la nébuleuse du Crabe. Au centre, un astre pas plus grand qu\'une ville tourne trente fois par seconde.' },
      { t: 'Cassiopée A', k: 'dso', text: 'Cassiopée A, une autre étoile explosée, il y a environ trois cent cinquante ans. Le gaz éjecté contient de l\'oxygène et du fer. Il se mêlera à d\'autres nuages, d\'où naîtront d\'autres étoiles, et peut-être d\'autres mondes. Le fer de notre sang vient de là.' },
    ],
  },
  {
    id: 'galaxies', title: 'Les plus belles galaxies', icon: '🌀', hd: true, night: true, show,
    sub: 'Spirales, collisions et anneaux, jusqu\'aux galaxies les plus lointaines, en photos',
    steps: [
      { t: 'M31', k: 'dso', text: 'La galaxie d\'Andromède, notre grande voisine. Sa lumière a mis deux millions et demi d\'années à venir jusqu\'à nous. À l\'œil nu, par une nuit bien noire, c\'est une petite tache pâle.' },
      { t: 'M33', k: 'dso', text: 'La galaxie du Triangle, à près de trois millions d\'années-lumière. Plus petite, plus légère, elle est semée de taches roses : des nuages où naissent des étoiles.' },
      { t: 'M51', k: 'dso', text: 'La galaxie du Tourbillon, sous la queue de la Grande Ourse. Ses deux grands bras semblent dessinés au compas. La petite galaxie au bout de l\'un d\'eux passe tout près, et son attraction les a sans doute renforcés.' },
      { t: 'M101', k: 'dso', text: 'La galaxie du Moulinet, vue bien de face. Elle est presque deux fois plus large que la nôtre. Ses bras ne sont pas réguliers : des voisines l\'ont un peu bousculée.' },
      { t: 'M104', f: 1.4, k: 'dso', text: 'Le Sombrero, dans la Vierge. Nous la voyons presque par la tranche : un large anneau de poussière sombre, et un énorme cœur lumineux qui contient des milliards de vieilles étoiles.' },
      { t: 'NGC 1300', f: 3, k: 'dso', text: 'Une spirale barrée, dans l\'Éridan. Une longue barre d\'étoiles traverse son centre, et les bras partent de ses deux bouts. Notre Voie lactée a elle aussi une barre, mais plus courte.' },
      { t: 'M82', k: 'dso', text: 'La galaxie du Cigare, dans la Grande Ourse. En son centre, les étoiles naissent dix fois plus vite que chez nous. Leur souffle chasse le gaz vers le haut et vers le bas, en longs panaches rouges.' },
      { t: 'NGC 4038', f: 2, k: 'dso', text: 'Les Antennes : deux galaxies qui se rentrent dedans. Leurs étoiles ne se touchent presque jamais, tant elles sont espacées. Mais les nuages de gaz, eux, se heurtent et allument des milliers de nouvelles étoiles.' },
      { t: 'NGC 4676', k: 'dso', text: 'Les Souris, avec leurs longues queues. Ce sont aussi deux galaxies, à trois cents millions d\'années-lumière, qui tournent l\'une autour de l\'autre. Elles finiront par n\'en former qu\'une.' },
      { t: 'Galaxie de la Roue de Chariot', k: 'dso', text: 'La Roue de Chariot. Une galaxie plus petite l\'a traversée en plein centre. Comme une pierre jetée dans l\'eau, le choc a lancé une onde, et cet anneau de jeunes étoiles s\'élargit encore.' },
      { t: 'Objet de Hoag', k: 'dso', text: 'L\'Objet de Hoag, à six cents millions d\'années-lumière : une boule d\'étoiles jaunes, puis du vide, puis un anneau bleu presque parfait. On ne sait toujours pas bien comment il s\'est formé.' },
      { t: 'SMACS 0723', k: 'dso', text: 'Et pour finir, le premier champ profond de James Webb. Les petits arcs orangés sont des galaxies très lointaines, étirées par la masse de l\'amas placé devant, qui agit comme une loupe. Certaines nous envoient une lumière vieille de treize milliards d\'années.' },
    ],
  },
  {
    id: 'bestiaire', title: 'Le bestiaire du ciel', icon: '🦋', hd: true, night: true, show,
    sub: 'Cheval, chat, papillon, clown, carré… : les formes les plus étonnantes, en photos',
    steps: [
      { t: 'IC 434', k: 'dso', text: 'La Tête de Cheval, dans Orion, photographiée par le télescope Euclid. Ce n\'est qu\'un nuage de poussière sombre, qui se découpe devant un voile de gaz lumineux. Il est en train de s\'user, et disparaîtra dans quelques millions d\'années.' },
      { t: 'NGC 6302', k: 'dso', text: 'Le Papillon, dans le Scorpion. Ses ailes sont deux jets de gaz, chauffés par une étoile mourante parmi les plus chaudes que l\'on connaisse. Elle est cachée au centre, derrière un anneau de poussière.' },
      { t: 'NGC 6543', k: 'dso', text: 'L\'Œil de Chat, dans le Dragon. Une étoile en fin de vie a soufflé ses couches une à une, à intervalles réguliers. Elles s\'emboîtent maintenant comme les pelures d\'un oignon.' },
      { t: 'NGC 2392', k: 'dso', text: 'La nébuleuse du Clown, dans les Gémeaux. On y voyait un visage entouré d\'une collerette. C\'est encore une étoile mourante : les filaments orangés de la collerette sont du gaz étiré par son vent.' },
      { t: 'Nébuleuse du Sablier', k: 'dso', text: 'Le Sablier. Le gaz s\'échappe par les deux côtés, serré à la taille par un anneau plus dense. Au milieu, on croit voir un œil qui nous regarde.' },
      { t: 'Nébuleuse du Spirographe', k: 'dso', text: 'Le Spirographe, dans le Lièvre. On dirait un dessin tracé avec ce jouet à roues dentées. L\'origine de ces fines dentelles reste mal comprise.' },
      { t: 'Rectangle rouge', k: 'dso', text: 'Le Rectangle rouge, dans la Licorne. Deux étoiles y tournent l\'une autour de l\'autre, dans un épais disque de poussière. Il oblige le gaz à sortir en deux cônes, que nous voyons de côté : cela dessine un X, avec des barreaux, comme une échelle.' },
      { t: 'Carré rouge (MWC 922)', k: 'dso', text: 'Encore plus étonnant, le Carré rouge, autour de l\'étoile chaude MWC 922, à environ cinq mille années-lumière. Attention, ceci est un dessin, fait d\'après l\'image infrarouge des télescopes Palomar et Keck. On pense à deux cônes de gaz, pointe contre pointe, vus de côté.' },
      { t: 'NGC 7635', k: 'dso', text: 'La Bulle, dans Cassiopée. Une étoile bien plus lourde que le Soleil souffle un vent si puissant qu\'il gonfle le gaz autour d\'elle. Cette bulle mesure sept années-lumière.' },
      { t: 'Nébuleuse du Boomerang', k: 'dso', text: 'Le Boomerang, dans le Centaure. C\'est l\'endroit naturel le plus froid que l\'on connaisse : un degré seulement au-dessus du zéro absolu. Le gaz s\'y détend si vite qu\'il se refroidit, comme celui d\'un aérosol.' },
      { t: 'V838 Monocerotis', k: 'dso', text: 'En 2002, l\'étoile V838 de la Licorne s\'est mise à briller des centaines de milliers de fois plus que le Soleil. Ces volutes ne sont pas une explosion : c\'est l\'éclair qui se propage et éclaire, l\'une après l\'autre, des poussières déjà là.' },
      { t: 'Arp 273', k: 'dso', text: 'Et une rose pour terminer. Deux galaxies, dans Andromède, à trois cents millions d\'années-lumière. La plus petite a sans doute traversé la plus grande, et ses bras se sont ouverts comme des pétales.' },
    ],
  },
];
