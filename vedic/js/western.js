/*
 * Modern (Western) astrology: tropical zodiac, outer planets, Placidus houses,
 * major aspects, current transits to the natal chart, life-cycle milestones and
 * secondary progressions. Computed locally with the same ephemeris.
 */
(function (G) {
  'use strict';
  const A = G.Astronomy, J = G.Jyotish;
  const { SIGNS, norm, signOf, degInSign } = J;
  const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
  const GLYPH = { Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇', Node: '☊', Ascendant: 'AC', Midheaven: 'MC' };
  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;

  const KEY = {
    Sun: 'identity, vitality, purpose', Moon: 'emotions, needs, instincts', Mercury: 'mind, communication, learning', Venus: 'love, values, beauty, money',
    Mars: 'drive, courage, desire, conflict', Jupiter: 'growth, optimism, opportunity', Saturn: 'structure, responsibility, limits, mastery',
    Uranus: 'change, freedom, awakening, disruption', Neptune: 'dreams, spirituality, compassion, confusion', Pluto: 'power, transformation, depth, rebirth',
    Ascendant: 'outer persona and approach to life', Midheaven: 'public role and vocation', Node: 'growth direction',
  };
  const SIGN_W = [
    'bold, pioneering, impatient, direct', 'steady, sensual, loyal, stubborn', 'curious, witty, restless, versatile', 'nurturing, protective, sensitive, moody',
    'expressive, generous, proud, warm', 'analytical, helpful, precise, self-critical', 'diplomatic, aesthetic, relational, indecisive', 'intense, private, magnetic, transformative',
    'adventurous, philosophical, honest, restless', 'ambitious, disciplined, practical, reserved', 'independent, inventive, humanitarian, detached', 'imaginative, compassionate, intuitive, porous',
  ];
  const HOUSE_W = ['self & appearance', 'money & values', 'communication & siblings', 'home & roots', 'creativity, romance & children', 'work, health & routines', 'partnerships', 'shared resources, intimacy & transformation', 'beliefs, travel & higher learning', 'career & reputation', 'friends, groups & hopes', 'the unconscious, solitude & spirituality'];
  const ASPECTS = [
    { name: 'conjunction', angle: 0, orb: 8, nature: 'fuses and intensifies' },
    { name: 'opposition', angle: 180, orb: 8, nature: 'polarises — awareness through others and balance' },
    { name: 'trine', angle: 120, orb: 7, nature: 'flows easily — natural talent' },
    { name: 'square', angle: 90, orb: 7, nature: 'creates friction that drives growth' },
    { name: 'sextile', angle: 60, orb: 5, nature: 'offers opportunity when used' },
  ];

  function tropical(name, time) {
    if (name === 'Sun') return A.SunPosition(time).elon;
    if (name === 'Moon') return A.EclipticGeoMoon(time).lon;
    return A.Ecliptic(A.GeoVector(A.Body[name], time, true)).elon;
  }
  function speed(name, date) {
    const t1 = A.MakeTime(new Date(date.getTime() - J.DAY_MS / 2)), t2 = A.MakeTime(new Date(date.getTime() + J.DAY_MS / 2));
    let d = tropical(name, t2) - tropical(name, t1);
    if (d > 180) d -= 360; if (d < -180) d += 360;
    return d;
  }

  function angles(time, lat, lon) {
    const ramc = norm(A.SiderealTime(time) * 15 + lon);
    const eps = rad(A.e_tilt(time).tobl);
    const th = rad(ramc);
    const asc = norm(deg(Math.atan2(Math.cos(th), -(Math.sin(th) * Math.cos(eps) + Math.tan(rad(lat)) * Math.sin(eps)))));
    const mc = norm(deg(Math.atan2(Math.sin(th), Math.cos(th) * Math.cos(eps))));
    return { asc, mc, ramc, eps };
  }

  /** Placidus cusps; falls back to Porphyry where Placidus is undefined (polar latitudes). */
  function houses(time, lat, lon) {
    const { asc, mc, ramc, eps } = angles(time, lat, lon);
    const cusps = new Array(12);
    cusps[0] = asc; cusps[9] = mc; cusps[6] = norm(asc + 180); cusps[3] = norm(mc + 180);
    const phi = rad(lat);
    const raToLon = (ra) => norm(deg(Math.atan2(Math.sin(rad(ra)), Math.cos(rad(ra)) * Math.cos(eps))));
    let ok = Math.abs(lat) < 66;
    const solve = (f, below) => {
      let lam = raToLon(ramc + (below ? 180 - 90 * f : 90 * f));
      for (let i = 0; i < 40; i++) {
        const dec = Math.asin(Math.sin(eps) * Math.sin(rad(lam)));
        const x = -Math.tan(phi) * Math.tan(dec);
        if (Math.abs(x) > 1) { ok = false; return 0; }
        const dsa = deg(Math.acos(x));
        const ra = below ? ramc + 180 - f * (180 - dsa) : ramc + f * dsa;
        const next = raToLon(ra);
        if (Math.abs(next - lam) < 1e-7) { lam = next; break; }
        lam = next;
      }
      return lam;
    };
    if (ok) {
      cusps[10] = solve(1 / 3, false); cusps[11] = solve(2 / 3, false);
      cusps[1] = solve(2 / 3, true); cusps[2] = solve(1 / 3, true);
    }
    if (!ok) {
      const q1 = norm(cusps[0] - cusps[9]) / 3, q2 = norm(cusps[3] - cusps[0]) / 3;
      cusps[10] = norm(mc + q1); cusps[11] = norm(mc + 2 * q1); cusps[1] = norm(asc + q2); cusps[2] = norm(asc + 2 * q2);
    }
    for (const [a, b] of [[4, 10], [5, 11], [7, 1], [8, 2]]) cusps[a] = norm(cusps[b] + 180);
    return { cusps, asc, mc, system: ok ? 'Placidus' : 'Porphyry (Placidus undefined at this latitude)' };
  }
  function houseOf(lon, cusps) {
    for (let i = 0; i < 12; i++) {
      const a = cusps[i], b = cusps[(i + 1) % 12];
      const span = norm(b - a), d = norm(lon - a);
      if (d < span) return i + 1;
    }
    return 1;
  }

  function positions(date) {
    const time = A.MakeTime(date);
    const out = {};
    for (const b of BODIES) { const l = tropical(b, time); out[b] = { lon: l, sign: signOf(l), deg: degInSign(l), retro: b !== 'Sun' && b !== 'Moon' && speed(b, date) < 0 }; }
    const T = time.tt / 36525;
    const node = norm(125.0445479 - 1934.1362891 * T);
    out.Node = { lon: node, sign: signOf(node), deg: degInSign(node), retro: true };
    return out;
  }

  function sep(a, b) { const d = Math.abs(norm(a - b)); return d > 180 ? 360 - d : d; }
  function aspectBetween(a, b, orbScale) {
    const s = sep(a, b);
    for (const asp of ASPECTS) { const o = Math.abs(s - asp.angle); if (o <= asp.orb * (orbScale || 1)) return { ...asp, exact: o }; }
    return null;
  }

  function natal(utc, lat, lon) {
    const time = A.MakeTime(utc);
    const pos = positions(utc);
    const h = houses(time, lat, lon);
    for (const k of Object.keys(pos)) pos[k].house = houseOf(pos[k].lon, h.cusps);
    const pts = { ...pos, Ascendant: { lon: h.asc, sign: signOf(h.asc), deg: degInSign(h.asc), house: 1 }, Midheaven: { lon: h.mc, sign: signOf(h.mc), deg: degInSign(h.mc), house: 10 } };
    const names = [...BODIES, 'Ascendant', 'Midheaven'];
    const aspects = [];
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const a = names[i], b = names[j];
      if (a === 'Ascendant' && b === 'Midheaven') continue;
      const lum = [a, b].some((x) => x === 'Sun' || x === 'Moon');
      const asp = aspectBetween(pts[a].lon, pts[b].lon, lum ? 1.1 : (['Ascendant', 'Midheaven'].includes(a) || ['Ascendant', 'Midheaven'].includes(b) ? 0.7 : 1));
      if (asp) aspects.push({ a, b, ...asp });
    }
    aspects.sort((x, y) => x.exact - y.exact);
    // Elements & modalities (weighted)
    const W = { Sun: 3, Moon: 3, Ascendant: 3, Mercury: 2, Venus: 2, Mars: 2, Jupiter: 1, Saturn: 1, Uranus: 0.5, Neptune: 0.5, Pluto: 0.5, Midheaven: 1 };
    const el = { Fire: 0, Earth: 0, Air: 0, Water: 0 }, mo = { Cardinal: 0, Fixed: 0, Mutable: 0 };
    const EL = ['Fire', 'Earth', 'Air', 'Water'], MO = ['Cardinal', 'Fixed', 'Mutable'];
    for (const k of Object.keys(W)) { el[EL[pts[k].sign % 4]] += W[k]; mo[MO[pts[k].sign % 3]] += W[k]; }
    return { pts, cusps: h.cusps, system: h.system, aspects, elements: el, modes: mo, utc, lat, lon };
  }

  function interpret(n) {
    const p = n.pts;
    const lines = [];
    lines.push({ title: `☉ Sun in ${SIGNS[p.Sun.sign]}, ${ordH(p.Sun.house)} house`, text: `Core self: ${SIGN_W[p.Sun.sign]}. Fulfilment comes through ${HOUSE_W[p.Sun.house - 1]}.` });
    lines.push({ title: `☽ Moon in ${SIGNS[p.Moon.sign]}, ${ordH(p.Moon.house)} house`, text: `Emotional nature: ${SIGN_W[p.Moon.sign]}. You feel safe through ${HOUSE_W[p.Moon.house - 1]}.` });
    lines.push({ title: `AC ${SIGNS[p.Ascendant.sign]} rising`, text: `First impression and approach: ${SIGN_W[p.Ascendant.sign]}.` });
    lines.push({ title: `MC in ${SIGNS[p.Midheaven.sign]}`, text: `Vocation and public image lean ${SIGN_W[p.Midheaven.sign].split(', ').slice(0, 2).join(' and ')}.` });
    for (const b of ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']) {
      lines.push({ title: `${GLYPH[b]} ${b} in ${SIGNS[p[b].sign]}${p[b].retro ? ' ℞' : ''}, ${ordH(p[b].house)} house`, text: `${cap(KEY[b])} expressed in a ${SIGN_W[p[b].sign].split(', ').slice(0, 2).join(', ')} way, focused on ${HOUSE_W[p[b].house - 1]}.` });
    }
    const aspectText = n.aspects.slice(0, 14).map((a) => ({ title: `${GLYPH[a.a]} ${a.a} ${a.name} ${GLYPH[a.b]} ${a.b} (orb ${a.exact.toFixed(1)}°)`, text: `Your ${KEY[a.a].split(', ')[0]} and ${KEY[a.b].split(', ')[0]} — ${a.nature}.` }));
    const domEl = Object.entries(n.elements).sort((a, b) => b[1] - a[1]);
    const domMo = Object.entries(n.modes).sort((a, b) => b[1] - a[1]);
    const EL_T = { Fire: 'action, enthusiasm, inspiration', Earth: 'practicality, the body, results', Air: 'ideas, people, communication', Water: 'feelings, intuition, intimacy' };
    const balance = `Dominant element ${domEl[0][0]} (${EL_T[domEl[0][0]]}); weakest ${domEl[3][0]} — consciously cultivating ${EL_T[domEl[3][0]].split(', ')[0]} brings balance. Dominant mode ${domMo[0][0]}.`;
    return { lines, aspectText, balance };
  }
  const ordH = (n) => n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || [11, 12, 13].includes(n % 100) ? 0 : n % 10]);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** Outer-planet transits currently aspecting natal points. */
  function transitsNow(n, now) {
    const tp = positions(now);
    const res = [];
    const TR_TEXT = {
      Jupiter: 'expansion, opportunity and confidence', Saturn: 'tests, responsibility, consolidation — and lasting results from effort', Uranus: 'sudden change, liberation, the unexpected',
      Neptune: 'dissolving of old forms, inspiration, spirituality — and some confusion', Pluto: 'deep transformation, power dynamics, endings that clear the way', Mars: 'energy and drive (or friction) for a few weeks',
    };
    for (const t of ['Pluto', 'Neptune', 'Uranus', 'Saturn', 'Jupiter', 'Mars']) {
      for (const np of ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Ascendant', 'Midheaven']) {
        const asp = aspectBetween(tp[t].lon, n.pts[np].lon, t === 'Mars' ? 0.2 : t === 'Jupiter' ? 0.35 : 0.3);
        if (!asp || asp.name === 'sextile' && ['Mars', 'Jupiter'].includes(t)) continue;
        res.push({ transit: t, natal: np, aspect: asp.name, orb: asp.exact, text: `Transiting ${t} ${asp.name} natal ${np}: ${TR_TEXT[t]} in the area of your ${KEY[np].split(', ').slice(0, 2).join(' and ')}.` });
      }
    }
    const weight = { Pluto: 6, Neptune: 5, Uranus: 4, Saturn: 3, Jupiter: 2, Mars: 1 };
    res.sort((a, b) => weight[b.transit] - weight[a.transit] || a.orb - b.orb);
    return { positions: tp, list: res };
  }

  /** Generational life-cycle milestones: transiting planet aspecting its own natal place. */
  function milestones(n) {
    const defs = [
      ['Saturn', 90, 'Saturn square', 'testing structures and commitments; effort required'], ['Saturn', 180, 'Saturn opposition', 'reality check, adult responsibilities'], ['Saturn', 0, 'Saturn return', 'major life restructuring — becoming who you really are'],
      ['Uranus', 90, 'Uranus square', 'restlessness and break-outs'], ['Uranus', 180, 'Uranus opposition', 'the classic mid-life awakening — change or reinvention'],
      ['Neptune', 90, 'Neptune square', 'disillusionment and re-evaluation of dreams; spiritual opening'], ['Pluto', 90, 'Pluto square', 'confronting power, fear and deep transformation'],
      ['Jupiter', 0, 'Jupiter return', 'a new 12-year cycle of growth'],
    ];
    const res = [];
    const end = J.addYears(n.utc, 95);
    const stepDays = { Saturn: 10, Uranus: 20, Neptune: 30, Pluto: 30, Jupiter: 6 };
    for (const [planet, ang, name, meaning] of defs) {
      const natalLon = n.pts[planet].lon;
      let lastHit = null;
      for (let t = n.utc.getTime() + 300 * J.DAY_MS; t < end.getTime(); t += stepDays[planet] * J.DAY_MS) {
        const lonT = tropical(planet, A.MakeTime(new Date(t)));
        const targets = ang === 0 || ang === 180 ? [norm(natalLon + ang)] : [norm(natalLon + 90), norm(natalLon - 90)];
        for (const target of targets) {
          let d = norm(lonT - target); if (d > 180) d -= 360;
          if (Math.abs(d) < 1.2 && (!lastHit || t - lastHit > 400 * J.DAY_MS)) {
            const age = (t - n.utc.getTime()) / (J.YEAR_DAYS * J.DAY_MS);
            if (planet === 'Jupiter' && age > 90) continue;
            res.push({ date: new Date(t), age, name, meaning, planet });
            lastHit = t;
          }
        }
      }
    }
    res.sort((a, b) => a.date - b.date);
    // Retrograde passes repeat an aspect within a few years; keep the first pass of each.
    return res.filter((m, i) => !res.slice(0, i).some((x) => x.name === m.name && m.date - x.date < 3.2 * J.YEAR_DAYS * J.DAY_MS));
  }

  /** Secondary progressions (a day for a year). */
  function progressions(n, now) {
    const age = (now - n.utc) / (J.YEAR_DAYS * J.DAY_MS);
    const pd = new Date(n.utc.getTime() + age * J.DAY_MS);
    const p = positions(pd);
    const phase = norm(p.Moon.lon - p.Sun.lon);
    const PH = ['New Moon phase — new beginnings, planting seeds', 'Crescent — struggle to establish the new', 'First quarter — crisis in action, decisive moves', 'Gibbous — refining and improving', 'Full Moon — culmination, clarity in relationships', 'Disseminating — sharing what you have learned', 'Last quarter — reorientation, letting go of old structures', 'Balsamic — release, rest, preparing for a new cycle'];
    const MOON_SIGN = (s) => `Progressed Moon in ${SIGNS[s]}: for about 2½ years emotional focus is ${SIGN_W[s].split(', ').slice(0, 2).join(' and ')}.`;
    return { sun: p.Sun, moon: p.Moon, phase: PH[Math.floor(phase / 45)], moonText: MOON_SIGN(p.Moon.sign), sunText: `Progressed Sun in ${SIGNS[p.Sun.sign]} ${Math.floor(p.Sun.deg)}° — your evolving identity is taking on ${SIGN_W[p.Sun.sign].split(', ').slice(0, 2).join(' and ')} qualities.` };
  }

  G.Western = { BODIES, GLYPH, natal, interpret, transitsNow, milestones, progressions, positions, houses };
})(typeof globalThis !== 'undefined' ? globalThis : window);
