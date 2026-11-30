// PDF確認用: 面積×価格の分布表が大きい(11行×8列)場合の、LPのHTMLを作る(使い方: node pdf_lp.js <県の境界データのフォルダ> <出力HTML>)
const fs=require('fs'),vm=require('vm'),path=require('path');const {makeEnv}=require(path.join(__dirname,'..','gas','test','mockgas'));
const ctx=makeEnv(process.argv[2]);
const html=vm.runInContext(`(function(){setupSheets_(ss_());__setEmail('ishikawa@bukkenking.com');
var c=api_create_company('株式会社大表','長野県','上田市'), a=c.areaId;
api_save(a,{'inputs.area.households':'12000','inputs.land.tsubo_price_man':'25','inputs.land.tsubo_price_low_rise_residential_man':'26','inputs.land.tsubo_price_other_residential_man':'24','inputs.land.price_man':'3310','inputs.land.price_per_m2_man':'21.6','inputs.land.land_area_median_m2':'154','inputs.land.listings':'100','compare.0':'名古屋市,40','compare.1':'豊田市,30','compare.2':'岡崎市,25',
'inputs.used_house.price_man':'3550','inputs.used_house.listings':'200','inputs.used_house.building_area_median_m2':'106','inputs.used_house.land_area_median_m2':'128','inputs.used_house.age_median_years':'21',
'inputs.used_mansion.price_man':'2480','inputs.used_mansion.listings':'300','inputs.used_mansion.exclusive_area_median_m2':'73','inputs.used_mansion.age_median_years':'30',
'inputs.new_house.price_man':'4490','inputs.new_house.listings':'9','inputs.new_house.building_area_median_m2':'101','inputs.new_house.land_area_median_m2':'172'});
var cols=['〜2,000万円','2,000万円〜','3,000万円〜','4,000万円〜','5,000万円〜','6,000万円〜','7,000万円〜1億円','1億円〜'], rows=['150m2〜','〜150m2','〜140m2','〜130m2','〜120m2','〜110m2','〜100m2','〜90m2','〜80m2','〜70m2','〜60m2'];
var cells=rows.map(function(r,i){return cols.map(function(c,j){return String((i*7+j*3)%30)})});
['used_house','used_mansion','new_house'].forEach(function(t){ api_saveTable(a,'inputs.'+t+'.heatmap_image',{caption:'建物面積 × 価格(建物面積)(掲載実績件数)(価格帯) 集計日:2026年11月26日04時更新 (件数／横軸は価格・万円)',cols:cols,rows:rows,cells:cells}); });
return doGet({parameter:{id:a}}).html})()`,ctx);
fs.writeFileSync(process.argv[3],html);
