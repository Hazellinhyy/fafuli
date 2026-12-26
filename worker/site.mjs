// ASSETS and the public historical base are embedded by build.mjs.
// Cloud records, sessions and the login verifier never go into the bundle.
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const html=(body,status=200)=>new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
const json=(body,status=200)=>Response.json(body,{status,headers});
const loginPage=(status=200)=>html(ASSETS.login.replace('<!--message-->',({401:'用户名或密码不正确',429:'尝试次数过多，请 5 分钟后再试',409:'请重新提交'})[status]||''),status);
const lifetime=43200;
const enc=new TextEncoder();
const hex=a=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const redirect=token=>new Response(null,{status:303,headers:{...headers,'Location':token?'/':'/login',
  'Set-Cookie':'__Host-shuji='+token+'; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age='+(token?lifetime:0)}});
async function matches(cfg,user,password){
  const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:cfg.rounds,salt:unhex(cfg.salt)},material,256);
  const expected=unhex(cfg.verifier),actual=new Uint8Array(bits);
  let different=expected.length^actual.length;
  for(let i=0;i<actual.length;i++)different|=expected[i]^actual[i];
  return different===0&&user===cfg.user;
}
async function writeObject(bucket,key,value,previous){
  const onlyIf=previous?{etagMatches:previous.etag}:{etagDoesNotMatch:'*'};
  return bucket.put(key,JSON.stringify(value),{onlyIf});
}
async function account(req,env,path){
  const cfg=JSON.parse(env.LOGIN_CONFIG);
  const key='access/'+cfg.salt+'.json';
  const cookie=(req.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-shuji=([a-f0-9]{64})(?:;|$)/)?.[1];
  const action=req.method==='POST'&&(path==='/login'||path==='/logout');
  if(!cookie&&!action)return false;
  const entry=await env.BUCKET.get(key);
  const auth=entry?await entry.json():{sessions:{},failures:[]};
  const now=Date.now(),id=cookie?await digest(cookie):'';
  if(!action)return id!==''&&auth.sessions[id]>now;
  for(const [k,t] of Object.entries(auth.sessions))if(t<=now)delete auth.sessions[k];
  if(path==='/logout'){
    delete auth.sessions[id];
    if(!await writeObject(env.BUCKET,key,auth,entry))return html('退出未完成，请重试',409);
    return redirect('');
  }
  auth.failures=auth.failures.filter(t=>t>now-300000);
  if(auth.failures.length>=5)return loginPage(429);
  if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||Number(req.headers.get('content-length')||0)>4096)return json({},400);
  const fields=new URLSearchParams(await req.text());
  const user=fields.get('username')||'',pw=fields.get('password')||'';
  let token='';
  if(user&&pw&&pw.length<=128&&user.length<=80&&await matches(cfg,user,pw)){
    token=hex(crypto.getRandomValues(new Uint8Array(32)));
    auth.sessions[await digest(token)]=now+lifetime*1000;
    auth.failures=[];
  }else auth.failures.push(now);
  if(!await writeObject(env.BUCKET,key,auth,entry))return loginPage(409);
  return token?redirect(token):loginPage(401);
}
const stateKey='results/v1.json';
async function record(env){
  const entry=await env.BUCKET.get(stateKey);
  const log=entry?await entry.json():{...JSON.parse(env.FIRST_LOG||'{"plans":[]}'),revision:0,extra:[]};
  const draws=log.extra.concat(BASE_DRAWS.filter(r=>!log.extra.length||r[0]<log.extra.at(-1)[0]));
  return {entry,log,draws};
}
function statusOf({log,draws},now){
  const {revision,checked,attempt,error,source}=log;
  return {revision,checked,attempt,error,source,latest:draws[0][0],checking:false,daily:'21:30',
    nextCheck:stamp(due(draws[0][1],attempt,now))};
}
async function syncCloud(env,automatic){
  const current=await record(env),{log,entry,draws}=current;
  const now=Date.now();
  if(automatic&&entry&&now<due(draws[0][1],log.attempt,now))return current;
  if(!automatic&&entry&&!log.error&&now-Date.parse(log.attempt)<30000)return current;
  const updated={...log,revision:log.revision+1,attempt:stamp(now)};
  try{
    const {incoming,source}=await freshRows(draws,now);
    const plans=structuredClone(log.plans);
    settle(plans,incoming.concat(draws),Date.now());
    Object.assign(updated,{extra:incoming.concat(log.extra),plans,checked:stamp(Date.now()),source,error:null});
  }catch{
    updated.error='SourceUnavailable';
  }
  // Keep a simultaneous successful write, never rewind a saved plan.
  await writeObject(env.BUCKET,stateKey,updated,entry);
  return record(env);
}
// A scheduled tick carries no draw data or caller input. Both deployments
// enforce the due time independently and read the official sources themselves.
const cnKey='jobs/last-mainland-check.json';
async function mainlandCheck(env,run){
  if(!env.SHUJI_CN_ORIGIN||!env.SHUJI_TRIGGER)return null;
  const previous=await env.BUCKET.get(cnKey);
  const last=previous?await previous.json():null;
  if(!run||last&&Date.parse(last.nextCheck)>Date.now())return last;
  const now=Date.now();
  let result;
  try{
    const origin=env.SHUJI_CN_ORIGIN;
    if(!/^https:\/\/[a-z0-9-]+\.site\.creght\.cn$/.test(origin))throw Error('invalid origin');
    const response=await fetch(origin+'/func/results.daily',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(65000),
      headers:{'Content-Type':'application/json','X-Shuji-Trigger':env.SHUJI_TRIGGER},body:'{}'
    });
    if(!response.ok)throw Error('no reply');
    const s=await response.json();
    if(!/^\d{7}$/.test(s.latest)||s.daily!=='21:30'||!Number.isFinite(Date.parse(s.nextCheck)))throw Error('unexpected status');
    result={latest:s.latest,checked:s.checked,revision:s.revision,source:s.source,error:s.error||null,
      attempt:stamp(now),nextCheck:s.checking?stamp(now+60000):s.nextCheck};
  }catch{
    result={error:'MainlandSyncUnavailable',attempt:stamp(now),nextCheck:stamp(now+60000)};
  }
  await writeObject(env.BUCKET,cnKey,result,previous);
  return result;
}
async function runJobs(env,run){
  const [main,mainland]=await Promise.all([run?syncCloud(env,true):record(env),mainlandCheck(env,run)]);
  return {...statusOf(main,Date.now()),mainland};
}
// Only sanitized availability is returned. There is no caller-supplied URL,
// issue or result and an early tick cannot force a refresh.
async function handle(req,env,ctx){
  const url=new URL(req.url),path=url.pathname,method=req.method;
  const origin=req.headers.get('origin');
  if(!env.BUCKET||!env.LOGIN_CONFIG)return html('服务尚未配置',503);
  if(path==='/jobs/sync'||path==='/jobs/status'){
    if(origin||req.headers.has('oai-authenticated-user-id')||req.headers.get('X-Shuji-Job')!=='daily')
      return json({},403);
    if(path==='/jobs/sync'&&method==='POST')return json(await runJobs(env,true));
    if(path==='/jobs/status'&&method==='GET')return json(await runJobs(env,false));
    return json({},405);
  }
  if(method==='POST'&&origin!==url.origin)return json({},403);
  if(!['GET','POST'].includes(method))return json({},405);
  if(path==='/login'&&method==='GET')return loginPage();
  const ok=await account(req,env,path);
  if(ok instanceof Response)return ok;
  if(!ok)return method==='GET'&&['/','/index.html'].includes(path)?loginPage():json({},401);
  if(method==='POST'){
    if(path!=='/sync')return json({},404);
    const s=await syncCloud(env,false);
    return json(statusOf(s,Date.now()),s.log.error?503:200);
  }
  if(path==='/'||path==='/index.html')return html(ASSETS.index);
  if(path==='/handan')return json(await handanArticles());
  if(path==='/riddles')return json(await fetchPuzzles());
  if(path==='/app.js')return new Response(ASSETS.js,{headers:{...headers,'Content-Type':'text/javascript; charset=utf-8'}});
  if(!['/status','/state','/draws.json'].includes(path))return json({},404);
  let s=await record(env);
  if(!s.entry)s=await syncCloud(env,true);
  const now=Date.now(),st=statusOf(s,now);
  if(Date.parse(st.nextCheck)<=now)ctx.waitUntil(syncCloud(env,true));
  if(path==='/draws.json')return json(s.draws);
  return json(path==='/status'?st:{...st,draws:s.draws,plans:s.log.plans});
}
export default {
  async fetch(req,env,ctx){
    try{return await handle(req,env,ctx)}
    catch(e){console.error('Service failure',e.name);return json({error:'ServiceUnavailable'},503)}
  },
  async scheduled(event,env,ctx){ctx.waitUntil(runJobs(env,true))}
};
