import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const core=source('book-entry.js');
const book=runInNewContext(core+'\n'+source('cashbook.js')+'\ncashbook');
const api=await import('data:text/javascript;base64,'+Buffer.from(core+'\n'+source('creght/book.js')).toString('base64'));

test('Only settled costs are used in net income, but pending costs count as spending',()=>{
  assert.equal(book.cents('10.09'),1009);
  for(const invalid of ['-1','0.001','1e7','','NaN','1000000000'])assert.equal(book.cents(invalid),null);
  const s=book.stats([{cost:450,paid:0},{cost:1009,paid:-1},{cost:321,paid:1200}]);
  assert.deepEqual({...s},{cost:1780,paid:1200,waiting:1009,pending:1,settled:771,net:429});
  assert.equal(book.stats([]).net,0);
});

test('Personal assumptions are required and never inferred from archived draws',()=>{
  const m={unit:'10',quantity:'2',periods:'8',hits:'3',prize:'12.3'};
  const result=book.estimate(m,false);
  assert.equal(result.cost,16000);
  assert.equal(result.paid,3690);
  assert.equal(result.net,-12310);
  assert.equal(book.estimate({...m,hits:'0',prize:''},false).net,-16000);
  for(const patch of [{quantity:'0'},{hits:'17'},{periods:'1.1'},{hits:''},{prize:'-1'}])
    assert.ok(book.estimate({...m,...patch},false).error);
  assert.equal(book.estimate({outlay:'204.39',income:'207.40'},true).net,301);
  assert.equal(book.templates.flatMap(t=>t[1]).length,84);
  assert.deepEqual(Array.from(book.templates[3][1][9]),['跨度 9',10,166]);
});

test('Owner-only CRUD rejects cross-origin, wrong owner, stale revisions and invalid money',async()=>{
  const original=process.env.SHUJI_USER_ID;
  process.env.SHUJI_USER_ID='owner';
  const entries=new Map();
  let owner='other',origin='https://example.org';
  const ctx={request:{method:'POST',url:origin+'/func/book.list',headers:{get:()=>origin}},
    auth:{currentUser:()=>({id:owner})},cache:{incr:()=>1,expire(){},del(){}},
    db:{
      query(name,{where,offset=0,limit}){
        assert.equal(name,'cashbook');
        const match=Array.from(entries.values()).filter(r=>Object.keys(where).every(k=>r[k]===where[k]));
        return {total:match.length,list:match.slice(offset,offset+limit)};
      },
      insert(name,r){entries.set('id',{...r,id:'id'})},
      update(name,id,r){Object.assign(entries.get(id),r)},
      delete(name,id){entries.delete(id)}
    }};
  const row={uid:'00112233-4455-6677-8899-aabbccddeeff',version:0,date:'2026-12-26',issue:'',cost:1099,paid:-1,note:'007'};
  try{
    assert.equal(api.list({},ctx).status,403);
    assert.equal(api.save(row,ctx).status,403);
    owner='owner';origin='https://elsewhere.example';
    assert.equal(api.save(row,ctx).status,403);
    origin='https://example.org';
    for(const patch of [{cost:0},{cost:1.01},{paid:-2},{date:'2026-02-30'},{note:42},{issue:'a'}])
      assert.equal(api.save({...row,...patch},ctx).status,400);
    const {row:pending}=await api.save({...row,userId:'other'},ctx).json();
    assert.equal(entries.get('id').userId,'owner');
    assert.equal(pending.version,1);
    assert.equal(api.save(row,ctx).status,409);
    assert.equal((await api.list({},ctx).json()).rows[0].paid,-1);
    const {row:settled}=await api.save({...pending,paid:0},ctx).json();
    assert.equal(settled.version,2);
    assert.equal(api.remove(pending,ctx).status,409);
    assert.equal(api.remove(settled,ctx).status,200);
    assert.equal(entries.size,0);
  }finally{if(original==null)delete process.env.SHUJI_USER_ID;else process.env.SHUJI_USER_ID=original}
});
