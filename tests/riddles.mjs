import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const src=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const {puzzleFit,puzzleFeatures,riddleSeed}=runInNewContext(src('riddle-seed.js')+'\n'+src('riddles.js')+
  '\n;({puzzleFit,puzzleFeatures,riddleSeed})',{});

test('Each puzzle is ranked only from earlier issues, with no answer or later draw leakage',()=>{
  const history=riddleSeed.samples,issue=history.at(-1)[0],features=history.at(-1)[1];
  assert(history.length>=100);
  assert.equal(new Set(history.map(r=>r[0])).size,history.length);
  const fit=puzzleFit(history,issue);
  const prior=puzzleFit(history.slice(0,-1),issue).model.rank(features);
  assert.deepEqual(fit.model.rank(features),prior);
  assert.equal(prior.codes.length,5);
  assert(prior.codes.every(s=>/^\d{3}$/.test(s)));
  assert.equal(new Set(prior.codes).size,5);
  const later=puzzleFit([...history,['2099001',[1],'999']],'2099001');
  assert.equal(later.checks.length,100);
  assert.deepEqual(later.checks.at(-1).codes,prior.codes);
  assert.equal(later.checks.at(-1).size,history.length-1);
  assert.deepEqual(puzzleFeatures('今日东，今日东！'),puzzleFeatures('今日东'));
});

test('Only take the actual draw from column four, retain leading zeroes and unopened riddles',async()=>{
  const html=`<tr><td>2026347</td><td class='td_th'>一二三，四五六</td><td>888</td><td></td><td>123</td></tr>
  <tr><td>2026346</td><td class='td_th'>一二三，四五六</td><td>394</td><td>007</td></tr>
  <tr><td>2026345</td><td class='td_th'>x"onclick="1</td><td>222</td><td>333</td></tr>`;
  const rows=await runInNewContext(src('worker/riddles.mjs')+'\nfetchPuzzles()',{
    AbortSignal,fetch:async url=>{
      assert.equal(url,'https://www.cpzj.com/3d/thzm/zimi.html');return new Response(html);
    }
  });
  assert.deepEqual(JSON.parse(JSON.stringify(rows)),[['2026347','一二三，四五六',''],['2026346','一二三，四五六','007']]);
});
