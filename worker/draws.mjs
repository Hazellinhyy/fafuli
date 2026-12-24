// Same seven-cell rule as tracker.py. Draws are always newest first.
const DAY=86400000, OFFSET=8*3600000;
const dateCN=t=>new Date(t+OFFSET).toISOString().slice(0,10);
const stamp=t=>new Date(t+OFFSET).toISOString().slice(0,19)+'+08:00';
const at=(day,time)=>Date.parse(day+'T'+time+':00+08:00');
const drawAt=day=>at(day,'21:15');
const firstCheck=day=>at(day,'21:30');
function due(day,attempt,now){
  const tonight=firstCheck(dateCN(now)), start=now>=tonight?tonight:tonight-DAY;
  if(day>=dateCN(start))return firstCheck(day)+DAY;
  const last=Date.parse(attempt);
  if(!Number.isFinite(last)||last<start||last>now)return now;
  return Math.max(now,Math.min(start+DAY,last+(dateCN(last)===dateCN(start)?10:60)*60000));
}
function nextId([id,date]){
  return date.endsWith('12-31')?String(+id.slice(0,4)+1)+'001':String(+id+1);
}
function forecast(draws){
  const recent=draws.slice(0,15).map(r=>r[2]);
  if(recent.length!==15)throw Error('insufficient history');
  const g=recent.slice(0,11).map((s,i)=>{
    const d=[...s].map(Number),[a,b,c]=d,t=a+b+c;
    return [a,b,c,Math.floor(t/10),t%10,Math.max(...d)-Math.min(...d),
      Math.abs(a-c),t===0?0:(t-1)%9+1,...d.map(v=>(v+10-Number(recent[i+1][2]))%10)];
  });
  const sum=(n,get)=>Array.from({length:n},(_,j)=>get(j)).reduce((a,b)=>a+b,0);
  const h=sum(7,j=>g[j][j+1]),t=sum(3,j=>g[j][2-j]),u=sum(8,j=>g[j][7-j]),k=sum(10,j=>g[j+1][9-j]);
  const mean=String(Math.floor(sum(3,j=>Number(recent[j]))/3)).padStart(3,'0');
  const freq=[0,1,2].map(pos=>Array.from({length:10},(_,d)=>recent.filter(s=>+s[pos]===d).length));
  const pool=[];
  for(let n=0;n<1000;n++){
    const code=String(n).padStart(3,'0'),[a,b,c]=[...code].map(Number);
    if((a+h)%9&&(b+t)%9&&(c+u)%9&&((a+b+c)%10+u)%9&&(Math.max(a,b,c)-Math.min(a,b,c)+k)%9)
      pool.push({code,score:freq[0][a]+freq[1][b]+freq[2][c]});
  }
  const all=pool.sort((a,b)=>b.score-a.score||+a.code-Number(b.code)).map(x=>x.code);
  const filtered=all.filter(s=>[...s].some(d=>mean.includes(d)));
  const picks=filtered.slice(0,5);
  for(const s of all){if(picks.length===5)break;if(!picks.includes(s))picks.push(s)}
  return {mean,totals:[h,t,u,u,k],size:all.length,remaining:filtered.length,picks};
}
function settle(plans,rows,now){
  const actual=new Map(rows.map(r=>[r[0],r]));
  for(const p of plans){
    const r=actual.get(p.issue);
    if(!r||p.win||!(Date.parse(p.savedAt)<drawAt(r[1])))continue;
    Object.assign(p,{win:r[2],date:r[1],hit:p.picks.includes(r[2]),checkedAt:stamp(now)});
  }
  const target=nextId(rows[0]);
  if(rows[0][1]<dateCN(now>=drawAt(dateCN(now))?now:now-DAY)||plans.some(p=>p.issue===target))return;
  plans.push({issue:target,basis:rows[0][0],method:'diagonal-mean3-freq15-v2',savedAt:stamp(now),...forecast(rows)});
}
function validate(rows,now){
  if(!rows.length)throw Error('empty');
  for(const [i,r] of rows.entries()){
    const [id,day,code]=r;
    if(!/^[0-9]{7}$/.test(id)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)||!/^[0-9]{3}$/.test(code)
       ||day.slice(0,4)!==id.slice(0,4)||!(drawAt(day)<=now)||dateCN(drawAt(day))!==day)
      throw Error('invalid record');
    if(i&&(rows[i-1][1]<=day||nextId(r)!==rows[i-1][0]))throw Error('gap');
  }
  return rows;
}
async function remote(address){
  const r=await fetch(address,{headers:{'Accept':'application/json,text/html','Cache-Control':'no-cache','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('source unavailable');
  return r.text();
}
async function cwl(now){
  const body=JSON.parse(await remote('https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=3d&issueCount=30'));
  if(body.state!==0)throw Error('official feed unavailable');
  return validate(body.result.map(item=>{
    if(item.name!=='3D'||!/^\d,\d,\d$/.test(item.red))throw Error('invalid result');
    return [item.code,item.date.slice(0,10),item.red.replaceAll(',','')];
  }),now);
}
async function mirror(page,now){
  const html=await remote('https://caipiao.eastmoney.com/pub/Result/History/fc3d?page='+page);
  const rows=[];
  for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
    const cells=Array.from(m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),x=>x[1].replace(/<[^>]*>|\s/g,''));
    if(/^\d{7}$/.test(cells[0]))rows.push([cells[0],cells[1].slice(0,10),cells[3]]);
  }
  return validate(rows,now);
}
async function freshRows(old,now){
  const expected=dateCN(now>=drawAt(dateCN(now))?now:now-DAY),last=old[0][0];
  const recent=await cwl(now).catch(()=>[]);
  let history=[];
  if(!recent.length||recent[0][1]<expected||recent.at(-1)[0]>last){
    try{
      for(let i=1;i<=15;i++){
        history.push(...await mirror(i,now));
        if(history.at(-1)[0]<=last)break;
      }
    }catch{history=[]}
  }
  if(![...recent,...history].some(r=>r[0]>=last))throw Error('stale');
  const map=new Map([...history,...recent].filter(r=>r[0]>last).map(r=>[r[0],r]));
  const incoming=Array.from(map.values()).sort((a,b)=>+b[0]-Number(a[0]));
  validate([...incoming,old[0]],now);
  return {incoming,source:recent.length&&recent[0][0]>=(incoming[0]?.[0]||last)?'cwl':'eastmoney'};
}
