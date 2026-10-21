// Smoke test of the full analysis pipeline. Run: node vedic/test/run.cjs
globalThis.Astronomy = require('../vendor/astronomy.min.js');
require('../js/astro.js'); require('../js/data.js'); require('../js/interpret.js');
const J = globalThis.Jyotish, I = globalThis.JyotishInterpret;
const utc = J.localToUtc(1990, 5, 17, 9, 10, 'Asia/Kolkata');
const t0 = Date.now();
const ch = J.computeChart({ utc, lat: 28.61, lon: 77.21 });
const an = I.analyze(ch, { gender: 'male' });
const pr = I.present(an, new Date('2026-10-21T06:00:00Z'));
console.log('ms', Date.now() - t0);
console.log(an.overview.lines.join('\n'));
for (const y of an.yogas) console.log('YOGA', y.name, '|', y.strength);
for (const a of an.areas) console.log('AREA', a.title, a.score, a.rating);
for (const t of an.timeline) console.log('MD', t.lord, t.ageStart.toFixed(1), t.ageEnd.toFixed(1), t.tone);
console.log(an.timeline[2].text); console.log(an.timeline[2].ads[3]);
console.log('SadeSati', an.transitsLife.sadeSati.map((s) => s.start.toISOString().slice(0, 10) + '→' + s.end.toISOString().slice(0, 10)));
console.log(JSON.stringify({ score: pr.dayScore, tara: pr.tara, sade: pr.sadeSati, periods: pr.periods, areaNow: pr.areaNow }, null, 1));
console.log(pr.upcoming.map((u) => u.date.toISOString().slice(0, 10) + ' ' + u.text).join('\n'));
console.log(an.areas.find((a) => a.key === 'career').points.join('\n'));
