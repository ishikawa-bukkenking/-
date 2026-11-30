/** 静的SVGグラフ(areasheet/charts.py の移植)。凡例を読ませず、値をグラフ上に直接表示する */

function f1_(x) { return x.toFixed(1); }

function donutSvg_(brackets) {
  var size = 360, rOut = size * 0.30, rIn = size * 0.18, maxLab = Math.max.apply(null, brackets.map(function (b) { return String(b.label).length; })), side = rOut + 14 + Math.ceil(maxLab * 18) + 8;   // 区分名(700万〜1000万未満など)が左右で切れないよう、幅を取る
  var w = Math.max(size + 140, Math.ceil(side * 2)), h = size + 70, cx = w / 2, cy = h / 2;
  var tot = brackets.reduce(function (s, b) { return s + b.share; }, 0) || 1;
  var top = 0;
  brackets.forEach(function (b, i) { if (b.share > brackets[top].share) top = i; });
  var order = brackets.map(function (b, i) { return i; }).filter(function (i) { return i !== top; })
    .sort(function (a, b) { return brackets[b].share - brackets[a].share; });
  var rank = {};
  order.forEach(function (i, n) { rank[i] = Math.min(n, 4); });
  var tints = ['var(--c-teal-700)', 'var(--c-teal-600)', 'var(--c-teal-500)', 'var(--c-teal-400)', 'var(--c-teal-300)'];
  var parts = [], ang = -Math.PI / 2;
  function p(r, a) { return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  brackets.forEach(function (b, i) {
    var frac = b.share / tot, a0 = ang, a1 = ang + frac * 2 * Math.PI;
    ang = a1;
    var large = a1 - a0 > Math.PI ? 1 : 0;
    var q0 = p(rOut, a0), q1 = p(rOut, a1), q2 = p(rIn, a1), q3 = p(rIn, a0), path;
    if (frac >= 0.9999) {
      path = 'M' + f1_(cx - rOut) + ',' + f1_(cy) + 'a' + rOut + ',' + rOut + ' 0 1,0 ' + (2 * rOut) + ',0a' + rOut + ',' + rOut + ' 0 1,0 ' + (-2 * rOut) + ',0Z';
    } else {
      path = 'M' + f1_(q0[0]) + ',' + f1_(q0[1]) + 'A' + rOut + ',' + rOut + ' 0 ' + large + ' 1 ' + f1_(q1[0]) + ',' + f1_(q1[1]) +
        'L' + f1_(q2[0]) + ',' + f1_(q2[1]) + 'A' + rIn + ',' + rIn + ' 0 ' + large + ' 0 ' + f1_(q3[0]) + ',' + f1_(q3[1]) + 'Z';
    }
    var fill = i === top ? 'var(--c-accent)' : tints[rank[i]];
    parts.push('<path d="' + path + '" fill="' + fill + '" stroke="#fff" stroke-width="2" fill-rule="evenodd"/>');
    var am = (a0 + a1) / 2, l = p(rOut + 14, am), anchor = Math.cos(am) >= 0 ? 'start' : 'end';
    var pctv = roundHalfUp_(frac * 100, 1).toFixed(1), wt = i === top ? '700' : '500';
    parts.push('<text x="' + f1_(l[0]) + '" y="' + f1_(l[1] - 3) + '" text-anchor="' + anchor + '" class="ch-lab" font-weight="' + wt + '">' + esc_(b.label) + '</text>' +
      '<text x="' + f1_(l[0]) + '" y="' + f1_(l[1] + 17) + '" text-anchor="' + anchor + '" class="ch-val" font-weight="' + wt + '">' + pctv + '%</text>');
  });
  var desc = brackets.map(function (b) { return b.label + ' ' + roundHalfUp_(b.share * 100, 1).toFixed(1) + '%'; }).join('、');
  return '<svg class="chart" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="年収階級別の世帯構成比: ' + esc_(desc) + '">' + parts.join('') + '</svg>';
}

/** rows: [[label, value, highlight]] */
function hbarsSvg_(rows, width) {
  width = width || 560;
  var unit = '万円', barH = 44, gap = 16, maxLab = Math.max.apply(null, rows.map(function (r) { return String(r[0]).length; })), left = Math.max(70, Math.ceil(maxLab * 18) + 22);   // 長い地域名(広島市東区など)でも、ラベルが左で切れないように幅を取る
  var mx = Math.max.apply(null, rows.map(function (r) { return r[1]; })) || 1;
  var h = rows.length * (barH + gap) + gap, out = [];
  rows.forEach(function (r, i) {
    var y = gap + i * (barH + gap), hi = r[2];
    var bw = (width - left - (width > 400 ? 120 : 100)) * r[1] / mx;
    var fill = hi ? 'var(--c-accent)' : 'var(--c-teal-400)', wt = hi ? 700 : 500;
    out.push('<text x="' + (left - 10) + '" y="' + (y + barH / 2 + 6) + '" text-anchor="end" class="ch-lab" font-weight="' + wt + '">' + esc_(r[0]) + '</text>' +
      '<rect x="' + left + '" y="' + y + '" width="' + f1_(bw) + '" height="' + barH + '" rx="4" fill="' + fill + '"/>' +
      '<text x="' + f1_(left + bw + 10) + '" y="' + (y + barH / 2 + 8) + '" class="ch-val-lg" font-weight="' + wt + '">' + num_(r[1]) + '<tspan class="ch-unit">' + unit + '</tspan></text>');
  });
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + h + '" role="img" aria-label="平均世帯年収の比較">' + out.join('') + '</svg>';
}

function landBarsSvg_(items, compact) {
  var width = 720, height = 250;
  if (compact) { width = 340; height = 240; }
  var n = items.length, side = compact ? 8 : 20, fs = compact ? 13 : 15, perLine = Math.max(3, Math.floor(((width - 2 * side) / n) / fs));
  var splitLab = function (lab) {   // 列の幅に入らない名前は、「市」「郡」のところで2行にする
    lab = String(lab); if (lab.length <= perLine) return [lab];
    var cut = -1; for (var q = 0; q < lab.length - 1; q++) if ((lab[q] === '市' || lab[q] === '郡') && q + 1 <= perLine) cut = q + 1;
    if (cut < 0) cut = perLine;
    return [lab.slice(0, cut), lab.slice(cut, cut + perLine + 1)];
  };
  var labLines = items.map(function (r) { return splitLab(r.city); }), twoL = labLines.some(function (x) { return x.length > 1; });
  var top = 40, bottom = twoL ? 50 + fs + 4 : 50;
  height += twoL ? fs + 4 : 0;
  var mx = Math.max.apply(null, items.map(function (r) { return r.tsubo_price_man || 0; })) || 1;
  var cw = (width - 2 * side) / n, bw = Math.min(96, cw * (compact ? 0.7 : 0.62)), ph = height - top - bottom, out = [];
  items.forEach(function (r, i) {
    var x = side + i * cw + (cw - bw) / 2, v = r.tsubo_price_man || 0, bh = ph * v / mx, hi = r.highlight;
    var fill = hi ? 'var(--c-accent)' : 'var(--c-teal-400)', cxm = x + bw / 2, wt = hi ? 700 : 500;
    var label = r.city;
    out.push('<rect x="' + f1_(x) + '" y="' + f1_(top + ph - bh) + '" width="' + f1_(bw) + '" height="' + f1_(bh) + '" rx="4" fill="' + fill + '"/>' +
      '<text x="' + f1_(cxm) + '" y="' + f1_(top + ph - bh - 8) + '" text-anchor="middle" class="ch-val" font-weight="' + wt + '">' + num_(v) + (compact ? '' : '<tspan class="ch-unit">万円/坪</tspan>') + '</text>' +
      '<text x="' + f1_(cxm) + '" y="' + (top + ph + 26) + '" text-anchor="middle" class="ch-lab" font-weight="' + wt + '" style="font-size:' + fs + 'px">' + esc_(labLines[i][0]) + (labLines[i][1] ? '<tspan x="' + f1_(cxm) + '" dy="' + (fs + 4) + '">' + esc_(labLines[i][1]) + '</tspan>' : '') + '</text>');
  });
  out.push('<line x1="' + side + '" x2="' + (width - side) + '" y1="' + (top + ph) + '" y2="' + (top + ph) + '" stroke="var(--c-line)" stroke-width="1.5"/>');
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="坪単価(万円/坪)の比較">' + out.join('') + '</svg>';
}

function trendLinesSvg_(series, compact) {
  var labels = series.labels || [];
  var lines = Object.keys(series).filter(function (k) { return k !== 'labels' && Array.isArray(series[k]) && series[k].length === labels.length && labels.length; })
    .map(function (k) { return [k, series[k]]; });
  if (!lines.length) return null;
  var width = 760, height = 230, left = 56, right = 120, top = 24, bottom = 40;
  if (compact) { width = 340; height = 300; left = 44; right = 112; }
  right += 40;
  var nameParts = function (k) { var m = String(k).match(/^([^(（]+)([(（].*)$/); return m ? [m[1], m[2]] : [String(k)]; };   // 「中古マンション(名古屋市中区)」は、かっこの前後で2行にする
  var maxPart = Math.max.apply(null, lines.map(function (l) { return Math.max.apply(null, nameParts(l[0]).map(function (x) { return x.length; })); }));
  var needRight = Math.ceil(maxPart * 17) + 16;
  if (needRight > right) { width += needRight - right; right = needRight; }
  if (lines.some(function (l) { return nameParts(l[0]).length > 1; })) height += compact ? 70 : 60;   // 2行の系列名が重ならないよう、高さも広げる   // 系列名が長いときは、グラフ全体の幅を広げて、名前が右で切れないようにする
  var unit = series.unit || '';
  var cols = { 'マンション': 'var(--c-accent)', '中古マンション': 'var(--c-accent)', '中古戸建': 'var(--c-teal-600)', '中古戸建て': 'var(--c-teal-600)', '土地': 'var(--c-slate)' };
  var vals = [0];
  lines.forEach(function (l) { l[1].forEach(function (x) { if (x != null) vals.push(x); }); });
  var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), span = (hi - lo) || 1;
  var pw = width - left - right, ph = height - top - bottom;
  function X(i) { return left + pw * i / Math.max(labels.length - 1, 1); }
  function Y(v) { return top + ph * (1 - (v - lo) / span); }
  var out = ['<line x1="' + left + '" x2="' + (left + pw) + '" y1="' + (top + ph) + '" y2="' + (top + ph) + '" stroke="var(--c-line)"/>'];
  for (var t = 0; t <= 4; t++) {
    var v = lo + span * t / 4;
    out.push('<line x1="' + left + '" x2="' + (left + pw) + '" y1="' + f1_(Y(v)) + '" y2="' + f1_(Y(v)) + '" stroke="var(--c-line)" stroke-dasharray="3 4"/>' +
      '<text x="' + (left - 8) + '" y="' + f1_(Y(v) + 5) + '" text-anchor="end" class="ch-sub">' + num_(Math.round(v)) + '</text>');
  }
  var labW = Math.max.apply(null, labels.map(function (x) { return String(x).length; })) * 13 + 10, fit = Math.max(2, Math.floor(pw / labW));   // 横軸の目盛りは、重ならない数だけ表示する
  var step = Math.max(1, Math.ceil(labels.length / Math.min(fit, compact ? 3 : 6)));
  for (var i = 0; i < labels.length; i += step) {
    out.push('<text x="' + f1_(X(i)) + '" y="' + (height - 14) + '" text-anchor="middle" class="ch-sub">' + esc_(labels[i]) + '</text>');
  }
  var ends = [];
  lines.forEach(function (l) {
    var k = l[0], v = l[1], pts = [];
    v.forEach(function (x, i) { if (x != null) pts.push(f1_(X(i)) + ',' + f1_(Y(x))); });
    var c = cols[k] || 'var(--c-teal-400)', last = null;
    for (var j = v.length - 1; j >= 0; j--) if (v[j] != null) { last = j; break; }
    out.push('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + c + '" stroke-width="3" stroke-linejoin="round"/>');
    if (last !== null) ends.push({ k: k, c: c, x: X(last) + 8, y: Y(v[last]), val: num_(v[last], Math.abs(v[last]) < 100 && v[last] % 1 ? 1 : 0) + unit });
  });
  // 線の右端の名前と値は、重ならないよう上下に離して置く
  ends.sort(function (p, q) { return p.y - q.y; });
  var twoLine = lines.some(function (l) { return nameParts(l[0]).length > 1; });
  var gap = Math.min(twoLine ? 70 : 46, (ph + 30) / Math.max(ends.length, 1)), prev = -1e9;
  ends.forEach(function (e) { e.ly = Math.max(e.y, prev + gap); prev = e.ly; });
  var over = ends.length ? ends[ends.length - 1].ly - (top + ph + 6) : 0;
  if (over > 0) ends.forEach(function (e) { e.ly -= over; });
  ends.forEach(function (e) {
    var np = nameParts(e.k), two = np.length > 1;
    out.push('<text x="' + f1_(e.x) + '" y="' + f1_(e.ly + 2) + '" class="ch-lab" font-weight="700" fill="' + e.c + '">' + esc_(np[0]) + (two ? '<tspan x="' + f1_(e.x) + '" dy="20">' + esc_(np[1]) + '</tspan>' : '') + '</text><text x="' + f1_(e.x) + '" y="' + f1_(e.ly + (two ? 48 : 22)) + '" class="ch-val" fill="' + e.c + '">' + e.val + '</text>');
  });
  if (unit) out.push('<text x="' + left + '" y="12" class="ch-sub">単位: ' + esc_(unit) + '</text>');
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="直近3年間の価格推移(万円)">' + out.join('') + '</svg>';
}

/** 価格推移が棒グラフのとき: 時点ごとに系列を並べた棒。値を棒の上に表示 */
function trendBarsSvg_(series, compact) {
  var labels = series.labels || [], unit = series.unit || '';
  var lines = Object.keys(series).filter(function (k) { return Array.isArray(series[k]) && series[k].length === labels.length && labels.length; }).map(function (k) { return [k, series[k]]; });
  if (!lines.length) return null;
  var width = compact ? 340 : 760, height = compact ? 320 : 360, left = 8, top = 28, bottom = 70, ph = height - top - bottom;
  var all = [0]; lines.forEach(function (l) { l[1].forEach(function (x) { if (x != null) all.push(x); }); });
  var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), span = (hi - lo) || 1;
  var gw = (width - 2 * left) / labels.length, bw = Math.min(46, gw * 0.8 / lines.length);
  var cols = ['var(--c-accent)', 'var(--c-teal-600)', 'var(--c-slate)', 'var(--c-teal-400)'];
  function Y(v) { return top + ph * (1 - (v - lo) / span); }
  var out = ['<line x1="' + left + '" x2="' + (width - left) + '" y1="' + f1_(Y(0)) + '" y2="' + f1_(Y(0)) + '" stroke="var(--c-line)" stroke-width="1.5"/>'];
  labels.forEach(function (lab, i) {
    var gx = left + i * gw + (gw - bw * lines.length) / 2;
    lines.forEach(function (l, j) {
      var v = l[1][i]; if (v == null) return;
      var y0 = Y(0), y1 = Y(v), x = gx + j * bw, yy = Math.min(y0, y1), h = Math.abs(y0 - y1);
      out.push('<rect x="' + f1_(x) + '" y="' + f1_(yy) + '" width="' + f1_(bw - 3) + '" height="' + f1_(Math.max(h, 1)) + '" rx="3" fill="' + cols[j % cols.length] + '"/>' +
        '<text x="' + f1_(x + (bw - 3) / 2) + '" y="' + f1_(v >= 0 ? yy - 6 : yy + h + 16) + '" text-anchor="middle" class="ch-val" style="font-size:' + (compact ? 11 : 14) + 'px">' + num_(v, Math.abs(v) < 100 && v % 1 ? 1 : 0) + '</text>');
    });
    out.push('<text x="' + f1_(left + i * gw + gw / 2) + '" y="' + (height - 40) + '" text-anchor="middle" class="ch-sub">' + esc_(lab) + '</text>');
  });
  var lx = left;
  lines.forEach(function (l, j) {
    out.push('<rect x="' + lx + '" y="' + (height - 24) + '" width="14" height="14" rx="3" fill="' + cols[j % cols.length] + '"/><text x="' + (lx + 20) + '" y="' + (height - 12) + '" class="ch-lab">' + esc_(l[0]) + '</text>');
    lx += 40 + String(l[0]).length * 15;
  });
  if (unit) out.push('<text x="' + (width - left) + '" y="14" text-anchor="end" class="ch-sub">単位: ' + esc_(unit) + '</text>');
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="価格推移(棒グラフ)">' + out.join('') + '</svg>';
}
function trendChart_(series, compact) { return series.type === 'bar' ? trendBarsSvg_(series, compact) : trendLinesSvg_(series, compact); }
