import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Use the actual browser formulas without loading a session or polling the server.
const page=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const events={addEventListener(){}};
const solve=runInNewContext(page+'\nsolveTrial',{
  document:events,window:events,setInterval(){},fetch:()=>new Promise(()=>{})
});
const previous=['2026345','2026-12-25','353'];
const sample={choices:[[1],[3],[1],[],[6],[0,9],[0,9]],previous,base:previous,pos:2};
const trial=(pins=[],picked='',opts={})=>solve({...sample,...opts},new Map(pins),picked);

test('A unique suggestion reproduces the calculated row, including differences',()=>{
  const result=trial();
  assert.equal(result.code,'131');
  assert.deepEqual([...result.values],[1,3,1,0,5,2,0,5,8,0,8,2,2,2]);
  assert.equal(trial([[0,null]]).code,'');
  const manual=trial([[0,0],[1,0],[2,7]],'',{choices:[[],[],[]]});
  assert.equal(manual.code,'007');
  assert.equal(manual.values[5],7);
});

test('Ambiguous digits wait for a choice, including zero and more than two options',()=>{
  const opts={choices:[[0,1],[0,3,9],[1]]};
  const result=trial([],'',opts);
  assert.equal(result.code,'');
  assert.equal(result.values,null);
  assert.deepEqual([...result.matches],['001','031','091','101','131','191']);
  assert.equal(trial([[0,0]],'131',opts).code,'');
  assert.equal(trial([[0,0]],'091',opts).code,'091');
  assert.equal(trial([[0,1],[1,0]],'',opts).code,'101');
});

test('A changed span invalidates the last choice, and inconsistent filters give no code',()=>{
  assert.equal(trial([[5,0]]).matches.length,10);
  assert.equal(trial([[5,0]],'000').code,'000');
  const switched=trial([[5,9]],'000');
  assert.equal(switched.matches.length,54);
  assert.equal(switched.code,'');
  assert.deepEqual([...trial([[5,9],[6,0]]).matches],['090','909']);
  assert.equal(trial([[5,9],[6,0],[0,0]]).code,'090');
  assert.equal(trial([[5,0],[6,9]]).matches.length,0);
  assert.equal(trial([[0,1],[1,3],[2,1],[5,9]]).code,'');
});

test('Filtering a position gap uses the selected comparison draw only for that position',()=>{
  const opts={base:['2026344','2026-12-24','952']};
  const result=trial([[0,0],[1,7],[13,7]],'',opts);
  assert.equal(result.code,'079');
  assert.deepEqual([...result.values.slice(-3)],[3,2,7]);
});
