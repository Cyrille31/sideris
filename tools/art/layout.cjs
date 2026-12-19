const { chromium } = require('playwright');
const fs = require('fs');
const REFS = ['chinese:039','chinese:032','chinese:304','chinese:093','chinese:003','chinese:026','chinese:097','norse:001','norse:002','norse:003','norse:004','norse:005','norse:006','blackfoot:001','blackfoot:002','blackfoot:003','blackfoot:004','navajo:001','navajo:002','navajo:005','egyptian:005','egyptian:008','egyptian:001','egyptian:017','egyptian:003'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 400, height: 400 } });
  await p.addInitScript(() => { localStorage.clear(); localStorage.setItem('sideris.settings.v1', JSON.stringify({ stereo: false, sensors2d: false, mode: 'earth' })); });
  await p.goto('http://localhost:4173/?autostart');
  await p.waitForTimeout(6000);
  const out = await p.evaluate(async (REFS) => {
    const a = sideris, T = a.stars.constructor, V = a.stars.dir(0).constructor;
    await a.cultures.show(['chinese', 'norse', 'blackfoot', 'navajo', 'egyptian']);
    const names = new Map(a.stars.names.map((n) => [n[0], n[1]]));
    const res = {};
    for (const ref of REFS) {
      const c = a.cultures.get(ref); a.consFit(c);
      const f = c._cen.clone();
      const up = new V(0, 1, 0).addScaledVector(f, -f.y).normalize();
      const right = new V().crossVectors(f, up).normalize();
      const P = (d) => { const k = d.dot(f); return [d.dot(right) / k, d.dot(up) / k]; };
      const hips = [...new Set(c.lines.flat())].filter((h) => a.stars.hipIndex.has(h));
      const pts = hips.map((h) => { const i = a.stars.hipIndex.get(h); const [x, y] = P(a.stars.dir(i)); return { hip: h, x, y, mag: a.stars.mags[i], name: names.get(i) || '' }; });
      let ext = 0; for (const q of pts) ext = Math.max(ext, Math.abs(q.x), Math.abs(q.y));
      ext = Math.max(ext, 0.02);
      const W = 1024, s = (W * 0.32) / ext;  // étoiles dans le carré central (64 %)
      const px = (q) => [Math.round(W / 2 + q[0] * s), Math.round(W / 2 - q[1] * s)];
      for (const q of pts) [q.x, q.y] = px([q.x, q.y]);
      // autres étoiles du cadre (contexte)
      const ctx = [];
      for (let i = 0; i < a.stars.mags.length; i++) { if (a.stars.mags[i] > 4.8) continue; const d = a.stars.dir(i); if (d.dot(f) < 0.5) continue; const [x, y] = px(P(d)); if (x < 0 || y < 0 || x > W || y > W) continue; if (hips.includes(a.stars.hip[i])) continue; ctx.push({ x, y, mag: a.stars.mags[i], name: names.get(i) || '' }); }
      res[ref] = { fr: c.fr, W, pts, lines: c.lines, ctx, basis: { f: f.toArray(), right: right.toArray(), up: up.toArray(), s } };
    }
    return res;
  }, REFS);
  fs.writeFileSync(process.argv[2], JSON.stringify(out));
  await b.close();
})();
