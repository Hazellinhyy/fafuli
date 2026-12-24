// Domestic serverless endpoints, bundled with the same forecasting implementation as the Worker.
export const config={timeoutMs:90000};
function reply(value,status=200){
  return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
}
function ownsPage(ctx){
  const owner=process.env.SHUJI_USER_ID;
  const user=ctx.auth.currentUser();
  return Boolean(owner&&user&&String(user.id)===owner);
}
function readLedger(ctx){
  const record=ctx.db.query('shuji',{limit:1}).list[0];
  if(!record)throw Error('Initial record missing');
  return record;
}
function rowsOf(log){
  return log.extra.concat(BASE_DRAWS);
}
function summary(log,now=Date.now()){
  const latest=log.extra[0]||BASE_DRAWS[0];
  return {revision:log.revision,latest:latest[0],daily:'21:30',checking:false,
    error:log.error||null,source:log.source,attempt:log.attempt,checked:log.checked,
    nextCheck:stamp(due(latest[1],log.attempt,now))};
}
export function state(_,ctx){
  if(!ownsPage(ctx))return reply({},401);
  const log=readLedger(ctx);
  return reply({...summary(log),draws:rowsOf(log),plans:log.plans});
}
export function status(_,ctx){
  if(!ownsPage(ctx))return reply({},401);
  const r=ctx.request,log=readLedger(ctx);
  // A signed-in page can catch up if the hosted schedule is delayed or paused.
  // The due check and lock below also cover simultaneous browser and job ticks.
  if(r.method==='POST'&&r.headers.get('origin')===new URL(r.url).origin){
    return refresh(ctx,true,log);
  }
  return reply(summary(log));
}
async function refresh(ctx,automatic,pageLog){
  const log=pageLog||readLedger(ctx),now=Date.now();
  const latest=log.extra[0]||BASE_DRAWS[0];
  if(automatic&&now<due(latest[1],log.attempt,now))return reply(summary(log));
  if(!automatic&&now-Date.parse(log.attempt)<30000)return reply(summary(log));
  const key='shuji-refresh-'+log.revision;
  if(ctx.cache.incr(key)!==1)return reply({...summary(log),checking:true},202);
  ctx.cache.expire(key,100);
  const next={revision:log.revision+1,attempt:stamp(now)};
  try{
    const draws=rowsOf(log);
    const {incoming,source}=await freshRows(draws,now);
    const plans=JSON.parse(JSON.stringify(log.plans));
    settle(plans,incoming.concat(draws),Date.now());
    Object.assign(next,{extra:incoming.concat(log.extra),plans,checked:stamp(Date.now()),source,error:null});
  }catch{
    next.error='SourceUnavailable';
  }
  if(readLedger(ctx).revision===log.revision)ctx.db.update('shuji',log.id,next);
  // Preserve access to the existing ledger on a page load even if the source is down.
  return reply(summary(readLedger(ctx)),next.error&&!pageLog?503:200);
}
export async function sync(_,ctx){
  const r=ctx.request;
  if(r.method!=='POST'||r.headers.get('origin')!==new URL(r.url).origin)return reply({},403);
  if(!ownsPage(ctx))return reply({},401);
  return refresh(ctx,false);
}
export async function daily(_,ctx){
  const secret=process.env.SHUJI_TRIGGER;
  const supplied=ctx.request.headers.get('x-shuji-trigger');
  if(ctx.request.method!=='POST'||!secret||secret.length<32||supplied!==secret)return reply({},403);
  return refresh(ctx,true);
}
