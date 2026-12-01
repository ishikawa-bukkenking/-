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
