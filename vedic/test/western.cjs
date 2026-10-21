globalThis.Astronomy = require('../vendor/astronomy.min.js');
require('../js/astro.js'); require('../js/western.js');
const W = globalThis.Western, J = globalThis.Jyotish;
let bad = 0;
for (const [lat, lon, iso] of [[28.61, 77.21, '1990-05-17T03:40:00Z'], [51.5, -0.12, '1975-11-02T18:05:00Z'], [-33.87, 151.21, '2001-08-09T22:30:00Z'], [40.71, -74, '1969-07-20T20:17:00Z'], [64.1, -21.9, '2000-01-01T00:00:00Z']]) {
  const n = W.natal(new Date(iso), lat, lon);
  const c = n.cusps;
  let tot = 0; for (let i = 0; i < 12; i++) tot += J.norm(c[(i + 1) % 12] - c[i]);
  const ok = Math.abs(tot - 360) < 1e-6;
  if (!ok) bad++;
  console.log(ok ? 'PASS' : 'FAIL', 'cusps ordered', lat, n.system, c.map((x) => J.SIGNS[J.signOf(x)].slice(0, 3) + Math.floor(J.degInSign(x))).join(' '));
}
// Known: 1969-07-20 20:17Z Sun ~27°52' Cancer tropical
const n = W.natal(new Date('1969-07-20T20:17:00Z'), 40.71, -74);
console.log('Sun', J.SIGNS[n.pts.Sun.sign], n.pts.Sun.deg.toFixed(2), 'Pluto', J.SIGNS[n.pts.Pluto.sign], n.pts.Pluto.deg.toFixed(1), 'aspects', n.aspects.length);
console.log(W.interpret(n).balance);
const t = Date.now(); const ms = W.milestones(n); console.log('milestones ms', Date.now() - t);
console.log(ms.map((m) => m.age.toFixed(1) + ' ' + m.name).join(' | '));
console.log(W.transitsNow(n, new Date('2026-10-21')).list.slice(0, 5).map((x) => x.text));
console.log(W.progressions(n, new Date('2026-10-21')));
process.exit(bad);
