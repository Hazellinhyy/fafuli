import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import worker from '../dist/server/index.js';
execFileSync(process.execPath,['creght/build.mjs']);
const source=readFileSync('dist/creght/backend/func/results.ts','utf8');
const api=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('Creght login boundary, scheduled refresh and retry never replace archived numbers',async()=>{
  const savedNow=Date.now,original=globalThis.fetch;
  const now=Date.parse('2026-12-25T13:30:00Z');
  const log={id:'r1',extra:[],revision:0,plans:[{issue:'2026345',savedAt:'2026-12-24T22:00:00+08:00',picks:['001','002','003','004','005']}]};
  const ctx={
    request:{method:'POST',headers:new Headers(),url:'https://demo.site.creght.cn/func/results.daily'},
    auth:{currentUser:()=>null},cache:{incr:()=>1,expire(){}},
    db:{query:()=>({list:[structuredClone(log)]}),update:(k,id,v)=>{assert.equal(id,'r1');Object.assign(log,v)}}
  };
  let calls=0;
  try{
    process.env.SHUJI_TRIGGER=randomBytes(32).toString('hex');
    process.env.SHUJI_USER_ID='owner';
    Date.now=()=>now;
    assert.equal(api.state({},ctx).status,401);
    ctx.auth.currentUser=()=>({id:'other'});
    assert.equal(api.status({},ctx).status,401);
    assert.equal((await api.daily({},ctx)).status,403);
    ctx.request.headers.set('X-Shuji-Trigger',process.env.SHUJI_TRIGGER);
    // Include the overlapping base record, otherwise the gap check also calls the backup.
    globalThis.fetch=async()=>{calls++;return Response.json({state:0,result:[
      {name:'3D',code:'2026345',date:'2026-12-25',red:'0,0,3'},
      {name:'3D',code:'2026344',date:'2026-12-24',red:'9,5,2'}
    ]})};
    const result=await (await api.daily({},ctx)).json();
    assert.equal(result.latest,'2026345');
    assert.equal(result.nextCheck,'2026-12-26T21:30:00+08:00');
    assert.equal(log.plans[0].win,'003');
    assert.equal(log.plans[0].hit,true);
    assert.equal(log.plans[1].picks.length,5);
    assert.equal(log.plans[1].basis,'2026345');
    await api.daily({},ctx);
    assert.equal(calls,1);
    assert.equal(log.plans.length,2);
    ctx.auth.currentUser=()=>({id:'owner'});
    assert.equal((await api.state({},ctx).json()).plans.length,2);
    Date.now=()=>now+86400000;
    globalThis.fetch=async()=>new Response('unavailable',{status:503});
    const retry=await (await api.daily({},ctx)).json();
    assert.equal(retry.error,'SourceUnavailable');
    assert.equal(retry.nextCheck,'2026-12-26T21:40:00+08:00');
    assert.equal(log.plans.length,2);
    ctx.request.headers.delete('X-Shuji-Trigger');
    ctx.request.headers.set('origin','https://demo.site.creght.cn');
    const before=log.revision;
    await api.status({},ctx);
    assert.equal(log.revision,before,'page respects pending retry');
    Date.now=()=>now+86400000+600000;
    ctx.request.headers.set('origin','https://example.invalid');
    await api.status({},ctx);
    assert.equal(log.revision,before,'foreign origin cannot trigger an update');
    ctx.request.headers.set('origin','https://demo.site.creght.cn');
    const offline=await api.status({},ctx);
    assert.equal(offline.status,200);
    assert.equal((await offline.json()).latest,'2026345');
    assert.equal(log.revision,before+1);
    Date.now=()=>now+86400000+1200000;
    globalThis.fetch=async()=>Response.json({state:0,result:[
      {name:'3D',code:'2026346',date:'2026-12-26',red:'0,0,7'},
      {name:'3D',code:'2026345',date:'2026-12-25',red:'0,0,3'}
    ]});
    const recovered=await (await api.status({},ctx)).json();
    assert.equal(recovered.latest,'2026346');
    assert.equal(log.plans[1].win,'007');
    assert.equal(log.plans.length,3);
    await api.status({},ctx);
    assert.equal(log.revision,before+2);
    assert.equal(log.plans.length,3);
  }finally{
    Date.now=savedNow;globalThis.fetch=original;
    delete process.env.SHUJI_TRIGGER;delete process.env.SHUJI_USER_ID;
  }
});

test('One server-side tick checks both sites, never sends visitor input',async()=>{
  const old=globalThis.fetch;
  const store=new Map(),secret=randomBytes(32).toString('hex');
  const env={SHUJI_TRIGGER:secret,SHUJI_CN_ORIGIN:'https://example.site.creght.cn',LOGIN_CONFIG:'{}',
    BUCKET:{get:async k=>store.get(k),put:async(k,v)=>store.set(k,{etag:'abc',json:async()=>JSON.parse(v)})}};
  const now=Date.now;
  Date.now=()=>Date.parse('2026-12-24T13:30:00Z');
  let count=0;
  globalThis.fetch=async (url,options)=>{
    if(url.startsWith(env.SHUJI_CN_ORIGIN)){
      count++;
      assert.equal(options.headers['X-Shuji-Trigger'],secret);
      assert.equal(options.body,'{}');
      return Response.json({latest:'2026344',daily:'21:30',nextCheck:'2026-12-25T21:30:00+08:00'});
    }
    return Response.json({state:0,result:[{name:'3D',code:'2026344',date:'2026-12-24',red:'9,5,2'}]});
  };
  try{
    const run=()=>worker.fetch(new Request('https://demo.invalid/jobs/sync',{method:'POST',headers:{'X-Shuji-Job':'daily'}}),env,{});
    for(let i=0;i<2;i++){
      const body=await (await run()).json();
      assert.equal(body.mainland.latest,body.latest);
      assert.ok(!JSON.stringify(body).includes(secret));
    }
    assert.equal(count,1);
  }finally{Date.now=now;globalThis.fetch=old}
});
