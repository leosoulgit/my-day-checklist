// Sanity checks for the astronomy core. Run: node vedic/test/verify.cjs
globalThis.Astronomy = require('../vendor/astronomy.min.js');
require('../js/astro.js');
const J = globalThis.Jyotish;
let fail = 0;
function check(label, cond, info) { console.log((cond ? 'PASS ' : 'FAIL ') + label + (info ? '  ' + info : '')); if (!cond) fail++; }
function ingress(planet, sign, from, to) {
  const tl = J.signTimeline(planet, new Date(from), new Date(to), 1);
  const seg = tl.find((s) => s.sign === sign && s.start.getTime() > new Date(from).getTime());
  return seg && seg.start;
}
const near = (d, iso, hours) => d && Math.abs(d - new Date(iso)) < hours * 3600e3;

const ay = J.trueAyanamsa(globalThis.Astronomy.MakeTime(new Date('2000-01-01T12:00:00Z')));
check('Lahiri ayanamsa J2000 ≈ 23°51\'11"', Math.abs(ay - 23.8531) < 0.002, J.fmtDeg(ay));
let d = ingress('Sun', 9, '2024-01-10', '2024-01-20');
check('Makar Sankranti 2024 (Sun→Capricorn ~2024-01-15 02:4x IST)', near(d, '2024-01-14T21:13Z', 1), d && d.toISOString());
d = ingress('Saturn', 10, '2023-01-01', '2023-02-01');
check('Saturn→Aquarius 2023-01-17 (~18:0x IST)', near(d, '2023-01-17T12:30Z', 6), d && d.toISOString());
d = ingress('Jupiter', 1, '2024-04-20', '2024-05-10');
check('Jupiter→Taurus 2024-05-01 (~17:2x IST)', near(d, '2024-05-01T12:00Z', 8), d && d.toISOString());
d = ingress('Rahu', 11, '2023-10-01', '2023-11-30');
check('Rahu (mean)→Pisces 2023-10-30', near(d, '2023-10-30T09:00Z', 30), d && d.toISOString());

// Ascendant cross-check: the ecliptic point at the computed Lagna must be on the eastern horizon.
const A = globalThis.Astronomy;
for (const [lat, lon, iso] of [[28.61, 77.21, '1990-05-17T03:40:00Z'], [51.5, -0.12, '1975-11-02T18:05:00Z'], [-33.87, 151.21, '2001-08-09T22:30:00Z'], [60.17, 24.94, '1984-02-12T07:00:00Z']]) {
  const t = A.MakeTime(new Date(iso));
  const sid = J.ascendant(t, lat, lon);
  const trop = sid + J.trueAyanamsa(t);
  const eps = A.e_tilt(t).tobl * Math.PI / 180, L = trop * Math.PI / 180;
  const ra = Math.atan2(Math.sin(L) * Math.cos(eps), Math.cos(L)) * 12 / Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(eps)) * 180 / Math.PI;
  const hor = A.Horizon(t, new A.Observer(lat, lon, 0), (ra + 24) % 24, dec, null);
  check(`Lagna on eastern horizon @${lat},${lon}`, Math.abs(hor.altitude) < 0.05 && hor.azimuth < 180, `alt=${hor.altitude.toFixed(4)} az=${hor.azimuth.toFixed(1)} lagna=${J.SIGNS[J.signOf(sid)]} ${J.fmtDeg(J.degInSign(sid))}`);
}

const ch = J.computeChart({ utc: new Date('1990-05-17T03:40:00Z'), lat: 28.61, lon: 77.21 });
const total = ch.ashtakavarga.sav.reduce((a, b) => a + b, 0);
check('Sarvashtakavarga totals 337', total === 337, String(total));
const bavT = Object.fromEntries(Object.entries(ch.ashtakavarga.bav).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0)]));
check('BAV totals 48/49/39/54/56/52/39', JSON.stringify(Object.values(bavT)) === '[48,49,39,54,56,52,39]', JSON.stringify(bavT));
const md = ch.dasha.maha;
check('Dasha sequence spans 120 years', Math.abs((md[9].start - md[0].start) / (J.YEAR_DAYS * J.DAY_MS) - 120) < 1e-6);
check('Navamsa of 0° Taurus is Capricorn', J.vargaSign(30, 9) === 9);
check('Kolkata 1943 war-time offset (+6:30) honoured', J.localToUtc(1943, 6, 1, 12, 0, 'Asia/Kolkata').toISOString() === '1943-06-01T05:30:00.000Z', J.localToUtc(1943, 6, 1, 12, 0, 'Asia/Kolkata').toISOString());
for (const p of J.PLANETS) console.log('   ', p.padEnd(8), J.SIGNS[ch.planets[p].sign].padEnd(12), J.fmtDeg(ch.planets[p].deg), ch.planets[p].retro ? 'R' : '', ch.planets[p].nakshatra.name);
process.exit(fail ? 1 : 0);
