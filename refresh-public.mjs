// Public issue data only. Reuse the worker's date, continuity and source checks.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=new URL('./',import.meta.url);
const json=file=>JSON.parse(readFileSync(new URL(file,root),'utf8'));
const source=['worker/draws.mjs','worker/riddles.mjs'].map(file=>readFileSync(new URL(file,root),'utf8')).join('\n');
const {freshRows,validate,fetchPuzzles}=await import('data:text/javascript;base64,'+
  Buffer.from(source+'\nexport {freshRows,validate,fetchPuzzles}').toString('base64'));
export function assemble(old,incoming,questions,now=Date.now()){
  const first=json('draws.json')[0];
  const draws=validate([...incoming,...old.draws,first],now).slice(0,-1);
  const verified=new Map(draws.map(([id,,s])=>[id,s]));
  const features=new Map(old.features);
  for(const [id,text,result] of questions){
    if(id<='2026346'||!verified.has(id)||features.has(id)||(result&&verified.get(id)!==result))continue;
    const ids=[...new Set((text.match(/[\u3400-\u9fff0-9]/g)||[]).map(c=>c.codePointAt(0)))].sort((a,b)=>a-b);
    if(ids.length)features.set(id,ids);
  }
  return {draws,features:[...features].sort(([a],[b])=>a.localeCompare(b))};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const old=json('public-feed.json'),now=Date.now();
  const [result,puzzles]=await Promise.allSettled([freshRows(old.draws,now),fetchPuzzles()]);
  if(result.status==='rejected')throw Error('No verified draw source. Keeping the previous public feed.');
  const next=assemble(old,result.value.incoming,puzzles.value||[],now);
  if(!next.features.some(([id])=>id===next.draws[0][0]))console.warn('Riddle pending, check again at next sync.');
  writeFileSync(new URL('public-feed.json',root),JSON.stringify(next)+'\n');
  console.log('Verified through '+next.draws[0][0]+' from '+result.value.source);
}
