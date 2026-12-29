import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=source('book-entry.js')+'\n'+source('cashbook.js');
const R=runInNewContext(core+'\nbookRules');
const row=(id,pick='',quantity=1,position='')=>{
  const item=R.prepare({id,pick,quantity:String(quantity),position});
  assert.equal(item.error,undefined,id);
  return {uid:webcrypto.randomUUID(),version:1,date:'2026-12-26',issue:'2026346',...item};
};
test('Locked cost and rates use the supplied table down to the fen',()=>{
  assert.equal(R.plays.size,97);
  const prices=(ids,cost,payouts)=>ids.forEach((id,i)=>{
    const p=R.plays.get(id);
    assert.equal(p.unit,100*(Array.isArray(cost)?cost[i]:cost),id);
    assert.equal(p.award,Math.round(payouts[i]*100),id);
  });
  const ids=(prefix,a,b)=>Array.from({length:b-a+1},(_,i)=>prefix+(a+i));
  prices(['direct','g6','g3','single','both','pair','triple','pos1','pos2'],[2,2,2,10,10,10,20,10,10],[1800,300,600,34,160,300,1800,90,900]);
  prices(ids('multi',3,9),10,[334,141,72,42,25,17,12.3]);
  prices(ids('perm',3,9),[12,48,120,240,420,672,1008],Array(7).fill(1800));
  prices(ids('span',0,9),10,[900,166,93,70,62,60,62,70,93,166]);
  prices(ids('group3-',4,10),10,[375,150,75,43,27,18,12.5]);
  prices(ids('group2-',2,10),10,[1500,500,250,150,100,72,54,42,33.3]);
  prices(ids('sum',0,27),10,[9000,3000,1500,900,600,428,320,250,200,163,142,130,123,120,120,123,130,142,163,200,250,320,428,600,900,1500,3000,9000]);
  prices(['sum-large','sum-small','sum-odd','sum-even'],50,[90,90,90,90]);
  prices(ids('drag3-',2,9),10,[1500,500,250,150,100,70,54,40]);
  prices(ids('drag2-',2,9),10,[750,500,370,300,250,200,185,160]);
});
test('Win patterns, leading zeroes, position, pairs and triples',()=>{
  for(const [id,pick,yes,no,pos] of [
    ['direct','００７','007','070'],['g6','017','701','770'],['g3','778','787','788'],
    ['single','7','777','010'],['both','07','077','777'],['pair','7','777','179'],
    ['triple','','000','001'],['pos1','0','107','017','1'],['pos2','07','037','073','02'],
    ['multi3','017','777','002'],['perm3','017','710','777'],['span9','','090','111'],
    ['group3-4','0123','320','110'],['group2-2','07','007','000'],
    ['group2-10','','223','222'],['group3-10','','213','232'],
    ['sum15','','159','149'],['sum13','','049','059'],['sum-small','','049','059'],
    ['sum-large','','059','049'],['sum-odd','','049','059'],['sum-even','','059','049'],
    ['drag2-2','0+17','707','717'],['drag2-2','0+17','070','777'],
    ['drag3-3','0123','230','123']
  ]){
    const r=row(id,pick,2,pos);
    assert(R.valid(r));
    assert.equal(R.settle(r,yes).paid,R.plays.get(id).award*2,id);
    assert.equal(R.settle(r,no).paid,0,id);
  }
  assert.equal(R.settle(row('sum15','',2),'456').paid,24600);
  assert.equal(R.settle(row('multi9','012345678',3),'008').paid,3690);
  assert.equal(R.settle(row('perm9','012345678',2),'708').paid,360000);
});
test('All rule predicates across the 1,000 possible draw strings',()=>{
  const fixed={direct:1,g3:3,g6:6,single:271,both:54,pair:28,triple:10,pos1:100,pos2:10};
  const codes=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0'));
  const sums=Array(28).fill(0);
  for(let a=0;a<10;a++)for(let b=0;b<10;b++)for(let c=0;c<10;c++)sums[a+b+c]++;
  for(const [id,p] of R.plays){
    const pick=id==='g3'?'001':'0123456789'.slice(0,p.size),n=p.size||10;
    const r=row(id,pick,1,p.positions?.[0]);
    const hits=codes.filter(win=>R.settle(r,win).paid>0).length;
    const count=fixed[id]??(id.startsWith('sum-')?500:id.startsWith('sum')?sums[+id.slice(3)]:
      id.startsWith('span')?(id==='span0'?10:6*(10-Number(id[4]))*Number(id[4])):
      id.startsWith('drag3')?3*(n-1)*(n-2):id.startsWith('drag2')?6*(n-1):
      id.startsWith('multi')?n**3:id.startsWith('group2')?3*n*(n-1):n*(n-1)*(n-2));
    assert.equal(hits,count,id);
  }
});
test('Daily dating, year rollover, bad inputs and exact settlement totals',()=>{
  assert.equal(R.day(new Date(2026,11,26)),'2026-12-26');
  assert.equal(R.next(['2026345','2026-12-25','353']),'2026346');
  assert.equal(R.next(['2026351','2026-12-31','111']),'2027001');
  for(const [id,pick,quantity,position=''] of [['g6','001','1'],['g3','123','2'],['g3','777','1'],['direct','02','1'],
    ['drag2-2','001','1'],['pos2','00','1','00'],['both','11','1'],['direct','000','1.5'],['span1','','0'],['sum28','','1']])
    assert.ok(R.prepare({id,pick,quantity,position}).error);
  const batch=[row('direct','007',2),row('direct','123'),row('span7','',3),row('pair','0')];
  const wait=R.statement(batch,undefined);
  assert.equal(wait.cost,4600);assert.equal(wait.net,null);assert.equal(wait.paid,null);
  assert.equal(batch[0].note,'直选 4.00 元');
  assert.equal(wait.totals.get('直选'),600);
  const s=R.statement(batch,'007');
  assert.equal(s.cost,4600);assert.equal(s.paid,411000);assert.equal(s.net,406400);
  assert.equal(R.statement(batch,'124').net,-4600);
  assert.equal(R.statement(batch,'07').net,null);
  const old={...batch[0],ticket:undefined};
  assert.equal(R.statement([old],'007').net,null);
  assert.equal(R.statement([{...old,paid:0}],'007').net,-400);
  assert.equal(R.valid({...batch[0],cost:1}),false);
  assert.equal(R.valid({...batch[0],issue:''}),false);
});
test('Ledger direct links reuse cached draws without API calls before the scheduled draw',async()=>{
  for(const hash of ['#accounts','#forecast','#localbook']){
    let poll,network=0;
    const nav={},main={},events={addEventListener(){}};
    const now=new Date().toISOString().slice(0,10);
    const context={crypto:webcrypto,localStorage:{getItem(){return null}},window:events,location:{hash},
      document:{...events,getElementById:id=>({nav,main})[id]},setInterval:fn=>{poll=fn},
      fetch:()=>{network++;return new Promise(()=>{})}};
    const page=source('app.js').replace('const publicDraws=[];',`const publicDraws=[['2026345','${now}','353']];`);
    runInNewContext(page+'\n'+core+'\n'+source('final-sheet.js')+'\n'+source('draw-feed.js'),context);
    await new Promise(resolve=>setImmediate(resolve));
    await poll();
    assert.equal(network,0);
    assert.match(nav.innerHTML,/数据总览.*算账.*自由连线/);
    assert.match(main.innerHTML,/本期成本/);
    assert.doesNotMatch(main.innerHTML,/input[^>]+id="bk-(date|issue|multiple|unit|note|periods)"/);
  }
});

test('A late draw never pays out a record for the next issue, even after multiple days offline',()=>{
  const before=[['2026345','2026-12-25','353']];
  const recovered=[['2026346','2026-12-26','007'],...before];
  const later=[['2026347','2026-12-27','185'],...recovered];
  assert.equal(R.afterIssue(before,'2026-12-26'),'');
  assert.equal(R.afterIssue(recovered,'2026-12-26'),'2026347');
  assert.equal(R.afterIssue(later,'2026-12-26'),'2026347');
  assert.equal(R.afterIssue(later,'2026-12-27'),'2026348');
  assert.equal(R.valid({...row('direct','123'),issue:'',after:'2026-12-26'}),true);
  assert.equal(R.valid({...row('direct','123'),after:'2026-12-26'}),false);
});
