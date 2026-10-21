/*
 * Jyotish astronomical core.
 * Sidereal (Lahiri / Chitrapaksha) positions, Lagna, whole-sign houses,
 * divisional charts, Vimshottari dasha, Ashtakavarga and Panchanga.
 * Pure computation: no I/O, no network, no storage.
 */
(function (G) {
  'use strict';
  const A = G.Astronomy;

  const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  const SIGNS_SA = ['Mesha', 'Vrishabha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrishchika', 'Dhanu', 'Makara', 'Kumbha', 'Meena'];
  const PLANETS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Rahu', 'Ketu'];
  const SEVEN = PLANETS.slice(0, 7);
  const ABBR = { Sun: 'Su', Moon: 'Mo', Mars: 'Ma', Mercury: 'Me', Jupiter: 'Ju', Venus: 'Ve', Saturn: 'Sa', Rahu: 'Ra', Ketu: 'Ke', Lagna: 'As' };
  const SIGN_LORD = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];

  const NAKSHATRAS = ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha',
    'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
    'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'];
  const DASHA_ORDER = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
  const DASHA_YEARS = { Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7, Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17 };
  const YEAR_DAYS = 365.2425;
  const DAY_MS = 86400000;
  const NAK_SPAN = 360 / 27;

  const norm = (x) => ((x % 360) + 360) % 360;
  const rad = (d) => d * Math.PI / 180;
  const deg = (r) => r * 180 / Math.PI;
  const signOf = (lon) => Math.floor(norm(lon) / 30);
  const degInSign = (lon) => norm(lon) % 30;

  function fmtDeg(d) {
    const dd = Math.floor(d);
    const mf = (d - dd) * 60;
    const mm = Math.floor(mf);
    const ss = Math.floor((mf - mm) * 60);
    return `${dd}°${String(mm).padStart(2, '0')}'${String(ss).padStart(2, '0')}"`;
  }

  /* ---------- Ayanamsa (Lahiri, as defined by the Indian Calendar Reform Committee) ---------- */
  function precessionArcsec(T) { return 5029.0966 * T + 1.11113 * T * T - 0.000006 * T * T * T; }
  const LAHIRI_T0 = (2435553.5 - 2451545.0) / 36525;
  function meanAyanamsa(time) {
    const T = time.tt / 36525;
    return 23.245524743 + (precessionArcsec(T) - precessionArcsec(LAHIRI_T0)) / 3600;
  }
  function trueAyanamsa(time) { return meanAyanamsa(time) + A.e_tilt(time).dpsi / 3600; }

  /* ---------- Tropical longitudes (true ecliptic & equinox of date) ---------- */
  function tropicalLon(name, time) {
    switch (name) {
      case 'Sun': return A.SunPosition(time).elon;
      case 'Moon': return A.EclipticGeoMoon(time).lon;
      default: return A.Ecliptic(A.GeoVector(A.Body[name], time, true)).elon;
    }
  }
  function meanNodeTropical(time) {
    const T = time.tt / 36525;
    return norm(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + T * T * T / 467441 - T * T * T * T / 60616000);
  }

  function siderealLon(name, time) {
    if (name === 'Rahu') return norm(meanNodeTropical(time) - meanAyanamsa(time));
    if (name === 'Ketu') return norm(meanNodeTropical(time) - meanAyanamsa(time) + 180);
    return norm(tropicalLon(name, time) - trueAyanamsa(time));
  }

  function speed(name, date) {
    if (name === 'Rahu' || name === 'Ketu') return -0.05295;
    const t1 = A.MakeTime(new Date(date.getTime() - DAY_MS / 2));
    const t2 = A.MakeTime(new Date(date.getTime() + DAY_MS / 2));
    let d = siderealLon(name, t2) - siderealLon(name, t1);
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  }

  function ascendant(time, lat, lon) {
    const lst = norm(A.SiderealTime(time) * 15 + lon);
    const eps = rad(A.e_tilt(time).tobl);
    const th = rad(lst);
    const asc = deg(Math.atan2(Math.cos(th), -(Math.sin(th) * Math.cos(eps) + Math.tan(rad(lat)) * Math.sin(eps))));
    return norm(norm(asc) - trueAyanamsa(time));
  }

  function nakshatraOf(lon) {
    const l = norm(lon);
    const idx = Math.floor(l / NAK_SPAN);
    const within = l - idx * NAK_SPAN;
    return {
      index: idx,
      name: NAKSHATRAS[idx],
      pada: Math.floor(within / (NAK_SPAN / 4)) + 1,
      lord: DASHA_ORDER[idx % 9],
      fraction: within / NAK_SPAN,
    };
  }

  /* ---------- Divisional charts (Parashari) ---------- */
  const VARGAS = {
    D1: { name: 'Rashi', topic: 'Body, life as a whole' },
    D2: { name: 'Hora', topic: 'Wealth' },
    D3: { name: 'Drekkana', topic: 'Siblings, courage' },
    D4: { name: 'Chaturthamsa', topic: 'Property, fortune, home' },
    D7: { name: 'Saptamsa', topic: 'Children, progeny' },
    D9: { name: 'Navamsa', topic: 'Marriage, dharma, inner strength' },
    D10: { name: 'Dasamsa', topic: 'Career, status' },
    D12: { name: 'Dwadasamsa', topic: 'Parents, ancestry' },
    D16: { name: 'Shodasamsa', topic: 'Vehicles, comforts' },
    D20: { name: 'Vimsamsa', topic: 'Spiritual practice' },
    D24: { name: 'Chaturvimsamsa', topic: 'Education, learning' },
    D27: { name: 'Bhamsa', topic: 'Strengths & weaknesses' },
    D30: { name: 'Trimsamsa', topic: 'Misfortunes, health risks' },
    D40: { name: 'Khavedamsa', topic: 'Maternal legacy' },
    D45: { name: 'Akshavedamsa', topic: 'Paternal legacy, character' },
    D60: { name: 'Shashtiamsa', topic: 'Past karma, overall' },
  };
  function vargaSign(lon, d) {
    const l = norm(lon);
    const s = signOf(l);
    const x = l % 30;
    const odd = s % 2 === 0; // Aries (0) is an odd sign
    const mod = s % 3; // 0 movable, 1 fixed, 2 dual
    switch (d) {
      case 1: return s;
      case 2: return odd ? (x < 15 ? 4 : 3) : (x < 15 ? 3 : 4);
      case 3: return (s + 4 * Math.floor(x / 10)) % 12;
      case 4: return (s + 3 * Math.floor(x / 7.5)) % 12;
      case 7: return (s + (odd ? 0 : 6) + Math.floor(x / (30 / 7))) % 12;
      case 9: return Math.floor(l / (30 / 9)) % 12;
      case 10: return (s + (odd ? 0 : 8) + Math.floor(x / 3)) % 12;
      case 12: return (s + Math.floor(x / 2.5)) % 12;
      case 16: return ([0, 4, 8][mod] + Math.floor(x / 1.875)) % 12;
      case 20: return ([0, 8, 4][mod] + Math.floor(x / 1.5)) % 12;
      case 24: return ((odd ? 4 : 3) + Math.floor(x / 1.25)) % 12;
      case 27: return Math.floor(l / (30 / 27)) % 12;
      case 30:
        if (odd) return x < 5 ? 0 : x < 10 ? 10 : x < 18 ? 8 : x < 25 ? 2 : 6;
        return x < 5 ? 1 : x < 12 ? 5 : x < 20 ? 11 : x < 25 ? 9 : 7;
      case 40: return ((odd ? 0 : 6) + Math.floor(x / 0.75)) % 12;
      case 45: return ([0, 4, 8][mod] + Math.floor(x / (30 / 45))) % 12;
      case 60: return (s + Math.floor(x * 2)) % 12;
      default: throw new Error('Unknown varga D' + d);
    }
  }

  /* ---------- Vimshottari dasha ---------- */
  function addYears(date, years) { return new Date(date.getTime() + years * YEAR_DAYS * DAY_MS); }

  function subPeriods(lord, start, totalYears, depth) {
    const out = [];
    let i = DASHA_ORDER.indexOf(lord);
    let t = start;
    for (let k = 0; k < 9; k++) {
      const sub = DASHA_ORDER[(i + k) % 9];
      const yrs = totalYears * DASHA_YEARS[sub] / 120;
      const end = addYears(t, yrs);
      const p = { lord: sub, start: t, end, years: yrs };
      if (depth > 1) p.sub = subPeriods(sub, t, yrs, depth - 1);
      out.push(p);
      t = end;
    }
    return out;
  }

  function vimshottari(moonLon, birth) {
    const nk = nakshatraOf(moonLon);
    const first = nk.lord;
    const elapsedYears = DASHA_YEARS[first] * nk.fraction;
    // Start of the first (partially elapsed) mahadasha, before birth.
    let t = addYears(birth, -elapsedYears);
    const idx = DASHA_ORDER.indexOf(first);
    const maha = [];
    for (let k = 0; k < 10; k++) {
      const lord = DASHA_ORDER[(idx + k) % 9];
      const yrs = DASHA_YEARS[lord];
      const end = addYears(t, yrs);
      maha.push({ lord, start: t, end, years: yrs, sub: subPeriods(lord, t, yrs, 2) });
      t = end;
    }
    return { balance: { lord: first, years: DASHA_YEARS[first] - elapsedYears }, maha };
  }

  function dashaAt(dasha, date) {
    const ms = date.getTime();
    const find = (list) => list && list.find((p) => p.start.getTime() <= ms && ms < p.end.getTime());
    const md = find(dasha.maha);
    const ad = md && find(md.sub);
    const pd = ad && find(ad.sub);
    return { md, ad, pd };
  }

  /* ---------- Ashtakavarga (BPHS) ---------- */
  const AV_REFS = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'Lagna'];
  const AV_TABLE = {
    Sun: [[1, 2, 4, 7, 8, 9, 10, 11], [3, 6, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [3, 5, 6, 9, 10, 11, 12], [5, 6, 9, 11], [6, 7, 12], [1, 2, 4, 7, 8, 9, 10, 11], [3, 4, 6, 10, 11, 12]],
    Moon: [[3, 6, 7, 8, 10, 11], [1, 3, 6, 7, 10, 11], [2, 3, 5, 6, 9, 10, 11], [1, 3, 4, 5, 7, 8, 10, 11], [1, 4, 7, 8, 10, 11, 12], [3, 4, 5, 7, 9, 10, 11], [3, 5, 6, 11], [3, 6, 10, 11]],
    Mars: [[3, 5, 6, 10, 11], [3, 6, 11], [1, 2, 4, 7, 8, 10, 11], [3, 5, 6, 11], [6, 10, 11, 12], [6, 8, 11, 12], [1, 4, 7, 8, 9, 10, 11], [1, 3, 6, 10, 11]],
    Mercury: [[5, 6, 9, 11, 12], [2, 4, 6, 8, 10, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 3, 5, 6, 9, 10, 11, 12], [6, 8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11], [1, 2, 4, 7, 8, 9, 10, 11], [1, 2, 4, 6, 8, 10, 11]],
    Jupiter: [[1, 2, 3, 4, 7, 8, 9, 10, 11], [2, 5, 7, 9, 11], [1, 2, 4, 7, 8, 10, 11], [1, 2, 4, 5, 6, 9, 10, 11], [1, 2, 3, 4, 7, 8, 10, 11], [2, 5, 6, 9, 10, 11], [3, 5, 6, 12], [1, 2, 4, 5, 6, 7, 9, 10, 11]],
    Venus: [[8, 11, 12], [1, 2, 3, 4, 5, 8, 9, 11, 12], [3, 5, 6, 9, 11, 12], [3, 5, 6, 9, 11], [5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 10, 11], [3, 4, 5, 8, 9, 10, 11], [1, 2, 3, 4, 5, 8, 9, 11]],
    Saturn: [[1, 2, 4, 7, 8, 10, 11], [3, 6, 11], [3, 5, 6, 10, 11, 12], [6, 8, 9, 10, 11, 12], [5, 6, 11, 12], [6, 11, 12], [3, 5, 6, 11], [1, 3, 4, 6, 10, 11]],
  };
  function ashtakavarga(signs /* {Sun: idx, ..., Lagna: idx} */) {
    const bav = {};
    const sav = new Array(12).fill(0);
    for (const p of SEVEN) {
      const row = new Array(12).fill(0);
      AV_TABLE[p].forEach((houses, r) => {
        const from = signs[AV_REFS[r]];
        for (const h of houses) row[(from + h - 1) % 12] += 1;
      });
      bav[p] = row;
      row.forEach((v, i) => { sav[i] += v; });
    }
    return { bav, sav };
  }

  /* ---------- Panchanga ---------- */
  const TITHIS = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'];
  const YOGAS = ['Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyana', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti'];
  const INAUSPICIOUS_YOGAS = new Set(['Vishkambha', 'Atiganda', 'Shula', 'Ganda', 'Vyaghata', 'Vajra', 'Vyatipata', 'Parigha', 'Vaidhriti']);
  const KARANAS_MOVABLE = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti'];
  const VARAS = ['Sunday (Ravi)', 'Monday (Soma)', 'Tuesday (Mangala)', 'Wednesday (Budha)', 'Thursday (Guru)', 'Friday (Shukra)', 'Saturday (Shani)'];
  const VARA_LORD = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

  function panchanga(sunLon, moonLon, weekday) {
    const diff = norm(moonLon - sunLon);
    const tIdx = Math.floor(diff / 12);
    const paksha = tIdx < 15 ? 'Shukla' : 'Krishna';
    const n = tIdx % 15;
    const tithiName = n === 14 ? (paksha === 'Shukla' ? 'Purnima' : 'Amavasya') : TITHIS[n];
    const yIdx = Math.floor(norm(sunLon + moonLon) / NAK_SPAN);
    const kIdx = Math.floor(diff / 6);
    let karana;
    if (kIdx === 0) karana = 'Kimstughna';
    else if (kIdx >= 57) karana = ['Shakuni', 'Chatushpada', 'Naga'][kIdx - 57];
    else karana = KARANAS_MOVABLE[(kIdx - 1) % 7];
    return {
      tithi: { index: tIdx, name: tithiName, paksha, number: tIdx + 1 },
      nakshatra: nakshatraOf(moonLon),
      yoga: { name: YOGAS[yIdx], auspicious: !INAUSPICIOUS_YOGAS.has(YOGAS[yIdx]) },
      karana: { name: karana, auspicious: karana !== 'Vishti' },
      vara: { name: VARAS[weekday], lord: VARA_LORD[weekday] },
      moonPhaseAngle: diff,
    };
  }

  /* ---------- Time zones (IANA, via the browser/Node tz database — offline) ---------- */
  function zoneOffsetMinutes(zone, utcMs) {
    const f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const parts = {};
    for (const p of f.formatToParts(new Date(utcMs))) parts[p.type] = p.value;
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
    return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
  }
  /** Local wall-clock time in an IANA zone (or fixed offset in minutes) → UTC Date. */
  function localToUtc(y, mo, d, h, mi, zoneOrOffset) {
    const wall = Date.UTC(y, mo - 1, d, h, mi, 0);
    if (typeof zoneOrOffset === 'number') return new Date(wall - zoneOrOffset * 60000);
    let guess = wall;
    for (let i = 0; i < 3; i++) guess = wall - zoneOffsetMinutes(zoneOrOffset, guess) * 60000;
    return new Date(guess);
  }

  /* ---------- Full chart ---------- */
  function computeChart({ utc, lat, lon, weekday }) {
    const time = A.MakeTime(utc);
    const ayan = trueAyanamsa(time);
    const ascLon = ascendant(time, lat, lon);
    const lagnaSign = signOf(ascLon);
    const planets = {};
    for (const p of PLANETS) {
      const l = siderealLon(p, time);
      const sp = speed(p, utc);
      planets[p] = {
        name: p, lon: l, sign: signOf(l), deg: degInSign(l), speed: sp,
        retro: sp < 0, house: ((signOf(l) - lagnaSign + 12) % 12) + 1,
        nakshatra: nakshatraOf(l),
      };
    }
    const lagna = { lon: ascLon, sign: lagnaSign, deg: degInSign(ascLon), nakshatra: nakshatraOf(ascLon) };
    const vargas = {};
    for (const key of Object.keys(VARGAS)) {
      const d = +key.slice(1);
      const v = { Lagna: vargaSign(ascLon, d) };
      for (const p of PLANETS) v[p] = vargaSign(planets[p].lon, d);
      vargas[key] = v;
    }
    const signs = { Lagna: lagnaSign };
    for (const p of SEVEN) signs[p] = planets[p].sign;
    const av = ashtakavarga(signs);
    if (weekday === undefined) weekday = utc.getUTCDay();
    return {
      utc, lat, lon, ayanamsa: ayan, lagna, planets, vargas, ashtakavarga: av,
      dasha: vimshottari(planets.Moon.lon, utc),
      panchanga: panchanga(planets.Sun.lon, planets.Moon.lon, weekday),
    };
  }

  /** Lightweight positions for transits (no houses). */
  function positionsAt(date) {
    const time = A.MakeTime(date);
    const out = {};
    for (const p of PLANETS) {
      const l = siderealLon(p, time);
      out[p] = { lon: l, sign: signOf(l), deg: degInSign(l), retro: p === 'Rahu' || p === 'Ketu' ? true : speed(p, date) < 0, nakshatra: nakshatraOf(l) };
    }
    return out;
  }

  /** Scan sign ingresses of a slow planet between two dates (step in days). */
  function signTimeline(planet, from, to, stepDays) {
    const out = [];
    let prev = null;
    let segStart = from;
    for (let t = from.getTime(); t <= to.getTime() + 1; t += stepDays * DAY_MS) {
      const s = signOf(siderealLon(planet, A.MakeTime(new Date(t))));
      if (prev === null) { prev = s; continue; }
      if (s !== prev) {
        // refine by bisection
        let lo = t - stepDays * DAY_MS, hi = t;
        for (let i = 0; i < 20; i++) {
          const mid = (lo + hi) / 2;
          if (signOf(siderealLon(planet, A.MakeTime(new Date(mid)))) === prev) lo = mid; else hi = mid;
        }
        out.push({ sign: prev, start: segStart, end: new Date(hi) });
        segStart = new Date(hi);
        prev = s;
      }
    }
    out.push({ sign: prev, start: segStart, end: to });
    return out;
  }

  G.Jyotish = {
    SIGNS, SIGNS_SA, PLANETS, SEVEN, ABBR, SIGN_LORD, NAKSHATRAS, DASHA_ORDER, DASHA_YEARS, VARGAS, NAK_SPAN, DAY_MS, YEAR_DAYS,
    norm, signOf, degInSign, fmtDeg, nakshatraOf, vargaSign, trueAyanamsa, meanAyanamsa, siderealLon, ascendant,
    vimshottari, dashaAt, ashtakavarga, panchanga, computeChart, positionsAt, signTimeline,
    zoneOffsetMinutes, localToUtc, addYears,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
