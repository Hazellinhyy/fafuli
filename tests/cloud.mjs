import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pbkdf2Sync,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const source=readFileSync('dist/server/index.js','utf8');
const {default:app,forecast,settle,freshRows,validate,due,BASE_DRAWS:rows}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {forecast,settle,freshRows,validate,due,BASE_DRAWS};').toString('base64'));
class Storage {
  data=new Map();
  async get(k){return this.data.get(k)}
  async put(k,v,{onlyIf}){
    const old=this.data.get(k);
    if(onlyIf.etagMatches?old?.etag!==onlyIf.etagMatches:old)return null;
    const obj={etag:randomBytes(8).toString('hex'),json:()=>JSON.parse(v)};
    this.data.set(k,obj);return obj;
  }
}
test('Seven cells, means, leading zeroes and order agree with Python',()=>{
  const reference=JSON.parse(execFileSync('python',['-B','-c',"import json,tracker;r=json.load(open('draws.json')); print(json.dumps([tracker.predict(r[i:]) for i in range(30)]))"],{encoding:'utf8'}));
  reference.forEach((expected,i)=>assert.deepEqual(forecast(rows.slice(i)),expected));
});
test('21:30 Beijing, retries, and immutable plans',()=>{
  const day='2026-12-24',time=Date.parse(day+'T13:30Z');
  assert.equal(due('2026-12-23',null,time-1000),time);
  assert.equal(due('2026-12-23',new Date(time).toISOString(),time),time+600000);
  assert.equal(due(day,null,time),time+86400000);
  assert.throws(()=>validate([['2026344',day,'123']],time-3600000));
  const plans=[];
  settle(plans,rows.slice(1),time-86400000);
  const before=plans[0].picks.slice();
  settle(plans,rows,time);settle(plans,rows,time+1000);
  assert.equal(plans.length,2); assert.deepEqual(plans[0].picks,before);
  assert.equal(plans[0].win,rows[0][2]);assert.equal(plans[1].basis,rows[0][0]);
});
test('Login, session revocation, API protection, backup crawler and storage',async()=>{
  const salt=randomBytes(16),password=randomBytes(12).toString('hex');
  const cfg={user:'test',salt:salt.toString('hex'),rounds:100000,verifier:pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex')};
  const env={LOGIN_CONFIG:JSON.stringify(cfg),BUCKET:new Storage()};
  const origin='https://demo.invalid';
  const run=(path,init)=>app.fetch(new Request(origin+path,init),env,{waitUntil(){}});
  const login=p=>run('/login',{method:'POST',headers:{origin},body:new URLSearchParams({username:cfg.user,password:p})});
  assert.equal((await run('/state')).status,401);
  assert.equal((await run('/sync',{method:'POST',headers:{origin}})).status,401);
  assert.equal((await run('/jobs/sync',{method:'POST',headers:{origin}})).status,403);
  assert.equal((await login('bad')).status,401);
  const r=await login(password);assert.equal(r.status,303);
  const cookie=r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'),/HttpOnly/);
  const old=globalThis.fetch;
  try{
    globalThis.fetch=async address=>address.includes('cwl.gov.cn')?Response.json({state:0,result:rows.slice(0,30).map(([code,date,s])=>({code,date,name:'3D',red:[...s].join(',')}))}):new Response('unavailable',{status:503});
    const job=await run('/jobs/sync',{method:'POST',headers:{'X-Shuji-Job':'daily'}});
    assert.equal((await job.json()).latest,rows[0][0]);
    const state=await (await run('/state',{headers:{cookie}})).json();
    assert.equal(state.source,'cwl');assert.equal(state.daily,'21:30');assert.deepEqual(state.draws,rows);
    const saved=await (await run('/jobs/status',{headers:{'X-Shuji-Job':'daily'}})).json();
    assert.equal(saved.revision,state.revision);
    globalThis.fetch=async address=>address.includes('cwl.gov.cn')?new Response('down',{status:502}):
      new Response(rows.slice(0,5).map(r=>'<tr><td>'+r[0]+'</td><td>'+r[1]+'</td><td></td><td>'+r[2]+'</td></tr>').join(''));
    const viaBackup=await freshRows(rows.slice(1),Date.parse('2026-12-24T13:30Z'));
    assert.equal(viaBackup.source,'eastmoney');assert.deepEqual(viaBackup.incoming,[rows[0]]);
  }finally{globalThis.fetch=old}
  assert.equal((await run('/logout',{method:'POST',headers:{origin,cookie}})).status,303);
  assert.equal((await run('/state',{headers:{cookie}})).status,401);
});
