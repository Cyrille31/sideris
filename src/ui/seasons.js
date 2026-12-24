// Les quatre balades « ciel à l'œil nu ». Entre accolades, dans le texte : ce qui s'affiche (+) ou s'efface (-) à cet
// endroit du récit (voir src/sky/guide.js) ; « V … » tourne la vue. lst : heure sidérale du ciel montré.
const RAW = [
  {
    id: 'hiver', title: 'Le ciel d\'hiver à l\'œil nu', icon: '❄️', date: [1, 18], lst: 6,
    sub: 'Orion et son baudrier, Sirius, Aldébaran, les Pléiades, les Gémeaux, le grand hexagone d\'hiver',
    steps: [
      { v: 'Ori', text: 'Un soir d\'hiver, loin des lampes. Tournez-vous vers le sud. Pour l\'instant, aucun tracé, comme dehors. Cherchez trois étoiles bien alignées, serrées, de même éclat. {+G Alnitak>Alnilam>Mintaka} Les voici : c\'est le baudrier d\'Orion, le meilleur repère de l\'hiver.' },
      { v: 'Ori', text: 'Autour du baudrier, quatre étoiles forment un grand rectangle. {-G;+C Ori} Voici Orion, le chasseur. {+S Betelgeuse Rigel} En haut à gauche, Bételgeuse, orangée. En bas à droite, Rigel, blanche. {+A Ori} Avec le dessin, on voit ses épaules, sa ceinture et ses jambes. {-A} Effaçons le dessin : les étoiles suffisent.' },
      { v: 'Ori,CMa', text: 'Le baudrier est aussi une flèche. {+G Mintaka>Alnitak>Sirius} Prolongez-le vers la gauche, en descendant : {+S Sirius} vous tombez sur Sirius, l\'étoile la plus brillante de toute la nuit. {-G;+C CMa} Elle appartient au Grand Chien, {+A CMa} qui suit fidèlement le chasseur. {-A}' },
      { v: 'Ori,Aldebaran,Alcyone', text: 'Prolongez maintenant le baudrier de l\'autre côté, vers la droite, en montant. {+G Alnitak>Mintaka>Aldebaran>Alcyone;+S Aldebaran} Vous passez près d\'Aldébaran, l\'œil orangé du Taureau, puis vous arrivez aux Pléiades, un petit groupe serré. {-G;+C Tau} Combien d\'étoiles y voyez-vous ? Six ou sept, le plus souvent. {+A Tau} Le Taureau fonce vers Orion. {-A}' },
      { v: 'Ori,Gem', text: 'Partez de Rigel, passez par Bételgeuse, et continuez tout droit vers le haut. {+G Rigel>Betelgeuse>Castor} Vous arrivez aux Gémeaux. {+S Castor Pollux} Leurs têtes sont deux étoiles voisines, Castor et Pollux. {-G;+C Gem;+A Gem} Leurs corps descendent vers Orion. {-A}' },
      { v: 'Tau,Aur,Castor', text: 'Levez la tête, presque au-dessus de vous. {+S Capella} Cette étoile jaune très brillante est Capella, la chèvre. {+C Aur} Elle est dans le Cocher, un grand pentagone facile à reconnaître. {+A Aur} Le cocher porte la chèvre sur son épaule. {-A}' },
      { v: 'Betelgeuse,Sirius,Procyon', text: 'À gauche d\'Orion, une autre étoile brillante est presque seule : {+S Procyon} Procyon, {+C CMi} dans le Petit Chien. {+G Betelgeuse>Sirius>Procyon>Betelgeuse} Bételgeuse, Sirius et Procyon forment le triangle d\'hiver, aux trois côtés presque égaux.' },
      { v: 'Rigel,Sirius,Procyon,Pollux,Capella,Aldebaran', text: 'Prenons du recul. {-G;-C;+G Rigel>Sirius>Procyon>Pollux>Capella>Aldebaran>Rigel} Rigel, Sirius, Procyon, Pollux, Capella, Aldébaran : c\'est le grand hexagone d\'hiver, avec Bételgeuse à l\'intérieur. Aucune autre région du ciel ne réunit autant d\'étoiles brillantes.' },
      { v: 'Ori,Sirius,Aldebaran', wait: 12, text: 'À vous, maintenant. {-G;-C;-S;-A} Tout est effacé. Retrouvez le baudrier, puis Sirius, Aldébaran et les Pléiades. Prenez votre temps.' },
      { v: 'Rigel,Sirius,Procyon,Pollux,Capella,Aldebaran', text: 'Voici la réponse. {+C Ori CMa CMi Tau Gem Aur;+S Betelgeuse Rigel Sirius Procyon Castor Pollux Capella Aldebaran} Dehors, commencez toujours par le baudrier : tout le ciel d\'hiver en découle. Et si une étoile brillante manque sur la carte, c\'est sans doute une planète. {+A Ori CMa CMi Tau Gem Aur}' },
    ],
  },
  {
    id: 'printemps', title: 'Le ciel de printemps à l\'œil nu', icon: '🌸', date: [5, 8], lst: 12.6,
    sub: 'La Grande Casserole, l\'étoile Polaire, le grand arc vers Arcturus et Spica, le Lion, le triangle de printemps',
    steps: [
      { v: 'UMa', text: 'Un soir de printemps. Regardez très haut, presque au-dessus de votre tête. Sept étoiles dessinent une casserole. {+G Alkaid>Mizar>Alioth>Megrez>Phecda>Merak>Dubhe>Megrez} La voici : trois étoiles pour le manche, quatre pour le récipient. On la voit toute l\'année, et c\'est le point de départ de cette balade.' },
      { v: 'UMa', text: 'La casserole n\'est qu\'une partie d\'une constellation plus grande, {-G;+C UMa} la Grande Ourse. {+A UMa} Le manche est sa queue, bien longue pour une ourse. {-A;+S Mizar} Regardez Mizar, au milieu du manche : une bonne vue lui trouve une petite compagne, Alcor.' },
      { v: 'Merak,Dubhe,UMi', text: 'Prenez les deux étoiles du bord de la casserole, à l\'opposé du manche. {+G Merak>Dubhe>Polaris} Prolongez cinq fois leur écart : {+S Polaris} voici l\'étoile Polaire. Elle n\'est pas très brillante, mais elle ne bouge pas : sous elle, c\'est le nord. {-G;+C UMi;+A UMi} Elle termine la queue de la Petite Ourse. {-A}' },
      { v: 'Mizar,Arcturus,Spica', text: 'Revenons au manche de la casserole. Il est courbé : suivez cette courbe. {+G Alioth>Mizar>Alkaid>Arcturus} Vous arrivez à une étoile orangée très brillante, {+S Arcturus} Arcturus. Continuez le même arc : {+G Arcturus>Spica;+S Spica} voici Spica, l\'Épi, blanche et bleutée. Retenez : l\'arc mène à Arcturus, puis pique vers Spica.' },
      { v: 'Boo,Vir', text: 'Arcturus est au pied du Bouvier, {-G;+C Boo} qui ressemble à un cerf-volant. {+A Boo} C\'est le gardien des ourses. {-A;+C Vir} Spica est dans la Vierge, grande mais discrète. {+A Vir} Elle tient un épi de blé, et Spica en marque la place. {-A}' },
      { v: 'Megrez,Leo', text: 'Retour à la casserole. Imaginez que son fond est percé : l\'eau coule sur le dos du Lion. {+G Megrez>Phecda>Regulus} Descendez depuis le récipient, vers le sud-ouest. {-G;+C Leo;+S Regulus Denebola} Voici le Lion : un point d\'interrogation à l\'envers pour la crinière, avec Régulus, son cœur, tout en bas. À l\'autre bout, Dénébola, la queue. {+A Leo} Il est couché, la tête haute. {-A}' },
      { v: 'Arcturus,Spica,Denebola', text: '{-C} Effaçons les lignes. {+G Arcturus>Spica>Denebola>Arcturus} Arcturus, Spica et Dénébola forment le triangle de printemps. Ici, le ciel paraît vide : nous regardons hors de notre Galaxie, là où les étoiles sont rares. Les télescopes y trouvent des milliers d\'autres galaxies.' },
      { v: 'Arcturus,CrB', text: 'À gauche d\'Arcturus, cherchez un petit demi-cercle d\'étoiles. {-G;+C CrB;+S Alphecca} C\'est la Couronne Boréale, petite mais très jolie, avec sa perle, Alphecca. {+C Boo;+A CrB} Elle est juste à côté du Bouvier. {-A}' },
      { v: 'Alkaid,Regulus,Spica,Arcturus', wait: 12, text: 'À vous, maintenant. {-G;-C;-S;-A} Tout est effacé. Partez de la casserole, très haut. Suivez l\'arc jusqu\'à Arcturus et Spica, puis retrouvez le Lion. Prenez votre temps.' },
      { v: 'Alkaid,Regulus,Spica,Arcturus', text: 'Voici la réponse. {+G Alioth>Mizar>Alkaid>Arcturus>Spica;+C UMa Boo Vir Leo CrB;+S Arcturus Spica Regulus Denebola} La casserole donne le nord, l\'arc donne Arcturus et Spica, et le Lion est sous son fond. {+A UMa Boo Vir Leo CrB} Avec elle, vous ne serez jamais perdu au printemps.' },
    ],
  },
  {
    id: 'etenu', title: 'Le ciel d\'été à l\'œil nu', icon: '☀️', date: [8, 6], lst: 18.5,
    sub: 'Le triangle d\'été, la Lyre, le Cygne, l\'Aigle, la Voie lactée, le Scorpion et le Sagittaire',
    steps: [
      { v: 'Vega,Deneb,Altair', text: 'Une nuit d\'été, allongé dans l\'herbe. Regardez très haut, vers le sud-est. Trois étoiles brillantes ressortent. {+S Vega} La plus vive, presque au-dessus de vous, est Véga. {+S Deneb} Deneb, un peu plus à l\'est. {+S Altair} Et Altaïr, plus bas. {+G Vega>Deneb>Altair>Vega} C\'est le triangle d\'été, le grand repère de la saison.' },
      { v: 'Vega,Cyg', text: 'Chaque sommet appartient à une constellation. {-G;+C Lyr} Véga est dans la Lyre : un petit parallélogramme accroché à l\'étoile. {+A Lyr} C\'est l\'instrument d\'Orphée. {-A;+C Cyg} Deneb est la queue du Cygne, une grande croix. {+A Cyg} Le cou tendu, il vole le long de la Voie lactée. {-A}' },
      { v: 'Cyg,Aql', text: 'Altaïr est le cœur de l\'Aigle. {+C Aql} On la reconnaît à ses deux petites voisines, une de chaque côté. {+A Aql} L\'Aigle remonte vers le Cygne. {-A;-L} Effaçons les lignes. Voyez-vous cette bande pâle qui traverse le triangle ? C\'est la Voie lactée : des milliards d\'étoiles, trop lointaines pour être séparées à l\'œil nu.' },
      { v: 'Aql,Sgr', text: 'Suivez-la vers le bas, jusqu\'à l\'horizon sud. {-N;+C Sgr} Voici le Sagittaire. On y voit surtout une théière, avec son anse à gauche et son bec à droite. {+A Sgr} Les anciens y voyaient un centaure qui tire à l\'arc. {-A} Le centre de notre Galaxie est juste à côté du bec. C\'est là que la Voie lactée est la plus large.' },
      { v: 'Sgr,Sco', text: 'À droite de la théière, bas sur l\'horizon, {+S Antares} une étoile rouge : Antarès, le rival de Mars. {+C Sco} C\'est le cœur du Scorpion. {+A Sco} Sa queue se recourbe au ras de l\'horizon. {-A} Depuis la France, on ne la voit bien que l\'été, avec un horizon dégagé.' },
      { v: 'UMa,Polaris', text: 'Tournons-nous vers le nord-ouest. {-C;-S;+G Alkaid>Mizar>Alioth>Megrez>Phecda>Merak>Dubhe>Megrez} La Grande Casserole descend, le manche vers le haut. {+G Merak>Dubhe>Polaris;+S Polaris} Ses deux étoiles du bord montrent toujours la Polaire, et donc le nord. {+C UMa UMi}' },
      { v: 'Vega,Arcturus', text: 'Suivez le manche : {-G;+G Mizar>Alkaid>Arcturus;+S Arcturus} vous retrouvez Arcturus, l\'orangée, à l\'ouest. {-G;+S Vega;+G Arcturus>Vega} Tirez un trait d\'Arcturus à Véga. {+C CrB} Vous traversez d\'abord la Couronne Boréale, un petit demi-cercle, {+C Her} puis Hercule, au corps en trapèze. {+A Her CrB} Le héros a la tête en bas. {-A;-G}' },
      { v: 'Vega,Deneb,Altair', wait: 12, text: 'À vous, maintenant. {-G;-C;-S;-A} Tout est effacé. Retrouvez les trois étoiles du triangle, puis la croix du Cygne à l\'intérieur. Prenez votre temps.' },
      { v: 'Vega,Deneb,Altair', text: 'Voici la réponse. {+G Vega>Deneb>Altair>Vega;+S Vega Deneb Altair;+C Lyr Cyg Aql} Véga, Deneb, Altaïr. Deux petites constellations se cachent tout près : {+C Del Sge} le Dauphin et la Flèche. {+A Lyr Cyg Aql Del Sge} Par une nuit bien noire, gardez du temps pour la Voie lactée. Et vers le 12 août, guettez les étoiles filantes.' },
    ],
  },
  {
    id: 'automne', title: 'Le ciel d\'automne à l\'œil nu', icon: '🍂', date: [11, 6], lst: 23.9,
    sub: 'Le W de Cassiopée, le grand carré de Pégase, la galaxie d\'Andromède, Persée, Fomalhaut',
    steps: [
      { v: 'Cas', text: 'Un soir d\'automne. Regardez presque au-dessus de vous, côté nord. Cinq étoiles dessinent un W, ou un M selon la façon dont on se tourne. {+G Caph>Schedar>Navi>Ruchbah>Segin} Le voici. {-G;+C Cas} C\'est Cassiopée, {+A Cas} la reine assise sur son trône. {-A}' },
      { v: 'Cas,Polaris', text: 'En cette saison, la Grande Casserole rase l\'horizon et se cache souvent. C\'est Cassiopée qui montre le nord. {+G Navi>Polaris} Partez de la pointe centrale du W et descendez vers le nord : {+S Polaris} voici la Polaire. {-G;+C UMi} Elle ne se couche jamais sous nos latitudes, Cassiopée non plus.' },
      { v: 'Peg,Alpheratz', text: 'Retournez-vous vers le sud, et regardez très haut. Cherchez quatre étoiles qui forment un carré, grand et presque vide. {+G Scheat>Markab>Algenib>Alpheratz>Scheat} C\'est le grand carré de Pégase. {-G;+C Peg} Le cheval ailé vole la tête en bas : {+A Peg} le carré est son corps, et son cou part vers la droite. {-A}' },
      { v: 'And,Scheat', text: 'Le coin du carré en haut à gauche, Alphératz, appartient déjà à la voisine. {+S Alpheratz Mirach Almach;+G Alpheratz>Mirach>Almach} De là part une ligne de trois étoiles régulièrement espacées. {-G;+C And} C\'est Andromède, {+A And} la princesse enchaînée. {-A}' },
      { v: 'Mirach,M31', text: 'Voici le plus beau défi de la saison. {-L} Partez de Mirach, {+G Mirach>muAnd>M31} et remontez par deux petites étoiles. Tout près de la seconde, une tache floue : {+T M31} la galaxie d\'Andromède. Sa lumière a voyagé deux millions et demi d\'années. Rien de plus lointain ne se voit facilement à l\'œil nu. {-G} Regardez un peu à côté : elle ressort mieux.' },
      { v: 'And,Per', text: 'Continuez la ligne d\'Andromède vers la gauche. {-G;-T;+C Peg And;+G Mirach>Almach>Mirfak;+S Mirfak Algol} Elle vous mène à Persée, le héros qui la délivre. {-G;+C Per;+A Per} Il tient la tête de Méduse, dont l\'œil est Algol. Cette étoile faiblit pendant quelques heures, tous les deux jours et vingt et une heures. {-A}' },
      { v: 'Markab,Fomalhaut', text: 'Revenons au carré. Prenez son côté droit, et prolongez-le vers le bas. {-S;+G Scheat>Markab>Fomalhaut} Bas sur l\'horizon sud, une étoile brillante est toute seule : {+S Fomalhaut} Fomalhaut, {-G;+C PsA} la bouche du Poisson Austral. {+A PsA} Cette région du ciel est pauvre en étoiles brillantes. {-A}' },
      { v: 'Capella,Alcyone,Aldebaran', text: 'Vers l\'est, l\'hiver arrive déjà. {+S Capella} Capella brille au nord-est. {+C Tau;+S Aldebaran} Les Pléiades montent à l\'est, suivies d\'Aldébaran, l\'œil du Taureau. {+C Aur} Dans quelques heures, Orion se lèvera à son tour.' },
      { v: 'Cas,Peg,Mirfak', wait: 12, text: 'À vous, maintenant. {-G;-C;-S;-A} Tout est effacé. Retrouvez le W, le grand carré, puis la ligne d\'Andromède qui part de son coin. Prenez votre temps.' },
      { v: 'Cas,Peg,Mirfak', text: 'Voici la réponse. {+C Cas Peg And Per;+G Scheat>Markab>Algenib>Alpheratz>Scheat;+S Alpheratz Mirach Mirfak} Le W, le carré, Andromède et Persée. {+C Cep;-G} Entre le W et la Polaire se tient Céphée, une petite maison au toit pointu. {+A Cas Peg And Per Cep} Toute la famille de la légende est réunie.' },
    ],
  },
];

// texte sans repères, et repères placés à leur position dans le texte
export const SEASONS = RAW.map((t) => ({
  ...t, group: 'saison', timed: true, guide: true,
  show: { constLines: true, constNames: true, constArt: true, starNames: true, starNameMag: 5, maxStars: 300, photoBright: 0.1, relief: 0, ground: true, atmosphere: true, dsoNames: false, gridEq: false, gridAz: false, ecliptic: false, iss: false, satellites: false, starlink: false, aircraft: false, aurora: false },
  steps: t.steps.map((s) => {
    let text = ''; const marks = [];
    for (const part of s.text.split(/(\{[^}]*\})/)) {
      if (part[0] === '{') for (const cmd of part.slice(1, -1).split(';')) marks.push({ c: text.length, cmd });
      else text += text.endsWith(' ') || !text ? part.trimStart() : part;
    }
    return { ...s, text: text.trim(), marks };
  }),
}));
