// PDF確認用: 加盟店が多く、名前・URLが長い場合の、対象エリアのLPのHTMLを作る(使い方: node pdf_area.js <県の境界データのフォルダ> <出力HTML> [short])
const fs=require('fs'),vm=require('vm'),path=require('path');const {makeEnv}=require(path.join(__dirname,'..','gas','test','mockgas'));
const ctx=makeEnv(process.argv[2]); ctx.__mode=process.argv[4]||'long';
const html=vm.runInContext(`(function(){setupSheets_(ss_());__setEmail('ishikawa@bukkenking.com');
var c=api_create_company('株式会社エリア','長野県','上田市','');
var L=api_fr_list().items; L.forEach(function(f,i){ if(f.prefecture==='長野県'){ api_fr_save(f.idx!==undefined?f.idx:i,{name:(__mode==='short' ? f.name : f.name+'(長い名前のテスト用)'),prefecture:f.prefecture,city:f.city,address:f.address,url:(__mode==='short' ? 'https://www.example-'+i+'.co.jp/' : 'https://www.long-domain-name-for-test-'+i+'.co.jp/real-estate/sale/ https://another.long-domain-name-for-test.co.jp/')}); } });
api_save(c.areaId,{'inputs.area.households':'85183','inputs.client.address':'長野県上田市中央1-1-1'});
return doGet({parameter:{id:c.areaId}}).html})()`,ctx);
fs.writeFileSync(process.argv[3],html);
