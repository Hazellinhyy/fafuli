export const config={timeoutMs:35000};
async function readPublic(ctx,load){
  const owner=process.env.SHUJI_USER_ID;
  if(!owner||String(ctx.auth.currentUser()?.id)!==owner)return new Response('{}',{status:401});
  const req=ctx.request;
  if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)return new Response('{}',{status:403});
  try{
    const article=await load();
    return new Response(JSON.stringify(article),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }catch{
    return new Response('{}',{status:503});
  }
}
export async function latest(_,ctx){return readPublic(ctx,handanArticles)}
export async function puzzles(_,ctx){return readPublic(ctx,fetchPuzzles)}
