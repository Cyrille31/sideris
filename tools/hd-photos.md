# Photos haute définition (`public/data/hd.json`)

Les images viennent des relevés « HiPS » du CDS de Strasbourg (`alasky.cds.unistra.fr`), chargées par tuiles en zoomant (`src/sky/hdphotos.js`).
`hd.json` ne contient que la liste : `[source, ascension droite, déclinaison, rayon (degrés), nom, autres noms, description, noir]`.
- La source de chaque objet a été choisie à l'œil parmi Hubble, ESO, Euclid, James Webb, Rubin et DESI : les images de communication y sont parfois empilées, avec des cadres visibles.
- `noir` : fond du ciel à retirer ; le mélange devient « éclaircir », pour cacher un cadre.
- `hd/base.py` puis `hd/objets.py` ont produit la liste (ils demandent les cartes de couverture MOC du CDS, non incluses).
- `hd/eso.py <dossier>` ajoute les images de l'ESO (le dossier contient `Moc.fits` du relevé `CDS_P_ESO_EPO`, arrêté en août 2022, et `pylib/` avec mocpy).
- « Carré rouge (MWC 922) » est un dessin fait par le code : la photo de P. Tuthill et J. Lloyd n'est pas libre. Son orientation suppose le nord en haut de l'image publiée.
