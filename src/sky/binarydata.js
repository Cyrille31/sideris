// Étoiles doubles liées par la gravitation : orbites apparentes de B autour de A (éléments publiés, voir LICENSE).
// P période (années), a demi-grand axe (″), e excentricité, i inclinaison, O nœud, w argument du périastre (°, pour B),
// T passage au périastre (année) ; m, bv : magnitudes et couleurs de A et B ; M : masses (Soleil) ; hip : étoile A
// du catalogue ; C : troisième étoile, immobile (″ nord, est par rapport à A ; m : éclat à l'écran) ; also : composante B si elle y a son propre numéro
export const BINARIES = [
  { hip: 32349, name: 'Sirius', b: 'naine blanche', P: 50.1284, a: 7.4957, e: 0.59142, i: 136.336, O: 45.4, w: 149.161, T: 1994.5715, m: [-1.46, 8.44], bv: [0.0, -0.03], M: [2.063, 1.018] },
  { hip: 37279, name: 'Procyon', b: 'naine blanche', P: 40.84, a: 4.3075, e: 0.39785, i: 31.408, O: 100.683, w: 89.23, T: 1968.076, m: [0.37, 10.7], bv: [0.42, 0.0], M: [1.478, 0.592] },
  { hip: 71683, also: 71681, name: 'Alpha du Centaure', b: 'étoile orangée', P: 79.762, a: 17.493, e: 0.51947, i: 79.243, O: 205.073, w: 231.519, T: 1955.564, m: [-0.01, 1.35], bv: [0.71, 0.9], M: [1.079, 0.909] },
  { hip: 26727, name: 'Alnitak', b: 'deux étoiles bleues, et une troisième plus loin', P: 1508.6, a: 2.728, e: 0.07, i: 72, O: 155.5, w: 47.3, T: 2070.6, m: [1.88, 3.7], bv: [-0.2, -0.19], M: [47, 16], C: { n: 56.7, e: 9.7, m: 6.5 } },
  { hip: 104214, also: 104217, name: '61 du Cygne', b: 'naine orangée', P: 678, a: 24.272, e: 0.49, i: 51, O: 178, w: 149, T: 1709, m: [5.2, 6.05], bv: [1.07, 1.31], M: [0.7, 0.63] },
  { hip: 88601, name: '70 d’Ophiuchus', b: 'naine orangée', P: 88.38, a: 4.554, e: 0.4992, i: 121.16, O: 302.12, w: 14, T: 1984.32, m: [4.2, 6.0], bv: [0.78, 1.15], M: [0.9, 0.7] },
  { hip: 36850, name: 'Castor', b: 'étoile blanche', P: 459.1, a: 6.722, e: 0.3382, i: 115.107, O: 41.3, w: 249.5, T: 1959.6, m: [1.93, 2.97], bv: [0.03, 0.04], M: [2.76, 2.2] },
  { hip: 61941, name: 'Porrima', b: 'étoile presque jumelle', P: 168.93, a: 3.662, e: 0.8825, i: 148.82, O: 33.79, w: 256.5, T: 2005.438, m: [3.48, 3.5], bv: [0.36, 0.36], M: [1.4, 1.35] },
  { hip: 3821, name: 'Êta de Cassiopée', b: 'naine orangée', P: 480, a: 11.994, e: 0.497, i: 34.76, O: 278.42, w: 88.59 + 180, T: 1889.6, m: [3.46, 7.51], bv: [0.57, 1.39], M: [0.97, 0.57] },
  { hip: 72659, name: 'Xi du Bouvier', b: 'naine orangée', P: 151.6, a: 4.94, e: 0.51, i: 139, O: 347, w: 203, T: 1909.3, m: [4.7, 6.97], bv: [0.73, 1.17], M: [0.9, 0.66] },
  { hip: 81693, name: 'Zêta d’Hercule', b: 'naine jaune', P: 34.45, a: 1.33, e: 0.46, i: 131, O: 50, w: 111, T: 1967.7, m: [2.95, 5.4], bv: [0.62, 0.75], M: [1.45, 0.98] },
  { hip: 24608, name: 'Capella', b: 'deux géantes jaunes', P: 104.0216 / 365.25, a: 0.056442, e: 0.00089, i: 137.156, O: 40.522, w: 342.6, T: 1990.699, m: [0.86, 0.8], bv: [0.88, 0.7], M: [2.57, 2.48] },
];
export const D = Math.PI / 180;
// position de B par rapport à A (″ : nord, est) à l'année donnée
export function relOrbit(o, year) {
  let M = ((year - o.T) / o.P) % 1; M = (M < 0 ? M + 1 : M) * 2 * Math.PI;
  let E = o.e > 0.8 ? Math.PI : M;
  for (let k = 0; k < 40; k++) { const d = (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
  const X = Math.cos(E) - o.e, Y = Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  const cw = Math.cos(o.w * D), sw = Math.sin(o.w * D), cO = Math.cos(o.O * D), sO = Math.sin(o.O * D), ci = Math.cos(o.i * D);
  return { n: o.a * (X * (cw * cO - sw * sO * ci) + Y * (-sw * cO - cw * sO * ci)), e: o.a * (X * (cw * sO + sw * cO * ci) + Y * (-sw * sO + cw * cO * ci)) };
}
