/* SVG renderers for North- and South-Indian style charts. */
(function (G) {
  'use strict';
  const J = G.Jyotish;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function bodies(signs, extra) {
    const by = Array.from({ length: 12 }, () => []);
    for (const p of J.PLANETS) {
      const e = extra && extra[p];
      by[signs[p]].push({ label: J.ABBR[p] + (e && e.retro && p !== 'Rahu' && p !== 'Ketu' ? '℞' : ''), deg: e && e.deg !== undefined ? Math.floor(e.deg) + '°' : '', cls: 'pl-' + p.toLowerCase() });
    }
    return by;
  }

  function textBlock(x, y, items, lineH) {
    const h = items.length * lineH;
    let s = '';
    items.forEach((it, i) => {
      s += `<text x="${x}" y="${(y - h / 2 + lineH * (i + 0.75)).toFixed(1)}" class="ch-pl ${it.cls}" text-anchor="middle">${esc(it.label)}${it.deg ? `<tspan class="ch-deg"> ${it.deg}</tspan>` : ''}</text>`;
    });
    return s;
  }

  const NI_POLY = [
    [[200, 0], [300, 100], [200, 200], [100, 100]],
    [[0, 0], [200, 0], [100, 100]],
    [[0, 0], [100, 100], [0, 200]],
    [[0, 200], [100, 100], [200, 200], [100, 300]],
    [[0, 200], [100, 300], [0, 400]],
    [[0, 400], [100, 300], [200, 400]],
    [[200, 400], [100, 300], [200, 200], [300, 300]],
    [[200, 400], [300, 300], [400, 400]],
    [[400, 400], [300, 300], [400, 200]],
    [[400, 200], [300, 300], [200, 200], [300, 100]],
    [[400, 200], [300, 100], [400, 0]],
    [[400, 0], [300, 100], [200, 0]],
  ];
  // Where planets go and where the sign number goes, per house.
  const NI_TEXT = [[200, 95], [100, 38], [38, 100], [100, 200], [38, 300], [100, 362], [200, 305], [300, 362], [362, 300], [300, 200], [362, 100], [300, 38]];
  const NI_NUM = [[200, 182], [100, 86], [86, 100], [182, 200], [86, 300], [100, 314], [200, 218], [300, 314], [314, 300], [218, 200], [314, 100], [300, 86]];

  function northIndian(signs, extra) {
    const by = bodies(signs, extra);
    const L = signs.Lagna;
    let s = `<svg viewBox="-2 -2 404 404" class="chart" role="img" aria-label="North Indian chart">`;
    s += '<rect x="0" y="0" width="400" height="400" class="ch-bg"/>';
    NI_POLY.forEach((poly, i) => { s += `<polygon points="${poly.map((p) => p.join(',')).join(' ')}" class="ch-cell${i === 0 ? ' ch-lagna' : ''}"/>`; });
    for (let h = 0; h < 12; h++) {
      const sign = (L + h) % 12;
      s += `<text x="${NI_NUM[h][0]}" y="${NI_NUM[h][1] + 4}" class="ch-num" text-anchor="middle">${sign + 1}</text>`;
      const items = by[sign];
      const small = [1, 2, 4, 5, 7, 8, 10, 11].includes(h);
      s += textBlock(NI_TEXT[h][0], NI_TEXT[h][1], items, small && items.length > 3 ? 12 : 15);
    }
    s += '<text x="200" y="60" class="ch-asc" text-anchor="middle">Asc</text>';
    return s + '</svg>';
  }

  const SI_CELL = { 11: [0, 0], 0: [1, 0], 1: [2, 0], 2: [3, 0], 10: [0, 1], 3: [3, 1], 9: [0, 2], 4: [3, 2], 8: [0, 3], 7: [1, 3], 6: [2, 3], 5: [3, 3] };
  function southIndian(signs, extra, title) {
    const by = bodies(signs, extra);
    let s = `<svg viewBox="-2 -2 404 404" class="chart" role="img" aria-label="South Indian chart">`;
    s += '<rect x="0" y="0" width="400" height="400" class="ch-bg"/>';
    for (let sign = 0; sign < 12; sign++) {
      const [cx, cy] = SI_CELL[sign];
      const x = cx * 100, y = cy * 100;
      s += `<rect x="${x}" y="${y}" width="100" height="100" class="ch-cell${sign === signs.Lagna ? ' ch-lagna' : ''}"/>`;
      s += `<text x="${x + 5}" y="${y + 13}" class="ch-num">${J.SIGNS[sign].slice(0, 3)}</text>`;
      if (sign === signs.Lagna) s += `<line x1="${x}" y1="${y + 22}" x2="${x + 22}" y2="${y}" class="ch-lagline"/><text x="${x + 95}" y="${y + 13}" class="ch-asc" text-anchor="end">Asc</text>`;
      s += textBlock(x + 50, y + 58, by[sign], by[sign].length > 4 ? 12 : 15);
    }
    s += `<text x="200" y="196" class="ch-title" text-anchor="middle">${esc(title || '')}</text>`;
    s += '<text x="200" y="216" class="ch-sub" text-anchor="middle">sidereal · Lahiri</text>';
    return s + '</svg>';
  }

  G.JyotishCharts = { northIndian, southIndian, esc };
})(typeof globalThis !== 'undefined' ? globalThis : window);
