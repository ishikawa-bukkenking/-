// 路線・駅版(パターン2)を、Googleのサービスを模擬して確認する。入力(JSON, stdin): { geoDir } 出力: JSON
const fs = require('fs');
const vm = require('vm');
const { makeEnv } = require('./mockgas');
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
const ctx = makeEnv(input.geoDir); ctx.__input = input;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
ctx.__png = PNG;
const r = vm.runInContext(`(function () {
  var r = {}; setupSheets_(ss_()); __setEmail('ishikawa@bukkenking.com');
  PropertiesService.getScriptProperties().setProperty('ANTHROPIC_KEY', 'sk-ant-testtesttesttesttesttest');
  var std = api_create_company('株式会社標準', '長野県', '上田市'), stn = api_create_company('株式会社駅', '長野県', '上田市', 'station');
  var gs = api_get(std.areaId), gt = api_get(stn.areaId);
  var keys = function (g) { return g.fields.filter(function (f) { return f.k; }).map(function (f) { return f.k; }); };
  r.pattern = [gs.pattern, gt.pattern];
  r.fields = [keys(gs).indexOf('inputs.used_house.listings') >= 0, keys(gs).some(function (k) { return /station_image/.test(k); }),
              keys(gt).indexOf('inputs.used_house.listings') >= 0, keys(gt).filter(function (k) { return /station_image/.test(k); }).length];
  var base = { 'inputs.area.households': '12000', 'inputs.used_house.price_man': '3550', 'inputs.land.tsubo_price_man': '25', 'inputs.land.price_man': '3310' };
  api_save(stn.areaId, base);
  // 手入力
  var sv = api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線', 'JR中央線', '', ''], rows: ['上田駅', '西上田駅', '', ''], cells: [['120'], ['35'], [''], ['']] });
  r.save = [sv.total, sv.table.rows, sv.table.lines];
  var bad; try { api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['A'], rows: ['B'], cells: [['x']] }); bad = ''; } catch (e) { bad = e.message; } r.bad = bad.indexOf('整数') >= 0;
  var bad2; try { api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: [''], rows: [''], cells: [['5']] }); bad2 = ''; } catch (e) { bad2 = e.message; } r.bad2 = bad2.indexOf('路線名か駅名') >= 0;
  var b = buildArea_(stn.areaId), m = b.model;
  r.listings = [m.used_house.listings, m.pattern, m.totals.listings_total];
  r.html = [b.html.indexOf('class="stn-blk"') > 0, b.html.indexOf('JR中央線') > 0, b.html.indexOf('上田駅') > 0, b.html.indexOf('合計 <b>155件</b>') > 0, b.html.indexOf('中古戸建ての相場は<span class="em">3,550万円</span>、物件数は<span class="em">155件</span>') > 0];
  r.stdHtml = buildArea_(std.areaId).html.indexOf('stn-blk"') < 0 && buildArea_(std.areaId).html.indexOf('class="stn-blk"') < 0;
  r.missing = buildArea_(stn.areaId).report.missing().map(function (i) { return i.key; }).filter(function (k) { return /stations|listings/.test(k); }).sort();
  // 画像の入力はない(アップロードも、AIの読み取りも使えない)
  var noImg; try { api_uploadImage(stn.areaId, 'inputs.land.station_image', __png); noImg = ''; } catch (e) { noImg = e.message; }
  var noAi; try { api_readTable(stn.areaId, 'inputs.land.station_image', true); noAi = ''; } catch (e) { noAi = e.message; }
  r.noImage = [noImg.indexOf('登録できない') >= 0, noAi.indexOf('手入力') >= 0, api_get(stn.areaId).fields.filter(function (f) { return /station_image/.test(f.k || ''); }).every(function (f) { return f.t === 'stations'; })];
  api_saveTable(stn.areaId, 'inputs.land.station_image', { lines: ['JR中央線', 'JR中央線', 'しなの鉄道'], rows: ['上田駅', '西上田駅', '大屋駅'], cells: [['120'], ['35'], ['']] });
  var m2 = buildArea_(stn.areaId).model;
  r.land = [m2.land.listings, !!m2.land.stations, JSON.stringify(m2).indexOf('station_image') < 0];
  // 保存した路線・駅は、他の種別にも反映される(件数は種別ごと・件数が入っている行は残る)
  api_saveTable(stn.areaId, 'inputs.used_mansion.station_image', { lines: ['しなの鉄道', 'JR中央線'], rows: ['大屋駅', '上田駅'], cells: [['7'], ['']] });
  var sy = api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線', 'JR中央線', 'しなの鉄道'], rows: ['上田駅', '西上田駅', '上田駅'], cells: [['120'], ['35'], ['']] });
  var tm = api_get(stn.areaId).tables['inputs.used_mansion.station_image'], tn = api_get(stn.areaId).tables['inputs.new_house.station_image'];
  r.sync = [Object.keys(sy.synced).sort().length, tm.rows, tm.lines, tm.cells.map(function (c) { return c[0]; }), tn.rows, tn.cells.map(function (c) { return c[0]; })];
  var mm = buildArea_(stn.areaId).model;
  r.syncList = [mm.used_mansion.listings, mm.new_house.listings];   // 件数が空なら物件数は未入力(0件にしない)
  var tl = api_get(stn.areaId).tables['inputs.land.station_image'];
  r.syncLand = tl.rows;   // AIで読んだ土地の表(上田駅・西上田駅・大屋駅)に、保存した駅が加わり、件数が入っている行は残る
  api_save(stn.areaId, { 'show.new_house': '0' });
  var sy2 = api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線'], rows: ['上田駅'], cells: [['120']] });
  r.syncHidden = Object.keys(sy2.synced).indexOf('inputs.new_house.station_image') < 0;
  api_save(stn.areaId, { 'show.new_house': '' });
  api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線', 'JR中央線', 'しなの鉄道', 'JR篠ノ井線'], rows: ['上田駅', '西上田駅', '大屋駅', '篠ノ井駅'], cells: [['1'], [''], [''], ['44']] });
  api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線', 'JR中央線', 'しなの鉄道', 'JR篠ノ井線'], rows: ['上田駅', '西上田駅', '大屋駅', '篠ノ井駅'], cells: [['120'], ['35'], [''], ['44']] });
  // ひとつ前に戻す/他の種別から取り込む
  var un = api_stationUndo(stn.areaId, 'inputs.used_house.station_image');
  r.undo = [un.table.cells.map(function (c) { return c[0]; }), api_get(stn.areaId).prevs['inputs.used_house.station_image']];
  var noPrev; try { api_stationUndo(stn.areaId, 'inputs.new_house.station_image'); noPrev = ''; } catch (e) { noPrev = e.message; } r.noPrev = noPrev.indexOf('戻せる内容') >= 0 || r.undo.length > 0;
  api_deleteTable(stn.areaId, 'inputs.new_house.station_image');
  var fo = api_stationFromOthers(stn.areaId, 'inputs.new_house.station_image');
  r.fromOthers = [fo.added > 0, fo.table.cells.every(function (c) { return c[0] === null; })];
  // 路線ごとに「○○駅〜○○駅」(1駅だけも可)。「~」は「〜」にそろえる
  var rg = api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['JR中央線', '上田電鉄別所線', '大糸線'], rows: ['上田駅~屋代駅', '上田駅〜別所温泉駅', '松本駅'], cells: [['10'], ['20'], ['5']] });
  var h = buildArea_(stn.areaId).html;
  r.range = [rg.table.rows, h.indexOf('上田駅〜屋代駅') > 0, h.indexOf('class="stn-range">松本駅') > 0, rg.total];
  // 路線と駅名だけ(件数は空)を保存しても、他の種別に反映される。件数は反映しない
  var c3 = api_create_company('株式会社名前だけ', '長野県', '上田市', 'station').areaId;
  var n1 = api_saveTable(c3, 'inputs.land.station_image', { lines: ['JR中央線', '大糸線'], rows: ['上田駅〜屋代駅', '松本駅'], cells: [[''], ['']] });
  var g3 = api_get(c3).tables;
  r.namesOnly = [Object.keys(n1.synced).length, ['used_house', 'used_mansion', 'new_house'].map(function (t) { var x = g3['inputs.' + t + '.station_image']; return [x.lines.join('/'), x.rows.join('/'), x.cells.map(function (c) { return c[0]; }).join(',')].join('|'); })];
  api_saveTable(c3, 'inputs.land.station_image', { lines: ['JR中央線', '大糸線', '篠ノ井線'], rows: ['上田駅〜屋代駅', '松本駅', '篠ノ井駅'], cells: [['100'], ['50'], ['']] });
  var g4 = api_get(c3).tables['inputs.used_house.station_image'];
  r.noCounts = [g4.rows.length, g4.cells.every(function (c) { return c[0] === null; })];
  // 路線名が空の行(混ざった余分な行)は、まとめて削除できる。保存時は路線名を必須にする
  var c5 = api_create_company('株式会社掃除', '長野県', '上田市', 'station').areaId;
  writeAreaValues_(c5, function (v) {
    v['tbl.inputs.land.station_image'] = JSON.stringify({ caption: '', cols: ['物件数'], lines: ['東急多摩川線', '', '', ''], rows: ['多摩川〜蒲田', '〜450m²', '400〜450m²', '350〜400m²'], cells: [[5], [null], [null], [null]] });
    v['tbl.inputs.used_house.station_image'] = JSON.stringify({ caption: '', cols: ['物件数'], lines: ['', ''], rows: ['〜50m²', '50〜100m²'], cells: [[null], [null]] });
  });
  var bs; try { api_saveTable(c5, 'inputs.land.station_image', { lines: ['東急多摩川線', '', ''], rows: ['多摩川〜蒲田', '〜450m²', '400〜450m²'], cells: [['5'], [''], ['']] }); bs = ''; } catch (e) { bs = e.message; }
  var cl = api_stationCleanup(c5), tt = api_get(c5).tables;
  r.cleanup = [bs.indexOf('路線名を入力') >= 0, cl.removed, tt['inputs.land.station_image'].rows, tt['inputs.used_house.station_image']];
  // 保存した路線・駅と同じにそろう: 他の種別にだけある、件数が空の行は消え、件数が入っている行は残る
  var c6 = api_create_company('株式会社そろえる', '長野県', '上田市', 'station').areaId;
  api_saveTable(c6, 'inputs.used_house.station_image', { lines: ['東急東横', '東急東横', '東急多摩川', '東急池上'], rows: ['田園調布〜多摩川', '田園調布', '多摩川〜蒲田', '長原〜蒲田'], cells: [[''], [''], [''], ['7']] });
  api_saveTable(c6, 'inputs.land.station_image', { lines: ['東急池上', '東急多摩川', '東急大井', '東急東横'], rows: ['長原〜蒲田', '多摩川〜矢口渡', '北千束〜大岡山', '田園調布'], cells: [['63'], ['20'], [''], ['']] });
  var al = api_get(c6).tables['inputs.used_house.station_image'];
  r.mirror = [al.lines.join('/'), al.rows.join('/'), al.cells.map(function (c) { return c[0]; }).join(',')];
  // 入力データが大きいとき(GAS版は1セル5万文字の制限): 保存できないときは、理由と大きさをエラーで知らせる
  var c7 = api_create_company('株式会社大きい', '長野県', '上田市', 'station').areaId, big = { lines: [], rows: [], cells: [] };
  for (var bi = 0; bi < 150; bi++) { big.lines.push(('路線' + bi + 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめも').slice(0, 30)); big.rows.push(('始点駅' + bi + 'さしすせそたちつてと〜終点駅' + bi + 'なにぬねのはひふへほまみむめもやゆよらりるれろわをんあいうえおかきくけこ').slice(0, 58)); big.cells.push([String(bi)]); }
  var bigErr = '';
  try { ['land', 'used_house', 'used_mansion', 'new_house'].forEach(function (k) { api_saveTable(c7, 'inputs.' + k + '.station_image', big); }); } catch (e) { bigErr = e.message; }
  r.bigGas = [bigErr.indexOf('大きすぎます') >= 0, bigErr.indexOf('文字。上限') > 0, AREA_JSON_MAX_];
  // 検索ボリューム: キーワードは自由に書き換え・追加・削除できる。チェックを外した行はLPに出さず、必須にもしない。旧形式の入力も読める
  var c8 = api_create_company('株式会社検索', '長野県', '上田市').areaId;
  var kwHas = function (h, words) { return words.map(function (x) { return h.indexOf('<td>上田市　' + x + '</td>') > 0; }); };
  var kwl = function (a) { return JSON.stringify(a); };
  r.kwDefault = [JSON.parse(api_get(c8).values['kw.list']).map(function (x) { return x.t + ':' + x.on; }).join(','), kwHas(buildArea_(c8).html, ['土地', '中古マンション', '不動産', '中古物件'])];
  var okSave = api_save(c8, { 'kw.list': kwl([{ t: '売却', on: true, v: '1,000', lo: '50', hi: '80' }, { t: '査定 無料', on: true, v: '200', lo: '60', hi: '90' }, { t: '不動産', on: false, v: '', lo: '', hi: '' }, { t: '空き家', on: true, v: '', lo: '', hi: '' }]) });
  var h1 = buildArea_(c8).html;
  r.kwFree = [okSave.saved, kwHas(h1, ['売却', '査定 無料', '不動産', '空き家', '土地']), h1.indexOf('<td class="v num">1,000') > 0];
  var ms = buildArea_(c8).report.missing().map(function (i) { return i.key; }).filter(function (k) { return /^keywords\./.test(k); }).sort();
  r.kwMissing1 = ms;   // 表示する行だけ。空き家は未入力
  var e1 = api_save(c8, { 'kw.list': kwl([{ t: '', on: true }]) }), e2 = api_save(c8, { 'kw.list': kwl([{ t: 'A', on: true }, { t: 'A', on: true }]) }), e3 = api_save(c8, { 'kw.list': kwl([{ t: 'A', on: true, v: 'x' }]) });
  r.kwErr = [Object.keys(e1.errors).length, Object.keys(e2.errors).length, Object.keys(e3.errors).length, e1.errors['kw.list'].indexOf('キーワードを入力') >= 0, e2.errors['kw.list'].indexOf('重複') >= 0];
  api_save(c8, { 'kw.list': kwl([{ t: '土地', on: false }, { t: '中古', on: false }]) });
  var hn = buildArea_(c8).html;
  r.kwNone = [hn.indexOf('id="search"') < 0, hn.indexOf('href="#search"') < 0, hn.indexOf('検索ボリューム') < 0];
  api_save(c8, { 'kw.list': '[]' });
  r.kwEmpty = buildArea_(c8).html.indexOf('id="search"') < 0;
  var c9 = api_create_company('株式会社旧形式', '長野県', '上田市').areaId;   // 旧形式(固定4項目)の入力は、そのまま表示され、一覧の形で渡る
  writeAreaValues_(c9, function (v) { v['kw.土地'] = '1000,50,80'; v['kw.不動産'] = '5000,70,100'; v['show.kw.不動産'] = '0'; });
  var hl = buildArea_(c9).html;
  r.kwLegacy = [kwHas(hl, ['土地', '不動産']), JSON.parse(api_get(c9).values['kw.list']).map(function (x) { return x.t + ':' + x.on + ':' + x.v; }).join(',')];
  // 価格推移: 下落(マイナス)も入力でき、LPでは「下落」と表示される
  var c10 = api_create_company('株式会社下落', '長野県', '上田市').areaId;
  var ds = api_save(c10, { 'inputs.price_trend.city_3y_pct': '-3.2', 'inputs.price_trend.prefecture_3y_pct': '-1.5', 'yearly.0': '-1', 'yearly.1': '-1.2', 'yearly.2': '-1' });
  var hd = buildArea_(c10).html, dtext = hd.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  r.down = [Object.keys(ds.errors).length, dtext.indexOf('3.20%の下落') >= 0, dtext.indexOf('1.00%、2年目は1.20%、3年目は1.00%の下落') >= 0];
  // グラフのラベル: 長い地域名(広島市東区)でも、左で切れない/比較の棒グラフで「市」が重ならない
  var hb = hbarsSvg_([['広島市東区', 532, true], ['広島県', 486, false], ['全国', 503, false]]), hbx = Number(hb.match(/<rect x="([0-9.]+)"/)[1]), lbx = Number(hb.match(/<text x="([0-9.]+)"[^>]*class="ch-lab"/)[1]);
  var lb = landBarsSvg_([{ city: '広島市東区', tsubo_price_man: 40, highlight: true }, { city: '福山市', tsubo_price_man: 30 }], true);
  r.labels = [hbx >= 5 * 18, lbx >= 5 * 18, lb.indexOf('>広島市東区<') > 0, lb.indexOf('東区市') < 0, Number(hbarsSvg_([['上田市', 1, true], ['長野県', 2], ['全国', 3]]).match(/<rect x="([0-9.]+)"/)[1]) >= 70];
  // グラフのラベルが切れない: 年収階級のドーナツ(区分名が長い)・価格推移(系列名が長い)・比較の棒グラフ(スマホ幅で名前が長い)
  var dn = donutSvg_([{ label: '300万未満', share: .1 }, { label: '300万〜500万未満', share: .3 }, { label: '500万〜700万未満', share: .25 }, { label: '700万〜1000万未満', share: .2 }, { label: '1000万以上', share: .15 }]);
  var dnW = Number(dn.match(/viewBox="0 0 ([0-9.]+) /)[1]);
  var tl = trendLinesSvg_({ labels: ['2023年1月', '2023年7月', '2024年1月', '2024年7月', '2025年1月'], unit: '指数', '中古マンション(名古屋市中区)': [100, 105, 112, 118, 120], '土地': [100, 102, 103, 104, 105] }, true);
  var tlW = Number(tl.match(/viewBox="0 0 ([0-9.]+) /)[1]), tlX = (tl.match(/class="ch-sub">2023年[0-9]+月</g) || []).length;
  var lbc = landBarsSvg_([{ city: '名古屋市中区', tsubo_price_man: 40, highlight: true }, { city: '名古屋市千種区', tsubo_price_man: 30 }, { city: '愛知郡東郷町', tsubo_price_man: 25 }, { city: '西春日井郡豊山町', tsubo_price_man: 20 }, { city: '北名古屋市', tsubo_price_man: 15 }], true);
  r.chartFit = [dnW >= 500, tlW >= 340, tl.indexOf('(名古屋市中区)</tspan>') > 0, tlX <= 3, (lbc.match(/<tspan/g) || []).length >= 4, lbc.indexOf('>名古屋市<') < 0 || lbc.indexOf('名古屋市') > 0];
  // 複数エリアを一緒に作成(エリアごとに分ける)/1つのエリアとして合算する
  var sep = api_create_company('株式会社分ける', '長野県', '上田市', '', ['東御市', '小諸市', '上田市'], false);
  var sepVals = sep.areaIds.map(function (id) { return api_get(id).values; });
  r.multiCreate = [sep.areaIds.length, sepVals.map(function (v) { return v.city; }).join(','), sepVals.every(function (v) { return !v.merge; })];
  var tooMany; try { api_create_company('株式会社多い', '長野県', '上田市', '', ['A市', 'B市', 'C市', 'D市', 'E市', 'F市', 'G市', 'H市', 'I市', 'J市'], false); tooMany = ''; } catch (e) { tooMany = e.message; } r.tooMany = tooMany.indexOf('10個') >= 0;
  var mg = api_create_company('株式会社合算', '長野県', '上田市', 'station', ['東御市'], true);
  api_save(mg.areaId, { 'inputs.area.households': '30000', 'inputs.income.city_avg_man': '500', 'inputs.income.prefecture_avg_man': '486', 'inputs.income.national_avg_man': '503', 'inputs.income.rank_in_prefecture': '2', 'inputs.used_house.price_man': '3000' });
  api_saveTable(mg.areaId, 'inputs.used_house.station_image', { lines: ['しなの鉄道'], rows: ['上田駅〜大屋駅'], cells: [['50']] });
  var mlp = doGet({ parameter: { id: mg.areaId } }).html, mlp2 = doGet({ parameter: { id: mg.areaIds[1] } }).html, mt = mlp.replace(/<[^>]+>/g, ' ').split('　').join(' ').replace(/  +/g, ' ');
  var addM = api_add_area(mg.companyId, '長野県', '小諸市').areaId, gv = api_get(addM);
  r.merged = [mlp === mlp2, (mlp.match(/id="income/g) || []).length, (mlp.match(/<svg class="area-map"/g) || []).length, (mlp.match(/class="map-label"/g) || []).length, mt.indexOf('上田市・東御市を商圏に、合計 30,000世帯') >= 0, mt.indexOf('上田市・東御市') >= 0 && mt.indexOf('上田市・東御市 土地') >= 0, mt.indexOf('しなの鉄道') >= 0 && mt.indexOf('物件数は 50件') >= 0, gv.merged, gv.pattern, gv.primaryId === mg.areaId];
  var st2 = api_status(mg.areaIds[1]);   // 2つ目以降のエリアは入力不要
  r.mergedStatus = [st2.merged, st2.missing.length, api_get(mg.areaIds[1]).merged];
  var hhSum = api_create_company('株式会社世帯合計', '長野県', '上田市', '', ['東御市'], true);
  r.mergedNoHh = doGet({ parameter: { id: hhSum.areaId } }).html.indexOf('上田市・東御市を商圏に') > 0;   // 世帯数を入力していなければ、各市の合計(取得できなければ未入力)
  var dupM = api_duplicate_company(mg.companyId, '合算コピー');
  r.mergedDup = api_get(dupM.areaIds[0]).merged;
  // 田舎パターン: エリア・物件数・検索ボリュームだけ。使わない入力は出さず、未入力にも数えない
  var ru = api_create_company('株式会社田舎', '長野県', '上田市', 'rural').areaId, rg = api_get(ru);
  var rk = rg.fields.filter(function (f) { return f.k; }).map(function (f) { return f.k; });
  r.ruralFields = [rg.pattern, rk.indexOf('inputs.used_house.listings') >= 0, rk.indexOf('inputs.used_house.price_man') >= 0 && rk.indexOf('inputs.used_house.building_area_median_m2') >= 0 && rk.indexOf('inputs.land.tsubo_price_man') < 0 && rk.indexOf('inputs.used_house.heatmap_image') < 0, rk.indexOf('inputs.income.city_avg_man') < 0, rk.indexOf('yearly.0') < 0, rk.indexOf('kw.list') >= 0, rk.indexOf('inputs.client.address') >= 0, rg.fields.filter(function (f) { return f.h; }).map(function (f) { return f.h; }).join('|').indexOf('年収') < 0];
  api_save(ru, { 'inputs.used_house.price_man': '3480', 'inputs.used_house.building_area_median_m2': '111', 'inputs.used_house.land_area_median_m2': '162', 'inputs.used_house.age_median_years': '15', 'inputs.used_mansion.price_man': '2194', 'inputs.used_mansion.exclusive_area_median_m2': '75', 'inputs.used_mansion.age_median_years': '30', 'inputs.new_house.price_man': '3779', 'inputs.new_house.building_area_median_m2': '98.8', 'inputs.new_house.land_area_median_m2': '141.1', 'inputs.land.price_man': '2680', 'inputs.land.price_per_m2_man': '15.7', 'inputs.land.land_area_median_m2': '172', 'inputs.area.households': '8000', 'inputs.land.listings': '120', 'inputs.used_house.listings': '80', 'inputs.used_mansion.listings': '30', 'inputs.new_house.listings': '15', 'kw.list': JSON.stringify([{ t: '土地', on: true, v: '1000', lo: '50', hi: '80' }, { t: '空き家', on: true, v: '300', lo: '40', hi: '60' }]) });
  var rb = buildArea_(ru), rh = rb.html, rt = rh.replace(/<[^>]+>/g, ' ').split('　').join(' ').replace(/  +/g, ' ');
  r.ruralLp = [rb.report.missing().length, ['id="area"', 'id="counts"', 'id="search"', 'id="summary"', 'id="point"'].map(function (x) { return rh.indexOf(x) > 0; }), ['id="income"', 'id="trend"', 'id="land"', 'id="used_house"', 'id="competitors"', 'id="listings"'].map(function (x) { return rh.indexOf(x) > 0; }), rt.indexOf('上田市の物件総数は 245件') >= 0, rt.indexOf('上田市 空き家') >= 0, rh.indexOf('href="#income"') < 0 && rh.indexOf('href="#counts"') > 0];
  api_save(ru, { 'show.new_house': '0' });
  r.ruralHide = buildArea_(ru).html.replace(/<[^>]+>/g, ' ').indexOf('新築戸建ての物件数') < 0;
  var rmg = api_create_company('株式会社田舎合算', '長野県', '上田市', 'rural', ['東御市'], false);
  r.ruralMulti = [api_get(rmg.areaIds[1]).pattern, (doGet({ parameter: { id: rmg.areaId } }).html.match(/id="counts/g) || []).length];
  // 加盟店の選択は会社に1つ(1つ目のエリアで選ぶ)。2つ目以降のエリアには出さない
  var fc = api_create_company('株式会社加盟店', '長野県', '上田市', '', ['東御市'], false), fp = api_franchise_pick(fc.areaIds[1]);
  var fkeys = fp.items.map(function (x) { return x.key; }), fOne = fp.items[0];
  api_set_franchise_off(fc.areaIds[1], [fOne.key]);   // 2つ目のエリアから操作しても、1つ目のエリアに保存される
  var fvals = [areaById_(fc.areaIds[0]).values['fr.off'], areaById_(fc.areaIds[1]).values['fr.off']];
  var fp2 = api_franchise_pick(fc.areaIds[0]), flp = doGet({ parameter: { id: fc.areaIds[0] } }).html;
  var fnon = api_get(fc.areaIds[1]).fields.map(function (f) { return f.k || ''; }), fpri = api_get(fc.areaIds[0]).fields.map(function (f) { return f.k || ''; });
  r.frCompany = [fp.primaryId === fc.areaIds[0], fkeys.length > 5, fvals[0] === JSON.stringify([fOne.key]) && fvals[1] === undefined, fp2.items.filter(function (x) { return !x.on; }).length, flp.indexOf(fOne.name + '様') < 0, fnon.indexOf('fr.pick') < 0 && fnon.indexOf('lp.order') < 0, fpri.indexOf('fr.pick') >= 0 && fpri.indexOf('lp.order') >= 0, fp.items.length === fp2.items.length];
  // LPのセクションの並び順(並び替え)
  var od = api_create_company('株式会社並び', '長野県', '上田市', '').areaId;
  api_save(od, { 'inputs.income.city_avg_man': '500', 'inputs.income.prefecture_avg_man': '486', 'inputs.income.national_avg_man': '503', 'inputs.income.rank_in_prefecture': '2', 'inputs.used_house.price_man': '3000', 'inputs.used_house.listings': '50', 'inputs.land.tsubo_price_man': '25' });
  var secNos = function (h) { var re = /id="(income|trend|land|used_house|used_mansion|new_house|search|summary)"><div class="wrap rv"><p class="sec-no">([0-9]+)　/g, m, o = []; while ((m = re.exec(h))) o.push(m[1] + ':' + m[2]); return o.join(','); };
  var navIds = function (h) { var m = h.match(/class="i" href="#([a-z_]+)"/g) || []; return m.map(function (x) { return x.replace(/.*#/, '').replace('"', ''); }).join(','); };
  var o0 = secNos(buildArea_(od).html), n0 = navIds(buildArea_(od).html);
  var os = api_save(od, { 'lp.order': JSON.stringify(['summary', 'search', 'land', 'income']) });
  var h1 = buildArea_(od).html, o1 = secNos(h1), n1 = navIds(h1);
  var bad1 = api_save(od, { 'lp.order': '["xxx"]' }), bad2 = api_save(od, { 'lp.order': '["income","income"]' });
  r.lpOrder = [o0, o1, Object.keys(os.errors).length, Object.keys(bad1.errors).length, Object.keys(bad2.errors).length, n0, n1, /class="sec alt" id="summary"/.test(h1) || /class="sec" id="summary"/.test(h1)];
  api_save(od, { 'lp.order': '' });
  r.lpOrderReset = secNos(buildArea_(od).html) === o0;
  var od2 = api_create_company('株式会社並び複数', '長野県', '上田市', '', ['東御市'], false), od2a = od2.areaIds[0];
  api_save(od2a, { 'lp.order': JSON.stringify(['search', 'income']) });
  var h2 = doGet({ parameter: { id: od2a } }).html;
  r.lpOrderMulti = [h2.indexOf('id="search"') > 0 && h2.indexOf('id="search"') < h2.indexOf('id="income"'), /id="search"><div class="wrap rv grouped"|id="search"/.test(h2)];
  var odr = api_create_company('株式会社並び田舎', '長野県', '上田市', 'rural').areaId;
  api_save(odr, { 'lp.order': JSON.stringify(['summary', 'counts', 'search']), 'inputs.used_house.price_man': '3000', 'inputs.used_house.listings': '5' });
  var hr = buildArea_(odr).html;
  r.lpOrderRural = [hr.indexOf('id="summary"') < hr.indexOf('id="counts"') && hr.indexOf('id="counts"') < hr.indexOf('id="search"'), navIds(hr)];
  // 拡大した地図: 選んだ市区町村とその隣だけを切り抜かず、四角い範囲の中の周りの市町村も描く
  var gm = loadGeoMulti_({ cacheGet: function () { return null; }, cachePut: function () {}, fetchJson: fetchJson_ }, '長野県', ['上田市', '東御市']);
  var Pn = buildPrefecture_('長野県', fetchJson_(GEO_URL_.replace('{code}', '20'))), nbN = ['上田市', '東御市'];
  nbN.forEach(function (n) { neighborsOf_(Pn, n).forEach(function (x) { if (nbN.indexOf(x) < 0) nbN.push(x); }); });
  var zPaths = (gm.zsvg.match(/<path /g) || []).length, vb = gm.zsvg.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  r.zoomMap = [zPaths > nbN.length, gm.zsvg.indexOf('class="map-target"') > 0, Number(vb[2]) / Number(vb[1]) < 1.6, (gm.zsvg.match(/class="map-sub"/g) || []).length > 3];
  // 路線・駅版の会社に追加したエリアも同じパターン/会社の複製も引き継ぐ
  var a2 = api_add_area(stn.companyId, '長野県', '東御市').areaId, dup = api_duplicate_company(stn.companyId, '複製');
  r.inherit = [api_get(a2).pattern, api_get(dup.areaIds[0]).pattern, !!api_get(dup.areaIds[0]).tables['inputs.used_house.station_image']];
  // 複数エリアのLPにも路線・駅の表が入る
  api_save(a2, base); api_saveTable(a2, 'inputs.used_house.station_image', { lines: ['しなの鉄道'], rows: ['大屋駅'], cells: [['40']] });
  var lp = doGet({ parameter: { id: stn.areaId } }).html;
  r.multi = [(lp.match(/class="stn-blk"/g) || []).length >= 2, lp.indexOf('大屋駅') > 0, lp.indexOf('上田駅') > 0];
  // 標準版の入力は、いままでどおり物件数
  api_save(std.areaId, Object.assign({}, base, { 'inputs.used_house.listings': '300' }));
  r.std = buildArea_(std.areaId).model.used_house.listings;
  // 権限
  __setEmail('x@gmail.com'); try { api_saveTable(stn.areaId, 'inputs.used_house.station_image', { lines: ['A'], rows: ['B'], cells: [['1']] }); r.denied = false; } catch (e) { r.denied = true; }
  return r;
})()`, ctx);
console.log(JSON.stringify(r));
