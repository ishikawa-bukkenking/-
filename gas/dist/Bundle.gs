/** 日本語表記・数値整形(areasheet/jp.py の移植) */

var PREFECTURES = [
  '北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県',
  '埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県',
  '岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県',
  '鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県',
  '佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];

function prefCode_(name) { return PREFECTURES.indexOf(name) + 1; }

function normalizePrefecture_(name) {
  name = String(name || '').trim();
  if (PREFECTURES.indexOf(name) >= 0) return name;
  for (var i = 0; i < PREFECTURES.length; i++) {
    if (PREFECTURES[i] !== '北海道' && PREFECTURES[i].slice(0, -1) === name) return PREFECTURES[i];
  }
  throw new Error('都道府県名を解釈できません: ' + name);
}

/** 四捨五入(0から遠い方向へ。Pythonの ROUND_HALF_UP と同じ) */
function roundHalfUp_(x, nd) {
  nd = nd || 0;
  var s = x < 0 ? -1 : 1, a = Math.abs(x);
  return s * Number(Math.round(Number(a + 'e' + nd)) + 'e-' + nd);
}

function ceilTo_(x, unit) { return Math.ceil(x / unit) * unit; }

/** 上位 digits 桁で切り上げる(414→420、1,898→1,900、1,901→2,000) */
function ceilSig_(x, digits) {
  var n = Math.ceil(x);
  if (n <= 0) return 0;
  var mag = Math.pow(10, Math.max(0, String(n).length - (digits || 2)));
  return Math.ceil(n / mag) * mag;
}

function commas_(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

/** 桁区切りカンマ。nd 未指定時は小数の末尾0を落とす */
function num_(x, nd) {
  if (x === null || x === undefined || x === '') return '';
  x = Number(x);
  var neg = x < 0 ? '-' : '';
  var a = Math.abs(x);
  var body;
  if (nd !== undefined && nd !== null) {
    body = roundHalfUp_(a, nd).toFixed(nd);
  } else if (Number.isInteger(a)) {
    body = String(a);
  } else {
    body = a.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  }
  var parts = body.split('.');
  return neg + commas_(parts[0]) + (parts[1] !== undefined ? '.' + parts[1] : '');
}

function cityKey_(name) { return String(name || '').replace(/[ 　]/g, ''); }

function esc_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtDate_(iso) {
  var m = String(iso).match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return String(iso);
  return Number(m[1]) + '/' + Number(m[2]) + '/' + Number(m[3]);
}


/** 算出・文章生成ルール(areasheet/compute.py の移植) */

var TYPES = ['used_mansion', 'land', 'new_house', 'used_house'];

function listingsTotal_(counts, types) {   // types: 表示する物件種別(省略時は4種別すべて)
  types = types || TYPES;
  if (!types.length) return null;
  var sum = 0;
  for (var i = 0; i < types.length; i++) {
    var v = counts[types[i]];
    if (v === null || v === undefined) return null;
    sum += v;
  }
  return sum;
}

function brokerageFee_(priceMan) { return priceMan * 0.03 + 6.0; }

function brokerageUnit_(prices, counts, types) {
  types = types || TYPES;
  var n = 0, tot = 0;
  for (var i = 0; i < types.length; i++) {
    var t = types[i];
    if (prices[t] == null || counts[t] == null) return null;
    n += counts[t];
    tot += brokerageFee_(prices[t]) * counts[t];
  }
  return n === 0 ? null : tot / n;
}

function bracketPhrase_(label) {
  return label.replace('万以', '万円以').replace('万未', '万円未').replace('万〜', '万円〜');
}

function incomeView_(city, pref, d) {
  var out = Object.assign({}, d);
  var c = d.city_avg_man, n = d.national_avg_man;
  out.diff_vs_national_man = (c == null || n == null) ? null : n - c; // 全国 − 市
  var br = (d.brackets || []).map(function (b) { return Object.assign({}, b); });
  if (br.length) {
    var hh = br.map(function (b) { return b.households; });
    if (hh.every(function (h) { return h != null; }) && hh.reduce(function (a, b) { return a + b; }, 0) > 0) {
      var tot = hh.reduce(function (a, b) { return a + b; }, 0);
      br.forEach(function (b) { if (b.share == null) b.share = b.households / tot; });
    }
    out.brackets = br;
    if (br.every(function (b) { return b.share != null; })) {
      out.share_sum = br.reduce(function (a, b) { return a + b.share; }, 0);
      var top = br.reduce(function (m, b) { return b.share > m.share ? b : m; }, br[0]);
      out.largest_bracket = { label: top.label, households: top.households, share: top.share };
    }
  }
  var rank = d.rank_in_prefecture, N = d.municipalities_in_prefecture;
  if (rank && N && c != null && n != null) {
    var rel = c < n ? '下' : c > n ? '上' : '同じ';
    out.headline = pref + 'で' + rank + '位/' + N + '市町村中　全国平均より' + rel;
    var lb = out.largest_bracket;
    if (lb) {
      var diff = Math.abs(n - c);
      var verb = c > n ? '上回る' : '下回る';
      var diffTxt = diff ? num_(diff) + '万円' + verb + '結果になりました' : '同水準の結果になりました';
      var head = city + 'の平均年収は' + num_(c) + '万円です。' + pref + 'の' + N + '市町村の中で' + rank + '位となり、全国の平均年収からは' + diffTxt + '。';
      var pctTxt = roundHalfUp_(lb.share * 100, 1).toFixed(1) + '%';
      out.body = lb.households != null
        ? head + '年収階級別にみると年収' + bracketPhrase_(lb.label) + 'の世帯が一番多く' + num_(lb.households) + '世帯（' + pctTxt + '）となります。'
        : head + '年収階級別にみると、年収' + bracketPhrase_(lb.label) + 'の世帯が最も多く、全体の' + pctTxt + 'を占めています。';
    }
  }
  return out;
}

function trendJudge_(cityPct, prefPct, threshold) {
  var diff = cityPct - prefPct;
  if (Math.abs(diff) <= threshold + 1e-9) return '同程度';
  return diff > 0 ? '高い' : '低い';
}

function change_(v) {
  if (Math.abs(v) < 0.005) return 'ほぼ横ばい';
  return num_(Math.abs(v), 2) + '%の' + (v > 0 ? '上昇' : '下落');
}
function signed_(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + num_(Math.abs(v), 2) + '%'; }

/** 価格推移の説明文。数値の事実を穏やかな表現で伝える(「高い/低い」と断定せず「やや上回る/下回る」とする) */
function trendText_(city, pref, c, p, y, judge) {
  var rel = { '同程度': 'おおむね同程度の水準です', '高い': 'やや上回る水準です', '低い': 'やや下回る水準です' }[judge];
  var first = city + 'の標準的な物件の価格は、直近3年間で' + change_(c) + 'となりました。';
  var second = pref + '全体の変動（' + signed_(p) + '）と比べると、' + rel + '。';
  var allUp = y.every(function (v) { return v >= 0.005; }), allDown = y.every(function (v) { return v <= -0.005; }), third;
  if (allUp || allDown) third = '年ごとにみると、1年目は' + num_(Math.abs(y[0]), 2) + '%、2年目は' + num_(Math.abs(y[1]), 2) + '%、3年目は' + num_(Math.abs(y[2]), 2) + '%の' + (allUp ? '上昇' : '下落') + 'でした。';
  else third = '年ごとにみると、1年目は' + change_(y[0]) + '、2年目は' + change_(y[1]) + '、3年目は' + change_(y[2]) + 'でした。';
  return first + second + third;
}

function trendView_(city, pref, d, threshold) {
  var out = Object.assign({}, d);
  var y = d.yearly_pct;
  if (d.city_3y_pct == null && y && y.length === 3) {
    out.city_3y_pct = roundHalfUp_(y[0] + y[1] + y[2], 2);
    out.city_3y_pct_derived = true;
  }
  var c = out.city_3y_pct, p = out.prefecture_3y_pct;
  if (c != null && p != null) {
    out.judgement_vs_prefecture = trendJudge_(c, p, threshold);
    out.diff_pt = roundHalfUp_(c - p, 2);
  }
  if (c != null && p != null && y && y.length === 3) out.body = trendText_(city, pref, c, p, y, out.judgement_vs_prefecture);
  return out;
}

/** POINTに載せる件数。上位2桁で切り上げる(414→420、1,898→1,900) */
function pointRounded_(total) { return ceilSig_(total, 2); }

function pointText_(total) {
  var n = pointRounded_(total);
  return '商圏で約' + num_(n) + '件の物件情報数を担保できれば、商圏No.1の情報量を担保するHPを作り上げることが実証される';
}


/** 行政区域(国土数値情報由来)の取得・隣接判定・静的SVG地図(areasheet/geo.py の移植) */

var GEO_URL_ = 'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0010/N03-21_{code}_210101.json';
var GEO_SOURCE = '国土数値情報 行政区域データ(2021-01-01時点)';
var GEO_LICENSE_NOTE = '出典: 国土数値情報(行政区域データ) 国土交通省 / 加工: smartnews-smri/japan-topography';

/** 政令指定都市の団体コード(市全体を選んだときの世帯数取得用) */
var DESIGNATED_CODES_ = { '札幌市': '01100', '仙台市': '04100', 'さいたま市': '11100', '千葉市': '12100', '横浜市': '14100', '川崎市': '14130', '相模原市': '14150',
  '新潟市': '15100', '静岡市': '22100', '浜松市': '22130', '名古屋市': '23100', '京都市': '26100', '大阪市': '27100', '堺市': '27140', '神戸市': '28100',
  '岡山市': '33100', '広島市': '34100', '北九州市': '40100', '福岡市': '40130', '熊本市': '43100' };

/** 政令指定都市の区なら { parent: '横浜市', ward: '横浜市中区' } */
function wardParts_(p) {
  var c3 = p.N03_003, c4 = p.N03_004;
  if (c3 && /市$/.test(c3) && c4 && /区$/.test(c4)) return { parent: c3, ward: c3 + c4 };
  return null;
}
/** 東京都の島しょ部(本島から離れた島)。対象エリアの表示・地図・隣接から外す */
var TOKYO_ISLANDS_ = ['大島町', '利島村', '新島村', '神津島村', '三宅村', '御蔵島村', '八丈町', '青ヶ島村', '小笠原村'];
function muniName_(p) {
  var c3 = p.N03_003, c4 = p.N03_004;
  if (c3 && /市$/.test(c3) && c4 && /区$/.test(c4)) return c3;
  if (c4 === '所属未定地' || (p.N03_001 === '東京都' && TOKYO_ISLANDS_.indexOf(c4) >= 0)) return null;
  return c4 || null;
}

function polysOf_(geom) {
  return geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : [];
}

/** 政令指定都市は「市全体(横浜市)」と「各区(横浜市中区)」の両方を選べるようにする */
function buildPrefecture_(pref, geojson) {
  var munis = {}, order = [];
  function add(name, code, polys, extra) {
    if (!munis[name]) { munis[name] = Object.assign({ code: code || '', polys: [] }, extra || {}); order.push(name); }
    polys.forEach(function (p) { munis[name].polys.push(p); });
  }
  geojson.features.forEach(function (f) {
    var pr = wardParts_(f.properties), polys = polysOf_(f.geometry), code = f.properties.N03_007 || '';
    if (pr) {
      add(pr.parent, DESIGNATED_CODES_[pr.parent] || code, polys, { agg: true });
      add(pr.ward, code, polys, { ward: true, parent: pr.parent });
      return;
    }
    var name = muniName_(f.properties);
    if (name) add(name, code, polys);
  });
  var count = order.filter(function (n) { return !munis[n].ward; }).length;   // 市町村数(区は数えない)
  return { pref: pref, munis: munis, names: order, count: count };
}

/** 地図・隣接の判定に使う名前の集まり。区を選んだときは区単位、それ以外は市単位(二重に描かない) */
function viewNames_(P, target) {
  var wardView = !!(P.munis[target] && P.munis[target].ward);
  return P.names.filter(function (n) { return wardView ? !P.munis[n].agg : !P.munis[n].ward; });
}

function resolveCity_(P, city) {
  var key = cityKey_(city);
  if (P.munis[key]) return key;
  var sfx = ['市', '区', '町', '村'];
  for (var i = 0; i < sfx.length; i++) if (P.munis[key + sfx[i]]) return key + sfx[i];
  // 「中区」のように市名を省いた区名: 県内で1つに決まるなら採用(複数あれば候補を出す)
  var wards = P.names.filter(function (n) { return P.munis[n].ward && n.slice(-key.length) === key; });
  if (key && /区$/.test(key) && wards.length === 1) return wards[0];
  if (key && /区$/.test(key) && wards.length > 1) throw new Error(P.pref + 'に「' + city + '」が複数あります。市名から入力してください。候補: ' + wards.join('、'));
  var cands = P.names.filter(function (n) { return key && n.indexOf(key.slice(0, 2)) >= 0; }).slice(0, 8);
  throw new Error(P.pref + 'に「' + city + '」が見つかりません(2021年1月時点の市区町村名)。候補: ' + cands.join('、'));
}

function vkey_(pt) { return pt[0].toFixed(5) + ',' + pt[1].toFixed(5); }

/** 対象と共有頂点が2つ以上ある市区町村を、共有頂点の多い順に返す */
function neighborsOf_(P, name) {
  var mine = {};
  P.munis[name].polys.forEach(function (poly) { poly.forEach(function (ring) { ring.forEach(function (pt) { mine[vkey_(pt)] = 1; }); }); });
  var res = [];
  viewNames_(P, name).forEach(function (other) {
    if (other === name) return;
    var seen = {}, n = 0;
    P.munis[other].polys.forEach(function (poly) {
      poly.forEach(function (ring) {
        ring.forEach(function (pt) { var k = vkey_(pt); if (mine[k] && !seen[k]) { seen[k] = 1; n++; } });
      });
    });
    if (n >= 2) res.push([other, n]);
  });
  res.sort(function (a, b) { return b[1] - a[1]; });
  return res.map(function (r) { return r[0]; });
}

function ringAreaCentroid_(ring) {
  var a = 0, cx = 0, cy = 0;
  for (var i = 0; i < ring.length - 1; i++) {
    var x0 = ring[i][0], y0 = ring[i][1], x1 = ring[i + 1][0], y1 = ring[i + 1][1];
    var c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  if (a === 0) return [0, ring[0][0], ring[0][1]];
  return [Math.abs(a) / 2, cx / (3 * a), cy / (3 * a)];
}

function renderMapSvg_(P, target, focus) {   // target: 強調する市区町村名(複数なら配列)。focus: 名前の配列を渡すと、それらだけを拡大して描く(ピン用)
  var T = [].concat(target), width = 640, rings = [];
  viewNames_(P, T[0]).forEach(function (name) {
    P.munis[name].polys.forEach(function (poly) {
      var ac = ringAreaCentroid_(poly[0]);
      rings.push({ name: name, poly: poly, area: ac[0], cx: ac[1], cy: ac[2] });
    });
  });
  var tot = rings.reduce(function (s, r) { return s + r.area; }, 0) || 1;
  var mx = rings.reduce(function (s, r) { return s + r.cx * r.area; }, 0) / tot;
  var my = rings.reduce(function (s, r) { return s + r.cy * r.area; }, 0) / tot;
  var keep = focus ? rings.filter(function (r) { return focus.indexOf(r.name) >= 0; }) : rings.filter(function (r) { return Math.hypot(r.cx - mx, r.cy - my) < 5.0 || T.indexOf(r.name) >= 0; });
  var lon0 = Infinity, lon1 = -Infinity, lat0 = Infinity, lat1 = -Infinity;
  keep.forEach(function (r) { r.poly[0].forEach(function (p) {
    if (p[0] < lon0) lon0 = p[0]; if (p[0] > lon1) lon1 = p[0];
    if (p[1] < lat0) lat0 = p[1]; if (p[1] > lat1) lat1 = p[1];
  }); });
  if (focus) {   // 拡大図: 選んだ市区町村とその隣を囲む四角い範囲(余白つき)を、周りの市町村も含めて描く(隣だけを切り抜くと、輪郭がギザギザの不自然な形になる)
    var padLon = Math.max((lon1 - lon0) * 0.14, 0.03), padLat = Math.max((lat1 - lat0) * 0.14, 0.025);
    lon0 -= padLon; lon1 += padLon; lat0 -= padLat; lat1 += padLat;
    var inWin = function (r) { var a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; r.poly[0].forEach(function (p) { if (p[0] < a) a = p[0]; if (p[0] > b) b = p[0]; if (p[1] < c) c = p[1]; if (p[1] > d) d = p[1]; }); return !(b < lon0 || a > lon1 || d < lat0 || c > lat1); };
    keep = rings.filter(function (r) { return T.indexOf(r.name) >= 0 || inWin(r); });
  }
  var k = Math.cos((lat0 + lat1) / 2 * Math.PI / 180);
  var wDeg = (lon1 - lon0) * k, hDeg = lat1 - lat0, pad = focus ? 0 : 8;
  var scale = (width - 2 * pad) / wDeg;
  var height = Math.floor(hDeg * scale + 2 * pad);
  function pt(x, y) { return ((x - lon0) * k * scale + pad).toFixed(1) + ',' + ((lat1 - y) * scale + pad).toFixed(1); }
  var other = [], tgt = [];
  keep.forEach(function (r) {
    var d = '';
    r.poly.forEach(function (ring) {
      var pts = [], last = null;
      ring.forEach(function (p) { var s = pt(p[0], p[1]); if (s !== last) { pts.push(s); last = s; } });
      if (pts.length >= 3) d += 'M' + pts.join('L') + 'Z';
    });
    (T.indexOf(r.name) >= 0 ? tgt : other).push('<path d="' + d + '"/>');
  });
  var lab = '', tlabels = [];   // 選んだ市区町村の名前は、ピンに隠れないよう、ピンを描いたあとに置く(addPinsToSvg_)
  T.forEach(function (name) {
    var best = 0, cxT = null, cyT = null;
    keep.forEach(function (r) { if (r.name === name && r.area > best) { best = r.area; cxT = r.cx; cyT = r.cy; } });
    var t = cxT !== null ? pt(cxT, cyT).split(',') : ['0', '0'];
    tlabels.push({ name: name, x: parseFloat(t[0]), y: parseFloat(t[1]) });
  });
  if (focus) {   // 拡大図では、周りの市町村名も小さく添える(範囲の中にあるものだけ。重ならないよう、大きい市町村から置く)
    var big = {}, placed = tlabels.map(function (t) { return [t.x, t.y]; });
    keep.forEach(function (r) { if (T.indexOf(r.name) < 0 && (!big[r.name] || r.area > big[r.name].area)) big[r.name] = r; });
    Object.keys(big).sort(function (a, b) { return big[b].area - big[a].area; }).forEach(function (n) {
      var q = pt(big[n].cx, big[n].cy).split(','), x = parseFloat(q[0]), y = parseFloat(q[1]), w = String(n).length * 5 + 6;
      if (x < w / 2 + 2 || x > width - w / 2 - 2 || y < 8 || y > height - 4) return;   // 範囲の端で切れる名前は出さない
      if (placed.some(function (p) { return Math.abs(p[0] - x) < w + 12 && Math.abs(p[1] - y) < 12; })) return;   // 他の名前と重なるものは出さない
      placed.push([x, y]); lab += '<text class="map-sub" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle">' + esc_(n) + '</text>';
    });
  }
  var svg = '<svg class="area-map" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' +
    esc_(P.pref) + 'の地図。' + esc_(T.join('・')) + 'を強調表示"><g class="map-other">' + other.join('') + '</g><g class="map-target">' + tgt.join('') + '</g>' + lab + '</svg>';
  return { svg: svg, labels: tlabels, proj: { lon0: lon0, lat1: lat1, k: k, scale: scale, pad: pad, width: width, height: height } };
}

/** 緯度経度 → 地図上の座標。地図の範囲外ならnull */
function projectPoint_(proj, lat, lon) {
  var x = (lon - proj.lon0) * proj.k * proj.scale + proj.pad, y = (proj.lat1 - lat) * proj.scale + proj.pad;
  if (!(x >= 0 && x <= proj.width && y >= 0 && y <= proj.height)) return null;
  return [x, y];
}

/**
 * 地図SVGにピンと、選んだ市区町村の名前を描く。
 * - ピン同士が重ならないよう、近いものは少しずらす(元の位置には小さな点と細い線を残す)
 * - 市区町村の名前は、ピンに隠れない位置(上・下・左右)を選んで、ピンより手前に描く
 * pins: [{kind:'client'|'fr', n, name, x, y}] / labels: [{name, x, y}]
 */
function addPinsToSvg_(svg, pins, labels) {
  labels = labels || [];
  if (!pins.length && !labels.length) return svg;
  var vb = String(svg).match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), W = vb ? parseFloat(vb[1]) : 640, H = vb ? parseFloat(vb[2]) : 480;
  var P = pins.map(function (p) {
    var client = p.kind === 'client', r = client ? 18 : 17;
    return { p: p, r: r, ox: p.x, oy: p.y, x: p.x, y: p.y, client: client };
  });
  // ピンの頭(丸い部分)の中心は、先端の真上 2.1r の位置。頭同士が重ならなくなるまで、少しずつ離す
  function head(q) { return [q.x, q.y - q.r * 2.1]; }
  for (var it = 0; it < 80; it++) {
    var moved = false;
    for (var i = 0; i < P.length; i++) for (var j = i + 1; j < P.length; j++) {
      var a = P[i], b = P[j], ha = head(a), hb = head(b), dx = hb[0] - ha[0], dy = hb[1] - ha[1], d = Math.sqrt(dx * dx + dy * dy), need = a.r + b.r + 4;
      if (d < need) {
        if (d < 0.01) { dx = (j % 2 ? 1 : -1); dy = 0.3; d = 1; }
        var push = (need - d) / 2 + 0.5, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true;
      }
    }
    P.forEach(function (q) { q.x = Math.min(Math.max(q.x, q.r + 2), W - q.r - 2); q.y = Math.min(Math.max(q.y, q.r * 2.1 + 2), H - 2); });
    if (!moved) break;
  }
  var under = [], out = [];
  P.forEach(function (q) {
    var dist = Math.hypot(q.x - q.ox, q.y - q.oy);
    if (dist > 6) under.push('<line x1="' + q.ox.toFixed(1) + '" y1="' + q.oy.toFixed(1) + '" x2="' + q.x.toFixed(1) + '" y2="' + q.y.toFixed(1) + '" stroke="#37474f" stroke-width="1.5"/>' +
      '<circle cx="' + q.ox.toFixed(1) + '" cy="' + q.oy.toFixed(1) + '" r="3.5" fill="#fff" stroke="#37474f" stroke-width="1.5"/>');
  });
  P.forEach(function (q) {
    var p = q.p, r = q.r, fill = q.client ? 'var(--c-accent)' : 'var(--c-teal-700)', x = q.x.toFixed(1), y = q.y.toFixed(1);
    // 先端が(x,y)に来るしずく型のピン
    var d = 'M' + x + ',' + y + 'c' + (-r * 0.2) + ',' + (-r * 0.9) + ' ' + (-r) + ',' + (-r * 1.2) + ' ' + (-r) + ',' + (-r * 2.1) + 'a' + r + ',' + r + ' 0 1,1 ' + (2 * r) + ',0c0,' + (r * 0.9) + ' ' + (-r * 0.8) + ',' + (r * 1.2) + ' ' + (-r) + ',' + (r * 2.1) + 'z';
    var cy = (q.y - r * 2.1 + r * 0.05).toFixed(1);
    var g = '<g class="pin ' + (q.client ? 'pin-client' : 'pin-fr') + '"><title>' + esc_(p.name) + '</title><path d="' + d + '" fill="' + fill + '" stroke="#fff" stroke-width="2"/>' +
      (q.client ? '<circle cx="' + x + '" cy="' + cy + '" r="5" fill="#fff"/>' : '<text x="' + x + '" y="' + (parseFloat(cy) + 6) + '" text-anchor="middle" class="pin-no">' + p.n + '</text>');
    // 自社ピンの名称(本社など)は、地図上には書かず、凡例に出す
    out.push({ client: q.client, html: g + '</g>' });
  });
  // 後ろ(下)のピンから描いて、手前のピンが隠れないようにする。御社は最前面
  out.sort(function (a, b) { return (a.client ? 1 : 0) - (b.client ? 1 : 0); });
  // 市区町村名: ピンの頭・先に置いた名前と重ならない位置を、上→下→右→左の順に探す
  var boxes = P.map(function (q) { var h = head(q); return [h[0] - q.r - 2, h[1] - q.r - 2, h[0] + q.r + 2, h[1] + q.r + q.r * 1.1 + 2]; });
  function hit(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }
  var lab = [];
  labels.forEach(function (l) {
    var w = l.name.length * 16 + 8, h = 20, best = null, bestScore = 1e9;
    [[0, -12], [0, 28], [w / 2 + 6, 6], [-w / 2 - 6, 6], [0, -34], [0, 50]].forEach(function (c) {
      var cx = Math.min(Math.max(l.x + c[0], w / 2 + 2), W - w / 2 - 2), by = Math.min(Math.max(l.y + c[1], h + 2), H - 2), box = [cx - w / 2, by - h, cx + w / 2, by + 4], sc = 0;
      boxes.forEach(function (b) { if (hit(box, b)) sc += 100; });
      if (sc === 0 && best === null) { best = { x: cx, y: by, box: box }; bestScore = 0; }
      else if (best === null || (bestScore > 0 && sc < bestScore)) { best = { x: cx, y: by, box: box }; bestScore = sc; }
    });
    boxes.push(best.box);
    lab.push('<text class="map-label" x="' + best.x.toFixed(1) + '" y="' + best.y.toFixed(1) + '" text-anchor="middle">' + esc_(l.name) + '</text>');
  });
  return svg.replace('</svg>', under.join('') + out.map(function (o) { return o.html; }).join('') + lab.join('') + '</svg>');
}

/** 都道府県の境界を取得し、(対象市の)地図SVG・隣接市・市町村数・団体コードを返す。結果はキャッシュする */
function loadGeo_(services, pref, city) {
  var cacheKey = 'geo5:' + pref + ':' + city;
  var hit = services.cacheGet(cacheKey);
  if (hit) return JSON.parse(hit);
  var geojson = services.fetchJson(GEO_URL_.replace('{code}', ('0' + prefCode_(pref)).slice(-2)));
  var P = buildPrefecture_(pref, geojson);
  var name = resolveCity_(P, city);
  var res = { city: name, isWard: !!P.munis[name].ward, code: P.munis[name].code, count: P.count, neighbors: neighborsOf_(P, name) };
  // 加盟店の隣接判定用: 区は親の市に置き換える(加盟店の市は「横浜市」のように市単位で持っているため)
  res.neighborCities = res.neighbors.map(function (n) { return P.munis[n].parent || n; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
  var m = renderMapSvg_(P, name); res.svg = m.svg; res.proj = m.proj; res.labels = m.labels;
  var z = renderMapSvg_(P, name, [name].concat(res.neighbors)); res.zsvg = z.svg; res.zproj = z.proj; res.zlabels = z.labels;
  services.cachePut(cacheKey, JSON.stringify(res));
  return res;
}

/** 同じ都道府県の複数エリアを、1枚の地図に強調表示する(会社の2エリア目以降を追加したとき)。結果はキャッシュ */
function loadGeoMulti_(services, pref, cities) {
  var key = 'geom:' + pref + ':' + cities.slice().sort().join(',');
  var hit = services.cacheGet(key);
  if (hit) return JSON.parse(hit);
  var P = buildPrefecture_(pref, services.fetchJson(GEO_URL_.replace('{code}', ('0' + prefCode_(pref)).slice(-2))));
  var names = cities.map(function (c) { return resolveCity_(P, c); }).filter(function (n, i, a) { return a.indexOf(n) === i; });
  var focus = names.slice();
  names.forEach(function (n) { neighborsOf_(P, n).forEach(function (x) { if (focus.indexOf(x) < 0) focus.push(x); }); });
  var f = renderMapSvg_(P, names), z = renderMapSvg_(P, names, focus);
  var res = { cities: names, svg: f.svg, proj: f.proj, labels: f.labels, zsvg: z.svg, zproj: z.proj, zlabels: z.labels };
  services.cachePut(key, JSON.stringify(res));
  return res;
}


/** 周辺加盟店の選定(areasheet/franchise.py の移植)。一覧は 加盟店一覧 シートから読む */

var FR_TIERS_ = ['same_city', 'adjacent', 'same_prefecture'];

/** 既定: 同一市 → 隣接市 → 同一県 の順に、最初に該当があった段階の加盟店(最大 max 社) */
function selectFranchise_(rows, pref, city, neighbors, opt) {
  opt = opt || {};
  var max = opt.all ? 1e9 : (opt.max || 3), tiers = opt.tiers || FR_TIERS_, stop = opt.all ? false : opt.stop_at_first_tier !== false;   // all: 県内の全加盟店(同じ市区→隣接→その他の順)
  tiers.forEach(function (t) { if (FR_TIERS_.indexOf(t) < 0) throw new Error('franchise.tiers が不正です: ' + t); });
  var pool = rows.filter(function (r) { return r.prefecture === pref; });
  var picked = [], used = [];
  function add(cands, tier) {
    cands.forEach(function (r) {
      if (picked.length >= max || picked.indexOf(r) >= 0) return;
      picked.push(r); r._tier = tier;
      if (used.indexOf(tier) < 0) used.push(tier);
    });
  }
  for (var i = 0; i < tiers.length; i++) {
    var tier = tiers[i], c;
    if (tier === 'same_city') {
      var wm = String(city).match(/^(.+市)(.+区)$/);   // 政令市の区を選んだとき: 住所にその区が入っている加盟店も「同じ市区」とみなす
      c = pool.filter(function (r) { return r.city === city || (wm && r.city === wm[1] && String(r.address || '').indexOf(city) >= 0); });
    }
    else if (tier === 'adjacent') {
      c = pool.filter(function (r) { return neighbors.indexOf(r.city) >= 0 && r.city !== city; })
        .sort(function (a, b) { return neighbors.indexOf(a.city) - neighbors.indexOf(b.city); });
    } else c = pool.filter(function (r) { return r.city !== city; });
    add(c, tier);
    if (picked.length && stop) break;
  }
  return { items: picked.map(function (r) {
    return { key: r.name + '@' + r.city, name: r.name, prefecture: r.prefecture, city: r.city, address: r.address || '', url: r.url || '', area: r.prefecture + ' ' + r.city, tier: r._tier };
  }), tiers_used: used };
}

// ---------- 加盟店CSVの取り込み(areasheet/franchise.py の移植) ----------
var DESIGNATED_ = { '札幌市': '北海道', '仙台市': '宮城県', 'さいたま市': '埼玉県', '千葉市': '千葉県', '横浜市': '神奈川県', '川崎市': '神奈川県', '相模原市': '神奈川県',
  '新潟市': '新潟県', '静岡市': '静岡県', '浜松市': '静岡県', '名古屋市': '愛知県', '京都市': '京都府', '大阪市': '大阪府', '堺市': '大阪府', '神戸市': '兵庫県',
  '岡山市': '岡山県', '広島市': '広島県', '北九州市': '福岡県', '福岡市': '福岡県', '熊本市': '熊本県' };

/** RFC4180のCSVを行列にする(引用符・引用符内の改行に対応) */
function parseCsv_(text) {
  var rows = [], row = [], cur = '', q = false;
  text = String(text).replace(/^﻿/, '');
  for (var i = 0; i < text.length; i++) {
    var c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/** 住所から {prefecture, city}。郡は落とし、政令市の区は市に統合する */
function splitAddress_(address) {
  var a = String(address || '').normalize('NFKC').replace(/〒?\s*\d{3}-?\d{4}/g, ' ').trim();
  var m = a.match(/^(北海道|東京都|京都府|大阪府|.{2,3}県)/), pref = '', rest;
  if (m) { pref = m[1]; rest = a.slice(m[0].length); }
  else {
    rest = a;
    Object.keys(DESIGNATED_).forEach(function (k) { if (!pref && a.indexOf(k) === 0) pref = DESIGNATED_[k]; });
  }
  rest = rest.split(/[\d\s]/)[0];
  if (!rest || !pref) return { prefecture: pref, city: '' };
  var gun = rest.indexOf('郡'), shi = rest.indexOf('市', 1);
  if (gun >= 0 && (shi < 0 || gun < shi)) {
    var m2 = rest.slice(gun + 1).match(/^[^\d\s]+?[町村]/);
    return { prefecture: pref, city: m2 ? m2[0] : '' };
  }
  if (shi >= 0) return { prefecture: pref, city: rest.slice(0, shi + 1) };
  var ku = rest.indexOf('区', 1);
  if (pref === '東京都' && ku >= 0) return { prefecture: pref, city: rest.slice(0, ku + 1) };
  var m3 = rest.match(/^[^\d\s]+?[町村]/);
  return { prefecture: pref, city: m3 ? m3[0] : '' };
}

/** 「会社名（旧：…）【屋号】《対応エリア》」から会社名・屋号・対応エリアを取り出す */
function cleanCompany_(raw) {
  raw = String(raw || '').replace(/　/g, ' ').trim();
  var shop = (raw.match(/【([^】]*)】/) || [0, ''])[1].trim(), area = (raw.match(/《([^》]*)》/) || [0, ''])[1].trim();
  var name = raw.split(/[【《]/)[0].replace(/[（(][^）)]*旧[^）)]*[）)]|＊旧[^【《\s]*|\*旧[^【《\s]*/g, '').replace(/\s+/g, ' ').trim();
  return { name: name, shop: shop, service_area: area };
}

/** 加盟店CSV(列: [顧客番号,]会社名,住所)。途中で改行された行(名称・住所の分断)は結合する */
function parseFranchiseRaw_(text) {
  var rows = parseCsv_(text).map(function (r) { return r.map(function (c) { return c.trim(); }); }).filter(function (r) { return r.some(function (c) { return c; }); });
  if (!rows.length) return [];
  var head = rows[0].map(function (h) { return h.replace(/\s/g, ''); });
  var hasNo = head.indexOf('顧客番号') >= 0, merged = [], pending = '';
  var urlCol = -1;
  head.forEach(function (h, i) { if (urlCol < 0 && ['URL', 'url', 'HP', 'ＨＰ', 'ホームページ'].indexOf(h) >= 0) urlCol = hasNo ? i - 1 : i; });
  var PREF_RE = /^(北海道|東京都|京都府|大阪府|.{2,3}県)/;
  rows.slice(1).forEach(function (r) {
    var no = '', rest = r;
    if (hasNo && r.length >= 2 && /^[A-Za-z]\d+$/.test(r[0])) { no = r[0]; rest = r.slice(1); }
    if (rest.length === 1) {
      var last = merged[merged.length - 1];
      if (last && PREF_RE.test(rest[0].normalize('NFKC')) && /^〒?\s*\d{3}-?\d{4}$/.test(last[2] || '')) last[2] = last[2] + ' ' + rest[0];
      else pending += rest[0];
      return;
    }
    var name = rest[0], addr = rest[1] || '', url = urlCol >= 0 ? (rest[urlCol] || '') : '', prev = merged[merged.length - 1];
    if (prev && (prev[1].split('【').length > prev[1].split('】').length) && name.indexOf('】') === 0 && !prev[2]) { prev[1] += name; prev[2] = addr; return; }
    if (pending) { name = pending + name; pending = ''; }
    merged.push([no, name, addr, url]);
  });
  var out = [];
  merged.forEach(function (m) {
    if (m[1].split('【').length > m[1].split('】').length && !m[2]) return;
    var c = cleanCompany_(m[1]), a = splitAddress_(m[2]);
    out.push({ name: c.name, shop: c.shop, service_area: c.service_area, customer_no: m[0], url: /^https?:\/\//.test(m[3] || '') ? m[3] : '', address: String(m[2]).normalize('NFKC').trim(), prefecture: a.prefecture, city: a.city });
  });
  return out;
}

/** 取り込み用に整形済みの一覧CSV(列: name,prefecture,city,address,url,active,shop,service_area,customer_no)を読む */
function parseFranchiseClean_(text) {
  var rows = parseCsv_(text), head = rows.shift() || [];
  return rows.filter(function (r) { return r.some(function (c) { return c; }); }).map(function (r) {
    var o = {}; head.forEach(function (h, i) { o[h.trim()] = (r[i] || '').trim(); }); return o;
  });
}

/** CSVの種類を判定して 加盟店のレコード配列を返す */
function parseFranchiseAny_(text) {
  var first = String(text).replace(/^﻿/, '').split(/\r?\n/)[0].replace(/\s/g, '');
  if (/^(会社名,|顧客番号,)/.test(first)) return { rows: parseFranchiseRaw_(text), kind: 'raw' };
  if (/^name,/.test(first)) return { rows: parseFranchiseClean_(text), kind: 'clean' };
  throw new Error('CSVの1行目は「会社名,住所」または「顧客番号,会社名,住所」にしてください。');
}

/** 加盟店一覧シートへ取り込む。名称+住所が同じ行は更新(URL・有効/停止は維持)、無ければ追加。戻り値: 追加・更新件数と、都道府県/市区町村を判定できなかった名称 */
function importFranchiseRows_(sh, recs) {
  var last = sh.getLastRow(), cur = last > 1 ? sh.getRange(2, 1, last - 1, 9).getDisplayValues() : [], index = {};
  cur.forEach(function (r, i) { index[r[0] + '|' + r[3]] = i; });
  var added = 0, updated = 0, unresolved = [];
  recs.forEach(function (r) {
    if (!r.name) return;
    if (!r.prefecture || !r.city) { unresolved.push(r.name); return; }
    var key = r.name + '|' + r.address, row = [r.name, r.prefecture, r.city, r.address, r.url || '', (r.active === '0' || r.active === '×') ? '×' : '', r.shop || '', r.service_area || '', r.customer_no || ''];
    if (index[key] !== undefined) {
      var old = cur[index[key]]; row[4] = row[4] || old[4]; row[5] = old[5];
      cur[index[key]] = row; updated++;
    } else { index[key] = cur.length; cur.push(row); added++; }
  });
  if (cur.length) sh.getRange(2, 1, cur.length, 9).setValues(cur);
  return { added: added, updated: updated, unresolved: unresolved };
}


/** 物件データから相場・中央値・分布表を集計(areasheet/listings.py の移植) */

var TSUBO_ = 3.305785;
var TYPE_ALIASES_ = {
  land: ['土地', 'land'], used_house: ['中古戸建て', '中古戸建', '中古一戸建て', 'used_house'],
  used_mansion: ['中古マンション', 'マンション', 'used_mansion'], new_house: ['新築戸建て', '新築戸建', '新築一戸建て', 'new_house']
};
var PRICE_EDGES_ = [2000, 3000, 4000, 5000, 6000, 7000, 10000];
var AREA_EDGES_ = {
  land_area_m2: [60, 70, 80, 90, 100, 110, 120, 130, 140, 150],
  building_area_m2: [60, 70, 80, 90, 100, 110, 120, 130],
  exclusive_area_m2: [40, 50, 60, 70, 80, 90, 100]
};

function medianOf_(xs) {
  var a = xs.slice().sort(function (x, y) { return x - y; }), n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}
function med_(rows, key, nd) {
  var xs = rows.map(function (r) { return r[key]; }).filter(function (v) { return v != null && !isNaN(v); });
  if (!xs.length) return null;
  return roundHalfUp_(medianOf_(xs), nd || 0);
}
function heat_(rows, areaKey) {
  var edges = AREA_EDGES_[areaKey], pe = PRICE_EDGES_;
  var pts = rows.filter(function (r) { return r[areaKey] != null; });
  if (!pts.length) return null;
  var grid = [];
  for (var i = 0; i <= edges.length; i++) { grid.push(new Array(pe.length + 1).fill(0)); }
  pts.forEach(function (r) {
    var a = r[areaKey], p = r.price_man, i = edges.length, j = pe.length;
    for (var n = 0; n < edges.length; n++) if (a <= edges[n]) { i = n; break; }
    for (var m = 0; m < pe.length; m++) if (p < pe[m]) { j = m; break; }
    grid[i][j]++;
  });
  var rl = edges.map(function (e) { return '〜' + e + '㎡'; }).concat([edges[edges.length - 1] + '㎡超']);
  var cl = ['〜' + num_(pe[0])].concat(pe.map(function (e) { return e < 10000 ? num_(e) + '〜' : '1億〜'; }));
  var mx = 0; grid.forEach(function (r) { r.forEach(function (v) { if (v > mx) mx = v; }); });
  return { rows: rl, cols: cl, grid: grid, max: mx };
}

/** rows: [{type, price_man, land_area_m2, building_area_m2, exclusive_area_m2, age_years, zone}] */
function summarizeListings_(rows) {
  var by = {};
  Object.keys(TYPE_ALIASES_).forEach(function (k) { by[k] = []; });
  rows.forEach(function (r) {
    var key = null;
    Object.keys(TYPE_ALIASES_).forEach(function (k) { if (TYPE_ALIASES_[k].indexOf(String(r.type).trim()) >= 0) key = k; });
    if (key && r.price_man != null && !isNaN(r.price_man)) by[key].push(r);
  });
  var res = {};
  Object.keys(by).forEach(function (key) {
    var rs = by[key];
    if (!rs.length) return;
    var s = { listings: rs.length, price_man: med_(rs, 'price_man') };
    if (key === 'land') {
      rs.forEach(function (r) { if (r.land_area_m2) { r.tsubo = r.price_man / (r.land_area_m2 / TSUBO_); r.per_m2 = r.price_man / r.land_area_m2; } });
      var low = rs.filter(function (r) { return r.zone && String(r.zone).indexOf('低層') >= 0; });
      var oth = rs.filter(function (r) { return r.zone && String(r.zone).indexOf('住居') >= 0 && String(r.zone).indexOf('低層') < 0; });
      s.tsubo_price_man = med_(rs, 'tsubo', 1);
      s.tsubo_price_low_rise_residential_man = med_(low, 'tsubo', 1);
      s.tsubo_price_other_residential_man = med_(oth, 'tsubo', 1);
      s.price_per_m2_man = med_(rs, 'per_m2', 1);
      s.land_area_median_m2 = med_(rs, 'land_area_m2');
    } else if (key === 'used_mansion') {
      rs.forEach(function (r) { if (r.exclusive_area_m2) r.per_m2 = r.price_man / r.exclusive_area_m2; });
      s.exclusive_area_median_m2 = med_(rs, 'exclusive_area_m2'); s.age_median_years = med_(rs, 'age_years');
      s.price_per_m2_man = med_(rs, 'per_m2', 1);
      s.heatmaps = { exclusive_area_m2: heat_(rs, 'exclusive_area_m2') };
    } else {
      s.building_area_median_m2 = med_(rs, 'building_area_m2'); s.land_area_median_m2 = med_(rs, 'land_area_m2');
      s.heatmaps = { land_area_m2: heat_(rs, 'land_area_m2'), building_area_m2: heat_(rs, 'building_area_m2') };
      if (key === 'used_house') s.age_median_years = med_(rs, 'age_years');
    }
    res[key] = s;
  });
  return res;
}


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


/** 設定(シート)→ 取得 → 集計 → モデルと取得レポート(areasheet/pipeline.py の移植) */

var PRICE_NOTES = [
  '※この情報は不動産価格を保証するものではありません。',
  '※相場価格はSUUMOでの最終掲載時の価格をもとに算出しています。',
  '※相場価格は成約価格を表すものではありません'];

function deepMerge_(base, over) {
  var out = JSON.parse(JSON.stringify(base || {}));
  Object.keys(over || {}).forEach(function (k) {
    var v = over[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = deepMerge_(out[k], v);
    else if (v !== undefined) out[k] = v;
  });
  return out;
}

function Report_() { this.items = []; }
Report_.prototype.add = function (key, label, status, method, reason) {
  this.items.push({ key: key, label: label, status: status, method: method || '', reason: reason || '' });
};
Report_.prototype.missing = function () { return this.items.filter(function (i) { return i.status === 'missing'; }); };

function empty_(v) { return v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && v !== null && !Array.isArray(v) && !Object.keys(v).length); }

function status_(rep, key, label, value, hint) {
  if (empty_(value)) rep.add(key, label, 'missing', '', '未入力。' + hint);
  else rep.add(key, label, 'input', '入力システム');
}

function src_(sec, created, rep, key) {
  var s = sec.source;
  if (!s) { rep.add(key + '.source', key + ' 出典名', 'missing', '', '出典名(source)が未設定'); s = '出典未設定'; }
  var d = sec.date;
  if (!d) { d = created; rep.add(key + '.date', key + ' 取得日', 'input', '', 'date未設定のため作成日を表示'); }
  return [s, fmtDate_(d)];
}

var KEYS_ = {
  income: ['city_avg_man', 'prefecture_avg_man', 'national_avg_man', 'rank_in_prefecture', 'municipalities_in_prefecture', 'headline', 'body', 'brackets', 'largest_bracket', 'share_sum', 'diff_vs_national_man'],
  price_trend: ['city_3y_pct', 'prefecture_3y_pct', 'yearly_pct', 'series', 'image', 'body', 'judgement_vs_prefecture'],
  land: ['tsubo_price_man', 'tsubo_price_low_rise_residential_man', 'tsubo_price_other_residential_man', 'listings', 'price_man', 'price_per_m2_man', 'land_area_median_m2', 'heatmaps', 'heatmap_image', 'table', 'stations'],
  used_house: ['price_man', 'listings', 'building_area_median_m2', 'land_area_median_m2', 'age_median_years', 'heatmaps', 'heatmap_image', 'table', 'stations'],
  used_mansion: ['price_man', 'listings', 'exclusive_area_median_m2', 'age_median_years', 'heatmaps', 'heatmap_image', 'table', 'stations'],
  new_house: ['price_man', 'listings', 'building_area_median_m2', 'land_area_median_m2', 'heatmaps', 'heatmap_image', 'table', 'stations']
};

/**
 * cfg: 会社名・商圏・inputs など(YAML設定と同じ構造)
 * services: { cacheGet, cachePut, fetchJson, estatHouseholds(areaCode) }
 * data: { franchiseRows: [], listingRows: [] }
 */
function buildModel_(cfg, services, data) {
  var rep = new Report_();
  var pref = normalizePrefecture_(cfg.prefecture), city = cfg.city, created = cfg.created;
  var inputs = cfg.inputs || {}, opts = deepMerge_({
    trend_same_threshold_pt: 1.0, compare_city_count: 5,
    franchise: { max: 3, tiers: ['same_city', 'adjacent', 'same_prefecture'], stop_at_first_tier: true }
  }, cfg.options || {});
  var now = services.now ? services.now() : new Date().toISOString();

  var geo = null;
  try {
    geo = loadGeo_(services, pref, city);
    city = geo.city;
    rep.add('area.map', '対象市区町村の地図', 'auto', GEO_SOURCE);
  } catch (e) {
    if (String(e.message).indexOf('見つかりません') >= 0) throw e;
    rep.add('area.map', '対象市区町村の地図', 'missing', '', String(e.message));
  }
  var geoCity = city, munis = geo ? geo.count : null, neighbors = geo ? geo.neighbors : [], areaCode = geo ? geo.code : '';
  city = cfg.display_city || city;   // 複数エリアを合算するときは、文章・グラフの地域名を「上田市・東御市」にする(地図・加盟店の選定は、実際の市区町村で行う)
  var selCity = geoCity;
  var frNeighbors = geo ? (geo.neighborCities || geo.neighbors) : [];   // 加盟店の市単位の隣接(区は親の市)

  var model = { meta: { company: cfg.company, prefecture: pref, city: city, geo_city: geoCity, merged: !!cfg.display_city, created: created, created_display: fmtDate_(created),
    generated_at: now, municipalities_in_prefecture: munis, area_code: areaCode, map_source: GEO_LICENSE_NOTE } };

  // --- 対象エリア ---
  var areaIn = inputs.area || {}, hh = { value: null };
  if (areaIn.households != null) {
    hh = { value: areaIn.households, source: areaIn.source || '入力値', fetched_at: String(areaIn.date || created) };
    rep.add('area.households', '世帯数', 'input', '入力システム');
  } else {
    try {
      if (!services.estatHouseholds) throw new Error('e-Stat のアプリケーションIDが未設定');
      var got = services.estatHouseholds(areaCode);
      hh = { value: got.value, source: got.source, fetched_at: got.date || now };
      rep.add('area.households', '世帯数', 'auto', got.source);
    } catch (e) {
      rep.add('area.households', '世帯数', 'missing', '', e.message + '。入力システムの「世帯数」に入力');
    }
  }
  model.area = { households: hh.value, households_source: hh.source || null,
    households_date: hh.value ? fmtDate_(String(hh.fetched_at).slice(0, 10)) : null };

  var frOver = cfg.nearby_franchise, sel;
  if (frOver && frOver.length) {
    sel = { items: frOver.map(function (r) { return { name: r.name, area: r.area || '', url: r.url || '', tier: 'override' }; }), tiers_used: ['override'] };
    rep.add('area.franchise', '周辺加盟店', 'input', '上書き');
  } else {
    var rows = data.franchiseRows || [];
    sel = selectFranchise_(rows, pref, selCity, frNeighbors, opts.franchise);
    rep.add('area.franchise', '周辺加盟店', rows.length ? 'auto' : 'missing', '加盟店一覧から選定', rows.length ? '' : '加盟店一覧が空です(入力システムの「加盟店」で追加)');
  }
  var off = cfg.franchise_off || [];   // 入力画面でチェックを外した加盟店(キー: 名称@市)
  if (off.length) sel.items = sel.items.filter(function (f) { return off.indexOf(f.key) < 0; });
  model.area.franchise = sel;
  var noHp = sel.items.filter(function (f) { return !f.url; }).map(function (f) { return f.name; });
  rep.add('area.franchise_hp', '周辺加盟店の不動産HP', noHp.length ? 'optional' : 'input', '加盟店一覧のURL',
    noHp.length ? 'HP(URL)が未登録: ' + noHp.join('、') + '。入力システムの「加盟店」で登録するとLPに表示されます' : '');

  // --- 年収 ---
  var incIn = JSON.parse(JSON.stringify(inputs.income || {}));
  if (incIn.municipalities_in_prefecture == null && munis) incIn.municipalities_in_prefecture = munis;
  var inc = incomeView_(city, pref, incIn);
  var s1 = src_(incIn, created, rep, 'income'); inc.source = s1[0]; inc.date = s1[1];
  model.income = inc;
  [['city_avg_man', '市の平均年収'], ['prefecture_avg_man', '県平均年収'], ['national_avg_man', '全国平均年収'],
   ['rank_in_prefecture', '県内順位'], ['brackets', '年収階級別の世帯構成']].forEach(function (p) {
    status_(rep, 'income.' + p[0], p[1], inc[p[0]], '入力システムの年収');
  });

  // --- 価格推移 ---
  var trendOn = !(cfg.sections && cfg.sections.price_trend === false) && normPattern_(cfg.pattern) !== 'rural';   // 価格推移を表示しない設定にできる(田舎は使わない)
  var trIn = JSON.parse(JSON.stringify(inputs.price_trend || {}));
  var tr = trendView_(city, pref, trIn, opts.trend_same_threshold_pt);
  tr.hidden = !trendOn;
  var s2 = trendOn ? src_(trIn, created, rep, 'price_trend') : ['', '']; tr.source = s2[0]; tr.date = s2[1];
  tr.ai_note = ['※以下の条件でAI査定した参考価格', '・マンション：築10年/専有面積70㎡', '・一戸建て：築10年/延床面積70㎡', '・土地：敷地面積70㎡'];
  model.price_trend = tr;
  if (trendOn) {
    [['city_3y_pct', '市の3年上昇率・下落率'], ['prefecture_3y_pct', '県の3年上昇率・下落率'], ['yearly_pct', '年ごとの内訳']].forEach(function (p) {
      status_(rep, 'price_trend.' + p[0], p[1], tr[p[0]], '入力システムの価格推移');
    });
    status_(rep, 'price_trend.chart', '価格推移グラフ', tr.series || tr.image, '価格推移グラフの画像');
  } else rep.add('price_trend', '価格推移', 'optional', '', 'LPに表示しない設定');

  // --- 物件(シートの物件データ → 手入力で上書き) ---
  var secs = cfg.sections || {}, vis = { land: secs.land !== false, used_house: secs.used_house !== false, used_mansion: secs.used_mansion !== false, new_house: secs.new_house !== false };
  model.pattern = normPattern_(cfg.pattern);
  model.lp_order = cfg.lp_order || null;   // LPのセクションの並び(入力画面で並び替え)
  var rural = model.pattern === 'rural';   // 田舎: エリア・物件数・検索ボリューム・まとめだけ(年収・価格推移・分布表などは使わない)
  model.visible = vis;   // その地域に無い物件種別は表示しない
  var visTypes = TYPES.filter(function (t) { return vis[t]; });
  var csvStats = (data.listingRows && data.listingRows.length) ? summarizeListings_(data.listingRows) : {};
  if (data.listingRows && data.listingRows.length) rep.add('listings_data', '物件データ', 'csv', '物件データ(' + data.listingRows.length + '行)');
  [['land', '土地'], ['used_house', '中古戸建て'], ['used_mansion', '中古マンション'], ['new_house', '新築戸建て']].forEach(function (p) {
    var key = p[0], label = p[1], cs = csvStats[key] || {}, secIn = inputs[key] || {};
    if (!vis[key]) { model[key] = { hidden: true, price_man: null, listings: null, source: '', date: '' }; rep.add(key, label, 'optional', '', 'LPに表示しない設定'); return; }
    var sec = deepMerge_(cs, secIn), fromCsv = !!csvStats[key];
    var source = secIn.source || inputs.listings_source || (fromCsv ? (inputs.listings_source || '自社物件データ') : null);
    var date = secIn.date || inputs.listings_date || (fromCsv ? created : null);
    var sd = src_({ source: source, date: date }, created, rep, key); sec.source = sd[0]; sec.date = sd[1];
    model[key] = sec;
    status_(rep, key + '.price_man', label + ' 売却価格相場', sec.price_man, label + 'の入力');
    if (normPattern_(cfg.pattern) === 'station') {   // 都会(路線・駅別): 物件数は路線・駅別の件数の合計
      var stn = sec.stations && sec.stations.rows && sec.stations.rows.length ? sec.stations : null, anyN = stn && stn.cells.some(function (c) { return c[0] !== null; }), stotal = anyN ? tableTotal_(stn) : null;   // 件数が1つも入っていなければ物件数は未入力
      sec.stations = stn; sec.listings = stotal;
      status_(rep, key + '.stations', label + ' 路線・駅別の物件数', anyN ? stn : null, label + 'の路線・駅別の物件数(画像を貼るか、手入力)');
    } else status_(rep, key + '.listings', label + ' 物件数', sec.listings, label + 'の入力');
    if (key !== 'land') status_(rep, key + '.heatmap', label + ' 面積×価格の分布', sec.heatmaps || sec.table || sec.heatmap_image, '分布表の画像');
  });
  var land = model.land;
  if (vis.land) {
  [['tsubo_price_man', '坪単価'], ['tsubo_price_low_rise_residential_man', '低層住居専用地域の坪単価'], ['tsubo_price_other_residential_man', 'その他の住居専用地域の坪単価']].forEach(function (p) {
    status_(rep, 'land.' + p[0], p[1], land[p[0]], '土地の入力');
  });
  var lsIn = inputs.land_summary || {};
  ['price_man', 'price_per_m2_man', 'land_area_median_m2'].forEach(function (k) { if (lsIn[k] != null) land[k] = lsIn[k]; });
  [['price_man', '土地 売却価格相場(まとめ用)'], ['price_per_m2_man', '土地 ㎡単価'], ['land_area_median_m2', '土地 土地面積(中央値)']].forEach(function (p) {
    status_(rep, 'land_summary.' + p[0], p[1], land[p[0]], '土地の入力');
  });
  var low = land.tsubo_price_low_rise_residential_man, oth = land.tsubo_price_other_residential_man, allp = land.tsubo_price_man;
  land.tsubo_note = !!(allp != null && low != null && oth != null && allp < Math.min(low, oth));
  land.compare = compare_(cfg, land, city, neighbors, rep, opts);
  } else land.compare = { items: [], suggested: [] };

  // --- キーワード ---
  var kwIn = inputs.keywords || {};
  var terms = kwIn.terms || ['土地', '中古マンション', '不動産', '中古物件'];
  var given = {};
  (kwIn.rows || []).forEach(function (r) { given[r.term] = r; });
  var rows2 = terms.map(function (t) {
    var r = given[t] || {};
    status_(rep, 'keywords.' + t, '検索ボリューム「' + city + ' ' + t + '」', r.monthly_volume, '入力システムの検索ボリューム。Google広告APIは未接続');
    return { keyword: city + '　' + t, term: t, monthly_volume: r.monthly_volume == null ? null : r.monthly_volume,
      cpc_low_yen: r.cpc_low_yen == null ? null : r.cpc_low_yen, cpc_high_yen: r.cpc_high_yen == null ? null : r.cpc_high_yen };
  });
  rows2.sort(function (a, b) { return (b.monthly_volume == null ? -1 : b.monthly_volume) - (a.monthly_volume == null ? -1 : a.monthly_volume); });
  var kwSrc = kwIn.source || (Object.keys(given).length ? 'google広告調べ' : null);
  var s3 = src_({ source: kwSrc, date: kwIn.date }, created, rep, 'keywords');
  model.keywords = { rows: rows2, source: s3[0], date: s3[1] };
  vis.search = rows2.length > 0;   // 全部外したときは、検索ボリュームのページごと表示しない

  // --- まとめ ---
  var counts = {}, prices = {};
  visTypes.forEach(function (t) { counts[t] = model[t].listings == null ? null : model[t].listings; prices[t] = model[t].price_man == null ? null : model[t].price_man; });
  var total = listingsTotal_(counts, visTypes), bu = brokerageUnit_(prices, counts, visTypes);
  var sdates = visTypes.map(function (t) { return model[t].date; });
  var uniq = sdates.filter(function (d, i) { return sdates.indexOf(d) === i; });
  var srcs = visTypes.map(function (t) { return model[t].source; }).filter(function (d, i, a) { return a.indexOf(d) === i; });
  model.totals = {
    listings_total: total, brokerage_unit_man: bu == null ? null : roundHalfUp_(bu, 2),
    brokerage_unit_display_man: bu == null ? null : roundHalfUp_(bu, 0),
    point_listings_rounded: total == null ? null : pointRounded_(total),
    point_text: total == null ? null : pointText_(total),
    source: srcs.join('・'), date: !sdates.length ? '' : uniq.length === 1 ? sdates[0] : sdates.slice().sort(function (a, b) { return new Date(a.replace(/\//g, '-')) - new Date(b.replace(/\//g, '-')); }).pop()
  };
  rep.add('totals.listings_total', '物件総数', total != null ? 'calc' : 'missing', '表示する種別の物件数の合計', total != null ? '' : '表示する種別すべての物件数が必要');
  rep.add('totals.brokerage_unit', '仲介単価', bu != null ? 'calc' : 'missing', '各種別(相場×3%+6万円)の物件数による加重平均(税抜)', bu != null ? '' : '表示する種別すべての相場と物件数が必要');

  // --- 近隣不動産会社 ---
  var comps = cfg.competitors || [];
  model.competitors = { items: comps.map(function (c) { return { name: c.name, area: c.area || city, url: c.url || '', listing_count: c.listing_count == null ? null : c.listing_count }; }),
    queries: [city + '　不動産', city + '　土地', city + '　中古'] };
  rep.add('competitors', '近隣不動産会社3社', comps.length >= 3 ? 'input' : 'missing', comps.length ? '入力システム' : '',
    comps.length >= 3 ? '' : '検索結果の自動取得は規約上行わない。入力システムの「近隣不動産会社」に3社入力(検索語: ' + model.competitors.queries.join(' / ') + ')');
  model.competitors.items.forEach(function (c) {
    rep.add('competitors.count.' + c.name, c.name + ' 掲載物件数', c.listing_count != null ? 'input' : 'optional', c.listing_count != null ? '入力システム' : '',
      c.listing_count != null ? '' : '各社サイトの構造が異なり自動取得しない。任意(サンプルも空欄)');
  });
  model.cta_url = cfg.cta_url || null;
  rep.add('hero', 'ヒーロー・結論の指標', 'calc', '入力値と計算値から生成');
  rep.add('fixed.listings_image', '加盟店様の物件情報量(画像)', 'fixed', '固定画像');
  rep.add('fixed.question', '問いかけ', 'fixed', 'サンプルから流用');

  // --- 地図のピン(商談先の住所・周辺加盟店。住所は Googleマップのジオコーダで位置を求める) ---
  var pinsOn = !(cfg.sections && cfg.sections.pins === false);   // ピンを表示しない設定にできる
  var pins = [], clientAddr = pinsOn ? String(((inputs.client || {}).address) || '').trim() : '';
  function locate_(addr, name, kind, n, expect) {
    if (!services.geocode || !pinsOn) return null;
    var g = null;
    try { g = services.geocode(addr, expect); } catch (e) { g = null; }
    var ok = g && g.lat != null;
    return { kind: kind, n: n, name: name, address: addr, lat: ok ? g.lat : null, lng: ok ? g.lng : null, source: ok ? g.source || '' : '', precise: ok ? g.precise !== false : false,
      on_map: false, why: ok ? '' : (g && g.why) || '住所から位置を特定できませんでした' };
  }
  var pinLabel = String(((inputs.client || {}).pin_label) || '').trim() || '御社';   // 地図の自社ピンの名称(本社・○○店など)
  if (clientAddr) {   // 商談先は対象エリアの外にあってもよい。住所に書かれた都道府県・市区町村で確認する(書かれていなければ対象エリアとみなして補う)
    var pl = parseAddrPlace_(clientAddr), q = clientAddr;
    if (pl.city && !pl.pref && /[町村]$/.test(pl.city) && !/郡/.test(pl.city) && clientAddr.indexOf(selCity) < 0) pl.city = null;   // 「栄町1-2-3」の町は丁目名であって市区町村ではない
    if (!pl.city) { q = (pl.pref ? '' : pref) + selCity + clientAddr; pl = { pref: pl.pref || pref, city: selCity }; }
    var cp = locate_(q, cfg.company || '御社', 'client', 0, { pref: pl.pref || null, city: pl.city }); if (cp) { cp.label = pinLabel; pins.push(cp); }
  }
  var frNoAddr = [];
  model.area.franchise.items.forEach(function (f, i) {
    f.pin_no = null;
    if (!pinsOn) return;
    if (!f.address) { frNoAddr.push(f.name); return; }
    if (i >= 40) { frNoAddr.push(f.name); return; }   // 位置検索の回数を抑えるため、ピンは先頭40社まで
    var fp = locate_(/^(北海道|東京都|大阪府|京都府|.{2,3}県)/.test(f.address) ? f.address : f.prefecture + f.address, f.name, 'fr', i + 1, { pref: f.prefecture, city: f.city });
    if (fp) { fp.key = f.key; pins.push(fp); }
  });
  // 全ピンが入る範囲で、なるべく拡大した地図(対象市+隣接市)を使う。入らなければ県全体の地図
  var located = pins.filter(function (x) { return x.lat !== null; }), mapSvg = geo ? geo.svg : null, mapProj = geo ? geo.proj : null, mapLabels = geo ? geo.labels : [];
  // 区を選んだときは、県全体では区が小さすぎるので、いつも拡大した地図を使う
  if (geo && geo.zproj && ((geo.isWard && !located.length) || (located.length && located.every(function (x) { return projectPoint_(geo.zproj, x.lat, x.lng); })))) { mapSvg = geo.zsvg; mapProj = geo.zproj; mapLabels = geo.zlabels; }
  pins.forEach(function (x) {
    if (x.lat === null || !mapProj) return;
    var xy = projectPoint_(mapProj, x.lat, x.lng);
    if (xy) { x.on_map = true; x.x = xy[0]; x.y = xy[1]; } else x.why = '地図の範囲の外です';
  });
  model.area.franchise.items.forEach(function (f, i) { f.pin_no = pins.some(function (x) { return x.kind === 'fr' && x.n === i + 1 && x.on_map; }) ? i + 1 : null; });
  var cpin = pins.filter(function (x) { return x.kind === 'client'; })[0];
  if (!pinsOn) rep.add('area.pins', '地図のピン', 'optional', '', 'LPに表示しない設定');
  else rep.add('area.pin_client', '商談先のピン', cpin ? (cpin.on_map && cpin.precise ? 'auto' : 'optional') : 'optional', cpin ? '商談先の住所 + ' + (cpin.source || '位置検索') : '',
    cpin ? (cpin.on_map ? (cpin.precise ? '' : '住所が大まかなため位置は概算です。番地まで入力してください') : '商談先の住所(' + clientAddr + ')のピンを立てられません: ' + cpin.why) : '商談先の住所が未入力のため、地図に商談先のピンを立てていません(入力すると立ちます)');
  var frFail = pins.filter(function (x) { return x.kind === 'fr' && !x.on_map; }).map(function (x) { return x.name + '(' + x.why + ')'; });
  var frRough = pins.filter(function (x) { return x.kind === 'fr' && x.on_map && !x.precise; }).map(function (x) { return x.name; });
  if (pinsOn && model.area.franchise.items.length) rep.add('area.pin_franchise', '周辺加盟店のピン', frNoAddr.length || frFail.length || frRough.length ? 'optional' : 'auto', '加盟店一覧の住所 + Googleマップ',
    (frNoAddr.length ? '住所が未登録でピンなし: ' + frNoAddr.join('、') + '。' : '') + (frFail.length ? 'ピンを立てられない: ' + frFail.join('、') + '。' : '') + (frRough.length ? '住所が大まかで位置が概算: ' + frRough.join('、') : ''));
  model.area.pins = pins.map(function (x) { return { kind: x.kind, n: x.n, key: x.key, label: x.label, name: x.name, address: x.address, lat: x.lat, lng: x.lng, source: x.source, precise: x.precise, on_map: x.on_map, why: x.why }; });
  model._mapSvg = mapSvg ? addPinsToSvg_(mapSvg, pins.filter(function (x) { return x.on_map; }), mapLabels) : null;
  Object.keys(KEYS_).forEach(function (sec) { KEYS_[sec].forEach(function (k) { if (model[sec][k] === undefined) model[sec][k] = null; }); });
  if (rural) rep.items = rep.items.filter(function (i) { return !/^(income|price_trend|competitors|land\.(tsubo|compare)|(land|used_house|used_mansion|new_house)\.heatmap)/.test(i.key); });   // 田舎で使わない項目は、未入力に数えない
  return { model: model, report: rep };
}

function compare_(cfg, land, city, neighbors, rep, opts) {
  var given = cfg.compare_cities || ((cfg.inputs || {}).land || {}).compare_cities;
  var n = opts.compare_city_count;
  var suggestion = neighbors.filter(function (x) { return /市$/.test(x); }).slice(0, Math.max(0, n - 1));
  var items = (given || []).map(function (r) { var o = Object.assign({}, r); o.highlight = (cityKey_(o.city) === cityKey_(city)); return o; });
  if (items.length && !items.some(function (r) { return r.highlight; })) {
    items.push({ city: city, tsubo_price_man: land.tsubo_price_man, listings: land.listings, highlight: true });
  }
  items.forEach(function (r) {
    if (r.highlight) {
      if (land.tsubo_price_man != null) r.tsubo_price_man = land.tsubo_price_man;
      if (land.listings != null) r.listings = land.listings;
    }
  });
  if (!items.length) {
    rep.add('land.compare', '土地 近隣・県内主要市の坪単価', 'missing', '',
      '比較市の値が未入力。人口データが未接続のため、隣接市(境界の長い順)を候補として提示: ' + suggestion.join('、') + '。入力システムの「比較市」に 市名・坪単価 を入力(5市そろっていなくても可)');
  } else {
    var bad = items.filter(function (r) { return r.tsubo_price_man == null; }).map(function (r) { return r.city; });
    rep.add('land.compare', '土地 近隣・県内主要市の坪単価', bad.length === items.length ? 'missing' : 'input', '設定値', bad.length ? '坪単価が空の市はグラフに出しません: ' + bad.join('、') : '');
  }
  return { items: items, suggested: suggestion };
}


/**
 * 会社の複数エリアを1つのLPにまとめるときの、対象エリアの部分(地図・加盟店一覧)を作る。
 * - 同じ都道府県のエリアは1枚の地図に並べて強調。都道府県が違えば、都道府県ごとに地図を並べる
 * - 加盟店は、各エリアで選んだ加盟店を重複なしでまとめて1つの一覧にし、通し番号を振る(ピンと対応)
 * - POINTの件数は、全エリアの物件総数の合計から求める
 */
function combineModels_(models, services) {
  var multi = { maps: [], pins: [], franchise: { items: [] }, pointRounded: null, mapErrors: [] };
  // 加盟店(重複なし)。位置は、そのエリアで求めたピンから引き継ぐ
  var seen = {}, items = [];
  models.forEach(function (md) {
    var pinByN = {};
    (md.area.pins || []).forEach(function (p) { if (p.kind === 'fr') pinByN[p.n] = p; });
    md.area.franchise.items.forEach(function (f, i) {
      var key = f.key || (f.name + '@' + f.city);
      if (seen[key]) return;
      seen[key] = 1;
      var p = pinByN[i + 1];
      items.push(Object.assign({}, f, { key: key, lat: p ? p.lat : null, lng: p ? p.lng : null, pin_no: null }));
    });
  });
  var clients = [];
  models.forEach(function (md) { (md.area.pins || []).forEach(function (p) { if (p.kind === 'client' && p.lat != null) clients.push({ kind: 'client', name: p.name, label: p.label, lat: p.lat, lng: p.lng, pref: md.meta.prefecture }); }); });
  // 都道府県ごとの地図
  var prefs = models.map(function (md) { return md.meta.prefecture; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
  var anyOn = {}, drawn = [];
  prefs.forEach(function (pref) {
    var cities = models.filter(function (md) { return md.meta.prefecture === pref; }).map(function (md) { return md.meta.geo_city || md.meta.city; });
    var g;
    try { g = loadGeoMulti_(services, pref, cities); } catch (e) { multi.mapErrors.push(pref + ': ' + String(e.message || e)); return; }
    var mine = clients.filter(function (c) { return c.pref === pref; }).concat(items.filter(function (f) { return f.prefecture === pref && f.lat != null; }));
    var useZoom = !!g.zproj && mine.length && mine.every(function (x) { return projectPoint_(g.zproj, x.lat, x.lng); });
    var svg = useZoom ? g.zsvg : g.svg, proj = useZoom ? g.zproj : g.proj, labs = useZoom ? g.zlabels : g.labels, put = [];
    clients.filter(function (c) { return c.pref === pref; }).forEach(function (c) {
      var xy = projectPoint_(proj, c.lat, c.lng); if (xy) put.push({ kind: 'client', n: 0, name: c.name, label: c.label, x: xy[0], y: xy[1], on_map: true });
    });
    items.forEach(function (f, i) {
      if (f.lat == null || f.prefecture !== pref) return;
      var xy = projectPoint_(proj, f.lat, f.lng);
      if (xy) { put.push({ kind: 'fr', n: i + 1, name: f.name, x: xy[0], y: xy[1], on_map: true }); anyOn[f.key] = 1; }
    });
    multi.maps.push({ pref: pref, svg: addPinsToSvg_(svg, put, labs), cities: cities });
    put.forEach(function (p) { drawn.push(p); });
  });
  items.forEach(function (f, i) { f.pin_no = anyOn[f.key] ? i + 1 : null; });
  multi.pins = drawn;
  multi.franchise.items = items;
  var tot = 0, ok = true;
  models.forEach(function (md) { if (md.totals.listings_total == null) ok = false; else tot += md.totals.listings_total; });
  multi.pointRounded = ok ? pointRounded_(tot) : null;
  return multi;
}


/** モデル → LPのHTML(areasheet/render.py + templates/index.html.j2 の移植) */

var TOC_ = [['area', '対象エリア'], ['income', '年収'], ['trend', '価格推移'], ['land', '土地'], ['used_house', '中古戸建て'],
  ['used_mansion', '中古マンション'], ['new_house', '新築戸建て'], ['counts', '物件数'], ['search', '検索ボリューム'], ['summary', 'まとめ'], ['point', 'POINT'], ['competitors', '近隣HP']];

/** 並び順の指定(order)に従って、ids を並べ替える。指定に無いものは、もとの順で後ろに付ける */
function applyOrder_(ids, order) {
  if (!order || !order.length) return ids.slice();
  var out = [];
  order.forEach(function (k) { if (ids.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k); });
  ids.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
  return out;
}

/** 目次(toc)の、動かせる項目だけを、指定の並び順に並べ替える(他の項目の位置は変えない) */
function reorderToc_(toc, order) {
  if (!order || !order.length) return toc;
  var movable = toc.filter(function (x) { return LP_MOVABLE_.indexOf(x[0]) >= 0; }), ids = applyOrder_(movable.map(function (x) { return x[0]; }), order), i = 0;
  return toc.map(function (x) { if (LP_MOVABLE_.indexOf(x[0]) < 0) return x; var id = ids[i++]; return movable.filter(function (m) { return m[0] === id; })[0]; });
}
/** h の start 以降(番号つきのセクション)を、order の順に並べ替え、番号(sec-no)と交互の背景(alt)を振り直す。並べたセクションの数を返す */
function reorderSections_(h, start, order, n0) {
  var seg = h.splice(start), idOf = function (s) { var m = String(s).match(/^<section class="[^"]*" id="([a-z_]+)"/); return m ? m[1] : ''; };
  var ids = applyOrder_(seg.map(idOf).filter(function (x) { return x; }), order), byId = {}, rest = [];
  seg.forEach(function (s) { var id = idOf(s); if (id && !byId[id]) byId[id] = s; else rest.push(s); });
  var num = n0;
  ids.forEach(function (id) {
    num++;
    var s = byId[id].replace(/(<p class="sec-no">)\d+(　)/, '$1' + ('0' + num).slice(-2) + '$2').replace(/^<section class="sec( alt)?/, '<section class="sec' + (num % 2 === 0 ? ' alt' : ''));
    h.push(s);
  });
  rest.forEach(function (s) { h.push(s); });
  return ids.length;
}

function slot_(label, keys) {
  return '<div class="slot" role="note"><b>未入力: ' + esc_(label) + '</b>入力システムで入力してください: ' +
    keys.map(function (k) { return '<code>' + esc_(k) + '</code>'; }).join(' / ') + '</div>';
}
function kpi_(value, unit, label, cls, nd) {
  var body = value != null
    ? '<span data-count="' + value + '">' + num_(value, nd) + '</span><span class="u">' + unit + '</span>'
    : '<span aria-label="未入力">—</span>';
  return '<div class="kpi ' + (cls || '') + '"><div class="kpi-num num">' + body + '</div><div class="kpi-label">' + esc_(label) + '</div></div>';
}
function srcline_(sec) { return '<p class="src">（' + esc_(sec.date) + (sec.source ? '　' + esc_(sec.source) : '') + '）</p>'; }

function heat_html_(h, title) {
  var th = h.cols.map(function (c) { return '<th scope="col">' + esc_(c) + '</th>'; }).join('');
  var body = h.rows.map(function (r, i) {
    return '<tr><th scope="row">' + esc_(r) + '</th>' + h.grid[i].map(function (v) {
      if (!v) return '<td></td>';
      var a = (0.12 + 0.55 * v / h.max).toFixed(2), col = v / h.max > 0.7 ? '#fff' : '#212121';
      return '<td style="background:rgba(0,151,167,' + a + ');color:' + col + '">' + v + '</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div class="heat-wrap"><table class="heat"><caption>' + esc_(title) + '（件数／横軸は価格・万円）</caption><thead><tr><th scope="col"></th>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

function mapLegend_(pins) {
  var on = (pins || []).filter(function (x) { return x.on_map; });
  if (!on.length) return '';
  var parts = [];
  var names = [];   // 凡例は、入力した「ピンの名称」(本社・○○店など)。未入力なら「御社」
  on.forEach(function (x) { if (x.kind === 'client') { var n = x.label === undefined || x.label === '' ? '御社' : String(x.label); if (names.indexOf(n) < 0) names.push(n); } });
  if (names.length) parts.push('<span><i class="lg lg-client" aria-hidden="true"></i>' + esc_(names.join('・')) + '</span>');
  if (on.some(function (x) { return x.kind === 'fr'; })) parts.push('<span><i class="lg lg-fr" aria-hidden="true"></i>加盟店(番号は加盟店一覧と同じ)</span>');
  return '<p class="map-legend">' + parts.join('') + '</p>';
}

/** 路線・駅別の物件数(シンプルな表: 路線の行の下に、駅と物件数の行を並べる)。標準版のLPでは出さない */
function stationBlock_(sec, label) {
  var t = sec.stations;
  if (!t || !t.rows || !t.rows.length) return '';
  var groups = [], idx = {}, total = 0;
  t.rows.forEach(function (st, i) {
    var ln = t.lines[i] || '', n = t.cells[i][0];
    if (idx[ln] === undefined) { idx[ln] = groups.length; groups.push({ line: ln, items: [], sum: 0 }); }
    var g = groups[idx[ln]]; g.items.push({ st: st, n: n }); g.sum += n || 0; total += n || 0;
  });
  var many = t.rows.length + groups.length > 22;
  return '<div class="stn-blk"><p class="sub">' + esc_(label) + 'の路線・駅別の物件数</p><div class="stn-cols' + (many ? ' many' : '') + '">' +
    groups.map(function (g) {
      var only = g.items.length === 1;   // 路線ごとに1行(駅は「○○駅〜○○駅」の区間、または1つの駅)
      return '<table class="stn"><tbody><tr class="stn-l"><th scope="col">' + esc_(g.line || 'その他') + '</th><td>' + (only ? (g.items[0].n != null ? num_(g.items[0].n) + '件' : '—') : '計 ' + num_(g.sum) + '件') + '</td></tr>' +
        (only ? (g.items[0].st ? '<tr><th scope="row" colspan="2" class="stn-range">' + esc_(g.items[0].st) + '</th></tr>' : '') : g.items.map(function (it) { return '<tr><th scope="row">' + esc_(it.st || '路線全体') + '</th><td>' + (it.n != null ? num_(it.n) + '件' : '—') + '</td></tr>'; }).join('')) + '</tbody></table>';
    }).join('') + '</div><p class="stn-all">合計 <b>' + num_(total) + '件</b></p></div>';
}

/** 面積・築年数などの中央値(入力した値を、各物件種別のセクションにも出す)。rows: [[ラベル, 値, 単位, 小数桁]] */
function medianKpis_(rows) {
  if (!rows || !rows.length) return '';
  return '<div class="grid g' + Math.min(rows.length, 3) + ' medians" style="margin-top:16px">' +
    rows.map(function (r) { return kpi_(r[1], r[2], r[0], 'flat', r[3]); }).join('') + '</div>';
}

function houseSection_(id, no, sec, label, sfx, medians) {   // no: 表示用の連番(文字列)
  var ok = sec.price_man != null && sec.listings != null;   // 相場だけ入っていても、見出しに出す(物件数は入っていれば添える)
  var h2 = sec.price_man != null ? esc_(label) + 'の相場は<span class="em">' + num_(sec.price_man) + '万円</span>' + (sec.listings != null ? '、物件数は<span class="em">' + num_(sec.listings) + '件</span>' : '') : esc_(label) + 'の価格相場・物件数';
  var s = '<section class="sec' + (Number(no) % 2 === 0 ? ' alt' : '') + '" id="' + id + '"><div class="wrap rv"><p class="sec-no">' + no + '　' + esc_(label) + (sfx || '') + '</p><h2>' + h2 + '</h2>';
  s += '<div class="grid g2" style="max-width:640px">' + kpi_(sec.price_man, '万円', '売却価格相場') + kpi_(sec.listings, '件', '物件数') + '</div>' + medianKpis_(medians);
  if (!ok) s += '<div style="margin-top:16px">' + slot_(label + 'の相場・物件数', [label + 'の相場・物件数']) + '</div>';
  s += '<div style="margin-top:28px">';
  if (sec.table) {
    s += '<div class="grid">' + heat_html_(tableToHeat_(sec.table), sec.table.caption || '面積×価格') + '</div>';
  } else if (sec.heatmap_image) {
    s += '<figure class="fig"><img class="uimg" src="' + esc_(sec.heatmap_image) + '" alt="' + esc_(label) + 'の面積と価格の分布表" loading="lazy"></figure>';
  } else if (sec.heatmaps) {
    var keys = Object.keys(sec.heatmaps).filter(function (k) { return sec.heatmaps[k]; });
    s += '<div class="grid' + (keys.length > 1 ? ' g2' : '') + '">' + keys.map(function (k) {
      return heat_html_(sec.heatmaps[k], (k === 'land_area_m2' ? '土地面積' : k === 'building_area_m2' ? '建物面積' : '専有面積') + '×価格');
    }).join('') + '</div>';
  } else {
    s += slot_('面積×価格の分布', [label + 'の分布表(画像)']);
  }
  s += '</div><ul class="notes note">' + PRICE_NOTES.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>' + srcline_(sec) + stationBlock_(sec, label) + '</div></section>';
  return s;
}

function typeCard_(title, sec, rows) {
  var s = '<div class="card tcard"><h3>' + esc_(title) + '</h3><dl><dd class="big" style="grid-column:1/-1;text-align:left">' +
    (sec.price_man != null ? num_(sec.price_man) + '<span style="font-size:.5em;font-weight:500">万円</span>' : '—') +
    '</dd><dt style="grid-column:1/-1;margin-top:-4px">売却価格相場</dt><hr>';
  rows.forEach(function (r) { s += '<dt>' + esc_(r[0]) + '</dt><dd>' + (r[1] != null ? num_(r[1]) + r[2] : '—') + '</dd>'; });
  return s + '</dl></div>';
}

/**
 * 複数エリアのとき、項目(年収・価格推移・…)ごとに、各エリアの内容を1つのセクションにまとめる。
 * cap: エリアごとに作ったセクションHTMLの配列。見出し(連番・項目名)は項目ごとに1回、各エリアの内容は市名のタグを付けて続ける
 */
function groupAreaSections_(cap, models, N) {
  var ORDER = applyOrder_(['income', 'trend', 'land', 'used_house', 'used_mansion', 'new_house', 'counts', 'search', 'summary'], models[0].lp_order), by = {};   // 並び順は、1つ目のエリアの設定
  cap.forEach(function (arr, mi) {
    arr.forEach(function (sec) {
      var m = String(sec).match(/^<section class="[^"]*" id="([a-z_]+)(?:-\d+)?"><div class="wrap rv"><p class="sec-no">([^<]*)<\/p>([\s\S]*)<\/div><\/section>$/);
      if (!m) return;
      (by[m[1]] = by[m[1]] || []).push({ mi: mi, label: m[2].replace(/^\d+　/, ''), body: m[3] });
    });
  });
  var out = [];
  ORDER.forEach(function (k) {
    var items = by[k];
    if (!items || !items.length) return;
    var no = N(), title = no + '　' + esc_(items[0].label);
    out.push('<section class="sec grouped" id="' + k + '"><div class="wrap rv"><p class="sec-no">' + title + '</p>' +
      items.map(function (it) {
        return '<div class="areablk"><p class="sec-no sec-no-p">' + title + '</p><p class="areatag">' + esc_(models[it.mi].meta.city) + '</p>' + it.body + '</div>';
      }).join('') + '</div></section>');
  });
  return out.join('');
}

/** 会社の複数エリアをまとめたLPの「対象エリア」: 地図に全エリアを強調し、世帯数はエリアごと、加盟店は1つの一覧にまとめる */
/** 加盟店が多いときの、印刷(PDF)の拡大率。名前・URLが長くて一覧が高くなるほど小さくして、対象エリアを1ページに収める。style 属性(--fz)の文字列を返す */
function frZoomStyle_(items) {
  if (!items || items.length <= 6) return '';
  var rows = Math.ceil(items.length / 3), lines = 0, i, j;
  for (i = 0; i < rows; i++) {   // 一覧の高さ(行数)の見積もり: 3列で並ぶので、行ごとに一番高いもの
    var mx = 0;
    for (j = 0; j < 3; j++) {
      var f = items[i * 3 + j]; if (!f) continue;
      var l = Math.ceil(String(f.name || '').length / 15) + 1 + (f.url ? 1 + Math.min(2, Math.ceil(String(f.url).length / 34)) : 0);   // 名前 + 住所 + (「不動産HP」+ URL)
      if (l > mx) mx = l;
    }
    lines += mx;
  }
  // 1ページ(約726px)に、見出し・地図・世帯数・凡例(約520px)+一覧(1行17.7px)が収まるように、余裕を見て拡大率を決める
  var z = Math.max(0.5, Math.min(0.76, 0.76 * 680 / (520 + 17.7 * Math.max(lines, 1))));
  return ' style="--fz:' + z.toFixed(2) + '"';
}

function areaMultiHtml_(models, multi, no) {
  multi = multi || { maps: [], pins: [], franchise: { items: [] } };
  var merged = !!multi.merged, allModels = merged ? multi.cityModels : models;   // 合算: 合計の世帯数は1つ(入力値、または各市区町村の合計)
  var names = allModels.map(function (x) { return merged ? (x.meta.geo_city || x.meta.city) : x.meta.city; }), items = multi.franchise.items, frN = items.length;
  var hhs = allModels.map(function (x) { return x.area.households; }), allHh = merged ? models[0].area.households != null : hhs.every(function (v) { return v != null; });
  var total = allHh ? (merged ? models[0].area.households : hhs.reduce(function (s, v) { return s + v; }, 0)) : null;
  var prefs = models.map(function (x) { return x.meta.prefecture; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
  var maps = multi.maps.length ? multi.maps.map(function (mp) { return mp.svg; }).join('') : slot_('地図', ['行政区域データの取得に失敗']);
  return '<section class="sec' + (frN > 6 ? ' many' : '') + '" id="area"' + frZoomStyle_(items) + '><div class="wrap rv"><p class="sec-no">' + no + '　対象エリア</p><h2>' +
    esc_(names.join('・')) + 'を商圏に、' + (total != null ? '合計<span class="em">' + num_(total) + '世帯</span>の' : '') + 'エリアを調査しました</h2>' +
    '<div class="split"><div>' + maps + mapLegend_(multi.pins) + '</div><div class="grid">' +
    (merged && !multi.hhPerCity ? kpi_(models[0].area.households, '世帯', names.join('・') + 'の世帯数(合計)', 'flat') : allModels.map(function (x) { return kpi_(x.area.households, '世帯', (merged ? (x.meta.geo_city || x.meta.city) : x.meta.city) + 'の世帯数', 'flat'); }).join('')) +
    (allHh ? '' : slot_('世帯数', ['各エリアの世帯数'])) + '</div></div>' +
    '<div class="card fr-card"><p class="sub">' + esc_(prefs.join('・')) + 'の物件王加盟店' + (frN ? '（' + frN + '社）' : '') + '</p>' +
    (frN ? '<ul class="fr fr-all">' + items.map(function (f) {
      return '<li><b>' + (f.pin_no ? '<span class="pinno">' + f.pin_no + '</span>' : '') + esc_(f.name) + '様</b><span>※' + esc_(f.area) + '</span>' + (f.url ? '<br><span class="note">不動産HP：</span><a href="' + esc_(f.url) + '" rel="noopener noreferrer" target="_blank">' + esc_(f.url) + '</a>' : '') + '</li>';
    }).join('') + '</ul>' : '<p class="empty">表示する加盟店がありません</p>') + '</div></div></section>';
}

function renderPage_(models, report, assets, styleCss, multi) {
  models = [].concat(models);
  var many = models.length > 1, model = models[0];   // 2エリア目以降は、1エリア目の下に続けて並べる
  var m = model.meta, a = model.area, t = model.totals, comp = model.competitors, tr = model.price_trend;
  var missing = report.missing().length;
  var trendOn = !tr.hidden;
  function sfx(mi) { return mi ? '-' + (mi + 1) : ''; }   // 2エリア目以降のセクションIDの接尾辞
  var cityNames = esc_(models.map(function (x) { return x.meta.city; }).join('・'));
  var prefs = models.map(function (x) { return x.meta.prefecture; }).filter(function (p, i, arr) { return arr.indexOf(p) === i; });
  var pills = prefs.map(function (p) {
    return '<span class="pill">' + esc_(p) + '　' + esc_(models.filter(function (x) { return x.meta.prefecture === p; }).map(function (x) { return x.meta.city; }).join('・')) + '</span>';
  }).join(' ');
  var rural = model.pattern === 'rural';   // 田舎: エリア・物件数・検索ボリュームだけ
  var ruralToc = [['area', '対象エリア'], ['counts', '物件数'], ['search', '検索ボリューム'], ['summary', 'まとめ'], ['point', 'POINT']];
  var toc = rural ? [['top', '表紙']].concat(ruralToc.filter(function (x) { var v = model.visible || {}; return v[x[0]] !== false; })) : many ? [['top', '表紙'], ['area', '対象エリア']].concat(TOC_.filter(function (x) {
      return ['income', 'trend', 'land', 'used_house', 'used_mansion', 'new_house', 'search', 'summary'].indexOf(x[0]) >= 0 && models.some(function (md) { var v = md.visible || {}; return v[x[0]] !== false && (x[0] !== 'trend' || !md.price_trend.hidden); });
    })).concat([['point', 'POINT'], ['competitors', '近隣HP']])
    : [['top', '表紙']].concat(TOC_.filter(function (x) { var v = model.visible || {}; return x[0] !== 'counts' && (trendOn || x[0] !== 'trend') && v[x[0]] !== false && (x[0] !== 'summary' || ['land', 'used_house', 'used_mansion', 'new_house'].some(function (k) { return v[k] !== false; })); }));
  toc = reorderToc_(toc, model.lp_order);   // 目次も、指定した並び順に
  var n = 0, N = function () { n++; return ('0' + n).slice(-2); };
  var alt = function () { return (n + 1) % 2 === 0 ? ' alt' : ''; };   // 次の連番が偶数なら薄いグレーの背景(非表示のセクションがあっても交互になる)
  var h = [];
  h.push('<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow,noarchive,noimageindex"><link rel="icon" type="image/png" href="' + ASSETS.favicon + '"><title>エリア調査シート｜' + esc_(m.company) + ' 御中｜' + cityNames + '</title>' +
    '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap">' +
    '<style>' + styleCss + '</style><script>document.documentElement.classList.add("js")</script></head><body>');
  if (missing) h.push('<div class="draft"><div class="wrap"><b>下書き</b><span>未入力の項目が' + missing + '件あります(黄色の枠)。入力システムで入力すると、このページを再読み込みするだけで反映されます。</span></div></div>');
  h.push('<nav class="nav" aria-label="ページ内移動"><div class="wrap"><img src="' + assets.logoTeal + '" alt="物件王">' +
    toc.map(function (x) { return '<a class="i" href="#' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</div></nav>');
  // hero
  h.push('<header class="hero" id="top"><div class="wrap"><div><p class="eyebrow">エリア調査シート</p><h1>' + esc_(m.company) + '<small>御中</small></h1>' +
    '<p>' + pills + '<span class="date">' + m.created_display + ' 作成</span></p></div>' +
    '<img class="king" src="' + assets.king + '" alt="物件王の王様キャラクター">' +
    '<nav class="anchors" aria-label="セクション">' + toc.filter(function (x) { return x[0] !== 'top'; }).map(function (x) { return '<a href="#' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav>' +
    (model.cta_url ? '<div><a class="btn" href="' + esc_(model.cta_url) + '">お問い合わせ・資料請求</a></div>' : '') + '</div></header><main>');
  if (many || (multi && multi.merged)) h.push(areaMultiHtml_(models, multi, N())); else {
  var frN = a.franchise.items.length;
  h.push('<section class="sec' + alt() + (frN > 6 ? ' many' : '') + '" id="area"' + frZoomStyle_(a.franchise.items) + '><div class="wrap rv"><p class="sec-no">' + N() + '　対象エリア</p><h2>' +
    (a.households != null ? esc_(m.city) + 'を商圏に、<span class="em">' + num_(a.households) + '世帯</span>のエリアを調査しました' : esc_(m.city) + 'を商圏としたエリアを調査しました') +
    '</h2><div class="split"><div>' + (model._mapSvg || slot_('地図', ['行政区域データの取得に失敗'])) + mapLegend_(a.pins) + '</div><div class="grid">' + kpi_(a.households, '世帯', '世帯数', 'flat') +
    (a.households == null ? slot_('世帯数', ['世帯数']) : '') + '</div></div>' +
    '<div class="card fr-card"><p class="sub">' + esc_(m.prefecture) + 'の物件王加盟店' + (frN ? '（' + frN + '社）' : '') + '</p>' +
    (frN ? '<ul class="fr fr-all">' + a.franchise.items.map(function (f) {
      return '<li><b>' + (f.pin_no ? '<span class="pinno">' + f.pin_no + '</span>' : '') + esc_(f.name) + '様</b><span>※' + esc_(f.area) + '</span>' + (f.url ? '<br><span class="note">不動産HP：</span><a href="' + esc_(f.url) + '" rel="noopener noreferrer" target="_blank">' + esc_(f.url) + '</a>' : '') + '</li>';
    }).join('') + '</ul>' : '<p class="empty">表示する加盟店がありません</p>') + '</div>' +
    '</div></section>');   // 世帯数の出典の行(日付・総務省統計局)はLPに出さない
  }
  var mainH = h, cap = [], n0 = n, secStart = h.length;   // 複数エリアは、エリアごとに作ってから項目ごとにまとめる
  models.forEach(function (model, mi) {
    if (many) h = [];
  var m = model.meta, a = model.area, inc = model.income, tr = model.price_trend, land = model.land, kw = model.keywords,
    t = model.totals, comp = model.competitors, uh = model.used_house, um = model.used_mansion, nh = model.new_house;
  var br = inc.brackets || [];
  var donut = (br.length && br.every(function (b) { return b.share != null; })) ? donutSvg_(br) : null;
  var haveBars = inc.city_avg_man != null && inc.prefecture_avg_man != null && inc.national_avg_man != null;
  function barsFor(w) { return hbarsSvg_([[m.city, inc.city_avg_man, true], [m.prefecture, inc.prefecture_avg_man, false], ['全国', inc.national_avg_man, false]], w); }
  var trendD = tr.series ? trendChart_(tr.series, false) : null, trendC = tr.series ? trendChart_(tr.series, true) : null;
  var items = land.compare.items.filter(function (r) { return r.tsubo_price_man != null; })
    .map(function (r, i) { return { r: r, i: i }; }).sort(function (a, b) { return (b.r.highlight ? 1 : 0) - (a.r.highlight ? 1 : 0) || a.i - b.i; }).map(function (x) { return x.r; });   // 選んだ市区町村を一番左に(オレンジ)   // 坪単価が入っている市だけ表示(空欄の行は使わない。5市そろっていなくてよい)
  var landOk = items.length > 0;
  var vols = kw.rows.map(function (r) { return r.monthly_volume; }).filter(function (v) { return v != null; });
  var kwMax = vols.length ? Math.max.apply(null, vols) : 1;
  var kwMissing = kw.rows.some(function (r) { return r.monthly_volume == null || r.cpc_low_yen == null; });
  var trendOn = !tr.hidden;

  var trendOn = !tr.hidden, ID = function (k) { return k + sfx(mi); }, SFX = '';
  // 02 income
  if (!rural) h.push('<section class="sec' + alt() + '" id="' + ID('income') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　年収' + SFX + '</p><h2>' + esc_(inc.headline || (m.city + 'の平均世帯年収')) + '</h2>' +
    (inc.body ? '<p class="lead">' + esc_(inc.body) + '</p>' : slot_('年収の説明文', ['平均年収・順位・階級別世帯数'])) +
    '<div class="split"><div class="card"><p class="sub">平均世帯年収</p>' +
    (haveBars ? '<div class="chart-d">' + barsFor(560) + '</div><div class="chart-c">' + barsFor(340) + '</div>' : slot_('平均世帯年収', ['市の平均年収', '県平均', '全国平均'])) + '</div>' +
    '<div class="card"><p class="sub">年収階級別の世帯構成比</p>' +
    (donut ? '<div class="chart-d">' + donut + '</div><div class="chart-c"><ul class="dlist">' + br.map(function (b) {
      var top = inc.largest_bracket && b.label === inc.largest_bracket.label, p = roundHalfUp_(b.share * 100, 1);
      return '<li' + (top ? ' class="top"' : '') + '><span>' + esc_(b.label) + '</span><b class="num">' + p + '%</b><i style="width:' + p + '%" aria-hidden="true"></i></li>';
    }).join('') + '</ul></div>' : slot_('年収階級別の世帯構成', ['年収階級の世帯数(5区分)または構成比'])) + '</div></div>' + srcline_(inc) + '</div></section>');
  // 03 trend
  var c3 = tr.city_3y_pct;
  if (trendOn) h.push('<section class="sec' + alt() + '" id="' + ID('trend') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　価格推移' + SFX + '</p><h2>' +
    (c3 != null ? (Math.abs(c3) < 0.005 ? '直近3年間の価格は、ほぼ横ばいです' : '直近3年間で、価格は<span class="em">' + num_(Math.abs(c3), 2) + '%' + (c3 > 0 ? '上昇' : '下落') + '</span>しています') : '直近3年間の価格推移') + '</h2>' +
    (tr.body ? '<p class="lead">' + esc_(tr.body) + '</p>' : slot_('価格推移の説明文', ['市の3年上昇率(空欄可)', '県の3年上昇率', '年ごとの内訳(3年分)'])) +
    '<div class="grid g4" style="margin-bottom:24px">' + kpi_(tr.city_3y_pct, '%', m.city + ' 3年間', 'accent', 2) + kpi_(tr.prefecture_3y_pct, '%', m.prefecture + ' 3年間', 'flat', 2) +
    (tr.yearly_pct ? '<div class="kpi flat" style="grid-column:span 2"><div style="display:flex;gap:24px;flex-wrap:wrap">' + ['初年度', '2年目', '3年目'].map(function (lab, i) {
      return '<div><div class="kpi-num num" style="font-size:1.75rem">' + num_(tr.yearly_pct[i], 2) + '<span class="u">%</span></div><div class="kpi-label" style="display:block">' + lab + '</div></div>';
    }).join('') + '</div></div>' : '') + '</div><div class="card">' +
    (trendD ? '<div class="chart-d">' + trendD + '</div><div class="chart-c">' + trendC + '</div>' :
      tr.image ? '<figure class="fig" style="border:0;padding:0"><img class="uimg" src="' + esc_(tr.image) + '" alt="' + esc_(m.city) + 'の住宅価格推移グラフ"></figure>' :
        slot_('価格推移グラフ', ['価格推移グラフ(画像)'])) +
    '<ul class="notes note" style="margin-top:14px">' + tr.ai_note.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>' + srcline_(tr) + '</div></section>');
  // 04 land
  var vis = model.visible || { land: true, used_house: true, used_mansion: true, new_house: true };
  if (vis.land && !rural) h.push('<section class="sec' + alt() + '" id="' + ID('land') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　土地' + SFX + '</p><h2>' +
    (land.tsubo_price_man != null ? esc_(m.city) + 'の土地相場は<span class="em">坪' + num_(land.tsubo_price_man) + '万円</span>' + (land.listings != null ? '、物件数は<span class="em">' + num_(land.listings) + '件</span>' : '') : esc_(m.city) + 'の土地価格相場・物件数') +
    '</h2><div class="grid g4">' + kpi_(land.tsubo_price_man, '万円/坪', '坪単価', 'accent') + kpi_(land.tsubo_price_low_rise_residential_man, '万円/坪', '低層住居専用地域相場', 'flat') +
    kpi_(land.tsubo_price_other_residential_man, '万円/坪', 'それ以外の住居専用地域', 'flat') + kpi_(land.listings, '件', '物件数', 'flat') + '</div>' +
    (land.tsubo_note ? '<p class="note" style="margin-top:12px">※「坪単価」は用途地域を問わず全物件を対象とした中央値のため、用途地域別の相場より低くなる場合があります。</p>' : '') +
    medianKpis_([['平米単価相場(中央値)', land.price_per_m2_man, '万円/㎡', 1], ['土地面積(中央値)', land.land_area_median_m2, '㎡']]) +
    ((land.tsubo_price_man == null || land.listings == null) ? '<div style="margin-top:14px">' + slot_('土地の坪単価・物件数', ['土地の坪単価・物件数']) + '</div>' : '') +
    '<div class="card" style="margin-top:24px"><p class="sub">' + esc_(m.city) + 'と近隣・県内主要市の比較（坪単価）</p>' +
    (landOk ? '<div class="chart-d">' + landBarsSvg_(items, false) + '</div><div class="chart-c">' + landBarsSvg_(items, true) + '</div>' :
      slot_('近隣・県内主要市の坪単価', ['比較市(市名,坪単価)'].concat(land.compare.suggested.length ? ['候補(隣接市): ' + land.compare.suggested.join('、')] : []))) + '</div>' + srcline_(land) + stationBlock_(land, '土地') + '</div></section>');
  var MED = {
    used_house: [['建物面積(中央値)', uh.building_area_median_m2, '㎡'], ['土地面積(中央値)', uh.land_area_median_m2, '㎡'], ['築年数(中央値)', uh.age_median_years, '年']],
    used_mansion: [['専有面積(中央値)', um.exclusive_area_median_m2, '㎡'], ['築年数(中央値)', um.age_median_years, '年']],
    new_house: [['建物面積(中央値)', nh.building_area_median_m2, '㎡'], ['土地面積(中央値)', nh.land_area_median_m2, '㎡']]
  };
  [['used_house', uh, '中古戸建て'], ['used_mansion', um, '中古マンション'], ['new_house', nh, '新築戸建て']].forEach(function (x) { if (vis[x[0]] && !rural) h.push(houseSection_(ID(x[0]), N(), x[1], x[2], SFX, MED[x[0]])); });
  // 物件数(田舎: 種別ごとの物件数と、物件総数)
  if (rural && vis.counts !== false) {
    var cntTypes = [['land', '土地', land], ['used_house', '中古戸建て', uh], ['used_mansion', '中古マンション', um], ['new_house', '新築戸建て', nh]].filter(function (x) { return vis[x[0]] !== false; });
    h.push('<section class="sec' + alt() + '" id="' + ID('counts') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　物件数' + SFX + '</p><h2>' +
      (t.listings_total != null ? esc_(m.city) + 'の物件総数は<span class="em">' + num_(t.listings_total) + '件</span>' : esc_(m.city) + 'の物件数') + '</h2>' +
      '<div class="grid g' + Math.min(Math.max(cntTypes.length, 1), 4) + '">' + cntTypes.map(function (x) { return kpi_(x[2].listings, '件', x[1] + 'の物件数', 'flat'); }).join('') + '</div>' +
      (cntTypes.some(function (x) { return x[2].listings == null; }) ? '<div style="margin-top:14px">' + slot_('物件数', cntTypes.filter(function (x) { return x[2].listings == null; }).map(function (x) { return x[1] + 'の物件数'; })) + '</div>' : '') +
      srcline_(t) + '</div></section>');
  }
  // 08 search(見出しの文章は出さない。セクション名と表だけ)
  if (vis.search !== false) h.push('<section class="sec' + alt() + '" id="' + ID('search') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　検索ボリューム' + SFX + '</p>' +
    '<div class="card"><table class="kw"><thead><tr><th scope="col">検索キーワード</th><th scope="col">月間平均検索ボリューム</th><th scope="col">予想クリック単価</th></tr></thead><tbody>' +
    kw.rows.map(function (r) {
      return '<tr><td>' + esc_(r.keyword) + '</td><td class="v num">' + (r.monthly_volume != null ? num_(r.monthly_volume) + '<span class="bar" style="width:' + roundHalfUp_(100 * r.monthly_volume / kwMax, 1) + '%" aria-hidden="true"></span>' : '<span class="note">未入力</span>') +
        '</td><td class="num">' + (r.cpc_low_yen != null && r.cpc_high_yen != null ? '￥' + num_(r.cpc_low_yen) + '～￥' + num_(r.cpc_high_yen) : '<span class="note">未入力</span>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' +
    (kwMissing ? '<div style="margin-top:14px">' + slot_('検索ボリューム・クリック単価', ['月間ボリューム・CPC下限・CPC上限']) + '</div>' : '') +
    '<p class="src">（' + esc_(kw.date) + '　' + esc_(kw.source) + '）</p></div></section>');
  // 09 summary
  if (vis.land || vis.used_house || vis.used_mansion || vis.new_house) h.push('<section class="sec' + alt() + '" id="' + ID('summary') + '"><div class="wrap rv"><p class="sec-no">' + N() + '　物件総数・売却相場まとめ' + SFX + '</p><h2>' +
    (t.listings_total != null ? '物件総数<span class="em">' + num_(t.listings_total) + '件</span>、仲介単価は約<span class="em">' + t.brokerage_unit_display_man + '万円</span>' : '物件総数・売却相場まとめ') + '</h2>' +
    '<div class="big2">' + kpi_(t.brokerage_unit_display_man, '万円', '仲介単価(約)', 'accent') + kpi_(t.listings_total, '件', '物件総数', 'accent') + '</div>' +
    (t.listings_total == null ? slot_('物件総数・仲介単価', ['4種別すべての相場と物件数(各セクションの入力)']) : '') +
    '<div class="grid tgrid" style="margin-top:16px">' +
    (vis.used_mansion ? typeCard_('マンション', um, [['専有面積（中央値）', um.exclusive_area_median_m2, '㎡'], ['築年数（中央値）', um.age_median_years, '年']]) : '') +
    (vis.land ? typeCard_('土地', land, [['平米単価相場（中央値）', land.price_per_m2_man, '万円/㎡'], ['土地面積（中央値）', land.land_area_median_m2, '㎡']]) : '') +
    (vis.new_house ? typeCard_('新築一戸建て', nh, [['建物面積（中央値）', nh.building_area_median_m2, '㎡'], ['土地面積（中央値）', nh.land_area_median_m2, '㎡']]) : '') +
    (vis.used_house ? typeCard_('中古一戸建て', uh, [['建物面積（中央値）', uh.building_area_median_m2, '㎡'], ['土地面積（中央値）', uh.land_area_median_m2, '㎡'], ['築年数（中央値）', uh.age_median_years, '年']]) : '') +
    '</div><p class="note" style="margin-top:16px">※仲介単価は加重平均で計算しております</p>' + srcline_(t) + '</div></section>');
    if (many) { cap[mi] = h; h = mainH; }
  });
  if (many) { n = n0; h.push(groupAreaSections_(cap, models, N)); }
  else if (model.lp_order && model.lp_order.length) n = n0 + reorderSections_(h, secStart, model.lp_order, n0);   // 指定した並び順に並べ替え、ページ番号を振り直す
  h.push('</main>');
  // point(複数エリアのときは、全エリアの物件総数の合計から求める)
  var pointRounded = many ? (multi && multi.pointRounded != null ? multi.pointRounded : null) : t.point_listings_rounded;
  h.push('<section class="point" id="point"><div class="wrap rv"><img src="' + assets.king + '" alt="物件王の王様キャラクター"><div><span class="tag">POINT</span>' +
    (pointRounded != null ? '<p class="t">商圏で<b class="num">約' + num_(pointRounded) + '件</b>の物件情報数を担保できれば、商圏No.1の情報量を担保するHPを作り上げることが実証される</p>' :
      '<div class="slot"><b>未入力: 物件総数</b>4種別の物件数が揃うと自動で表示されます。</div>') + '</div></div></section>');
  // competitors
  if (!rural) h.push('<section class="sec' + alt() + '" id="competitors"><div class="wrap rv comp"><p class="sec-no">' + N() + '　近隣不動産会社のHP</p><h2>近隣不動産会社のHPだと・・・</h2>' +
    (comp.items.length ? '<div class="grid g3">' + comp.items.map(function (c) {
      return '<div class="card"><p class="name">▼' + esc_(c.name) + '（' + esc_(c.area) + '）</p>' + (c.url ? '<p><a href="' + esc_(c.url) + '" rel="noopener noreferrer" target="_blank" style="word-break:break-all;font-size:.875rem">' + esc_(c.url) + '</a></p>' : '') +
        '<p class="cnt">掲載物件数：' + (c.listing_count != null ? '<b class="num">' + num_(c.listing_count) + '</b>件' : '<span class="note">未入力</span>') + '</p></div>';
    }).join('') + '</div>' + (comp.items.length < 3 ? '<div style="margin-top:14px">' + slot_('近隣不動産会社(3社)・掲載物件数', ['近隣不動産会社(名称,所在市,URL,掲載物件数)', '検索語: ' + comp.queries.join(' / ')]) + '</div>' : '') :
      slot_('近隣不動産会社3社', ['近隣不動産会社(名称,所在市,URL,掲載物件数)', '検索語: ' + comp.queries.join(' / ')])) +
    '<p class="note" style="margin-top:20px">※「' + esc_(m.city) + '　不動産・土地・中古」とそれぞれ検索し、その中から、SEO上位のものを選んでおります</p></div></section>');
  if (!rural) h.push('<section class="sec' + alt() + '" id="listings"><div class="wrap rv"><p class="sec-no">' + N() + '　弊社加盟店様の物件情報量</p><h2>弊社加盟店様の物件情報量</h2><figure class="fig"><img src="' + assets.listings + '" alt="加盟店様のホームページの物件掲載例" loading="lazy"></figure></div></section>');
  h.push('<section class="sec q" id="question"><div class="wrap rv"><img class="th" src="' + assets.thinker + '" alt="考え込む男性のイラスト"><h2>どちらのサイトが<br>エンドユーザー様にとって<br><span class="em">魅力的なサイト</span>でしょうか？</h2>' +
    (model.cta_url ? '<a class="btn" href="' + esc_(model.cta_url) + '">お問い合わせ・資料請求</a>' : '') + '<button class="btn" style="background:#fff;border:2px solid var(--c-ink)" onclick="window.print()">PDFで保存(印刷)</button></div></section>');
  h.push('<footer class="foot"><div class="wrap"><p>' + esc_(m.company) + ' 御中　' + (many ? prefs.map(function (p) { return esc_(p); }).join('・') + ' ' + cityNames : esc_(m.prefecture) + esc_(m.city)) + '　エリア調査シート（' + m.created_display + ' 作成）</p><p>' + esc_(m.map_source) + '</p><p><img src="' + assets.logoTeal + '" alt="物件王" style="height:22px;margin-top:10px"></p></div></footer>');
  h.push('<script>' + APP_JS_ + '</script></body></html>');
  return h.join('');
}

/** 生成のたびに走る品質チェック(areasheet/checks.py の移植) */
function runChecks_(model, html) {
  var res = [];
  function chk(name, ok, detail) { res.push({ name: name, ok: !!ok, detail: detail || '' }); }
  var counts = {}, prices = {};
  var vt = TYPES.filter(function (k) { return !model.visible || model.visible[k] !== false; });
  vt.forEach(function (t) { counts[t] = model[t].listings; prices[t] = model[t].price_man; });
  var t = model.totals;
  if (t.listings_total != null) {
    chk('物件総数＝種別ごとの物件数の合計', t.listings_total === vt.reduce(function (s, k) { return s + counts[k]; }, 0));
    var bu = vt.reduce(function (s, k) { return s + (prices[k] * 0.03 + 6) * counts[k]; }, 0) / t.listings_total;
    chk('仲介単価＝Σ(相場×3%+6万円)×物件数 / 物件総数(税抜)', Math.abs(bu - t.brokerage_unit_man) < 0.01, bu.toFixed(2));
  }
  var tr = model.price_trend;
  if (tr.yearly_pct && tr.city_3y_pct != null) chk('3年上昇率＝内訳の合計', Math.abs(tr.yearly_pct[0] + tr.yearly_pct[1] + tr.yearly_pct[2] - tr.city_3y_pct) <= 0.015);
  if (model.income.share_sum != null) chk('年収階級の構成比の合計＝100%(±0.5)', Math.abs(model.income.share_sum * 100 - 100) <= 0.5, (model.income.share_sum * 100).toFixed(1) + '%');
  return res;
}


/** スプレッドシート ⇔ 設定(商談先タブの項目定義・読み取り・初期設定) */

var SHEET_COMPANY_ = '会社', SHEET_AREA_ = 'エリア', SHEET_FR_ = '加盟店一覧', SHEET_SETTINGS_ = '設定';
var BRACKET_LABELS_ = ['300万未満', '300万〜500万未満', '500万〜700万未満', '700万〜1000万未満', '1000万以上'];

/**
 * 入力項目の定義。t: text|num|date|list|image。req: 必須(未入力なら状態に出る)。hidden: 自動記録(画面に出さない)
 * 出典は固定、取得日は「その区分を最後に入力した日」が自動で入る(auto.date.*)。
 */
var FIXED_SOURCES_ = {
  area: '総務省統計局 令和2年国勢調査', income: 'LIFULL HOME\'S調べ', price_trend: 'LIFULL HOME\'S調べ',
  listings: 'REINS・SUUMO調べ', keywords: 'Google広告調べ'
};
var FIELDS_ = [
  { h: 'エリア' },
  { k: 'prefecture', l: '都道府県', req: 1, d: '例: 長野県' },
  { k: 'city', l: '市区町村', req: 1, d: '例: 上田市(2021年1月時点の名称)' },
  { k: 'created', l: '作成日', t: 'date', d: '空欄なら、この商談先を追加した日' },
  { k: 'show.pins', l: 'LPの地図にピンを表示する', t: 'bool', d: 'チェックを外すと、地図に御社・周辺加盟店のピンを立てません' },
  { k: 'inputs.client.pin_label', grp: 'pins', l: 'ピンの名称', d: '地図の御社のピンの横に表示します。例: 本社 / ○○店(空欄なら「御社」)' },
  { k: 'inputs.client.address', grp: 'pins', l: '商談先の住所', d: '地図にピンを立てます。例: 長野県上田市中央1-1-1(空欄ならピンなし)' },
  { h: '対象エリア(出典: 総務省統計局 令和2年国勢調査)' },
  { k: 'inputs.area.households', l: '世帯数', t: 'num', d: '空欄なら、国勢調査(e-Stat)から自動で取得します(設定にe-StatのアプリケーションIDが必要)。入力した場合はその値を使います' },
  { k: 'fr.pick', l: '対象エリアに表示する加盟店', t: 'frpick', d: '県内の加盟店がすべて表示されます。表示しない加盟店はチェックを外してください' },
  { h: 'LPの並び順' },
  { k: 'lp.order', l: 'LPのセクションの並び順', t: 'lporder', d: '「↑」「↓」で並び替えます。LPの目次・ページ番号にも反映されます(対象エリアは最初、POINT以降は最後に固定)' },
  { h: '年収(出典: LIFULL HOME\'S調べ)' },
  { k: 'inputs.income.city_avg_man', l: '市の平均世帯年収(万円)', t: 'num', req: 1 },
  { k: 'inputs.income.prefecture_avg_man', l: '県の平均世帯年収(万円)', t: 'num', req: 1 },
  { k: 'inputs.income.national_avg_man', l: '全国の平均世帯年収(万円)', t: 'num', req: 1 },
  { k: 'inputs.income.rank_in_prefecture', l: '県内順位(位)', t: 'num', req: 1 },
  { k: 'bracket_sh.0', l: '世帯数の構成比(%): 300万未満', t: 'pct1', req: 1, d: '小数点第1位まで(例: 38.9)。5区分の合計が100%になるように' },
  { k: 'bracket_sh.1', l: '世帯数の構成比(%): 300万〜500万未満', t: 'pct1', req: 1 },
  { k: 'bracket_sh.2', l: '世帯数の構成比(%): 500万〜700万未満', t: 'pct1', req: 1 },
  { k: 'bracket_sh.3', l: '世帯数の構成比(%): 700万〜1000万未満', t: 'pct1', req: 1 },
  { k: 'bracket_sh.4', l: '世帯数の構成比(%): 1000万以上', t: 'pct1', req: 1 },
  { h: '価格推移(出典: LIFULL HOME\'S調べ)' },
  { k: 'show.price_trend', l: 'LPに価格推移を表示する', t: 'bool', d: 'チェックを外すと、LPの価格推移の部分を表示しません(下の項目は入力不要になります)' },
  { k: 'inputs.price_trend.city_3y_pct', grp: 'trend', l: '市の3年上昇率・下落率(%)', t: 'num', d: '「上昇」「下落」を選んで、数字(%)を入力します。空欄なら内訳の合計' },
  { k: 'inputs.price_trend.prefecture_3y_pct', grp: 'trend', l: '県の3年上昇率・下落率(%)', t: 'num', req: 1, d: '「上昇」「下落」を選んで、数字(%)を入力します' },
  { k: 'yearly.0', grp: 'trend', l: '内訳: 初年度(上昇・下落 %)', t: 'num', req: 1 },
  { k: 'yearly.1', grp: 'trend', l: '内訳: 2年目(上昇・下落 %)', t: 'num', req: 1 },
  { k: 'yearly.2', grp: 'trend', l: '内訳: 3年目(上昇・下落 %)', t: 'num', req: 1 },
  { k: 'inputs.price_trend.image', grp: 'trend', l: '価格推移グラフ(画像)', t: 'image', req: 1, d: 'グラフのスクリーンショットなどの画像' },
  { h: '表示する物件種別・参照元' },
  { k: 'show.land', l: '土地を表示する', t: 'bool', d: '土地・中古戸建て・中古マンション・新築戸建てのうち、その地域に無い種別はチェックを外すと、LPに表示しません(物件総数・仲介単価・POINTは、表示する種別だけで計算します)' },
  { k: 'show.used_house', l: '中古戸建てを表示する', t: 'bool' },
  { k: 'show.used_mansion', l: '中古マンションを表示する', t: 'bool' },
  { k: 'show.new_house', l: '新築戸建てを表示する', t: 'bool' },
  { k: 'suumo.pick', l: 'SUUMOの売却相場から取り込み', t: 'suumo', d: '地域名から、SUUMOの「売却価格相場」(中古マンション・土地・中古戸建ての相場・面積・築年数)を取り込みます。空欄の項目に入り、あとから直せます' },
  { k: 'src.pick', l: '物件データの参照元', t: 'srcpick', d: 'LPの出典(「REINS・SUUMO調べ」など)に表示します。チェックで選び、足りないものは追加できます' },
  { h: '土地' },
  { k: 'inputs.land.tsubo_price_man', l: '坪単価(万円/坪)', t: 'num', req: 1 },
  { k: 'inputs.land.tsubo_price_low_rise_residential_man', l: '低層住居専用地域の相場(万円/坪)', t: 'num', req: 1 },
  { k: 'inputs.land.tsubo_price_other_residential_man', l: 'それ以外の住居専用地域(万円/坪)', t: 'num', req: 1 },
  { k: 'inputs.land.listings', l: '土地の物件数(件)', t: 'num', req: 1, np: 'station' },
  { k: 'inputs.land.price_man', l: '土地の売却価格相場(万円)', t: 'num', req: 1, d: 'まとめ(P10)に表示' },
  { k: 'inputs.land.price_per_m2_man', l: '土地の平米単価(万円/㎡)', t: 'num', req: 1 },
  { k: 'inputs.land.land_area_median_m2', l: '土地面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'compare.0', l: '比較市1', t: 'list', d: '対象市と比べる市(最大5市まで。空欄の行は使いません)。対象市の値は上の坪単価が使われます。市名と坪単価を入力' },
  { k: 'compare.1', l: '比較市2', t: 'list' },
  { k: 'compare.2', l: '比較市3', t: 'list' },
  { k: 'compare.3', l: '比較市4', t: 'list' },
  { k: 'compare.4', l: '比較市5', t: 'list' },
  { k: 'inputs.land.station_image', l: '路線・駅別の物件数', t: 'stations', req: 1, pat: 'station', d: '路線ごとに、駅の区間(○○駅〜○○駅。1駅だけなら「から」だけ)と物件数を入力します。物件数は、この合計になります' },
  { h: '中古戸建て' },
  { k: 'inputs.used_house.price_man', l: '売却価格相場(万円)', t: 'num', req: 1 },
  { k: 'inputs.used_house.listings', l: '物件数(件)', t: 'num', req: 1, np: 'station' },
  { k: 'inputs.used_house.building_area_median_m2', l: '建物面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'inputs.used_house.land_area_median_m2', l: '土地面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'inputs.used_house.age_median_years', l: '築年数の中央値(年)', t: 'num', req: 1 },
  { k: 'inputs.used_house.heatmap_image', l: '面積×価格の分布表(画像)', t: 'image', req: 1 },
  { k: 'inputs.used_house.station_image', l: '路線・駅別の物件数', t: 'stations', req: 1, pat: 'station', d: '路線ごとに、駅の区間(○○駅〜○○駅。1駅だけなら「から」だけ)と物件数を入力します。物件数は、この合計になります' },
  { h: '中古マンション' },
  { k: 'inputs.used_mansion.price_man', l: '売却価格相場(万円)', t: 'num', req: 1 },
  { k: 'inputs.used_mansion.listings', l: '物件数(件)', t: 'num', req: 1, np: 'station' },
  { k: 'inputs.used_mansion.exclusive_area_median_m2', l: '専有面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'inputs.used_mansion.age_median_years', l: '築年数の中央値(年)', t: 'num', req: 1 },
  { k: 'inputs.used_mansion.heatmap_image', l: '面積×価格の分布表(画像)', t: 'image', req: 1 },
  { k: 'inputs.used_mansion.station_image', l: '路線・駅別の物件数', t: 'stations', req: 1, pat: 'station', d: '路線ごとに、駅の区間(○○駅〜○○駅。1駅だけなら「から」だけ)と物件数を入力します。物件数は、この合計になります' },
  { h: '新築戸建て' },
  { k: 'inputs.new_house.price_man', l: '売却価格相場(万円)', t: 'num', req: 1 },
  { k: 'inputs.new_house.listings', l: '物件数(件)', t: 'num', req: 1, np: 'station' },
  { k: 'inputs.new_house.building_area_median_m2', l: '建物面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'inputs.new_house.land_area_median_m2', l: '土地面積の中央値(㎡)', t: 'num', req: 1 },
  { k: 'inputs.new_house.heatmap_image', l: '面積×価格の分布表(画像)', t: 'image', req: 1 },
  { k: 'inputs.new_house.station_image', l: '路線・駅別の物件数', t: 'stations', req: 1, pat: 'station', d: '路線ごとに、駅の区間(○○駅〜○○駅。1駅だけなら「から」だけ)と物件数を入力します。物件数は、この合計になります' },
  { h: '検索ボリューム(出典: Google広告調べ)' },
  { k: 'kw.list', l: '検索キーワード', t: 'kwlist', d: '「○○市 ＿＿＿」の形で表示します。キーワードは自由に書き換え・追加・削除できます。チェックを外した行は、LPに表示しません(全部外すと、検索ボリュームのページごと表示しません)' },
  { h: '近隣不動産会社(「{市} 不動産」「{市} 土地」「{市} 中古」で検索したSEO上位3社)' },
  { k: 'comp.0', l: '近隣不動産会社1', t: 'list', req: 1 },
  { k: 'comp.1', l: '近隣不動産会社2', t: 'list', req: 1 },
  { k: 'comp.2', l: '近隣不動産会社3', t: 'list', req: 1 },
  { h: '自動記録(編集不要)' },
  { k: 'company', l: '(会社名)', hidden: 1 },
  { k: 'auto.created', l: '(自動)追加した日', hidden: 1 },
  { k: 'auto.date.area', l: '(自動)世帯数の入力日', hidden: 1 },
  { k: 'auto.date.income', l: '(自動)年収の入力日', hidden: 1 },
  { k: 'auto.date.price_trend', l: '(自動)価格推移の入力日', hidden: 1 },
  { k: 'auto.date.listings', l: '(自動)物件データの入力日', hidden: 1 },
  { k: 'auto.date.keywords', l: '(自動)検索ボリュームの入力日', hidden: 1 }
];
// 物件種別ごとの入力項目は、その種別を表示しないとき入力画面で薄くする(grp)
FIELDS_.forEach(function (f) {
  var m = f.k && f.k.match(/^inputs\.(land|used_house|used_mansion|new_house)\.|^(compare)\./);
  if (m && !f.grp) f.grp = m[2] ? 'land' : m[1];
});

/** 値を書いたとき、取得日(入力日)を更新する区分 */
function dateKeyFor_(key) {
  if (key === 'inputs.area.households') return 'auto.date.area';
  if (/^inputs\.income\.|^bracket_/.test(key)) return 'auto.date.income';
  if (/^inputs\.price_trend\.|^yearly\./.test(key)) return 'auto.date.price_trend';
  if (/^inputs\.(land|used_house|used_mansion|new_house)\.|^compare\./.test(key)) return 'auto.date.listings';
  if (/^kw\./.test(key)) return 'auto.date.keywords';
  return null;
}
function isImageKey_(key) { return /\.image$|\.heatmap_image$/.test(key) && FIELDS_.some(function (f) { return f.k === key && f.t === 'image'; }); }

/** 検索キーワードの一覧: [{ t: キーワード, on: 表示するか, v: 月間検索ボリューム, lo: CPC下限, hi: CPC上限 }]。旧形式(kw.土地 など4つの固定項目)で入力済みのものも読める */
var KW_DEFAULT_ = ['土地', '中古マンション', '不動産', '中古物件'];
function kwItem_(x) {
  x = x || {};
  var s = function (v) { return v === null || v === undefined ? '' : String(v).trim(); };
  return { t: s(x.t).slice(0, 30), on: !(x.on === false || x.on === '0' || x.on === 0), v: s(x.v), lo: s(x.lo), hi: s(x.hi) };
}
function kwListFromValues_(vals) {
  var raw = vals['kw.list'];
  if (raw !== undefined && String(raw).trim() !== '') { try { var a = JSON.parse(raw); if (Array.isArray(a)) return a.map(kwItem_); } catch (e) { /* 旧形式として読む */ } }
  return KW_DEFAULT_.map(function (t) {
    var p = splitList_(vals['kw.' + t] || '');
    return kwItem_({ t: t, on: vals['show.kw.' + t] !== '0', v: p[0], lo: p[1], hi: p[2] });
  });
}
/** LPのセクションの並び(動かせるもの)。対象エリアは最初、POINT以降は最後に固定 */
var LP_MOVABLE_ = ['income', 'trend', 'land', 'used_house', 'used_mansion', 'new_house', 'counts', 'search', 'summary'];
function lpOrderFromValues_(vals) {
  var raw = vals['lp.order'];
  if (raw === undefined || String(raw).trim() === '') return null;
  try { var a = JSON.parse(raw); if (Array.isArray(a)) return a.filter(function (x, i) { return LP_MOVABLE_.indexOf(x) >= 0 && a.indexOf(x) === i; }); } catch (e) { /* 既定の並び */ }
  return null;
}
function validateLpOrder_(value) {
  var a; try { a = JSON.parse(String(value)); } catch (e) { return '不正な値です'; }
  if (!Array.isArray(a) || a.length > LP_MOVABLE_.length) return '不正な値です';
  for (var i = 0; i < a.length; i++) if (LP_MOVABLE_.indexOf(a[i]) < 0 || a.indexOf(a[i]) !== i) return '不正な並び順です';
  return '';
}
function validateKwList_(value) {
  var a;
  try { a = JSON.parse(String(value)); } catch (e) { return '不正な値です'; }
  if (!Array.isArray(a)) return '不正な値です';
  if (a.length > 20) return '検索キーワードは20個までです';
  var seen = {};
  for (var i = 0; i < a.length; i++) {
    var it = kwItem_(a[i]);
    if (!it.t) return (i + 1) + '行目: キーワードを入力してください(不要な行は「×」で削除)';
    if (seen[it.t]) return '「' + it.t + '」が重複しています';
    seen[it.t] = 1;
    var nums = [['月間検索ボリューム', it.v], ['CPC下限', it.lo], ['CPC上限', it.hi]];
    for (var j = 0; j < nums.length; j++) if (nums[j][1] !== '' && parseNum_(nums[j][1]) === undefined) return '「' + it.t + '」の' + nums[j][0] + 'は数値で入力してください';
  }
  return '';
}

function parseNum_(s) {
  if (s === null || s === undefined) return undefined;
  s = String(s).replace(/[,，\s％%円件万㎡坪位年世帯]/g, '').replace(/[０-９．]/g, function (c) { return c === '．' ? '.' : String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
  if (s === '' || isNaN(Number(s))) return undefined;
  return Number(s);
}
function parseDate_(s) {
  if (s === null || s === undefined || String(s).trim() === '') return undefined;
  var m = String(s).trim().match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})/);
  if (!m) return undefined;
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}
function splitList_(s) { return String(s).split(/[,，]/).map(function (x) { return x.trim(); }); }

function setPath_(obj, path, val) {
  var ks = path.split('.'), o = obj;
  for (var i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
  o[ks[ks.length - 1]] = val;
}

/** 商談先タブの値(キー→表示文字列)を設定オブジェクトに変換する。純粋関数(テスト可) */
function valuesToConfig_(vals, today) {
  var cfg = { inputs: {} }, sh = [], yearly = [], series = {}, compare = [], comp = [], kw = [];
  cfg.pattern = normPattern_(vals.pattern);   // LPのパターン: 標準 / 都会(路線・駅別の物件数) / 田舎(エリア・物件数・検索ボリュームのみ)
  FIELDS_.forEach(function (f) {
    if (f.h) return;
    if (f.t === 'kwlist' || f.t === 'lporder') return;   // 検索キーワード・並び順は下でまとめて読む
    var raw = vals[f.k];
    if (raw === undefined || String(raw).trim() === '') return;
    var k = f.k, v;
    if (f.t === 'image') v = String(raw).trim(); else if (f.t === 'bool') v = String(raw).trim() !== '0'; else if (f.t === 'num' || f.t === 'pct1') v = parseNum_(raw); else if (f.t === 'date') v = parseDate_(raw); else if (f.t === 'list') v = splitList_(raw); else v = String(raw).trim();
    if (v === undefined) return;
    var m;
    if ((m = k.match(/^bracket_sh\.(\d)$/))) sh[+m[1]] = v;
    else if ((m = k.match(/^yearly\.(\d)$/))) yearly[+m[1]] = v;
    else if ((m = k.match(/^series\.(.+)$/))) series[m[1]] = m[1] === 'labels' ? v : v.map(parseNum_);
    else if ((m = k.match(/^compare\.(\d)$/))) { if (v[0]) compare.push({ city: v[0], tsubo_price_man: parseNum_(v[1]), listings: parseNum_(v[2]) }); }
    else if ((m = k.match(/^comp\.(\d)$/))) { if (v[0]) comp.push({ name: v[0], area: v[1] || undefined, url: v[2] || undefined, listing_count: parseNum_(v[3]) }); }
    else if ((m = k.match(/^show\.(.+)$/))) { cfg.sections = cfg.sections || {}; cfg.sections[m[1]] = v; }   // 価格推移・ピン・物件種別の表示/非表示
    else if (k.indexOf('auto.') === 0) { /* 下で処理 */ }
    else setPath_(cfg, k, v);
  });
  var auto = function (k) { var x = vals[k]; return x ? parseDate_(x) : undefined; };
  cfg.created = cfg.created || auto('auto.created') || today;
  cfg.inputs.area = cfg.inputs.area || {}; cfg.inputs.income = cfg.inputs.income || {}; cfg.inputs.price_trend = cfg.inputs.price_trend || {};
  cfg.inputs.keywords = cfg.inputs.keywords || {};
  cfg.inputs.area.source = FIXED_SOURCES_.area; cfg.inputs.area.date = auto('auto.date.area');
  cfg.inputs.income.source = FIXED_SOURCES_.income; cfg.inputs.income.date = auto('auto.date.income');
  cfg.inputs.price_trend.source = FIXED_SOURCES_.price_trend; cfg.inputs.price_trend.date = auto('auto.date.price_trend');
  cfg.inputs.keywords.source = FIXED_SOURCES_.keywords; cfg.inputs.keywords.date = auto('auto.date.keywords');
  cfg.inputs.listings_source = FIXED_SOURCES_.listings; cfg.inputs.listings_date = auto('auto.date.listings');
  var any = false, brackets = [];
  for (var i = 0; i < 5; i++) {
    var b = { label: BRACKET_LABELS_[i] };
    if (sh[i] !== undefined) { b.share = sh[i] / 100; any = true; }
    brackets.push(b);
  }
  if (any) { cfg.inputs.income = cfg.inputs.income || {}; cfg.inputs.income.brackets = brackets; }
  if (yearly.length === 3 && yearly.every(function (x) { return x !== undefined; })) { cfg.inputs.price_trend = cfg.inputs.price_trend || {}; cfg.inputs.price_trend.yearly_pct = yearly; }
  // series: 画面からは入力しない(互換用)
  if (series.labels && Object.keys(series).length > 1) { cfg.inputs.price_trend = cfg.inputs.price_trend || {}; cfg.inputs.price_trend.series = series; }
  if (compare.length) { cfg.inputs.land = cfg.inputs.land || {}; cfg.inputs.land.compare_cities = compare; }
  cfg.lp_order = lpOrderFromValues_(vals);
  var kl = kwListFromValues_(vals).filter(function (x) { return x.on && x.t; });   // 表示する検索キーワード(チェックを外したものは出さない)
  cfg.inputs.keywords = cfg.inputs.keywords || {};
  cfg.inputs.keywords.terms = kl.map(function (x) { return x.t; });
  cfg.inputs.keywords.rows = kl.map(function (x) { return { term: x.t, monthly_volume: parseNum_(x.v), cpc_low_yen: parseNum_(x.lo), cpc_high_yen: parseNum_(x.hi) }; });
  if (comp.length) cfg.competitors = comp;
  return cfg;
}

/** 加盟店一覧シートの行 → 選定用のレコード(有効なものだけ) */
function franchiseRowsFrom_(values) {
  return values.filter(function (r) { return String(r[0]).trim() && !/^(×|停止|0|無効)$/.test(String(r[5]).trim()); })
    .map(function (r) { return { name: String(r[0]).trim(), prefecture: String(r[1]).trim(), city: String(r[2]).trim(), address: String(r[3]).trim(), url: String(r[4]).trim() }; });
}

/** 入力システム用: 複数項目をカンマで束ねる欄の列見出し */
function colsFor_(key) {
  if (/^compare\./.test(key)) return ['市名', '坪単価(万円/坪)'];
  if (/^comp\./.test(key)) return ['名称', '所在市', 'URL', '掲載物件数(任意)'];
  if (/^kw\./.test(key)) return ['月間検索ボリューム', 'CPC下限(円)', 'CPC上限(円)'];
  return null;
}

/** 項目が1つも無くなった見出しは出さない */
function pruneHeaders_(meta) { return meta.filter(function (x, i) { return !x.h || (meta[i + 1] && !meta[i + 1].h); }); }

/** LPのパターン: 'standard'(標準) / 'station'(都会: 路線・駅別の物件数) / 'rural'(田舎: エリア・物件数・検索ボリュームだけ) */
function normPattern_(p) { p = String(p || ''); return p === 'station' || p === 'urban' ? 'station' : p === 'rural' ? 'rural' : 'standard'; }
/** 田舎のパターンで入力しない項目(年収・価格推移・坪単価・分布表・比較・近隣不動産会社)。物件数・相場・面積・築年数(まとめのページで使う)・表示する物件種別・検索キーワードなどは入力する */
function ruralHidden_(f) {
  var k = f.k || '';
  if (/^(inputs\.income\.|bracket_sh\.|inputs\.price_trend\.|yearly\.|show\.price_trend|compare\.|comp\.)/.test(k)) return true;
  if (/^inputs\.land\.tsubo_/.test(k) || /\.(heatmap_image|station_image)$/.test(k)) return true;
  return false;
}

/** クライアントに渡す項目定義 */
function fieldsMeta_(pattern) {
  var out = [];
  FIELDS_.forEach(function (f) {
    if (f.hidden) return;
    if ((f.pat && f.pat !== pattern) || (f.np && f.np === pattern)) return;   // 都会(路線・駅)版にだけある項目 / 標準・田舎版にだけある項目
    if (pattern === 'rural' && !f.h && ruralHidden_(f)) return;
    if (f.h) { if (f.h !== '自動記録(編集不要)') out.push({ h: f.h.replace(/\{市\}/g, '○○市') }); return; }
    out.push({ k: f.k, l: f.l.replace('{市}', '○○市'), t: f.t || 'text', req: f.req ? 1 : 0, d: f.d || '', cols: colsFor_(f.k), grp: f.grp || '' });
  });
  return pruneHeaders_(out);
}

/** 値の検証。問題があればメッセージ、なければ '' */
function validateValue_(key, value) {
  var f = null;
  FIELDS_.forEach(function (x) { if (x.k === key) f = x; });
  if (!f || f.hidden) return '不明な項目です';
  if (f.t === 'image') return '画像はアップロードで登録してください';
  if ((f.t === 'kwlist' || f.t === 'lporder') && String(value).trim() === '') return '';   // 空は「既定に戻す」(保存値を消す)
  if (f.t === 'kwlist') return validateKwList_(value);
  if (f.t === 'lporder') return validateLpOrder_(value);
  value = String(value);
  if (value.length > 600) return '長すぎます(600文字まで)';
  if (value.trim() === '') return '';
  if (key === 'prefecture') { try { normalizePrefecture_(value); } catch (e) { return e.message; } return ''; }
  if (f.t === 'bool') return (value === '0' || value === '1') ? '' : '不正な値です';
  if (f.t === 'pct1') { var pv = parseNum_(value); return (pv === undefined || pv < 0 || pv > 100) ? '0〜100の数値(%)で入力してください' : ''; }
  if (f.t === 'num' && parseNum_(value) === undefined) return '数値で入力してください';
  if (f.t === 'date' && parseDate_(value) === undefined) return '日付は 2026-01-19 の形で入力してください';
  if (f.t === 'list' && colsFor_(key)) {
    var parts = splitList_(value);
    var numCols = /^compare\./.test(key) ? [1] : /^comp\./.test(key) ? [3] : [0, 1, 2];
    for (var i = 0; i < numCols.length; i++) {
      var v = parts[numCols[i]];
      if (v !== undefined && v !== '' && parseNum_(v) === undefined) return colsFor_(key)[numCols[i]] + 'は数値で入力してください';
    }
  }
  return '';
}


/**
 * 保存層: スプレッドシートを「データベース」として使う。商談ごとにタブは増やさない。
 *   会社シート   : 会社ID | 会社名 | 作成日
 *   エリアシート : エリアID(=LPのID) | 会社ID | 会社名 | 都道府県 | 市区町村 | 作成日 | 更新日時 | 未入力件数 | データ(JSON)
 * 1社に複数のエリアを持てる。エリアごとにLPのURLが1つ。
 */

function sheetOrThrow_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('「初期設定」が済んでいません。スプレッドシートのメニューから初期設定を実行してください。');
  return sh;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function nowIso_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', "yyyy-MM-dd'T'HH:mm:ss"); }

// ---------- 会社 ----------
function listCompanies_() {
  var sh = sheetOrThrow_(SHEET_COMPANY_), out = [];
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues().forEach(function (r, i) {
    if (String(r[0]).trim()) out.push({ row: i + 2, id: String(r[0]).trim(), name: r[1], created: r[2] });
  });
  return out;
}
function companyById_(id) {
  var found = null;
  listCompanies_().forEach(function (c) { if (c.id === id) found = c; });
  return found;
}
/** 1エリアの入力データ(JSON)の上限(文字数)。スプレッドシートの1セルは5万文字までなので、GAS版は4.5万。Railway版は保存先(PostgreSQL)が大きいので、起動時に引き上げる */
var AREA_JSON_MAX_ = 45000;
function createCompany_(name) {
  name = String(name || '').trim();
  if (!name) throw new Error('会社名を入力してください。');
  if (name.length > 100) throw new Error('会社名が長すぎます。');
  var sh = sheetOrThrow_(SHEET_COMPANY_), id = newId_();
  sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, 1, 3).setValues([[id, name, todayIso_()]]);
  return id;
}
function renameCompany_(id, name) {
  name = String(name || '').trim();
  if (!name || name.length > 100) throw new Error('会社名を入力してください(100文字まで)。');
  var c = companyById_(id);
  if (!c) throw new Error('会社が見つかりません。');
  sheetOrThrow_(SHEET_COMPANY_).getRange(c.row, 2).setValue(name);
  var sh = sheetOrThrow_(SHEET_AREA_);
  listAreas_().forEach(function (a) { if (a.companyId === id) sh.getRange(a.row, 3).setValue(name); });
  syncIndex_(rebuildIndex_);
}

// ---------- エリア ----------
function listAreas_() {
  var sh = sheetOrThrow_(SHEET_AREA_), out = [];
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 10).getDisplayValues().forEach(function (r, i) {
    if (String(r[0]).trim()) out.push({ row: i + 2, id: String(r[0]).trim(), companyId: String(r[1]).trim(), company: r[2], pref: r[3], city: r[4], created: r[5], updated: r[6], missing: r[7] === '' ? null : Number(r[7]), createdBy: r[9] });
  });
  return out;
}
function areaById_(id) {
  id = String(id || '').trim();
  if (!/^[A-Za-z0-9]{8,40}$/.test(id)) return null;
  var found = null;
  listAreas_().forEach(function (a) { if (a.id === id) found = a; });
  if (!found) return null;
  var raw = sheetOrThrow_(SHEET_AREA_).getRange(found.row, 9).getValue();
  try { found.values = raw ? JSON.parse(raw) : {}; } catch (e) { found.values = {}; }
  return found;
}
function omitKey_(o, k) { var r = Object.assign({}, o); delete r[k]; return r; }

function createArea_(companyId, pref, city, initialValues) {
  var c = companyById_(companyId);
  if (!c) throw new Error('会社が見つかりません。');
  pref = normalizePrefecture_(pref); city = String(city || '').trim();
  if (!city) throw new Error('市区町村を入力してください。');
  var id = newId_(), values = Object.assign({}, initialValues ? omitKey_(initialValues, '_missing') : {}, { prefecture: pref, city: city, 'auto.created': todayIso_() }), sh = sheetOrThrow_(SHEET_AREA_);
  var json = JSON.stringify(values);
  if (json.length > AREA_JSON_MAX_) throw new Error('入力データが大きすぎます(' + json.length + '文字。上限 ' + AREA_JSON_MAX_ + '文字)。分布表の列を減らすなど、データを小さくしてください。');
  sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, 1, 10).setValues([[id, c.id, c.name, pref, city, todayIso_(), nowIso_(), initialValues && initialValues._missing != null ? initialValues._missing : '', json, currentEmail_()]]);
  syncIndex_(function () { upsertIndexRow_(id); });
  return id;
}
/** 値(JSON)を書き込む。都道府県・市区町村は一覧用の列にも写す。排他制御つき */
function writeAreaValues_(areaId, mutate) {
  return withLock_(function () {
    var a = areaById_(areaId);
    if (!a) throw new Error('エリアが見つかりません。');
    var res = mutate(a.values);
    var json = JSON.stringify(a.values);
    if (json.length > AREA_JSON_MAX_) throw new Error('入力データが大きすぎます(' + json.length + '文字。上限 ' + AREA_JSON_MAX_ + '文字)。分布表の列を減らすなど、データを小さくしてください。');
    var sh = sheetOrThrow_(SHEET_AREA_);
    sh.getRange(a.row, 4, 1, 2).setValues([[a.values.prefecture || a.pref, a.values.city || a.city]]);
    sh.getRange(a.row, 7).setValue(nowIso_());
    sh.getRange(a.row, 9).setValue(json);
    syncIndex_(function () { upsertIndexRow_(areaId); });
    return res;
  });
}
function setAreaMissing_(areaId, n) {
  var a = areaById_(areaId);
  if (a) { sheetOrThrow_(SHEET_AREA_).getRange(a.row, 8).setValue(n); syncIndex_(function () { upsertIndexRow_(areaId); }); }
}
function trashImage_(ref) {
  var m = String(ref || '').match(/^drive:([A-Za-z0-9_-]+)$/);
  if (m) { try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) { /* 既に無ければ何もしない */ } }
}
function trashAreaImages_(values) {
  FIELDS_.forEach(function (f) { if (f.t === 'image' && values[f.k]) trashImage_(values[f.k]); });
}
function deleteArea_(areaId) {
  withLock_(function () {
    var a = areaById_(areaId);
    if (!a) throw new Error('エリアが見つかりません。');
    trashAreaImages_(a.values);
    sheetOrThrow_(SHEET_AREA_).deleteRow(a.row);
    syncIndex_(function () { removeIndexRow_(areaId); });
  });
}
function deleteCompany_(companyId) {
  withLock_(function () {
    var c = companyById_(companyId);
    if (!c) throw new Error('会社が見つかりません。');
    listAreas_().filter(function (a) { return a.companyId === companyId; }).map(function (a) { return a.id; }).forEach(function (id) {
      var a = areaById_(id);
      if (a) { trashAreaImages_(a.values); sheetOrThrow_(SHEET_AREA_).deleteRow(a.row); }
    });
    sheetOrThrow_(SHEET_COMPANY_).deleteRow(companyById_(companyId).row);
    syncIndex_(rebuildIndex_);
  });
}
function rotateAreaId_(areaId) {
  return withLock_(function () {
    var a = areaById_(areaId);
    if (!a) throw new Error('エリアが見つかりません。');
    var nid = newId_();
    sheetOrThrow_(SHEET_AREA_).getRange(a.row, 1).setValue(nid);
    syncIndex_(rebuildIndex_);
    return nid;
  });
}


// ---------- 商談先一覧シート(自動で記載・更新される見やすい一覧) ----------
var SHEET_INDEX_ = '商談先一覧';
var INDEX_HEAD_ = ['会社名', '都道府県', '市区町村', 'LPのURL', '状態', '作成日', '更新日時', '作成者', 'エリアID'];

/** 一覧の更新で失敗しても、本体の保存・作成は止めない */
function syncIndex_(fn) { try { fn(); } catch (e) { console.error('商談先一覧の更新に失敗: ' + (e && e.message || e)); } }

function indexSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(SHEET_INDEX_);
  if (!sh) {
    sh = ss.insertSheet(SHEET_INDEX_);
    sh.getRange(1, 1, 1, INDEX_HEAD_.length).setValues([INDEX_HEAD_]).setFontWeight('bold').setBackground('#E0F2F4');
    sh.setFrozenRows(1);
    [220, 90, 120, 480, 100, 100, 160, 200, 150].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
    sh.getRange('A1').setNote('入力システムで会社・エリアを作ると、自動でここに記載されます(状態・更新日時も自動で更新)。直接編集しても反映されません。');
    rebuildIndex_();
  }
  return sh;
}
function statusLabel_(a) { return a.missing === null ? '入力中' : a.missing === 0 ? '入力完了' : '未入力 ' + a.missing + '件'; }
function indexRowFor_(a, st, all) {
  var base = st.url || st.urlAuto;
  return [a.company, a.pref, a.city, base ? base + '?id=' + primaryAreaId_(a, all) : '', statusLabel_(a), a.created, a.updated.replace('T', ' '), a.createdBy || '', a.id];
}
function rebuildIndex_() {
  var all = listAreas_(), sh = indexSheet_(), st = readSettings_(), areas = all.slice().sort(function (x, y) { return x.company === y.company ? (x.created < y.created ? -1 : 1) : (x.company < y.company ? -1 : 1); });
  var last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, INDEX_HEAD_.length).clearContent();
  if (areas.length) sh.getRange(2, 1, areas.length, INDEX_HEAD_.length).setValues(areas.map(function (a) { return indexRowFor_(a, st, all); }));
}
function indexRowOf_(sh, areaId) {
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var ids = sh.getRange(2, INDEX_HEAD_.length, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]).trim() === areaId) return i + 2;
  return -1;
}
function upsertIndexRow_(areaId) {
  var sh = indexSheet_(), a = null;
  listAreas_().forEach(function (x) { if (x.id === areaId) a = x; });
  if (!a) return;
  var row = indexRowOf_(sh, areaId), vals = indexRowFor_(a, readSettings_());
  if (row < 0) row = Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(row, 1, 1, INDEX_HEAD_.length).setValues([vals]);
}
function removeIndexRow_(areaId) {
  var sh = indexSheet_(), row = indexRowOf_(sh, areaId);
  if (row > 0) sh.deleteRow(row);
}

// ---------- 会社の複製 ----------
function copyImage_(ref, name) {
  var m = String(ref || '').match(/^drive:([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  try { return 'drive:' + DriveApp.getFileById(m[1]).makeCopy(name, imageFolder_()).getId(); } catch (e) { return null; }
}

/** 会社を、エリア(入力内容・画像つき)ごと複製する。複製後は別の会社として、独立に編集できる */
function duplicateCompany_(companyId, newName) {
  var src = companyById_(companyId);
  if (!src) throw new Error('複製元の会社が見つかりません。');
  newName = String(newName || '').trim() || (src.name + '（コピー）');
  var areas = listAreas_().filter(function (a) { return a.companyId === companyId; });
  var newId = createCompany_(newName), ids = [];
  areas.forEach(function (a) {
    var full = areaById_(a.id), values = JSON.parse(JSON.stringify(full.values));
    FIELDS_.forEach(function (f) {
      if (f.t === 'image' && values[f.k]) { var c = copyImage_(values[f.k], a.id + '_copy_' + f.k.replace(/[^A-Za-z0-9_]/g, '_')); if (c) values[f.k] = c; else delete values[f.k]; }
    });
    values._missing = a.missing;
    ids.push(createArea_(newId, full.values.prefecture || a.pref, full.values.city || a.city, values));
  });
  return { companyId: newId, areaIds: ids };
}


/** 分布表の画像 → AI(Claude API)で読み取り → 内容そのままの表に作り直す */

var AI_MODEL_ = 'claude-opus-5-5';
var TREND_KEY_ = 'inputs.price_trend.image';
var STATION_KEYS_ = ['inputs.land.station_image', 'inputs.used_house.station_image', 'inputs.used_mansion.station_image', 'inputs.new_house.station_image'];
var TABLE_KEYS_ = [TREND_KEY_, 'inputs.used_house.heatmap_image', 'inputs.used_mansion.heatmap_image', 'inputs.new_house.heatmap_image'].concat(STATION_KEYS_);
function isTableKey_(key) { return TABLE_KEYS_.indexOf(key) >= 0; }
function isStationKey_(key) { return STATION_KEYS_.indexOf(key) >= 0; }
function tableValueKey_(key) { return 'tbl.' + key; }

function aiKey_() { return String(PropertiesService.getScriptProperties().getProperty('ANTHROPIC_KEY') || '').trim(); }

/** 表データの検証と整形(純粋関数)。不正ならエラーを投げる */
function normalizeTable_(t, allowNeg) {
  if (!t || typeof t !== 'object') throw new Error('表のデータがありません。');
  var cols = (t.cols || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim().slice(0, 30); });
  var rows = (t.rows || []).map(function (x) { return String(x === null || x === undefined ? '' : x).trim().slice(0, 30); });
  if (!cols.length || !rows.length) throw new Error('表の列と行が空です。');
  if (cols.length > 60 || rows.length > 40) throw new Error('表が大きすぎます(60列・40行まで)。');
  var cells = rows.map(function (r, i) {
    var line = (t.cells && t.cells[i]) || [];
    return cols.map(function (c, j) {
      var v = line[j];
      if (v === null || v === undefined || String(v).trim() === '') return null;
      var n = parseNum_(v);
      if (n === undefined || (n < 0 && !allowNeg)) throw new Error('表の数値が正しくありません(' + (i + 1) + '行目・' + (j + 1) + '列目)。');
      return n;
    });
  });
  var out = { caption: String(t.caption || '').trim().slice(0, 60), cols: cols, rows: rows, cells: cells };
  if (allowNeg) { out.type = t.type === 'bar' ? 'bar' : 'line'; out.unit = String(t.unit || '').trim().slice(0, 10); }   // 価格推移グラフ: 折れ線/棒と単位
  return out;
}

/** 路線・駅別の物件数(純粋関数): { caption, cols:['物件数'], lines:[路線名], rows:[駅名], cells:[[件数]] }。路線名・駅名のどちらかと件数がある行だけ残す */
function normalizeStationTable_(t) {
  if (!t || typeof t !== 'object') throw new Error('表のデータがありません。');
  var rows = t.rows || [], lines = t.lines || [], cells = t.cells || [], out = { caption: String(t.caption || '').trim().slice(0, 60), cols: ['物件数'], lines: [], rows: [], cells: [] };
  if (rows.length > 150) throw new Error('行が多すぎます(150行まで)。');
  rows.forEach(function (st, i) {
    var line = String(lines[i] === null || lines[i] === undefined ? '' : lines[i]).trim().slice(0, 30), name = String(st === null || st === undefined ? '' : st).trim().replace(/[~～]/g, '〜').slice(0, 60);
    var raw = (cells[i] || [])[0], blank = raw === null || raw === undefined || String(raw).trim() === '';
    if (!line && !name && blank) return;   // 空の行は無視
    if (!line && !name) throw new Error('路線名か駅名を入力してください(' + (i + 1) + '行目)。');
    var n = blank ? null : parseNum_(raw);
    if (n === undefined || (n !== null && (n < 0 || n !== Math.floor(n)))) throw new Error('物件数は0以上の整数で入力してください(' + (i + 1) + '行目)。');
    out.lines.push(line); out.rows.push(name); out.cells.push([n]);
  });
  return out;
}

function stnId_(line, st) { return (line || '') + '\u0001' + st; }
/**
 * 路線・駅を、他の物件種別の表にも反映する(件数は種別ごとなので、反映しない。入力済みの件数は残す)。
 * - 保存した表の路線・駅が、他の表に無ければ、件数を空にして追加する(並びは保存した表に合わせる)
 * - 他の表にだけある行は、件数が入っていれば残し(末尾)、件数が空なら消す(保存した表と同じ路線・駅にそろえる)。消す前の表は「ひとつ前に戻す」で戻せる
 * values を書き換え、{ キー: 表 } を返す。表示しない種別(show.*=0)は対象外
 */
function syncStationTables_(values, srcKey, src) {
  var out = {};
  STATION_KEYS_.forEach(function (k) {
    if (k === srcKey) return;
    if (values['show.' + k.split('.')[1]] === '0') return;
    var cur = savedTable_(values, k), have = {}, used = {}, lines = [], rows = [], cells = [];
    if (cur) cur.rows.forEach(function (r, i) { have[stnId_(cur.lines[i], r)] = cur.cells[i][0]; });
    src.rows.forEach(function (r, i) {
      var id = stnId_(src.lines[i], r);
      lines.push(src.lines[i] || ''); rows.push(r); cells.push([have[id] === undefined ? null : have[id]]); used[id] = 1;
    });
    if (cur) cur.rows.forEach(function (r, i) { if (!used[stnId_(cur.lines[i], r)] && cur.cells[i][0] !== null) { lines.push(cur.lines[i] || ''); rows.push(r); cells.push([cur.cells[i][0]]); } });
    var t = { caption: cur ? cur.caption : '', cols: ['物件数'], lines: lines, rows: rows, cells: cells };
    putStationTable_(values, k, t); out[k] = t;
  });
  return out;
}

/** 路線・駅の表を保存する。書き換える前の表は1つ前の版として残す(「ひとつ前に戻す」用) */
function putStationTable_(values, key, t) {
  var old = values[tableValueKey_(key)], nw = JSON.stringify({ caption: t.caption, cols: t.cols, lines: t.lines, rows: t.rows, cells: t.cells });
  if (old && old !== nw && old.length < 2500) values['tblprev.' + key] = old;   // 1つ前の版は小さい表だけ残す(入力データの大きさの上限に近づけないため)
  values[tableValueKey_(key)] = nw;
}

/** 表 → 描画用(heat_html_ の入力) */
function tableToHeat_(t) {
  var max = 0;
  t.cells.forEach(function (r) { r.forEach(function (v) { if (v > max) max = v; }); });
  return { cols: t.cols, rows: t.rows, grid: t.cells.map(function (r) { return r.map(function (v) { return v || 0; }); }), max: max || 1 };
}
function tableTotal_(t) { var s = 0; t.cells.forEach(function (r) { r.forEach(function (v) { s += v || 0; }); }); return s; }

var TREND_PROMPT_ = [
  'この画像は、不動産の価格推移の折れ線グラフです。グラフの内容を読み取って表にしてください。',
  '- cols に横軸の時点ラベル(年月など)を左から順に、rows に線(系列)の名前(凡例や線の脇の表記。マンション・戸建て・土地など)を書きます。',
  '- cells は、各系列の各時点の値です。グラフに数値が書かれていればその値を、無ければ縦軸の目盛りから読み取った値にします。',
  '- 線が途切れていて値が読めない時点は null にします。読み取りが概算になる場合は、warnings に日本語で書いてください。',
  '- グラフが折れ線なら type は "line"、棒グラフなら "bar" にします。縦軸の単位(万円、%、指数など)が分かれば unit に書きます(不明なら空文字)。',
  '- 縦軸の指数の基準などの補足が画像にあれば caption に書き写します(無ければ空文字)。',
  '次のJSONだけを返してください(説明文やコードブロックは付けない)。',
  '{"type":"line","unit":"","caption":"","cols":["時点",...],"rows":["系列名",...],"cells":[[数値またはnull,...],...],"warnings":["..."]}',
  'cells は rows と同じ行数、cols と同じ列数にしてください。'
].join('\n');

var TABLE_PROMPT_ = [
  'この画像は、不動産の「面積×価格」の分布表(ヒートマップ)です。表の内容を、一切変えずに正確に読み取ってください。',
  '- 行見出し(面積の区分など)、列見出し(価格の区分など)、各セルの数値を、画像に書かれているとおり書き写します。',
  '- 色の濃さではなく、セルに書かれている数字を読み取ります。数字が書かれていない空欄のセルは null にします。',
  '- 読み取れない・自信がない数値は推測せず null にし、warnings にその位置を日本語で書きます。',
  '- caption には、表のタイトルや単位の説明が画像にあれば書き写します(無ければ空文字)。',
  '次のJSONだけを返してください(説明文やコードブロックは付けない)。',
  '{"caption":"","cols":["列見出し",...],"rows":["行見出し",...],"cells":[[数値またはnull,...],...],"warnings":["..."]}',
  'cells は rows と同じ行数、cols と同じ列数にしてください。'
].join('\n');

function extractJson_(text) {
  var a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('AIの返答から表を読み取れませんでした。');
  return JSON.parse(text.slice(a, b + 1));
}

/** Claude API で画像を読み取る。fetch は UrlFetchApp.fetch 互換(テスト用に差し替え可) */
function aiReadTable_(base64, mediaType, key, fetch, kind) {
  if (!key) throw new Error('AIのAPIキーが未設定です。「設定」で入力してください。');
  var body = {
    model: AI_MODEL_, max_tokens: 8000, output_config: { effort: 'low' },
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
      { type: 'text', text: kind === 'trend' ? TREND_PROMPT_ : TABLE_PROMPT_ }] }]
  };
  var res = fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, payload: JSON.stringify(body)
  });
  var code = res.getResponseCode(), txt = res.getContentText();
  if (code === 401 || code === 403) throw new Error('AIのAPIキーが正しくないか、権限がありません(' + code + ')。');
  if (code === 429) throw new Error('AIの利用制限に達しました。少し待ってからやり直してください。');
  if (code !== 200) { var m = ''; try { m = JSON.parse(txt).error.message; } catch (e) { m = txt.slice(0, 200); } throw new Error('AIの呼び出しに失敗しました(' + code + '): ' + m); }
  var r = JSON.parse(txt);
  if (r.stop_reason === 'refusal') throw new Error('AIがこの画像の読み取りを行えませんでした。手入力してください。');
  if (r.stop_reason === 'max_tokens') throw new Error('表が大きすぎて読み取りきれませんでした。');
  var text = (r.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  var raw = extractJson_(text);
  var t = normalizeTable_(raw, kind === 'trend');
  t.warnings = (raw.warnings || []).map(String).slice(0, 10);
  return t;
}

function savedTable_(values, key) {
  var s = values[tableValueKey_(key)];
  if (!s) return null;
  try { return isStationKey_(key) ? normalizeStationTable_(JSON.parse(s)) : normalizeTable_(JSON.parse(s), key === TREND_KEY_); } catch (e) { return null; }
}

/** 保存済みの画像をAIで読み取る。save=true なら表として自動保存(貼り付け時)。false は候補を返すだけ */
function api_readTable(areaId, key, save) {
  requireUser_();
  if (!isTableKey_(key) || isStationKey_(key)) throw new Error('この項目は表に作り直せません(路線・駅別の物件数は手入力です)。');
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  var ref = String(a.values[key] || '').match(/^drive:([A-Za-z0-9_-]+)$/);
  if (!ref) throw new Error('先に画像を登録してください。');
  var blob = DriveApp.getFileById(ref[1]).getBlob();
  var t = aiReadTable_(Utilities.base64Encode(blob.getBytes()), blob.getContentType(), aiKey_(), function (u, o) { return UrlFetchApp.fetch(u, o); }, key === TREND_KEY_ ? 'trend' : 'table');
  t.total = tableTotal_(t);
  if (save) {   // 貼り付けたら自動で表にして保存する(あとから画面で直せる)
    writeAreaValues_(areaId, function (values) {
      if (values[key] !== a.values[key]) throw new Error('画像が差し替えられました。もう一度やり直してください。');
      values[tableValueKey_(key)] = JSON.stringify(t);
      var dk = dateKeyFor_(key); if (dk) values[dk] = todayStr_();
    });
  }
  return t;
}

function api_saveTable(areaId, key, table) {
  requireUser_();
  if (!isTableKey_(key)) throw new Error('この項目は表に作り直せません。');
  var t = isStationKey_(key) ? normalizeStationTable_(table) : normalizeTable_(table, key === TREND_KEY_);
  if (isStationKey_(key)) t.lines.forEach(function (ln, i) { if (!ln) throw new Error('路線名を入力してください(' + (i + 1) + '行目: ' + (t.rows[i] || '') + ')。不要な行は「×」で削除するか、「路線名が空の行を削除」を押してください。'); });
  var synced = {};
  writeAreaValues_(areaId, function (values) {
    var dk = dateKeyFor_(key); if (dk) values[dk] = todayStr_();
    if (isStationKey_(key)) { putStationTable_(values, key, t); synced = syncStationTables_(values, key, t); }   // 路線・駅は他の種別にも反映
    else values[tableValueKey_(key)] = JSON.stringify(t);
  });
  return { ok: true, total: tableTotal_(t), table: t, synced: synced };
}

/** 他の物件種別の表にある路線・駅を、この表に取り込む(いまの行と件数は残し、無い行を件数を空で足す) */
function api_stationFromOthers(areaId, key) {
  requireUser_();
  if (!isStationKey_(key)) throw new Error('この項目は路線・駅の表ではありません。');
  var res = null;
  writeAreaValues_(areaId, function (values) {
    var cur = savedTable_(values, key) || { caption: '', cols: ['物件数'], lines: [], rows: [], cells: [] }, add = 0, seen = {};
    cur.rows.forEach(function (r, i) { seen[stnId_(cur.lines[i], r)] = 1; });
    STATION_KEYS_.forEach(function (k) {
      var o = k === key ? null : savedTable_(values, k);
      if (o) o.rows.forEach(function (r, i) { var id = stnId_(o.lines[i], r); if (!seen[id]) { seen[id] = 1; cur.lines.push(o.lines[i] || ''); cur.rows.push(r); cur.cells.push([null]); add++; } });
    });
    if (!add) throw new Error('取り込める路線・駅が、他の物件種別にありません。');
    putStationTable_(values, key, cur); res = { table: cur, added: add, total: tableTotal_(cur) };
  });
  return res;
}

/** 路線名が空の行(路線・駅の表に混ざった余分な行)を、このエリアの全種別の表から削除する */
function api_stationCleanup(areaId) {
  requireUser_();
  var removed = 0, tables = {};
  writeAreaValues_(areaId, function (values) {
    STATION_KEYS_.forEach(function (k) {
      var t = savedTable_(values, k);
      if (!t) return;
      var lines = [], rows = [], cells = [];
      t.rows.forEach(function (r, i) { if (t.lines[i]) { lines.push(t.lines[i]); rows.push(r); cells.push(t.cells[i]); } else removed++; });
      if (rows.length === t.rows.length) { tables[k] = t; return; }
      var nt = { caption: t.caption, cols: ['物件数'], lines: lines, rows: rows, cells: cells };
      if (rows.length) putStationTable_(values, k, nt); else { values['tblprev.' + k] = values[tableValueKey_(k)]; delete values[tableValueKey_(k)]; nt = null; }
      tables[k] = nt;
    });
  });
  return { removed: removed, tables: tables };
}

/** 路線・駅の表を、ひとつ前の版に戻す(いまの表は入れ替わりで「ひとつ前」になる) */
function api_stationUndo(areaId, key) {
  requireUser_();
  if (!isStationKey_(key)) throw new Error('この項目は路線・駅の表ではありません。');
  var res = null;
  writeAreaValues_(areaId, function (values) {
    var prev = values['tblprev.' + key];
    if (!prev) throw new Error('戻せる内容がありません。');
    var now = values[tableValueKey_(key)];
    values[tableValueKey_(key)] = prev;
    if (now && now.length < 2500) values['tblprev.' + key] = now; else delete values['tblprev.' + key];
    var t = savedTable_(values, key); res = { table: t, total: t ? tableTotal_(t) : 0 };
  });
  return res;
}

function api_deleteTable(areaId, key) {
  requireUser_();
  if (!isTableKey_(key)) throw new Error('この項目は表に作り直せません。');
  writeAreaValues_(areaId, function (values) { delete values[tableValueKey_(key)]; });
  return { ok: true };
}

/** 設定画面: APIキーの保存(空なら削除)。キーはスクリプトのプロパティに保存し、画面や共有には出さない */
function api_ai_set(key) {
  requireUser_();
  key = String(key || '').trim();
  var p = PropertiesService.getScriptProperties();
  if (!key) { p.deleteProperty('ANTHROPIC_KEY'); return { set: false }; }
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key)) throw new Error('APIキーの形式が正しくありません(sk-ant- で始まる文字列)。');
  p.setProperty('ANTHROPIC_KEY', key);
  return { set: true };
}

/** 価格推移の表(行=系列、列=時点) → 描画用の系列データ */
function trendTableToSeries_(t) {
  var s = { labels: t.cols.slice(), type: t.type || 'line', unit: t.unit || '' };
  t.rows.forEach(function (name, i) { if (name) s[name] = t.cells[i].slice(); });
  return s;
}


/** SUUMO「不動産売却」の地域ページ(売却価格相場)から、中古マンション・土地・中古戸建ての相場を取り込む */

var SUUMO_BASE_ = 'https://suumo.jp/baikyaku/';
var SUUMO_PREF_SLUG_ = { '北海道': 'hokkaido', '青森県': 'aomori', '岩手県': 'iwate', '宮城県': 'miyagi', '秋田県': 'akita', '山形県': 'yamagata', '福島県': 'fukushima',
  '茨城県': 'ibaraki', '栃木県': 'tochigi', '群馬県': 'gunma', '埼玉県': 'saitama', '千葉県': 'chiba', '東京都': 'tokyo', '神奈川県': 'kanagawa',
  '新潟県': 'niigata', '富山県': 'toyama', '石川県': 'ishikawa', '福井県': 'fukui', '山梨県': 'yamanashi', '長野県': 'nagano', '岐阜県': 'gifu',
  '静岡県': 'shizuoka', '愛知県': 'aichi', '三重県': 'mie', '滋賀県': 'shiga', '京都府': 'kyoto', '大阪府': 'osaka', '兵庫県': 'hyogo', '奈良県': 'nara',
  '和歌山県': 'wakayama', '鳥取県': 'tottori', '島根県': 'shimane', '岡山県': 'okayama', '広島県': 'hiroshima', '山口県': 'yamaguchi', '徳島県': 'tokushima',
  '香川県': 'kagawa', '愛媛県': 'ehime', '高知県': 'kochi', '福岡県': 'fukuoka', '佐賀県': 'saga', '長崎県': 'nagasaki', '熊本県': 'kumamoto',
  '大分県': 'oita', '宮崎県': 'miyazaki', '鹿児島県': 'kagoshima', '沖縄県': 'okinawa' };

/** 取り込み先の入力項目。page の「どの種別の」「どの数値」を「どの入力項目」に入れるか */
var SUUMO_MAP_ = [
  { sec: 'mansion', label: 'マンション売却価格相場', key: 'inputs.used_mansion.price_man', name: '中古マンション 売却価格相場' },
  { sec: 'mansion', label: '専有面積', key: 'inputs.used_mansion.exclusive_area_median_m2', name: '中古マンション 専有面積(中央値)' },
  { sec: 'mansion', label: '築年数', key: 'inputs.used_mansion.age_median_years', name: '中古マンション 築年数(中央値)' },
  { sec: 'land', label: '土地売却価格相場', key: 'inputs.land.price_man', name: '土地 売却価格相場' },
  { sec: 'land', label: '平米単価相場', key: 'inputs.land.price_per_m2_man', name: '土地 平米単価' },
  { sec: 'land', label: '土地面積', key: 'inputs.land.land_area_median_m2', name: '土地 土地面積(中央値)' },
  { sec: 'house', label: '一戸建て売却価格相場', key: 'inputs.used_house.price_man', name: '中古戸建て 売却価格相場' },
  { sec: 'house', label: '建物面積', key: 'inputs.used_house.building_area_median_m2', name: '中古戸建て 建物面積(中央値)' },
  { sec: 'house', label: '土地面積', key: 'inputs.used_house.land_area_median_m2', name: '中古戸建て 土地面積(中央値)' },
  { sec: 'house', label: '築年数', key: 'inputs.used_house.age_median_years', name: '中古戸建て 築年数(中央値)' }
];
var SUUMO_SEC_MARK_ = { mansion: 'KrBaikyakuSobaMedian01_01', house: 'KrBaikyakuSobaMedian01_02', land: 'KrBaikyakuSobaMedian01_03' };

function suumoText_(s) { return String(s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }
function suumoNum_(s) {
  var t = String(s).replace(/[,，\s]/g, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;   // 「-」など(データ不足)は取り込まない
}

/** 売却価格相場の部分を読み取る。戻り値: { mansion: {ラベル: 数値|null}, land: {...}, house: {...} } (ブロックが無い種別は null) */
function parseSuumoMarket_(html) {
  var out = {};
  Object.keys(SUUMO_SEC_MARK_).forEach(function (sec) {
    var mark = SUUMO_SEC_MARK_[sec], a = html.indexOf(mark + ' Start'), b = html.indexOf(mark + ' End');
    if (a < 0 || b < a) { out[sec] = null; return; }
    var block = html.slice(a, b), vals = {};
    block.split('marketprice-item').slice(1).forEach(function (it) {
      var h = it.match(/marketprice_inner-header[^>]*>([\s\S]*?)<\/div>/), v = it.match(/marketprice_inner-emphasis[^>]*>([\s\S]*?)<\/span>/);
      if (h) vals[suumoText_(h[1])] = v ? suumoNum_(suumoText_(v[1])) : null;
    });
    out[sec] = vals;
  });
  return out;
}

/** 地域一覧のリンク: [{ name, url }] (/baikyaku/<県>/sa_…|sc_…/top/) */
function parseSuumoLinks_(html, slug) {
  var re = new RegExp('<a [^>]*href="(?:https://suumo\\.jp)?(/baikyaku/' + slug + '/s[a-z]_[a-z0-9]+/top/)"[^>]*>([\\s\\S]*?)</a>', 'g'), out = [], m, seen = {};
  while ((m = re.exec(html))) {
    var name = suumoText_(m[2]), k = name + '|' + m[1];
    if (name && !seen[k]) { seen[k] = 1; out.push({ name: name, url: 'https://suumo.jp' + m[1] }); }
  }
  return out;
}

/** 地域名に合うリンクを選ぶ。完全一致を優先。「愛知郡東郷町」のように郡名つきなら、末尾が地域名のものも許す */
function suumoFind_(links, city) {
  var c = cityKey_(city), exact = links.filter(function (l) { return l.name === c; });
  if (exact.length) return exact[0];
  var gun = links.filter(function (l) { return l.name.length > c.length && l.name.slice(-c.length) === c && /郡/.test(l.name); });
  return gun.length === 1 ? gun[0] : null;
}

function suumoFetchText_(url, fetch) {
  var r = fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { 'Accept-Language': 'ja', 'User-Agent': 'Mozilla/5.0 (compatible; AreaSheet/1.0)' } });
  var code = r.getResponseCode();
  if (code !== 200) throw new Error('SUUMOのページを取得できませんでした(' + code + '): ' + url);
  return r.getContentText();
}

/** 地域名からSUUMOの売却相場を取得。fetch は UrlFetchApp.fetch 互換、cache は { get(key), put(key, str) } (省略可) */
function suumoLookup_(pref, city, fetch, cache) {
  var slug = SUUMO_PREF_SLUG_[pref];
  if (!slug) throw new Error('「' + pref + '」のSUUMOのページが分かりません。');
  var prefUrl = SUUMO_BASE_ + slug + '/', links = null, ck = 'suumo:links:' + slug;
  if (cache) { var hit = cache.get(ck); if (hit) links = JSON.parse(hit); }
  if (!links) {
    links = parseSuumoLinks_(suumoFetchText_(prefUrl, fetch), slug);
    if (cache && links.length) cache.put(ck, JSON.stringify(links));
  }
  if (!links.length) throw new Error('SUUMOの「' + pref + '」のページから地域の一覧を読み取れませんでした(ページの作りが変わった可能性があります): ' + prefUrl);
  var hitLink = suumoFind_(links, city);
  var wd = String(city).match(/^(.+市)(.+区)$/);
  if (!hitLink && wd) {   // 政令指定都市の区は、市のページ(例: 名古屋市)の中にリンクがある
    var parent = suumoFind_(links, wd[1]);
    if (parent) hitLink = suumoFind_(parseSuumoLinks_(suumoFetchText_(parent.url, fetch), slug), city);
  }
  if (!hitLink) throw new Error('SUUMOの「' + pref + '」のページに「' + city + '」が見つかりません(SUUMOでは市区町村・区ごとのページです)。');
  var market = parseSuumoMarket_(suumoFetchText_(hitLink.url, fetch)), values = {}, got = [], missing = [];
  if (!market.mansion && !market.land && !market.house) throw new Error('SUUMOのページから「売却価格相場」を読み取れませんでした(ページの作りが変わった可能性があります): ' + hitLink.url);
  SUUMO_MAP_.forEach(function (m) {
    var v = market[m.sec] ? market[m.sec][m.label] : null;
    if (v === null || v === undefined) missing.push(m.name); else { values[m.key] = v; got.push(m.name); }
  });
  // 坪単価は、取り込んだ㎡単価からの換算(1坪=3.305785㎡)。土地の相場がある地域だけ
  if (values['inputs.land.price_per_m2_man'] !== undefined) { values['inputs.land.tsubo_price_man'] = Math.round(values['inputs.land.price_per_m2_man'] * 3.305785 * 10) / 10; got.push('土地 坪単価(㎡単価からの換算)'); }
  return { url: hitLink.url, name: hitLink.name, values: values, got: got, missing: missing };
}

/**
 * 入力画面: 地域名からSUUMOの売却相場を取り込む。
 * - 空欄の項目に入れる。前回の自動入力のままの項目は、最新の値に更新する。手で直した項目は変えない
 * - 取り込んだ項目と元のURL・日付は auto.suumo に記録する
 */
function api_suumo_fetch(areaId) {
  requireUser_();
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  var pref = a.values.prefecture || a.pref, city = a.values.city || a.city, res;
  try {
    res = suumoLookup_(pref, city, function (u, o) { return UrlFetchApp.fetch(u, o); }, { get: cacheGet_, put: cachePut_ });
  } catch (e) {
    writeAreaValues_(areaId, function (values) { values['auto.suumo'] = JSON.stringify({ error: String(e.message || e), at: todayStr_() }); });
    return { ok: false, message: String(e.message || e) };
  }
  var filled = 0, kept = [];
  writeAreaValues_(areaId, function (values) {
    var prev = {};
    try { prev = (JSON.parse(values['auto.suumo'] || '{}').filled) || {}; } catch (e) { prev = {}; }
    var now = {};
    Object.keys(res.values).forEach(function (k) {
      var cur = values[k];
      if (cur === undefined || String(cur).trim() === '' || (prev[k] !== undefined && String(cur) === String(prev[k]))) { values[k] = String(res.values[k]); now[k] = res.values[k]; filled++; }
      else kept.push(k);
    });
    values['auto.suumo'] = JSON.stringify({ url: res.url, name: res.name, at: todayStr_(), filled: now });
    values['auto.date.listings'] = todayStr_();
  });
  return { ok: true, url: res.url, filled: filled, got: res.got, missing: res.missing, kept: kept.length };
}


// ---------- データの移行(旧システム → 新システム) ----------
// 旧システムの「設定」→「データを書き出す」で作ったファイルを、新システムの「設定」→「データを取り込む」で読み込む。
// 会社・エリアは、同じIDがなければ追加(既にあるものは変えない)。加盟店一覧は取り込んだ内容に置き換える。
var MIG_COLS_ = {}; MIG_COLS_[SHEET_COMPANY_] = 3; MIG_COLS_[SHEET_AREA_] = 10; MIG_COLS_[SHEET_FR_] = 9;

function migRows_(name) {
  var sh = ss_().getSheetByName(name), n = MIG_COLS_[name];
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, n).getDisplayValues().filter(function (r) { return String(r[0]).trim() || String(r[1]).trim(); });
}

function api_export_all() {
  requireUser_();
  var out = { format: 'area-sheet-export', version: 1, at: nowIso_(), sheets: {}, files: {}, settings: {}, props: {} };
  [SHEET_COMPANY_, SHEET_AREA_, SHEET_FR_].forEach(function (n) { out.sheets[n] = migRows_(n); });
  var st = ss_().getSheetByName(SHEET_SETTINGS_);
  if (st) { var v = st.getRange(1, 2, 5, 1).getDisplayValues().map(function (r) { return r[0]; }); out.settings = { estat: v[1], max: v[2], threshold: v[3] }; }
  out.props.SRC_EXTRA = PropertiesService.getScriptProperties().getProperty('SRC_EXTRA') || '';
  var seen = {}, missing = [];
  out.sheets[SHEET_AREA_].forEach(function (r) {
    (String(r[8]).match(/drive:[A-Za-z0-9_-]+/g) || []).forEach(function (ref) {
      var id = ref.slice(6);
      if (seen[id]) return; seen[id] = 1;
      try { var b = DriveApp.getFileById(id).getBlob(); out.files[id] = { mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) }; }
      catch (e) { missing.push(id); }
    });
  });
  out.missingFiles = missing;
  return out;
}

function api_import_all(data) {
  requireUser_();
  if (!data || data.format !== 'area-sheet-export' || !data.sheets) throw new Error('書き出したファイルではありません。旧システムの「設定」→「データを書き出す」で作ったファイルを選んでください。');
  var res = { companies: 0, areas: 0, franchises: 0, images: 0, skipped: 0 }, idMap = {};
  Object.keys(data.files || {}).forEach(function (oldId) {   // 画像: 新しい保存先に作り直し、参照のIDを付け替える
    var f = data.files[oldId];
    try {
      var file = imageFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(f.data), f.mime || 'image/png', 'import_' + oldId));
      idMap[oldId] = file.getId(); res.images++;
    } catch (e) { /* 画像1枚の失敗で全体は止めない */ }
  });
  function remap(s) { return String(s).replace(/drive:([A-Za-z0-9_-]+)/g, function (m, id) { return idMap[id] ? 'drive:' + idMap[id] : m; }); }
  var ss = ss_(); setupSheets_(ss);
  var haveC = {}, haveA = {};
  listCompanies_().forEach(function (c) { haveC[c.id] = 1; });
  listAreas_().forEach(function (a) { haveA[a.id] = 1; });
  function append(name, rows, have, counter) {
    var sh = ss.getSheetByName(name), n = MIG_COLS_[name], add = [];
    (rows || []).forEach(function (r) {
      var id = String(r[0] || '').trim(); if (!id) return;
      if (have[id]) { res.skipped++; return; }
      var row = []; for (var i = 0; i < n; i++) row.push(r[i] === undefined || r[i] === null ? '' : String(r[i]));
      if (name === SHEET_AREA_) row[8] = remap(row[8]);
      add.push(row);
    });
    if (add.length) { sh.getRange(sh.getLastRow() + 1, 1, add.length, n).setValues(add); res[counter] += add.length; }
  }
  append(SHEET_COMPANY_, data.sheets[SHEET_COMPANY_], haveC, 'companies');
  append(SHEET_AREA_, data.sheets[SHEET_AREA_], haveA, 'areas');
  var fr = data.sheets[SHEET_FR_];
  if (fr && fr.length) {   // 加盟店一覧は置き換え
    var sh = ss.getSheetByName(SHEET_FR_), n = MIG_COLS_[SHEET_FR_], last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, n).clearContent();
    var rows = fr.map(function (r) { var row = []; for (var i = 0; i < n; i++) row.push(r[i] === undefined || r[i] === null ? '' : String(r[i])); return row; });
    sh.getRange(2, 1, rows.length, n).setValues(rows); res.franchises = rows.length;
  }
  var s = data.settings || {}, st = ss.getSheetByName(SHEET_SETTINGS_);
  if (st) {   // LPの公開URLは新しいURLを使うので、取り込まない
    if (s.estat && String(st.getRange('B2').getValue()).trim() === '') st.getRange('B2').setValue(String(s.estat));
    if (s.max) st.getRange('B3').setValue(String(s.max));
    if (s.threshold !== undefined && s.threshold !== '') st.getRange('B4').setValue(String(s.threshold));
  }
  var ex = (data.props || {}).SRC_EXTRA;
  if (ex) PropertiesService.getScriptProperties().setProperty('SRC_EXTRA', String(ex));
  syncIndex_(rebuildIndex_);
  return res;
}


/** 入力システム(ウェブアプリ上の入力画面)のサーバー側。すべての api_* は、ログイン中のGoogleアカウントのメールアドレスを検証する */

function appPage_() {
  return HtmlService.createHtmlOutput(APP_HTML_.replace('<title>', '<link rel="icon" type="image/png" href="' + ASSETS.favicon + '"><title>')).setTitle('エリア調査シート 入力システム')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * 利用者の確認: Googleアカウントのメールアドレスに「@bukkenking.com」が付いている人だけ使える。
 * 「アクセスできるユーザー: 組織内」で公開した入力システム用デプロイでのみメールアドレスが取得できる
 * (誰でも見られるLP用デプロイでは取得できないため、そちらからは入力システムを操作できない)
 */
function currentEmail_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { return ''; }
}
function requireUser_() {
  var e = currentEmail_();
  if (!e) throw new Error('ログイン中のメールアドレスを確認できません。入力システム用のURL(組織内限定でデプロイしたもの)から開いてください。');
  if (e.slice(-('@' + ALLOWED_DOMAIN_).length) !== '@' + ALLOWED_DOMAIN_) throw new Error('このアカウント(' + e + ')では使えません。@' + ALLOWED_DOMAIN_ + ' のアカウントでログインしてください。');
  return e;
}

/** LPのURL。「設定」でLPの公開URLを入れていれば、それを使う。未設定のときは、いま開いているウェブアプリ自身のURLで仮に作る(社内でしか開けない場合がある) */
function lpBase_(settings) { return settings.url || settings.urlAuto || ''; }
function lpUrl_(settings, id) { var b = lpBase_(settings); return b ? b + '?id=' + id : ''; }
/** 会社のLPは1つ(1エリア目のURL)。2エリア目以降のURLも、同じLPに表示される */
function primaryAreaId_(a, all) { var l = all || listAreas_(); for (var i = 0; i < l.length; i++) if (l[i].companyId === a.companyId) return l[i].id; return a.id; }
function todayStr_() { return todayIso_(); }

var BUILD_ID_ = 'b589f3f7';   // 版の識別子(gas/build.py が埋め込む)
function api_whoami() { return { email: requireUser_(), url: readSettings_().url, build: BUILD_ID_ }; }

function statusText_(a) { return a.missing === null ? '入力中' : a.missing === 0 ? '入力完了' : '未入力 ' + a.missing + '件'; }

/** 会社ごとのエリア一覧 */
function api_list() {
  requireUser_();
  var st = readSettings_(), areas = listAreas_();
  var companies = listCompanies_().map(function (c) {
    return { id: c.id, name: c.name, areas: areas.filter(function (a) { return a.companyId === c.id; }).map(function (a) {
      return { id: a.id, pref: a.pref, city: a.city, status: statusText_(a), done: a.missing === 0, url: lpUrl_(st, primaryAreaId_(a, areas)) };
    }) };
  });
  companies.reverse();
  return { companies: companies, hasUrl: !!lpBase_(st), provisional: !st.url };
}

/** pattern: 'standard'(標準) / 'station'(路線・駅別の物件数あり)。会社ごとに決まり、追加するエリアも同じパターンになる */
function api_create_company(name, pref, city, pattern, extraCities, merge) {
  requireUser_();
  normalizePrefecture_(pref);
  if (!String(city || '').trim()) throw new Error('市区町村を入力してください。');
  var cities = [String(city).trim()];   // 複数の市区町村を一緒に選んで作成できる(同じ都道府県)
  (Array.isArray(extraCities) ? extraCities : []).forEach(function (c) { c = String(c || '').trim(); if (c && cities.indexOf(c) < 0) cities.push(c); });
  if (cities.length > 10) throw new Error('一度に作成できるエリアは10個までです。');
  var cid = createCompany_(name), mergeOn = merge === true || merge === 'merged' || merge === '1', ids = [];
  cities.forEach(function (c) {
    var init = {};
    if (normPattern_(pattern) !== 'standard') init.pattern = normPattern_(pattern);
    if (mergeOn && cities.length > 1) init.merge = '1';   // 複数エリアを1つのエリアとして合算する(入力は1つ目のエリアだけ)
    ids.push(createArea_(cid, pref, c, Object.keys(init).length ? init : null));
  });
  return { companyId: cid, areaId: ids[0], areaIds: ids };
}
function companyMerge_(companyId) {
  var first = listAreas_().filter(function (x) { return x.companyId === companyId; })[0], a = first ? areaById_(first.id) : null;
  return !!(a && a.values.merge === '1');
}
function companyPattern_(companyId) {
  var first = listAreas_().filter(function (x) { return x.companyId === companyId; })[0];
  var a = first ? areaById_(first.id) : null;
  return a ? normPattern_(a.values.pattern) : 'standard';
}
function api_add_area(companyId, pref, city) {
  requireUser_();
  var init = {}, pt = companyPattern_(companyId); if (pt !== 'standard') init.pattern = pt; if (companyMerge_(companyId)) init.merge = '1';
  return { areaId: createArea_(companyId, pref, city, Object.keys(init).length ? init : null) };
}
function api_rename_company(id, name) { requireUser_(); renameCompany_(id, name); return { ok: true }; }
function api_delete_area(areaId) { requireUser_(); deleteArea_(areaId); return { ok: true }; }
function api_delete_company(id) { requireUser_(); deleteCompany_(id); return { ok: true }; }
function api_duplicate_company(companyId, newName) { requireUser_(); return duplicateCompany_(companyId, newName); }
function api_rotate(areaId) { requireUser_(); return { id: rotateAreaId_(areaId) }; }

function api_get(areaId) {
  requireUser_();
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  var c = companyById_(a.companyId), st = readSettings_(), images = {};
  FIELDS_.forEach(function (f) { if (f.t === 'image') images[f.k] = /^drive:/.test(a.values[f.k] || ''); });
  var siblings = listAreas_().filter(function (x) { return x.companyId === a.companyId; }).map(function (x) { return { id: x.id, label: x.pref + ' ' + x.city }; });
  var pattern = normPattern_(a.values.pattern), merged = a.values.merge === '1', primaryId = primaryAreaId_(a);
  // 加盟店の選択・LPの並び順は、会社に1つ(1つ目のエリアで行う)。2つ目以降のエリアでは出さない
  var shown = Object.assign({}, a.values); if (!shown['kw.list']) shown['kw.list'] = JSON.stringify(kwListFromValues_(shown));   // 旧形式の入力も、一覧の形で渡す
  return { id: a.id, company: c ? { id: c.id, name: c.name } : { id: '', name: '' }, pattern: pattern, merged: merged, primaryId: primaryId, fields: (primaryId === a.id ? fieldsMeta_(pattern) : pruneHeaders_(fieldsMeta_(pattern).filter(function (f) { return f.k !== 'fr.pick' && f.k !== 'lp.order'; }))), values: shown, images: images,
    tables: TABLE_KEYS_.reduce(function (o, k) { o[k] = savedTable_(a.values, k); return o; }, {}), prevs: STATION_KEYS_.reduce(function (o, k) { o[k] = !!a.values['tblprev.' + k]; return o; }, {}), aiReady: !!aiKey_(),
    autoHouseholds: a.values['auto.households'] ? Number(a.values['auto.households']) : null, hasEstat: !!st.estat,
    url: lpUrl_(st, primaryAreaId_(a)), primary: primaryAreaId_(a) === a.id, provisional: !st.url, prefectures: PREFECTURES, siblings: siblings };
}

/** changes: { キー: 値 }。検証に通った項目だけ書き込み、エラーは項目ごとに返す。区分ごとの取得日(入力日)を自動で更新 */
function api_save(areaId, changes) {
  requireUser_();
  var errors = {}, saved = 0, ar0 = areaById_(areaId), base0 = ar0 ? (ar0.values.prefecture || ar0.pref) + '|' + (ar0.values.city || ar0.city) : '';
  writeAreaValues_(areaId, function (values) {
    var touched = {};
    Object.keys(changes || {}).forEach(function (k) {
      var v = changes[k] === null || changes[k] === undefined ? '' : String(changes[k]);
      var isImg = isImageKey_(k);
      var err = isImg ? (v.trim() === '' ? '' : '画像はアップロードで登録してください') : validateValue_(k, v);
      if (err) { errors[k] = err; return; }
      if (isImg && values[k]) { trashImage_(values[k]); delete values[tableValueKey_(k)]; }
      if (v.trim() === '') delete values[k]; else values[k] = v.trim();
      var dk = dateKeyFor_(k); if (dk) touched[dk] = 1;
      saved++;
    });
    Object.keys(touched).forEach(function (dk) { values[dk] = todayStr_(); });
    // 市区町村を変えたら、SUUMOから自動で入れた数値は(手で直していなければ)消して、取り込み直せるようにする
    if (values['auto.suumo'] && ((values.prefecture || ar0.pref) + '|' + (values.city || ar0.city)) !== base0) {
      var f0 = {};
      try { f0 = JSON.parse(values['auto.suumo']).filled || {}; } catch (e) { f0 = {}; }
      Object.keys(f0).forEach(function (k) { if (String(values[k]) === String(f0[k])) delete values[k]; });
      delete values['auto.suumo'];
    }
  });
  return { saved: saved, errors: errors };
}

function imageFolder_() {
  var props = PropertiesService.getScriptProperties(), fid = props.getProperty('IMGFOLDER');
  if (fid) { try { return DriveApp.getFolderById(fid); } catch (e) { /* 作り直す */ } }
  var f = DriveApp.createFolder('エリア調査シート 画像');
  props.setProperty('IMGFOLDER', f.getId());
  return f;
}

/** 画像のアップロード(ブラウザ側で縮小済みの data URL)。Driveの非公開フォルダに保存し、LPには埋め込みで表示する */
function api_uploadImage(areaId, key, dataUrl) {
  requireUser_();
  if (!isImageKey_(key)) throw new Error('画像を登録できない項目です。');
  var m = String(dataUrl || '').match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw new Error('JPEGまたはPNGの画像を選んでください。');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 5 * 1024 * 1024) throw new Error('画像が大きすぎます(5MBまで)。');
  var file = imageFolder_().createFile(Utilities.newBlob(bytes, 'image/' + m[1], areaId + '_' + key.replace(/[^A-Za-z0-9_]/g, '_') + (m[1] === 'png' ? '.png' : '.jpg')));
  writeAreaValues_(areaId, function (values) {
    if (values[key]) trashImage_(values[key]);
    delete values[tableValueKey_(key)];
    values[key] = 'drive:' + file.getId();
    var dk = dateKeyFor_(key); if (dk) values[dk] = todayStr_();
  });
  return { ok: true };
}

/** 未入力の項目と整合性チェック(LPを組み立てて判定)。未入力件数は一覧用に保存する */
function api_status(areaId) {
  requireUser_();
  var ar0 = areaById_(areaId);
  if (ar0 && ar0.values.merge === '1' && primaryAreaId_(ar0) !== areaId) {   // 合算パターンの2つ目以降のエリアは、入力不要(1つ目のエリアで入力)
    setAreaMissing_(areaId, 0);
    return { missing: [], checksNg: [], city: ar0.values.city || ar0.city, merged: true, totals: {} };
  }
  try {
    var r = buildArea_(areaId), miss = r.report.missing();
    setAreaMissing_(areaId, miss.length);
    return {
      missing: miss.map(function (i) { return { key: i.key, label: i.label, reason: i.reason }; }),
      checksNg: r.checks.filter(function (c) { return !c.ok; }).map(function (c) { return c.name + (c.detail ? '(' + c.detail + ')' : ''); }),
      city: r.model.meta.city, households: r.model.area.households, householdsAuto: r.model.area.households_source && /e-Stat/.test(r.model.area.households_source),
      pins: (r.model.area.pins || []).map(function (p) { return { kind: p.kind, n: p.n, name: p.name, address: p.address, lat: p.lat, lng: p.lng, source: p.source, precise: p.precise, on_map: p.on_map, why: p.why }; }),
      totals: { listings_total: r.model.totals.listings_total, brokerage: r.model.totals.brokerage_unit_display_man }
    };
  } catch (e) {
    return { error: String(e.message || e), missing: [], checksNg: [], totals: {} };
  }
}

// ---------- 加盟店の管理(保存先は 加盟店一覧 シート) ----------
function frSheet_() { return sheetOrThrow_(SHEET_FR_); }
function isActive_(v) { return !/^(×|停止|0|無効)$/.test(String(v).trim()); }

function api_fr_list() {
  requireUser_();
  var sh = frSheet_(), out = [];
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 9).getDisplayValues().forEach(function (r, i) {
    if (String(r[0]).trim()) out.push({ i: i, name: r[0], prefecture: r[1], city: r[2], url: r[4], active: isActive_(r[5]), shop: r[6], area: r[7] });
  });
  return { items: out, prefectures: PREFECTURES };
}

function api_fr_save(idx, rec) {
  requireUser_();
  rec = rec || {};
  var name = String(rec.name || '').trim(), city = String(rec.city || '').trim(), url = String(rec.url || '').trim();
  if (!name || !city) throw new Error('名称と市区町村を入力してください。');
  var pref = normalizePrefecture_(rec.prefecture);
  if (url && !/^https?:\/\//.test(url)) throw new Error('URLは https:// から始めてください。');
  var sh = frSheet_(), isNew = !(Number(idx) >= 0), row = isNew ? Math.max(sh.getLastRow(), 1) + 1 : Number(idx) + 2;
  var address = pref + ' ' + city;
  if (!isNew) { var old = sh.getRange(row, 1, 1, 4).getDisplayValues()[0]; if (old[1] === pref && old[2] === city && old[3]) address = old[3]; }   // 住所は、都道府県・市区町村を変えない限り元のまま
  sh.getRange(row, 1, 1, 6).setValues([[name, pref, city, address, url, rec.active === false ? '×' : '']]);
  return { ok: true };
}

function api_fr_delete(idx) {
  requireUser_();
  var sh = frSheet_(), row = Number(idx) + 2;
  if (!(Number(idx) >= 0) || row > sh.getLastRow()) throw new Error('対象が見つかりません。');
  sh.deleteRow(row);
  return { ok: true };
}

/** 加盟店CSV(会社名,住所 / 顧客番号,会社名,住所)の取り込み。名称+住所が同じものは更新、無ければ追加 */
function api_fr_import(text) {
  requireUser_();
  if (!text || String(text).length > 2000000) throw new Error('CSVが空、または大きすぎます。');
  var p = parseFranchiseAny_(text);
  var res = importFranchiseRows_(frSheet_(), p.rows);
  return { added: res.added, updated: res.updated, unresolved: res.unresolved, total: p.rows.length };
}

// ---------- 設定(保存先は 設定 シート) ----------
function api_settings_get() {
  requireUser_();
  var s = readSettings_();
  return { aiKeySet: !!aiKey_(), estat: s.estat, max: s.max, threshold: s.threshold, url: s.url, email: currentEmail_() };
}

function api_settings_set(v) {
  requireUser_();
  v = v || {};
  var max = parseNum_(v.max), th = parseNum_(v.threshold), url = String(v.url || '').trim();
  if (!(max >= 1 && max <= 10)) throw new Error('周辺加盟店の最大社数は1〜10で入力してください。');
  if (th === undefined || th < 0) throw new Error('「同程度」の範囲は0以上の数で入力してください。');
  if (url && !/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9_\-.\/]*)?$/.test(url.replace(/\/+$/, '')))
    throw new Error('LPの公開URLは https:// で始まるURLで入力してください(例: https://xxxx.up.railway.app)。');
  var sh = sheetOrThrow_(SHEET_SETTINGS_);
  sh.getRange('B1').setValue(url.replace(/\/+$/, '')); sh.getRange('B2').setValue(String(v.estat || '').trim());
  syncIndex_(rebuildIndex_);   // 商談先一覧のURLも新しい公開URLに更新
  sh.getRange('B3').setValue(String(max)); sh.getRange('B4').setValue(String(th));
  return { ok: true };
}

/** e-Statの接続テスト(設定画面のボタン用)。長野県上田市の世帯数を取得してみて、結果または失敗の理由を返す */
function api_estat_test(appId) {
  requireUser_();
  var id = String(appId || readSettings_().estat || '').trim();
  if (!id) throw new Error('アプリケーションIDを入力してください。');
  try {
    var r = estatHouseholds_(id, '20203');
    return { ok: true, message: '接続できました。上田市の世帯数: ' + num_(r.value) + '(表: ' + r.table + ' / 項目: ' + r.label + ')' };
  } catch (e) { return { ok: false, message: String(e.message || e) }; }
}

/** 市区町村の入力候補(都道府県を選んだとき)。政令指定都市は「横浜市」と「横浜市中区」の両方。名前の一覧だけをキャッシュする */
function api_cities(pref) {
  requireUser_();
  var p = normalizePrefecture_(pref), key = 'cities:' + p, hit = cacheGet_(key);
  if (hit) return JSON.parse(hit);
  var P = buildPrefecture_(p, fetchJson_(GEO_URL_.replace('{code}', ('0' + prefCode_(p)).slice(-2))));
  cachePut_(key, JSON.stringify(P.names));
  return P.names;
}

/** 入力画面: このエリアに表示する加盟店の候補(県内の全加盟店)とチェック状態 */
function api_franchise_pick(areaId) {
  requireUser_();
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  return { items: franchiseCandidates_(a), primaryId: primaryAreaId_(a) };
}

/** チェックを外した加盟店(キー: 名称@市)を保存。新しく加盟店が増えたときは、既定で表示される */
function api_set_franchise_off(areaId, offKeys) {
  requireUser_();
  var off = (Array.isArray(offKeys) ? offKeys : []).map(String).filter(function (k) { return k.length < 200; }).slice(0, 500);
  var a0 = areaById_(areaId);
  if (!a0) throw new Error('エリアが見つかりません。');
  writeAreaValues_(primaryAreaId_(a0), function (values) { if (off.length) values['fr.off'] = JSON.stringify(off); else delete values['fr.off']; });   // 会社に1つ(1つ目のエリアに保存)
  return { ok: true, off: off.length };
}

// ---------- 物件データの参照元(チェックで選ぶ・追加する) ----------
function api_sources_get(areaId) {
  requireUser_();
  var ar = areaById_(areaId);
  if (!ar) throw new Error('エリアが見つかりません。');
  return { items: srcMaster_().map(function (n) { return { name: n, builtin: SRC_BUILTIN_.indexOf(n) >= 0 }; }), selected: srcSelected_(ar.values) };
}
function api_sources_set(areaId, selected) {
  requireUser_();
  var master = srcMaster_(), sel = (Array.isArray(selected) ? selected : []).map(String).filter(function (n) { return master.indexOf(n) >= 0; });
  if (!sel.length) throw new Error('参照元は1つ以上選んでください。');
  writeAreaValues_(areaId, function (values) { values['src.sel'] = JSON.stringify(sel); var dk = dateKeyFor_('inputs.land.x'); if (dk) values[dk] = todayStr_(); });
  return { ok: true, selected: sel };
}
/** 参照元の名前を追加(全エリア共通の選択肢に加わる) */
function api_sources_add(name) {
  requireUser_();
  name = String(name || '').replace(/[\s　]+/g, ' ').trim();
  if (!name) throw new Error('参照元の名前を入力してください。');
  if (name.length > 20) throw new Error('参照元の名前は20文字までにしてください。');
  if (/[<>"&]/.test(name)) throw new Error('使えない文字が含まれています。');
  var extra = srcMaster_().filter(function (n) { return SRC_BUILTIN_.indexOf(n) < 0; });
  if (srcMaster_().indexOf(name) >= 0) return { ok: true, added: false };
  if (extra.length >= 12) throw new Error('追加できる参照元は12個までです。');
  extra.push(name);
  PropertiesService.getScriptProperties().setProperty('SRC_EXTRA', JSON.stringify(extra));
  return { ok: true, added: true };
}
/** 追加した参照元を一覧から消す(標準の REINS・SUUMO・athome は消せない) */
function api_sources_remove(name) {
  requireUser_();
  name = String(name || '');
  if (SRC_BUILTIN_.indexOf(name) >= 0) throw new Error('標準の参照元は削除できません。');
  var extra = srcMaster_().filter(function (n) { return SRC_BUILTIN_.indexOf(n) < 0 && n !== name; });
  PropertiesService.getScriptProperties().setProperty('SRC_EXTRA', JSON.stringify(extra));
  return { ok: true };
}


/**
 * エリア調査シート LP(Google スプレッドシート連携版)
 *  - シートが正本。商談先ごとのタブに入力すると、LPのURLを開き直すだけで最新内容が表示される。
 *  - 公開は「ウェブアプリ」。URL は  <ウェブアプリURL>?id=<商談先ID>
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('エリア調査シート')
    .addItem('初期設定(最初に1回)', 'menuSetup')
    .addItem('使い方を表示', 'menuShowHelp')
    .addToUi();
}

// ---------- サービス層(テストでは差し替える) ----------
function cacheGet_(key) {
  var c = CacheService.getScriptCache(), n = c.get(key + '#n');
  if (!n) return null;
  var parts = [];
  for (var i = 0; i < Number(n); i++) { var p = c.get(key + '#' + i); if (p === null) return null; parts.push(p); }
  return parts.join('');
}
function cachePut_(key, str) {
  var c = CacheService.getScriptCache(), size = 90000, n = Math.ceil(str.length / size), kv = {};
  for (var i = 0; i < n; i++) kv[key + '#' + i] = str.slice(i * size, (i + 1) * size);
  kv[key + '#n'] = String(n);
  c.putAll(kv, 21600);
}
function fetchJson_(url) {
  var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('取得に失敗しました(' + r.getResponseCode() + '): ' + url);
  return JSON.parse(r.getContentText());
}

/** e-Stat API(政府統計の総合窓口)から令和2年国勢調査の市区町村別の世帯数を取得する。失敗時は、試した表と理由をメッセージにして投げる */
function estatHouseholds_(appId, areaCode) {
  var base = 'https://api.e-stat.go.jp/rest/3.0/app/json/', log = [];
  function get(path, params) {
    var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    var r = UrlFetchApp.fetch(base + path + '?' + q, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('HTTP ' + r.getResponseCode());
    var j = JSON.parse(r.getContentText()), root = j[Object.keys(j)[0]] || {}, res = root.RESULT || {};
    if (res.STATUS !== undefined && Number(res.STATUS) !== 0 && Number(res.STATUS) !== 1) throw new Error('e-Stat: ' + (res.ERROR_MSG || ('STATUS ' + res.STATUS)));
    return root;
  }
  function arr(x) { return x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]; }
  function txt(x) { return x && typeof x === 'object' ? String(x.$ || '') : String(x || ''); }
  var tabs;
  try {
    var lst = get('getStatsList', { appId: appId, lang: 'J', statsCode: '00200521', surveyYears: '2020', searchWord: '世帯', limit: 100 });
    tabs = arr((lst.DATALIST_INF || {}).TABLE_INF);
  } catch (e) { throw new Error('表の一覧を取得できません(' + e.message + ')。アプリケーションIDとネットワークを確認してください。'); }
  if (!tabs.length) throw new Error('国勢調査(令和2年)の表が見つかりませんでした。');
  var scored = tabs.map(function (t) {
    var title = txt(t.TITLE) + ' ' + txt(t.STATISTICS_NAME);
    var sc = (/市区町村/.test(title) ? 4 : 0) + (/世帯/.test(title) ? 3 : 0) + (/基本集計|人口等基本集計/.test(title) ? 2 : 0) - (/男女|年齢|配偶|産業|職業|就業|従業|外国|移動|住居|教育|在学/.test(title) ? 3 : 0);
    return { id: t['@id'], title: txt(t.TITLE), sc: sc };
  }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 8);
  for (var i = 0; i < scored.length; i++) {
    var t = scored[i];
    try {
      var d = get('getStatsData', { appId: appId, lang: 'J', statsDataId: t.id, cdArea: areaCode, metaGetFlg: 'Y', limit: 300 });
      var inf = d.STATISTICAL_DATA || {}, names = {};
      arr((inf.CLASS_INF || {}).CLASS_OBJ).forEach(function (o) { arr(o.CLASS).forEach(function (c) { names[o['@id'] + ':' + c['@code']] = String(c['@name'] || ''); }); });
      var best = null;
      arr((inf.DATA_INF || {}).VALUE).forEach(function (v) {
        var cats = Object.keys(v).filter(function (k) { return /^@(cat\d+|tab)$/.test(k); }).map(function (k) { return names[k.slice(1) + ':' + v[k]] || ''; });
        var joined = cats.join(' / ');
        if (!/世帯/.test(joined) || /当たり|人員|割合|率|増減|比/.test(joined)) return;
        if (v['@area'] && v['@area'] !== areaCode) return;
        var n = parseInt(String(v.$).replace(/,/g, ''), 10);
        if (!n) return;
        var score = (/^(一般)?世帯数$|総世帯|世帯総数|^一般世帯$/.test(cats.join(''))) ? 2 : 1;
        if (!best || score > best.score) best = { value: n, score: score, label: joined };
      });
      if (best) return { value: best.value, source: '総務省統計局 令和2年国勢調査(e-Stat)', table: t.id + ' ' + t.title, label: best.label };
      log.push(t.id + '「' + t.title.slice(0, 30) + '」: 世帯数の値なし');
    } catch (e) { log.push(t.id + ': ' + e.message); }
  }
  throw new Error('世帯数を取得できませんでした。試した表: ' + log.join(' / '));
}

function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SSID');
  if (id) return SpreadsheetApp.openById(id);
  var a = SpreadsheetApp.getActiveSpreadsheet();
  if (a) PropertiesService.getScriptProperties().setProperty('SSID', a.getId());
  return a;
}

/** 設定シート(保存先)の読み取り。LPの公開URLは設定に入力(入力システムの「設定」で変更)。未設定でもURLが出るよう、動いているウェブアプリ自身のURLを仮に使う */
function readSettings_() {
  var sh = ss_().getSheetByName(SHEET_SETTINGS_), o = { url: '', urlAuto: '', estat: '', max: 3, threshold: 1, opts: {} };
  if (sh) {
    var v = sh.getRange(1, 2, 5, 1).getDisplayValues().map(function (r) { return r[0]; });
    o.url = v[0].trim().replace(/\/+$/, ''); o.estat = v[1].trim();
    var mx = parseNum_(v[2]), th = parseNum_(v[3]);
    if (mx) o.max = mx; if (th !== undefined) o.threshold = th;
  }
  try { o.urlAuto = String(ScriptApp.getService().getUrl() || '').replace(/\/+$/, ''); } catch (e) { o.urlAuto = ''; }   // いま動いているウェブアプリ自身のURL(仮のURL用)
  o.opts.franchise = { max: o.max, all: true };   // 県内の全加盟店を表示(表示する加盟店は入力画面のチェックで選ぶ) o.opts.trend_same_threshold_pt = o.threshold;
  return o;
}

/** 世帯数の自動取得。取得できたらエリアのデータに保存し、以後はAPIを呼ばない(市区町村が変わったら取り直す)。失敗は10分間だけ覚えて連打を避ける */
function householdsFor_(settings, areaId, code) {
  var a = areaId ? areaById_(areaId) : null;
  if (a && a.values['auto.households'] && a.values['auto.households_code'] === code)
    return { value: Number(a.values['auto.households']), source: '総務省統計局 令和2年国勢調査(e-Stat)', date: a.values['auto.date.households'] };
  var failKey = 'estatfail:' + code, hit = cacheGet_(failKey);
  if (hit) throw new Error(hit);
  try {
    var got = estatHouseholds_(settings.estat, code);
    if (a) writeAreaValues_(areaId, function (v) { v['auto.households'] = String(got.value); v['auto.households_code'] = code; v['auto.date.households'] = todayIso_(); });
    got.date = todayIso_();
    return got;
  } catch (e) { cachePut_(failKey, e.message, 600); throw e; }
}

var ALLOWED_DOMAIN_ = 'bukkenking.com';

/** 住所の表記ゆれをそろえる(郵便番号・空白・ハイフン類)。位置の検索に使う */
function normalizeAddr_(a) {
  a = String(a || '').normalize('NFKC').replace(/〒?\s*\d{3}-?\d{4}/, '').replace(/[‐‑–—−ー－]/g, '-').replace(/\s+/g, '');
  return a;
}
/** 期待する市区町村が text に含まれるか。政令市の区(名古屋市中区)は、市(名古屋市)と区(中区)を別々に確認する */
function addrHasCity_(text, expect) {
  if (!expect || !expect.city) return true;
  var kana = function (s) { return String(s).replace(/[ヶヵケが]/g, 'ケ'); };   // 茅ヶ崎・茅ケ崎などの表記ゆれ
  var t = kana(text), city = kana(expect.city).replace(/^.+郡(?=.+[町村]$)/, ''), wm = city.match(/^(.+市)(.+区)$/);   // 郡名はGoogleの結果に出ないことがある
  return wm ? (t.indexOf(wm[1]) >= 0 && t.indexOf(wm[2]) >= 0) : t.indexOf(city) >= 0;
}
/** 住所の文字から、都道府県と市区町村を読み取る(無い部分は null)。商談先の住所が対象エリアの外でも、住所どおりの場所に立てるため */
function parseAddrPlace_(addr) {
  var a = normalizeAddr_(addr), pm = a.match(/^(北海道|東京都|大阪府|京都府|.{2,3}?県)/), pref = pm ? pm[1] : null, rest = pm ? a.slice(pm[1].length) : a;
  var cm = rest.match(/^(.+?郡.+?[町村]|.+?市.+?区|.+?[市区町村])/);
  return { pref: pref, city: cm ? cm[1] : null };
}

/** 住所 → 位置。まず Googleマップのジオコーダ、だめなら国土地理院の住所検索。
 *  結果の市区町村・都道府県が、期待する市区町村と違うときは採用しない(別の場所にピンが立つのを防ぐ)。
 *  戻り値: { lat, lng, source, precise } または { lat: null, why } */
function geocode_(addr, expect) {
  expect = expect || {};
  var q = normalizeAddr_(addr);
  if (!q) return { lat: null, why: '住所が空です' };
  var key = 'gc2:' + (expect.city || '') + ':' + q.slice(0, 120), hit = cacheGet_(key);
  if (hit) return JSON.parse(hit);
  var why = '', res = null, transient = false;
  try {
    var r = Maps.newGeocoder().setLanguage('ja').setRegion('jp').geocode(q);
    if (r && r.status === 'OK' && r.results && r.results.length) {
      for (var ri = 0; ri < r.results.length && !res; ri++) {   // 先頭の候補が違う場所でも、期待する市区町村に合う候補があれば採用する
        var x = r.results[ri], comps = JSON.stringify(x.address_components || []), l = x.geometry.location;
        if (expect.pref && comps.indexOf(expect.pref) < 0) why = why || '住所の都道府県が一致しません';
        else if (!addrHasCity_(comps, expect)) why = why || '住所の市区町村が「' + expect.city + '」と一致しません(Googleマップは「' + String(x.formatted_address || '').slice(0, 40) + '」と判断)';
        else { res = { lat: l.lat, lng: l.lng, source: 'Googleマップ', precise: x.geometry.location_type !== 'APPROXIMATE' }; why = ''; }
      }
    } else if (r && r.status && r.status !== 'ZERO_RESULTS') { transient = true; why = 'Googleマップの位置検索を使えませんでした(' + r.status + ')'; }
    else why = '住所から位置を特定できませんでした';
  } catch (e) { transient = true; why = 'Googleマップの位置検索を使えませんでした'; }
  if (!res) {   // 国土地理院の住所検索(日本の住所に強い)で再確認
    try {
      var g = UrlFetchApp.fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q=' + encodeURIComponent(q), { muteHttpExceptions: true });
      var arr = g.getResponseCode() === 200 ? JSON.parse(g.getContentText()) : [];
      for (var i = 0; i < arr.length && !res; i++) {
        var t = String((arr[i].properties || {}).title || ''), c = (arr[i].geometry || {}).coordinates;
        if (c && addrHasCity_(t, expect) && (!expect.pref || t.indexOf(expect.pref) >= 0 || true)) res = { lat: c[1], lng: c[0], source: '国土地理院', precise: true };
      }
      if (res) why = '';
    } catch (e) { /* 次回やり直す */ }
  }
  if (res) { cachePut_(key, JSON.stringify(res)); return res; }
  var fail = { lat: null, why: why || '住所から位置を特定できませんでした' };
  if (!transient) cachePut_(key, JSON.stringify(fail));   // 一時的な失敗(上限超過など)は覚えない
  return fail;
}

function realServices_(settings, areaId) {
  var s = { cacheGet: cacheGet_, cachePut: cachePut_, fetchJson: fetchJson_, now: function () { return new Date().toISOString(); } };
  s.geocode = geocode_;
  if (settings.estat) s.estatHouseholds = function (code) { return householdsFor_(settings, areaId, code); };
  return s;
}

function todayIso_() { return Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'); }

/** Drive に保存した画像(drive:<ID>)を data URI にして返す(LPに埋め込むため、Driveの共有設定は不要) */
function imageDataUri_(ref) {
  var m = String(ref || '').match(/^drive:([A-Za-z0-9_-]+)$/);
  if (!m) return null;
  var key = 'img:' + m[1], hit = cacheGet_(key);
  if (hit) return hit;
  try {
    var blob = DriveApp.getFileById(m[1]).getBlob();
    var uri = 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
    if (uri.length < 400000) cachePut_(key, uri);
    return uri;
  } catch (e) { return null; }
}

function resolveImages_(cfg) {
  var inp = cfg.inputs || {};
  [['price_trend', 'image'], ['used_house', 'heatmap_image'], ['used_mansion', 'heatmap_image'], ['new_house', 'heatmap_image']].forEach(function (p) {
    var sec = inp[p[0]];
    if (sec && sec[p[1]]) { var uri = imageDataUri_(sec[p[1]]); if (uri) sec[p[1]] = uri; else delete sec[p[1]]; }
  });
}

/** エリア(保存データ) → { model, report, html, checks } */
function buildArea_(areaId, skipHtml, displayCity) {
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  var c = companyById_(a.companyId), settings = readSettings_(), ss = ss_();
  var vals = Object.assign({}, a.values, { company: c ? c.name : '', prefecture: a.values.prefecture || a.pref, city: a.values.city || a.city });
  var cfg = valuesToConfig_(vals, todayIso_());
  cfg.options = settings.opts;
  if (displayCity) cfg.display_city = displayCity;   // 複数エリアを合算するとき、文章の地域名
  cfg.franchise_off = parseOff_((areaById_(primaryAreaId_(a)) || a).values['fr.off']);   // 表示する加盟店は、会社に1つ(1つ目のエリアで選ぶ)
  cfg.inputs.listings_source = sourcesText_(srcSelected_(vals));   // 土地・中古・新築の出典(入力画面のチェックで選んだ参照元)
  TABLE_KEYS_.forEach(function (k) {
    var t = savedTable_(vals, k);
    if (!t) return;
    if (k === TREND_KEY_) { cfg.inputs.price_trend = cfg.inputs.price_trend || {}; if (!cfg.inputs.price_trend.series) cfg.inputs.price_trend.series = trendTableToSeries_(t); }
    else if (isStationKey_(k)) setPath_(cfg, k.replace(/station_image$/, 'stations'), t);   // 路線・駅別の物件数
    else setPath_(cfg, k.replace(/heatmap_image$/, 'table'), t);
  });
  STATION_KEYS_.forEach(function (k) { var p = k.split('.'); if (cfg.inputs[p[1]]) delete cfg.inputs[p[1]].station_image; });   // 画像の参照はLPに出さない
  resolveImages_(cfg);
  var frSh = ss.getSheetByName(SHEET_FR_);
  var data = { franchiseRows: frSh && frSh.getLastRow() > 1 ? franchiseRowsFrom_(frSh.getRange(2, 1, frSh.getLastRow() - 1, 6).getDisplayValues()) : [], listingRows: [] };
  var built = buildModel_(cfg, realServices_(settings, a.id), data);
  if (skipHtml) return { model: built.model, report: built.report, html: '', checks: [], settings: settings };
  var html = renderPage_(built.model, built.report, ASSETS, STYLE_CSS_);
  return { model: built.model, report: built.report, html: html, checks: runChecks_(built.model, html) };
}

/**
 * 合算パターン: 会社の複数の市区町村を、1つのエリアとして扱う。入力は1つ目のエリアだけ(年収・価格推移・物件など1セット)。
 * 地図は全部の市区町村を強調、加盟店は全部の市区町村の分をまとめ、世帯数は入力があればその値、なければ各市区町村の合計。
 */
function buildMergedPage_(areas) {
  var names = areas.map(function (x) { var v = areaById_(x.id); return (v && v.values.city) || x.city; }).filter(function (n, i, arr) { return n && arr.indexOf(n) === i; });
  var display = names.join('・');
  var parts = areas.map(function (x, i) { return buildArea_(x.id, true, i === 0 ? display : null); }), settings = parts[0].settings;
  var models = parts.map(function (p) { return p.model; }), primary = models[0];
  var multi = combineModels_(models, { cacheGet: cacheGet_, cachePut: cachePut_, fetchJson: fetchJson_ });
  var hhs = models.map(function (m) { return m.area.households; }), entered = String((areaById_(areas[0].id).values['inputs.area.households'] || '')).trim() !== '';   // 1つ目のエリアに世帯数を入力していれば、その値
  multi.merged = true; multi.cityModels = models; multi.hhPerCity = !entered && hhs.every(function (v) { return v != null; });
  if (!entered && multi.hhPerCity) primary.area.households = hhs.reduce(function (s, v) { return s + v; }, 0);   // 入力が無ければ、各市区町村の世帯数の合計
  var html = renderPage_([primary], parts[0].report, ASSETS, STYLE_CSS_, multi);
  return { model: primary, models: [primary], report: parts[0].report, html: html, multi: multi, checks: [] };
}

/** LP用: 会社に複数のエリアがあれば、1つのページにまとめて返す(1エリア目の下に2エリア目以降を続ける) */
function buildCompanyPage_(areaId) {
  var a = areaById_(areaId);
  if (!a) throw new Error('エリアが見つかりません。');
  var areas = listAreas_().filter(function (x) { return x.companyId === a.companyId; });
  if (areas.length < 2) return buildArea_(areaId);
  var first = areaById_(areas[0].id);
  if (first && first.values.merge === '1') return buildMergedPage_(areas);   // 複数エリアを1つのエリアとして合算するパターン
  var parts = areas.map(function (x) { return buildArea_(x.id, true); }), settings = parts[0].settings;
  var models = parts.map(function (p) { return p.model; });
  var report = new Report_();
  parts.forEach(function (p, i) { p.report.items.forEach(function (it) { var o = Object.assign({}, it); o.label = models[i].meta.city + ' ' + it.label; o.key = i + ':' + it.key; report.items.push(o); }); });
  var multi = combineModels_(models, { cacheGet: cacheGet_, cachePut: cachePut_, fetchJson: fetchJson_ });
  var html = renderPage_(models, report, ASSETS, STYLE_CSS_, multi);
  return { model: models[0], models: models, report: report, html: html, multi: multi, checks: [] };
}

// ---------- ウェブアプリ ----------
function doGet(e) {
  var page = String((e && e.parameter && e.parameter.page) || '').trim();
  var id = String((e && e.parameter && e.parameter.id) || '').trim();
  if (page === 'app' || (!id && !page)) return appPage_();
  var a = areaById_(id);
  if (!a) return errorPage_('ページが見つかりません。URLをご確認ください。');
  try {
    var r = buildCompanyPage_(a.id);
    return HtmlService.createHtmlOutput(r.html).setTitle('エリア調査シート').addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (err) {
    console.error(err && err.stack || err);
    return errorPage_('ページを表示できませんでした。作成者にご連絡ください。(' + String(err.message || err).slice(0, 120) + ')');
  }
}

function errorPage_(msg) {
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="font-family:sans-serif;padding:40px;line-height:1.8"><p>' + esc_(msg) + '</p></body>').setTitle('エリア調査シート');
}

// ---------- メニュー操作 ----------
function newId_() {
  var chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
  for (var i = 0; i < 16; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

var HELP_TEXT_ = '【使い方】\n\n入力・加盟店の管理・設定は、すべて「入力システム」で行います。このシートはデータの保存先です(直接編集しないでください)。\n\n■ デプロイは2つ作ります(拡張機能 → Apps Script → デプロイ → 新しいデプロイ → ウェブアプリ)\n① LP用(お客様に見せる)\n   実行ユーザー: 自分 / アクセスできるユーザー: 全員\n   → 発行されたURL(…/exec)を、入力システムの「設定」の「LPの公開URL」に入れる\n② 入力システム用(社内)\n   実行ユーザー: 自分 / アクセスできるユーザー: ' + ALLOWED_DOMAIN_ + ' 内の全員(組織内)\n   → このURL(…/exec)を開くと入力システムが使える\n   (ログインは、Googleアカウントのメールアドレスが @' + ALLOWED_DOMAIN_ + ' かどうかで判定)';

function menuSetup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SSID', ss.getId());
  setupSheets_(ss);
  SpreadsheetApp.getUi().alert('初期設定が完了しました。\n\n' + HELP_TEXT_);
}

function menuShowHelp() { SpreadsheetApp.getUi().alert(HELP_TEXT_); }

/** 保存先のシートを用意する(再実行しても入力済みのデータは消さない)。加盟店は初回のみ同梱の一覧を取り込む */
function setupSheets_(ss) {
  var st = ss.getSheetByName(SHEET_SETTINGS_) || ss.insertSheet(SHEET_SETTINGS_);
  var defs = [
    ['LPの公開URL', '', 'お客様に見せるLP用デプロイのURL(…/exec)。入力システムの「設定」で入力'],
    ['e-Stat アプリケーションID', '', '任意。入れると世帯数の自動取得を試みる'],
    ['周辺加盟店の最大社数', 3, ''],
    ['県との差が「同程度」とみなす範囲(ポイント)', 1, ''],
    ['(未使用)', '', 'POINTの件数は上位2桁で自動的に切り上げます(414件→420件、1,898件→1,900件)']];
  defs.forEach(function (d, i) {
    st.getRange(i + 1, 1).setValue(d[0]); st.getRange(i + 1, 3).setValue(d[2]);
    var b = st.getRange(i + 1, 2);
    if (String(b.getValue()).trim() === '') b.setValue(d[1]);   // 既存の入力は消さない
  });
  st.getRange('B1:B5').setNumberFormat('@');
  st.getRange('A7').setValue('※この設定は入力システムの「設定」から変更します。');
  st.setColumnWidth(1, 300); st.setColumnWidth(2, 360); st.setColumnWidth(3, 460);
  var co = ss.getSheetByName(SHEET_COMPANY_) || ss.insertSheet(SHEET_COMPANY_);
  if (co.getLastRow() < 1) { co.getRange(1, 1, 1, 3).setValues([['会社ID', '会社名', '作成日']]).setFontWeight('bold'); co.setFrozenRows(1); co.setColumnWidth(1, 150); co.setColumnWidth(2, 260); }
  var ar = ss.getSheetByName(SHEET_AREA_) || ss.insertSheet(SHEET_AREA_);
  if (ar.getLastRow() < 1) {
    ar.getRange(1, 1, 1, 10).setValues([['エリアID(LPのID)', '会社ID', '会社名', '都道府県', '市区町村', '作成日', '更新日時', '未入力件数', 'データ(入力システムが管理)', '作成者']]).setFontWeight('bold');
    ar.setFrozenRows(1); ar.setColumnWidth(1, 150); ar.setColumnWidth(3, 240); ar.setColumnWidth(9, 300);
    ar.getRange('A1').setNote('このシートは入力システムが管理するデータの保存先です。直接編集しないでください。');
  }
  if (ar.getRange(1, 10).getValue() === '') ar.getRange(1, 10).setValue('作成者').setFontWeight('bold');   // 旧版のシートにも作成者の列を足す
  indexSheet_();   // 商談先一覧(自動で記載・更新される一覧)
  var fr = ss.getSheetByName(SHEET_FR_) || ss.insertSheet(SHEET_FR_);
  if (fr.getLastRow() < 1) {
    fr.getRange(1, 1, 1, 9).setValues([['名称', '都道府県', '市区町村', '住所', 'URL', '有効(×で停止)', '屋号', '対応エリア', '顧客番号']]).setFontWeight('bold');
    fr.setFrozenRows(1); fr.setColumnWidth(1, 260); fr.setColumnWidth(4, 300); fr.setColumnWidth(5, 280);
  }
  if (fr.getLastRow() < 2 && typeof SEED_FRANCHISES_CSV_ !== 'undefined') importFranchiseRows_(fr, parseFranchiseAny_(SEED_FRANCHISES_CSV_).rows);
}

function parseOff_(s) { try { var a = JSON.parse(s || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }

/** そのエリアで表示する候補の加盟店(県内の全加盟店。同じ市区→隣接→その他の順)。チェックの状態つき */
function franchiseCandidates_(a) {
  // 加盟店の選択は、会社に1つ(1つ目のエリアで行う)。複数エリアのときは、全エリアの候補をまとめる(重複なし)
  var ss = ss_(), frSh = ss.getSheetByName(SHEET_FR_), pa = areaById_(primaryAreaId_(a)) || a;
  var rows = frSh && frSh.getLastRow() > 1 ? franchiseRowsFrom_(frSh.getRange(2, 1, frSh.getLastRow() - 1, 6).getDisplayValues()) : [];
  var off = parseOff_(pa.values['fr.off']), seen = {}, out = [];
  var areas = listAreas_().filter(function (x) { return x.companyId === a.companyId; });
  if (!areas.length) areas = [a];
  areas.forEach(function (x) {
    var ar = areaById_(x.id) || x, pref = (ar.values && ar.values.prefecture) || ar.pref, city = (ar.values && ar.values.city) || ar.city, neighbors = [];
    try { var g = loadGeo_({ cacheGet: cacheGet_, cachePut: cachePut_, fetchJson: fetchJson_ }, pref, city); city = g.city; neighbors = g.neighborCities || g.neighbors; } catch (e) { /* 地図が取れなくても一覧は出す */ }
    selectFranchise_(rows, pref, city, neighbors, { all: true }).items.forEach(function (f) {
      if (seen[f.key]) return; seen[f.key] = 1;
      out.push({ key: f.key, name: f.name, city: f.city, address: f.address, url: f.url, tier: f.tier, on: off.indexOf(f.key) < 0 });
    });
  });
  return out;
}

// ---------- 物件データの参照元(LPの出典。REINS・SUUMO・athomeなど) ----------
var SRC_BUILTIN_ = ['REINS', 'SUUMO', 'athome'];
var SRC_DEFAULT_ = ['REINS', 'SUUMO'];

/** 選べる参照元の一覧(標準 + 追加したもの) */
function srcMaster_() {
  var extra = [];
  try { extra = JSON.parse(PropertiesService.getScriptProperties().getProperty('SRC_EXTRA') || '[]'); } catch (e) { extra = []; }
  return SRC_BUILTIN_.concat((Array.isArray(extra) ? extra : []).map(String).filter(function (n) { return n && SRC_BUILTIN_.indexOf(n) < 0; }));
}
/** そのエリアで選んだ参照元(未選択なら既定の REINS・SUUMO)。一覧に無い名前は無視 */
function srcSelected_(values) {
  var master = srcMaster_(), sel = null;
  try { sel = JSON.parse(values['src.sel'] || 'null'); } catch (e) { sel = null; }
  if (!Array.isArray(sel)) sel = SRC_DEFAULT_;
  sel = sel.map(function (n) { return n === 'アットホーム' ? 'athome' : n; });   // 旧表記からの引き継ぎ
  return master.filter(function (n) { return sel.indexOf(n) >= 0; });
}
function sourcesText_(names) { return names.length ? names.join('・') + '調べ' : ''; }


/** 生成物(gas/build.py)。CSS/JS/入力画面のHTML/同梱の加盟店一覧 を文字列定数として保持する */
var SEED_FRANCHISES_CSV_ = "name,prefecture,city,address,url,active,shop,service_area,customer_no\nアイニコグループ株式会社,奈良県,奈良市,奈良県奈良市右京1丁目3-4サンタウンプラザすずらん館 2F,,1,トチナラ,奈良市・生駒市・木津川市（精華町）,\n株式会社 すむくる不動産,石川県,金沢市,石川県金沢市諸江町上丁459−1,,1,すむくる不動産,石川県金沢市,\nwith Be株式会社,兵庫県,三田市,兵庫県三田市西山2丁目28-3ロイヤルスクエアA203,,1,with be,兵庫県三田市,\n株式会社リ・スタイル,山梨県,甲府市,山梨県甲府市向町290番地3,,1,リ・スタイル,山梨県甲府市・甲斐市・中巨摩郡昭和町,\nスヴァーリエヒュース株式会社,山梨県,昭和町,山梨県中巨摩郡昭和町飯喰1558-3,,1,住まいと土地の不動産屋さん,山梨県中央市・南アルプス市・昭和町・甲斐市（旧竜王町）,\nヤマイチ株式会社,富山県,富山市,富山県富山市野口812,,1,ハイズ不動産,富山県富山市・射水市,\nBK不動産株式会社,千葉県,佐倉市,千葉県佐倉市寺崎北2丁目1番5プライムシティ寺崎1F,,1,ここすも佐倉店,千葉県佐倉市・四街道市,\n株式会社ライフ,静岡県,静岡市,静岡県静岡市葵区千代田2-2-40,,1,ライフ不動産,静岡市葵区周辺,\n株式会社いつき家,三重県,松阪市,三重県松阪市大黒田町1799-3,,1,いつき家不動産,三重県松阪市,\n有限会社カントリーガーデン,秋田県,秋田市,秋田県秋田市手形山中町1-38,,1,カントリーガーデン不動産,秋田県秋田市,\n有限会社桃栗柿屋,滋賀県,東近江市,滋賀県東近江市外町1381-3,,1,桃栗柿屋不動産事業部,滋賀県東近江市,\n株式会社大建建設,新潟県,新潟市,新潟県新潟市東区浜谷町1-2-6,,1,ダイケン不動産,新潟市東区・江南区,\nグッドハート株式会社,熊本県,熊本市,熊本市東区江津1丁目16-17,,1,グッドホーム熊本,熊本市南区・東区,\n株式会社宏栄建材店,愛媛県,今治市,愛媛県今治市片山1-2-14,,1,ユイムニ,愛媛県今治市,\n株式会社ベストホーム,岡山県,岡山市,岡山市中区清水1丁目10-12,,1,ベスト不動産,岡山市、瀬戸内市、赤磐市、備前市,\n株式会社ゆい工房,新潟県,新潟市,新潟県新潟市北区白新町2-2-15,,1,ゆい工房,新潟市北区,\n株式会社オリバー,富山県,富山市,富山県富山市二口町4丁目4-4,,1,オリバー不動産,富山県富山市,\n株式会社ハウスマーケット,福岡県,大野城市,福岡県大野城市筒井4-1-12,,1,ハウスマーケット大野城×ORIGIMOND筑紫野,福岡県大野城市・春日市・太宰府市・筑紫野市・鳥栖市・小郡市,\nフォレスト株式会社,兵庫県,姫路市,兵庫県姫路市飾西735-1,,1,フォレスト不動産,兵庫県姫路市,\n株式会社安江工務店,愛知県,名古屋市,名古屋市天白区島田1-1509,,1,r-cove不動産,愛知県名古屋市天白区・緑区・日進市（東郷町）,\n株式会社めぐみ不動産,静岡県,沼津市,静岡県沼津市下香貫樋ノ口1705,,1,めぐみ不動産,静岡県駿東郡長泉町・清水町・裾野市・三島市,\n株式会社リブウェルヤマザキ,大阪府,松原市,大阪府松原市三宅西1-320-1,,1,リブウェル不動産,大阪府松原市・羽曳野市・藤井寺市,\nサンプロ不動産株式会社,長野県,松本市,長野県松本市村井町南4-1-4,,1,サンプロ不動産,長野県松本市,\n株式会社しげのぶ不動産,滋賀県,湖南市,滋賀県湖南市平松北1丁目4番地,,1,しげのぶ不動産,滋賀県湖南市・甲賀市(水口町・甲南町)、（栗東市・草津市）,\nガーデン株式会社,京都府,京都市,京都府京都市北区紫野雲林院町35番地4,,1,garDEN不動産,京都市北区（左京区・上京区）,\n株式会社シンエイ,長野県,下諏訪町,長野県諏訪郡下諏訪町高浜6191-1,,1,シンエイ 不動産部,長野県諏訪郡,\n株式会社鷲見製材,岐阜県,岐阜市,岐阜県岐阜市中鶉3-33-5,,1,ウッディライフ不動産,岐阜県岐阜市南部,\n株式会社東洋ハウジング,千葉県,鎌ケ谷市,千葉県鎌ケ谷市新鎌ヶ谷3-2-9,,1,鎌すま・流すま,千葉県鎌ケ谷市（流山市）,\n株式会社ピースホーム,宮崎県,宮崎市,宮崎県宮崎市江平西1丁目1-21,,1,ぴーす不動産,宮崎県宮崎市,\n株式会社グリーンプランテック,神奈川県,厚木市,神奈川県厚木市旭町1-38-7,,1,スマイエスト,神奈川県厚木市・伊勢原市・秦野市・平塚市,\n株式会社Robin,岐阜県,岐阜市,岐阜県岐阜市金町8-1フロンティア丸杉ビル5階,,1,ロビン不動産_高山店,岐阜県高山市,\n株式会社シーキューブ夢ハウス,大阪府,八尾市,大阪府八尾市旭ケ丘2丁目59-3,,1,すまいの窓口 あべの,大阪市阿倍野区阿倍野元町1-9,\n株式会社ここいえ,兵庫県,たつの市,兵庫県たつの市龍野町富永519-1,,1,たつの本店,兵庫県たつの市、揖保郡太子町、相生市（姫路市）,\n西日本産業株式会社,福岡県,久留米市,福岡県久留米市花畑三丁目3-3,,1,西日本産業,福岡県久留米市,\n株式会社サンクリエーション,和歌山県,和歌山市,和歌山県和歌山市和歌町33,,1,けやき通り不動産,和歌山市、岩出市、海南市,\n有限会社北山建築,三重県,松阪市,三重県松阪市新町940,,1,とちみえ,三重県松阪市・津市,\n株式会社すみたい地所,神奈川県,相模原市,神奈川県相模原市中央区淵野辺3-18-17,,1,すみたい地所,神奈川県相模原市中央区・南区,\nWITHDOM Group株式会社,福岡県,古賀市,福岡県古賀市千鳥1丁目2-7,,1,ウィズ不動産,福岡県古賀市・福津市（宗像市）,\n株式会社すむべ,岩手県,北上市,岩手県北上市新穀町2丁目4-8,,1,すむべ,岩手県北上市,\nタマイM&S株式会社,大分県,大分市,大分県大分市高城西町8-15,,1,玉井不動産,大分県大分市,\nクローバーハウス株式会社,福岡県,福岡市,福岡県福岡市東区和白1-1-25,,1,クローバーハウス,福岡県福岡市東区・糟屋郡新宮町・古賀市東区は一部に絞る,\n株式会社サードコネクト,大分県,中津市,大分県中津市大字加来1661番地1,,1,コネクト不動産,大分県中津市・福岡県築上郡吉富町・築上郡上毛町・豊前市,\n株式会社 建築工房坂本,石川県,金沢市,石川県金沢市下安原町西258-5,,1,じもとち,石川県金沢市一部・白山市,\n株式会社山崎工業,福島県,いわき市,福島県いわき市平上荒川字桜町60,,1,桜まち不動産,福島県いわき市（平・常盤・内郷）,\nリフォームワン株式会社,長野県,上田市,長野県上田市住吉40-13,https://www.one-estate.jp/,1,Oneエステイト,長野県上田市・東御市,\n株式会社ハラケン工舎,広島県,呉市,広島県呉市阿賀南2丁目6番20号,,1,ハラケン不動産,広島県呉市・江田島市・東広島市・安芸郡海田町・熊野町・坂町・府中町,\n株式会社LIFEFUND,静岡県,浜松市,静岡県浜松市中区鴨江3丁目70-23,,1,物件王国,浜松市中央区（旧中区）,\n有限会社ファーストプランテクノ,大阪府,八尾市,大阪府八尾市神宮寺1-64,,1,ファーストウィズ 八尾市 不動産,大阪府八尾市・柏原市,\nキタザワ産業株式会社,京都府,城陽市,京都府城陽市平川東垣外40-1,,1,不動産事業部,京都府城陽市・宇治市西部・久御山町（京田辺市）,\n東陽ハウジング株式会社,広島県,広島市,広島県広島市佐伯区五日市中央2丁目1-11,,1,東陽ハウジング,広島県広島市佐伯区,\nGクレイン株式会社,広島県,広島市,広島県広島市東区光町2丁目8-35-102号,,1,すみはる商店,広島県東区・南区・安芸区・安芸郡,\n株式会社いえここ不動産（光電気）,神奈川県,秦野市,神奈川県秦野市桜町2丁目1−45,,1,いえここ不動産,神奈川県秦野市,\n株式会社イズホーム不動産,大阪府,堺市,大阪府堺市堺区三国ヶ丘御幸通59南海堺東ビル(堺タカシマヤ上) 7F,,1,イズホーム不動産,堺市北区・大阪市西区,\nSuidobi 株式会社,静岡県,浜松市,静岡県浜松市東区小池町2736-3,,1,suidobi不動産,浜松市中央区（旧東区）,\n株式会社ヒノキヤグループ まいすまいカンパニー,埼玉県,久喜市,埼玉県久喜市上町3番4号,,1,まいすまい久喜店,埼玉県久喜市,\n株式会社エヌ・アイ・エス,神奈川県,海老名市,神奈川県海老名市河原口2丁目2-38,,1,シャインスター,海老名市・綾瀬市,\n株式会社デザインライフ,岡山県,岡山市,岡山県岡山市北区今3丁目9-12ピュアライフ今1F101号室,,1,DeLiE デリエ,岡山県岡山市北区,\n原建販,岐阜県,上市白鳥町,岐阜県郡上市白鳥町為真201-78,,1,ここくらし,岐阜県郡上市,\n平林建築工房株式会社,兵庫県,赤穂市,兵庫県赤穂市加里屋26-4,,1,ラフォーレエステート,兵庫県赤穂市・上郡町,\n株式会社モットハウス,愛知県,刈谷市,愛知県刈谷市一ツ木町4-9-12,,1,モットハウス不動産,愛知県刈谷市・知立市（安城市）,\n丸什本間建設株式会社,北海道,釧路町,北海道釧路郡釧路町桂木5丁目16番地,,1,昴不動産,北海道釧路市・北海道釧路郡釧路町,\n有限会社 河村総合建築,徳島県,勝浦町,徳島県勝浦郡勝浦町棚野鍛冶地9-4,,1,やまもも不動産,徳島県徳島市,\n有限会社アルヴィス,茨城県,つくば市,茨城県つくば市さくらの森10-5 AK-styleII 2B,,1,エリアサーチつくば,茨城県つくば市,\n株式会社Hearts建築工房,埼玉県,北本市,埼玉県北本市中丸7-365,,1,Hearts不動産,埼玉県北本市・桶川市,\nEC南部コーポレーション株式会社,岩手県,奥州市,岩手県奥州市水沢佐倉河字慶徳71番地 EC慶徳ビル2階,,1,とちふる,岩手県奥州市・胆沢郡金ケ崎町,\n株式会社cosha,愛媛県,松山市,愛媛県松山市朝生田町七丁目2番24号,,1,コーシャ不動産,愛媛県松山市,\n株式会社 小林新建,大阪府,和泉市,大阪府和泉市和気町3-6-4,,1,スマイルワンホーム,大阪府和泉市・泉北郡忠岡町（泉大津市・岸和田市・堺市南区）,\n株式会社ルク・ルクホーム,広島県,広島市,広島県広島市東区若草町2-16,,1,株式会社ルク・ルクホーム,広島市東区,\nリベルタ企画,福岡県,久留米市,福岡県久留米市小森野六丁目18-21,,1,リベルタ不動産,福岡県久留米市,\nSS建築デザイン室有限会社,岩手県,花巻市,岩手県花巻市湯本2-54-8,,1,はなとちと,岩手県花巻市,\n株式会社村上組,青森県,弘前市,青森県弘前市大字藤代一丁目2番地1,,1,マルマン不動産,青森県弘前市,\n株式会社アフィット不動産,宮崎県,宮崎市,宮崎県宮崎市大塚町権現昔769 タクミヤモール2F C店舗,,1,アフィット不動産,宮崎県宮崎市,\n株式会社リアルターソリューションズ,滋賀県,草津市,滋賀県草津市南草津2-1-7 ラクーンビル1F,,1,リライト不動産,草津市・栗東市・守山市,\n株式会社ハイランド,兵庫県,神戸市,兵庫県神戸市北区山田町小部字西ノ岡谷16−1,,1,ココサト,兵庫県神戸市北区,\n株式会社藤本工務店,兵庫県,小野市,兵庫県小野市敷地町1603-1,,1,いえとち工房 不動産事業部,兵庫県小野市・加東市・三木市・西脇市・加西市,\n有限会社サンブルーサン,広島県,東広島市,広島県東広島市西条町大沢1140,,1,サンブルー不動産,広島県東広島市,\nしんせつハウス株式会社,静岡県,磐田市,静岡県磐田市中泉2443-1,,1,しんせつハウス不動産,静岡県磐田市,\nサンキホーム有限会社,岐阜県,可児市,岐阜県可児市広見2363-6,,1,みつかるホーム,可児市、美濃加茂市、加茂郡富加町、 加茂郡八百津町、可児郡御嵩町,\n有限会社タクミ,広島県,福山市,広島県福山市駅家町万能倉1246番地5,,1,takumi不動産,広島県福山市北部（府中市主要部）,\n株式会社an cube,大阪府,和泉市,大阪府和泉市いぶき野2丁目9番6号,,1,アンキューブ不動産,大阪府和泉市,\n株式会社佐元工務店,宮城県,仙台市,宮城県仙台市若林区古城三丁目14番15号,,1,佐元不動産,宮城県仙台市若林区,\n株式会社machinami,島根県,出雲市,島根県出雲市渡橋町824番地1,,1,マチナミ不動産,島根県出雲市,\n株式会社サンヨークリエイト,大阪府,大阪市,大阪府大阪市鶴見区安田4丁目3-19,,1,つるみベース,大阪市鶴見区,\nM図建築工房株式会社,宮崎県,宮崎市,宮崎県宮崎市本郷北方3643-1,,1,mokmok不動産,宮崎県宮崎市,\n株式会社しずまち不動産,静岡県,静岡市,静岡市駿河区大谷2丁目25‐24,,1,物件牧場,静岡市駿河区,\n有限会社獅子倉工務店,埼玉県,朝霞市,埼玉県朝霞市溝沼7-4-53,,1,ししくら不動産,埼玉県朝霞市,\nトモノ不動産株式会社,長野県,佐久穂町,長野県南佐久郡佐久穂町海瀬355,,1,トモノ不動産,長野県佐久市・北佐久郡・南佐久郡佐久穂町・小諸市,\n株式会社リマド不動産,愛知県,一宮市,愛知県一宮市大和町宮地花池字高見12番地1,,1,株式会社 リマド不動産,愛知県一宮市,\n株式会社中澤,鹿児島県,鹿児島市,鹿児島県鹿児島市西別府町2995-5,,1,なかざわ不動産,鹿児島県鹿児島市一部,\n杢る株式会社,東京都,練馬区,東京都練馬区貫井3-20-11,,1,る不動産,東京都練馬区一部,\n株式会社エルハウス,長野県,茅野市,長野県茅野市宮川1387−9AIビル2F,,1,エル不動産,長野県茅野市・諏訪市・下諏訪町・原村・富士見町・千曲市・坂城町,\n日本住建株式会社,愛知県,安城市,愛知県安城市城南町1-1-1,,1,安城すみたつ不動産,愛知県安城市,\n田中建設株式会社,福井県,越前市,福井県越前市本保町21号10番地,,1,福来不動産,福井県越前市・鯖江市,\n株式会社大之木ダイモ,広島県,呉市,広島県呉市中央3丁目8-21,,1,大之木ダイモ 不動産課,広島県呉市,\n株式会社トータルホーム,岡山県,岡山市,岡山県岡山市北区西辛川323-16,,1,MOMO不動産販売,岡山市北区,\n株式会社シアーズホームバース,福岡県,大野城市,福岡県大野城市乙金3丁目24番1号 イオン乙金店南街区内,,1,,福岡県大野城市・春日市・太宰府市,\n株式会社アラカワ,大阪府,堺市,大阪府堺市堺区松屋町2-46-3,,1,アラカワ不動産,大阪府堺市堺区,\n株式会社サンモルト,広島県,福山市,広島県福山市鞆町後地26-125,,1,サンモルト不動産,広島県福山市南部,\n株式会社市兵衛,大阪府,和泉市,大阪府和泉市はつが野一丁目44番5,,1,いちや,大阪府泉州・堺市・南河内,\n株式会社福さん,大阪府,大阪市,大阪府大阪市城東区今福西1丁目9-7,,1,福さん不動産,大阪府大阪市城東区,\n株式会社マチリブ不動産,鳥取県,米子市,鳥取県米子市両三柳255-8,,1,マチリブ不動産,鳥取県米子市・鳥取市・島根県出雲市・松江市,\n株式会社HORI建築,京都府,福知山市,京都府福知山市字土1117番地の122,,1,ジブン不動産,京都府福知山市・綾部市・舞鶴市,\n有限会社堀内建材,長野県,須坂市,長野県須坂市墨坂南1-14-17,,1,SUMAITE不動産,長野県須坂市・高山村・長野市（一部）・小布施町,\n有限会社西川技建工業,滋賀県,長浜市,滋賀県長浜市高月町西阿閉1414,,1,あおい不動産,滋賀県長浜市,\n株式会社リキュー,愛知県,西尾市,愛知県西尾市永吉3丁目109,,1,RIKYU不動産,愛知県西尾市,\n株式会社三建,兵庫県,加古川市,兵庫県加古川市加古川町溝之口584,,1,SANKEN不動産,兵庫県加古川市一部,\n宮原建工株式会社,千葉県,船橋市,千葉県船橋市南本町1-12,,1,ひまわりエステート,千葉県船橋市南部,\n株式会社豊田,埼玉県,吉川市,埼玉県吉川市三輪野江1375,,1,ゆたかた不動産,吉川市･三郷市,\n株式会社エッジウェア,東京都,渋谷区,東京都渋谷区南平台町2-6 南平台町ヒルス101,,1,エッジウェアエステート,東京都渋谷区一部・目黒区一部,\n翔ハウジング関東開発株式会社,神奈川県,相模原市,神奈川県相模原市南区相模大野3-19-11,,1,翔不動産,神奈川県相模原市南区,\nアンデハウス株式会社,大阪府,泉南市,大阪府泉南市樽井2丁目23-20,,1,あんで不動産,大阪府泉南市、阪南市、岬町,\n株式会社ファイブセンス,岐阜県,高山市,岐阜県高山市山田町295-1,,1,マッチングエステート,高山市（荘川町除く）・飛騨市古川町のみ,\n株式会社ビリーブ,兵庫県,神戸市,兵庫県神戸市中央区磯辺通2丁目2-10-1003 (one knot tradesビル10F),,1,REC+（レクタス）神戸,兵庫県神戸市,\n株式会社TRUNK 不動産,愛知県,豊田市,愛知県豊田市勘八町長根46-15,,1,TRUNK不動産｜トランク不動産,愛知県豊田市,\n平林建設株式会社,千葉県,大多喜町,千葉県夷隅郡大多喜町森宮109-1,,1,ふらっと不動産,夷隅郡大多喜町・御宿町・いすみ市・勝浦市・睦沢町・長南町,\n株式会社M.Peaceful建築,大阪府,貝塚市,大阪府貝塚市麻生中735,,1,ぴーすふる不動産,大阪府貝塚市・泉佐野市・熊取町,\n株式会社SAFE,島根県,松江市,島根県松江市西津田6丁目1-45,,1,いいぷらん不動産,島根県松江市,\nグリーンエコ建設株式会社,大阪府,岸和田市,大阪府岸和田市岡山町56-2,,1,GREEN ECO 不動産 岸和田店,大阪府岸和田市、和泉市,\n株式会社rosetta,大阪府,池田市,大阪府池田市満寿美町1-24 1F,,1,North Label,大阪府池田市,\n株式会社グリーンハウザー,宮城県,仙台市,宮城県仙台市宮城野区中野字上小袋田18番1,,1,住むっちゃ,宮城県仙台市宮城野区・多賀城市,\n株式会社ヒノキヤグループ まいすまいカンパニー,静岡県,静岡市,静岡県静岡市葵区新伝馬2丁目3-8,,1,まいすまい静岡店,静岡県静岡市葵区,\n有限会社田中住プランニング,千葉県,八千代市,千葉県八千代市吉橋1833-1,,1,タナジュウハウジング,千葉県八千代市,\n株式会社ファーストステージ,茨城県,水戸市,茨城県水戸市常磐町1丁目1番地9号 FSビル2F,,1,,茨城県水戸市・ひたちなか市,\n株式会社秋田宅建不動産,大阪府,東大阪市,大阪府東大阪市中石切町2-9-2,,1,秋田宅建不動産,大阪府東大阪市一部,\n株式会社エース不動産,兵庫県,川西市,兵庫県川西市久代5丁目2-4,,1,エース不動産,兵庫県川西市,\n株式会社ベルウッドデザイン,東京都,八王子市,東京都八王子市追分町21-14メゾンゆうしん1F,,1,はちくる不動産,八王子市の一部,\n株式会社みずほ不動産,京都府,京都市,京都府京都市上京区浄福寺通丸太町上る中務町486−129コスモ ガーデン 二條104,,1,みずほ不動産,京都府上京区,\n株式会社森組,富山県,南砺市,富山県南砺市荒木505番地の1,,1,森の不動産,富山県南砺市・砺波市・小矢部市,\n株式会社プロテクトワン,兵庫県,神戸市,兵庫県神戸市西区北別府4丁目14-2,,1,ぷろわん,兵庫県神戸市垂水区,\nファーストステップ株式会社,宮崎県,宮崎市,宮崎県宮崎市千草町5-18エ・パングルビル1階,,1,ファーストステップ,宮崎県宮崎市,\n株式会社田中建設,香川県,三豊市,香川県三豊市高瀬町比地1389-1,,1,たなけん不動産,香川県三豊市・観音寺市,\nヤマトカンキョウ株式会社,佐賀県,佐賀市,佐賀県佐賀市大和町大字尼寺926番地,,1,すずる不動産,佐賀県佐賀市北部,\n株式会社ササキハウジングカンパニー,青森県,八戸市,青森県八戸市南類家3-7-25,,1,不動産のササキ,青森県八戸市、三戸郡南部町,\n塚本産業株式会社,栃木県,真岡市,栃木県真岡市荒町57-18,,1,いちごの不動産,栃木県真岡市・芳賀郡益子町・芳賀町・市貝町,\n株式会社丸山工務店,東京都,江東区,東京都江東区東砂3-15-7,,1,エルスリー,東京都江東区,\n株式会社イワベニ（ジオリーブグループ）,岩手県,盛岡市,〒020-0133 岩手県盛岡市青山一丁目18-8,,1,くらすべ事業部,岩手県盛岡市,\n株式会社アサダホーム設備,大阪府,東大阪市,大阪府東大阪市四条町6-3,,1,,東大阪市（西部エリア）,\n株式会社樹工房,山口県,宇部市,山口県宇部市際波337番地3,,1,樹工房不動産,山口県宇部市、山陽小野田市、山口市の一部（山口市阿知須（あじす）のみ）,\n株式会社Rain.Builder,大阪府,大阪市,大阪府大阪市中央区久太郎町1-5-31-308,,1,テンポアール,大阪府大阪市中央区,\n仲小路不動産株式会社,秋田県,秋田市,秋田県秋田市中通二丁目1番22号,,1,仲小路不動産,秋田県秋田市,\n大誠ホーム株式会社,大阪府,東大阪市,大阪府東大阪市大蓮北1-4−11,,1,,大阪府東大阪市西部,\n株式会社リフト,福岡県,北九州市,福岡県北九州市門司区松原2丁目2番22号,,1,リフトフドウサン,福岡県北九州市門司区,\n株式会社奈良技建,東京都,練馬区,東京都練馬区大泉町2-56-5,,1,NARASITE,東京都練馬区（2026/8/10～板橋区・北区・豊島区・新宿区・中野区は収集なし,\n株式会社SOULMATE,神奈川県,藤沢市,神奈川県藤沢市藤沢1061-3望月ビル4F,,1,ソウルメイト不動産,神奈川県藤沢市,\n有限会社エムジーシステム,香川県,善通寺市,香川県善通寺市中村町1393番地2,,1,,香川県仲多度郡琴平町、善通寺市、丸亀市,\n三和ペイント株式会社,大阪府,大阪市,大阪府大阪市淀川区西宮原1丁目8番10号,,1,住まい探しのミカタ,大阪府高槻市,\n株式会社オオサワホーム,長野県,松本市,長野県松本市野溝西2丁目9-58,,1,Renokura（リノクラ）不動産,長野県松本市、塩尻市、安曇野市,\n株式会社齊藤建設,埼玉県,鶴ヶ島市,埼玉県鶴ヶ島市五味ヶ谷152-10,,1,,埼玉県鶴ヶ島市,\n株式会社HARMONY,三重県,津市,三重県津市藤方1036番1,,1,HARMONY不動産,三重県津市,\n株式会社明治住設,埼玉県,春日部市,埼玉県春日部市新川235-1,,1,住まいのみかた.com,埼玉県春日部市,\n株式会社ジツダヤ,愛知県,名古屋市,愛知県名古屋市中区大須4-14-26ジツダビル7F,,1,とんぼ不動産,愛知県名古屋市昭和区,\n株式会社喜助,茨城県,土浦市,茨城県土浦市城北町18-7,,1,,茨城県土浦市,\n株式会社ノザワ,青森県,八戸市,青森県八戸市西白山台6-9-45,,1,青森の家さがし,青森県八戸市,\n三祐木材株式会社,兵庫県,神戸市,兵庫県神戸市須磨区多井畑池の奥上11-1,,1,三祐不動産,兵庫県神戸市須磨区,\nジューテックホーム株式会社,神奈川県,横浜市,神奈川県横浜市都筑区新栄町4-1,,1,,神奈川県横浜市都筑区or横浜市港北区,\n株式会社横浜ホームビルド,神奈川県,横浜市,神奈川県横浜市都筑区茅ヶ崎南3-1-42,,1,つづき不動産,神奈川県横浜市都筑区,\n株式会社リフォームアップ,東京都,板橋区,東京都板橋区徳丸1-24-19,,1,Sumusubi不動産,東京都板橋区,\n有限会社森田建設,大阪府,枚方市,大阪府枚方市藤阪東町二丁目15-1,,1,アルクハウス不動産,大阪府枚方市一部、京都府京田辺市一部,\n株式会社アーバンインテリア,福岡県,福岡市,福岡県福岡市中央区白金1-3-8アバンス薬院2階,,1,住まい再生ラボ,福岡県福岡市中央区,\nスクールバス不動産株式会社,大阪府,大阪市,大阪市中央区道修町1丁目3−1 ディライト北浜ビル6F,,1,SB-Realty,大阪府大阪市中央区,\n株式会社なかむら総建,千葉県,白子町,千葉県長生郡白子町浜宿378,,1,なかむら不動産,千葉県茂原市・大網白里市,\n株式会社サンホームズ,愛知県,幸田町,愛知県額田郡幸田町大字久保田字釜谷7-26,,1,共感住宅ray-out 不動産事業部,愛知県岡崎市・幸田町,\n株式会社リノベース,山形県,山形市,山形県山形市清住町2-4-16,,1,山形 不動産＆住宅の情報館,山形県山形市、天童市、東根市、寒河江市、上山市、南陽市、山辺町、中山町,\n株式会社池田商店,北海道,帯広市,北海道帯広市西18条北1丁目17,,1,とかちつなぐ不動産,北海道帯広市、河西郡芽室町、幕別町札内、河東郡音更町,\n株式会社KENSHOW,埼玉県,熊谷市,埼玉県熊谷市原島1149-1,,1,On Fleek Estate,埼玉県熊谷市、（深谷市）,\n天建株式会社,愛知県,名古屋市,愛知県名古屋市中区錦二丁目9番14号 伏見スクエアビル3F,,1,,愛知県名古屋市千種区,\n株式会社木の彩,石川県,かほく市,石川県かほく市高松ノ63-2,,1,きのいろ不動産,石川県かほく市、河北郡津幡町、羽咋郡宝達志水町、羽咋市,\nシーダーホームズ株式会社,石川県,金沢市,石川県金沢市窪6丁目112番2,,1,こっとり不動産,石川県金沢市,\n株式会社コンクスハウジング,群馬県,高崎市,群馬県高崎市問屋町3丁目9-5,,1,コンクス不動産,群馬県高崎市,\n株式会社GRANDILL,神奈川県,相模原市,神奈川県相模原市緑区二本松3−19−2,,1,GRANDILL,神奈川県相模原市緑区,\n株式会社サンワーク,宮城県,仙台市,宮城県仙台市泉区野村字天王前2番地1,,1,ハレイエ,仙台市泉区一部、富谷市,\n有限会社太陽商事,愛知県,豊橋市,愛知県豊橋市新栄町字新田中64-1,,1,街の不動産 みっけ！,愛知県豊橋市,\n藤絹商事株式会社,鹿児島県,鹿児島市,鹿児島県鹿児島市下荒田1丁目2-8,,1,ストックランド不動産,鹿児島県鹿児島市一部,\n夢のなかまたち株式会社,神奈川県,相模原市,神奈川県相模原市中央区横山台2-13-1-1F,,1,ハウスドゥ 相模原横山台店,相模原市中央区,\nエイチエスシー株式会社,神奈川県,横須賀市,神奈川県横須賀市吉井4-6-10,,1,cou cou house,横須賀市一部,\n株式会社CloverHome,東京都,小平市,東京都小平市花小金井6-16-8,,1,,東京都武蔵野市,\n株式会社おかけんホーム,滋賀県,彦根市,滋賀県彦根市戸賀町141-2,,1,おかけんホーム,滋賀県彦根市,\n株式会社インデュアホームいわき南,福島県,いわき市,福島県いわき市東田町2丁目14-4,,1,インデュアホームいわき南,福島県いわき市南部・北茨城市・高萩市,\n株式会社アート・宙,三重県,四日市,三重県四日市市北町3番4号,,1,ソラトチ,三重県四日市市,\nサクラホームアシスト株式会社,長野県,長野市,長野県長野市篠ノ井岡田1065番地,,1,サクラ暮らし相談室,長野県長野市,\n株式会社粹家創房,鹿児島県,鹿児島市,鹿児島県鹿児島市春山町1636-9,,1,かごんま不動産,鹿児島県鹿児島市,\n株式会社MORIMOTO,広島県,広島市,広島県広島市中区江波南2丁目9-37,,1,,広島県広島市中区,\n株式会社アート建工 マチリブ不動産,鳥取県,米子市,鳥取県米子市両三柳255-8,,1,,,\n三ツ星ハウジング株式会社,埼玉県,上里町,埼玉県児玉郡上里町七本木3652-2,,1,,埼玉県児玉郡・本庄市,\n株式会社小林創建,長野県,松本市,長野県松本市高宮北5番8号,,1,,長野県松本市,\n石川住建株式会社,茨城県,石岡市,茨城県石岡市北府中2-8-7,,1,,茨城県石岡市・土浦市・かすみがうら市,\n有限会社ツカサ,佐賀県,佐賀市,佐賀県佐賀市末広2丁目13番44号,,1,,佐賀県佐賀市,\n株式会社イサカホーム,茨城県,笠間市,茨城県笠間市赤坂23-16,,1,,,S0064\n株式会社プランニングエステート,東京都,目黒区,東京都目黒区目黒1丁目6番17号-13F,,1,,,S0149\n木楽ホーム株式会社,長野県,東御市,長野県東御市県136-3 クレイン東御ビル,,1,,,S0341\nミライズ不動産株式会社,長野県,上田市,長野県上田市天神三丁目3-6,https://www.me-rise-fudosan.jp/,1,,,S0392\nD-works株式会社,滋賀県,大津市,滋賀県大津市玉野浦4番69号,,1,,,S0414\n株式会社平屋くん,三重県,亀山市,三重県亀山市東丸町524,,1,,,S0415\nNOKKI株式会社,福井県,福井市,福井県福井市定正町102,,1,,,S0417\n株式会社松下建設佐世保支店,長崎県,佐世保市,長崎県佐世保市大和町939番15,,1,トチスマショップ佐世保店,長崎県佐世保市一部、東彼杵郡（波佐見町、川棚町、東彼杵町）,\nファミリーステージ株式会社,熊本県,熊本市,熊本県熊本市中央区水前寺六丁目50-20,,1,,,S0419\n株式会社夢のおてつだい,愛知県,豊田市,愛知県豊田市元宮町5丁目57-3,,1,,,S0421\nホライズン株式会社,広島県,広島市,広島県広島市南区段原南1-10-8,,1,ホライズン,広島県広島市・呉市（音戸・倉橋は除く）,S0423\n株式会社パートナーズホーム,愛知県,豊橋市,愛知県豊橋市東郷町59-2,,1,,愛知県豊橋市東部,S0424\nシェマコンサルタント株式会社,熊本県,熊本市,熊本県熊本市東区東野四丁目8番3号105,,1,,,S0416\n株式会社Linkrop,東京都,中野区,東京都中野区中野2-19-2 リードシー中野ビル3F,,1,Linkrop不動産,,S0361\n";
var APP_HTML_ = "<!doctype html>\n<html lang=\"ja\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"robots\" content=\"noindex,nofollow\"><title>エリア調査シート 入力システム</title>\n<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap\">\n<style>\n:root{--teal:#007482;--teal-l:#E0F2F4;--accent:#FFAB40;--text:#212121;--sub:#595959;--line:#d5dde0;--bg:#F4F7F8;--warn:#b26a00;--warn-bg:#fff8ec;--err:#B00020;\n --f:\"Noto Sans JP\",\"Hiragino Kaku Gothic ProN\",Meiryo,sans-serif}\n*{box-sizing:border-box}\n[hidden]{display:none!important}\nbody{margin:0;font-family:var(--f);color:var(--text);background:var(--bg);line-height:1.7;font-size:16px}\nheader.top{background:var(--teal);color:#fff;padding:12px 16px;position:sticky;top:0;z-index:10;display:flex;gap:12px;align-items:center;flex-wrap:wrap}\nheader.top h1{font-size:1.05rem;margin:0;flex:1;min-width:200px}\nmain{max-width:980px;margin:0 auto;padding:20px 16px 80px}\nbutton,.btn{font:inherit;cursor:pointer;border:0;border-radius:999px;padding:10px 20px;background:var(--accent);color:var(--text);font-weight:700;text-decoration:none;display:inline-block;min-height:44px}\nbutton.ghost,.btn.ghost{background:#fff;color:var(--teal);border:2px solid var(--teal)}\nheader button.ghost{background:transparent;color:#fff;border-color:#fff}\nbutton:disabled{opacity:.5;cursor:default}\ninput,select{font:inherit;width:100%;padding:10px 12px;border:1px solid #aab7bb;border-radius:8px;background:#fff;min-height:44px}\ninput:focus,select:focus,button:focus-visible{outline:3px solid var(--teal);outline-offset:1px}\n.card{background:#fff;border-radius:14px;padding:20px;margin-bottom:16px;box-shadow:0 1px 0 rgba(0,0,0,.04)}\n.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}\n.grow{flex:1;min-width:160px}\n.chip{display:inline-block;border-radius:999px;padding:2px 12px;font-size:.8125rem;font-weight:700;background:var(--teal-l);color:var(--teal)}\n.chip.need{background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn)}\n.msg{color:var(--err);font-size:.9375rem;margin-top:8px}\n.note{font-size:.8125rem;color:var(--sub)}\n.item{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--line)}\n.item:last-child{border:0}.item b{font-size:1.05rem}\ndetails.sec{background:#fff;border-radius:14px;margin-bottom:12px;overflow:hidden}\ndetails.sec>summary{cursor:pointer;padding:14px 18px;font-weight:700;background:var(--teal);color:#fff;list-style:none;display:flex;justify-content:space-between;gap:8px}\ndetails.sec>summary::-webkit-details-marker{display:none}\ndetails.sec .body{padding:8px 18px 18px}\n.field{padding:12px 0;border-bottom:1px solid #eef2f3}.field:last-child{border:0}\n.field label{font-weight:500;display:block;margin-bottom:4px}\n.req{font-size:.75rem;background:var(--warn-bg);color:var(--warn);border:1px solid var(--warn);border-radius:4px;padding:0 6px;margin-left:6px;font-weight:700}\n.field.need input{border-color:var(--warn);background:var(--warn-bg)}\n.field.bad input{border-color:var(--err)}\n.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}\n.cols span{font-size:.75rem;color:var(--sub);display:block}\n.hint{font-size:.8125rem;color:var(--sub);margin-top:4px}\n.err{font-size:.8125rem;color:var(--err);margin-top:4px}\n.imgbox{display:flex;gap:12px;align-items:center;flex-wrap:wrap}\n.imgbox img{max-height:90px;max-width:160px;border:1px solid var(--line);border-radius:6px;background:#fff}\n.imgbox input[type=file]{display:none}\n.frlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 14px;max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:10px;background:#fff}\n.frrow{display:flex;gap:8px;align-items:flex-start;font-weight:400;cursor:pointer}\n.frrow b{font-weight:600}\n.tbl{margin-top:10px;border:1px solid var(--line);border-radius:10px;padding:10px;background:#fff;overflow-x:auto}\n.tbl table{border-collapse:collapse;font-size:.8125rem}\n.tbl td,.tbl th{border:1px solid var(--line);padding:0}\n.kwl .kwr{display:grid;grid-template-columns:auto minmax(9em,1.6fr) 1fr 1fr 1fr auto;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}.kwl .kwh{font-size:.8125rem;color:var(--sub);border-bottom:2px solid var(--line)}.kwl .kwr.off input[type=text]{opacity:.45}.kwl .kwt{display:flex;align-items:center;gap:4px}.kwl .kwt input{flex:1;min-width:6em}@media (max-width:640px){.kwl .kwr{grid-template-columns:auto 1fr 1fr auto}.kwl .kwh{display:none}.kwl .kwt{grid-column:2/4}}\n.stn-ed input{width:11em;text-align:left!important}.stn-ed td:nth-child(4) input{width:6em;text-align:right!important}.tbl input{width:4.5em;border:0;padding:6px 4px;text-align:right;min-height:32px}\n.tbl th input{font-weight:700;background:var(--teal-l);text-align:center;width:5.5em}\n.tbl .warn{color:#B00020;font-size:.8125rem;margin:6px 0}\n.field.off{opacity:.45}\n.imgbox .paste{border:2px dashed var(--teal);border-radius:10px;padding:10px 14px;font-size:.875rem;color:var(--teal);background:var(--teal-l);cursor:pointer;min-height:44px;display:flex;align-items:center}\n.imgbox .paste:focus{outline:3px solid var(--teal)}\n.tbl{width:100%;border-collapse:collapse}.tbl td{padding:10px 6px;border-bottom:1px solid var(--line);vertical-align:middle}\nlabel.chk{display:flex;gap:8px;align-items:center;min-height:44px}label.chk input{width:auto;min-height:0}\n#miss{margin:0;padding-left:1.2em;font-size:.875rem}\n#miss li{margin:2px 0}\n#saved{font-size:.875rem}\n@media (max-width:640px){main{padding:12px 12px 80px}.card{padding:14px}}\n</style></head><body>\n<header class=\"top\"><h1 id=\"title\">エリア調査シート 入力システム</h1><span id=\"hstat\" class=\"chip\" hidden></span><span id=\"saved\"></span>\n<span id=\"who\" class=\"note\" style=\"color:#cfeaee\"></span>\n<button class=\"ghost\" id=\"navlist\" hidden>一覧</button><button class=\"ghost\" id=\"navfr\" hidden>加盟店</button><button class=\"ghost\" id=\"navset\" hidden>設定</button></header>\n<main id=\"main\"><div class=\"card\"><p class=\"note\">読み込み中…</p></div></main>\n<script>\nvar CLIENT_BUILD = 'b589f3f7';\nvar imgs = {}, autoHouseholds = null, lastImg = null, cur = null, dirty = {}, timer = null, saving = false, meta = [], vals = {}, PREFS = [];\nvar $ = function (id) { return document.getElementById(id); };\nfunction el(tag, attrs, kids) {\n  var e = document.createElement(tag);\n  Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); });\n  (kids || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });\n  return e;\n}\nfunction call(name, args, ok, fail) {\n  busy(true);\n  var r = google.script.run.withSuccessHandler(function (res) { busy(false); ok(res); })\n    .withFailureHandler(function (e) { busy(false); var m = String(e && e.message || e).replace(/^Error:\\s*/, ''); if (fail) fail(m); else show(m, true); });\n  r[name].apply(r, args);\n}\nfunction busy(b) { document.body.style.cursor = b ? 'progress' : ''; }\nfunction show(msg, bad) { var m = $('msg'); if (m) { m.textContent = msg; m.className = bad ? 'msg' : 'note'; } else if (bad) { $('main').insertBefore(el('div', { class: 'card' }, [el('p', { class: 'msg', text: msg })]), $('main').firstChild); } }\nfunction setSaved(t, bad) { var s = $('saved'); s.textContent = t; s.style.color = bad ? '#ffd0d0' : '#fff'; }\nfunction chrome(title, inEdit) { $('title').textContent = title; $('hstat').hidden = !inEdit; setSaved(''); ['navlist', 'navfr', 'navset'].forEach(function (i) { $(i).hidden = false; }); }\nfunction armed(btn, label, doIt) {\n  var a = false, orig = btn.textContent;\n  btn.onclick = function () { if (!a) { a = true; btn.textContent = label; setTimeout(function () { a = false; btn.textContent = orig; }, 4000); return; } doIt(); };\n}\nfunction copyText(t, btn) {\n  var done = function () { var o = btn.textContent; btn.textContent = 'コピーしました'; setTimeout(function () { btn.textContent = o; }, 1500); };\n  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { prompt('コピーしてください', t); });\n  else prompt('コピーしてください', t);\n}\n/* 市区町村の入力候補(政令指定都市は「横浜市」と「横浜市中区」の両方)。都道府県を選ぶたびに取得 */\nvar cityCache = {};\nfunction cityList() { var d = document.getElementById('citylist'); if (!d) { d = el('datalist', { id: 'citylist' }); document.body.appendChild(d); } return d; }\nfunction loadCities(pref) {\n  var d = cityList(); d.replaceChildren();\n  if (!pref) return;\n  var fill = function (a) { if (cityList() === d) a.forEach(function (n) { d.appendChild(el('option', { value: n })); }); };\n  if (cityCache[pref]) { fill(cityCache[pref]); return; }\n  google.script.run.withSuccessHandler(function (a) { cityCache[pref] = a; fill(a); }).withFailureHandler(function () {}).api_cities(pref);\n}\nfunction withCities(sel, inp) { inp.setAttribute('list', 'citylist'); var h = sel.onchange; sel.addEventListener('change', function () { loadCities(sel.value); }); if (sel.value) loadCities(sel.value); }\nfunction prefSelect(sel) { var s = el('select', {}); [''].concat(PREFS).forEach(function (p) { var o = el('option', { value: p, text: p || '都道府県' }); if (p === sel) o.selected = true; s.appendChild(o); }); return s; }\n\n/* ---- 一覧(会社 > エリア) ---- */\nfunction viewList() {\n  cur = null; chrome('会社とエリアの一覧', false);\n  call('api_list', [], function (r) {\n    var wrap = el('div', {});\n    var add = el('div', { class: 'card' }, [el('h2', { text: '新しい会社を追加', style: 'margin-top:0;font-size:1.1rem' })]);\n    var c1 = el('input', { id: 'nc', placeholder: '先方の会社名(例: 株式会社○○)' }), sel = prefSelect(''), c3 = el('input', { id: 'ncity', placeholder: '市区町村(例: 上田市 / 横浜市中区)' });\n    sel.id = 'np'; withCities(sel, c3);\n    var pat = el('select', { id: 'npat' }, [el('option', { value: 'standard', text: '標準' }), el('option', { value: 'station', text: '都会(路線・駅別の物件数)' }), el('option', { value: 'rural', text: '田舎(エリア・物件数・検索ボリュームだけ)' })]);\n    var chips = [], chipBox = el('div', { class: 'row', style: 'margin-top:8px;gap:6px' }), mergeSel = el('select', { id: 'nmerge' }, [el('option', { value: 'separate', text: 'エリアごとに分けて作る(項目ごとに各エリアを並べる)' }), el('option', { value: 'merged', text: '1つのエリアとして合算する(入力は1セット)' })]);\n    var mergeRow = el('div', { class: 'field', style: 'margin-top:10px;max-width:520px', hidden: true }, [el('label', { for: 'nmerge', text: '複数エリアの扱い' }), mergeSel, el('div', { class: 'hint', text: '「合算」は、選んだ市区町村を1つの商圏として扱います(地図・加盟店は全部まとめ、世帯数は入力または合計。年収・価格推移・物件などは1つ目のエリアに1セットだけ入力します)。' })]);\n    var drawChips = function () {\n      chipBox.replaceChildren();\n      chips.forEach(function (c, i) { var b = el('button', { type: 'button', class: 'ghost', text: c + ' ×', style: 'padding:2px 12px;min-height:32px', 'aria-label': c + 'を外す' }); b.onclick = function () { chips.splice(i, 1); drawChips(); }; chipBox.appendChild(b); });\n      mergeRow.hidden = chips.length + (c3.value.trim() && chips.indexOf(c3.value.trim()) < 0 ? 1 : 0) < 2;\n    };\n    var addCity = el('button', { type: 'button', class: 'ghost', text: '市区町村を追加' });\n    addCity.onclick = function () { var v = c3.value.trim(); if (!v) return; if (chips.indexOf(v) < 0) chips.push(v); c3.value = ''; drawChips(); c3.focus(); };\n    c3.oninput = drawChips; c3.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); addCity.onclick(); } };\n    var ab = el('button', { text: '追加して入力を始める' });\n    ab.onclick = function () {\n      if (!c1.value.trim() || !sel.value || (!c3.value.trim() && !chips.length)) { $('msg').textContent = '会社名・都道府県・市区町村を入力してください。'; return; }\n      var all = chips.slice(); if (c3.value.trim() && all.indexOf(c3.value.trim()) < 0) all.unshift(c3.value.trim());   // 入力欄に書いたままの市区町村も含める\n      call('api_create_company', [c1.value, sel.value, all[0], pat.value, all.slice(1), mergeSel.value === 'merged'], function (x) { openArea(x.areaId); });\n    };\n    add.appendChild(el('div', { class: 'row' }, [el('div', { class: 'grow' }, [c1]), el('div', { style: 'width:150px;flex:none' }, [sel]), el('div', { class: 'grow' }, [c3]), ab]));\n    add.appendChild(el('div', { class: 'row', style: 'margin-top:8px' }, [addCity, el('span', { class: 'note', text: '複数のエリアを一緒に作るときは、市区町村を入力して「市区町村を追加」(同じ都道府県で最大10個)' })]));\n    add.appendChild(chipBox); add.appendChild(mergeRow);\n    add.appendChild(el('div', { class: 'field', style: 'margin-top:10px;max-width:420px' }, [el('label', { for: 'npat', text: 'LPのパターン' }), pat, el('div', { class: 'hint', text: '標準: 年収・価格推移・各物件種別・まとめなど一通りを載せるLP。都会: 物件数を路線・駅ごとに入力して載せるLP(物件数は路線・駅の合計)。田舎: 対象エリア・物件数・検索ボリュームだけを載せるLP(年収・価格推移・相場などは入力不要)。会社ごとに決まります。' })]));\n    add.appendChild(el('p', { id: 'msg', class: 'msg' }));\n    wrap.appendChild(add);\n    if (!r.hasUrl) wrap.appendChild(el('div', { class: 'card' }, [el('p', { class: 'msg', text: 'LPのURLを作れません。ウェブアプリとしてデプロイしたあと、「設定」の「LPの公開URL」を入力してください。' })]));\n    else if (r.provisional) wrap.appendChild(el('div', { class: 'card', style: 'border:2px solid #b26a00;background:#fff8ec' }, [el('p', { class: 'note', style: 'color:#5a3600', text: '※いま表示しているLPのURLは「仮」です(この入力システム自身のURLで作っています)。社内の人しか開けない場合があります。お客様に見せるURLにするには、「設定」で「LPの公開URL」(LP用に「全員」でデプロイしたウェブアプリのURL)を入力してください。' })]));\n    if (!r.companies.length) wrap.appendChild(el('div', { class: 'card' }, [el('p', { class: 'note', text: 'まだありません。上のフォームから追加してください。' })]));\n    r.companies.forEach(function (c) { wrap.appendChild(companyCard(c, r)); });\n    $('main').replaceChildren(wrap);\n  });\n}\nfunction companyCard(c, r) {\n  var card = el('div', { class: 'card' }), head = el('div', { class: 'row', style: 'margin-bottom:6px' });\n  var nameEl = el('h2', { text: c.name, style: 'margin:0;font-size:1.15rem;flex:1;min-width:200px' });\n  var ren = el('button', { class: 'ghost', text: '会社名を変更' });\n  ren.onclick = function () {\n    var inp = el('input', { value: c.name, style: 'flex:1;min-width:200px' }), ok = el('button', { text: '保存' });\n    ok.onclick = function () { call('api_rename_company', [c.id, inp.value], function () { viewList(); }); };\n    head.replaceChildren(inp, ok); inp.focus();\n  };\n  var del = el('button', { class: 'ghost', text: '会社を削除' }); armed(del, 'エリアも全部消えます。もう一度押すと削除', function () { call('api_delete_company', [c.id], function () { viewList(); }); });\n  var dup = el('button', { class: 'ghost', text: '複製' });\n  dup.onclick = function () {\n    var inp = el('input', { value: c.name + '（コピー）', style: 'flex:1;min-width:200px', 'aria-label': '複製後の会社名' }), ok = el('button', { text: 'この名前で複製する' }), cancel = el('button', { class: 'ghost', text: 'やめる' });\n    ok.onclick = function () { call('api_duplicate_company', [c.id, inp.value], function (x) { viewList(); }); };\n    cancel.onclick = function () { viewList(); };\n    head.replaceChildren(inp, ok, cancel); inp.focus(); inp.select();\n  };\n  head.appendChild(nameEl); head.appendChild(dup); head.appendChild(ren); head.appendChild(del); card.appendChild(head);\n  if (c.areas.length) card.appendChild(el('p', { class: 'note', style: 'margin:0 0 4px', text: '「複製」で、この会社のエリアと入力内容・画像をそのまま別の会社としてコピーできます(同じエリアで別の会社に提案するときに便利です)。' }));\n  c.areas.forEach(function (a) {\n    var row = el('div', { class: 'item' }, [el('div', { class: 'grow' }, [el('b', { text: a.city }), el('span', { class: 'note', text: '　' + a.pref + '　' }), el('span', { class: 'chip' + (a.done ? '' : ' need'), text: a.status })])]);\n    var ed = el('button', { text: '入力する' }); ed.onclick = function () { openArea(a.id); }; row.appendChild(ed);\n    if (a.url) { row.appendChild(el('a', { class: 'btn ghost', href: a.url, target: '_blank', rel: 'noopener', text: 'LPを開く' }));\n      var cp = el('button', { class: 'ghost', text: 'URLをコピー' }); cp.onclick = function () { copyText(a.url, cp); }; row.appendChild(cp);\n      row.appendChild(el('div', { style: 'flex-basis:100%;word-break:break-all;order:5' }, [el('span', { class: 'note', text: 'LPのURL' + (r.provisional ? '(仮)' : '') + '：' }), el('a', { href: a.url, target: '_blank', rel: 'noopener', style: 'font-size:.875rem', text: a.url })])); }\n    var dl = el('button', { class: 'ghost', text: '削除' }); armed(dl, 'もう一度押すと削除', function () { call('api_delete_area', [a.id], function () { viewList(); }); }); row.appendChild(dl);\n    card.appendChild(row);\n  });\n  var f = el('div', { class: 'row', style: 'margin-top:12px' }), sel = prefSelect(''), ci = el('input', { placeholder: 'エリアを追加(市区町村 例: 東御市 / 横浜市中区)' }), ab = el('button', { class: 'ghost', text: 'エリアを追加' });\n  ab.onclick = function () { if (!sel.value || !ci.value.trim()) { show('都道府県と市区町村を入力してください。', true); return; } call('api_add_area', [c.id, sel.value, ci.value], function (x) { openArea(x.areaId); }); };\n  withCities(sel, ci);\n  f.appendChild(el('div', { style: 'width:150px;flex:none' }, [sel])); f.appendChild(el('div', { class: 'grow' }, [ci])); f.appendChild(ab); card.appendChild(f);\n  return card;\n}\nfunction openArea(id) { location.hash = 'id=' + id; route(); }\n\n/* ---- 入力画面 ---- */\nfunction splitCols(v, n) { var a = String(v || '').split(/[,，]/).map(function (x) { return x.trim(); }); while (a.length < n) a.push(''); return a; }\nfunction joinCols(a) { return a.every(function (x) { return !x.trim(); }) ? '' : a.map(function (x) { return x.trim(); }).join(','); }\nfunction markDirty(k, v) { dirty[k] = v; vals[k] = v; refreshNeed(); setSaved('入力中…'); clearTimeout(timer); timer = setTimeout(flush, 700); }\nfunction flush() {\n  if (saving) { timer = setTimeout(flush, 400); return; }\n  var ch = dirty; dirty = {}; if (!Object.keys(ch).length) return;\n  saving = true; setSaved('保存中…');\n  google.script.run.withSuccessHandler(function (r) {\n    saving = false;\n    document.querySelectorAll('.field').forEach(function (f) { f.classList.remove('bad'); var e = f.querySelector('.err'); if (e) e.remove(); });\n    var bad = Object.keys(r.errors);\n    bad.forEach(function (k) { var f = document.querySelector('[data-k=\"' + k + '\"]'); if (f) { f.classList.add('bad'); f.appendChild(el('div', { class: 'err', text: r.errors[k] + '(この項目は保存されていません)' })); } });\n    setSaved(bad.length ? '保存できない項目があります' : '保存しました ' + new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }), bad.length > 0);\n    loadStatus();\n  }).withFailureHandler(function (e) { saving = false; setSaved('保存に失敗: ' + (e.message || e), true); show('保存に失敗しました: ' + (e.message || e) + '(入力した内容は保存されていません)', true); Object.keys(ch).forEach(function (k) { dirty[k] = ch[k]; }); })\n    .api_save(cur, ch);\n}\nfunction refreshNeed() {\n  document.querySelectorAll('.field[data-req=\"1\"]').forEach(function (f) {\n    var v = vals[f.getAttribute('data-k')], off = (f.getAttribute('data-grp') === 'trend' && !trendOn()) || f.classList.contains('off');\n    if (f.getAttribute('data-k') === 'kw.list') { var kl = []; try { kl = JSON.parse(v || '[]'); } catch (e) { kl = []; } f.classList.toggle('need', kl.some(function (x) { return x.on !== false && x.t && !String(x.v || '').trim(); })); return; }\n    f.classList.toggle('need', !off && (!v || !String(v).replace(/[,，\\s]/g, '')));\n  });\n  document.querySelectorAll('details.sec').forEach(function (d) {\n    var n = d.querySelectorAll('.field.need').length, c = d.querySelector('.cnt');\n    c.textContent = n ? '未入力 ' + n : '入力済み'; c.style.opacity = n ? '1' : '.7';\n  });\n}\nfunction loadStatus() {\n  google.script.run.withSuccessHandler(function (s) {\n    var chip = $('stat'); if (!chip || !cur) return;\n    var n = s.error ? null : s.missing.length;\n    var hs = $('hstat'); hs.hidden = false; hs.textContent = s.error ? '確認できません' : n ? '未入力 ' + n + '件' : '入力完了'; hs.className = 'chip' + (n ? ' need' : '');\n    chip.textContent = s.error ? s.error : n ? '未入力・未取得 ' + n + '件' : '入力完了'; chip.className = 'chip' + (n ? ' need' : '');\n    var ul = $('miss'); ul.replaceChildren();\n    s.missing.slice(0, 40).forEach(function (m) { ul.appendChild(el('li', { text: m.label })); });\n    s.checksNg.forEach(function (c) { ul.appendChild(el('li', { text: '整合性チェックNG: ' + c, style: 'color:#B00020' })); });\n    var pc = $('pinchk'); if (!pc) { pc = el('div', { id: 'pinchk', class: 'note', style: 'margin-top:12px' }); ul.parentNode.appendChild(pc); }\n    pc.replaceChildren();\n    if (s.pins && s.pins.length) {\n      pc.appendChild(el('div', { text: '地図のピンの位置(違っていたら住所を直してください)', style: 'font-weight:700;margin-bottom:4px' }));\n      s.pins.forEach(function (p) {\n        var li = el('div', { style: 'margin:2px 0' });\n        li.appendChild(document.createTextNode((p.kind === 'client' ? '御社' : p.n + '. ' + p.name) + '：' + p.address + ' → '));\n        if (p.lat != null) {\n          li.appendChild(el('a', { href: 'https://www.google.com/maps?q=' + p.lat + ',' + p.lng, target: '_blank', rel: 'noopener', text: '地図で確認(' + (p.source || '') + (p.precise ? '' : '・概算') + ')' }));\n          if (!p.on_map) li.appendChild(el('span', { text: ' ※' + p.why, style: 'color:#B00020' }));\n        } else li.appendChild(el('span', { text: 'ピンなし: ' + p.why, style: 'color:#B00020' }));\n        pc.appendChild(li);\n      });\n    }\n    var t = $('totals'); if (t) t.textContent = s.totals && s.totals.listings_total != null ? '物件総数 ' + s.totals.listings_total + '件 / 仲介単価 約' + s.totals.brokerage + '万円' : '';\n  }).withFailureHandler(function () {}).api_status(cur);\n}\nfunction shrink(file, cb, fail) {\n  if (!/^image\\/(jpeg|png|webp|gif)$/.test(file.type)) { fail('JPEG・PNGなどの画像を選んでください。'); return; }\n  var rd = new FileReader();\n  rd.onerror = function () { fail('画像を読み込めませんでした。'); };\n  rd.onload = function () {\n    var im = new Image();\n    im.onerror = function () { fail('画像を開けませんでした。'); };\n    im.onload = function () {\n      var max = 1600, k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas');\n      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);\n      var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);\n      cb(cv.toDataURL('image/jpeg', 0.82));\n    };\n    im.src = rd.result;\n  };\n  rd.readAsDataURL(file);\n}\nfunction uploadImageFile(f, fl, st, th, sync) {\n  st.textContent = '処理中…'; setSaved('画像をアップロード中…');\n  shrink(fl, function (uri) {\n    th.src = uri; th.hidden = false;\n    google.script.run.withSuccessHandler(function () { imgs[f.k] = true; tables[f.k] = null; sync(); setSaved('画像を保存しました'); loadStatus(); if (isTbl(f.k)) { if (aiReady) readTableAI(f); else if (f.tb) renderTable(f); } })\n      .withFailureHandler(function (e) { st.textContent = '失敗: ' + (e.message || e); setSaved('画像を保存できませんでした', true); }).api_uploadImage(cur, f.k, uri);\n  }, function (m) { st.textContent = m; setSaved(m, true); });\n}\nvar tables = {}, aiReady = false;\nfunction isTbl(k) { return /^inputs\\.(used_house|used_mansion|new_house)\\.heatmap_image$|^inputs\\.price_trend\\.image$/.test(k); }\nfunction isStn(k) { return /\\.station_image$/.test(k); }\nfunction readTableAI(f) {\n  f.tb.replaceChildren(el('p', { class: 'note', text: 'AIで画像から表を読み取っています…(10〜30秒ほどかかります)' }));\n  google.script.run.withSuccessHandler(function (t) { tables[f.k] = t; f.fresh = true; setSaved('AIが表を作りました'); renderTable(f); loadStatus(); })\n    .withFailureHandler(function (e) { renderTable(f, 'AIで読み取れませんでした: ' + (e.message || e) + '。画像のままLPに表示されます。'); }).api_readTable(cur, f.k, true);\n}\nfunction tableEditor(f, t) {\n  var tb = el('table'), head = el('tr', {}, [el('th')]), cin = [], rin = [], cin2 = [];\n  t.cols.forEach(function (c) { var i = el('input', { type: 'text', value: c, 'aria-label': '列見出し' }); cin.push(i); head.appendChild(el('th', {}, [i])); });\n  tb.appendChild(head);\n  t.rows.forEach(function (r, ri) {\n    var i = el('input', { type: 'text', value: r, 'aria-label': '行見出し' }); rin.push(i);\n    var tr = el('tr', {}, [el('th', {}, [i])]), line = [];\n    t.cols.forEach(function (c, ci) { var v = t.cells[ri][ci], x = el('input', { type: 'text', inputmode: 'numeric', value: v === null || v === undefined ? '' : String(v), 'aria-label': r + ' × ' + c }); line.push(x); tr.appendChild(el('td', {}, [x])); });\n    cin2.push(line); tb.appendChild(tr);\n  });\n  var get = function () { return { caption: t.caption || '', cols: cin.map(function (x) { return x.value; }), rows: rin.map(function (x) { return x.value; }), cells: cin2.map(function (l) { return l.map(function (x) { return x.value; }); }) }; };\n  return { node: tb, get: get };\n}\n/* 路線・駅別の物件数: 路線・駅・件数の行を、手入力・追加・削除できる(画像を貼ればAIが入れる) */\nfunction stationEditor(t, onChange) {\n  onChange = onChange || function () {};\n  var tb = el('table', { class: 'stn-ed' }), rows = [];\n  tb.appendChild(el('tr', {}, [el('th', { text: '路線' }), el('th', { text: '駅(から)' }), el('th', { text: '駅(まで)' }), el('th', { text: '物件数' }), el('th')]));\n  function addRow(line, st, n) {\n    var rg = String(st || '').split(/[〜~～]/), a = el('input', { type: 'text', value: line || '', placeholder: '例: JR中央線', 'aria-label': '路線' }), b = el('input', { type: 'text', value: (rg[0] || '').trim(), placeholder: '例: 上田駅', 'aria-label': '駅(から)' }), b2 = el('input', { type: 'text', value: (rg[1] || '').trim(), placeholder: '1駅だけなら空', 'aria-label': '駅(まで)' }),\n      c = el('input', { type: 'text', inputmode: 'numeric', value: n === null || n === undefined ? '' : String(n), 'aria-label': '物件数' }), x = el('button', { type: 'button', class: 'ghost', text: '×', 'aria-label': 'この行を削除', style: 'padding:2px 10px;min-height:32px' });\n    var tr = el('tr', {}, [el('td', {}, [a]), el('td', {}, [b]), el('td', {}, [b2]), el('td', {}, [c]), el('td', {}, [x])]), o = { tr: tr, a: a, b: b, b2: b2, c: c };\n    x.onclick = function () { tr.remove(); rows.splice(rows.indexOf(o), 1); onChange(); };\n    [a, b, b2, c].forEach(function (i) { i.oninput = onChange; });\n    rows.push(o); tb.appendChild(tr);\n  }\n  (t.rows || []).forEach(function (r, i) { addRow(t.lines[i], r, t.cells[i][0]); });\n  if (!rows.length) { addRow('', '', null); addRow('', '', null); addRow('', '', null); }\n  var add = el('button', { type: 'button', class: 'ghost', text: '行を追加' });\n  add.onclick = function () { addRow('', '', null); rows[rows.length - 1].a.focus(); };   // 同じ路線の続きを入力しやすいよう、路線名を引き継ぐ\n  var get = function () { return { caption: t.caption || '', lines: rows.map(function (o) { return o.a.value; }), rows: rows.map(function (o) { var f1 = o.b.value.trim(), f2 = o.b2.value.trim(); return f2 ? (f1 ? f1 + '〜' + f2 : f2) : f1; }), cells: rows.map(function (o) { return [o.c.value]; }) }; };\n  return { node: tb, add: add, get: get };\n}\nvar stnFields = {}, prevs = {}, curPattern = 'standard';\n/** 保存した路線・駅を反映した、他の種別の表を画面にも出す */\nfunction syncStn(synced) {\n  var n = 0;\n  Object.keys(synced || {}).forEach(function (k) { tables[k] = synced[k]; n++; if (stnFields[k] && stnFields[k].tb && !stnFields[k].stDirty) { stnFields[k].fresh = false; renderStation(stnFields[k]); } });   // 入力中(未保存)の表は、書き換えない\n  return n;\n}\nfunction renderStation(f, errMsg) {\n  var box = f.tb; box.replaceChildren();\n  if (errMsg) box.appendChild(el('p', { class: 'warn', text: errMsg }));\n  var t = tables[f.k] || { lines: [], rows: [], cells: [] };\n  var msg = el('span', { class: 'note' }), ed = stationEditor(t, function () {   // 入力すると、少し待って自動で保存する(「保存」を押し忘れて消えないように)\n    f.stDirty = true; f.stVer = (f.stVer || 0) + 1; msg.textContent = '入力中…'; msg.className = 'note';\n    clearTimeout(f.stTimer); f.stTimer = setTimeout(function () { f.stSave(true); }, 900);\n  });\n  f.stDirty = false; clearTimeout(f.stTimer);\n  f.stSave = function (auto) {\n    clearTimeout(f.stTimer); var ver = f.stVer || 0; msg.textContent = '保存中…'; msg.className = 'note';\n    google.script.run.withSuccessHandler(function (r) {\n      tables[f.k] = r.table; prevs[f.k] = true; var n = syncStn(r.synced);\n      if ((f.stVer || 0) === ver) f.stDirty = false;   // 保存中にさらに入力していたら、その分は次の保存で\n      msg.textContent = '保存しました'; setSaved('保存しました(合計 ' + r.total.toLocaleString('ja-JP') + '件)' + (n ? '。路線・駅を他の' + n + '種別にも反映しました' : ''));\n      if (!auto) { f.fresh = false; renderStation(f); } loadStatus();\n    }).withFailureHandler(function (e) { msg.textContent = (e.message || e) + '(この行は保存されていません)'; msg.className = 'msg'; }).api_saveTable(cur, f.k, ed.get());\n  };\n  box.appendChild(el('p', { class: 'note', text: '路線ごとに、駅の区間(○○駅〜○○駅。1駅だけなら「から」だけ)と、その路線の物件数を入力します。物件数は、ここに入れた件数の合計になります。保存すると、路線・駅が他の物件種別にも反映されます(件数は種別ごとに入力)。' + (tables[f.k] ? '' : '(未保存)') }));\n  var blank = (t.lines || []).filter(function (l) { return !l; }).length;\n  if (blank) {   // 路線名が空の行(余分な行)が混ざっているとき、まとめて削除できる\n    var cb = el('button', { type: 'button', class: 'ghost', text: '路線名が空の' + blank + '行を削除' });\n    cb.onclick = function () {\n      google.script.run.withSuccessHandler(function (r) { Object.keys(r.tables).forEach(function (k) { tables[k] = r.tables[k]; if (stnFields[k]) { stnFields[k].fresh = false; renderStation(stnFields[k]); } }); setSaved('路線名が空の' + r.removed + '行を削除しました'); loadStatus(); })\n        .withFailureHandler(function (e) { msg.textContent = e.message || e; msg.className = 'msg'; }).api_stationCleanup(cur);\n    };\n    box.appendChild(el('p', { class: 'warn' }, [document.createTextNode('路線名が空の行が' + blank + '行あります(面積の区分など、別の表の内容が混ざった行です)。'), cb]));\n  }\n  box.appendChild(el('div', { class: 'tbl' }, [ed.node]));\n  var sv = el('button', { type: 'button', text: '保存' }), rm = el('button', { type: 'button', class: 'ghost', text: '表を削除' }),\n    fo = el('button', { type: 'button', class: 'ghost', text: '他の種別の路線・駅を取り込む' }), un = el('button', { type: 'button', class: 'ghost', text: 'ひとつ前に戻す' });\n  rm.hidden = !tables[f.k]; un.hidden = !prevs[f.k];\n  sv.onclick = function () { f.stSave(false); };\n  fo.onclick = function () {\n    google.script.run.withSuccessHandler(function (r) { tables[f.k] = r.table; prevs[f.k] = true; f.fresh = false; setSaved('他の種別から' + r.added + '行を取り込みました'); renderStation(f); loadStatus(); })\n      .withFailureHandler(function (e) { msg.textContent = e.message || e; msg.className = 'msg'; }).api_stationFromOthers(cur, f.k);\n  };\n  un.onclick = function () {\n    google.script.run.withSuccessHandler(function (r) { tables[f.k] = r.table; f.fresh = false; setSaved('ひとつ前の表に戻しました'); renderStation(f); loadStatus(); })\n      .withFailureHandler(function (e) { msg.textContent = e.message || e; msg.className = 'msg'; }).api_stationUndo(cur, f.k);\n  };\n  rm.onclick = function () { if (!confirm('この種別の路線・駅の表を削除します。よろしいですか?(「ひとつ前に戻す」では戻せません)')) return; google.script.run.withSuccessHandler(function () { tables[f.k] = null; prevs[f.k] = false; f.fresh = false; renderStation(f); loadStatus(); }).api_deleteTable(cur, f.k); };\n  box.appendChild(el('div', { class: 'imgbox', style: 'margin-top:8px' }, [ed.add, sv, fo, un, rm, msg]));\n}\nfunction renderTable(f, errMsg) {\n  var box = f.tb; if (!box) return; box.replaceChildren();\n  if (errMsg) box.appendChild(el('p', { class: 'warn', text: errMsg }));\n  var t = tables[f.k], isTrend = /price_trend/.test(f.k);\n  if (!imgs[f.k]) return;\n  if (!t) {\n    if (aiReady) { var b = el('button', { class: 'ghost', type: 'button', text: 'AIで画像から作り直す' }); b.onclick = function () { readTableAI(f); }; box.appendChild(b); }\n    else box.appendChild(el('p', { class: 'note', text: '「設定」でAIのAPIキーを入れると、貼った画像から自動で表・グラフを作れます。' }));\n    return;\n  }\n  var ed = tableEditor(f, t), wrap = el('div', { class: 'tbl' }, [ed.node]);\n  if (f.fresh) {\n    box.appendChild(el('p', { class: 'note', text: 'AIが自動で作りました(LPに反映済み)。元の画像と見比べて、違う数字があれば直して「修正を保存」を押してください。' + (isTrend ? 'グラフの値は読み取りによる概算です。' : '') }));\n    (t.warnings || []).forEach(function (w) { box.appendChild(el('p', { class: 'warn', text: '要確認: ' + w })); });\n  } else box.appendChild(el('p', { class: 'note', text: 'AIで作り直し済みです(LPにはこの' + (isTrend ? 'グラフ' : '表') + 'が表示されます)。数字は直接直せます。' }));\n  box.appendChild(wrap);\n  var sv = el('button', { type: 'button', text: '修正を保存' }), rd = el('button', { class: 'ghost', type: 'button', text: 'AIで読み取り直す' }), rm = el('button', { class: 'ghost', type: 'button', text: 'AIの結果をやめて画像のまま使う' }), msg = el('span', { class: 'note' });\n  sv.onclick = function () {\n    google.script.run.withSuccessHandler(function (r) { var w = t.warnings; tables[f.k] = ed.get(); tables[f.k].warnings = w; tables[f.k].cells = tables[f.k].cells.map(function (l) { return l.map(function (x) { return x === '' ? null : Number(String(x).replace(/[,，]/g, '')); }); }); f.fresh = false; setSaved('保存しました'); renderTable(f); loadStatus(); })\n      .withFailureHandler(function (e) { msg.textContent = e.message || e; }).api_saveTable(cur, f.k, ed.get());\n  };\n  rd.onclick = function () { readTableAI(f); }; rd.hidden = !aiReady;\n  rm.onclick = function () { google.script.run.withSuccessHandler(function () { tables[f.k] = null; f.fresh = false; renderTable(f); loadStatus(); }).api_deleteTable(cur, f.k); };\n  box.appendChild(el('div', { class: 'imgbox', style: 'margin-top:8px' }, [sv, rd, rm, msg]));\n}\nfunction imageField(f, wrap) {\n  var st = el('span', { class: 'note' }), th = el('img', { alt: f.l + 'のプレビュー' }), file = el('input', { type: 'file', accept: 'image/*', id: 'f_' + f.k.replace(/\\W/g, '_') });\n  th.hidden = true;\n  var pick = el('label', { class: 'btn ghost', for: file.id, text: '画像を選ぶ' }), del = el('button', { class: 'ghost', text: '削除', type: 'button' });\n  var paste = el('div', { class: 'paste', tabindex: '0', role: 'button', text: 'ここをクリックして Ctrl+V(Macは ⌘V)で貼り付け' });\n  var sync = function () { var has = !!imgs[f.k]; st.textContent = has ? 'アップロード済み' : '未登録'; del.hidden = !has; pick.textContent = has ? '画像を差し替える' : '画像を選ぶ'; vals[f.k] = has ? 'drive:set' : ''; refreshNeed(); };\n  file.onchange = function () { var fl = file.files[0]; if (fl) uploadImageFile(f, fl, st, th, sync); file.value = ''; };\n  paste.onfocus = paste.onclick = function () { lastImg = { f: f, st: st, th: th, sync: sync, box: paste }; paste.style.background = '#fff'; };\n  paste.onblur = function () { paste.style.background = ''; };\n  wrap.addEventListener('click', function () { lastImg = { f: f, st: st, th: th, sync: sync, box: paste }; });\n  del.onclick = function () {\n    var o = {}; o[f.k] = '';\n    google.script.run.withSuccessHandler(function () { imgs[f.k] = false; tables[f.k] = null; th.hidden = true; sync(); if (f.tb) renderTable(f); setSaved('削除しました'); loadStatus(); })\n      .withFailureHandler(function (e) { setSaved('削除できませんでした: ' + (e.message || e), true); }).api_save(cur, o);\n  };\n  wrap.appendChild(el('div', { class: 'imgbox' }, [th, pick, file, paste, del, st])); sync();\n  if (isTbl(f.k)) { f.tb = el('div'); wrap.appendChild(f.tb); renderTable(f); }\n}\n// クリップボードの画像を、最後に選んだ(クリック/フォーカスした)画像欄へ貼り付ける\ndocument.addEventListener('paste', function (e) {\n  if (!lastImg || !cur) return;\n  var items = (e.clipboardData && e.clipboardData.items) || [], file = null;\n  for (var i = 0; i < items.length; i++) if (items[i].kind === 'file' && /^image\\//.test(items[i].type)) { file = items[i].getAsFile(); break; }\n  if (!file) return;\n  if (lastImg.f.grp === 'trend' && !trendOn()) return;\n  e.preventDefault(); uploadImageFile(lastImg.f, file, lastImg.st, lastImg.th, lastImg.sync);\n});\nfunction fmt1(v) { var n = parseFloat(String(v).replace(/[,，％%\\s]/g, '')); return isNaN(n) ? v : n.toFixed(1); }\nfunction trendOn() { return vals['show.price_trend'] !== '0'; }\nfunction applyGroups() {\n  [['trend', trendOn()], ['pins', vals['show.pins'] !== '0'], ['land', vals['show.land'] !== '0'], ['used_house', vals['show.used_house'] !== '0'], ['used_mansion', vals['show.used_mansion'] !== '0'], ['new_house', vals['show.new_house'] !== '0']].forEach(function (g) {\n    var on = g[1];\n    document.querySelectorAll('.field[data-grp=\"' + g[0] + '\"]').forEach(function (f) {\n      f.classList.toggle('off', !on); f.querySelectorAll('input,button,label.btn').forEach(function (x) { if (x.tagName === 'LABEL') x.style.pointerEvents = on ? '' : 'none'; else x.disabled = !on; });\n    });\n  });\n  refreshNeed();\n}\n/* ---- 対象エリアに表示する加盟店(県内の全加盟店をチェックで選ぶ) ---- */\nfunction frPick(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '0', 'data-grp': '' });\n  wrap.appendChild(el('label', { text: f.l }));\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  var box = el('div', { class: 'frpick' }, [el('p', { class: 'note', text: '読み込み中…' })]);\n  wrap.appendChild(box);\n  var items = [], timer2 = null, TIER = { same_city: '同じ市区', adjacent: '隣接', same_prefecture: '県内' };\n  function save() {\n    clearTimeout(timer2);\n    timer2 = setTimeout(function () {\n      var off = items.filter(function (x) { return !x.on; }).map(function (x) { return x.key; });\n      setSaved('保存中…');\n      google.script.run.withSuccessHandler(function () { setSaved('保存しました'); loadStatus(); })\n        .withFailureHandler(function (e) { setSaved('保存できませんでした: ' + (e.message || e), true); }).api_set_franchise_off(cur, off);\n    }, 300);\n  }\n  function draw() {\n    box.replaceChildren();\n    if (!items.length) { box.appendChild(el('p', { class: 'note', text: 'この都道府県の加盟店が「加盟店」に登録されていません。' })); return; }\n    var n = items.filter(function (x) { return x.on; }).length;\n    var cnt = el('span', { class: 'note', text: '表示する加盟店: ' + n + ' / ' + items.length + '社' });\n    var all = el('button', { class: 'ghost', type: 'button', text: 'すべて選ぶ' }), none = el('button', { class: 'ghost', type: 'button', text: 'すべて外す' });\n    all.onclick = function () { items.forEach(function (x) { x.on = true; }); draw(); save(); };\n    none.onclick = function () { items.forEach(function (x) { x.on = false; }); draw(); save(); };\n    box.appendChild(el('div', { class: 'row', style: 'margin-bottom:8px;gap:10px;align-items:center' }, [cnt, all, none]));\n    var list = el('div', { class: 'frlist' });\n    items.forEach(function (x, i) {\n      var ck = el('input', { type: 'checkbox', id: 'frp' + i }); ck.checked = x.on;\n      ck.onchange = function () { x.on = ck.checked; cnt.textContent = '表示する加盟店: ' + items.filter(function (y) { return y.on; }).length + ' / ' + items.length + '社'; save(); };\n      list.appendChild(el('label', { class: 'chk frrow', for: 'frp' + i }, [ck, el('span', {}, [el('b', { text: x.name }), el('span', { class: 'note', text: '  ' + x.city + '・' + (TIER[x.tier] || '') + (x.url ? '' : '・HP未登録') })])]));\n    });\n    box.appendChild(list);\n  }\n  google.script.run.withSuccessHandler(function (r) { items = r.items; draw(); })\n    .withFailureHandler(function (e) { box.replaceChildren(el('p', { class: 'msg', text: '加盟店を読み込めませんでした: ' + (e.message || e) })); }).api_franchise_pick(cur);\n  return wrap;\n}\n/* ---- 物件データの参照元(LPの出典)をチェックで選ぶ・追加する ---- */\nfunction srcPick(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '0', 'data-grp': '' });\n  wrap.appendChild(el('label', { text: f.l }));\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  var box = el('div', { class: 'srcpick' }, [el('p', { class: 'note', text: '読み込み中…' })]), data = null, timer3 = null, noteEl = null, msg = el('span', { class: 'note' });\n  wrap.appendChild(box);\n  function save() {\n    clearTimeout(timer3);\n    timer3 = setTimeout(function () {\n      var sel = data.items.filter(function (x) { return x.on; }).map(function (x) { return x.name; });\n      if (!sel.length) { msg.textContent = '参照元は1つ以上選んでください。'; return; }\n      msg.textContent = ''; setSaved('保存中…');\n      google.script.run.withSuccessHandler(function () { setSaved('保存しました'); loadStatus(); })\n        .withFailureHandler(function (e) { setSaved('保存できませんでした: ' + (e.message || e), true); }).api_sources_set(cur, sel);\n    }, 300);\n  }\n  function draw() {\n    box.replaceChildren();\n    var list = el('div', { class: 'row', style: 'gap:8px 18px;flex-wrap:wrap;align-items:center' });\n    data.items.forEach(function (x, i) {\n      var ck = el('input', { type: 'checkbox', id: 'sp' + i }); ck.checked = x.on;\n      ck.onchange = function () { x.on = ck.checked; upd(); save(); };\n      var item = el('span', { style: 'display:inline-flex;gap:4px;align-items:center' }, [el('label', { class: 'chk', for: 'sp' + i }, [ck, document.createTextNode(x.name)])]);\n      if (!x.builtin) {\n        var rm = el('button', { class: 'ghost', type: 'button', text: '×', title: '一覧から削除', 'aria-label': x.name + 'を一覧から削除', style: 'padding:2px 8px;min-height:28px' });\n        rm.onclick = function () { google.script.run.withSuccessHandler(function () { data.items.splice(i, 1); draw(); save(); }).withFailureHandler(function (e) { msg.textContent = e.message || e; }).api_sources_remove(x.name); };\n        item.appendChild(rm);\n      }\n      list.appendChild(item);\n    });\n    box.appendChild(list);\n    var inp = el('input', { type: 'text', placeholder: '参照元を追加(例: LIFULL HOME\\'S)', 'aria-label': '参照元を追加', style: 'max-width:260px' }), add = el('button', { class: 'ghost', type: 'button', text: '追加' });\n    add.onclick = function () {\n      var n = inp.value.trim(); if (!n) return;\n      google.script.run.withSuccessHandler(function () { if (!data.items.some(function (x) { return x.name === n; })) data.items.push({ name: n, builtin: false, on: true }); else data.items.forEach(function (x) { if (x.name === n) x.on = true; }); draw(); save(); })\n        .withFailureHandler(function (e) { msg.textContent = e.message || e; }).api_sources_add(n);\n    };\n    inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); add.onclick(); } };\n    box.appendChild(el('div', { class: 'row', style: 'margin-top:8px;gap:8px;align-items:center' }, [inp, add, msg]));\n    noteEl = el('p', { class: 'note', style: 'margin-top:6px' }); box.appendChild(noteEl); upd();\n  }\n  function upd() { noteEl.textContent = 'LPの出典: ' + (data.items.filter(function (x) { return x.on; }).map(function (x) { return x.name; }).join('・') || '(未選択)') + '調べ'; }\n  google.script.run.withSuccessHandler(function (r) {\n    data = { items: r.items.map(function (x) { return { name: x.name, builtin: x.builtin, on: r.selected.indexOf(x.name) >= 0 }; }) }; draw();\n  }).withFailureHandler(function (e) { box.replaceChildren(el('p', { class: 'msg', text: '参照元を読み込めませんでした: ' + (e.message || e) })); }).api_sources_get(cur);\n  return wrap;\n}\n/* ---- SUUMOの売却相場を取り込む(地域名から。初めて開いたときは自動で1回) ---- */\nfunction suumoPick(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '0', 'data-grp': '' });\n  wrap.appendChild(el('label', { text: f.l }));\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  var st = el('p', { class: 'note', style: 'margin:8px 0 0' }), btn = el('button', { type: 'button', class: 'ghost', text: 'SUUMOから取り込む' }), box = el('div', { class: 'row', style: 'gap:10px;align-items:center;flex-wrap:wrap' }, [btn]);\n  wrap.appendChild(box); wrap.appendChild(st);\n  var info = null; try { info = JSON.parse(vals['auto.suumo'] || 'null'); } catch (e) { info = null; }\n  function show(i) {\n    st.replaceChildren();\n    if (!i) { st.textContent = 'まだ取り込んでいません。'; return; }\n    if (i.error) { st.appendChild(el('span', { class: 'msg', text: '取り込めませんでした: ' + i.error })); return; }\n    st.appendChild(document.createTextNode('取り込み済み(' + (i.at || '') + '): '));\n    st.appendChild(el('a', { href: i.url, target: '_blank', rel: 'noopener', text: 'SUUMO「' + (i.name || '') + '」のページ' }));\n  }\n  function run(auto) {\n    btn.disabled = true; st.replaceChildren(el('span', { class: 'note', text: 'SUUMOから取り込んでいます…' }));\n    google.script.run.withSuccessHandler(function (r) {\n      btn.disabled = false;\n      if (!r.ok) { show({ error: r.message }); return; }\n      var msg = r.filled + '項目を取り込みました。' + (r.kept ? '(手で入力済みの' + r.kept + '項目は変えていません)' : '') + (r.missing.length ? ' SUUMOに数値が無い項目: ' + r.missing.join('、') : '');\n      setSaved('SUUMOから取り込みました');\n      viewEdit(cur, msg);   // 入力欄に反映して開き直す\n    }).withFailureHandler(function (e) { btn.disabled = false; show({ error: e.message || e }); }).api_suumo_fetch(cur);\n  }\n  btn.onclick = function () { run(false); };\n  show(info);\n  if (!info && !suumoTried[cur]) { suumoTried[cur] = 1; run(true); }   // 初めて開いたときだけ自動で取り込む(失敗しても繰り返さない)\n  return wrap;\n}\nvar suumoTried = {};\n/* 路線・駅別の物件数(画像は使わず、表に直接入力する) */\nfunction stationField(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '0', 'data-grp': f.grp || '' }), lab = el('label', { text: f.l });   // 未入力かどうかは、画面上部の確認(サーバー側)で判定する\n  wrap.appendChild(lab);\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  f.tb = el('div'); wrap.appendChild(f.tb); stnFields[f.k] = f; renderStation(f);\n  return wrap;\n}\n/* 検索キーワード: 行ごとに、表示のチェック・キーワード(自由記載)・月間検索ボリューム・CPCを入力。行の追加・削除ができる */\nfunction kwListField(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '1', 'data-grp': '' }), rows = [], box = el('div', { class: 'kwl' }), list = [];   // 表示する行に、月間検索ボリュームが未入力のものがあれば「未入力」\n  try { list = JSON.parse(vals[f.k] || '[]'); } catch (e) { list = []; }\n  wrap.appendChild(el('label', { text: f.l }));\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  box.appendChild(el('div', { class: 'kwr kwh' }, [el('span', { text: '表示' }), el('span', { text: 'キーワード' }), el('span', { text: '月間検索ボリューム' }), el('span', { text: 'CPC下限(円)' }), el('span', { text: 'CPC上限(円)' }), el('span')]));\n  function save() { markDirty(f.k, JSON.stringify(rows.map(function (o) { return { t: o.t.value.trim(), on: o.on.checked, v: o.v.value.trim(), lo: o.lo.value.trim(), hi: o.hi.value.trim() }; }))); }\n  function addRow(it) {\n    var on = el('input', { type: 'checkbox', 'aria-label': '表示する' }), t = el('input', { type: 'text', value: it.t || '', placeholder: '例: 土地', 'aria-label': 'キーワード' }),\n      v = el('input', { type: 'text', inputmode: 'decimal', value: it.v || '', 'aria-label': '月間検索ボリューム' }), lo = el('input', { type: 'text', inputmode: 'decimal', value: it.lo || '', 'aria-label': 'CPC下限(円)' }),\n      hi = el('input', { type: 'text', inputmode: 'decimal', value: it.hi || '', 'aria-label': 'CPC上限(円)' }), x = el('button', { type: 'button', class: 'ghost', text: '×', 'aria-label': 'この行を削除', style: 'padding:2px 10px;min-height:32px' });\n    on.checked = it.on !== false;\n    var row = el('div', { class: 'kwr' }, [on, el('span', { class: 'kwt' }, [el('span', { class: 'note', text: (vals.city || '○○市') + '　' }), t]), v, lo, hi, x]), o = { on: on, t: t, v: v, lo: lo, hi: hi, row: row };\n    var dim = function () { row.classList.toggle('off', !on.checked); };\n    on.onchange = function () { dim(); save(); }; [t, v, lo, hi].forEach(function (i) { i.oninput = save; });\n    x.onclick = function () { row.remove(); rows.splice(rows.indexOf(o), 1); save(); };\n    dim(); rows.push(o); box.appendChild(row);\n  }\n  list.forEach(addRow);\n  var add = el('button', { type: 'button', class: 'ghost', text: 'キーワードを追加' });\n  add.onclick = function () { addRow({ on: true }); rows[rows.length - 1].t.focus(); save(); };\n  wrap.appendChild(box); wrap.appendChild(add);\n  return wrap;\n}\n/* LPのセクションの並び順: 「↑」「↓」で並び替える(会社に1つ。1つ目のエリアで設定) */\nvar LP_LABELS = { income: '年収', trend: '価格推移', land: '土地', used_house: '中古戸建て', used_mansion: '中古マンション', new_house: '新築戸建て', counts: '物件数', search: '検索ボリューム', summary: '物件総数・売却相場まとめ' };\nfunction lpOrderField(f) {\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': '0', 'data-grp': '' }), box = el('ol', { class: 'lpo', style: 'padding-left:0;list-style:none;margin:8px 0' });\n  var base = curPattern === 'rural' ? ['counts', 'search', 'summary'] : ['income', 'trend', 'land', 'used_house', 'used_mansion', 'new_house', 'search', 'summary'], order = [];\n  try { order = JSON.parse(vals[f.k] || '[]'); } catch (e) { order = []; }\n  order = order.filter(function (x, i) { return base.indexOf(x) >= 0 && order.indexOf(x) === i; });\n  base.forEach(function (x) { if (order.indexOf(x) < 0) order.push(x); });\n  wrap.appendChild(el('label', { text: f.l })); if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  var draw = function () {\n    box.replaceChildren();\n    order.forEach(function (id, i) {\n      var up = el('button', { type: 'button', class: 'ghost', text: '↑', 'aria-label': LP_LABELS[id] + 'を上へ', style: 'padding:2px 12px;min-height:34px' }), dn = el('button', { type: 'button', class: 'ghost', text: '↓', 'aria-label': LP_LABELS[id] + 'を下へ', style: 'padding:2px 12px;min-height:34px' });\n      up.disabled = i === 0; dn.disabled = i === order.length - 1;\n      up.onclick = function () { var t = order[i - 1]; order[i - 1] = id; order[i] = t; save(); draw(); };\n      dn.onclick = function () { var t = order[i + 1]; order[i + 1] = id; order[i] = t; save(); draw(); };\n      box.appendChild(el('li', { class: 'row', style: 'align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--line)' }, [el('b', { text: String(i + 1), style: 'width:1.6em;text-align:right' }), el('span', { text: LP_LABELS[id], style: 'flex:1' }), up, dn]));\n    });\n  };\n  var save = function () { var same = order.join() === base.join(); markDirty(f.k, same ? '' : JSON.stringify(order)); };   // 既定の並びなら、保存しない(空に戻す)\n  var reset = el('button', { type: 'button', class: 'ghost', text: '標準の並びに戻す' });\n  reset.onclick = function () { order = base.slice(); save(); draw(); };\n  draw(); wrap.appendChild(box); wrap.appendChild(reset);\n  return wrap;\n}\nfunction fieldView(f) {\n  if (f.t === 'lporder') return lpOrderField(f);\n  if (f.t === 'kwlist') return kwListField(f);\n  if (f.t === 'stations') return stationField(f);\n  if (f.t === 'frpick') return frPick(f);\n  if (f.t === 'suumo') return suumoPick(f);\n  if (f.t === 'srcpick') return srcPick(f);\n  if (f.t && ['text', 'num', 'pct1', 'date', 'list', 'image', 'bool', 'frpick', 'srcpick', 'suumo', 'stations', 'kwlist', 'lporder'].indexOf(f.t) < 0) {   // この画面が知らない種類の項目(画面が古い)は、入力欄にせず再読み込みを案内する\n    return el('div', { class: 'field', 'data-k': f.k, 'data-req': '0' }, [el('label', { text: f.l }), el('p', { class: 'msg', text: 'この項目は、画面が古いため表示できません。ページを再読み込みしてください。' })]);\n  }\n  var wrap = el('div', { class: 'field', 'data-k': f.k, 'data-req': f.req ? '1' : '0', 'data-grp': f.grp || '' });\n  var v = vals[f.k] || '';\n  if (f.t === 'bool') {\n    var ck = el('input', { type: 'checkbox', id: 'b_' + f.k.replace(/\\W/g, '_') }); ck.checked = v !== '0';\n    ck.onchange = function () { markDirty(f.k, ck.checked ? '1' : '0'); applyGroups(); };\n    wrap.appendChild(el('label', { class: 'chk', for: ck.id, style: 'font-weight:700' }, [ck, document.createTextNode(f.l)]));\n    if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n    return wrap;\n  }\n  var lab = el('label', { text: f.l }); if (f.req) lab.appendChild(el('span', { class: 'req', text: '必須' })); wrap.appendChild(lab);\n  if (f.t === 'image') { imageField(f, wrap); if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d })); return wrap; }\n  if (f.cols) {\n    var parts = splitCols(v, f.cols.length), inputs = [], grid = el('div', { class: 'cols' });\n    f.cols.forEach(function (c, i) {\n      var inp = el('input', { type: 'text', value: parts[i], inputmode: /数|円|件|坪|%/.test(c) && !/名|URL|市/.test(c) ? 'decimal' : 'text', 'aria-label': f.l + ' ' + c });\n      inp.oninput = function () { markDirty(f.k, joinCols(inputs.map(function (x) { return x.value; }))); };\n      inputs.push(inp); grid.appendChild(el('div', {}, [el('span', { text: c }), inp]));\n    });\n    wrap.appendChild(grid);\n  } else {\n    var inp;\n    if (/^(inputs\\.price_trend\\.(city|prefecture)_3y_pct|yearly\\.\\d)$/.test(f.k)) {   // 上昇・下落を選び、数字(%)を入力する(保存は、下落なら「-」付きの数値)\n      var num0 = parseFloat(String(v).replace(/[,，％%\\s]/g, '')), down = !isNaN(num0) && num0 < 0;\n      var sel = el('select', { 'aria-label': f.l + ': 上昇か下落か', style: 'width:6.5em;flex:none' }, [el('option', { value: 'up', text: '上昇' }), el('option', { value: 'down', text: '下落' })]);\n      sel.value = down ? 'down' : 'up';\n      inp = el('input', { type: 'text', inputmode: 'decimal', value: isNaN(num0) ? '' : String(Math.abs(num0)), placeholder: '例: 3.2' });\n      var push = function () {\n        var t = inp.value.trim().replace(/[,，％%\\s]/g, '');\n        if (/^[-−ー－]/.test(t)) { sel.value = 'down'; t = t.replace(/^[-−ー－]+/, ''); inp.value = t; }   // 「-3.2」と入力されたら、下落として扱う\n        markDirty(f.k, t === '' ? '' : (sel.value === 'down' && parseFloat(t) !== 0 ? '-' : '') + t);\n      };\n      inp.oninput = push; sel.onchange = push;\n      inp.setAttribute('aria-label', f.l);\n      wrap.appendChild(el('div', { style: 'display:flex;gap:8px;align-items:center' }, [sel, inp, el('span', { class: 'note', text: '%' })]));\n      if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n      return wrap;\n    }\n    if (f.k === 'prefecture') { inp = prefSelect(v); inp.onchange = function () { markDirty(f.k, inp.value); loadCities(inp.value); }; if (v) loadCities(v); }\n    else {\n      inp = el('input', { type: f.t === 'date' ? 'date' : 'text', value: f.t === 'pct1' ? (v ? fmt1(v) : '') : v, inputmode: (f.t === 'num' || f.t === 'pct1') ? 'decimal' : 'text' });\n      inp.oninput = function () { markDirty(f.k, inp.value); };\n      if (f.k === 'city') inp.setAttribute('list', 'citylist');\n      if (f.t === 'pct1') { inp.placeholder = '例: 38.9'; inp.onblur = function () { if (inp.value.trim()) { var t = fmt1(inp.value); if (t !== inp.value) { inp.value = t; markDirty(f.k, t); } } }; }\n      if (f.k === 'inputs.area.households' && autoHouseholds) inp.placeholder = '自動取得: ' + autoHouseholds.toLocaleString('ja-JP') + '(入力すると、その値を使います)';\n    }\n    inp.setAttribute('aria-label', f.l); wrap.appendChild(inp);\n  }\n  if (f.d) wrap.appendChild(el('div', { class: 'hint', text: f.d }));\n  return wrap;\n}\nfunction viewEdit(id, note) {\n  call('api_get', [id], function (r) {\n    curPattern = r.pattern; cur = r.id; meta = r.fields; vals = r.values; dirty = {}; imgs = r.images || {}; autoHouseholds = r.autoHouseholds; lastImg = null; tables = r.tables || {}; prevs = r.prevs || {}; aiReady = !!r.aiReady;\n    chrome(r.company.name + '　' + (vals.city || '') + (r.pattern === 'station' ? '　[都会:路線・駅別]' : r.pattern === 'rural' ? '　[田舎]' : ''), true);\n    if (note) setSaved(note);\n    var top = el('div', { class: 'card' }, [\n      el('div', { class: 'row' }, [el('span', { id: 'stat', class: 'chip need', text: '確認中…' }), el('span', { id: 'totals', class: 'note' })]),\n      el('details', { style: 'margin-top:8px' }, [el('summary', { text: '未入力・未取得の項目を見る', style: 'cursor:pointer' }), el('ul', { id: 'miss' })])]);\n    if (r.siblings.length > 1) {\n      var sb = el('div', { class: 'row', style: 'margin-top:10px' }, [el('span', { class: 'note', text: 'この会社のエリア:' })]);\n      r.siblings.forEach(function (s) { var b = el('button', { class: s.id === cur ? '' : 'ghost', text: s.label, style: 'padding:4px 14px;min-height:36px' }); b.onclick = function () { flushNow(function () { openArea(s.id); }); }; sb.appendChild(b); });\n      top.appendChild(sb);\n    }\n    var acts = el('div', { class: 'row', style: 'margin-top:12px' }); top.appendChild(acts);\n    if (r.url) { acts.appendChild(el('a', { class: 'btn', href: r.url, target: '_blank', rel: 'noopener', text: 'LPを開いて確認' }));\n      var cp = el('button', { class: 'ghost', text: 'URLをコピー' }); cp.onclick = function () { copyText(r.url, cp); }; acts.appendChild(cp);\n      top.appendChild(el('p', { style: 'margin:10px 0 0;word-break:break-all' }, [el('span', { class: 'note', text: 'LPのURL' + (r.provisional ? '(仮。社内でしか開けない場合があります。「設定」でLPの公開URLを入力してください)' : '') + '：' }), el('a', { href: r.url, target: '_blank', rel: 'noopener', style: 'font-size:.875rem', text: r.url })])); }\n    else acts.appendChild(el('span', { class: 'msg', text: 'LPのURLを作れません。ウェブアプリとしてデプロイしてください。' }));\n    if (r.siblings && r.siblings.length > 1) top.appendChild(el('p', { class: 'note', style: 'margin:8px 0 0', text: r.primary ? 'この会社には複数のエリアがあります。LPは会社ごとに1つで、このエリアの下に、2つ目以降のエリアの年収・価格推移などが続けて表示されます。対象エリアの地図には、全エリアが表示されます。' : 'これは会社の2つ目以降のエリアです。LPでは、1つ目のエリアの下に続けて表示されます(上のLPのURLは、会社共通です)。' }));\n    var rot = el('button', { class: 'ghost', text: 'URLを作り直す' }); armed(rot, '旧URLが無効になります。もう一度押すと実行', function () { call('api_rotate', [cur], function (x) { openArea(x.id); }); });\n    acts.appendChild(rot); acts.appendChild(el('span', { class: 'note', text: '入力は自動で保存されます。' }));\n    var mcNode = null;\n    if (!r.merged && r.siblings.length > 1 && r.primaryId !== r.id) {   // エリアごとに分ける場合: 加盟店の選択・LPの並び順は、1つ目のエリアで行う\n      var pri2 = r.siblings.filter(function (x) { return x.id === r.primaryId; })[0], go2 = el('button', { class: 'ghost', text: '1つ目のエリアを開く', style: 'margin-left:10px;padding:4px 14px;min-height:36px' });\n      go2.onclick = function () { flushNow(function () { openArea(r.primaryId); }); };\n      mcNode = el('div', { class: 'card', style: 'margin-top:12px' }, [el('span', { class: 'note', text: '表示する加盟店の選択と、LPの並び順は、会社に1つです。1つ目のエリア「' + (pri2 ? pri2.label : '') + '」で設定します。' }), go2]);\n    }\n    if (r.merged) {   // 合算パターン: 入力は1つ目のエリアだけ\n      var isPri = r.primaryId === r.id, pri = r.siblings.filter(function (x) { return x.id === r.primaryId; })[0];\n      var mc = el('div', { class: 'card', style: 'margin-top:12px;border-left:6px solid var(--accent)' }, [el('b', { text: '合算パターン' }), el('p', { class: 'note', style: 'margin:6px 0 0', text: isPri ? ('この会社の' + r.siblings.length + 'つのエリア(' + r.siblings.map(function (x) { return x.label; }).join('、') + ')を、1つのエリアとして合算します。年収・価格推移・物件などは、この画面に1セットだけ入力します。') : 'このエリアは、1つ目のエリア「' + (pri ? pri.label : '') + '」と合算されます。入力は1つ目のエリアで行うので、ここでの入力は不要です。' })]);\n      if (!isPri) { var go = el('button', { text: '入力する1つ目のエリアを開く', style: 'margin-top:10px' }); go.onclick = function () { flushNow(function () { openArea(r.primaryId); }); }; mc.appendChild(go); }\n      if (!isPri) { $('main').replaceChildren(top, mc); loadStatus(); return; }\n      mcNode = mc;\n    }\n    var wrap = el('div', {}), sec = null, body = null;\n    meta.forEach(function (f) {\n      if (f.h) { sec = el('details', { class: 'sec' }); sec.appendChild(el('summary', {}, [el('span', { text: f.h }), el('span', { class: 'cnt' })])); body = el('div', { class: 'body' }); sec.appendChild(body); wrap.appendChild(sec); }\n      else if (body) body.appendChild(fieldView(f));\n    });\n    $('main').replaceChildren.apply($('main'), [top].concat(mcNode ? [mcNode] : [], [wrap])); applyGroups(); loadStatus();\n    document.querySelectorAll('details.sec').forEach(function (d, i) { d.open = i < 2 || !!d.querySelector('.field.need'); });\n  });\n}\n\n/* ---- 加盟店 ---- */\nfunction readCsvFile(file, cb) {\n  var rd = new FileReader();\n  rd.onload = function () {\n    var txt; try { txt = new TextDecoder('utf-8', { fatal: true }).decode(rd.result); } catch (e) { txt = new TextDecoder('shift_jis').decode(rd.result); }\n    cb(txt);\n  };\n  rd.readAsArrayBuffer(file);\n}\nfunction viewFranchises() {\n  cur = null; chrome('加盟店の管理', false);\n  call('api_fr_list', [], function (r) {\n    var wrap = el('div', {}), shown = 50, list = el('div', { class: 'card' });\n    // 取り込み\n    var imp = el('div', { class: 'card' }, [el('h2', { text: 'CSVから取り込む', style: 'margin-top:0;font-size:1.1rem' })]);\n    var fi = el('input', { type: 'file', accept: '.csv,text/csv', id: 'frcsv' }), imsg = el('p', { class: 'note', id: 'msg', text: '列は「会社名,住所」または「顧客番号,会社名,住所」(末尾に「URL」列を足すと、不動産HPも一緒に登録されます)。会社名の【屋号】《対応エリア》は自動で分けます。名称+住所が同じものは更新、無ければ追加します。' });\n    fi.onchange = function () {\n      var fl = fi.files[0]; if (!fl) return; imsg.textContent = '取り込み中…';\n      readCsvFile(fl, function (txt) {\n        call('api_fr_import', [txt], function (x) {\n          var m = x.added + '件追加、' + x.updated + '件更新しました。' + (x.unresolved.length ? ' 住所から市区町村を判定できず除外: ' + x.unresolved.join('、') : '');\n          viewFranchises(); setTimeout(function () { if ($('msg')) $('msg').textContent = m; }, 600);\n        }, function (m) { imsg.textContent = m; imsg.className = 'msg'; });\n      });\n      fi.value = '';\n    };\n    imp.appendChild(fi); imp.appendChild(imsg); wrap.appendChild(imp);\n    // 追加\n    var form = el('div', { class: 'card' }, [el('h2', { text: '加盟店を追加', style: 'margin-top:0;font-size:1.1rem' })]);\n    form.appendChild(editRow({ active: true }, -1, true));\n    wrap.appendChild(form);\n    // 一覧(検索つき)\n    var q = el('input', { placeholder: '名称・市区町村で検索', id: 'frq' }), ps = prefSelect(''); ps.firstChild.textContent = 'すべての都道府県';\n    var nohp = el('input', { type: 'checkbox', id: 'nohp' }), nohpLab = el('label', { class: 'chk', for: 'nohp' }, [nohp, document.createTextNode('HP未登録のみ(' + r.items.filter(function (x) { return !x.url; }).length + '件)')]);\n    var head = el('div', { class: 'row', style: 'margin-bottom:8px' }, [el('div', { class: 'grow' }, [q]), el('div', { style: 'width:170px;flex:none' }, [ps]), nohpLab]);\n    var count = el('h2', { style: 'margin:0 0 8px;font-size:1.1rem' }), body = el('div', {});\n    function render() {\n      var kw = q.value.trim(), p = ps.value;\n      var rows = r.items.filter(function (it) { return (!p || it.prefecture === p) && (!nohp.checked || !it.url) && (!kw || (it.name + it.city + it.shop).indexOf(kw) >= 0); });\n      count.textContent = '登録済み(' + rows.length + '件' + (rows.length !== r.items.length ? ' / 全' + r.items.length + '件' : '') + ')';\n      body.replaceChildren();\n      rows.slice(0, shown).forEach(function (it) { body.appendChild(summaryRow(it)); });\n      if (rows.length > shown) { var more = el('button', { class: 'ghost', text: 'もっと見る(残り' + (rows.length - shown) + '件)' }); more.onclick = function () { shown += 100; render(); }; body.appendChild(more); }\n      if (!rows.length) body.appendChild(el('p', { class: 'note', text: '該当なし' }));\n    }\n    q.oninput = function () { shown = 50; render(); }; ps.onchange = function () { shown = 50; render(); }; nohp.onchange = function () { shown = 50; render(); };\n    list.appendChild(count); list.appendChild(head); list.appendChild(body); wrap.appendChild(list); render();\n    function summaryRow(it) {\n      var row = el('div', { class: 'item' }, [el('div', { class: 'grow' }, [el('b', { text: it.name }), el('br'), el('span', { class: 'note', text: it.prefecture + ' ' + it.city + (it.shop ? '　屋号: ' + it.shop : '') }), '　', el('span', { class: 'chip' + (it.active ? '' : ' need'), text: it.active ? '有効' : '停止' }), '　', it.url ? el('a', { href: it.url, target: '_blank', rel: 'noopener', text: '不動産HP', style: 'font-size:.875rem' }) : el('span', { class: 'chip need', text: 'HP未登録' })])]);\n      var eb = el('button', { class: 'ghost', text: '編集' });\n      eb.onclick = function () { row.replaceChildren(editRow(it, it.i, false)); };\n      row.appendChild(eb); return row;\n    }\n    function editRow(rec, idx, isNew) {\n      var nm = el('input', { placeholder: '名称(例: ○○工務店株式会社)', value: rec.name || '' }), sel = prefSelect(rec.prefecture || '');\n      var ct = el('input', { placeholder: '市区町村', value: rec.city || '' }), ur = el('input', { placeholder: 'URL(https://…)', value: rec.url || '' });\n      var ck = el('input', { type: 'checkbox' }); ck.checked = rec.active !== false;\n      var sv = el('button', { text: isNew ? '追加' : '保存' });\n      sv.onclick = function () { call('api_fr_save', [idx, { name: nm.value, prefecture: sel.value, city: ct.value, url: ur.value, active: ck.checked }], function () { viewFranchises(); }); };\n      var row = el('div', { class: 'row', style: 'margin:8px 0' }, [el('div', { class: 'grow' }, [nm]), el('div', { style: 'width:150px;flex:none' }, [sel]), el('div', { class: 'grow' }, [ct]), el('div', { class: 'grow' }, [ur]),\n        el('label', { class: 'chk' }, [ck, document.createTextNode('有効')]), sv]);\n      if (!isNew) { var dl = el('button', { class: 'ghost', text: '削除' }); armed(dl, 'もう一度押すと削除', function () { call('api_fr_delete', [idx], function () { viewFranchises(); }); }); row.appendChild(dl); }\n      return row;\n    }\n    $('main').replaceChildren(wrap);\n  });\n}\n\n/* ---- 設定 ---- */\nfunction viewSettings() {\n  cur = null; chrome('設定', false);\n  call('api_settings_get', [], function (r) {\n    var f = {};\n    function line(label, key, val, hint) {\n      f[key] = el('input', { type: 'text', value: val, id: 's_' + key, autocomplete: 'off' });\n      return el('div', { class: 'field' }, [el('label', { text: label, for: 's_' + key }), f[key], hint ? el('div', { class: 'hint', text: hint }) : '']);\n    }\n    var card = el('div', { class: 'card' }, [\n      line('LPの公開URL', 'url', r.url, 'お客様に見せる「LP用」にデプロイしたウェブアプリのURL(https://script.google.com/macros/s/…/exec)。各エリアのLPのURLは、これに ?id=… を付けたものになります'),\n      line('県との差が「同程度」とみなす範囲(ポイント)', 'threshold', r.threshold, '価格推移の文章で「同程度」と判定する範囲'),\n      line('e-Stat アプリケーションID', 'estat', r.estat, '入れると、世帯数が空欄のエリアで国勢調査から自動取得します'),\n      line('AI(Claude)のAPIキー' + (r.aiKeySet ? '(設定済み・変更するときだけ入力)' : '(未設定)'), 'ai', '', '画像の分布表を、内容そのままの表に作り直すために使います。画像はAnthropic社のAPIに送られます。キーはスプレッドシートには保存されません。空のまま保存すると今のキーを残し、「削除」と入力すると消えます')]);\n    var sv = el('button', { text: '保存する' });\n    sv.onclick = function () {\n      call('api_settings_set', [{ url: f.url.value, max: r.max, threshold: f.threshold.value, estat: f.estat.value }], function () {\n        var k = f.ai.value.trim();\n        if (!k) { $('msg').textContent = '保存しました'; $('msg').className = 'note'; return; }\n        call('api_ai_set', [k === '削除' ? '' : k], function () { f.ai.value = ''; $('msg').textContent = '保存しました(AIのAPIキーも更新)'; $('msg').className = 'note'; });\n      });\n    };\n    var tb = el('button', { class: 'ghost', text: 'e-Statの接続テスト', style: 'margin-left:8px' });\n    tb.onclick = function () {\n      $('msg').textContent = 'テスト中…'; $('msg').className = 'note';\n      call('api_estat_test', [f.estat.value], function (x) { $('msg').textContent = x.message; $('msg').className = x.ok ? 'note' : 'msg'; });\n    };\n    card.appendChild(sv); card.appendChild(tb); card.appendChild(el('p', { id: 'msg', class: 'note' }));\n    card.appendChild(el('p', { class: 'note', text: 'ログイン中: ' + r.email }));\n    var mg = el('div', { class: 'card' }, [el('h3', { text: 'データの移行' }),\n      el('p', { class: 'note', text: '旧システムの「書き出す」で作ったファイルを、新システムの「取り込む」で読み込みます。会社・エリアはIDが同じものを除いて追加し、加盟店一覧は取り込んだ内容に置き換わります。画像も一緒に移ります。' })]);\n    var ex = el('button', { class: 'ghost', text: 'データを書き出す' }), fi = el('input', { type: 'file', accept: '.json,application/json', style: 'margin-left:12px' }), im = el('button', { text: 'データを取り込む', style: 'margin-left:8px' }), mm = el('p', { class: 'note' });\n    ex.onclick = function () {\n      mm.textContent = '書き出し中…(画像が多いと時間がかかります)'; mm.className = 'note';\n      call('api_export_all', [], function (d) {\n        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' })); a.download = 'area-sheet-export.json'; document.body.appendChild(a); a.click(); a.remove();\n        mm.textContent = '書き出しました(会社' + d.sheets['会社'].length + '件・エリア' + d.sheets['エリア'].length + '件・加盟店' + d.sheets['加盟店一覧'].length + '件・画像' + Object.keys(d.files).length + '枚)' + (d.missingFiles.length ? '。見つからない画像が' + d.missingFiles.length + '枚あります' : '');\n      }, function (m) { mm.textContent = m; mm.className = 'msg'; });\n    };\n    im.onclick = function () {\n      var f = fi.files[0]; if (!f) { mm.textContent = '取り込むファイルを選んでください'; mm.className = 'msg'; return; }\n      var rd = new FileReader();\n      rd.onload = function () {\n        var d; try { d = JSON.parse(rd.result); } catch (e) { mm.textContent = 'ファイルを読めません'; mm.className = 'msg'; return; }\n        mm.textContent = '取り込み中…'; mm.className = 'note';\n        call('api_import_all', [d], function (r) { mm.textContent = '取り込みました: 会社' + r.companies + '件・エリア' + r.areas + '件・加盟店' + r.franchises + '件・画像' + r.images + '枚(既にあるため除いたもの' + r.skipped + '件)'; mm.className = 'note'; }, function (m) { mm.textContent = m; mm.className = 'msg'; });\n      };\n      rd.readAsText(f);\n    };\n    mg.appendChild(ex); mg.appendChild(fi); mg.appendChild(im); mg.appendChild(mm);\n    $('main').replaceChildren(card, mg);\n  });\n}\n\n/* ---- ルーティング・起動 ---- */\nfunction route() {\n  var h = location.hash || '', m = /id=([A-Za-z0-9]+)/.exec(h);\n  if (m) viewEdit(m[1]); else if (h === '#fr') viewFranchises(); else if (h === '#set') viewSettings(); else viewList();\n}\nfunction flushStn() { var any = false; Object.keys(stnFields).forEach(function (k) { var f = stnFields[k]; if (f.stDirty && f.stSave) { any = true; f.stSave(true); } }); return any; }\nfunction flushNow(next) { clearTimeout(timer); var st = flushStn(); if (Object.keys(dirty).length || saving) { flush(); setTimeout(next, 900); } else if (st) setTimeout(next, 900); else next(); }\n$('navlist').onclick = function () { flushNow(function () { location.hash = ''; route(); }); };\n$('navfr').onclick = function () { flushNow(function () { location.hash = 'fr'; route(); }); };\n$('navset').onclick = function () { flushNow(function () { location.hash = 'set'; route(); }); };\nwindow.addEventListener('beforeunload', function (e) { var st = flushStn(); if (Object.keys(dirty).length || st) { flush(); e.preventDefault(); e.returnValue = ''; } });\nwindow.addEventListener('hashchange', function () { if ($('who').textContent) route(); });\nPREFS = ['北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'];\ngoogle.script.run.withSuccessHandler(function (r) {\n  $('who').textContent = r.email + (r.build ? '(版 ' + r.build + ')' : '');\n  if (r.build !== CLIENT_BUILD) {   // 古い画面が開きっぱなし(入力欄が一部だけ表示される等の原因)\n    var bar = el('div', { style: 'background:#fff3cd;border-bottom:2px solid #b26a00;padding:10px 16px;font-weight:700;color:#5a3600' }, [document.createTextNode('入力システムが更新されました。表示が古いため、画面を再読み込みしてください。 '), el('button', { type: 'button', text: '再読み込み', onclick: function () { location.reload(); } })]);\n    document.body.insertBefore(bar, document.body.firstChild);\n  }\n  route();\n})\n  .withFailureHandler(function (e) {\n    $('main').replaceChildren(el('div', { class: 'card', style: 'max-width:560px;margin:40px auto' }, [el('h2', { text: '入力システムを開けません', style: 'margin-top:0' }), el('p', { class: 'msg', text: String(e && e.message || e).replace(/^Error:\\s*/, '') })]));\n  }).api_whoami();\n</script></body></html>\n";
var STYLE_CSS_ = "/* エリア調査シート LP — ブランド: ティール 0097A7 / 強調: オレンジ FFAB40 */\n:root{\n  --c-teal:#0097A7; --c-deep:#007482; --c-ink:#00606B;\n  --c-teal-300:#9bd5dc; --c-teal-400:#6cc0ca; --c-teal-500:#3fa9b6; --c-teal-600:#0097A7; --c-teal-700:#00798A;\n  --c-accent:#FFAB40; --c-slate:#78909C;\n  --c-text:#212121; --c-sub:#595959; --c-bg:#fff; --c-alt:#F4F7F8; --c-line:#d5dde0;\n  --f: \"Noto Sans JP\",\"Hiragino Kaku Gothic ProN\",\"Hiragino Sans\",Meiryo,\"Yu Gothic\",sans-serif;\n  --wrap:70rem; --r:14px;\n}\n*{box-sizing:border-box}\nhtml{font-size:100%;scroll-behavior:smooth;-webkit-text-size-adjust:100%}\n@media (min-width:1700px){html{font-size:125%}}   /* 大画面・プロジェクター */\n@media (min-width:2400px){html{font-size:150%}}\n@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}\nbody{margin:0;font-family:var(--f);color:var(--c-text);background:var(--c-bg);font-size:1rem;line-height:1.85;\n  font-feature-settings:\"palt\" 1,\"pkna\" 1;line-break:strict;word-break:normal;overflow-wrap:anywhere;text-wrap:pretty;\n  -webkit-font-smoothing:antialiased}\nh1,h2,h3,p{margin:0}\nh2,h3,.kpi-num{line-break:strict;text-wrap:balance}\nimg,svg{max-width:100%;height:auto}\na{color:var(--c-ink)}\n.wrap{max-width:var(--wrap);margin:0 auto;padding:0 20px}\n.num{font-feature-settings:\"tnum\" 1;font-variant-numeric:tabular-nums}\n\n/* nav */\n.nav{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.97);border-bottom:1px solid var(--c-line)}\n.nav .wrap{display:flex;align-items:center;gap:20px;min-height:56px;overflow-x:auto;scrollbar-width:none}\n.nav .wrap::-webkit-scrollbar{display:none}\n.nav img{height:26px;width:auto;flex:none}\n.nav a.i{flex:none;font-size:.875rem;font-weight:500;text-decoration:none;color:var(--c-sub);padding:14px 4px;white-space:nowrap}\n.nav a.i:hover,.nav a.i:focus-visible{color:var(--c-ink);text-decoration:underline}\n\n/* hero */\n.hero{background:var(--c-deep);color:#fff;position:relative;overflow:hidden}\n.hero::after{content:\"\";position:absolute;right:-8%;top:-30%;width:46%;aspect-ratio:1;border-radius:50%;background:var(--c-teal);opacity:.55}\n.hero .wrap{position:relative;z-index:1;display:grid;grid-template-columns:1fr auto;gap:32px;align-items:end;padding-top:56px;padding-bottom:40px}\n.eyebrow{font-weight:700;letter-spacing:.12em;font-size:1rem}\n.hero h1{font-size:clamp(1.75rem,4.4vw,3rem);line-height:1.35;font-weight:700;margin:8px 0 16px}\n.hero h1 small{font-size:.5em;font-weight:500;margin-left:.4em}\n.pill{display:inline-block;background:#fff;color:var(--c-ink);font-weight:700;border-radius:999px;padding:4px 18px;font-size:1.125rem}\n.hero .date{margin-left:14px;font-size:.9375rem}\n.king{width:clamp(120px,18vw,220px);align-self:end;margin-bottom:-40px}\n.conclusions{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:20px}\n.kpi{background:#fff;color:var(--c-text);border-radius:var(--r);padding:16px 20px;display:flex;flex-direction:column;gap:2px}\n.kpi-label{font-size:.875rem;color:var(--c-sub);font-weight:500;line-height:1.5;order:2}\n.kpi-num{order:1;font-weight:700;font-size:clamp(1.75rem,4vw,2.75rem);line-height:1.2;color:var(--c-ink)}\n.kpi-num .u{font-size:.45em;font-weight:500;margin-left:.15em;color:var(--c-sub)}\n.kpi.accent .kpi-num{color:var(--c-text)}\n.kpi.accent{border-bottom:6px solid var(--c-accent)}\n.anchors{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px 10px;margin-top:6px}\n.anchors a{color:#fff;border:1px solid rgba(255,255,255,.7);border-radius:999px;padding:8px 16px;font-size:.875rem;text-decoration:none;min-height:44px;display:inline-flex;align-items:center}\n.anchors a:hover,.anchors a:focus-visible{background:#fff;color:var(--c-ink)}\n\n/* sections */\n.sec{padding:72px 0 56px}\n.sec-no{font-size:.875rem;font-weight:700;letter-spacing:.12em;color:var(--c-ink);margin-bottom:6px}\n.sec h2{font-size:clamp(1.375rem,3vw,2rem);line-height:1.5;font-weight:700;margin-bottom:28px;max-width:34em}\n.sec h2 .em{color:var(--c-ink)}\n.lead{max-width:44em;margin-bottom:28px}\n.src{font-size:.8125rem;color:var(--c-sub);text-align:right;margin-top:24px;line-height:1.6}\n.note{font-size:.8125rem;color:var(--c-sub);line-height:1.7}\n.notes{list-style:none;margin:24px 0 0;padding:0}\n.card{background:#fff;border:1px solid var(--c-line);border-radius:var(--r);padding:24px}\n.grid{display:grid;gap:16px}\n.tgrid{grid-template-columns:repeat(4,1fr)}\n.g2{grid-template-columns:repeat(2,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g4{grid-template-columns:repeat(4,1fr)}\n.split{display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:start}\n.kpi.flat{background:#fff;border:1px solid var(--c-line)}\n.sub{font-size:1rem;font-weight:700;margin:0 0 10px}\n.chart{width:100%;display:block}\n.ch-lab{font:500 15px var(--f);fill:var(--c-text)}\n.ch-val{font:700 17px var(--f);fill:var(--c-text);font-feature-settings:\"tnum\" 1}\n.ch-val-lg{font:700 22px var(--f);fill:var(--c-text);font-feature-settings:\"tnum\" 1}\n.ch-unit{font:500 12px var(--f);fill:var(--c-sub)}\n.ch-sub{font:500 13px var(--f);fill:var(--c-sub)}\n\n.chart-c{display:none}\n.dlist{list-style:none;margin:0;padding:0;display:grid;gap:12px}\n.dlist li{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:baseline;font-size:.9375rem}\n.dlist b{font-size:1.25rem}\n.dlist i{grid-column:1/-1;height:10px;border-radius:5px;background:var(--c-teal-400)}\n.dlist li.top i{background:var(--c-accent)}.dlist li.top{font-weight:700}\n/* area */\n.area-map{width:auto;max-width:100%;max-height:560px;margin:0 auto;display:block}\n.area-map .map-other path{fill:#e3ebed;stroke:#fff;stroke-width:1}\n.area-map .map-target path{fill:var(--c-accent);stroke:#fff;stroke-width:1.5}\n.map-legend{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;font-size:.9375rem;color:var(--c-sub);margin:8px 0 0}\n.map-legend .lg{display:inline-block;width:12px;height:12px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);margin-right:6px;vertical-align:-1px}\n.lg-client{background:var(--c-accent)}.lg-fr{background:var(--c-teal-700)}\n.pin-no{font:700 17px var(--f);fill:#fff}\n.fr .pinno{display:inline-flex;align-items:center;justify-content:center;width:1.75rem;height:1.75rem;border-radius:50%;background:var(--c-teal-700);color:#fff;font:700 1rem/1 var(--f);margin-right:10px;vertical-align:middle}\n.map-sub{font:500 12px var(--f);fill:#5f7377;paint-order:stroke;stroke:#fff;stroke-width:3px}\n.map-label{font:700 16px var(--f);fill:var(--c-text);paint-order:stroke;stroke:#fff;stroke-width:4px}\n.fr{list-style:none;margin:0;padding:0;display:grid;gap:10px}\n.fr-card{margin-top:24px}\n.fr-all{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}\n.fr li{background:#fff;border:1px solid var(--c-line);border-radius:10px;padding:12px 16px;line-height:1.6}\n.fr b{display:block}.fr span{font-size:.875rem;color:var(--c-sub)}\n.fr a{font-size:.875rem;word-break:break-all}\n.empty{color:var(--c-sub);padding:14px 0}\n\n/* heatmap */\n/* 分布表は、横にスクロールしなくても全体が見えるよう、列数に応じて画面幅に収める */\n.heat-wrap{overflow:visible}\n.heat{border-collapse:collapse;font-size:clamp(.625rem,1.5vw,.8125rem);width:100%;table-layout:fixed}\n.heat th,.heat td{border:1px solid var(--c-line);padding:6px 2px;text-align:center;line-height:1.3;word-break:keep-all;overflow-wrap:anywhere}\n.heat th{background:var(--c-alt);font-weight:500;color:var(--c-sub)}\n.heat thead th{font-size:.92em}\n.heat tbody th{width:5.5em;text-align:center}\n.heat td{font-weight:700;font-feature-settings:\"tnum\" 1}\n.heat caption{caption-side:top;text-align:left;font-weight:700;font-size:.9375rem;padding-bottom:8px}\n\n/* summary */\n.big2{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px}\n.big2 .kpi-num{font-size:clamp(2.25rem,6vw,4rem)}\n.tcard h3{font-size:1.0625rem;border-left:6px solid var(--c-teal);padding-left:10px;margin-bottom:12px}\n.tcard dl{margin:0;display:grid;grid-template-columns:1fr auto;gap:6px 12px;font-size:.9375rem;line-height:1.5}\n.tcard dt{color:var(--c-sub)}.tcard dd{margin:0;font-weight:700;text-align:right;font-feature-settings:\"tnum\" 1}\n.tcard dd.big{font-size:1.75rem;color:var(--c-ink);line-height:1.2}\n.tcard hr{border:0;border-top:1px solid var(--c-line);grid-column:1/-1;margin:6px 0;width:100%}\n\n/* keywords */\n.kw{width:100%;border-collapse:collapse}\n.kw th{font-size:.875rem;color:var(--c-sub);font-weight:500;text-align:left;padding:8px 12px;border-bottom:2px solid var(--c-line)}\n.kw td{padding:14px 12px;border-bottom:1px solid var(--c-line);vertical-align:middle}\n.kw td.v{font-size:1.5rem;font-weight:700;color:var(--c-ink)}\n.bar{display:block;height:8px;border-radius:4px;background:var(--c-teal-400);margin-top:6px}\n.kw tr:first-child .bar{background:var(--c-accent)}\n@media (max-width:640px){.kw thead{display:none}.kw,.kw tbody,.kw tr,.kw td{display:block}.kw tr{padding:10px 0;border-bottom:1px solid var(--c-line)}.kw td{border:0;padding:2px 0}}\n\n/* point */\n.point{background:var(--c-deep);color:#fff;padding:72px 0}\n.point .wrap{display:grid;grid-template-columns:auto 1fr;gap:40px;align-items:center}\n.point img{width:clamp(110px,16vw,190px)}\n.point .tag{display:inline-block;background:var(--c-accent);color:var(--c-text);font-weight:700;padding:2px 16px;border-radius:6px;letter-spacing:.1em;margin-bottom:12px}\n.point p.t{font-size:clamp(1.25rem,2.8vw,1.875rem);font-weight:700;line-height:1.65;max-width:30em}\n.point p.t b{color:var(--c-accent);font-size:1.25em}\n\n/* competitors */\n.comp .name{font-weight:700;font-size:1.0625rem}\n.comp .cnt{font-size:.9375rem;margin-top:10px}.comp .cnt b{font-size:1.75rem;color:var(--c-ink)}\n.fig{background:#fff;border:1px solid var(--c-line);border-radius:var(--r);padding:12px;margin:0}\n.fig img{width:100%;display:block;border-radius:6px}\n/* お客様が貼った画像(価格推移・分布表)は、少し小さめに中央寄せで表示 */\n.fig img.uimg{width:auto;max-width:min(100%,38rem);margin:0 auto}\n\n/* question */\n.q{text-align:center}\n.q .wrap{display:flex;flex-direction:column;align-items:center;gap:20px}\n.q img.th{width:clamp(180px,24vw,300px)}\n.q h2{margin:0 auto;max-width:22em;font-size:clamp(1.5rem,3.4vw,2.25rem)}\n.btn{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:0 36px;border-radius:999px;background:var(--c-accent);color:var(--c-text);font-weight:700;font-size:1.125rem;text-decoration:none;box-shadow:0 2px 0 rgba(0,0,0,.18)}\n.btn:hover,.btn:focus-visible{filter:brightness(.95);outline:3px solid var(--c-text);outline-offset:3px}\n.hero .btn{margin-top:8px}\n\n/* 未入力スロット(管理者向け。取得レポートと対応) */\n.slot{border:2px dashed #b26a00;background:#fff8ec;color:#5a3600;border-radius:10px;padding:14px 18px;font-size:.875rem;line-height:1.7}\n.slot b{display:block;margin-bottom:2px}.slot code{font-size:.8125rem;background:#fff;padding:1px 6px;border-radius:4px;word-break:break-all}\n.draft{background:#5a3600;color:#fff;font-size:.875rem;padding:10px 0;line-height:1.6}\n.draft .wrap{display:flex;gap:12px;flex-wrap:wrap;align-items:center}\n.foot{padding:40px 0 56px;font-size:.8125rem;color:var(--c-sub);background:#fff;border-top:1px solid var(--c-line)}\n.foot p+p{margin-top:6px}\n\n/* motion: JS有効時のみ隠す。reduced-motion では無効 */\n.js .rv{opacity:0;transform:translateY(14px);transition:opacity .6s ease,transform .6s ease}\n.js .rv.in{opacity:1;transform:none}\n@media (prefers-reduced-motion:reduce){.js .rv{opacity:1;transform:none;transition:none}}\n\n@media (max-width:900px){\n  .g4{grid-template-columns:repeat(2,1fr)}.g3{grid-template-columns:repeat(2,1fr)}.tgrid{grid-template-columns:repeat(2,1fr)}\n  .split{grid-template-columns:1fr}\n}\n@media (max-width:640px){\n  .hero .wrap{grid-template-columns:1fr;padding-top:36px}\n  .king{position:absolute;right:12px;top:-6px;width:96px;margin:0;opacity:1}\n  .hero h1{padding-right:90px}\n  .hero .date{display:block;margin:8px 0 0}\n  .conclusions,.big2,.g2,.g3{grid-template-columns:1fr}\n  .g4{grid-template-columns:repeat(2,1fr)}.g4 .kpi{padding:14px}.tgrid{grid-template-columns:1fr}\n  .heat th,.heat td{padding:5px 1px}\n  .heat tbody th{width:4.6em}\n  .chart-d{display:none}.chart-c{display:block}\n  .point .wrap{grid-template-columns:1fr;text-align:left}.point img{width:96px}\n  .sec{padding:48px 0 36px}\n  .card{padding:18px}\n  .src{text-align:left}\n}\n\n/* 印刷/PDF: A4横・セクションごとに改ページ */\n@page{size:A4 landscape;margin:9mm}\n@media print{\n  html{font-size:17px}\n  body{-webkit-print-color-adjust:exact;print-color-adjust:exact;line-height:1.6}\n  .nav,.btn,.anchors,.draft{display:none!important}\n  .js .rv{opacity:1!important;transform:none!important}\n  /* スライドのように、1ページに1セクション。背景色をページいっぱいに敷き、内容は上下中央に置いて下の余白を目立たなくする */\n  .hero,.sec,.point,.q{break-before:page;page-break-before:always}\n  .hero,.sec,.point,.q,.foot{break-inside:avoid;page-break-inside:avoid}\n  .hero{break-before:auto;page-break-before:auto}\n  .hero,.sec,.point{min-height:184mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center}\n  .q{min-height:150mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center}\n  .hero>.wrap,.sec>.wrap,.point>.wrap,.q>.wrap{width:100%}\n  .sec,.point{border-radius:0}\n  .hero .wrap{padding-top:28px;padding-bottom:30px}\n  .sec,.point{padding:6mm 0}\n  .sec h2{margin-bottom:12px}.lead{margin-bottom:12px}\n  .card,.kpi,.fr li{break-inside:avoid}\n  .src{margin-top:10px}\n  .area-map{max-width:none;max-height:128mm}\n  .chart{max-height:96mm;margin:0 auto}\n  #trend .chart{max-height:none}\n  /* 印刷ではグラフ内の文字を大きく */\n  .chart .ch-lab{font-size:17px}.chart .ch-val{font-size:19px}.chart .ch-val-lg{font-size:25px}.chart .ch-sub{font-size:15px}.chart .ch-unit{font-size:14px}\n  .heat{font-size:13px}.heat th,.heat td{padding:4px 3px}\n  .kw td,.kw th{font-size:1rem}\n  .fig img{max-height:100mm;width:auto;margin:0 auto}\n  .fig img.uimg{max-width:min(100%,40rem)}\n  /* 表紙: 文字とキングを大きく */\n  .hero h1{font-size:3rem}.hero h1 small{font-size:.5em}\n  .king{width:200px;margin-bottom:-30px}\n  .kpi-num{font-size:2.2rem}\n  .foot{padding:6mm 0;break-before:avoid;page-break-before:avoid}\n  /* 各ページの内容が小さく見えないよう、セクションごとに拡大率を決める(内容が1ページに収まる範囲で最大に。価格推移は文章とグラフを1ページに収めるため少し縮める) */\n  /* 対象エリア: 左に地図、右に世帯数と加盟店一覧(県内の全加盟店が並んでも1ページに収める) */\n  #area>.wrap{display:grid;grid-template-columns:42% 1fr;grid-template-rows:auto auto auto 1fr;column-gap:20px;align-items:start}   /* 地図が2行にまたがるとき、余りの高さを下の行(加盟店)に回す。世帯数の行を引き延ばして、加盟店が次のページに送られないように */\n  #area>.wrap>.sec-no,#area>.wrap>h2,#area>.wrap>.src{grid-column:1/-1}\n  #area .split{display:contents}\n  #area .split>div:first-child{grid-column:1;grid-row:3/5}\n  #area .split>.grid{grid-column:2;grid-row:3}\n  #area .fr-card{grid-column:2;grid-row:4;margin-top:10px}\n  #area .fr-all{grid-template-columns:repeat(2,1fr);gap:8px}\n  #area .fr li{padding:8px 12px}\n  /* 加盟店が多いとき(7社以上): 加盟店の一覧を、地図と世帯数の下に全幅・3列で並べ、1ページに収める */\n  #area.many>.wrap{grid-template-rows:auto auto auto auto}\n  #area.many .split>div:first-child{grid-column:1;grid-row:3}\n  #area.many .split>.grid{grid-column:2;grid-row:3}\n  #area.many .fr-card{grid-column:1/-1;grid-row:4;margin-top:8px}\n  #area.many .fr-all{grid-template-columns:repeat(3,1fr);gap:6px}\n  #area.many .area-map{max-height:92mm}\n  #area.many .fr a{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}   /* 長いURLは2行まで(PDFが1ページに収まるように。リンクは有効のまま) */\n  #area.many .fr li b{font-size:.9rem;line-height:1.35}\n  #area.many .fr li{padding:6px 10px}#area .fr a{word-break:break-all;font-size:.75rem;line-height:1.4}#area .fr li .note{font-size:.75rem}\n  #area .area-map{max-height:150mm}\n  /* 複数エリアの項目: エリアごとに1ページ(連番・項目名は各ページに出す) */\n  .grouped{min-height:0;display:block}\n  .grouped>.wrap>.sec-no{display:none}\n  .sec-no-p{display:block}\n  .grouped>.wrap{zoom:1!important}\n  .grouped .areablk{min-height:calc(184mm / var(--z,1));box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;break-before:page;page-break-before:always;break-inside:avoid;margin:0;padding:0;border:0}\n  .grouped>.wrap>.areablk:first-of-type{break-before:auto;page-break-before:auto}\n  .areatag{font-size:1.1rem}\n  [id^=\"income\"] .areablk{zoom:.92;--z:.92}[id^=\"trend\"] .areablk{zoom:.76;--z:.76}[id^=\"land\"] .areablk{zoom:.88;--z:.88}\n  [id^=\"used_house\"] .areablk,[id^=\"used_mansion\"] .areablk,[id^=\"new_house\"] .areablk{zoom:.8;--z:.8}\n  [id^=\"search\"] .areablk,[id^=\"counts\"] .areablk{zoom:1.3;--z:1.3}[id^=\"summary\"] .areablk{zoom:1.05;--z:1.05}\n  #top>.wrap{zoom:1.3}#area>.wrap{zoom:.9}#area.many>.wrap{zoom:var(--fz,.76)}[id^=\"income\"]>.wrap{zoom:.92}[id^=\"trend\"]>.wrap{zoom:.76}[id^=\"land\"]>.wrap{zoom:.88}\n  [id^=\"used_house\"]>.wrap,[id^=\"used_mansion\"]>.wrap,[id^=\"new_house\"]>.wrap{zoom:.8}\n  [id^=\"search\"]>.wrap,[id^=\"counts\"]>.wrap{zoom:1.3}[id^=\"summary\"]>.wrap{zoom:1.05}.point>.wrap{zoom:1.3}#competitors>.wrap{zoom:1.4}#listings>.wrap{zoom:1.3}.q>.wrap{zoom:1.15}\n  a{text-decoration:none;color:inherit}\n  /* 印刷はつねにPC幅のレイアウト */\n  .wrap{max-width:none;padding:0 4mm}\n  .g4,.tgrid{grid-template-columns:repeat(4,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g2{grid-template-columns:repeat(2,1fr)}\n  .split{grid-template-columns:1fr 1fr;gap:16px}\n  .conclusions{grid-template-columns:repeat(3,1fr)}.big2{grid-template-columns:1fr 1fr}\n  .hero .wrap{grid-template-columns:1fr auto}.point .wrap{grid-template-columns:auto 1fr}\n  .hero h1{padding-right:0}.king{position:static;width:150px}\n  .chart-d{display:block!important}.chart-c{display:none!important}\n  .area-map{max-height:120mm}\n  .kw thead{display:table-header-group}.kw,.kw tbody{display:table-row-group}.kw tr{display:table-row}.kw td{display:table-cell;padding:6px 10px}\n  .kw{display:table}.kw tbody{display:table-row-group}\n  .sec{padding:4mm 0}.card{padding:12px}\n  .kpi{padding:10px 14px}\n}\n.sec-no+.card{margin-top:18px}\n/* 複数エリア: 項目ごとに、各エリアの内容を続けて並べる */\n.grouped .areablk+.areablk{margin-top:56px;padding-top:40px;border-top:2px solid var(--c-line)}\n.areatag{display:inline-block;margin:0 0 14px;padding:4px 18px;border-radius:999px;background:var(--c-teal-700);color:#fff;font-weight:700;font-size:1.0625rem}\n.sec-no-p{display:none}\n.grouped>.wrap>.sec-no{margin-bottom:8px}\n\n/* 路線・駅別の物件数(路線・駅版のLP): 路線の行の下に駅と件数を並べるシンプルな表 */\n.stn-blk{margin-top:28px}\n.stn-cols{column-count:2;column-gap:20px;margin-top:10px}\n.stn{width:100%;border-collapse:collapse;margin:0 0 14px;break-inside:avoid;page-break-inside:avoid;background:#fff;border:1px solid var(--line,#d9e5e8)}\n.stn th,.stn td{padding:7px 12px;border-bottom:1px solid var(--line,#d9e5e8);text-align:left;font-size:.9375rem}\n.stn td{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}\n.stn tr:not(.stn-l) th{font-weight:400;padding-left:26px}\n.stn-l th,.stn-l td{background:var(--teal-l,#E0F2F4);font-weight:700}\n.stn-all{margin:2px 0 0;text-align:right}.stn-all b{font-size:1.25rem}\n@media (max-width:640px){.stn-cols{column-count:1}}\n@media print{\n  .sec:has(.stn-blk){break-inside:auto;page-break-inside:auto;min-height:0;display:block}\n  .stn-blk{break-before:page;page-break-before:always;margin-top:0;padding-top:4mm}\n  .stn-blk .sub{font-size:1.25rem;margin-bottom:8px}\n  .stn-cols{column-count:2}\n  .stn th,.stn td{font-size:1.0625rem;padding:6px 12px}\n  .stn-cols.many{column-count:3;column-gap:14px}\n  .stn-cols.many .stn th,.stn-cols.many .stn td{font-size:.9375rem;padding:4px 10px}\n}\n\n.stn .stn-range{text-align:left;font-weight:400}\n";
var APP_JS_ = "/* スクロールに合わせた控えめなフェードイン / 数字のカウントアップ(reduced-motionでは無効) */\n(function () {\n  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;\n  var els = document.querySelectorAll('.rv');\n  if (reduce || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }\n  function count(el) {\n    var end = parseFloat(el.getAttribute('data-count')); if (isNaN(end)) return;\n    var dec = (String(el.getAttribute('data-count')).split('.')[1] || '').length;\n    var t0 = null, dur = 700, orig = el.textContent;\n    function step(t) { if (!t0) t0 = t; var p = Math.min((t - t0) / dur, 1), v = end * (1 - Math.pow(1 - p, 3));\n      el.textContent = p < 1 ? v.toLocaleString('ja-JP', { maximumFractionDigits: dec, minimumFractionDigits: dec }) : orig;\n      if (p < 1) requestAnimationFrame(step); }\n    requestAnimationFrame(step);\n  }\n  var io = new IntersectionObserver(function (es) {\n    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in');\n      e.target.querySelectorAll('[data-count]').forEach(count); io.unobserve(e.target); } });\n  }, { threshold: 0.12 });\n  els.forEach(function (e) { io.observe(e); });\n  window.addEventListener('beforeprint', function () { els.forEach(function (e) { e.classList.add('in'); }); });\n})();\n";
