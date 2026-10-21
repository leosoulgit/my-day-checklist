/*
 * Optional, opt-in AI commentary via the Claude API.
 * Only an anonymised chart is sent: no name, birth date, birth time, place or coordinates.
 * Degrees are rounded to whole numbers and dasha periods are expressed as ages.
 * The request goes straight from this browser to api.anthropic.com with the user's own key.
 */
(function (G) {
  'use strict';
  const J = G.Jyotish;
  const I = G.JyotishInterpret;

  function anonymisedChart(an, now, opts) {
    const c = an.ctx;
    const pr = I.present(an, now);
    const age = Math.floor(pr.age);
    const planets = {};
    for (const p of J.PLANETS) {
      const o = an.planets[p];
      planets[p] = { sign: J.SIGNS[o.sign], degree: Math.round(o.deg), house: o.house, nakshatra: o.nakshatra.name, dignity: o.dignity, retrograde: o.retro, combust: o.combust, strength: o.strength, functional: o.functional.label, owns: o.owns };
    }
    const dashas = an.timeline.map((m) => ({ mahadasha: m.lord, ages: `${Math.round(m.ageStart)}-${Math.round(m.ageEnd)}`, antardashas: m.ads.map((a) => `${a.lord} ${a.ageStart.toFixed(1)}-${a.ageEnd.toFixed(1)}`) }));
    const payload = {
      ayanamsa: 'Lahiri', houses: 'whole sign',
      ascendant: { sign: J.SIGNS[c.chart.lagna.sign], degree: Math.round(c.chart.lagna.deg) },
      planets,
      navamsa: Object.fromEntries(['Lagna', ...J.PLANETS].map((p) => [p, J.SIGNS[c.chart.vargas.D9[p]]])),
      dasamsa: Object.fromEntries(['Lagna', ...J.PLANETS].map((p) => [p, J.SIGNS[c.chart.vargas.D10[p]]])),
      sarvashtakavarga_by_house: an.houses.map((h) => h.sav),
      yogas: an.yogas.map((y) => `${y.name} (${y.strength})`),
      chara_karakas: an.karakas,
      vimshottari_by_age: dashas,
      current: {
        age,
        mahadasha: pr.dasha.md && pr.dasha.md.lord, antardasha: pr.dasha.ad && pr.dasha.ad.lord, pratyantardasha: pr.dasha.pd && pr.dasha.pd.lord,
        transits_house_from_lagna: Object.fromEntries(pr.transits.map((t) => [t.planet, t.fromLagna])),
        transits_house_from_moon: Object.fromEntries(pr.transits.map((t) => [t.planet, t.fromMoon])),
        sade_sati: pr.sadeSati,
      },
    };
    if (opts && opts.includeGender && opts.gender) payload.gender = opts.gender;
    return payload;
  }

  const SYSTEM = 'You are an expert Vedic astrologer (Jyotish) trained in Parashari and Jaimini methods. You receive an anonymised sidereal (Lahiri) birth chart as JSON, with dashas expressed as ages. Write a warm, specific, well-structured reading in Markdown. Ground every statement in the chart factors you are using (name them). Cover: core personality; mind and emotional patterns; health tendencies (traditional view, not medical advice); career and money; relationships; family; spiritual path; a life-stage-by-life-stage narrative using the dasha ages; and a detailed look at the present period (current age, dasha and transits) with practical guidance and traditional remedies. Do not predict death or lifespan. Be honest that astrology describes tendencies, not certainties.';

  async function ask({ apiKey, model, payload, question }) {
    const content = 'Anonymised chart (JSON):\n```json\n' + JSON.stringify(payload, null, 1) + '\n```\n\n' + (question ? 'Question: ' + question : 'Please give a complete life reading.');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: model || 'claude-opus-5-5',
        max_tokens: 16000,
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: SYSTEM,
        messages: [{ role: 'user', content }],
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((body.error && body.error.message) || `HTTP ${res.status}`);
    if (body.stop_reason === 'refusal') throw new Error('The model declined this request.');
    const text = (body.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    return { text, truncated: body.stop_reason === 'max_tokens' };
  }

  G.JyotishAI = { anonymisedChart, ask };
})(typeof globalThis !== 'undefined' ? globalThis : window);
