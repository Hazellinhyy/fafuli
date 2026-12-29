import {bundle} from '../build-comparison.mjs';
// Build a Creght source tree outside both Git checkouts. Never copy local account or archive files.
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dest=resolve(process.argv[2]||root+'dist/creght');
if(dest===resolve(root))throw Error('Use a separate site directory.');
const load=path=>readFileSync(resolve(root,path),'utf8');
const save=(path,body)=>{
  const output=resolve(dest,path);
  mkdirSync(dirname(output),{recursive:true});
  writeFileSync(output,body);
};
const pages=existsSync(resolve(dest,'page'))?'page':'pages';
const components=existsSync(resolve(dest,'component'))?'component':'components';
const login=load('login.html'),app=load('index.html');
const css=s=>s.match(/<style>([\s\S]*?)<\/style>/)[1];
const scriptURL=process.argv[3]||'/research.js';
if(process.argv[2]&&!/^https:\/\/[a-z0-9.-]+\.creght\.(com|cn)\/site\//.test(scriptURL))throw Error('Upload research.js and provide the returned Creght asset URL.');
const ui={
  scriptURL,
  mark:login.match(/<header>([\s\S]*?)<\/header>/)[1],
  bodyHtml:app.slice(app.indexOf('<header>'),app.indexOf('<script src="app.js">')).replace('action="/logout"','action="/"')
};
save(components+'/layout.js',Object.entries(ui).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+';').join('\n'));
save(pages+'/Index.tsx',load('creght/Index.jsx').replace('../components/','../'+components+'/'));
save(pages+'/Login.tsx',"export {default} from './Index';\n");
save('index.css','html,body{margin:0}button,input,select{font:inherit}button{cursor:pointer}\n'+
  css(app)+'\n.shujiLogin{'+css(login).replaceAll('body{','&{')+'}\n.shujiLogin main{width:min(100%,412px)}\n.shujiLogin .brand{color:white}\n.shujiLogin .brand em{color:#cff5ea}\n.shujiLogin button{display:block;text-align:center}\n');
save('talizen.config.ts',"export default {metadata:{title:'数迹 · 福彩 3D 研究室',description:'查看历史开奖，核对模拟记录'},html:{lang:'zh-CN'}};\n");
const base=JSON.parse(load('draws.json'));
if(base.length<15||base.some(r=>r.length!==3||!/^\d{7}$/.test(r[0])||!/^\d{4}-\d\d-\d\d$/.test(r[1])||!/^\d{3}$/.test(r[2])))throw Error('Invalid public data');
// Public results only. The server's extra records and private plans stay in the original table.
const recent=JSON.parse(load('creght/recent.json')).filter(r=>r[0]>base[0][0]);
if(recent.some((r,i)=>!Array.isArray(r)||r.length!==3||!r.every(v=>typeof v==='string')||
    !/^\d{7}$/.test(r[0])||!/^\d{4}-\d\d-\d\d$/.test(r[1])||!/^\d{3}$/.test(r[2])||
    (i>0&&r[0]>=recent[i-1][0])))throw Error('Invalid recent public results');
const js=bundle(load,!process.argv[2])
  .replace("const puzzleAPI='/riddles';","const puzzleAPI='/func/handan.puzzles';")
  .replace("const articleAPI='';","const articleAPI='/func/handan.latest';")
  .replace('const publicDraws=[];',()=>`const publicDraws=${JSON.stringify(recent.concat(base))};`)
  .replaceAll("readJSON('/state')","readJSON('/func/results.state')")
  .replaceAll("readJSON('/status')","readJSON('/func/results.status')")
  .replace("fetch(route,{cache:'no-store',signal:AbortSignal.timeout(15000)})","fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(15000)})")
  .replace("fetch('/sync',{method:'POST'})","fetch('/func/results.sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})");
if(!process.argv[2]){
  save('public/research.js',js);
  const standalone=app.replace(/<div class="status"><form.*?<\/form><\/div>/,'<div class="status">离线版</div>')
    .replace('<script src="app.js"></script>',()=>'<script data-offline="yes">if(!location.hash)history.replaceState(null,"","#accounts");</script>\n<script data-offline="yes">'+js+'</script>');
  save('offline.html',standalone);
  save('comparison.html',standalone.replace('history.replaceState(null,"","#accounts")','history.replaceState(null,"","#compare")')
    .replace('<script data-offline="yes">'+js.slice(0,10),'<script data-offline="yes" data-report="yes">'+js.slice(0,10))
    .replace(/<title>[^<]*<\/title>/,'<title>福彩3D · 32种算法对比</title>'));
  save('portable/字谜试算.html',standalone.replace('history.replaceState(null,"","#accounts")','history.replaceState(null,"","#riddles")')
    .replace('<script data-offline="yes">','<script id="puzzle-feed"></script>\n<script data-offline="yes">'));
  save('portable/riddle_source.py',load('riddle_source.py'));
  save('portable/联网更新字谜.cmd','@echo off\r\ncd /d "%~dp0"\r\npython -B riddle_source.py --open\r\nif errorlevel 1 pause\r\n');
}
const algorithm=load('worker/draws.mjs').replace(',signal:AbortSignal.timeout(10000)','');
save('backend/func/results.ts','const BASE_DRAWS='+JSON.stringify(base)+';\n'+algorithm+'\n'+load('creght/handler.js'));
save('backend/func/handan.ts',['worker/handan.mjs','worker/riddles.mjs','creght/handan.js'].map(load).join('\n').replace(/,signal:AbortSignal.timeout\(\d+\)/g,''));
save('platform/table/shuji.json',JSON.stringify({
  name:'数迹核对存档',desc:'只由服务端维护，历史开奖与模拟存档分开保存。',
  json_schema:{type:'object',properties:{
    extra:{type:'array',items:{type:'array',items:{type:'string'}}},
    plans:{type:'array',items:{type:'object'}},revision:{type:'integer'},
    checked:{type:'string'},attempt:{type:'string'},source:{type:'string'},error:{type:'string'}
  },required:['extra','plans','revision']}
},null,2));
console.log('Prepared Creght sources for '+base.length+' draws. No private data was copied.');
