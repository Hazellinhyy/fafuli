import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {bundle} from '../build-comparison.mjs';
import {assemble} from '../refresh-public.mjs';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const feed=JSON.parse(read('public-feed.json'));
const input=feed.draws.concat(JSON.parse(read('draws.json'))).filter(r=>r[0]<='2026349');
const stub={addEventListener(){},getElementById(){return null}};
const api=runInNewContext(bundle(read,false)+`
;data=input;({comparison,drawFeed,finalSheet,runStudy,formulaStudy,
  setRows(list){data=list},current(){return upcomingIssue()}})`,
  {input,document:stub,window:stub,setInterval(){}});
test('Verified extensions only, including New Year rollover',()=>{
  const day=Date.parse('2027-01-01T22:00:00+08:00'),base=[['2026351','2026-12-31','012']];
  const next=[['2027001','2027-01-01','087']];
  const join=api.drawFeed.join;
  assert.equal(join(next,base,day).length,2);
  assert.equal(join(next,base,day-3600000),base);
  assert.equal(join([['2027002','2027-01-01','087']],base,day),base);
  assert.equal(join([['2027001','2027-01-01','87']],base,day),base);
  assert.equal(join([['2026349','2026-12-29','111']],base,day),base);
});
test('New draws restore the latest sheet, even from a historical selection',()=>{
  api.setRows(input.slice(1));api.finalSheet.view();api.finalSheet.choose('2026347');
  assert.match(api.finalSheet.view(),/value="2026347" selected/);
  api.setRows(input);
  assert.match(api.finalSheet.view(),/value="2026350" selected/);
  assert.equal(api.current(),'2026350');
});
test('32 methods and two unranked controls use pre-draw inputs only',()=>{
  const {compute,names,score,puzzles}=api.comparison;
  assert.equal(names.length,34);
  const run=api.runStudy(input),last=run.rows.at(-1);
  const p=compute(1,last).split('.');
  assert.equal(p.length,33);
  const bank=puzzles(input.slice().reverse(),api.drawFeed.features);
  assert(bank.has('2026349'));assert.equal(bank.size,602);
  const draw=input[0].slice();draw[2]=draw[2]==='019'?'020':'019';
  api.setRows([draw,...input.slice(1)]);
  assert.equal(compute(1,last),p.join('.'));
  assert.equal(puzzles([draw,...input.slice(1)].reverse(),api.drawFeed.features).get(draw[0]),bank.get(draw[0]));
  const row=[...input[0],[...p,bank.get(draw[0])]];
  assert.equal(score([row]).order.length,32);
  assert.equal(score([[...input[0],p]]).order.length,31);
  api.setRows(input);
});
test('Public fallback never persists guesses or accepts unconfirmed answers',()=>{
  const old={draws:input.slice(1,5),features:[]};
  const [id,,actual]=input[0];
  const now=Date.parse('2026-12-29T23:59:00+08:00');
  const bad=assemble(old,[input[0]],[[id,'天地','999'===actual?'001':'999']],now);
  assert.equal(bad.features.length,0);
  assert.deepEqual(Object.keys(bad),['draws','features']);
  assert.throws(()=>assemble(old,[[id,'2026-12-30','123']],[],now));
})
