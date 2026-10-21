/*
 * Interpretation engine: dignity, strength, yogas, life areas,
 * dasha-based life timeline and present-day forecast.
 * Everything runs locally from the computed chart.
 */
(function (G) {
  'use strict';
  const J = G.Jyotish;
  const D = G.JyotishData;
  const { SIGNS, PLANETS, SEVEN, SIGN_LORD, DASHA_ORDER } = J;

  const EXALT = { Sun: [0, 10], Moon: [1, 3], Mars: [9, 28], Mercury: [5, 15], Jupiter: [3, 5], Venus: [11, 27], Saturn: [6, 20], Rahu: [1, 20], Ketu: [7, 20] };
  const OWN = { Sun: [4], Moon: [3], Mars: [0, 7], Mercury: [2, 5], Jupiter: [8, 11], Venus: [1, 6], Saturn: [9, 10], Rahu: [10], Ketu: [7] };
  const MT = { Sun: [4, 0, 20], Moon: [1, 3, 30], Mars: [0, 0, 12], Mercury: [5, 15, 20], Jupiter: [8, 0, 10], Venus: [6, 0, 15], Saturn: [10, 0, 20] };
  const NAT_FRIENDS = {
    Sun: { f: ['Moon', 'Mars', 'Jupiter'], e: ['Venus', 'Saturn'] },
    Moon: { f: ['Sun', 'Mercury'], e: [] },
    Mars: { f: ['Sun', 'Moon', 'Jupiter'], e: ['Mercury'] },
    Mercury: { f: ['Sun', 'Venus'], e: ['Moon'] },
    Jupiter: { f: ['Sun', 'Moon', 'Mars'], e: ['Mercury', 'Venus'] },
    Venus: { f: ['Mercury', 'Saturn'], e: ['Sun', 'Moon'] },
    Saturn: { f: ['Mercury', 'Venus'], e: ['Sun', 'Moon', 'Mars'] },
    Rahu: { f: ['Mercury', 'Venus', 'Saturn'], e: ['Sun', 'Moon', 'Mars'] },
    Ketu: { f: ['Mars', 'Venus', 'Saturn'], e: ['Sun', 'Moon'] },
  };
  const SPECIAL_ASPECTS = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] };
  const COMBUST = { Moon: 12, Mars: 17, Mercury: 14, Jupiter: 11, Venus: 10, Saturn: 15 };
  const DIGBALA = { Sun: 10, Mars: 10, Jupiter: 1, Mercury: 1, Moon: 4, Venus: 4, Saturn: 7 };
  const KENDRA = [1, 4, 7, 10], TRIKONA = [1, 5, 9], DUSTHANA = [6, 8, 12], UPACHAYA = [3, 6, 10, 11];
  const NAT_MALEFIC = new Set(['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu']);

  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const list = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const fmtDate = (d) => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const fmtMonth = (d) => d.toLocaleDateString(undefined, { year: 'numeric', month: 'short' });
  const ageAt = (birth, d) => (d - birth) / (J.YEAR_DAYS * J.DAY_MS);

  function analyze(chart, opts) {
    opts = opts || {};
    const P = chart.planets;
    const L = chart.lagna.sign;
    const birth = chart.utc;
    const houseOfSign = (s) => ((s - L + 12) % 12) + 1;
    const signOfHouse = (h) => (L + h - 1) % 12;
    const lordOfHouse = (h) => SIGN_LORD[signOfHouse(h)];
    const relHouse = (fromSign, toSign) => ((toSign - fromSign + 12) % 12) + 1;

    /* ---------- benefic status ---------- */
    const waxing = chart.panchanga.moonPhaseAngle < 180;
    const moonBright = chart.panchanga.moonPhaseAngle >= 72 && chart.panchanga.moonPhaseAngle <= 288;
    const mercuryWithMalefic = ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'].some((m) => P[m].sign === P.Mercury.sign);
    const isBenefic = (p) => {
      if (p === 'Jupiter' || p === 'Venus') return true;
      if (p === 'Moon') return moonBright;
      if (p === 'Mercury') return !mercuryWithMalefic;
      return false;
    };

    /* ---------- relationships & dignity ---------- */
    const natRel = (a, b) => {
      if (a === b) return 1;
      const t = NAT_FRIENDS[a];
      return t.f.includes(b) ? 1 : t.e.includes(b) ? -1 : 0;
    };
    const tempRel = (a, b) => ([2, 3, 4, 10, 11, 12].includes(relHouse(P[a].sign, P[b].sign)) ? 1 : -1);
    const compoundRel = (a, b) => {
      if (a === b) return 'own';
      const s = natRel(a, b) + tempRel(a, b);
      return s >= 2 ? 'great friend' : s === 1 ? 'friend' : s === 0 ? 'neutral' : s === -1 ? 'enemy' : 'great enemy';
    };
    function dignity(p, sign, d) {
      if (EXALT[p][0] === sign) return 'exalted';
      if ((EXALT[p][0] + 6) % 12 === sign) return 'debilitated';
      if (MT[p] && MT[p][0] === sign && d >= MT[p][1] && d < MT[p][2]) return 'moolatrikona';
      if (OWN[p].includes(sign)) return 'own sign';
      const lord = SIGN_LORD[sign];
      if (lord === p) return 'own sign';
      return compoundRel(p, lord) + "'s sign";
    }
    const DIGNITY_SCORE = { exalted: 100, moolatrikona: 85, 'own sign': 78, "great friend's sign": 66, "friend's sign": 58, "neutral's sign": 48, "enemy's sign": 35, "great enemy's sign": 25, debilitated: 12 };

    /* ---------- aspects ---------- */
    const aspectSigns = (p) => (SPECIAL_ASPECTS[p] || [7]).map((k) => (P[p].sign + k - 1) % 12);
    const aspectsOn = (sign) => PLANETS.filter((p) => aspectSigns(p).includes(sign));
    const occupants = (sign) => PLANETS.filter((p) => P[p].sign === sign);

    /* ---------- houses owned & functional nature ---------- */
    const owned = {};
    for (const p of SEVEN) owned[p] = [];
    for (let h = 1; h <= 12; h++) owned[lordOfHouse(h)].push(h);
    owned.Rahu = []; owned.Ketu = [];

    function functional(p) {
      if (p === 'Rahu' || p === 'Ketu') {
        const disp = SIGN_LORD[P[p].sign];
        const f = functional(disp);
        return { label: f.label === 'yogakaraka' ? 'benefic' : f.label, score: f.score * 0.6, note: `acts like its dispositor ${disp}` };
      }
      const hs = owned[p];
      let s = 0;
      const ownsK = hs.some((h) => [4, 7, 10].includes(h));
      const ownsT = hs.some((h) => [5, 9].includes(h));
      for (const h of hs) {
        if (h === 1) s += 1.5;
        else if (h === 5 || h === 9) s += 2;
        else if ([4, 7, 10].includes(h)) s += NAT_MALEFIC.has(p) ? 0.75 : -0.5;
        else if ([3, 6, 11].includes(h)) s -= 1.25;
        else if (h === 8) s -= hs.includes(1) ? 0 : 1.5;
        else if (h === 12 || h === 2) s += 0;
      }
      let label;
      if (ownsK && ownsT) label = 'yogakaraka';
      else if (s >= 1) label = 'benefic';
      else if (s <= -1) label = 'malefic';
      else label = 'neutral';
      return { label, score: s };
    }

    /* ---------- per-planet analysis ---------- */
    const out = {};
    for (const p of PLANETS) {
      const pl = P[p];
      const dig = dignity(p, pl.sign, pl.deg);
      let score = DIGNITY_SCORE[dig] ?? 45;
      const reasons = [`in ${dig}`];
      if (KENDRA.includes(pl.house) || TRIKONA.includes(pl.house)) { score += 8; reasons.push(`in a ${KENDRA.includes(pl.house) ? 'kendra (angle)' : 'trikona (trine)'}`); }
      if (DUSTHANA.includes(pl.house)) { score -= 10; reasons.push(`in a dusthana (${ord(pl.house)} house)`); }
      if (DIGBALA[p] === pl.house) { score += 10; reasons.push('has directional strength (digbala)'); }
      let combust = false;
      if (COMBUST[p]) {
        let orb = COMBUST[p];
        if (pl.retro && p === 'Mercury') orb = 12;
        if (pl.retro && p === 'Venus') orb = 8;
        const sep = Math.abs(((pl.lon - P.Sun.lon + 540) % 360) - 180);
        if (sep < orb) { combust = true; score -= p === 'Moon' ? 8 : 15; reasons.push(p === 'Moon' ? 'close to the Sun (dark Moon)' : `combust (${sep.toFixed(1)}° from the Sun)`); }
      }
      if (pl.retro && p !== 'Rahu' && p !== 'Ketu') { score += 6; reasons.push('retrograde (cheshta bala; inward, revisiting energy)'); }
      const vargottama = chart.vargas.D9[p] === pl.sign;
      if (vargottama) { score += 10; reasons.push('vargottama (same sign in D1 & D9)'); }
      const d9dig = dignity(p, chart.vargas.D9[p], 15);
      if (['exalted', 'own sign', 'moolatrikona'].includes(d9dig) && !vargottama) { score += 7; reasons.push(`strong in Navamsa (${d9dig})`); }
      if (d9dig === 'debilitated') { score -= 7; reasons.push('debilitated in Navamsa'); }
      if (p === 'Moon') {
        const ang = chart.panchanga.moonPhaseAngle;
        const pb = 1 - Math.abs(ang - 180) / 180; // 0 at new Moon, 1 at full
        score += Math.round((pb - 0.5) * 20);
        reasons.push(pb > 0.6 ? 'bright Moon (strong paksha bala)' : pb < 0.3 ? 'dim Moon (weak paksha bala)' : 'medium-bright Moon');
      }
      const asp = aspectsOn(pl.sign).filter((x) => x !== p);
      if (asp.includes('Jupiter')) { score += 6; reasons.push('aspected by Jupiter'); }
      const malAsp = asp.filter((x) => ['Saturn', 'Mars', 'Rahu'].includes(x));
      if (malAsp.length) { score -= 4 * malAsp.length; reasons.push(`aspected by ${list(malAsp)}`); }
      out[p] = {
        ...pl, dignity: dig, combust, vargottama, d9dignity: d9dig, aspects: aspectSigns(p).map(houseOfSign),
        aspectedBy: asp, owns: owned[p], functional: functional(p), conj: occupants(pl.sign).filter((x) => x !== p),
        strength: clamp(Math.round(score), 0, 100), reasons, benefic: isBenefic(p),
      };
    }
    // Neecha bhanga (cancellation of debilitation)
    const moonSign = P.Moon.sign;
    const kendraFromLorM = (s) => KENDRA.includes(houseOfSign(s)) || KENDRA.includes(relHouse(moonSign, s));
    for (const p of PLANETS) {
      if (out[p].dignity !== 'debilitated' || p === 'Rahu' || p === 'Ketu') continue;
      const reasons = [];
      const dispositor = SIGN_LORD[P[p].sign];
      const exLord = SIGN_LORD[EXALT[p][0]];
      if (kendraFromLorM(P[dispositor].sign)) reasons.push(`its dispositor ${dispositor} is in a kendra`);
      if (exLord !== p && kendraFromLorM(P[exLord].sign)) reasons.push(`${exLord}, lord of its exaltation sign, is in a kendra`);
      if (out[p].conj.includes(dispositor) || out[p].aspectedBy.includes(dispositor)) reasons.push(`it is joined or aspected by its dispositor ${dispositor}`);
      if (out[p].d9dignity === 'exalted') reasons.push('it is exalted in Navamsa');
      out[p].neechaBhanga = reasons;
      if (reasons.length) { out[p].strength = clamp(out[p].strength + 18 + 6 * reasons.length, 0, 100); out[p].reasons.push('debilitation cancelled (neecha bhanga)'); }
    }
    const strengthLabel = (s) => (s >= 75 ? 'very strong' : s >= 60 ? 'strong' : s >= 45 ? 'moderate' : s >= 30 ? 'weak' : 'very weak');
    for (const p of PLANETS) out[p].strengthLabel = strengthLabel(out[p].strength);

    /* ---------- houses ---------- */
    const sav = chart.ashtakavarga.sav;
    const houses = [];
    for (let h = 1; h <= 12; h++) {
      const s = signOfHouse(h);
      const lord = lordOfHouse(h);
      const occ = occupants(s);
      const asp = aspectsOn(s);
      let score = 5;
      const why = [];
      const ls = out[lord].strength;
      score += (ls - 50) / 16;
      why.push(`lord ${lord} is ${out[lord].strengthLabel} (${out[lord].dignity}, ${ord(out[lord].house)} house)`);
      const lh = out[lord].house;
      if (KENDRA.includes(lh) || TRIKONA.includes(lh)) score += 0.8;
      if (DUSTHANA.includes(lh)) {
        if (DUSTHANA.includes(h)) { score += 0.5; why.push('its lord sits in a dusthana — a Viparita (reversal) pattern that helps overcome trouble'); }
        else { score -= 1.3; why.push(`its lord falls in the ${ord(lh)} house, adding obstacles`); }
      }
      for (const o of occ) {
        if (o === lord) { score += 0.8; continue; }
        if (out[o].benefic) { score += out[o].strength >= 45 ? 0.9 : 0.4; why.push(`${o} occupies it (supportive)`); }
        else if (UPACHAYA.includes(h)) { score += 0.5; why.push(`${o} occupies it (malefics do well in houses of effort)`); }
        else { score -= 0.8; why.push(`${o} occupies it (pressure)`); }
      }
      if (asp.includes('Jupiter') && !occ.includes('Jupiter')) { score += 1; why.push('Jupiter aspects it (protection)'); }
      for (const m of asp.filter((x) => (x === 'Saturn' || x === 'Mars') && !occ.includes(x))) {
        if (UPACHAYA.includes(h)) score += 0.2; else { score -= 0.5; why.push(`${m} aspects it`); }
      }
      score += (sav[s] - 28) / 4;
      why.push(`${sav[s]} Ashtakavarga points (${sav[s] >= 30 ? 'well supported' : sav[s] >= 25 ? 'average' : 'low support'})`);
      houses.push({ num: h, sign: s, lord, occupants: occ, aspectedBy: asp, sav: sav[s], score: clamp(+score.toFixed(1), 0, 10), why });
    }
    const H = (h) => houses[h - 1];

    const ctx = { chart, P, out, houses, H, L, birth, houseOfSign, signOfHouse, lordOfHouse, relHouse, isBenefic, occupants, aspectsOn, owned, opts };
    const yogas = findYogas(ctx);
    ctx.yogas = yogas;
    const karakas = charaKarakas(P);
    ctx.karakas = karakas;
    const transitsLife = lifeTransits(ctx);
    ctx.transitsLife = transitsLife;
    const areas = lifeAreas(ctx);
    const timeline = buildTimeline(ctx);
    const overview = buildOverview(ctx);
    return { planets: out, houses, yogas, karakas, areas, timeline, overview, transitsLife, ctx };
  }

  /* ================= Chara karakas (Jaimini) ================= */
  function charaKarakas(P) {
    const names = ['Atmakaraka', 'Amatyakaraka', 'Bhratrikaraka', 'Matrikaraka', 'Putrakaraka', 'Gnatikaraka', 'Darakaraka'];
    const sorted = SEVEN.slice().sort((a, b) => P[b].deg - P[a].deg);
    const res = {};
    sorted.forEach((p, i) => { res[names[i]] = p; });
    return res;
  }

  /* ================= Yogas & doshas ================= */
  function findYogas(c) {
    const { P, out, L, houseOfSign, lordOfHouse, relHouse, occupants, isBenefic } = c;
    const Y = [];
    const add = (name, kind, text, strength) => Y.push({ name, kind, text, strength: strength || 'present' });
    const sameSign = (a, b) => P[a].sign === P[b].sign;
    const mutualAspect = (a, b) => out[a].aspects.includes(out[b].house) && out[b].aspects.includes(out[a].house);
    const exchange = (a, b) => a !== b && SIGN_LORD[P[a].sign] === b && SIGN_LORD[P[b].sign] === a;
    const connected = (a, b) => (a === b ? 'same planet' : sameSign(a, b) ? 'conjunction' : exchange(a, b) ? 'exchange of signs' : mutualAspect(a, b) ? 'mutual aspect' : null);
    const good = (p) => out[p].strength >= 45;
    const fromMoon = (p) => relHouse(P.Moon.sign, P[p].sign);

    // Pancha Mahapurusha
    const MPY = { Mars: ['Ruchaka', 'courage, leadership, success in competitive or command roles, strong physique'], Mercury: ['Bhadra', 'sharp intellect, eloquence, success in business, writing and learning'], Jupiter: ['Hamsa', 'wisdom, virtue, respect, good fortune and spiritual grace'], Venus: ['Malavya', 'beauty, charm, comforts, artistic talent, happy relationships and luxury'], Saturn: ['Shasha', 'authority through discipline, organisational power, long-lasting achievements'] };
    for (const p of Object.keys(MPY)) {
      if (KENDRA.includes(out[p].house) && ['exalted', 'own sign', 'moolatrikona'].includes(out[p].dignity)) {
        add(`${MPY[p][0]} Yoga (Pancha Mahapurusha)`, 'raja', `${p} is ${out[p].dignity} in the ${ord(out[p].house)} house (an angle). Gives ${MPY[p][1]}.`, out[p].combust ? 'reduced (combust)' : 'strong');
      }
    }
    // Gaja Kesari
    if (KENDRA.includes(fromMoon('Jupiter'))) add('Gaja Kesari Yoga', 'wealth', `Jupiter is in the ${ord(fromMoon('Jupiter'))} from the Moon. Brings intelligence, reputation, protection and lasting prosperity; the person is remembered with respect.`, good('Jupiter') ? 'strong' : 'mild (Jupiter not strong)');
    if (sameSign('Sun', 'Mercury')) add('Budha-Aditya Yoga', 'intellect', `Sun and Mercury together in the ${ord(out.Sun.house)} house: sharp intelligence, skill with words and analysis, recognition for knowledge.`, Math.abs(P.Sun.lon - P.Mercury.lon) > 4 ? 'strong' : 'mild (Mercury very close to the Sun)');
    if (connected('Moon', 'Mars')) add('Chandra-Mangala Yoga', 'wealth', 'Moon and Mars combine: earning power, enterprise and drive to make money (sometimes through bold or unconventional means).');
    // Lunar yogas
    const five = ['Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
    const in2 = five.filter((p) => fromMoon(p) === 2), in12 = five.filter((p) => fromMoon(p) === 12);
    if (in2.length && in12.length) add('Durudhara Yoga', 'wealth', `Planets on both sides of the Moon (${list(in2)} / ${list(in12)}): wealth, comforts, vehicles and generous nature.`);
    else if (in2.length) add('Sunapha Yoga', 'wealth', `${list(in2)} in the 2nd from the Moon: self-earned wealth, intelligence and good reputation.`);
    else if (in12.length) add('Anapha Yoga', 'personality', `${list(in12)} in the 12th from the Moon: good health, dignified personality, comforts and a calm, renunciate streak.`);
    else {
      const cancel = five.some((p) => KENDRA.includes(fromMoon(p)));
      add('Kemadruma Yoga', 'dosha', 'No planets on either side of the Moon: periods of emotional loneliness or feeling unsupported, financial ups and downs.' + (cancel ? ' Largely cancelled because planets occupy angles from the Moon — the effect is mild.' : ' Build steady routines and supportive relationships.'), cancel ? 'cancelled' : 'active');
    }
    // Solar yogas
    const s2 = five.filter((p) => relHouse(P.Sun.sign, P[p].sign) === 2), s12 = five.filter((p) => relHouse(P.Sun.sign, P[p].sign) === 12);
    if (s2.length && s12.length) add('Ubhayachari Yoga', 'personality', `Planets on both sides of the Sun: a balanced, capable and influential person; leadership with support.`);
    else if (s2.length) add('Vesi Yoga', 'personality', `${list(s2)} in the 2nd from the Sun: truthful, balanced and hard-working; steady rise.`);
    else if (s12.length) add('Vasi Yoga', 'personality', `${list(s12)} in the 12th from the Sun: charitable, skilled and prosperous.`);
    // Adhi yoga
    const adhi = ['Mercury', 'Jupiter', 'Venus'].filter((p) => [6, 7, 8].includes(fromMoon(p)));
    if (adhi.length >= 2) add('Adhi Yoga', 'raja', `${list(adhi)} in the 6th/7th/8th from the Moon: leadership, trust from others, victory over opponents and a comfortable life.`, adhi.length === 3 ? 'strong' : 'partial');
    // Amala
    const amala = ['Jupiter', 'Venus', 'Mercury'].filter((p) => (out[p].house === 10 || fromMoon(p) === 10) && isBenefic(p));
    if (amala.length) add('Amala Yoga', 'career', `${list(amala)} in the 10th: spotless reputation, ethical conduct and lasting fame through good work.`);
    // Raja yogas
    const seen = new Set();
    for (const k of [1, 4, 7, 10]) for (const t of [5, 9, 1]) {
      if (k === t) continue;
      const a = lordOfHouse(k), b = lordOfHouse(t);
      const key = [a, b].sort().join('-');
      if (seen.has(key)) continue;
      const how = connected(a, b);
      if (!how) continue;
      seen.add(key);
      if (how === 'same planet') {
        if (k !== 1 && t !== 1) add(`Raja Yoga — ${a} as Yogakaraka`, 'raja', `${a} rules both the ${ord(k)} and ${ord(t)} houses; its periods bring rise, power and success.`, good(a) ? 'strong' : 'moderate');
        continue;
      }
      add('Raja Yoga', 'raja', `${a} (lord of ${ord(k)}) and ${b} (lord of ${ord(t)}) are linked by ${how}: power, status and success, especially in their dasha periods.`, good(a) && good(b) ? 'strong' : 'moderate');
    }
    // Dharma-Karmadhipati
    { const a = lordOfHouse(9), b = lordOfHouse(10), how = connected(a, b);
      if (how && a !== b) add('Dharma-Karmadhipati Yoga', 'career', `Lords of the 9th (${a}) and 10th (${b}) are linked by ${how}: work aligned with purpose — a highly regarded career.`); }
    // Dhana yogas
    const dh = new Set();
    for (const x of [2, 11]) for (const y of [1, 2, 5, 9, 11]) {
      if (x === y) continue;
      const a = lordOfHouse(x), b = lordOfHouse(y);
      if (a === b) continue;
      const key = [a, b].sort().join('-');
      if (dh.has(key)) continue;
      const how = connected(a, b);
      if (how) { dh.add(key); add('Dhana Yoga', 'wealth', `${a} (lord of ${ord(x)}) and ${b} (lord of ${ord(y)}) are linked by ${how}: accumulation of wealth, especially during these planets’ periods.`, good(a) && good(b) ? 'strong' : 'moderate'); }
    }
    // Lakshmi
    { const l9 = lordOfHouse(9), l1 = lordOfHouse(1);
      if (['exalted', 'own sign', 'moolatrikona'].includes(out[l9].dignity) && (KENDRA.includes(out[l9].house) || TRIKONA.includes(out[l9].house)) && out[l1].strength >= 55)
        add('Lakshmi Yoga', 'wealth', `The 9th lord ${l9} is dignified in an angle/trine and the Lagna lord is strong: wealth, grace, noble character and fortune.`, 'strong'); }
    // Saraswati
    { const ok = ['Jupiter', 'Venus', 'Mercury'].every((p) => [1, 2, 4, 5, 7, 9, 10].includes(out[p].house));
      if (ok && out.Jupiter.strength >= 45) add('Saraswati Yoga', 'intellect', 'Jupiter, Venus and Mercury occupy angles, trines or the 2nd: learning, eloquence, artistic and literary skill, respected scholarship.'); }
    // Viparita
    const VR = { 6: 'Harsha', 8: 'Sarala', 12: 'Vimala' };
    for (const h of [6, 8, 12]) { const l = lordOfHouse(h); if (DUSTHANA.includes(out[l].house) && !(h === 8 && l === lordOfHouse(1))) add(`${VR[h]} Viparita Raja Yoga`, 'raja', `The ${ord(h)} lord ${l} sits in the ${ord(out[l].house)} house: unexpected rise after adversity; troubles turn into opportunities.`); }
    // Parivartana
    for (let i = 0; i < SEVEN.length; i++) for (let j = i + 1; j < SEVEN.length; j++) {
      const a = SEVEN[i], b = SEVEN[j];
      if (!exchange(a, b)) continue;
      const ha = out[a].house, hb = out[b].house;
      const kind = DUSTHANA.includes(ha) || DUSTHANA.includes(hb) ? 'Dainya' : ha === 3 || hb === 3 ? 'Khala' : 'Maha';
      add(`${kind} Parivartana Yoga`, kind === 'Maha' ? 'raja' : 'mixed', `${a} and ${b} exchange signs (${ord(ha)} ↔ ${ord(hb)} house): the matters of these houses become tightly linked. ${kind === 'Maha' ? 'Very auspicious — prosperity and status.' : kind === 'Khala' ? 'Fluctuating fortunes; success through own effort.' : 'Initial struggles in these areas, improvement through effort.'}`);
    }
    // Neecha Bhanga
    for (const p of SEVEN) if (out[p].neechaBhanga && out[p].neechaBhanga.length) add('Neecha Bhanga Raja Yoga', 'raja', `${p} is debilitated, but ${list(out[p].neechaBhanga)}. The weakness becomes a source of strength: rise after early struggle in ${p}'s significations.`);
    // Chatussagara
    if (KENDRA.every((h) => occupants((L + h - 1) % 12).length)) add('Chatussagara Yoga', 'raja', 'All four angles are occupied: fame, a long and comfortable life, and good standing.');
    // Sannyasa / Pravrajya
    for (let s = 0; s < 12; s++) { const occ = occupants(s).filter((p) => SEVEN.includes(p)); if (occ.length >= 4) add('Pravrajya (Sannyasa) Yoga', 'spiritual', `${occ.length} planets (${list(occ)}) gather in ${SIGNS[s]}: strong pull toward renunciation, intense focus or spiritual life.`); }
    // Vargottama
    const varg = PLANETS.filter((p) => out[p].vargottama);
    if (varg.length) add('Vargottama planets', 'strength', `${list(varg)} occupy the same sign in Rashi and Navamsa — they act with extra consistency and strength.`);
    if (c.chart.vargas.D9.Lagna === L) add('Vargottama Lagna', 'strength', 'The Ascendant falls in the same sign in Rashi and Navamsa: a strong constitution and a consistent sense of self.');

    // ----- Doshas -----
    const rahuLon = P.Rahu.lon;
    const side = SEVEN.map((p) => ((P[p].lon - rahuLon + 360) % 360) < 180);
    if (side.every((x) => x) || side.every((x) => !x)) add('Kala Sarpa Yoga', 'dosha', 'All planets are hemmed between Rahu and Ketu: life unfolds in intense, karmic waves — sudden obstacles followed by sudden rises. Persistence and spiritual practice convert it into great achievement.', 'active');
    const mangal = (refSign) => [1, 2, 4, 7, 8, 12].includes(relHouse(refSign, P.Mars.sign));
    const mFrom = [['Lagna', mangal(L)], ['Moon', mangal(P.Moon.sign)], ['Venus', mangal(P.Venus.sign)]].filter((x) => x[1]).map((x) => x[0]);
    if (mFrom.length) {
      const mit = [];
      if (['own sign', 'exalted', 'moolatrikona'].includes(out.Mars.dignity)) mit.push(`Mars is ${out.Mars.dignity}`);
      if (out.Mars.aspectedBy.includes('Jupiter') || out.Mars.conj.includes('Jupiter')) mit.push('Jupiter influences Mars');
      if (out.Mars.house === 2 && [2, 5].includes(P.Mars.sign)) mit.push('Mars in the 2nd in a Mercury sign');
      if (out.Mars.house === 12 && [1, 6].includes(P.Mars.sign)) mit.push('Mars in the 12th in a Venus sign');
      if (out.Mars.house === 4 && [0, 7].includes(P.Mars.sign)) mit.push('Mars in the 4th in its own sign');
      if (out.Mars.house === 7 && [3, 9].includes(P.Mars.sign)) mit.push('Mars in the 7th in Cancer/Capricorn');
      add('Mangal (Kuja) Dosha', 'dosha', `Mars falls in a sensitive house from the ${list(mFrom)}. Indicates passion and assertiveness in marriage; traditionally matched with a partner who has a similar placement.` + (mit.length ? ` Mitigated because ${list(mit)}.` : ''), mit.length ? 'mitigated' : mFrom.length >= 2 ? 'active' : 'mild');
    }
    if (sameSign('Jupiter', 'Rahu')) add('Guru Chandala Yoga', 'dosha', 'Jupiter joins Rahu: unconventional beliefs and ethics; may question teachers or tradition. Works well for innovators — guard against bad advice and shortcuts.', 'active');
    for (const lum of ['Sun', 'Moon']) for (const n of ['Rahu', 'Ketu']) if (sameSign(lum, n)) add(`Grahan Yoga (${lum}–${n})`, 'dosha', lum === 'Sun' ? `The Sun is eclipsed by ${n}: issues of confidence, recognition or with the father; growth comes through self-definition.` : `The Moon is eclipsed by ${n}: emotional intensity, anxiety or confusion at times; meditation and routine are very healing.`, 'active');
    if ([6, 8, 12].includes(relHouse(P.Jupiter.sign, P.Moon.sign)) && !KENDRA.includes(out.Moon.house)) add('Shakata Yoga', 'dosha', 'The Moon is in the 6th/8th/12th from Jupiter: fortunes rise and fall like a cart wheel; savings discipline is important.', 'active');
    if (sameSign('Saturn', 'Rahu')) add('Shrapit Yoga', 'dosha', 'Saturn joins Rahu: delays and heavy karmic responsibilities in the house involved; steady, honest effort dissolves it over time.', 'active');
    if (sameSign('Mars', 'Rahu')) add('Angarak Yoga', 'dosha', 'Mars joins Rahu: explosive energy, anger or accident-proneness; excellent drive if disciplined through sport or technical work.', 'active');
    if (sameSign('Sun', 'Saturn') || out.Rahu.house === 9 && occupants(P.Rahu.sign).includes('Saturn')) add('Pitri Dosha indication', 'dosha', 'Sun–Saturn or Rahu–Saturn pattern affects father/ancestral matters: possible distance from or burdens with the father; honouring ancestors (shraddha, charity) is the traditional remedy.', 'mild');
    { const l11 = lordOfHouse(11); if (DUSTHANA.includes(out[l11].house) && !(l11 === lordOfHouse(6) || l11 === lordOfHouse(8) || l11 === lordOfHouse(12))) add('Daridra Yoga (mild)', 'dosha', `The 11th lord ${l11} falls in the ${ord(out[l11].house)}: gains come with effort and leakages; budgeting and savings habits are key.`, 'mild'); }
    const mal = ['Sun', 'Mars', 'Saturn', 'Rahu', 'Ketu'];
    const l12 = (L + 11) % 12, l2 = (L + 1) % 12;
    if (occupants(l12).some((p) => mal.includes(p)) && occupants(l2).some((p) => mal.includes(p))) add('Papa Kartari on Lagna', 'dosha', 'Malefics hem the Ascendant on both sides: feeling squeezed by circumstances at times; strengthen the Lagna lord through healthy routine.', 'active');
    const ben = ['Jupiter', 'Venus', 'Mercury'];
    if (occupants(l12).some((p) => ben.includes(p)) && occupants(l2).some((p) => ben.includes(p))) add('Shubha Kartari on Lagna', 'strength', 'Benefics hem the Ascendant on both sides: protection, support from others and a graceful life.');
    return Y;
  }

  /* ================= Life-long slow transits ================= */
  function lifeTransits(c) {
    const { birth, P, chart } = c;
    const end = J.addYears(birth, 100);
    const sat = J.signTimeline('Saturn', birth, end, 8);
    const jup = J.signTimeline('Jupiter', birth, end, 5);
    const m = P.Moon.sign;
    const sadeSati = [];
    let cur = null;
    for (const seg of sat) {
      const rel = ((seg.sign - m + 12) % 12) + 1;
      const phase = rel === 12 ? 'rising (12th from Moon)' : rel === 1 ? 'peak (over the Moon)' : rel === 2 ? 'setting (2nd from Moon)' : null;
      if (phase) {
        if (!cur) { cur = { start: seg.start, end: seg.end, phases: [] }; sadeSati.push(cur); }
        cur.end = seg.end;
        cur.phases.push({ phase, start: seg.start, end: seg.end });
      } else cur = null;
    }
    // Saturn's retrograde dips out of the 12th/1st/2nd are part of the same Sade Sati.
    for (let i = sadeSati.length - 1; i > 0; i--) {
      if (sadeSati[i].start - sadeSati[i - 1].end < 400 * J.DAY_MS) {
        sadeSati[i - 1].end = sadeSati[i].end;
        sadeSati[i - 1].phases.push(...sadeSati[i].phases);
        sadeSati.splice(i, 1);
      }
    }
    const dhaiya = sat.filter((s) => [4, 8].includes(((s.sign - m + 12) % 12) + 1)).map((s) => ({ ...s, kind: ((s.sign - m + 12) % 12) + 1 === 4 ? 'Kantaka (4th from Moon)' : 'Ashtama Shani (8th from Moon)' }));
    const satReturns = sat.filter((s) => s.sign === P.Saturn.sign && s.start > birth);
    const jupReturns = jup.filter((s) => s.sign === P.Jupiter.sign && s.start > birth);
    return { sat, jup, sadeSati, dhaiya, satReturns, jupReturns, birthLagna: chart.lagna.sign };
  }

  /* ================= Life areas ================= */
  function lifeAreas(c) {
    const { P, out, H, lordOfHouse, opts, yogas, karakas, chart } = c;
    const rating = (s) => (s >= 7.5 ? 'Excellent' : s >= 6.2 ? 'Strong' : s >= 5 ? 'Good' : s >= 3.8 ? 'Mixed' : 'Challenging');
    const yogaNames = (kind) => yogas.filter((y) => y.kind === kind && y.strength !== 'cancelled').map((y) => y.name);
    const pDesc = (p) => `${p} (${out[p].dignity}, ${ord(out[p].house)} house, ${out[p].strengthLabel})`;
    const houseLine = (h) => { const x = H(h); return `${ord(h)} house in ${SIGNS[x.sign]}${x.occupants.length ? ' with ' + list(x.occupants) : ''}; ${x.why.slice(0, 3).join('; ')}.`; };
    const weighted = (pairs) => { let s = 0, w = 0; for (const [v, wt] of pairs) { s += v * wt; w += wt; } return +(s / w).toFixed(1); };
    const kScore = (p) => out[p].strength / 10;
    const female = opts.gender === 'female';
    const areas = [];

    // Personality
    {
      const l1 = lordOfHouse(1);
      const score = weighted([[H(1).score, 2], [kScore(l1), 2], [kScore('Sun'), 1], [kScore('Moon'), 1]]);
      const pts = [
        `Ascendant ${SIGNS[chart.lagna.sign]} (${chart.lagna.nakshatra.name} nakshatra): ${D.SIGN[chart.lagna.sign].lagna}`,
        `Lagna lord ${pDesc(l1)}. ${D.PIH[l1][out[l1].house - 1]}`,
        `Lagna nakshatra ${chart.lagna.nakshatra.name}: ${D.NAKSHATRA[chart.lagna.nakshatra.index][2]}`,
      ];
      if (H(1).occupants.length) pts.push(`Planets in the 1st house — ${H(1).occupants.map((p) => `${p}: ${D.PIH[p][0]}`).join(' ')}`);
      pts.push(`Atmakaraka (soul’s planet) is ${karakas.Atmakaraka}: the deepest life lessons revolve around ${D.PLANET[karakas.Atmakaraka].karaka.split(', ').slice(0, 3).join(', ')}.`);
      areas.push({ key: 'personality', title: 'Personality & life direction', icon: '✦', score, rating: rating(score), points: pts, advice: [`Strengthen your Lagna lord ${l1}: ${D.PLANET[l1].remedy}.`] });
    }
    // Mind
    {
      const m = out.Moon;
      const afflict = ['Saturn', 'Rahu', 'Ketu', 'Mars'].filter((x) => m.conj.includes(x) || m.aspectedBy.includes(x));
      const score = weighted([[kScore('Moon'), 3], [H(4).score, 2], [kScore('Mercury'), 1.5], [H(5).score, 1], [10 - afflict.length * 2.2, 1.5]]);
      const pts = [
        `Moon in ${SIGNS[P.Moon.sign]}: ${D.SIGN[P.Moon.sign].moon}`,
        `Janma nakshatra ${P.Moon.nakshatra.name} (pada ${P.Moon.nakshatra.pada}, ruled by ${P.Moon.nakshatra.lord}; deity ${D.NAKSHATRA[P.Moon.nakshatra.index][0]}): ${D.NAKSHATRA[P.Moon.nakshatra.index][2]}`,
        `Moon is ${m.strengthLabel} — ${m.reasons.join(', ')}.`,
        `Moon in the ${ord(m.house)} house: ${D.PIH.Moon[m.house - 1]}`,
        `Mercury (thinking style) is ${pDesc('Mercury')}: ${out.Mercury.strength >= 55 ? 'a clear, capable intellect' : out.Mercury.strength >= 40 ? 'a capable mind that benefits from structure' : 'a mind prone to worry or scattered focus when stressed'}.`,
        `4th house of inner peace: ${houseLine(4)}`,
      ];
      if (afflict.length) pts.push(`Moon is influenced by ${list(afflict)}: ${afflict.includes('Saturn') ? 'tendency to heaviness, worry or emotional reserve; ' : ''}${afflict.includes('Rahu') ? 'restlessness, anxiety or obsessive thinking at times; ' : ''}${afflict.includes('Ketu') ? 'detachment, emotional confusion or deep intuition; ' : ''}${afflict.includes('Mars') ? 'quick temper and emotional intensity; ' : ''}these show strongest in Moon and ${list(afflict)} periods.`);
      const kem = yogas.find((y) => y.name === 'Kemadruma Yoga');
      if (kem) pts.push(kem.text);
      const adv = ['Moon-strengthening habits: regular sleep, time near water, journaling, and honouring your mother/maternal figures.'];
      if (afflict.includes('Rahu') || afflict.includes('Ketu')) adv.push('Daily meditation or pranayama is especially effective for this chart.');
      if (out.Mercury.strength < 45) adv.push('Write things down and keep lists — it calms Mercury’s nervous energy.');
      areas.push({ key: 'mind', title: 'Mind & emotional wellbeing', icon: '☾', score, rating: rating(score), points: pts, advice: adv });
    }
    // Health
    {
      const l1 = lordOfHouse(1);
      const score = weighted([[H(1).score, 2.5], [kScore(l1), 2], [kScore('Sun'), 1.5], [10 - H(6).occupants.filter((p) => !out[p].benefic).length - H(8).occupants.filter((p) => !out[p].benefic).length, 1], [kScore('Moon'), 1]]);
      const pts = [`Vitality: Lagna lord ${pDesc(l1)} and Sun ${pDesc('Sun')}.`];
      // Ayurvedic constitution
      const dosha = { Vata: 0, Pitta: 0, Kapha: 0 };
      const EL = { Fire: 'Pitta', Earth: 'Vata', Air: 'Vata', Water: 'Kapha' };
      dosha[EL[D.SIGN[chart.lagna.sign].element]] += 3;
      dosha[EL[D.SIGN[P.Moon.sign].element]] += 2;
      const PD = { Sun: 'Pitta', Mars: 'Pitta', Ketu: 'Pitta', Moon: 'Kapha', Venus: 'Kapha', Jupiter: 'Kapha', Saturn: 'Vata', Rahu: 'Vata', Mercury: 'Vata' };
      dosha[PD[l1]] += 2;
      for (const p of H(1).occupants) dosha[PD[p]] += 1.5;
      const tot = dosha.Vata + dosha.Pitta + dosha.Kapha;
      const domin = Object.entries(dosha).sort((a, b) => b[1] - a[1]);
      pts.push(`Ayurvedic tendency (from Lagna, Moon and Lagna lord): ${domin.map(([k, v]) => `${k} ${Math.round(v / tot * 100)}%`).join(', ')} — predominantly ${domin[0][0]}${domin[1][1] / tot > 0.3 ? '-' + domin[1][0] : ''}.`);
      // Vulnerable areas
      const vuln = [];
      for (const h of [1, 6, 8, 12]) for (const p of H(h).occupants) if (!out[p].benefic && p !== lordOfHouse(h)) vuln.push(`${D.HOUSE[h - 1].body} (${p} in ${ord(h)})`);
      for (const p of ['Saturn', 'Mars', 'Rahu']) if (out[p].strength < 40) vuln.push(`${D.PLANET[p].body.split(', ').slice(0, 2).join(', ')} (weak ${p})`);
      if (out.Sun.strength < 40) vuln.push('heart, eyes, vitality (weak Sun)');
      if (out.Moon.strength < 40) vuln.push('sleep, fluids, mental fatigue (weak Moon)');
      const l6 = lordOfHouse(6);
      pts.push(`6th house (illness & immunity): ${houseLine(6)}`);
      pts.push(`Sign on the 6th (${SIGNS[H(6).sign]}) points to ${D.SIGN[H(6).sign].body} as an area to look after; 6th lord ${l6} links to ${D.PLANET[l6].body.split(', ').slice(0, 3).join(', ')}.`);
      pts.push(`8th house (chronic issues, surgeries): ${houseLine(8)}`);
      if (vuln.length) pts.push(`Areas that need extra care: ${list([...new Set(vuln)].slice(0, 6))}.`);
      const adv = [];
      if (domin[0][0] === 'Vata') adv.push('Vata balance: warm cooked food, routine, oil massage, avoid over-stimulation and irregular sleep.');
      if (domin[0][0] === 'Pitta') adv.push('Pitta balance: avoid excess heat, spice and anger; cooling foods, moderation in work intensity.');
      if (domin[0][0] === 'Kapha') adv.push('Kapha balance: daily vigorous exercise, lighter food, avoid oversleeping and heavy sweets.');
      adv.push(`Health-sensitive periods: dashas of the 6th lord (${l6}) and 8th lord (${lordOfHouse(8)}), and Saturn’s Sade Sati — schedule check-ups then.`);
      adv.push('This is traditional astrological commentary, not medical advice — always consult a qualified doctor.');
      areas.push({ key: 'health', title: 'Health & vitality', icon: '♥', score, rating: rating(score), points: pts, advice: adv });
    }
    // Career
    {
      const l10 = lordOfHouse(10);
      const amk = karakas.Amatyakaraka;
      const score = weighted([[H(10).score, 3], [kScore(l10), 2], [kScore('Sun'), 1], [kScore('Saturn'), 1], [kScore(amk), 1], [H(11).score, 1]]);
      const pts = [
        `10th house: ${houseLine(10)}`,
        `10th lord ${pDesc(l10)} — career is shaped by the ${ord(out[l10].house)} house matters: ${D.HOUSE[out[l10].house - 1].short}.`,
      ];
      for (const p of H(10).occupants) pts.push(`${p} in the 10th: ${D.PIH[p][9]}`);
      // D10
      const d10 = chart.vargas.D10;
      const d10L = d10.Lagna;
      const d10_10 = (d10L + 9) % 12;
      const d10occ = PLANETS.filter((p) => d10[p] === d10_10);
      pts.push(`Dasamsa (D10) ascendant ${SIGNS[d10L]} with 10th in ${SIGNS[d10_10]}${d10occ.length ? ' holding ' + list(d10occ) : ''} (lord ${SIGN_LORD[d10_10]}).`);
      pts.push(`Amatyakaraka (career significator) is ${amk}.`);
      // field suggestions
      const cand = {};
      const bump = (p, w) => { cand[p] = (cand[p] || 0) + w; };
      bump(l10, 3); H(10).occupants.forEach((p) => bump(p, 3)); bump(amk, 2); bump(SIGN_LORD[d10_10], 2); d10occ.forEach((p) => bump(p, 1.5));
      bump(SIGN_LORD[(P.Moon.sign + 9) % 12], 1);
      for (const p of PLANETS) bump(p, out[p].strength / 100);
      const top = Object.entries(cand).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
      pts.push(`Most indicated fields (from ${list(top)}): ${list(top.flatMap((p) => D.PLANET[p].careers.slice(0, 3)))}.`);
      const self = out.Mercury.house === 7 || H(7).occupants.includes('Mercury') || [lordOfHouse(7), lordOfHouse(10)].some((p) => out[p].conj.includes(lordOfHouse(1)));
      const servicePull = out[l10].house === 6 || H(6).occupants.length >= 2;
      pts.push(self ? 'Business/independent work is supported (links between 7th, 10th and Lagna lords or Mercury).' : servicePull ? 'Structured employment and service roles suit you better than pure entrepreneurship.' : 'Both employment and independent work are possible; dasha timing decides which phase favours which.');
      const ys = yogaNames('career').concat(yogaNames('raja'));
      if (ys.length) pts.push(`Career-boosting yogas: ${list([...new Set(ys)])}.`);
      areas.push({ key: 'career', title: 'Career & status', icon: '▲', score, rating: rating(score), points: pts, advice: [`Activate the 10th lord ${l10}: ${D.PLANET[l10].remedy}.`, 'Major career shifts tend to coincide with dashas of the 10th lord, planets in the 10th, and Saturn/Jupiter transits over the 10th from Lagna or Moon (see Life Timeline).'] });
    }
    // Wealth
    {
      const l2 = lordOfHouse(2), l11 = lordOfHouse(11);
      const score = weighted([[H(2).score, 2], [H(11).score, 2.5], [kScore(l2), 1], [kScore(l11), 1.5], [kScore('Jupiter'), 1], [H(9).score, 1], [H(5).score, 0.5]]);
      const pts = [`2nd house (savings, family wealth): ${houseLine(2)}`, `11th house (income & gains): ${houseLine(11)}`, `2nd lord ${pDesc(l2)}; 11th lord ${pDesc(l11)}.`];
      const s10 = H(10).sav, s11 = H(11).sav, s12 = H(12).sav;
      pts.push(`Ashtakavarga: 11th ${s11} vs 12th ${s12} points — ${s11 > s12 ? 'income tends to exceed expenses; savings grow' : 'expenses can match or exceed income; conscious saving is needed'}. 10th has ${s10}${s11 > s10 ? ' (gains come more easily than effort suggests)' : ''}.`);
      const ys = yogaNames('wealth');
      if (ys.length) pts.push(`Wealth yogas present: ${list([...new Set(ys)])}.`);
      const sources = [...new Set([l2, l11, ...H(2).occupants, ...H(11).occupants])].map((p) => `${p}: ${D.PLANET[p].careers[0]}`);
      pts.push(`Likely sources of money: ${list(sources.slice(0, 4))}.`);
      if (H(8).occupants.length || out[lordOfHouse(8)].house === 2 || out[lordOfHouse(8)].house === 11) pts.push('8th-house links: inheritance, insurance, spouse’s resources or sudden windfalls (and sudden losses) play a role.');
      if (H(5).occupants.includes('Rahu') || out[lordOfHouse(5)].house === 8) pts.push('Speculative tendencies: keep high-risk investments limited.');
      areas.push({ key: 'wealth', title: 'Money & wealth', icon: '◈', score, rating: rating(score), points: pts, advice: [`Wealth periods: dashas of ${list([...new Set([l2, l11, lordOfHouse(9), lordOfHouse(5)])])} — and Jupiter transiting the 2nd, 5th, 9th or 11th from your Moon.`, `Strengthen Jupiter (natural wealth karaka): ${D.PLANET.Jupiter.remedy}.`] });
    }
    // Relationships
    {
      const l7 = lordOfHouse(7);
      const karaka = female ? 'Jupiter' : 'Venus';
      const dk = karakas.Darakaraka;
      const d9 = chart.vargas.D9;
      const d9_7 = (d9.Lagna + 6) % 12;
      const score = weighted([[H(7).score, 3], [kScore(l7), 2], [kScore(karaka), 1.5], [kScore('Venus'), 1], [kScore(dk), 1]]);
      const pts = [`7th house: ${houseLine(7)}`, `7th lord ${pDesc(l7)} — partner may come through, or the relationship strongly involves, ${D.HOUSE[out[l7].house - 1].short}.`];
      for (const p of H(7).occupants) pts.push(`${p} in the 7th: ${D.PIH[p][6]}`);
      pts.push(`${karaka} (${female ? 'husband' : 'wife'} significator) is ${pDesc(karaka)}.`);
      pts.push(`Darakaraka (spouse indicator) ${dk}: partner may show ${D.PLANET[dk].positive} qualities.`);
      pts.push(`Navamsa 7th in ${SIGNS[d9_7]} (lord ${SIGN_LORD[d9_7]}), Navamsa Lagna ${SIGNS[d9.Lagna]}: the deeper nature of the marriage — ${D.SIGN[d9_7].element.toLowerCase()} element, ${D.SIGN[d9_7].quality.toLowerCase()} quality.`);
      if (H(7).occupants.some((p) => ['Saturn'].includes(p)) || out[l7].house === 12 || out.Saturn.aspects.includes(7)) pts.push('Saturn’s influence on the 7th suggests marriage after maturity (late twenties or later) and a serious, lasting bond.');
      if (H(7).occupants.includes('Rahu') || out.Venus.conj.includes('Rahu')) pts.push('Rahu’s involvement can bring an unconventional, inter-cultural or foreign partner.');
      const mang = yogas.find((y) => y.name.startsWith('Mangal'));
      if (mang) pts.push(`Mangal dosha: ${mang.strength}.`);
      areas.push({ key: 'relationships', title: 'Love, marriage & partnerships', icon: '❦', score, rating: rating(score), points: pts, advice: [`Relationship periods: dashas of ${list([...new Set([l7, 'Venus', ...H(7).occupants, karaka])])}, especially when Jupiter transits the 1st, 5th, 7th, 9th or 11th from your Lagna or Moon.`, `Strengthen Venus: ${D.PLANET.Venus.remedy}.`] });
    }
    // Children & creativity
    {
      const l5 = lordOfHouse(5);
      const score = weighted([[H(5).score, 3], [kScore(l5), 2], [kScore('Jupiter'), 2]]);
      const d7 = chart.vargas.D7;
      const pts = [`5th house: ${houseLine(5)}`, `5th lord ${pDesc(l5)}; Jupiter (putrakaraka) ${pDesc('Jupiter')}.`, `Saptamsa (D7) ascendant ${SIGNS[d7.Lagna]}; 5th there in ${SIGNS[(d7.Lagna + 4) % 12]}.`];
      for (const p of H(5).occupants) pts.push(`${p} in the 5th: ${D.PIH[p][4]}`);
      areas.push({ key: 'children', title: 'Children, creativity & intellect', icon: '✿', score, rating: rating(score), points: pts, advice: [`Timing for children: dashas of ${list([...new Set([l5, 'Jupiter', ...H(5).occupants])])}, with Jupiter transiting the 5th, 9th or 11th.`] });
    }
    // Education
    {
      const score = weighted([[H(4).score, 1.5], [H(5).score, 2], [H(9).score, 1], [kScore('Mercury'), 2], [kScore('Jupiter'), 1.5]]);
      const d24 = chart.vargas.D24;
      const pts = [`Mercury (learning) ${pDesc('Mercury')}; Jupiter (wisdom) ${pDesc('Jupiter')}.`, `4th (schooling): score ${H(4).score}/10. 5th (intelligence): ${H(5).score}/10. 9th (higher studies): ${H(9).score}/10.`, `Chaturvimsamsa (D24) ascendant ${SIGNS[d24.Lagna]}, ruled by ${SIGN_LORD[d24.Lagna]} — preferred style of learning has a ${D.SIGN[d24.Lagna].element.toLowerCase()} flavour.`];
      const ys = yogaNames('intellect');
      if (ys.length) pts.push(`Intellect yogas: ${list(ys)}.`);
      areas.push({ key: 'education', title: 'Education & learning', icon: '✎', score, rating: rating(score), points: pts, advice: [`Subjects that suit: ${list([...new Set([lordOfHouse(5), lordOfHouse(4), lordOfHouse(9)])].map((p) => D.PLANET[p].careers[0]))}.`] });
    }
    // Home, property & mother
    {
      const l4 = lordOfHouse(4);
      const score = weighted([[H(4).score, 3], [kScore(l4), 2], [kScore('Moon'), 1], [kScore('Mars'), 1], [kScore('Venus'), 1]]);
      const pts = [`4th house: ${houseLine(4)}`, `4th lord ${pDesc(l4)}; Moon (mother) ${pDesc('Moon')}; Mars (land) ${pDesc('Mars')}; Venus (vehicles) ${pDesc('Venus')}.`, `D4 ascendant ${SIGNS[chart.vargas.D4.Lagna]} (lord ${SIGN_LORD[chart.vargas.D4.Lagna]}).`];
      areas.push({ key: 'home', title: 'Home, property & mother', icon: '⌂', score, rating: rating(score), points: pts, advice: [`Property purchases are best in dashas of ${list([...new Set([l4, 'Mars', 'Venus', ...H(4).occupants])])} with Jupiter or Saturn favourably transiting the 4th.`] });
    }
    // Father, fortune & beliefs
    {
      const l9 = lordOfHouse(9);
      const score = weighted([[H(9).score, 3], [kScore(l9), 2], [kScore('Sun'), 1], [kScore('Jupiter'), 1.5]]);
      const pts = [`9th house: ${houseLine(9)}`, `9th lord ${pDesc(l9)}; Sun (father) ${pDesc('Sun')}.`, `Fortune peaks when ${l9} and Jupiter are activated by dasha or transit.`];
      for (const p of H(9).occupants) pts.push(`${p} in the 9th: ${D.PIH[p][8]}`);
      areas.push({ key: 'fortune', title: 'Luck, father & beliefs', icon: '☀', score, rating: rating(score), points: pts, advice: [`Strengthen fortune by honouring teachers and father figures; ${D.PLANET[l9].remedy}.`] });
    }
    // Siblings & courage
    {
      const l3 = lordOfHouse(3);
      const score = weighted([[H(3).score, 3], [kScore(l3), 2], [kScore('Mars'), 1.5]]);
      const pts = [`3rd house: ${houseLine(3)}`, `3rd lord ${pDesc(l3)}; Mars (courage) ${pDesc('Mars')}.`, `11th house (elder siblings & friends): score ${H(11).score}/10.`];
      areas.push({ key: 'siblings', title: 'Courage, siblings & communication', icon: '➶', score, rating: rating(score), points: pts, advice: [] });
    }
    // Travel & foreign
    {
      const l12 = lordOfHouse(12), l9 = lordOfHouse(9);
      const foreign = [];
      if ([9, 12, 7].includes(out.Rahu.house)) foreign.push(`Rahu in the ${ord(out.Rahu.house)}`);
      if ([12].includes(out[lordOfHouse(1)].house)) foreign.push('Lagna lord in the 12th');
      if (out[lordOfHouse(4)].house === 12 || out[l12].house === 4) foreign.push('4th–12th link (home abroad)');
      if (out[lordOfHouse(10)].house === 12 || out[l12].house === 10) foreign.push('10th–12th link (work abroad)');
      if (H(12).occupants.length >= 2) foreign.push('several planets in the 12th');
      if (['Cancer', 'Pisces', 'Scorpio'].includes(SIGNS[P.Moon.sign]) && [9, 12].includes(out.Moon.house)) foreign.push('watery Moon in a travel house');
      const score = clamp(4 + foreign.length * 1.5 + (H(12).score - 5) / 2 + (H(9).score - 5) / 3, 0, 10);
      const pts = [`12th house (foreign lands, expenses): ${houseLine(12)}`, `9th house (long journeys): score ${H(9).score}/10; 9th lord ${l9}.`, foreign.length ? `Foreign indicators: ${list(foreign)} — ${foreign.length >= 2 ? 'strong likelihood of living or working abroad' : 'travel and foreign connections are likely'}.` : 'Few classical indicators of permanent foreign settlement; travel is more for purpose than relocation.'];
      areas.push({ key: 'travel', title: 'Travel & foreign lands', icon: '✈', score: +score.toFixed(1), rating: rating(score), points: pts, advice: [`Relocation windows: Rahu, ${l12} and ${l9} periods.`] });
    }
    // Spirituality
    {
      const ak = karakas.Atmakaraka;
      const kmsa = chart.vargas.D9[ak];
      const kOcc = PLANETS.filter((p) => chart.vargas.D9[p] === kmsa && p !== ak);
      const score = weighted([[H(9).score, 1.5], [H(12).score, 1.5], [kScore('Jupiter'), 1.5], [kScore('Ketu'), 1], [H(5).score, 0.5], [yogas.some((y) => y.kind === 'spiritual') ? 9 : 5, 1]]);
      const pts = [`Karakamsa (Atmakaraka ${ak} in Navamsa) is ${SIGNS[kmsa]}${kOcc.length ? ', joined there by ' + list(kOcc) : ''}.`, `Ketu (moksha) in the ${ord(out.Ketu.house)} house: ${D.PIH.Ketu[out.Ketu.house - 1]}`, `Rahu in the ${ord(out.Rahu.house)} house shows this life’s hunger/growth edge: ${D.PIH.Rahu[out.Rahu.house - 1]}`, `D20 (spiritual practice) ascendant ${SIGNS[chart.vargas.D20.Lagna]} ruled by ${SIGN_LORD[chart.vargas.D20.Lagna]}.`];
      const path = { Sun: 'Surya/solar practices, karma yoga through leadership', Moon: 'devotion (bhakti) to the Divine Mother', Mars: 'disciplined sadhana, Hanuman/Skanda worship', Mercury: 'study of scripture, jnana through learning, Vishnu', Jupiter: 'guru-led study, Vedic knowledge, Shiva/Dakshinamurthy', Venus: 'devotional arts, Lakshmi worship, bhakti through music', Saturn: 'service (seva), austerity, Shani/Hanuman worship' };
      pts.push(`Suggested path (from Atmakaraka): ${path[ak]}.`);
      areas.push({ key: 'spirit', title: 'Spirituality & inner purpose', icon: 'ॐ', score, rating: rating(score), points: pts, advice: [] });
    }
    return areas;
  }

  /* ================= Dasha timeline ================= */
  function lifeStage(age) {
    if (age < 7) return 'early childhood';
    if (age < 14) return 'childhood & schooling';
    if (age < 22) return 'adolescence & education';
    if (age < 32) return 'young adulthood — career start, relationships';
    if (age < 45) return 'establishment — career, family, assets';
    if (age < 60) return 'consolidation & mid-life';
    if (age < 75) return 'elder years — wisdom, legacy, health';
    return 'late life';
  }
  const STAGE_LENS = {
    1: ['health, growth and temperament', 'identity, health and new self-direction'],
    2: ['family environment and speech/diet', 'savings, family and speech'],
    3: ['siblings, play, hobbies and courage', 'initiative, skills, communication and short trips'],
    4: ['home life, mother and schooling', 'home, property, vehicles, mother and inner peace'],
    5: ['studies, intelligence and creativity', 'romance, children, creativity and investments'],
    6: ['health ups and downs, competition at school', 'work pressure, health, debts or rivals — and the strength to overcome them'],
    7: ['relationships with others and the parents’ partnership', 'marriage, partnerships, contracts and public dealings'],
    8: ['sudden changes, health sensitivity', 'transformation, crises, inheritance, research and in-laws'],
    9: ['father, teachers, religion and luck', 'fortune, higher learning, long travel, father and mentors'],
    10: ['father’s career, discipline and achievements', 'career, status, authority and achievements'],
    11: ['friends, elder siblings and rewards', 'income, gains, networks and fulfilment of desires'],
    12: ['expenses, travel or separation from home', 'expenses, foreign lands, isolation, spirituality and rest'],
  };

  function planetHouses(c, p) {
    const { out, P, relHouse } = c;
    const hs = new Set([out[p].house, ...out[p].owns]);
    if (p === 'Rahu' || p === 'Ketu') { const disp = SIGN_LORD[P[p].sign]; hs.add(out[disp].house); }
    return [...hs].sort((a, b) => a - b);
  }

  function periodTone(c, p) {
    const { out } = c;
    let t = (out[p].strength - 50) / 10 + out[p].functional.score;
    if (DUSTHANA.includes(out[p].house) && !out[p].owns.some((h) => DUSTHANA.includes(h))) t -= 1;
    return t;
  }
  const toneWord = (t) => (t >= 2.2 ? 'very favourable' : t >= 0.8 ? 'favourable' : t >= -0.8 ? 'mixed' : t >= -2.2 ? 'challenging' : 'demanding');
  const toneClass = (t) => (t >= 0.8 ? 'good' : t >= -0.8 ? 'mixed' : 'hard');

  function eventFlags(c, lords, ageMid) {
    const { lordOfHouse, H, opts } = c;
    const touches = (h) => lords.some((p) => planetHouses(c, p).includes(h) || lordOfHouse(h) === p || H(h).occupants.includes(p));
    const has = (p) => lords.includes(p);
    const f = [];
    const female = opts.gender === 'female';
    if (ageMid >= 4 && ageMid < 25 && (touches(4) || touches(5) || has('Mercury') || has('Jupiter'))) f.push(['Education', 'learning and academic progress are highlighted']);
    if (ageMid >= 20 && ageMid < 42 && (touches(7) || has('Venus') || (female && has('Jupiter')))) f.push(['Relationships', 'a key window for romance, commitment or marriage']);
    if (ageMid >= 22 && ageMid < 46 && (touches(5) || has('Jupiter')) && (touches(7) || touches(11) || touches(9))) f.push(['Children', 'conducive to the birth of children or growth of creative projects']);
    if (ageMid >= 18 && (touches(10) || has('Sun') && touches(11))) f.push(['Career', 'professional change, promotion or new responsibility']);
    if (ageMid >= 16 && (touches(2) || touches(11)) && lords.some((p) => c.out[p].strength >= 45)) f.push(['Wealth', 'income growth and accumulation are supported']);
    if (ageMid >= 18 && (touches(4) && (has('Mars') || has('Venus') || has(lordOfHouse(4))))) f.push(['Property', 'home, land or vehicle matters come up']);
    if (touches(12) || has('Rahu')) f.push(['Travel/relocation', 'travel, foreign links or a change of residence']);
    if (touches(6) || touches(8)) f.push(['Health care', 'look after health, avoid risk; stress or setbacks are possible']);
    if (touches(8) || has('Ketu')) f.push(['Transformation', 'sudden changes, endings and new beginnings; inner growth']);
    if (ageMid >= 30 && (touches(9) || touches(12) || has('Ketu') || has('Jupiter'))) f.push(['Spiritual growth', 'deepening of faith, study or practice']);
    return f;
  }

  function buildTimeline(c) {
    const { chart, birth, out, transitsLife } = c;
    const res = [];
    const maxEnd = J.addYears(birth, 100);
    for (const md of chart.dasha.maha) {
      if (md.end <= birth) continue;
      if (md.start >= maxEnd) break;
      const s = md.start < birth ? birth : md.start;
      const a0 = Math.max(0, ageAt(birth, s)), a1 = ageAt(birth, md.end);
      const hs = planetHouses(c, md.lord);
      const tone = periodTone(c, md.lord);
      const stage = lifeStage((a0 + a1) / 2);
      const young = (a0 + a1) / 2 < 18;
      const themes = hs.map((h) => STAGE_LENS[h][young ? 0 : 1]);
      const o = out[md.lord];
      const pd = D.PLANET[md.lord];
      let text = `${md.lord} Mahadasha covers ${stage}. ${md.lord} is ${o.strengthLabel} (${o.dignity}) in the ${ord(o.house)} house` + (o.owns.length ? ` and rules the ${list(o.owns.map(ord))}` : '') + `, and is functionally ${o.functional.label} for your Ascendant. `;
      text += `Life focuses on ${list(themes)}. ${md.lord}'s natural themes — ${pd.karaka.split(', ').slice(0, 4).join(', ')} — come to the fore. `;
      text += `Overall tone: ${toneWord(tone)}. `;
      text += tone >= 0.8 ? `Expect growth and opportunities, especially when you lean into ${md.lord}'s strengths (${pd.positive}).` : tone >= -0.8 ? `Results come with effort; manage ${md.lord}'s shadow (${pd.negative}) and use its gifts (${pd.positive}).` : `A period of testing and karmic lessons; patience, discipline and ${md.lord} remedies (${pd.remedy}) help greatly.`;
      const ss = transitsLife.sadeSati.filter((x) => x.start < md.end && x.end > s);
      if (ss.length) text += ` Saturn's Sade Sati overlaps ${ss.map((x) => `${fmtMonth(x.start < s ? s : x.start)}–${fmtMonth(x.end > md.end ? md.end : x.end)}`).join(', ')}: a phase of maturing through responsibility.`;
      const ads = [];
      for (const ad of md.sub) {
        if (ad.end <= birth || ad.start >= maxEnd) continue;
        const as = ad.start < birth ? birth : ad.start;
        const aa0 = ageAt(birth, as), aa1 = ageAt(birth, ad.end);
        const t2 = (tone + periodTone(c, ad.lord)) / 2;
        const rel = ad.lord === md.lord ? 'self' : (NAT_FRIENDS[md.lord].f.includes(ad.lord) ? 'friendly' : NAT_FRIENDS[md.lord].e.includes(ad.lord) ? 'tense' : 'neutral');
        const flags = eventFlags(c, [ad.lord], (aa0 + aa1) / 2);
        const adHs = planetHouses(c, ad.lord);
        let atext = `${ad.lord} activates ${list(adHs.map((h) => STAGE_LENS[h][(aa0 + aa1) / 2 < 18 ? 0 : 1].split(',')[0]))}. `;
        atext += rel === 'self' ? `The pure ${md.lord} sub-period: its results show most clearly.` : rel === 'friendly' ? `${ad.lord} and ${md.lord} are natural friends — the period flows more smoothly.` : rel === 'tense' ? `${ad.lord} and ${md.lord} are natural enemies — some friction or mixed results.` : `${ad.lord} is neutral to ${md.lord}.`;
        const relFromMD = ((c.P[ad.lord].sign - c.P[md.lord].sign + 12) % 12) + 1;
        if ([6, 8, 12].includes(relFromMD)) atext += ` ${ad.lord} sits ${ord(relFromMD)} from ${md.lord}: watch for obstacles, health or expenses.`;
        else if ([1, 5, 9, 4, 7, 10, 11].includes(relFromMD)) atext += ` ${ad.lord} sits ${ord(relFromMD)} from ${md.lord}: supportive placement.`;
        ads.push({ lord: ad.lord, start: as, end: ad.end, ageStart: aa0, ageEnd: aa1, tone: toneWord(t2), toneClass: toneClass(t2), flags, text: atext, sub: ad.sub });
      }
      res.push({ lord: md.lord, start: s, end: md.end, ageStart: a0, ageEnd: a1, tone: toneWord(tone), toneClass: toneClass(tone), text, ads });
    }
    return res;
  }

  /* ================= Overview ================= */
  function buildOverview(c) {
    const { chart, P, out, yogas, karakas, lordOfHouse } = c;
    const strongest = PLANETS.slice().sort((a, b) => out[b].strength - out[a].strength);
    const lines = [];
    lines.push(`${SIGNS[chart.lagna.sign]} Ascendant, ${SIGNS[P.Moon.sign]} Moon in ${P.Moon.nakshatra.name}, ${SIGNS[P.Sun.sign]} Sun (sidereal/Lahiri).`);
    lines.push(`Strongest planets: ${list(strongest.slice(0, 3).map((p) => `${p} (${out[p].strength})`))}. Most challenged: ${list(strongest.slice(-2).map((p) => `${p} (${out[p].strength})`))}.`);
    const yk = SEVEN.filter((p) => out[p].functional.label === 'yogakaraka');
    if (yk.length) lines.push(`Yogakaraka (most beneficial planet for your Ascendant): ${list(yk)}.`);
    lines.push(`Functional benefics: ${list(SEVEN.filter((p) => ['benefic', 'yogakaraka'].includes(out[p].functional.label)))}; functional malefics: ${list(SEVEN.filter((p) => out[p].functional.label === 'malefic')) || 'none'}.`);
    const good = yogas.filter((y) => y.kind !== 'dosha' && y.kind !== 'strength');
    const bad = yogas.filter((y) => y.kind === 'dosha' && y.strength !== 'cancelled');
    lines.push(`${good.length} beneficial yogas and ${bad.length} doshas detected (see Yogas tab).`);
    lines.push(`Atmakaraka ${karakas.Atmakaraka}, Amatyakaraka ${karakas.Amatyakaraka}, Darakaraka ${karakas.Darakaraka}.`);
    return { lines, strongest, lagnaLord: lordOfHouse(1) };
  }

  /* ================= Present day ================= */
  const MOON_TRANSIT = [
    'Moon over your natal Moon: emotions are heightened and personal; good for self-care and fresh starts, but avoid over-reacting.',
    'Moon in 2nd from natal Moon: attention on money, food and family talk; spend mindfully.',
    'Moon in 3rd: confident and communicative; a good day for effort, calls and short trips.',
    'Moon in 4th: you may feel restless or home-focused; rest and nurture yourself.',
    'Moon in 5th: mental fatigue or emotional ups and downs; avoid speculation, enjoy creative play.',
    'Moon in 6th: practical and effective; good for health routines, clearing tasks and resolving disputes.',
    'Moon in 7th: social and relationship-oriented; pleasant time with partner and others.',
    'Moon in 8th (Chandrashtama): the most sensitive day of the month — avoid major decisions, travel risks and arguments.',
    'Moon in 9th: reflective, spiritual mood; luck is moderate — keep plans simple.',
    'Moon in 10th: productive and visible at work; good for professional tasks.',
    'Moon in 11th: gains, good news and friends; a favourable, uplifting day.',
    'Moon in 12th: low energy and higher expenses; rest, meditate, finish rather than start.',
  ];

  function present(analysis, now) {
    const c = analysis.ctx;
    const { chart, P, out, birth, relHouse, houseOfSign } = c;
    now = now || new Date();
    const pos = J.positionsAt(now);
    const ms = P.Moon.sign;
    const transits = PLANETS.map((p) => {
      const fromMoon = relHouse(ms, pos[p].sign);
      const fromLagna = houseOfSign(pos[p].sign);
      const good = D.GOCHARA_GOOD[p].includes(fromMoon);
      const bav = chart.ashtakavarga.bav[p] ? chart.ashtakavarga.bav[p][pos[p].sign] : null;
      const sav = chart.ashtakavarga.sav[pos[p].sign];
      let verdict = good ? 'favourable' : 'unfavourable';
      if (bav !== null) { if (good && bav <= 2) verdict = 'mildly favourable'; if (!good && bav >= 5) verdict = 'mixed (protected by Ashtakavarga)'; }
      return { planet: p, ...pos[p], fromMoon, fromLagna, good, bav, sav, verdict, text: `${p} transits your ${ord(fromLagna)} house from Lagna (${D.HOUSE[fromLagna - 1].short}) and ${ord(fromMoon)} from Moon.` };
    });
    const T = Object.fromEntries(transits.map((t) => [t.planet, t]));
    const da = J.dashaAt(chart.dasha, now);
    const satFromMoon = T.Saturn.fromMoon;
    const sadeSati = satFromMoon === 12 ? 'Sade Sati — rising phase (Saturn 12th from Moon): expenses, sleep, letting go of the old.' : satFromMoon === 1 ? 'Sade Sati — peak phase (Saturn over the Moon): pressure on mind and health, major restructuring, maturity.' : satFromMoon === 2 ? 'Sade Sati — setting phase (Saturn 2nd from Moon): finances and family need care; relief is approaching.' : satFromMoon === 4 ? 'Kantaka Shani (Saturn 4th from Moon): home and peace of mind under pressure.' : satFromMoon === 8 ? 'Ashtama Shani (Saturn 8th from Moon): a testing phase — health, obstacles and sudden changes; go slow.' : null;
    const wd = now.getDay();
    const panch = J.panchanga(pos.Sun.lon, pos.Moon.lon, wd);
    const taraIdx = ((pos.Moon.nakshatra.index - P.Moon.nakshatra.index + 27) % 27) % 9;
    const tara = D.TARA[taraIdx];
    const moonFromMoon = T.Moon.fromMoon;

    // Score the day
    let dayScore = 5;
    dayScore += D.GOCHARA_GOOD.Moon.includes(moonFromMoon) ? 1.5 : -1;
    if (moonFromMoon === 8) dayScore -= 1.5;
    dayScore += tara[1] === 'good' ? 1 : tara[1] === 'bad' ? -1 : 0;
    dayScore += panch.yoga.auspicious ? 0.3 : -0.5;
    dayScore += panch.karana.auspicious ? 0 : -0.5;
    const dTone = da.md && da.ad ? (periodTone(c, da.md.lord) + periodTone(c, da.ad.lord) + (da.pd ? periodTone(c, da.pd.lord) : 0)) / 3 : 0;
    dayScore += dTone * 0.6;
    dayScore = clamp(+dayScore.toFixed(1), 0, 10);

    // period commentary
    const periodText = (lvl, p) => {
      if (!p) return '';
      const hs = planetHouses(c, p.lord);
      const o = out[p.lord];
      const flags = eventFlags(c, [p.lord], ageAt(birth, now));
      return `${lvl} ${p.lord} (${fmtDate(p.start)} – ${fmtDate(p.end)}): activates ${list(hs.map((h) => STAGE_LENS[h][1].split(',').slice(0, 2).join(',')))}. ${p.lord} is ${o.strengthLabel}, functionally ${o.functional.label}.` + (flags.length ? ` Themes: ${flags.map((f) => f[0].toLowerCase()).join(', ')}.` : '');
    };
    const areaNow = {};
    const touchNow = (h) => [da.md, da.ad, da.pd].filter(Boolean).some((p) => planetHouses(c, p.lord).includes(h));
    const tr = (p, hs) => hs.includes(T[p].fromLagna) || hs.includes(T[p].fromMoon);
    const cm = [];
    // Career
    cm.push(['Career', (touchNow(10) ? 'Your running dasha activates the 10th house — career matters are in focus right now. ' : 'Career is not the main dasha theme now; steady progress rather than big shifts. ') + (tr('Jupiter', [10, 11, 9]) ? 'Jupiter’s transit supports growth and recognition. ' : '') + (T.Saturn.fromLagna === 10 ? 'Saturn transits your 10th house: heavy workload and responsibility that builds lasting status. ' : '') + ([3, 6, 11].includes(T.Saturn.fromMoon) ? 'Saturn is in an upachaya house from your Moon, supporting persistent effort and wins over competitors. ' : [3, 6, 11].includes(T.Saturn.fromLagna) ? 'Saturn in an upachaya house from Lagna supports persistent effort. ' : '') + (T.Mars.fromLagna === 10 ? 'Mars in the 10th adds drive — act decisively but avoid conflicts with superiors.' : '')]);
    cm.push(['Money', (touchNow(2) || touchNow(11) ? 'Wealth houses are activated by the dasha — a good phase to build income and savings. ' : '') + (touchNow(12) ? 'The 12th house is active: expenses, travel or investments outflow; budget carefully. ' : '') + (tr('Jupiter', [2, 11]) ? 'Jupiter transiting a wealth house brings gains. ' : '') + (sadeSati && /setting/.test(sadeSati) ? 'Sade Sati’s setting phase advises caution with money and family.' : '') || 'Money flow is steady; no strong dasha or transit triggers either way — maintain routines.']);
    cm.push(['Relationships', (touchNow(7) ? 'The 7th house is activated — partnerships and marriage matters are prominent. ' : '') + (tr('Jupiter', [7, 1, 5]) ? 'Jupiter blesses relationships and new commitments now. ' : '') + (T.Venus.fromMoon && D.GOCHARA_GOOD.Venus.includes(T.Venus.fromMoon) ? 'Venus transit is supportive for affection and harmony. ' : 'Venus transit is less supportive — be patient and kind in close relationships. ') + (T.Mars.fromLagna === 7 ? 'Mars in the 7th can spark arguments; pause before reacting.' : '')]);
    cm.push(['Health', (touchNow(6) || touchNow(8) ? 'Dasha activates the 6th/8th — prioritise health, sleep and check-ups. ' : '') + (tr('Saturn', [1, 8]) ? 'Saturn’s transit over the 1st/8th asks for discipline with body and rest. ' : '') + (T.Rahu.fromLagna === 1 || T.Ketu.fromLagna === 1 ? 'Nodal transit over the Ascendant can bring confusing symptoms or stress; stay grounded. ' : '') + (moonFromMoon === 8 ? 'Today is Chandrashtama — keep it gentle.' : 'Energy levels are reasonable; keep regular routines.')]);
    cm.push(['Mind', `${MOON_TRANSIT[moonFromMoon - 1]} ` + (sadeSati ? `${sadeSati.split(':')[0]} adds weight to the mind — patience and routine help. ` : '') + (T.Rahu.fromMoon === 1 || T.Ketu.fromMoon === 1 ? 'Rahu/Ketu over the Moon can heighten anxiety or confusion; meditation is strongly advised.' : '')]);
    for (const x of cm) areaNow[x[0]] = x[1];

    // Upcoming events (next 24 months)
    const upcoming = [];
    const horizon = new Date(now.getTime() + 2 * 365.25 * J.DAY_MS);
    for (const p of ['Jupiter', 'Saturn', 'Rahu']) {
      const tl = J.signTimeline(p, now, horizon, 2);
      for (const seg of tl.slice(1)) upcoming.push({ date: seg.start, text: `${p} enters ${SIGNS[seg.sign]} — your ${ord(houseOfSign(seg.sign))} house from Lagna (${D.HOUSE[houseOfSign(seg.sign) - 1].short}), ${ord(relHouse(ms, seg.sign))} from Moon (${D.GOCHARA_GOOD[p].includes(relHouse(ms, seg.sign)) ? 'favourable' : 'challenging'} by classical gochara).` });
    }
    if (da.md) for (const ad of da.md.sub.concat(J.dashaAt(chart.dasha, new Date(da.md.end.getTime() + 1000)).md?.sub || [])) {
      if (ad.start > now && ad.start < horizon) upcoming.push({ date: ad.start, text: `Antardasha changes to ${ad.lord} (until ${fmtDate(ad.end)}).` });
    }
    if (da.md && da.md.end > now && da.md.end < horizon) upcoming.push({ date: da.md.end, text: `Major period (Mahadasha) changes from ${da.md.lord} to ${DASHA_ORDER[(DASHA_ORDER.indexOf(da.md.lord) + 1) % 9]}: a significant life chapter turns.` });
    upcoming.sort((a, b) => a.date - b.date);

    // Next 12 months month-by-month
    const months = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 15, 12);
      const p = J.positionsAt(d);
      const dd = J.dashaAt(chart.dasha, d);
      const sunH = houseOfSign(p.Sun.sign), marsH = houseOfSign(p.Mars.sign), jupM = relHouse(ms, p.Jupiter.sign), satM = relHouse(ms, p.Saturn.sign);
      let sc = 5 + (D.GOCHARA_GOOD.Sun.includes(relHouse(ms, p.Sun.sign)) ? 0.8 : -0.4) + (D.GOCHARA_GOOD.Mars.includes(relHouse(ms, p.Mars.sign)) ? 0.8 : -0.4) + (D.GOCHARA_GOOD.Jupiter.includes(jupM) ? 1 : -0.5) + (D.GOCHARA_GOOD.Saturn.includes(satM) ? 1 : [12, 1, 2, 8].includes(satM) ? -1 : -0.3) + (dd.pd ? periodTone(c, dd.pd.lord) * 0.5 : 0) + (dd.ad ? periodTone(c, dd.ad.lord) * 0.4 : 0);
      sc = clamp(+sc.toFixed(1), 0, 10);
      months.push({ date: d, score: sc, text: `Sun lights up your ${ord(sunH)} house (${D.HOUSE[sunH - 1].short}); Mars energises the ${ord(marsH)} (${D.HOUSE[marsH - 1].short.split(',')[0]}).` + (dd.pd ? ` Sub-period: ${dd.ad.lord}/${dd.pd.lord}.` : '') });
    }

    return {
      now, transits, dasha: da, sadeSati, panchanga: panch, tara: { name: tara[0], quality: tara[1], text: tara[2] }, moonText: MOON_TRANSIT[moonFromMoon - 1],
      dayScore, age: ageAt(birth, now), periods: [periodText('Mahadasha', da.md), periodText('Antardasha', da.ad), periodText('Pratyantardasha', da.pd)].filter(Boolean),
      areaNow, upcoming: upcoming.slice(0, 12), months,
    };
  }

  G.JyotishInterpret = { analyze, present, ord, list, fmtDate, fmtMonth, ageAt, planetHouses };
})(typeof globalThis !== 'undefined' ? globalThis : window);
