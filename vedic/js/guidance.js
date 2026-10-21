/*
 * Offline question answering: life-event timing, health questions,
 * remedies (mantra, gemstones & crystals, charity) and spiritual practice guidance.
 * Built on top of JyotishInterpret.analyze(); no network, no AI.
 */
(function (G) {
  'use strict';
  const J = G.Jyotish, D = G.JyotishData, I = G.JyotishInterpret;
  const { SIGNS, PLANETS, SIGN_LORD } = J;
  const { ord, list, fmtMonth, ageAt, planetHouses } = I;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const MONTH = 30.44 * J.DAY_MS;

  /* ================= Remedies data ================= */
  const REMEDY = {
    Sun: { beej: 'Om Hraam Hreem Hraum Sah Suryaya Namah', count: 7000, deity: 'Surya; Lord Rama; Aditya Hridayam stotra', gem: 'Ruby (Manik)', alt: 'Red garnet, red spinel, sunstone', crystal: 'Sunstone, carnelian, citrine', metal: 'gold or copper', finger: 'ring finger', colour: 'red, saffron, gold', fast: 'Sunday', charity: 'wheat, jaggery, copper, red cloth — to elders or father-figures', act: 'rise early and offer water to the rising Sun; respect your father and authority; take responsibility' },
    Moon: { beej: 'Om Shraam Shreem Shraum Sah Chandraya Namah', count: 11000, deity: 'Shiva (Chandrashekhara); Divine Mother (Parvati/Gauri)', gem: 'Pearl (Moti)', alt: 'Moonstone, white coral', crystal: 'Moonstone, selenite, rose quartz', metal: 'silver', finger: 'little finger', colour: 'white, silver, pale blue', fast: 'Monday', charity: 'rice, milk, white cloth, water — to mothers, women or the needy', act: 'regular sleep, time near water, journaling; honour your mother; keep a calm evening routine' },
    Mars: { beej: 'Om Kraam Kreem Kraum Sah Bhaumaya Namah', count: 10000, deity: 'Hanuman; Kartikeya/Murugan; Mangal stotra', gem: 'Red Coral (Moonga)', alt: 'Carnelian', crystal: 'Carnelian, red jasper, bloodstone', metal: 'gold or copper', finger: 'ring finger', colour: 'red, coral', fast: 'Tuesday', charity: 'red lentils (masoor), jaggery, blood donation, help to soldiers or athletes', act: 'daily vigorous exercise; martial arts or sport; channel anger into discipline; serve siblings' },
    Mercury: { beej: 'Om Braam Breem Braum Sah Budhaya Namah', count: 9000, deity: 'Vishnu; Vishnu Sahasranama', gem: 'Emerald (Panna)', alt: 'Peridot, green tourmaline, green jade', crystal: 'Green aventurine, jade, amazonite', metal: 'gold', finger: 'little finger', colour: 'green', fast: 'Wednesday', charity: 'green moong, books, stationery, school fees — to students', act: 'study daily, write things down, keep promises, speak truthfully and kindly' },
    Jupiter: { beej: 'Om Graam Greem Graum Sah Gurave Namah', count: 19000, deity: 'Brihaspati; Dakshinamurthy; Guru; Vishnu', gem: 'Yellow Sapphire (Pukhraj)', alt: 'Yellow topaz, citrine', crystal: 'Citrine, yellow calcite', metal: 'gold', finger: 'index finger', colour: 'yellow, gold', fast: 'Thursday', charity: 'turmeric, chana dal, yellow cloth, bananas, support for teachers or education', act: 'respect teachers; study scripture or philosophy; practise gratitude and generosity' },
    Venus: { beej: 'Om Draam Dreem Draum Sah Shukraya Namah', count: 16000, deity: 'Lakshmi; Shukra; Durga', gem: 'Diamond (Heera)', alt: 'White sapphire, zircon, clear quartz', crystal: 'Clear quartz, rose quartz, opal', metal: 'platinum or silver', finger: 'middle or ring finger', colour: 'white, pastel, pink', fast: 'Friday', charity: 'white sweets, rice, perfume, clothes — to women or artists', act: 'beauty and cleanliness at home; arts and music; respect women and your partner' },
    Saturn: { beej: 'Om Praam Preem Praum Sah Shanaischaraya Namah', count: 23000, deity: 'Shani; Hanuman; Lord Shiva; Hanuman Chalisa', gem: 'Blue Sapphire (Neelam) — test 3–7 days first', alt: 'Amethyst, blue spinel, iolite, lapis lazuli', crystal: 'Amethyst, black tourmaline, smoky quartz', metal: 'silver or panchadhatu', finger: 'middle finger', colour: 'dark blue, black', fast: 'Saturday', charity: 'black sesame, mustard oil, iron, blankets — to the elderly, labourers or the poor', act: 'serve the elderly and disadvantaged; keep routines; be scrupulously honest at work' },
    Rahu: { beej: 'Om Bhraam Bhreem Bhraum Sah Rahave Namah', count: 18000, deity: 'Durga; Bhairava; Durga Saptashati', gem: 'Hessonite (Gomed)', alt: 'Spessartite or orange garnet', crystal: 'Black tourmaline, labradorite, hematite', metal: 'silver', finger: 'middle finger', colour: 'smoky blue, dark grey', fast: 'Saturday', charity: 'blankets, black gram (urad), coconut — to outcast or marginalised people', act: 'avoid intoxicants and shortcuts; reduce screen/news overload; meditate daily' },
    Ketu: { beej: 'Om Sraam Sreem Sraum Sah Ketave Namah', count: 17000, deity: 'Ganesha; Chitragupta; Ganapati Atharvashirsha', gem: "Cat's Eye (Lehsunia)", alt: "Tiger's eye (quartz cat's eye)", crystal: "Tiger's eye, fluorite, smoky quartz", metal: 'silver', finger: 'little or middle finger', colour: 'grey, earthy multi-colour', fast: 'Tuesday', charity: 'multi-coloured blankets, food for stray dogs, sesame', act: 'meditation, silence, simplify possessions; care for dogs; finish what you start' },
  };

  function remedies(an, pr) {
    const c = an.ctx, out = an.planets;
    const lord = (h) => c.lordOfHouse(h);
    // Lords of the 6th/8th are avoided unless they also rule a trine (1st, 5th, 9th).
    const trineLords = new Set([lord(1), lord(5), lord(9)]);
    const malLords = new Set([lord(6), lord(8)].filter((p) => !trineLords.has(p)));
    // Classical stone selection: Lagna lord (life stone), 5th lord (lucky stone), 9th lord (fortune stone).
    const stones = [];
    const addStone = (p, role) => { if (!stones.find((s) => s.planet === p)) stones.push({ planet: p, role, ...REMEDY[p] }); else stones.find((s) => s.planet === p).role += ' & ' + role; };
    addStone(lord(1), 'Life stone (Lagna lord)');
    if (!malLords.has(lord(5))) addStone(lord(5), 'Lucky stone (5th lord)');
    if (!malLords.has(lord(9))) addStone(lord(9), 'Fortune stone (9th lord)');
    for (const p of J.SEVEN) if (out[p].functional.label === 'yogakaraka') addStone(p, 'Yogakaraka');
    const avoid = J.SEVEN.filter((p) => !stones.find((s) => s.planet === p) && (out[p].functional.label === 'malefic' || malLords.has(p)));
    // Planets needing pacification (mantra/charity), ranked
    const needs = PLANETS.map((p) => {
      let n = 0;
      const why = [];
      if (out[p].strength < 40) { n += 2; why.push(`${out[p].strengthLabel} in the chart`); }
      if (out[p].combust) { n += 1; why.push('combust'); }
      if (out[p].dignity === 'debilitated' && !(out[p].neechaBhanga || []).length) { n += 1; why.push('debilitated'); }
      if (pr.dasha.md && pr.dasha.md.lord === p) { n += 2; why.push('ruling your current Mahadasha'); }
      if (pr.dasha.ad && pr.dasha.ad.lord === p) { n += 1.5; why.push('ruling your current Antardasha'); }
      if (p === 'Saturn' && pr.sadeSati) { n += 1.5; why.push('Saturn transit pressure on your Moon'); }
      return { planet: p, need: n, why };
    }).filter((x) => x.need >= 1.5).sort((a, b) => b.need - a.need);
    return {
      stones, avoid, needs,
      note: 'Traditional rule: wear the gemstone of a planet only if it is functionally beneficial for your Ascendant — strengthening a malefic can amplify its problems. Pacify difficult planets with mantra, charity and conduct instead. Crystals are gentler, modern substitutes with traditional colour associations. Consult an experienced astrologer before wearing Blue Sapphire, Hessonite or Cat’s Eye.',
    };
  }

  /* ================= Body map for health questions ================= */
  const BODY = [
    { re: /head|headache|migraine|brain|scalp|hair|dizz|vertigo/, area: 'head', houses: [1], sign: 0, planets: ['Sun', 'Mars'] },
    { re: /eye|vision|sight/, area: 'eyes', houses: [2, 12], sign: 1, planets: ['Sun', 'Moon', 'Venus'] },
    { re: /face|mouth|teeth|tooth|gum|jaw|throat|neck|thyroid|voice|tonsil|tongue/, area: 'face, mouth, throat & neck', houses: [2], sign: 1, planets: ['Mercury', 'Venus', 'Saturn'] },
    { re: /\bear|hearing|tinnitus/, area: 'ears', houses: [3, 11], sign: 2, planets: ['Jupiter', 'Saturn'] },
    { re: /shoulder|arm|elbow|hand|wrist|finger|collar/, area: 'shoulders, arms & hands', houses: [3], sign: 2, planets: ['Mercury', 'Mars'] },
    { re: /lung|breath|asthma|cough|bronch|respirat/, area: 'lungs & breathing', houses: [3, 4], sign: 2, planets: ['Mercury', 'Moon', 'Saturn'] },
    { re: /chest|breast|rib/, area: 'chest', houses: [4], sign: 3, planets: ['Moon'] },
    { re: /heart|palpitat|cardi|angina/, area: 'heart', houses: [4, 5], sign: 4, planets: ['Sun', 'Moon'] },
    { re: /stomach|acid|gastr|nausea|ulcer|appetite|vomit|reflux/, area: 'stomach & upper digestion', houses: [5, 4], sign: 3, planets: ['Moon', 'Sun'] },
    { re: /upper back|spine|spinal|posture/, area: 'spine & upper back', houses: [5], sign: 4, planets: ['Sun', 'Saturn'] },
    { re: /intestin|bowel|ibs|constipat|diarr|abdomen|abdominal|colon|gut|bloat|digest/, area: 'intestines & digestion', houses: [6], sign: 5, planets: ['Mercury', 'Moon'] },
    { re: /lower back|kidney|urinar|uti|lumbar/, area: 'kidneys & lower back', houses: [7], sign: 6, planets: ['Venus', 'Saturn'] },
    { re: /reproduct|uterus|ovar|menstru|period|pcos|prostate|genital|sexual|bladder|piles|hemorrh|haemorrh|fertility|pelvi/, area: 'reproductive & excretory organs', houses: [8, 7], sign: 7, planets: ['Mars', 'Venus'] },
    { re: /hip|thigh|liver|fatty|sciatica|glute/, area: 'hips, thighs & liver', houses: [9], sign: 8, planets: ['Jupiter'] },
    { re: /sugar|diabet|insulin|pancrea|cholesterol|weight|obes/, area: 'metabolism (sugar, fat, weight)', houses: [9, 6], sign: 8, planets: ['Jupiter', 'Venus'] },
    { re: /knee|joint|bone|arthrit|osteo|cartilage|ligament/, area: 'knees, joints & bones', houses: [10], sign: 9, planets: ['Saturn'] },
    { re: /calf|calves|ankle|shin|circulat|varicose|vein|cramp|swell/, area: 'calves, ankles & circulation', houses: [11], sign: 10, planets: ['Saturn'] },
    { re: /foot|feet|heel|toe|plantar|sole|bunion/, area: 'feet', houses: [12], sign: 11, planets: ['Saturn', 'Jupiter'] },
    { re: /sleep|insomnia|nightmare|restless night/, area: 'sleep', houses: [12, 4], sign: 11, planets: ['Moon', 'Saturn', 'Rahu'] },
    { re: /anxi|stress|depress|panic|mood|mental|worry|overthink|sad|grief|lonely|burnout|ocd|adhd/, area: 'mind & emotions', houses: [4, 1], sign: 3, planets: ['Moon', 'Mercury', 'Rahu'] },
    { re: /skin|rash|eczema|acne|psoria|itch|hives|allerg/, area: 'skin & allergies', houses: [6, 1], sign: 9, planets: ['Mercury', 'Saturn', 'Rahu'] },
    { re: /fever|inflam|infect|burn|cut|wound|injur|accident|fracture|surgery|sprain/, area: 'inflammation, infection & injury', houses: [6, 8, 1], sign: 0, planets: ['Mars', 'Sun'] },
    { re: /fatigue|tired|energy|weak|exhaust|lethargy/, area: 'vitality & energy', houses: [1], sign: 4, planets: ['Sun', 'Moon'] },
    { re: /blood|pressure|bp|hypertens|anaemi|anemi|iron/, area: 'blood & blood pressure', houses: [4, 1], sign: 4, planets: ['Mars', 'Sun', 'Moon'] },
    { re: /nerve|numb|tingl|tremor|neuro|sciatic/, area: 'nerves', houses: [3, 6], sign: 2, planets: ['Mercury', 'Saturn', 'Rahu'] },
    { re: /hormon|menopaus|thyroid/, area: 'hormones', houses: [2, 8], sign: 6, planets: ['Venus', 'Moon'] },
  ];

  function healthQuestion(an, pr, text) {
    const c = an.ctx, out = an.planets;
    const t = (text || '').toLowerCase();
    const matches = BODY.filter((b) => b.re.test(t));
    if (!matches.length) return { matched: false, text: 'I couldn’t map that to a body area. Try naming the body part or system, e.g. “foot pain”, “knee”, “sleep”, “acidity”, “anxiety”, “skin rash”.' };
    const res = [];
    for (const b of matches.slice(0, 2)) {
      const factors = [], support = [];
      const houseSigns = b.houses.map((h) => c.signOfHouse(h));
      const targets = [...new Set([...houseSigns, b.sign])];
      const tName = (s) => `${SIGNS[s]} (${ord(c.houseOfSign(s))} house)`;
      // Present transits
      for (const tr of pr.transits) {
        if (tr.planet === 'Moon') continue;
        const mal = ['Saturn', 'Mars', 'Rahu', 'Ketu', 'Sun'].includes(tr.planet);
        const asp = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [5, 7, 9], Ketu: [5, 7, 9] }[tr.planet] || [7];
        for (const s of targets) {
          if (tr.sign === s) (mal ? factors : support).push(`${tr.planet} is transiting ${tName(s)} right now${mal ? ` — ${tr.planet === 'Saturn' ? 'slow, chronic pressure, stiffness or wear' : tr.planet === 'Mars' ? 'heat, inflammation, strain or injury' : tr.planet === 'Rahu' ? 'confusing, hard-to-diagnose or nerve-related symptoms' : tr.planet === 'Ketu' ? 'sudden, sharp or puzzling symptoms' : 'heat and depletion of vitality'}` : ' — protective, healing influence'}.`);
          else if (asp.some((k) => (tr.sign + k - 1) % 12 === s)) (mal ? factors : support).push(`Transiting ${tr.planet} aspects ${tName(s)}${mal ? ' (added pressure)' : ' (healing support)'}.`);
        }
      }
      // Dasha
      for (const [lvl, per] of [['Mahadasha', pr.dasha.md], ['Antardasha', pr.dasha.ad], ['Pratyantardasha', pr.dasha.pd]]) {
        if (!per) continue;
        const p = per.lord, hs = planetHouses(c, p);
        const links = [];
        if (b.houses.some((h) => hs.includes(h))) links.push(`it rules/occupies the ${list(b.houses.filter((h) => hs.includes(h)).map(ord))} house linked to the ${b.area}`);
        if (b.planets.includes(p)) links.push(`it is a natural significator of the ${b.area}`);
        if (hs.includes(6) || hs.includes(8)) links.push(`it is connected to the ${hs.includes(6) ? '6th (illness)' : '8th (chronic issues)'} house`);
        if (links.length) factors.push(`Your running ${lvl} lord ${p}: ${list(links)}.`);
      }
      if (pr.sadeSati && b.houses.some((h) => [12, 1, 2].includes(c.relHouse(c.P.Moon.sign, c.signOfHouse(h))))) factors.push(`Saturn’s current ${pr.sadeSati.split(' (')[0].split(':')[0]} touches this area.`);
      // Natal
      for (const s of targets) {
        const occ = c.occupants(s).filter((p) => ['Saturn', 'Mars', 'Rahu', 'Ketu', 'Sun'].includes(p));
        if (occ.length) factors.push(`At birth ${list(occ)} occupied ${tName(s)} — a lifelong sensitivity of the ${b.area}.`);
      }
      for (const p of b.planets) if (out[p].strength < 40) factors.push(`Natal ${p}, a significator of the ${b.area}, is ${out[p].strengthLabel} (${out[p].dignity}).`);
      for (const h of b.houses) if (an.houses[h - 1].score < 4.5) factors.push(`The ${ord(h)} house is under stress at birth (score ${an.houses[h - 1].score}/10).`);
      for (const p of b.planets) if (out[p].strength >= 60) support.push(`Natal ${p} is ${out[p].strengthLabel}, which aids recovery.`);
      const planetsToRemedy = [...new Set([...b.planets.filter((p) => out[p].strength < 55), ...(pr.dasha.ad ? [pr.dasha.ad.lord] : [])])].slice(0, 3);
      const verdict = factors.length >= 4 ? 'Several active astrological factors point to this area right now.' : factors.length >= 2 ? 'Some astrological factors point to this area right now.' : 'Few current astrological triggers point to this area; physical or lifestyle causes are more likely to be primary.';
      res.push({ area: b.area, houses: b.houses, sign: SIGNS[b.sign], factors, support, verdict, remedies: planetsToRemedy.map((p) => ({ planet: p, ...REMEDY[p] })) });
    }
    return { matched: true, results: res, disclaimer: 'This is traditional astrological reflection, not a diagnosis. Persistent, severe or worsening symptoms need a qualified doctor or physiotherapist. Use remedies alongside — never instead of — medical care.' };
  }

  /* ================= Life-event windows ================= */
  function segAt(segs, d) {
    for (const s of segs) if (s.start <= d && d < s.end) return s.sign;
    return segs.length ? segs[segs.length - 1].sign : 0;
  }
  const JUP_ASP = [1, 5, 7, 9], SAT_ASP = [1, 3, 7, 10];
  function influences(fromSign, toSign, asp) { return asp.includes(((toSign - fromSign + 12) % 12) + 1); }

  function windows(an, cfg) {
    const c = an.ctx, tl = an.timeline, tr = an.transitsLife;
    const conn = (p) => {
      let s = 0;
      const hs = planetHouses(c, p);
      for (const h of cfg.houses) { if (hs.includes(h)) s += 1; if (an.planets[p].aspects.includes(h)) s += 0.4; }
      if ((cfg.karakas || []).includes(p)) s += 1;
      return Math.min(s, 2.5);
    };
    const targets = cfg.houses.map((h) => c.signOfHouse(h)).concat(cfg.houses.map((h) => c.P[c.lordOfHouse(h)].sign));
    const res = [];
    for (const md of tl) for (const ad of md.ads) {
      const midAge = (ad.ageStart + ad.ageEnd) / 2;
      if (ad.ageEnd < cfg.ageMin || ad.ageStart > cfg.ageMax) continue;
      const base = conn(ad.lord) * 2 + conn(md.lord) + (an.planets[ad.lord].strength - 50) / 40 * (cfg.needStrength ? 1 : 0.4);
      if (base < (cfg.minBase || 2)) continue;
      // Sample transits monthly; find the best continuous stretch where Jupiter (and Saturn) support the target.
      let best = null, cur = null, jHits = 0, sHits = 0, n = 0;
      for (let t = Math.max(ad.start.getTime(), c.birth.getTime() + cfg.ageMin * J.YEAR_DAYS * J.DAY_MS); t < ad.end.getTime(); t += MONTH) {
        const d = new Date(t);
        const j = targets.some((s) => influences(segAt(tr.jup, d), s, JUP_ASP));
        const sa = targets.some((s) => influences(segAt(tr.sat, d), s, SAT_ASP));
        n++; if (j) jHits++; if (sa) sHits++;
        const ok = cfg.saturnToo ? j && sa : j;
        if (ok) { if (!cur) cur = { start: d, end: d }; cur.end = new Date(t + MONTH); if (!best || cur.end - cur.start > best.end - best.start) best = { ...cur }; } else cur = null;
      }
      if (!n) continue;
      const score = base + 1.5 * jHits / n + (cfg.saturnToo ? 0.8 * sHits / n : 0) + (cfg.ageBias ? cfg.ageBias(midAge) : 0);
      res.push({ noPeak: cfg.noPeak, md: md.lord, ad: ad.lord, start: ad.start < c.birth ? c.birth : ad.start, end: ad.end, ageStart: ad.ageStart, ageEnd: ad.ageEnd, peak: best, score: +score.toFixed(2) });
    }
    res.sort((a, b) => b.score - a.score);
    return res;
  }
  const winText = (w, now) => `${fmtMonth(w.start)} – ${fmtMonth(w.end)} (age ${Math.floor(w.ageStart)}–${Math.ceil(w.ageEnd)}, ${w.md}–${w.ad} period)` + (w.peak && !w.noPeak ? `; strongest around ${fmtMonth(w.peak.start)}–${fmtMonth(w.peak.end)} when Jupiter’s transit supports it` : '') + (w.end < now ? ' — past' : w.start <= now ? ' — happening now' : '');

  function lifeQuestions(an, pr, gender) {
    const c = an.ctx, out = an.planets, now = pr.now;
    const area = (k) => an.areas.find((a) => a.key === k);
    const female = gender === 'female';
    const answers = [];
    const top = (ws, k, futureOnly) => {
      const pool = futureOnly ? ws.filter((w) => w.end > now) : ws;
      return pool.slice(0, k).sort((a, b) => a.start - b.start);
    };

    // Marriage
    {
      const rel = area('relationships');
      const l7 = c.lordOfHouse(7);
      const delays = [];
      if (c.H(7).occupants.includes('Saturn') || out.Saturn.aspects.includes(7)) delays.push('Saturn influences the 7th');
      if (c.H(7).occupants.some((p) => p === 'Rahu' || p === 'Ketu')) delays.push('the nodes occupy the 7th');
      if ([6, 8, 12].includes(out[l7].house)) delays.push(`the 7th lord sits in the ${ord(out[l7].house)}`);
      if (out.Venus.strength < 40) delays.push('Venus is weak');
      const s = rel.score - delays.length * 0.5;
      const label = s >= 6.5 ? 'High' : s >= 5 ? 'Good' : s >= 3.8 ? 'Moderate' : 'Complex';
      const ws = windows(an, { houses: [7], karakas: ['Venus', female ? 'Jupiter' : null, l7].filter(Boolean), ageMin: 20, ageMax: 42, saturnToo: true, ageBias: (a) => (a >= 23 && a <= 34 ? 0.6 : 0) });
      const typical = delays.length >= 2 ? 'after about 28–30' : delays.length === 1 ? 'mid-to-late twenties or a little later' : 'the mid-twenties onward';
      answers.push({ q: 'Will this person marry, and when?', a: `Likelihood: <b>${label}</b> (relationship score ${rel.score}/10${delays.length ? '; delaying factors: ' + list(delays) : ''}). Typical timing: ${typical}. Strongest windows by dasha + Jupiter/Saturn “double transit”:`, list: top(ws, 4).map((w) => winText(w, now)), note: 'If marriage has already happened, compare it with these windows — a match confirms the birth time.' });
    }
    // Children
    {
      const ws = windows(an, { houses: [5], karakas: ['Jupiter', c.lordOfHouse(5)], ageMin: 22, ageMax: 45 });
      answers.push({ q: 'Children — likelihood and timing?', a: `5th-house strength is ${area('children').score}/10 (${area('children').rating}). Most supportive windows:`, list: top(ws, 4).map((w) => winText(w, now)) });
    }
    // Career peaks
    {
      const ws = windows(an, { houses: [10, 11], karakas: [c.lordOfHouse(10), 'Sun', c.karakas.Amatyakaraka], ageMin: 21, ageMax: 65, needStrength: true });
      answers.push({ q: 'When are the career high points and promotions?', a: `Career strength ${area('career').score}/10. Strongest rise windows:`, list: top(ws, 5).map((w) => winText(w, now)) });
    }
    // Retirement
    {
      const ws = windows(an, { houses: [12], karakas: ['Ketu', 'Saturn', c.lordOfHouse(12)], ageMin: 54, ageMax: 75, minBase: 1, ageBias: (a) => (a >= 58 && a <= 66 ? 0.5 : 0) });
      const satStrong = out.Saturn.strength >= 55 && (planetHouses(c, 'Saturn').some((h) => [10, 11, 6].includes(h)));
      const ret2 = an.transitsLife.satReturns.find((s) => ageAt(c.birth, s.start) > 50);
      const w = ws[0];
      answers.push({ q: 'When is retirement (or stepping back from work) likely?', a: `${satStrong ? 'Saturn is strong and tied to work houses — a long working life, often continuing in an advisory or self-paced way past the usual age.' : 'No strong indication of an unusually long working life.'} ${ret2 ? `Saturn’s second return around ${fmtMonth(ret2.start)} (age ${Math.floor(ageAt(c.birth, ret2.start))}) is a natural turning point. ` : ''}Most likely window to step back: ${w ? winText(w, now) : 'not clearly indicated'}.`, list: ws.slice(1, 3).map((x) => 'Alternative: ' + winText(x, now)) });
    }
    // Wealth
    {
      const ws = windows(an, { houses: [2, 11], karakas: ['Jupiter', c.lordOfHouse(2), c.lordOfHouse(11)], ageMin: 20, ageMax: 80, needStrength: true });
      answers.push({ q: 'When does wealth grow most?', a: `Wealth strength ${area('wealth').score}/10 (${area('wealth').rating}). Peak accumulation windows:`, list: top(ws, 5).map((w) => winText(w, now)) });
    }
    // Property
    {
      const ws = windows(an, { houses: [4], karakas: ['Mars', 'Venus', c.lordOfHouse(4)], ageMin: 24, ageMax: 75 });
      answers.push({ q: 'When is a good time to buy a home or property?', a: 'Windows where the 4th house is activated by dasha and supported by Jupiter:', list: top(ws, 4, true).map((w) => winText(w, now)) });
    }
    // Foreign
    {
      const tv = area('travel');
      const ws = windows(an, { houses: [12, 9], karakas: ['Rahu', c.lordOfHouse(12)], ageMin: 16, ageMax: 65 });
      answers.push({ q: 'Will this person live or work abroad?', a: `Foreign/travel strength ${tv.score}/10 (${tv.rating}). ${tv.points[2] || ''} Relocation-prone windows:`, list: top(ws, 4).map((w) => winText(w, now)) });
    }
    // Education
    {
      const ws = windows(an, { houses: [4, 5, 9], karakas: ['Mercury', 'Jupiter'], ageMin: 14, ageMax: 32 });
      answers.push({ q: 'How far will education go, and when are the key study periods?', a: `Education strength ${area('education').score}/10 — ${area('education').score >= 6.2 ? 'higher or professional education is well supported' : area('education').score >= 4.4 ? 'good education, with effort; practical learning suits well' : 'learning comes through experience as much as formal study'}. Key windows:`, list: top(ws, 3).map((w) => winText(w, now)) });
    }
    // Health caution
    {
      const ws = windows(an, { houses: [6, 8], karakas: [], ageMin: Math.max(0, pr.age), ageMax: 95, minBase: 2, noPeak: true });
      const ss = an.transitsLife.sadeSati.filter((s) => s.end > now).map((s) => `Sade Sati ${fmtMonth(s.start)} – ${fmtMonth(s.end)}`);
      answers.push({ q: 'Which upcoming periods need extra health care?', a: 'Periods ruled by planets tied to the 6th/8th houses, plus Saturn’s Sade Sati, call for check-ups, rest and caution:', list: top(ws, 4).map((w) => winText(w, now)).concat(ss.slice(0, 2)), note: 'Lifespan is deliberately not predicted.' });
    }
    // Best phase of life
    {
      const best = an.timeline.filter((m) => m.ageStart < 80).sort((a, b) => ['very favourable', 'favourable', 'mixed', 'challenging', 'demanding'].indexOf(a.tone) - ['very favourable', 'favourable', 'mixed', 'challenging', 'demanding'].indexOf(b.tone)).slice(0, 2);
      answers.push({ q: 'What is the best phase of life?', a: 'The most supportive major chapters are:', list: best.map((m) => `${m.lord} Mahadasha (${fmtMonth(m.start)} – ${fmtMonth(m.end)}, age ${Math.floor(m.ageStart)}–${Math.ceil(m.ageEnd)}) — ${m.tone}`) });
    }
    return answers;
  }

  /* ================= Spiritual path & practice timing ================= */
  function spiritual(an, pr) {
    const c = an.ctx, out = an.planets, P = c.P, ch = c.chart;
    const ak = c.karakas.Atmakaraka;
    const kk = ch.vargas.D9[ak];
    const kk12 = (kk + 11) % 12;
    const in12kk = PLANETS.filter((p) => ch.vargas.D9[p] === kk12);
    const ind = [];
    let score = 4;
    if (in12kk.includes('Ketu')) { score += 2; ind.push('Ketu in the 12th from Karakamsa — the classical Jaimini signature of final liberation (moksha).'); }
    if (in12kk.includes('Jupiter')) { score += 1.5; ind.push('Jupiter in the 12th from Karakamsa — liberation through wisdom and a guru.'); }
    if (in12kk.some((p) => ['Venus', 'Moon'].includes(p))) { score += 0.5; ind.push(`${list(in12kk.filter((p) => ['Venus', 'Moon'].includes(p)))} in the 12th from Karakamsa — devotion opens the path.`); }
    if (ch.vargas.D9[ak] === 11 || ch.vargas.D9[ak] === 7) { score += 1; ind.push(`Karakamsa in ${SIGNS[kk]} — a moksha-oriented sign.`); }
    const moksha = [4, 8, 12];
    const mOcc = moksha.flatMap((h) => c.H(h).occupants);
    if (mOcc.length >= 3) { score += 1; ind.push(`${mOcc.length} planets in the moksha houses (4/8/12): ${list(mOcc)}.`); }
    if ([12, 8, 4, 9].includes(out.Ketu.house)) { score += 1; ind.push(`Ketu in the ${ord(out.Ketu.house)} house supports detachment and insight.`); }
    if (out.Jupiter.strength >= 60 && [1, 5, 9, 12].includes(out.Jupiter.house)) { score += 1; ind.push('Strong Jupiter in a dharma/moksha house — grace, teachers and wisdom.'); }
    const l12 = c.lordOfHouse(12);
    if ([1, 5, 9, 12].includes(out[l12].house)) { score += 0.7; ind.push(`12th lord ${l12} in the ${ord(out[l12].house)} — liberation is a conscious life theme.`); }
    if (an.yogas.some((y) => y.kind === 'spiritual')) { score += 1; ind.push('Pravrajya (renunciation) yoga is present.'); }
    score = clamp(+score.toFixed(1), 0, 10);

    // Paths
    const el = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
    el[D.SIGN[ch.lagna.sign].element] += 2; el[D.SIGN[P.Moon.sign].element] += 2; el[D.SIGN[P.Sun.sign].element] += 1; el[D.SIGN[kk].element] += 1.5;
    const PATH = {
      Fire: ['Tapas & Raja/Kriya yoga', 'disciplined practice, pranayama, mantra japa, fire rituals; insight through intensity'],
      Earth: ['Karma yoga & embodied practice', 'selfless service, hatha yoga, walking meditation, work as worship; awakening through the body and daily life'],
      Air: ['Jnana yoga & meditation', 'self-inquiry (“Who am I?”), study of Vedanta or Buddhist texts, vipassana; awakening through clear seeing'],
      Water: ['Bhakti yoga & devotion', 'kirtan, prayer, devotion to a deity or guru, compassion practice; awakening through the heart'],
    };
    const paths = Object.entries(el).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => ({ name: PATH[k][0], how: PATH[k][1] }));
    if (out.Ketu.house === 8 || c.H(8).occupants.length >= 2 || ['Rahu', 'Ketu'].includes(ak)) paths.push({ name: 'Tantra / transformational inquiry', how: 'shadow work, deep meditation, energy practices — best under a qualified teacher' });

    // Stability of the nervous system (Moon/Lagna)
    const moonAff = ['Rahu', 'Ketu', 'Saturn'].filter((p) => out.Moon.conj.includes(p) || out.Moon.aspectedBy.includes(p));
    const cautions = [];
    if (out.Moon.strength < 40 || moonAff.length) cautions.push(`The Moon (mind & nervous system) is ${out.Moon.strengthLabel}${moonAff.length ? ` and touched by ${list(moonAff)}` : ''}: build grounding first. Prefer gentle, regulating somatic work (slow yoga, walking, yoga nidra, body scans, extended exhales). Approach intense breath-retention, kundalini, psychedelic or long silent retreats only with an experienced, trauma-informed teacher.`);
    if (out.Mars.strength >= 60) cautions.push('Strong Mars: physically demanding practices (vigorous asana, martial arts, breath of fire) suit you — balance with cooling, restorative practice so intensity does not become strain.');
    if (out.Saturn.strength >= 60) cautions.push('Strong Saturn: long, steady disciplines and retreats are productive; watch rigidity and self-punishing austerity.');
    if (out.Rahu.house === 1 || out.Rahu.house === 12 || out.Ketu.house === 1) cautions.push('Nodal emphasis on the Lagna/12th: vivid inner experiences are possible; keep ordinary routines and a grounded community alongside practice.');

    // Life windows to deepen practice
    const ws = windows(an, { houses: [9, 12, 8], karakas: ['Ketu', 'Jupiter', ak], ageMin: 14, ageMax: 95 });
    const now = pr.now;
    const deepen = ws.filter((w) => w.end > now).slice(0, 5).sort((a, b) => a.start - b.start).map((w) => winText(w, now));

    // Month-by-month: ramp up / steady / ground
    const months = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 15, 12);
      const pos = J.positionsAt(d);
      const da = J.dashaAt(ch.dasha, d);
      const fromMoon = (p) => c.relHouse(P.Moon.sign, pos[p].sign);
      const fromLag = (p) => c.houseOfSign(pos[p].sign);
      let s = 0;
      const why = [];
      const spiritLords = new Set(['Ketu', 'Jupiter', ak, c.lordOfHouse(9), c.lordOfHouse(12)]);
      if (da.ad && spiritLords.has(da.ad.lord)) { s += 1; why.push(`${da.ad.lord} sub-period favours inner work`); }
      if (da.pd && spiritLords.has(da.pd.lord)) { s += 0.5; }
      if ([5, 9, 12].includes(fromMoon('Jupiter')) || [9, 12].includes(fromLag('Jupiter'))) { s += 1; why.push('Jupiter supports study and practice'); }
      if (fromMoon('Saturn') === 12) { s += 0.5; why.push('Saturn in the 12th from Moon suits retreat'); }
      if ([1, 8].includes(fromMoon('Rahu')) || [1, 8].includes(fromMoon('Ketu'))) { s -= 1.5; why.push('Rahu/Ketu stir the Moon — prioritise grounding'); }
      if (fromMoon('Saturn') === 1 || fromMoon('Saturn') === 8) { s -= 1; why.push('Saturn presses on the Moon — regulate, don’t push'); }
      if ([1, 8].includes(fromLag('Mars')) || fromMoon('Mars') === 8) { s -= 0.7; why.push('Mars on the 1st/8th — avoid physical over-strain'); }
      if ([3, 6, 11].includes(fromMoon('Mars'))) { s += 0.4; why.push('Mars well placed for vigorous somatic practice'); }
      const mode = s >= 1 ? 'Ramp up' : s <= -0.8 ? 'Ground & integrate' : 'Steady';
      months.push({ date: d, mode, why });
    }
    // Today
    const tm = pr.transits.find((t) => t.planet === 'Moon').fromMoon;
    const todayMode = tm === 8 || pr.tara.quality === 'bad' ? 'Gentle today: restorative, grounding practice; avoid pushing intensity.' : D.GOCHARA_GOOD.Moon.includes(tm) && pr.tara.quality === 'good' ? 'A good day to go deeper in practice.' : 'A steady day: keep your regular practice.';

    return { score, indicators: ind, ak, karakamsa: SIGNS[kk], paths, cautions, deepen, months, todayMode, now: months[0].mode };
  }

  G.JyotishGuidance = { REMEDY, remedies, healthQuestion, lifeQuestions, spiritual, windows };
})(typeof globalThis !== 'undefined' ? globalThis : window);
