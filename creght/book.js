// This function never reads or writes the draw history or scheduled jobs.
function respond(value,status=200){
  return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
}
function owner(ctx){
  const r=ctx.request,u=ctx.auth.currentUser();
  if(!u||String(u.id)!==process.env.SHUJI_USER_ID)return '';
  if(r.method!=='POST'||r.headers.get('origin')!==new URL(r.url).origin)return '';
  return String(u.id);
}

export function list(input,ctx){
  const userId=owner(ctx);
  if(!userId)return respond({},403);
  const offset=input?.offset??0;
  if(!Number.isSafeInteger(offset)||offset<0)return respond({},400);
  const {list,total}=ctx.db.query('cashbook',{where:{userId},limit:200,offset,order_by:'id desc'});
  return respond({total,rows:list.map(bookEntry)});
}

function change(input,ctx,remove){
  const userId=owner(ctx);
  if(!userId)return respond({},403);
  const row=bookEntry(input);
  if(!row||remove&&!row.version)return respond({},400);
  const where={userId,uid:row.uid},lock='cashbook-'+row.uid;
  if(ctx.cache.incr(lock)!==1)return respond({},409);
  ctx.cache.expire(lock,15);
  try{
    const old=ctx.db.query('cashbook',{where,limit:1}).list[0];
    if((old?.version??0)!==row.version)return respond({},409);
    if(remove){
      ctx.db.delete('cashbook',old.id);
      return respond({ok:true});
    }
    row.version++;
    if(old)ctx.db.update('cashbook',old.id,row);
    else ctx.db.insert('cashbook',{userId,...row});
    return respond({row});
  }finally{ctx.cache.del(lock)}
}
export function save(input,ctx){return change(input,ctx,false)}
export function remove(input,ctx){return change(input,ctx,true)}
