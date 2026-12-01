"""Apps Script 版(gas/)が Python 版と同じ結果を出すことの突き合わせテスト(node が必要)。"""
import csv
import json
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

from areasheet import cli, listings
from areasheet.pipeline import ROOT
from conftest import make_listings_csv

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="node が無い")
GAS = ROOT / "gas"


def _plain(o):
    if isinstance(o, dict):
        return {k: _plain(v) for k, v in o.items()}
    if isinstance(o, list):
        return [_plain(v) for v in o]
    return o.isoformat() if hasattr(o, "isoformat") else o


def run_js(**inp):
    subprocess.run(["python3", str(GAS / "build.py")], check=True, capture_output=True)
    r = subprocess.run(["node", str(GAS / "test" / "run.js")], input=json.dumps(inp), capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def no_households(cfg):
    """入力システムは構成比(%)だけを入力する(世帯数の件数は載せない)ので、Python版の比較用にも件数を外す"""
    cfg = json.loads(json.dumps(cfg))
    for b in cfg["inputs"]["income"]["brackets"]:
        b.pop("households", None)
    return cfg


def py_model(tmp_path, cfg, name):
    p = tmp_path / f"{name}.yaml"
    p.write_text(yaml.safe_dump(cfg, allow_unicode=True), "utf8")
    res = cli.generate(p, out_root=tmp_path / "out", pdf=False, offline=True)
    return json.loads((Path(res["dir"]) / "data.json").read_text("utf8"))


def geo_dir(pref):
    return str(ROOT / "data" / "cache" / pref)


def franchises():
    return list(csv.DictReader((ROOT / "data" / "franchises.csv").open(encoding="utf-8-sig")))


def same(a, b):
    if isinstance(b, dict):
        bn = {k: v for k, v in b.items() if v is not None}   # 値の無い項目は、キーが無いのと同じ扱い
        an = {k: v for k, v in a.items() if v is not None}
        return an.keys() == bn.keys() and all(same(an[k], bn[k]) for k in bn)
    if isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    return a == pytest.approx(b) if isinstance(b, (int, float)) and not isinstance(b, bool) else a == b


def compare_models(py, js):
    for sec in ("totals", "income", "price_trend", "used_house", "used_mansion", "new_house"):
        for k, v in py["model"][sec].items():
            if k in ("source", "date", "ai_note", "heatmaps", "heatmap_image", "image", "series") or v is None:
                continue
            assert same(js["model"][sec][k], v), (sec, k, js["model"][sec][k], v)
    for k in ("tsubo_price_man", "listings", "price_man", "tsubo_note"):
        assert js["model"]["land"][k] == py["model"]["land"][k], k
    assert [r["keyword"] for r in js["model"]["keywords"]["rows"]] == [r["keyword"] for r in py["model"]["keywords"]["rows"]]
    assert [f["name"] for f in js["model"]["area"]["franchise"]["items"]] == [f["name"] for f in py["model"]["area"]["franchise"]["items"]]
    assert js["model"]["land"]["compare"]["suggested"] == py["model"]["land"]["compare"]["suggested"]
    assert js["model"]["meta"]["municipalities_in_prefecture"] == py["model"]["meta"]["municipalities_in_prefecture"]
    pm = {i["key"] for i in py["report"] if i["status"] == "missing"}
    jm = {i["key"] for i in js["report"] if i["status"] == "missing"}
    assert pm == jm, (pm ^ jm)


def test_ueda_parity(tmp_path):
    cfg = _plain(yaml.safe_load((ROOT / "configs" / "example-ueda.yaml").read_text("utf8")))
    cfg = no_households(cfg)
    py = py_model(tmp_path, cfg, "ueda")
    js = run_js(cfg=cfg, franchiseRows=franchises(), listingRows=[], geoDir=geo_dir("長野県"))
    compare_models(py, js)
    assert all(c["ok"] for c in js["checks"]), js["checks"]
    assert "noindex" in js["html"] and "https://cdn." not in js["html"]


def test_listings_csv_parity(tmp_path):
    csvp = make_listings_csv(tmp_path / "l.csv")
    cfg = {"company": "株式会社テスト工務店", "prefecture": "愛知県", "city": "岡崎市", "created": "2026-02-03",
           "inputs": {"listings_csv": str(csvp), "listings_source": "ダミー", "listings_date": "2026-02-01"}}
    py = py_model(tmp_path, cfg, "ok")
    rows = [{"type": r["type"], "price_man": float(r["price_man"]),
             **{k: (float(r[k]) if r[k] else None) for k in ("land_area_m2", "building_area_m2", "exclusive_area_m2", "age_years")},
             "zone": r["zone"]} for r in csv.DictReader(csvp.open(encoding="utf8"))]
    jcfg = {k: v for k, v in cfg.items()}
    jcfg["inputs"] = {"listings_source": "ダミー", "listings_date": "2026-02-01"}
    js = run_js(cfg=jcfg, franchiseRows=franchises(), listingRows=rows, geoDir=geo_dir("愛知県"))
    compare_models(py, js)
    for t in ("used_house", "new_house", "used_mansion"):
        assert js["model"][t]["heatmaps"].keys() == py["model"][t]["heatmaps"].keys()
        for k, h in py["model"][t]["heatmaps"].items():
            assert js["model"][t]["heatmaps"][k]["grid"] == h["grid"], (t, k)
    assert js["model"]["land"]["tsubo_price_low_rise_residential_man"] == py["model"]["land"]["tsubo_price_low_rise_residential_man"]
    assert all(c["ok"] for c in js["checks"])
    for s in ["上田", "リフォームワン", "ミライズ", "株式会社○○"]:
        assert s not in js["html"]


def sheet_values(cfg):
    """設定 → シートの「キー→表示文字列」(人が入力する形)"""
    i = cfg["inputs"]
    v = {"company": cfg["company"], "prefecture": cfg["prefecture"], "city": cfg["city"], "created": cfg["created"]}

    def put(prefix, d):
        for k, x in d.items():
            if isinstance(x, (str, int, float)):
                v[f"{prefix}.{k}"] = str(x)
    put("inputs.area", i["area"])
    put("inputs.income", {k: x for k, x in i["income"].items() if k != "brackets"})
    for n, b in enumerate(i["income"]["brackets"]):
        v[f"bracket_sh.{n}"] = str(round(b["share"] * 100, 1))
    put("inputs.price_trend", {k: x for k, x in i["price_trend"].items() if k != "yearly_pct"})
    for n, y in enumerate(i["price_trend"]["yearly_pct"]):
        v[f"yearly.{n}"] = str(y)
    v["inputs.listings_source"], v["inputs.listings_date"] = i["listings_source"], str(i["listings_date"])
    for sec in ("land", "used_house", "used_mansion", "new_house"):
        put(f"inputs.{sec}", {k: x for k, x in i[sec].items() if k != "compare_cities"})
    for n, c in enumerate(i["land"]["compare_cities"]):
        v[f"compare.{n}"] = f"{c['city']},{c['tsubo_price_man']},{c['listings']}"
    v["inputs.keywords.source"], v["inputs.keywords.date"] = i["keywords"]["source"], str(i["keywords"]["date"])
    v["kw.list"] = json.dumps([dict(t=r["term"], on=True, v=str(r["monthly_volume"]), lo=str(r["cpc_low_yen"]), hi=str(r["cpc_high_yen"])) for r in i["keywords"]["rows"]], ensure_ascii=False)
    for n, c in enumerate(cfg["competitors"]):
        v[f"comp.{n}"] = f"{c['name']},{c['area']},{c['url']}"
    return v


def test_sheet_input_gives_same_result_as_config(tmp_path):
    cfg = _plain(yaml.safe_load((ROOT / "configs" / "example-ueda.yaml").read_text("utf8")))
    cfg = no_households(cfg)
    py = py_model(tmp_path, cfg, "ueda")
    js = run_js(vals=sheet_values(cfg), franchiseRows=franchises(), listingRows=[], geoDir=geo_dir("長野県"))
    compare_models(py, js)
    assert js["model"]["totals"]["listings_total"] == 414 and js["model"]["totals"]["brokerage_unit_display_man"] == 47


def test_blank_sheet_reports_missing_not_guesses(tmp_path):
    js = run_js(vals={"company": "株式会社テスト", "prefecture": "長野県", "city": "上田市"}, franchiseRows=franchises(),
                listingRows=[], geoDir=geo_dir("長野県"))
    assert js["model"]["totals"]["listings_total"] is None and js["model"]["income"]["body"] is None
    assert len([i for i in js["report"] if i["status"] == "missing"]) > 20
    assert "未入力" in js["html"]


def run_node(script, inp, *args):
    subprocess.run(["python3", str(GAS / "build.py")], check=True, capture_output=True)
    r = subprocess.run(["node", str(GAS / "test" / script), *args], input=json.dumps(inp), capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_input_system_api(tmp_path):
    """入力システムのサーバー側: メールでの利用者確認・会社とエリア・保存・検証・固定出典・入力日の自動記録・画像・加盟店・設定"""
    cfg = _plain(yaml.safe_load((ROOT / "configs" / "example-ueda.yaml").read_text("utf8")))
    vals = {k: v for k, v in sheet_values(cfg).items() if k not in ("company", "prefecture", "city")}
    fx = ROOT / "tests" / "fixtures"
    r = run_node("api_test.js", dict(values=vals, geoDir=geo_dir("長野県"), rawCsv1=(fx / "franchise_raw_1.csv").read_text("utf-8"),
                                     rawCsv2=(fx / "franchise_raw_2.csv").read_text("utf-8")))
    assert r["sheets0"] == "エリア,会社,加盟店一覧,商談先一覧,設定" and r["sheetsAfter"] and r["sheetsEnd"]   # 商談ごとにタブは増えない(商談先一覧は1枚)
    assert r["seedCount"] == 201                                                   # 添付CSVから作った加盟店一覧が最初から入る
    # ログイン: メールアドレスが @bukkenking.com のアカウントだけ(取得できない/社外/なりすましは全APIが拒否)
    assert r["deniedNoEmail"] and r["deniedGmail"] and r["deniedLookalike"] and r["whoami"] == "ishikawa@bukkenking.com"
    assert r["companies"] == 2 and r["areasOfFirst"] == 2 and r["siblings"] == 2    # 1社に複数のエリア
    assert all(r["badCreate"]) and r["metaClean"]
    assert r["imageKeys"] == ["inputs.price_trend.image", "inputs.used_house.heatmap_image",
                              "inputs.used_mansion.heatmap_image", "inputs.new_house.heatmap_image"]
    assert set(r["valErr"]["errors"]) == {"inputs.income.city_avg_man", "bogus", "auto.date.income", "compare.0", "inputs.price_trend.image", "company"}
    assert r["valErr"]["saved"] == 1 and r["save"]["errors"] == {} and r["dateAuto"]  # 正しい項目だけ保存/取得日は自動
    assert r["upBad"][0] and r["upBad"][1] and r["imgRef"] and r["oldTrashed"]
    assert r["uimg"] == 2                                                             # 貼った画像(価格推移・分布表)は小さめ表示のクラス付き
    assert r["lpImgCount"] == 3 and r["lpFixedSources"] and r["lpHas414"] and r["lpNoCta"] and r["lpAnonOk"]
    assert r["totals"] == {"listings_total": 414, "brokerage": 47} and r["checksNg"] == [] and r["missingStored"] == 3
    assert r["combinedSame"] and r["combinedMap"] and r["combinedKpi"] and r["combinedOnce"] and r["combinedUrl"] and r["combinedFr"]   # 会社の2エリアを1つのLPに(地図は1枚に2エリア/1エリア目の下に続ける/共通部分は1回)
    assert r["area2"] and r["status2"]                                              # 同じ会社の別エリアは別データ・別LP
    assert r["fr1"] and r["fr2"]                                                    # 上田市=同一市の2社、東御市=木楽ホーム
    assert r["frAdd"] and r["frBad"] and r["frStopped"] and r["frDel"] and r["frStoppedKept"]
    assert r["imp1"] == [0, 188, 0] and r["imp2"] == [0, 14, 0]                     # 添付CSVの再取り込みは更新のみ(重複しない)
    assert r["imp3"][:2] == [1, 0] and r["imp3"][2] == ["住所不明株式会社"] and r["impBad"]
    assert all(r["setBad"]) and r["settings"] == [1, 2, "APPID", "https://script.google.com/macros/s/AKfycbxTEST/exec", None]   # POINTの切り上げ単位の設定は無い
    assert r["urlProvisional"] and r["provisionalGone"]                              # 設定が未入力でもLPのURLが出る(仮)。入力すれば本URLになる
    assert r["listUrl"] and r["point420"] and r["rotated"] and all(r["lpBadId"])
    # 今回の変更
    assert r["heroNoTotals"] and r["heroNoKpi"]                                       # 物件総数・仲介単価はトップに出さない(まとめには残る)
    assert r["hpShown"] and r["trendText"] and r["incomeBody"] and r["munis"]         # 周辺加盟店の不動産HP / 価格推移の文章 / 構成比だけの年収文 / 市町村数は自動
    assert r["pctErr"][0] and r["pctErr"][1] and r["pctOk"] and r["noHhFields"]       # 構成比は0〜100の数値。世帯数の入力欄と市町村数の入力欄は無い
    assert r["trendDefault"] and r["trendHidden"] and r["trendMissingGone"] and r["trendBack"] and r["showBad"]   # 価格推移の表示/非表示(既定は表示)
    assert r["numbering"] == "01,02,03,04,05,06,07,08,09,10"                         # 非表示でも連番が詰まる
    assert r["estat"] == {"hh": 70809, "auto": True, "stored": "70809", "code": "20203", "date": "2026-01-19"}   # 世帯数の自動取得と保存
    assert r["estatNoRefetch"] and r["estatLp"] and r["estatField"] == 70809 and r["estatManualWins"] and r["estatBackToAuto"]
    assert r["estatTest"]["ok"] and not r["estatBadId"]["ok"] and "アプリケーションIDが無効" in r["estatBadId"]["message"]
    assert "試した表" in r["estatFail"] and r["estatFailCached"]                      # 失敗の理由を出し、連打しない
    assert r["areaDeleted"] and r["imagesTrashed"] and r["renamed"] and r["companyDeleted"]
    # 商談先一覧(自動で記載・更新)
    assert r["idxHead"] == "会社名,都道府県,市区町村,LPのURL,状態,作成日,更新日時,作成者,エリアID" and r["idxRow"] and r["idxCount"] and r["idxUpdated"]
    assert r["idxStatus"] in ("入力完了", "未入力 2件", "未入力 3件") and r["idxRotated"] and r["idxAfterRename"] and r["idxAreaDeleted"]
    # 会社の複製(エリア・入力内容・画像ごと。複製後は独立)
    assert r["dupName"] == "株式会社○○（コピー）" and r["dupAreas"] and r["dupValues"] and r["dupNewFiles"] and r["dupLp"] and r["dupIndex"]
    assert r["dupIndependent"] and r["dupDeleted"] and r["dupIdxGone"] and r["dupNamed"] and r["dupBad"]
    # 分布表の画像をAI(Claude API)で読み取って、内容そのままの表に作り直す
    assert "APIキーが未設定" in r["aiNoKey"] and r["aiKeyBad"] and r["aiKeySet"] and r["aiKeyNotInSheet"]   # キーは画面にもシートにも出さない
    assert all(r["aiBadKind"]) and r["aiCall"]                                         # 価格推移グラフは対象外(推測になるため)/画像はbase64で送る
    assert r["aiTable"] == [2, 3, 8, None, 29, 1] and r["aiNotSaved"] and r["aiLpBefore"]   # 読み取り結果は確認するまで保存・LP反映しない
    assert all(r["aiSaveBad"]) and r["aiSaved"] and r["aiLpTable"] and r["aiStatusOk"]    # 確認・修正して保存 → LPは表を表示(画像は出さない)
    assert r["aiClearedOnUpload"] and r["aiDeleted"] and r["aiClearedOnImgDelete"]       # 画像を差し替え/削除したら古い表は消す
    assert "読み取れ" in r["aiJunk"] and "手入力" in r["aiRefusal"] and "APIキーが正しくない" in r["aiWrongKey"] and r["aiKeyRemoved"] and r["aiDenied"]
    # 価格推移のグラフもAIで(貼ったら自動で保存→折れ線グラフ)/ 自動保存
    assert r["trendAi"] == ["中古マンション/土地", 3, 3100.5, None, 1, True] and r["trendLine"] and r["trendEdit"] and r["trendNegBlockedForDist"] and r["autoSaveStale"]
    # 地図のピン: 商談先の住所と周辺加盟店(位置はジオコーダで求め、キャッシュする。範囲外・特定不可・上限超過はピンなしで落ちない)
    assert r["pinNone"] and r["pinClient"] and r["pinFr"] and r["pinCached"] and r["pinOutOfMap"] and r["pinNotFound"] and r["pinGeoFail"] and r["pinRemoved"] and r["pinSvgValid"]
    assert r["pinMismatch"] and r["pinGsi"] and r["pinRough"] and r["pinFrExpect"] and r["geoAddrNorm"]   # 商談先は対象エリア外の住所でもピン/地理院で補う/概算は報告
    assert r["pinsDefaultOn"] and r["pinsOff"] and r["pinsBackOn"] and r["pinsBad"]            # ピンの表示/非表示(既定は表示。非表示なら位置検索もしない)
    assert r["pickAll"] and r["lpAllFr"] and r["offSaved"] and r["offLp"] and r["offModelPins"] and r["offCleared"] and r["offBadArea"] and r["offDenied"] and r["offDup"]   # 県内の全加盟店を表示/チェックで選ぶ
    # 参照元(REINS・SUUMO・athome+追加)/物件種別の表示切替/ピンの名称
    assert r["srcDefault"] and r["srcMigrate"] and r["srcAthome"] and r["srcOnly"] and r["srcNone"] and r["srcAdd"] and r["srcCustomLp"] and r["srcRemove"] and all(r["srcBad"]) and r["srcDenied"]
    assert r["typesAll"] and r["landHidden"] and r["landNoMissing"] and r["landNumbering"] and r["oneType"] and r["noType"] and r["typeBad"] and r["typeFields"] and r["typesBack"]
    assert r["pinLabelDefault"] and r["pinLabelHq"] and r["pinLabelEsc"]
    assert r["build"]                                                                    # 画面とサーバーの版の識別子
    assert r["cities"]                                                                   # 市区町村の入力候補(都道府県を選ぶと出る)
    assert r["kwHeading"]                                                                # 検索ボリュームの見出しだけ「もっとも多く」、表は数値
    assert r["trendBar"] and r["trendLineLabel"]                                          # 価格推移は折れ線・棒グラフ(単位・値を表示)
    assert r["appPage"] and r["noOldFns"] == ["undefined"] * 6                      # パスワード方式・旧メニューは残さない


def test_franchise_csv_import_matches_python(tmp_path):
    """添付の加盟店CSV: 屋号・対応エリアの分離、改行で分断された行の結合、住所から市区町村の判定(Python版とJS版で一致)"""
    from areasheet import franchise
    fx = ROOT / "tests" / "fixtures"
    dest = tmp_path / "f.csv"
    for f in ("franchise_raw_1.csv", "franchise_raw_2.csv"):
        n, bad = franchise.import_file(fx / f, dest)
        assert bad == []
    rows = franchise.load(dest)
    assert len(rows) == 201
    by = {r["name"]: r for r in rows}
    assert by["株式会社TRUNK 不動産"]["city"] == "豊田市" and by["株式会社TRUNK 不動産"]["shop"].startswith("TRUNK不動産")   # 分断された名称
    assert by["株式会社イワベニ（ジオリーブグループ）"]["city"] == "盛岡市"                                                 # 郵便番号だけの住所の続き
    assert by["株式会社松下建設佐世保支店"]["city"] == "佐世保市" and by["株式会社松下建設佐世保支店"]["shop"] == "トチスマショップ佐世保店"
    assert by["スヴァーリエヒュース株式会社"]["city"] == "昭和町"                                                           # 郡は落とす
    assert by["株式会社横浜ホームビルド"]["city"] == "横浜市" and by["グッドハート株式会社"]["prefecture"] == "熊本県"        # 区は市に統合/県の補完
    assert "旧" not in "".join(r["name"] for r in rows)                                                                      # （旧：…）は表示名から除く
    # JS版(入力システムの取り込み)と同じ結果
    js = subprocess.run(["node", "-e", """
const fs=require('fs'),vm=require('vm');const ctx=vm.createContext({console});
vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),ctx);
let all=[];for(const f of process.argv.slice(2)){ctx.t=fs.readFileSync(f,'utf8');all.push(...vm.runInContext('parseFranchiseAny_(t)',ctx).rows);}
console.log(JSON.stringify(all));""", str(GAS / "dist" / "Bundle.gs"), str(fx / "franchise_raw_1.csv"), str(fx / "franchise_raw_2.csv")],
        capture_output=True, text=True)
    assert js.returncode == 0, js.stderr[-500:]
    jrows = {(r["name"], r["address"]): r for r in json.loads(js.stdout)}
    assert len(jrows) == 201
    for r in rows:
        j = jrows[(r["name"], r["address"])]
        assert (j["prefecture"], j["city"], j["shop"], j["service_area"]) == (r["prefecture"], r["city"], r["shop"], r["service_area"])


def test_input_screen_in_browser(tmp_path):
    chrome = next(iter(sorted(Path("/opt/pw-browsers").glob("chromium-*/chrome-linux/chrome"))), None)
    import os
    core = os.environ.get("PLAYWRIGHT_CORE") or (str(ROOT / "node_modules" / "playwright-core" / "index.mjs")
                                                  if (ROOT / "node_modules" / "playwright-core").exists() else "")
    if not chrome or not core:
        pytest.skip("ブラウザまたは playwright-core が無い(npm i playwright-core / PLAYWRIGHT_CORE)")
    env = {**os.environ, "CHROME": str(chrome), "PLAYWRIGHT_CORE": core}
    r = subprocess.run(["node", str(GAS / "test" / "ui_test.mjs"), geo_dir("愛知県"), str(tmp_path)],
                       capture_output=True, text=True, env=env)
    assert r.returncode == 0, r.stderr[-800:]
    log = json.loads(r.stdout)
    assert "使えません" in log["deniedMsg"] and log["who"].startswith("ishikawa@bukkenking.com(版 ") and log["noLogin"] == 0   # パスワード欄は無い
    assert log["title"].endswith("岡崎市") and log["errors"] == []
    assert log["stored"]["hh"] == "150000" and log["stored"]["cmp"] == "豊田市,12" and log["stored"]["pref"] == ""  # 不正値は保存されない
    assert log["stored"]["date"] and log["badShown"] == 1 and log["hscroll"] == "375/375"
    assert log["imageSaved"] and log["fieldsNoCta"] == 0 and log["noSourceFields"] == 0
    assert log["sibChips"] == 2 and log["areasOfCompany"] == 2 and log["sheetNames"] == "エリア,会社,加盟店一覧,商談先一覧,設定"   # 会社にエリアを追加。タブは増えない
    assert log["dupAreas"] == 2 and log["indexRows"] == 4                          # 一覧の会社から複製(エリアごと)。商談先一覧にも自動で載る
    assert log["frShown"] == "登録済み(201件)" and log["frSearch"] == 3 and log["frImported"]
    assert log["settingMax"] == 2 and log["settingUrl"].endswith("/exec")
    assert log["listUrlText"].startswith("LPのURL(仮)：https://script.test/exec?id=") and log["editUrlText"].startswith("LPのURL(仮")   # 一覧・入力画面にURLが文字でも出る
    assert log["pct"] == "39.0" and log["noHhInputs"] == 0 and "世帯数の構成比" in log["pctLabel"]       # 構成比は1つだけ・小数点第1位まで
    assert log["trendDefaultOn"] and log["trendDisabled"] == 0 and log["trendNeedGone"] and log["trendStored"] == "0" and log["trendOnAgain"]
    assert log["pickN"] >= 1 and log["pickAllOn"] and log["pickOff"] == 1 and log["pickNone"] and log["pickBack"]   # 加盟店のチェック選択(既定は全部表示)
    assert log["srcN"] >= 3 and log["srcDefault"] == 2 and log["srcSaved"] == "REINS,SUUMO,athome" and log["srcAdded"] and log["srcNote"]   # 参照元のチェック選択・追加
    assert log["typeDim"] and log["typeSaved"] == "0" and log["pinLabelField"] == 1                                  # 物件種別の表示切替・ピンの名称欄
    assert log["aiAuto"] and log["aiAutoStored"] and log["trendAuto"] and log["aiCells"] == "3,12,,5,8,1" and log["aiSaved"] == 9 and log["aiPersisted"]   # 貼る→AIが表に→直して保存
    assert log["pasted"] and "接続できました" in log["estatTest"] and log["noUnitField"] == 0 and log["noHpListed"]


def test_wards_and_compare_order():
    """政令指定都市の区・東京23区を選べる/区は市町村数に数えない/加盟店は住所の区で判定/比較は選んだ市区町村が左でオレンジ/グレーの区切りなし"""
    rows = [dict(name=r["name"], prefecture=r["prefecture"], city=r["city"], address=r["address"], url=r["url"]) for r in franchises()]
    r = run_node("ward_test.js", dict(geoDirAichi=geo_dir("愛知県"), geoDirTokyo=geo_dir("東京都"), frRows=rows))
    a, t = r["aichi"], r["tokyo"]
    assert a["hasCity"] and a["wards"] == 16 and a["count"] == 54 and a["namesN"] == 54 + 16        # 市全体と各区の両方。市町村数は区を数えない
    assert a["resolve"] == ["名古屋市中区", "名古屋市", "岡崎市", "名古屋市中区"] and a["resolveShort"]["ok"] == "名古屋市中区" and a["resolveBad"]
    assert a["wardNbNoAgg"] and a["cityNbNoWard"] and a["wardNeighbors"][0] == "名古屋市東区"          # 隣接は同じ単位(区↔区、市↔市)
    assert a["codes"] == ["23100", "23106"] and a["geo"] == ["名古屋市中区", "23106", 54, True, True, True] and a["geoCity"] == ["名古屋市", "23100", True]
    assert a["model"][0] == "名古屋市中区" and a["model"][2] == "same_city" and a["lpWard"]
    assert a["cmpOrder"] == ["岡崎市", "名古屋市", "豊田市"] and a["cmpOrange"] and a["cmpFirstOrange"] and a["cmpBlankSkipped"]
    assert a["wardPin"] and a["wardZoom"] and a["wardZoomNoPin"] and a["addrCity"] == [True, False, True]   # 区の住所でもピン/区は拡大図
    assert t["shinjuku"] == "新宿区" and not t["hasAgg"]
    assert t["islands"] == [] and t["mainland"] and "見つかりません" in t["islandErr"] and t["count"] == 53   # 東京都は島しょ部を除く本島の市区町村(23区+26市+4町村)


def test_multi_area_lp(tmp_path):
    """会社の複数エリアを1つのLPに: 地図に全エリアを強調/2エリア目は1エリア目の下に続く/共通部分は1回/POINTは合計/違う都道府県は地図が並ぶ"""
    import shutil
    d = tmp_path / "geo"
    d.mkdir()
    for pref in ("長野県", "愛知県"):
        for f in Path(geo_dir(pref)).iterdir():
            shutil.copy(f, d / f.name)
    cfg = _plain(yaml.safe_load((ROOT / "configs" / "example-ueda.yaml").read_text("utf8")))
    r = run_node("multi_test.js", dict(values=sheet_values(cfg), geoDir=str(d)))
    assert all(r.values()), {k: v for k, v in r.items() if not v}


def test_suumo_import():
    """SUUMOの売却相場取り込み: 保存したページの抜粋から値を読む/空欄に入れる/手直しは守る/市を変えたら消す/取得失敗はエラー記録/メールで利用者確認"""
    r = run_node("suumo_test.js", {})
    assert r["parse"] == [2480, 3310] and r["links"] and r["find"] == ["https://suumo.jp/baikyaku/aichi/sa_nagoya/top/", None]
    assert r["num"] == [None, 1234, 21.6] and r["res"] == [True, 11, 0]   # 10項目+㎡単価から換算した坪単価
    assert r["vals"] == ["2480", "73", "30", "3310", "21.6", "154", "3550", "106", "128", "21"] and r["rec"]
    assert r["kept"] == ["9999", 1, "2480"] and r["reset"] == [True, "9999", True]
    assert r["err"] == [False, True, True, True] and r["changed"] and r["denied"]


def test_pins_outside_area_and_house_heading_and_suumo_ward():
    """商談先の住所は対象エリアの外でもピンが立つ/郡・ヶの表記ゆれ/相場だけ入力でも見出しに出る/SUUMOの区は市のページから探す"""
    r = run_node("pin_test.js", dict(geoDir=geo_dir("長野県")))
    assert r["has"] == [True, True, True, False]
    assert r["place"] == [["長野県", "東御市"], ["愛知県", "名古屋市中区"], ["愛知県", "愛知郡東郷町"], [None, "上田市"], [None, None]]
    for k in ("inArea", "outsideCity", "noCityNoPref", "street"):
        assert r[k] == ["client", True, True, ""], (k, r[k])
    assert r["heading"] and r["ward"] == ["https://suumo.jp/baikyaku/aichi/sc_nagoyashinaka/top/", 3, 71.4]


def test_data_migration():
    """旧システムのデータ書き出し→新システムへの取り込み: 会社・エリア・加盟店・画像が移る/重複しない/形式違い・権限なしは拒否"""
    r = subprocess.run(["node", str(GAS / "test" / "migrate_test.js")], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    j = json.loads(r.stdout)
    assert j["export"] == [1, 2, 202, 1, 0]
    o = j["out"]
    assert o["res"] == {"companies": 1, "areas": 2, "franchises": 202, "images": 1, "skipped": 0}
    assert o["list"] == [["株式会社移行", ["上田市", "東御市"]]] and o["val"] == ["12000", "長野県上田市中央1-1-1"]
    assert o["img"] and o["imgReadable"] and o["fr"] == 202 and o["frHas"] and o["lp"]
    assert o["again"]["companies"] == 0 and o["again"]["areas"] == 0 and o["again"]["skipped"] == 3 and o["companiesAfter"] == 1
    assert o["bad"] and o["denied"]


def test_station_pattern():
    """パターン2(路線・駅別の物件数): 作成時に選べる/入力項目が切り替わる/手入力・AI読み取り/物件数は合計/複数エリア・複製・標準版は従来どおり"""
    r = run_node("station_test.js", dict(geoDir=geo_dir("長野県")))
    assert r["pattern"] == ["standard", "station"] and r["fields"] == [True, False, False, 4]
    assert r["save"] == [155, ["上田駅", "西上田駅"], ["JR中央線", "JR中央線"]] and r["bad"] and r["bad2"]
    assert r["listings"] == [155, "station", None] and all(r["html"]) and r["stdHtml"]
    assert "land.stations" in r["missing"] and "used_house.stations" not in r["missing"]
    assert r["noImage"] == [True, True, True]   # 画像の入力・AIの読み取りは使わない
    assert r["land"] == [155, True, True] and r["inherit"] == ["station", "station", True] and all(r["multi"])
    assert r["sync"] == [3, ["上田駅", "西上田駅", "上田駅", "大屋駅"], ["JR中央線", "JR中央線", "しなの鉄道", "しなの鉄道"], [None, None, None, 7], ["上田駅", "西上田駅", "上田駅"], [None, None, None]]
    assert r["syncList"] == [7, None] and r["syncLand"] == ["上田駅", "西上田駅", "上田駅"] and r["syncHidden"]   # 他の種別へ反映(行は消さない/空なら0件にしない/表示しない種別は対象外)
    assert r["undo"] == [[1, None, None, 44], True] and r["noPrev"] and r["fromOthers"] == [True, True]
    assert r["range"] == [["上田駅〜屋代駅", "上田駅〜別所温泉駅", "松本駅"], True, True, 35]   # 路線ごとに駅の区間(または1駅)
    assert r["namesOnly"] == [3, ["JR中央線/大糸線|上田駅〜屋代駅/松本駅|,"] * 3] and r["noCounts"] == [3, True]   # 路線・駅名だけ保存→他の種別に反映。件数は反映しない
    assert r["cleanup"] == [True, 5, ["多摩川〜蒲田"], None]   # 路線名が空の行は保存できず、まとめて削除できる
    assert r["mirror"] == ["東急池上/東急多摩川/東急大井/東急東横", "長原〜蒲田/多摩川〜矢口渡/北千束〜大岡山/田園調布", "7,,,"]   # 保存した路線・駅にそろう(件数が空の余分な行は消える)
    assert r["bigGas"] == [True, True, 45000]   # GAS版は上限を超えると、理由つきのエラーで知らせる
    assert r["kwDefault"] == ["土地:true,中古マンション:true,不動産:true,中古物件:true", [True] * 4]   # 既定は4つとも表示
    assert r["kwFree"] == [1, [True, True, False, True, False], True] and r["kwMissing1"] == ["keywords.空き家"]   # キーワードは自由に書ける。外した行は出さず、必須にもしない
    assert r["kwErr"] == [1, 1, 1, True, True] and r["kwNone"] == [True] * 3 and r["kwEmpty"]   # 空・重複・数値でない値は保存できない。全部外す/全部削除すると、ページごと出ない
    assert r["kwLegacy"] == [[True, False], "土地:true:1000,中古マンション:true:,不動産:false:5000,中古物件:true:"]   # 旧形式の入力も読める
    assert r["down"][0] == 0 and r["down"][1] and r["down"][2]   # 下落(マイナス)の価格推移も入力でき、LPに「下落」と出る
    assert r["labels"] == [True] * 5   # 長い地域名(広島市東区)のグラフのラベルが切れない
    assert r["chartFit"] == [True] * 6   # 長い区分名・系列名・地域名のグラフのラベルが切れない/重ならない
    assert r["multiCreate"] == [3, "上田市,東御市,小諸市", True] and r["tooMany"]   # 複数の市区町村を一緒に選んで作成(重複は除く・10個まで)
    assert r["merged"] == [True, 1, 1, 2, True, True, True, True, "station", True]   # 合算: LPは1つ(項目は1セット)・地図は1つで全部の市区町村・世帯数/地域名は「上田市・東御市」・パターンも引き継ぐ
    assert r["mergedStatus"] == [True, 0, True] and r["mergedNoHh"] and r["mergedDup"]   # 2つ目以降のエリアは入力不要/複製でも合算のまま
    assert r["ruralFields"] == ["rural"] + [True] * 7   # 田舎: 物件数・相場・面積・築年数・検索キーワードなどだけ入力(年収・価格推移・坪単価・分布表は出さない)
    assert r["ruralLp"] == [0, [True] * 5, [False] * 6, True, True, True] and r["ruralHide"] and r["ruralMulti"] == ["rural", 1]   # 田舎のLP: エリア・物件数・検索ボリューム・POINTだけ/未入力は0件/複数エリアでも田舎のまま
    assert r["frCompany"] == [True, True, True, 1, True, True, True, True]   # 加盟店の選択は会社に1つ(1つ目のエリア)。2つ目以降のエリアには出ず、そこから操作しても1つ目に保存される
    o = r["lpOrder"]
    assert o[0] == "income:02,trend:03,land:04,used_house:05,used_mansion:06,new_house:07,search:08,summary:09"
    assert o[1] == "summary:02,search:03,land:04,income:05,trend:06,used_house:07,used_mansion:08,new_house:09" and o[2:5] == [0, 1, 1]   # 並び替え: 指定した順→指定外は元の順で後ろ。番号も振り直す/不正な指定は保存しない
    assert o[5] == "top,area,income,trend,land,used_house,used_mansion,new_house,search,summary,point,competitors" and o[6] == "top,area,summary,search,land,income,trend,used_house,used_mansion,new_house,point,competitors" and o[7]
    assert r["lpOrderReset"] and r["lpOrderMulti"] == [True, True] and r["lpOrderRural"] == [True, "top,area,summary,counts,search,point"]   # 空で既定に戻る/複数エリア・田舎でも並び替えできる
    assert r["zoomMap"] == [True] * 4   # 拡大した地図は、周りの市町村も含めた四角い範囲(隣だけを切り抜かない)
    assert r["std"] == 300 and r["denied"]
