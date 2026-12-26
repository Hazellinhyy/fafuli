import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';

const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=source('book-entry.js')+'\n'+source('cashbook.js');
const {cents,cashbook:book,bookEntry}=runInNewContext(core+'\n({cents,cashbook,bookEntry})');
const row={uid:'00112233-4455-6677-8899-aabbccddeeff',version:1,date:'2026-12-26',issue:'',cost:1099,note:'007'};

test('Only expenses are calculated, with exact fen and whole counts',()=>{
  assert.equal(cents('10.09'),1009);
  for(const invalid of ['-1','0.001','1e7','','NaN','1000000000'])assert.equal(cents(invalid),null);
  const m={unit:'0.29',quantity:'2',multiple:'3',periods:'8',play:''};
  const result=book.calculate(m);
  assert.equal(result.cost,1392);
  assert.deepEqual(Object.keys(result),['cost','calc']);
  assert.ok(bookEntry({...row,...result}));
  assert.equal(bookEntry({...row,calc:result.calc}),null);
  for(const patch of [{quantity:'0'},{multiple:'-1'},{periods:'1.1'},{quantity:''},{unit:'-1'},{unit:'100000000'}])
    assert.equal(book.calculate({...m,...patch}).cost,null);
  assert.equal(book.calculate({...m,total:true,cost:'204.39'}).cost,20439);
  assert.equal(book.prices.size,84);
  assert.equal(book.prices.get('跨度 9'),10);
  assert.equal(book.prices.get('四码复式直选'),48);
});

test('Old amounts stay usable, invalid records are never overwritten',()=>{
  assert.deepEqual({...bookEntry({...row,paid:3500})},row);
  for(const patch of [{cost:0},{cost:1.01},{date:'2026-02-30'},{note:42},{issue:'a'}])assert.equal(bookEntry({...row,...patch}),null);
});

test('Storage and export are local only, never including payouts',()=>{
  const records=[{...row,paid:3500}];
  let file;
  const localStorage={
    getItem:key=>{assert.equal(key,'shuji.3d.actual.v1.demo');return JSON.stringify(records)},
    setItem:(_,v)=>records.splice(0,records.length,...JSON.parse(v))};
  const element={innerHTML:''};
  const ui=runInNewContext(core+'\ncashbook',{
    localStorage,crypto:webcrypto,document:{currentScript:{dataset:{bookUser:'demo'}}},
    $:()=>element,toast(){},opts(){return ''},title(){return ''},icon(){return ''},
    download:(data,name,header)=>file={data,name,header},
    fetch(){assert.fail('no cloud requests')}
  });
  const html=ui.view();
  assert.match(html,/10\.99/);
  assert.doesNotMatch(html,/收益|奖金|结算|云端|35\.00/);
  ui.field('unit','2.35');ui.field('quantity','2');ui.field('multiple','3');ui.field('periods','4');
  assert.equal(records.length,1);
  ui.save();assert.equal(records[0].cost,5640);
  assert.equal(records[1].paid,3500);
  assert.equal(records.length,2);
  ui.csv();assert.doesNotMatch(JSON.stringify(file),/收益|奖金|结算|35\.00/);
  assert.match(JSON.stringify(file),/56\.40/);
  ui.mode(true);ui.field('cost','-100');ui.save();
  assert.equal(records.length,2);
  ui.field('cost','12.23');ui.save();
  assert.equal(records[0].cost,1223);
  assert.equal(records.length,3);
});

test('Account deep links never start the draw sync or polling',async()=>{
  for(const hash of ['#accounts','#forecast','#localbook']){
    let poll,network=0;
    const nav={},main={};
    const events={addEventListener(){}};
    const context={crypto:webcrypto,localStorage:{getItem(){return null}},window:events,location:{hash},
      document:{...events,getElementById:id=>({nav,main})[id]},setInterval:fn=>{poll=fn},
      fetch:()=>{network++;return new Promise(()=>{})}};
    runInNewContext(source('app.js')+'\n'+core,context);
    await new Promise(resolve=>setImmediate(resolve));
    await poll();
    assert.equal(network,0);
    assert.match(nav.innerHTML,/数据总览.*算账.*自由连线/);
    assert.match(main.innerHTML,/本次花费/);
  }
});
