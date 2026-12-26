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
const trial=(pins=[],opts={})=>solve({...sample,...opts},new Map(pins));

test('A unique suggestion reproduces the calculated row, including differences',()=>{
  const result=trial();
  assert.equal(result.code,'131');
  assert.deepEqual([...result.values],[1,3,1,0,5,2,0,5,8,0,8,2,2,2]);
  assert.equal(trial([[0,null]]).code,'');
  const manual=trial([[0,0],[1,0],[2,7]],{choices:[[],[],[]]});
  assert.equal(manual.code,'007');
  assert.equal(manual.values[5],7);
});

test('Uncertain digits wait for their own choices and keep the other digits',()=>{
  const opts={choices:[[0,1],[0,3,9],[1],[],[6],[0,9]]};
  const pending=trial([[5,9]],opts);
  assert.equal(pending.code,'');
  assert.deepEqual([...pending.pending],[0,1]);
  assert.deepEqual([...pending.shown.slice(0,6)],[null,null,1,null,6,9]);
  assert.equal(trial([[0,0],[5,0]],opts).code,'');
  for(const d of [0,3,9]){
    const result=trial([[0,0],[1,d],[5,9]],opts);
    assert.equal(result.code,'0'+d+'1');
    assert.equal(result.shown[5],9);
    assert.equal(result.pending.length,0);
  }
});

test('All four independent span and end-gap choices preserve 131 and every other column',()=>{
  const original=trial();
  assert.deepEqual([...original.pending],[5,6]);
  for(const span of [0,9]){
    const first=trial([[5,span]]);
    assert.deepEqual([...first.pending],[6]);
    assert.equal(first.code,'131');
    for(const gap of [0,9]){
      const both=trial([[6,gap],[5,span]]);
      assert.equal(both.code,'131');
      assert.equal(both.pending.length,0);
      assert.deepEqual([...both.values],[...original.values]);
      assert.deepEqual([...both.shown],[1,3,1,0,5,span,gap,5,8,0,8,2,2,2]);
    }
  }
});

test('Manual digits and zero-valued choices are kept when switching other columns',()=>{
  for(const d of [0,9]){
    const result=trial([[0,0],[1,0],[2,7],[6,0],[5,d]]);
    assert.equal(result.code,'007');
    assert.deepEqual([...result.shown.slice(0,7)],[0,0,7,0,7,d,0]);
    assert.equal(result.values[5],7);
  }
});

test('The comparison draw affects the selected position only, independent of its complement',()=>{
  const result=trial([[0,0],[1,7],[2,9],[13,0]],{base:['2026344','2026-12-24','952']});
  assert.equal(result.code,'079');
  assert.deepEqual([...result.values.slice(-3)],[3,2,7]);
  assert.deepEqual([...result.shown.slice(-3)],[3,2,0]);
});
