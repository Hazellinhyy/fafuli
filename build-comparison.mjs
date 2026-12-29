// Precompute immutable historical candidates at build time. The browser appends new rows.
import {runInNewContext} from 'node:vm';
export function bundle(load,precompute=true){
  const files=['app.js','book-entry.js','cashbook.js','riddle-seed.js','riddles.js','final-sheet.js','draw-feed.js','comparison.js'];
  const feed=JSON.parse(load('public-feed.json'));
  const code=files.map(load).join('\n').replace('const bundled={draws:[],features:[]};',()=>`const bundled=${JSON.stringify(feed)};`);
  if(!precompute)return code;
  const noop={addEventListener(){},getElementById(){return null}};
  const history=feed.draws.concat(JSON.parse(load('draws.json')));
  const model=runInNewContext(code+'\n;data=history;comparison.build()',{history,document:noop,window:noop,setInterval(){}});
  if(model.length!==history.length-1750)throw Error('Invalid historical comparison');
  return code.replace('const cache=[];\n  // Pick lists',()=>`const cache=${JSON.stringify(model)};\n  // Pick lists`);
}
