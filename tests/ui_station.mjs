// 路線・駅の表: 入力すると自動で保存される/入力中の表は、他の種別の保存で書き換えられない(Railway版のサーバーを起動して、ブラウザで確認)
import { chromium } from '/home/user/-/node_modules/playwright-core/index.mjs';
const [exe, base] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] }), p = await b.newPage({ viewport: { width: 1200, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
const rpc = (n, ...a) => p.evaluate(async ([n, a]) => (await (await fetch('/rpc/' + n, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ args: a }) })).json()), [n, a]);
await p.goto(base + '/'); await p.waitForTimeout(500);
const c = (await rpc('api_create_company', '株式会社UI', '長野県', '上田市', 'station')).result;
await p.goto(base + '/#a=' + c.areaId); await p.waitForTimeout(300);
await p.evaluate(id => { openArea(id); }, c.areaId); await p.waitForTimeout(1500);
const field = k => p.locator('.field[data-k="inputs.' + k + '.station_image"]');
const fill = async (k, row, vals) => { const inp = field(k).locator('table.stn-ed tr').nth(row + 1).locator('input'); for (let i = 0; i < vals.length; i++) if (vals[i] !== null) await inp.nth(i).fill(vals[i]); };
const out = {};
// 土地: 1行目に路線・駅・件数を入力(保存ボタンは押さない)
await fill('land', 0, ['JR中央線', '上田駅', '屋代駅', '93']); await p.waitForTimeout(2000);
let t = (await rpc('api_get', c.areaId)).result.tables;
out.autosaved = [t['inputs.land.station_image'].cells[0][0], t['inputs.used_house.station_image'] && t['inputs.used_house.station_image'].rows[0]];
// 中古戸建ての表に、件数だけ入力中(未保存)の状態で、土地の路線を追加保存 → 中古戸建ての入力は消えない
await p.waitForTimeout(500);
const uh = field('used_house').locator('table.stn-ed tr').nth(1).locator('input');
await uh.nth(3).fill('7');   // 自動保存を待たずに
await fill('land', 1, ['東急大井', '北千束', '大岡山', '1']);
await p.waitForTimeout(2500);
t = (await rpc('api_get', c.areaId)).result.tables;
const u = t['inputs.used_house.station_image'];
out.kept = [u.rows.length >= 2, u.cells[0][0], await uh.nth(3).inputValue()];
// 再読み込みしても残る
await p.evaluate(id => { openArea(id); }, c.areaId); await p.waitForTimeout(1500);
out.reload = [await field('land').locator('table.stn-ed tr').nth(1).locator('input').nth(3).inputValue(), await field('used_house').locator('table.stn-ed tr').nth(1).locator('input').nth(3).inputValue()];
// 検索キーワード: 行のチェックを外すと薄くなって保存される。キーワードは自由に書き換え・追加できる
await p.evaluate(() => document.querySelectorAll('details.sec').forEach(d => { d.open = true; }));
const rowsKw = p.locator('.field[data-k="kw.list"] .kwr:not(.kwh)');
out.kwRows = await rowsKw.count();
await rowsKw.nth(2).locator('input[type=checkbox]').uncheck();
await rowsKw.nth(0).locator('input[type=text]').first().fill('売却');
await p.locator('.field[data-k="kw.list"] button:has-text("キーワードを追加")').click();
await p.locator('.field[data-k="kw.list"] .kwr:not(.kwh)').last().locator('input[type=text]').first().fill('空き家');
await p.waitForTimeout(2000);
out.kwSaved = JSON.parse((await rpc('api_get', c.areaId)).result.values['kw.list']).map(x => x.t + ':' + x.on);
out.kwOff = await rowsKw.nth(2).evaluate(e => e.classList.contains('off'));
// 価格推移: 「下落」を選んで数字を入力すると、マイナスの値で保存される。「-3」と入力しても下落になる
const tr = p.locator('.field[data-k="inputs.price_trend.city_3y_pct"]');
await tr.locator('select').selectOption('down'); await tr.locator('input').fill('3.2'); await p.waitForTimeout(1500);
const tr2 = p.locator('.field[data-k="yearly.0"]');
await tr2.locator('input').fill('-1.1'); await p.waitForTimeout(1500);
const vv = (await rpc('api_get', c.areaId)).result.values;
out.down = [vv['inputs.price_trend.city_3y_pct'], vv['yearly.0'], await tr2.locator('select').inputValue(), await tr2.locator('input').inputValue()];
// 会社の作成: 市区町村を複数選んで(一括で)、1つのエリアとして合算する
await p.goto(base + '/#'); await p.waitForTimeout(800);
await p.evaluate(() => { location.hash = ''; route(); }); await p.waitForTimeout(800);
await p.fill('#nc', '株式会社複数選択'); await p.selectOption('#np', '長野県');
await p.fill('#ncity', '上田市'); await p.click('button:has-text("市区町村を追加")');
await p.fill('#ncity', '東御市'); await p.click('button:has-text("市区町村を追加")');
out.chips = await p.locator('button:has-text("×")').count();
out.mergeShown = await p.locator('#nmerge').isVisible();
await p.selectOption('#nmerge', 'merged'); await p.click('button:has-text("追加して入力を始める")'); await p.waitForTimeout(2000);
const lst = (await rpc('api_list')).result.companies.find(x => x.name === '株式会社複数選択');
out.created = [lst && lst.areas.length, lst && lst.areas.map(x => x.city).sort().join(','), (await p.locator('body').innerText()).indexOf('合算パターン') >= 0];
// 複数エリア(分ける): 2つ目のエリアには加盟店の選択・並び順が出ない。1つ目で「↓」を押すと並び順が保存される
const two = (await rpc('api_create_company', '株式会社並び確認', '長野県', '上田市', '', ['東御市'], false)).result;
await p.evaluate(id => { openArea(id); }, two.areaIds[1]); await p.waitForTimeout(1500);
out.nonPrimary = [await p.locator('.field[data-k="fr.pick"]').count(), await p.locator('.field[data-k="lp.order"]').count(), (await p.locator('body').innerText()).indexOf('1つ目のエリア') >= 0];
await p.evaluate(id => { openArea(id); }, two.areaIds[0]); await p.waitForTimeout(1500);
await p.evaluate(() => document.querySelectorAll('details.sec').forEach(d => { d.open = true; }));
out.priFields = [await p.locator('.field[data-k="fr.pick"]').count(), await p.locator('.field[data-k="lp.order"]').count()];
await p.locator('.field[data-k="lp.order"] li').first().locator('button:has-text("↓")').click(); await p.waitForTimeout(1800);
out.order = JSON.parse((await rpc('api_get', two.areaIds[0])).result.values['lp.order']).slice(0, 3);
out.errs = errs;
console.log(JSON.stringify(out));
await b.close();
