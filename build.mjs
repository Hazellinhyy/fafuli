import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('./',import.meta.url)));
const file=path=>readFileSync(path,'utf8');
const assets={index:file('index.html'),js:['app.js','book-entry.js','cashbook.js','riddle-seed.js','riddles.js','final-sheet.js'].map(file).join('\n')
  .replace("const articleAPI='';","const articleAPI='/handan';"),login:file('login.html')};
const draws=JSON.parse(file('draws.json'));
if(draws.length<15||!draws.every(r=>r.length===3&&/^\d{7}$/.test(r[0])&&/^\d{4}-\d\d-\d\d$/.test(r[1])&&/^\d{3}$/.test(r[2])))throw Error('Invalid history');
const worker=['const ASSETS='+JSON.stringify(assets)+';', 'const BASE_DRAWS='+JSON.stringify(draws)+';',
  file('worker/draws.mjs'),file('worker/handan.mjs'),file('worker/riddles.mjs'),file('worker/site.mjs')].join('\n');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js',worker);
if(existsSync('.openai/hosting.json')){
  mkdirSync('dist/.openai',{recursive:true});
  copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
}
console.log('Built server with '+draws.length+' historical draws.');
