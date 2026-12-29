import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const rows=[...JSON.parse(read('creght/recent.json')),...JSON.parse(read('draws.json'))];
const events={addEventListener(){},getElementById(){return null}};
const source=read('app.js')+'\n'+read('final-sheet.js').replace('return {view,copy,edit,','return {parse,parseText,format,example,selectSource,view,copy,edit,');
const saved=new Map();
const localStorage={getItem:k=>saved.get(k)??null,key:j=>[...saved.keys()][j],get length(){return saved.size}};
const {model,setData,rank}=runInNewContext(source+'\n;const comparison={sheetFor:i=>({sheet:finalSheet.reference(i)})};({model:finalSheet,setData:x=>{data=x},rank:ranked})',
  {document:events,window:events,setInterval(){},localStorage});
const id='2026348';

test('Original sheet round-trips in the user format and preserves zeroes',()=>{
  const {example,format,parseText,parse}=model;
  assert.deepEqual(parse(example).sheet,example);
  assert.equal(example.straight.split(' ').length,14);
  assert.equal(example.pair.split(' ').length,12);
  const text=format(example,id);
  assert.match(text,/双胆：12、25、24、57、45/);
  assert.match(text,/六码复式定位\n百：124567\n十：245679\n个：124579/);
  const input=text.replace('122、224','006、088').replace('独胆：2','独胆：０').replace('\n百：','\n- 百：');
  const result=parseText(input,id);
  assert.equal(result.sheet.one,'0');
  assert.equal(result.sheet.pair.slice(0,7),'006 088');
  assert(parseText(input,'2026349').error);
  for(const broken of [{pair:'555'},{pair:'123'},{two:'02 20'},{five:'11234'},{ones:'<span>'},{straight:'01'}])
    assert(parse({...example,...broken}).error);
});

test('Local display uses only previous draws and never changes the five-number selection',()=>{
  setData(rows);
  assert.equal(rank(0,Array.from({length:100},(_,i)=>String(i).padStart(3,'0'))).length,5);
  const old=model.reference(0);
  for(const i of [0,1,7,16,31,100,800]){
    const sheet=model.reference(i);
    assert.deepEqual(model.parse(sheet).sheet,sheet);
    assert.equal(sheet.two.split(' ').length,5);
    assert.equal(sheet.straight.split(' ').length,14);
    assert.equal(sheet.pair.split(' ').length,12);
    assert([...sheet.five].every(n=>sheet.six.includes(n)));
    assert([...sheet.six].every(n=>sheet.seven.includes(n)));
  }
  setData([['2026348','2026-12-28','000'],...rows]);
  assert.deepEqual(model.reference(1),old);
  setData([['2026348','2026-12-28','999'],...rows]);
  assert.deepEqual(model.reference(1),old);
});

test('Home separates original, local, archived and new sheets by account and draw',()=>{
  setData(rows.slice(rows.findIndex(r=>r[0]==='2026347')));
  assert.equal(model.selectSource().source[0],'input');
  saved.set('shuji.final.v1.other.'+id,JSON.stringify({...model.example,one:'8'}));
  assert.equal(model.selectSource().sheet.one,'2');
  saved.set('shuji.final.v1.local.'+id,JSON.stringify({...model.example,one:'0'}));
  assert.equal(model.selectSource().sheet.one,'0');
  saved.set('shuji.final.v1.local.2026200',JSON.stringify(model.example));
  assert(model.selectSource().choices.includes('2026200'));
  setData([['2026348','2026-12-28','007'],...rows]);
  assert.equal(model.selectSource().source[0],'auto');
  model.choose(id);assert.equal(model.selectSource().sheet.one,'0');
  model.source('input');assert.equal(model.selectSource().sheet.one,'2');
});
