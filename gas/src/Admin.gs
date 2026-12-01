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

var BUILD_ID_ = '__BUILD__';   // 版の識別子(gas/build.py が埋め込む)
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
