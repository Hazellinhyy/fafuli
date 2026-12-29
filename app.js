'use strict';
const $=id=>document.getElementById(id);
const paths={
pen:'M14 5l5 5M3 21l5-1L21 7l-4-4L4 16zM14 21h7',
wave:'M2 15C7 5 9 1 11 5s-8 15-4 15 7-12 10-11 -4 10 0 9l5-5',
eraser:'M14 3l7 7L10 21H7l-5-5L14 3ZM7 11l7 6M10 21h11',
undo:'M9 5L3 11l6 6M3 11h11q7 0 7 8',
redo:'M15 5l6 6-6 6m6-6H10q-7 0-7 8',
sync:'M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5',
arrow:'M4 12h16m-6-6 6 6-6 6',
bars:'M4 20V10m6 10V4m6 16V8m5 12H2',
trend:'M3 4v16h18M6 14l5-5 4 3 6-7',
lab:'M8 3h8m-6 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10',
list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
pair:'M4 7h16l-4-4m4 14H4l4 4',
span:'M3 5v14m18 0V5M6 12h12m-9-3-3 3 3 3m6 0 3-3-3-3',
sum:'M18 5V3H5l8 9-8 9h13v-2',
down:'M12 3v12m5-5-5 5-5-5M4 15v5h16v-5',
info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5'
};
function icon(name){return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`}
const title=(i,t)=>`<h2 class="name">${icon(i)}${t}</h2>`;
const pages=['数据总览','凑9实验室','历史回测','开奖记录','自由连线','斜向凑9','学习对比','民间公式','分歧核对','自动合成','七格法与三向红线回测','算账','邯郸道'],keys=['home','lab','test','history','diagonal','predict','study','methods','audit','combine','pairtest','accounts','handan'];
const digits=s=>Array.from(s,Number);
pages.push('字谜试算');
keys.push('riddles');
pages.push('32种算法对比');keys.push('compare');
const puzzleAPI='/riddles';
const sum=s=>digits(s).reduce((a,b)=>a+b,0);
const span=s=>Math.max(...s)-Math.min(...s);
const shape=s=>['','豹子','组三','组六'][new Set(s).size];
const comp=s=>digits(s).map(n=>9-n).join('');
const margin=s=>String(9-span(s));
const numbers=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0'));
const sums=numbers.map(sum);
const percent=n=>(100*n).toFixed(1)+'%';
const match=(s,c)=>s[0]===c[0]||s[1]===c[1]||s[2]===c[2];
let data=[],count=15,position=0,metric=0,ref=0,limit=30,mode=[1,0,0],page=0,which=0,query='',busy=false,timer;
const modeNames=[['不限互补码','至少一位对应互补','三位全部对应互补','排除所有对应互补位'],['不限边距','保留含边距数的号码','排除含边距数的号码'],['不限和值','和值等于 9','9 的倍数（含 000）','任意两位相加为 9']];
function filterFor(previous,m=mode){
  const c=comp(previous),b=margin(previous);
  return s=>{
    if(m[0]===1&&!match(s,c)||m[0]===2&&s!==c||m[0]===3&&match(s,c))return false;
    if(m[1]===1&&!s.includes(b)||m[1]===2&&s.includes(b))return false;
    if(m[2]===1)return sums[+s]===9;
    if(m[2]===2)return +s%9===0;
    if(m[2]===3)return (+s[0]+ +s[1]===9||+s[1]+ +s[2]===9||+s[0]+ +s[2]===9);
    return true;
  };
}
function freq(rows,pos){
  let bins=Array(10).fill(0);
  for(const [,,s] of rows)for(const d of pos?s[pos-1]:s)bins[d]++;
  return bins;
}
// Only the reference draw and the fourteen older draws enter the ranking.
function ranked(i,pool,limit=5){
  const prior=data.slice(i,i+15);
  const f=[1,2,3].map(p=>freq(prior,p));
  const score=s=>f[0][s[0]]+f[1][s[1]]+f[2][s[2]];
  return pool.slice().sort((a,b)=>score(b)-score(a)||a-b).slice(0,limit);
}
function toast(s){
  clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3700);
}
function go(n){
  const key=keys[n];
  if(location.hash==='#'+key)render();
  else location.hash=key;
}
function tabs(names,selected,key){
  return `<div class="tabs">${names.map((v,i)=>`<button class="${selected===i?'on':''}" onclick="${key}=${i};render()">${v}</button>`).join('')}</div>`
}
function opts(items,val){return items.map(([k,s])=>`<option value="${k}" ${k===val?'selected':''}>${s}</option>`).join('')}
const bookRoute=()=>['#accounts','#localbook','#forecast'].includes(globalThis.location?.hash);
const offlineFile=document.currentScript?.dataset?.offline==='yes';
const reportFile=document.currentScript?.dataset?.report==='yes';
const publicDraws=[]; // Populated only in builds with a public draw snapshot.
const articleAPI=''; // Set by the hosted builds. No network calls in the standalone file.
const handan=(()=>{
  const column='https://www.cai8.cn/3d/zmthds/',storage='shuji.handan.v1';
  const links=[
    ['2026346','2026-12-26 00:30:43','20261226_1638899.html','今日东 海平面'],
    ['2026345','2026-12-25 00:30:51','20261225_1638160.html','不动腿'],
    ['2026344','2026-12-24 00:30:46','20261224_1637449.html','还高寿'],
    ['2026343','2026-12-23 00:31:00','20261223_1636670.html','封六国 代代传'],
    ['2026342','2026-12-22 00:31:25','20261222_1635967.html','拐弯处'],
    ['2026341','2026-12-21 00:30:06','20261221_1635180.html','无人诉 解孤独']
  ].map(([issue,published,file,title])=>({issue,published,file,title}));
  const external='target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"';
  const online=articleAPI&&!offlineFile;
  let pending=false,info='',retryAt=0;
  function valid(item){
    if(!item||!['issue','published','file','title'].every(k=>typeof item[k]==='string'))return false;
    const {issue,published,file,title}=item;
    return /^20\d{5}$/.test(issue)&&/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(published)&&
      issue.startsWith(published.slice(0,4))&&/^\d{8}_\d{1,12}\.html$/.test(file)&&
      file.startsWith(published.slice(0,10).replace(/-/g,''))&&/^[^<>&\x00-\x1f]{1,80}$/.test(title)&&
      Date.parse(published.replace(' ','T')+'+08:00')<=Date.now()+300000;
  }
  function add(item){
    const i=links.findIndex(p=>p.issue===item.issue);
    if(i!==-1)links.splice(i,1);
    links.unshift(item);
    links.sort((a,b)=>b.issue.localeCompare(a.issue));
    if(links.length>30)links.length=30;
  }
  try{
    const cached=JSON.parse(localStorage.getItem(storage)||'[]');
    if(Array.isArray(cached))cached.slice(0,30).filter(valid).forEach(add);
  }catch{}
  function view(){
    const [first,...others]=links;
    const label=p=>`第 ${p.issue} 期`;
    return `<section class="hdPage">
      <div class="top row"><div><h1>邯郸道 · 太湖解释</h1><p class="muted">彩吧网 · 福彩 3D　按北京时间排列</p></div>
        ${online?`<button class="btn" onclick="handan.check(true)" ${pending?'disabled':''}>${icon('sync')}${pending?'检查中…':'检查更新'}</button>`:''}</div>
      <a class="hdLead" href="${column+first.file}" ${external}>
        <div><div class="hdDate"><b>${label(first)}</b>${first.published.slice(0,16)}</div>
        <h2>${first.title}</h2></div><strong>阅读原文 ↗</strong></a>
      <div class="hdHint" role="status">${pending?'正在核对彩吧网的最新原文…':info||'点击标题，在新窗口打开彩吧网原文。'}</div>
      <div class="card"><div class="row"><h2>往期解析</h2><a href="${column}" ${external}>彩吧网栏目 ↗</a></div>
        ${others.map(p=>`<a class="hdItem" href="${column+p.file}" ${external}>
          <b>${label(p)}</b><strong>${p.title}</strong><time>${p.published.slice(0,10)}</time><span aria-hidden="true">↗</span></a>`).join('')}
      </div></section>`;
  }
  function paint(){if(location.hash==='#handan')$('main').innerHTML=view()}
  async function check(manual=false){
    if(!online||pending||document.hidden&&!manual)return;
    const now=new Date(Date.now()+8*3600000).toISOString();
    if(!manual&&(now.slice(11,16)<'00:35'||links[0].published.slice(0,10)>=now.slice(0,10)||Date.now()<retryAt))return;
    pending=true;paint();
    retryAt=Date.now()+60*60*1000;
    try{
      const article=await readJSON(articleAPI);
      if(!valid(article)||article.issue<links[0].issue)throw Error('Invalid article');
      const fresh=article.issue>links[0].issue;
      add(article);
      try{localStorage.setItem(storage,JSON.stringify(links))}catch{}
      info=fresh?'已收录新一期原文。':'已核对彩吧网，暂未发现更新的解析。';
    }catch(e){
      if(e.status===402)retryAt=Date.parse(now.slice(0,10)+'T00:35:00+08:00')+86400000;
      info='暂时无法检查更新。已保存的链接仍可打开，也可以到彩吧网栏目查看。';
    }finally{pending=false;paint()}
  }
  return {view,check};
})();
let lastPage=0,snapshot=false,opening=false,loadError='';
function render(){
  ink.release();
  page=bookRoute()?11:Math.max(0,keys.indexOf(location.hash.slice(1)));
  $('nav').innerHTML=[0,14,11,4,13,12,7,6,5,1,2,3].map(i=>`<button class="${i===page||i===5&&[8,9,10].includes(page)?'on':''}" onclick="go(${i})">${pages[i]}</button>`).join('');
  if(page===13){riddles.open();return}
  if(page===12){$('main').innerHTML=handan.view();handan.check();return}
  if(page===11){
    $('main').innerHTML=`<div class="row top adapt"><div><h1>算账</h1><p class="muted">开奖后按期自动核对。账目仅保存在当前浏览器。</p></div>
      <button class="btn" onclick="go(${lastPage})">返回${pages[lastPage]}</button></div>`+cashbook.view(data);
    return;
  }
  lastPage=page;
  if(!data.length){
    $('main').innerHTML=`<p class="top" role="status">${loadError||'正在读取开奖数据…'}</p>`;
    return;
  }
  const date=data[0][1],range=`${data[count-1][1]} 至 ${date}　·　共 ${count} 期`;
  const subtitles=[range,'按参考期计算下一期的筛选条件，可自由叠加或排除。',range,'已保存 '+data.length+' 期　·　截至 '+date,'按期号找数字、画红线，也可以点选终点查看凑 9 算式。'];
  subtitles.push('沿五条斜线排除补数，按百位、十位、个位、和尾和跨度筛选。');
  subtitles.push('每期固定 5 组，百、十、个位按顺序全部相同才算命中。');
  subtitles.push('10 条公开公式，各测两种用法。每期固定取 5 组，按顺序全中才计分。');
  subtitles.push('对照手写表与第 2026315–2026343 期的开奖数据。只列出与取数或标线规则有分歧的记录。');
  subtitles.push('把斜向凑 9、三期均值和右侧八区合在一起，再按近 15 期位置频次排序。');
  subtitles.push('两种方法每期各选 5 组。百、十、个位与实开顺序完全一致才算命中。');
  subtitles[14]='截至第 '+data[0][0]+' 期 · 随开奖滚动核对';
  if([0,5,7,14].includes(page))comparison.start();
  if(snapshot)subtitles[page]='本地数据截至第 '+data[0][0]+' 期　·　'+subtitles[page];
  $('main').innerHTML=`<div class="row top"><div><h1>${pages[page]}</h1><p class="muted">${subtitles[page]}</p></div>
  <div class="tools">${page===0||page===2?`<select aria-label="统计区间" onchange="count=+this.value;render()">${opts([7,15,30,50,100,200].filter(n=>n+15<=data.length).map(n=>[n,'近 '+n+' 期']),count)}</select>`:''}
  ${page===1?`<button class="btn" onclick="mode=[1,0,0];ref=0;limit=30;render()">重置规则</button>`:''}
  ${page===3?`<button class="btn" onclick="download(data,'福彩3D开奖',['期号','日期','号码'])">${icon('down')}导出全部</button>`:''}
  ${page===4?`<button class="btn" onclick="${ledger.state.open?'ledger.top()':'ledger.toggle(true)'}">${icon('list')}${ledger.state.open?'查看右侧小表':'展开右侧小表'}</button>`+'<button class="btn" onclick="go(5)">斜向排除</button>'+boardControls():''}
  ${page===5?'<button class="btn" onclick="ledger.enter()">凑 9 小表</button><button class="btn" onclick="go(4)">自由连线</button>':''}
  ${[0,4,5,7,8].includes(page)?'<button class="btn mxGo" onclick="go(9)">自动合成</button>':''}
  ${[7,8,9].includes(page)?'<button class="btn" onclick="combine.drawing()">打开原红线表</button>':''}
  ${page===4||page===5||page===9?'<button class="btn" onclick="go(8)">分歧核对</button>':''}
  ${page===8?'<button class="btn" onclick="ledger.enter()">回到凑 9 小表</button><button class="btn" onclick="ledger.csv()">导出分歧</button>':''}
  ${page===10?'<button class="btn" onclick="ledger.enter()">回到右图</button>':''}
  ${page===5?'<button class="btn" onclick="go(10)">七格＋三向回测</button>':''}
  ${offlineFile?'':`<button class="btn primary" onclick="syncDraws()" ${busy?'disabled':''}>${icon('sync')}${busy?'同步中…':'同步开奖'}</button>`}</div></div><div id="drawNotice">${drawNotice()}</div>`+
    (page===14?comparison.view():[home,lab,test,historyPage,diagonal,prediction,study,methodsPage,ledger.audit,combine.show,pairTest.view][page]());
  if(page===9)combine.mount();
  if(page===0)draw();
  if(page===4){trialEditor.refresh();linkPath();focusCell();ink.mount();ledger.mount()}
  if(page===5){linkPath();focusCell()}
}
let live=null,plans=[],polling=false,disconnected=false;
const localTime=t=>t?t.slice(5,16).replace('T',' '):'—';
const pendingPlan=()=>plans.find(p=>p.basis===data[0][0]&&!p.win);
// Never overwrite the recorded five numbers used to check a draw.
function currentSimulation(){
  const saved=pendingPlan();
  if(!saved)return null;
  const plan=planForNext();
  const revised=saved.method==='diagonal-mean3-freq15-v1';
  return {...plan,issue:saved.issue,basis:saved.basis,previous:revised?saved.picks:null};
}
const settledPlans=()=>plans.filter(p=>p.win);
async function readJSON(route){
  const r=await fetch(route,{cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(r.status===401&&!publicDraws.length)location.replace('/login');
  const body=await r.json().catch(()=>null);
  if(!r.ok||!body||body.code===402)throw Object.assign(Error(route),{status:body?.code===402?402:r.status});
  return body;
}
async function loadState(){
  const {draws,plans:records,...status}=await readJSON('/state');
  if(!Array.isArray(draws)||!draws.length||!Array.isArray(records))throw Error('Invalid draw response');
  const best=drawFeed.cached(draws);
  if(data.length&&data[0][0]>best[0][0])return false;
  if(best!==draws){
    const changed=!snapshot||best[0][0]!==data[0]?.[0];
    if(changed)installSnapshot(best);
    return changed;
  }
  const different=JSON.stringify(data)!==JSON.stringify(draws);
  const changed=snapshot||different;
  snapshot=false;
  drawFeed.persist(draws);
  if(different){
    const pinned=data[boardState.end]?.[0];
    if(pinned)boardState.end=draws.findIndex(r=>r[0]===pinned);
    else boardState.match=null;
    if(data[0]?.[0]!==draws[0][0])finalSheet.follow();
    data=draws;ref=0;
  }
  live=status;plans=records;disconnected=false;bookSeed=false;
  if(changed&&!bookRoute())comparison.start();
  if(bookRoute())cashbook.refresh(data,true);
  return changed;
}
function drawNotice(){
  if(!data.length||![0,5,7,14].includes(page))return '';
  const old=drawFeed.stale();
  if(!old&&!snapshot&&!disconnected)return '';
  const msg=old?'尚未取得新开奖，以下是上次试算，联网后会自动补查。':
    (snapshot?'按已核对的公开开奖在本机计算。':'暂时无法连接，已保留上次记录。');
  return `<div class="cmpNotice" role="status">开奖截至 ${data[0][0]} 期 · ${msg}</div>`;
}
function updateSyncBar(){
  if($('drawNotice'))$('drawNotice').innerHTML=drawNotice();
  if($('syncBar'))$('syncBar').innerHTML=syncBar();
}
let nextStatusPoll=0;
async function pollState(){
  if(location.hash==='#riddles')return riddles.check();
  if(location.hash==='#handan')return handan.check();
  if(bookRoute())cashbook.refresh(data);
  if(document.hidden||opening||!data.length||busy||polling)return;
  if(!bookRoute()&&(!offlineFile||reportFile)){
    if(drawFeed.stale()||snapshot)updateSyncBar();
    drawFeed.check();
    if(reportFile)return;
    if(snapshot&&!drawFeed.stale()&&Date.now()>=nextStatusPoll){
      nextStatusPoll=Date.now()+300000;
      polling=true;
      try{if(await loadState())render()}
      catch(e){backoff(e)}
      finally{polling=false;updateSyncBar()}
      return;
    }
  }
  if(offlineFile||Date.now()<nextStatusPoll)return;
  const due=Date.parse(live?.nextCheck);
  if(Number.isFinite(due)&&due>Date.now())return;
  nextStatusPoll=Date.now()+300000;
  polling=true;
  try{
    const status=await readJSON('/status');
    if(busy)return;
    disconnected=false;
    if(snapshot||!live||status.revision!==live.revision||status.latest!==live.latest||status.attempt!==live.attempt){
      const prior=data[0]?.[0];
      const changed=await loadState();
      if(bookRoute())return;
      if(changed){
        render();
        if(prior)toast('已同步第 '+data[0][0]+' 期，核对结果已更新');
      }else if(page===0&&$('planHistory')){
        $('planHistory').innerHTML=planHistory();
      }
    }else live=status;
  }catch(e){disconnected=true;backoff(e);drawFeed.check()}
  finally{polling=false;updateSyncBar()}
}
async function syncDraws(){
  if(busy||bookRoute()||offlineFile)return;
  busy=true;render();
  try{
    const prev=data.length;
    const r=await fetch('/sync',{method:'POST'});
    if(!r.ok&&r.status!==503)throw Error();
    await loadState();
    if(page===0)finalSheet.follow();
    if(!r.ok)throw Error();
    if(bookRoute())return;
    const diff=data.length-prev;
    toast(diff?'新增 '+diff+' 期开奖':'已核对数据源，截至第 '+data[0][0]+' 期');
  }catch{
    const before=data[0]?.[0];await drawFeed.check(true);
    if(!bookRoute())toast(before===data[0]?.[0]?'同步暂不可用，已保留上次记录。':'已补至第 '+data[0][0]+' 期');
  }
  finally{busy=false;if(!bookRoute())render()}
}
let planWindow=1;
function planForNext(i=0){
  const grid=[];
  for(let j=i;j<i+11;j++)grid[j]=cells(data[j][2],data[j+1][2]);
  const {pool,lines,picks:unfiltered}=scanSheet(i,grid,{origins:baseCells,zero:0});
  const source=data.slice(i,i+3).map(r=>r[2]);
  const mean=String(Math.floor(source.reduce((a,v)=>a+Number(v),0)/3)).padStart(3,'0');
  const filtered=pool.filter(s=>[...mean].some(d=>s.includes(d)));
  const picks=ranked(i,filtered);
  for(const s of unfiltered){
    if(picks.length===5)break;
    if(!picks.includes(s))picks.push(s);
  }
  return {source,mean,picks,lines,size:pool.length,remaining:filtered.length,filtered,unfiltered};
}
function upcomingIssue(){
  const [id,day]=data[0];
  return pendingPlan()?.issue||(day.endsWith('12-31')?String(+id.slice(0,4)+1)+'001':String(+id+1));
}
function nextForecastPanel(){
  const [id,,code]=data[0],best=comparison.next(),saved=pendingPlan();
  const head=`<section id="nextForecast" class="card" aria-label="下一期预测">
    <div class="row adapt">${title('lab','下一期预测 · 第 '+upcomingIssue()+' 期')}<span class="tag">依据第 ${id} 期 · ${code}</span></div>`;
  if(best?.error)return head+'<p class="note">排名暂不可用，<button class="link" onclick="comparison.start(true)">重新核对</button></p></section>';
  if(!best)return head+'<p class="note" role="status">正在核对最近 600 期的历史排名…</p></section>';
  const {picks,hits,tied,size}=best;
  const same=saved&&saved.issue===best.issue&&saved.picks.join()===picks.join();
  const note=!picks.length?'当前方法还缺本期字谜，题面同步后自动试算。':
    same?'这 5 组与本期存档一致，开奖后自动核对。':
    saved?'查看开奖前存档，开奖后按原存档核对。':'根据已同步的开奖记录试算。';
  return head+`<div class="ndRow">
    <div class="ndName"><h3>${best.name}</h3><small>近 600 期命中 ${hits} 期 · <b>${(100*hits/600).toFixed(2)}%</b></small></div>
    ${picks.length?`<div class="forecastChips">${picks.map(s=>`<strong>${s}</strong>`).join('')}</div>`:'<span class="muted">等待本期题面</span>'}
    </div><div class="ndRank"><span>${size} 种方法中${tied>1?'并列':''}第 1　·　第 ${best.from}–${best.through} 期</span>
    <button class="link" onclick="comparison.showRecent()">查看近 600 期排名 ${icon('arrow')}</button></div>
    <p class="note">${tied>1?'并列时按对比页的固定顺序取第一种。':''}${size<32?'字谜样本尚未齐全，补齐后自动重排。':''}每次开奖后按近 600 期直选命中率重排。历史命中率不代表下期概率。</p>
    ${saved&&!same?`<details><summary>${note}</summary><p class="note">开奖前原存档　${saved.picks.join(' · ')}</p></details>`:`<small class="ndSaved">${note}</small>`}
  </section>`;
}
function planCard(){
  if(methodInput!==data)prepareMethods();
  const plan=currentSimulation();
  if(snapshot)return `<section class="card primaryPlan">${title('list','本地开奖记录')}<p>共 ${data.length} 期，最近一期为 ${data[0][0]}。可以继续查看原表、手动补数和回测。</p><div class="row footrow" id="planScore">${scoreLine()}</div></section>`;
  if(!plan)return `<section class="card primaryPlan">${title('sync','等待开奖结果')}<p>数据已更新至第 ${data[0][0]} 期。同步到最新开奖结果后，系统会自动生成并保存下一期 5 组号码。</p><div class="row footrow" id="planScore">${scoreLine()}</div></section>`;
  const {mean,picks,size,remaining,issue}=plan;
  return `<section class="card primaryPlan"><div class="row">${title('lab','第 '+issue+' 期模拟选号')}<span class="tag">${plan.previous?'右上七格 · 重算':'已存档 · 待开奖'}</span></div>
    <h3>斜向凑9 ＋ 三期均值 ＋ 近 15 期频次</h3>
    <div class="forecastChips">${picks.map(p=>`<strong>${p}</strong>`).join('')}</div>
    <div class="forecastMeta"><span>凑9保留 <b>${size} 组</b></span><span>均值 <b>${mean}</b></span><span>含其中任一数字 <b>${remaining} 组</b></span><button class="link" onclick="document.getElementById('planInfo').scrollIntoView({behavior:'smooth'})">排名与计算过程 ${icon('arrow')}</button></div>
    ${plan.previous?`<p class="note">本期仍按原存档核对 <b>${plan.previous.join(' · ')}</b>。从下次生成起，按右上七格存档。</p>`:''}
    <div class="row footrow" id="planScore">${scoreLine()}</div></section>`;
}
function openChecks(){
  planWindow=1;
  $('planHistory').innerHTML=planHistory();
  $('planHistory').scrollIntoView({behavior:'smooth',block:'start'});
}
function syncBar(){
  if(snapshot)return `<div class="flex"><span class="iconbox">${icon('list')}</span><div><b>截至第 ${data[0][0]} 期</b><small>${offlineFile?'离线版只显示本地记录。':'开奖同步暂不可用，当前使用本地记录。'}</small></div></div>`;
  const done=settledPlans(),last=done.at(-1),pending=pendingPlan();
  const checking=busy||live.checking,warning=disconnected||live.error;
  const msg=disconnected?'暂时无法连接服务':
    checking?'正在核对开奖数据…':live.error?'同步失败，已保留上次数据':
    '每日 '+live.daily+' 自动同步';
  const details=disconnected?'恢复连接后自动刷新':
    (live.checked?'上次同步 '+localTime(live.checked)+'　':'')+(live.error?'重试 ':'下次 ')+localTime(live.nextCheck)+'（北京时间）';
  const result=last?`第 ${last.issue} 期　开奖 <b>${last.win}</b>　<span class="${last.hit?'tag':'muted'}">${last.hit?'直选命中':'未命中'}</span>`:
    pending?`第 ${pending.issue} 期等待核对`:'等待数据源更新';
  return `<div class="flex"><span class="iconbox ${warning?'offline':''}">${icon('sync')}</span><div><b>${msg}</b><small>${details}</small></div></div>
    <div class="checkSummary"><div>${result}</div><small>${done.length?'累计核对 '+done.length+' 期，命中 '+done.filter(p=>p.hit).length+' 期':pending?'已于 '+localTime(pending.savedAt)+' 保存 5 组':'暂未生成新号码'}</small></div>
    <button class="link" onclick="openChecks()">核对记录 ${icon('arrow')}</button>`;
}
function scoreLine(){
  if(!methodData)return methodError?'暂时无法加载回测数据':'正在核对回测记录…';
  return [[1735,2985],[0,2985]].map(([a,b])=>{
    const list=methodData.slice(a,b),h=list.filter(r=>r.hits[17]).length;
    return `<span>${b-a} 期回测 <b>${(100*h/list.length).toFixed(2)}%</b>（${h} 次）</span>`
  }).join('')+`<button class="link" onclick="methodSet=1;methodIndex=17;methodOnly=1;go(7)">对比公式 ${icon('arrow')}</button>`
}
function planHistory(){
  const header=`<div class="row adapt">${title('list','默认方案 · 逐期验证')}${tabs(['最近 10 期','新增开奖','所有命中'],planWindow,'planWindow')}</div>`;
  if(snapshot&&planWindow===1)return header+'<p class="note">本地记录仅包含公开开奖数据。可切换到“最近 10 期”查看历史回测。</p>';
  if(planWindow===1){
    const done=settledPlans(),hits=done.filter(p=>p.hit).length;
    const byIssue=new Map(plans.map(p=>[p.issue,p]));
    const pending=pendingPlan();
    const rows=data.filter(r=>r[0]>'2026343').map(([issue,date,win])=>byIssue.get(issue)||{issue,date,win});
    if(pending)rows.unshift(pending);
    const skipped=rows.filter(p=>!p.picks).length;
    return header+`<div class="recordSummary">已核对 <b>${done.length} 期</b>　命中 <b>${hits} 期</b>　命中率 <b>${done.length?(100*hits/done.length).toFixed(2)+'%':'—'}</b></div>
      <p class="note">仅统计开奖前已存档的 5 组。百、十、个位按顺序全部相同才算命中。${skipped?'另有 '+skipped+' 期未提前存档，不计入统计。':''}所有时间均为北京时间。</p>
      ${rows.length?`<div class="scroll checkList tracked"><table><thead><tr><th>期号</th><th>存档时间</th><th>开奖前保存的 5 组</th><th>开奖日期</th><th>实际开奖</th><th>核对结果</th></tr></thead><tbody>
      ${rows.map(p=>`<tr><td>${p.issue}</td><td class="muted">${p.savedAt?p.savedAt.slice(0,16).replace('T',' '):'—'}</td><td>${p.picks?p.picks.map(s=>`<b class="chip ${s===p.win?'correct':''}">${s}</b>`).join(''):'—'}</td><td class="muted">${p.date||'—'}</td><td class="mini">${p.win||'—'}</td><td>${!p.picks?'<small>未存档</small>':!p.win?'<span class="pending">待开奖</span>':p.hit?'<span class="tag">直选命中</span>':'<small>未命中</small>'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note panel">更新到最新一期后会自动保存下期号码。</p>'}`;
  }
  if(!methodData)return header+(methodError?'回测加载失败，请刷新后重试。':'正在逐期核对…');
  const all=methodData.slice(0,2985).reverse();
  const rows=planWindow===0?all.slice(0,10):all.filter(r=>r.hits[17]);
  return header+`<p class="note" style="margin-top:10px">以下为截至第 2026343 期的历史回测。之后的存档及核对结果请看“新增开奖”。历史命中率不代表未来中奖概率。</p>
    ${rows.length?`<div class="scroll checkList"><table><thead><tr><th>期号</th><th>开奖日期</th><th>按此前数据模拟的 5 组</th><th>实际开奖</th><th>结果</th></tr></thead><tbody>
    ${rows.map(r=>`<tr><td>${r.issue}</td><td class="muted">${r.date}</td><td>${r.picks[17].map(s=>`<b class="chip ${s===r.win?'correct':''}">${s}</b>`).join('')}</td><td class="mini">${r.win}</td><td>${r.hits[17]?'<span class="tag">全中</span>':'<small>未中</small>'}</td></tr>`).join('')}</tbody></table></div>`:''}`;
}
function planDetails(){
  const plan=currentSimulation();
  if(!plan)return '';
  const {source,mean,lines,size,remaining}=plan;
  const bins=[1,2,3].map(pos=>freq(data.slice(0,15),pos));
  const scores=plan.picks.map(code=>digits(code).map((d,k)=>bins[k][d]));
  return `<section class="card planTable" id="planInfo"><div class="row adapt">${title('trend','第 '+plan.issue+' 期 · 默认方案排名')}<button class="link" onclick="go(5)">查看斜线图 ${icon('arrow')}</button></div>
    <div class="auScroll"><table aria-label="默认方案五组频次排名"><thead><tr><th>顺序</th><th>模拟号</th><th>百位次数</th><th>十位次数</th><th>个位次数</th><th>频次合计</th><th>和值</th><th>跨度</th></tr></thead>
    <tbody>${plan.picks.map((code,i)=>`<tr><td>${i+1}</td><td><b class="chip">${code}</b></td>${scores[i].map(v=>`<td>${v}</td>`).join('')}<td><b>${sum(scores[i])}</b></td><td>${sum(code)}</td><td>${span(code)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">第 ${data[14][0]}–${plan.basis} 期逐位统计。${new Set(scores.map(sum)).size===1?'这 5 组频次合计相同，按号码从小到大列出。':''}频次仅用于排序，无法确定哪组更可能开出。</p>
    <div class="pick-stat"><div><small>① 斜向凑9</small><b>${size} 组</b></div><div><small>② 三期均值 ${mean}</small><b>${remaining} 组</b></div><div><small>③ 同位置频次排名</small><b>前 5 组</b></div></div>
    <p class="note">${rightRule}五条斜线排除${lines.map((l,k)=>fields[k]+' '+l.cut.join('、')).join('，')}。</p>
    <p class="note">（${source.slice().reverse().join(' + ')}）÷ 3，向下取整得到 <b>${mean}</b>。保留至少含其中一个数字的号码。按此前 15 期同位置频次之和排序，同分取小号。图表区间不影响此规则。</p></section>`;
}

function home(){
  const [id,day,s]=data[0],rows=data.slice(0,count),f=freq(rows,position),max=Math.max(...f),hot=f.flatMap((v,i)=>v===max?[i]:[]);
  const waves=Array.from({length:32},(_,i)=>`<path d="M ${70+i*6} 320 Q ${260+i*7} ${20-i*3} 510 ${20+i*6}"/>`).join('');
  const n=rows.filter(r=>sum(r[2])===9).length;
  return `<div id="comparisonLink">${comparison.teaser()}</div>`+finalSheet.view()+`<div class="grid"><section class="card latest">
  <svg class="etch" viewBox="0 0 440 270" preserveAspectRatio="none" fill="none" stroke="#9efbe0" stroke-width=".8" opacity=".24">${waves}</svg>
  <div class="row"><h2>${snapshot?'本地最近开奖':'最新开奖'}</h2><small>${day}</small></div>
  <div><small>第 ${id} 期</small><div class="nums">${[...s].map(d=>`<span class="ball">${d}</span>`).join('')}</div></div>
  <div class="stats">${[['和值',sum(s)],['跨度',span(s)],['形态',shape(s)]].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div></section>
  ${planCard()}</div>
  <section id="syncBar" class="card" aria-live="polite">${syncBar()}</section>
  <section class="card planTable" id="planHistory">${planHistory()}</section>
  <div class="grid"><section class="card"><div class="row adapt">${title('bars','数字频次')}${tabs(['全部','百位','十位','个位'],position,'position')}</div>
  <div class="bars">${f.map((v,i)=>`<div class="col ${v===max?'high':''}" title="数字 ${i} 出现 ${v} 次">${v}<div class="bar" style="height:${64*v/max}%"></div><span>${i}</span></div>`).join('')}</div>
  <div class="caption">${icon('info')}<span>近 ${count} 期${['','百位','十位','个位'][position]}数字 <b>${hot.join('、')}</b> 出现最多${hot.length>1?'，各':'，共'} <b>${max}</b> 次</span></div>
  <p class="note" style="margin-top:8px">近 ${count} 期和值 9 出现 ${n} 次</p></section>
  <section class="card trend"><div class="row">${title('trend','开奖走势')}${tabs(['和值','跨度'],metric,'metric')}</div>
  <div class="plot" id="plot"></div><div class="row adapt"><div class="caption"><i class="legend"></i>${metric?'平均跨度':'和值 9 参考线'}</div>
  <div class="caption">均值 <b>${(rows.reduce((a,r)=>a+(metric?span:sum)(r[2]),0)/count).toFixed(1)}</b>　最高 <b>${Math.max(...rows.map(r=>(metric?span:sum)(r[2])))}</b>　最低 <b>${Math.min(...rows.map(r=>(metric?span:sum)(r[2])))}</b></div></div></section></div>
  ${planDetails()}
  <section class="card panel"><div class="row">${title('list','近期开奖')}<button class="link" onclick="go(3)">全部记录 ${icon('arrow')}</button></div>${drawTable(rows.slice(0,5))}</section>`
}
function draw(){
  const el=$('plot');if(!el)return;
  const w=el.clientWidth,h=w<10?180:innerWidth<=800?180:200,top=23,bottom=h-29;
  const rows=data.slice(0,count).reverse(),values=rows.map(r=>(metric?span:sum)(r[2]));
  const topVal=metric?9:Math.max(18,Math.ceil(Math.max(...values)/6)*6);
  const x=i=>29+(w-49)*i/(count-1),y=v=>bottom-v/topVal*(bottom-top);
  const level=metric?values.reduce((a,b)=>a+b,0)/count:9;
  const pts=values.map((v,i)=>x(i)+','+y(v)).join(' ');
  let marks='',step=metric?3:6;
  for(let v=0;v<=topVal;v+=step)marks+=`<text x="14" y="${y(v)+4}">${v}</text><path d="M29 ${y(v)}H${w-20}" stroke="#e6eeeb" stroke-dasharray="4 4"/>`;
  const stride=Math.ceil((count-1)/Math.max(1,Math.floor((w-49)/40)));
  el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" font-size="12" font-family="Arial" fill="#7b908d" text-anchor="middle" role="img" aria-label="按期号末三位显示的${metric?'跨度':'和值'}走势">
  <defs><linearGradient id="wash" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="#21b893" stop-opacity=".24"/><stop offset="100%" stop-color="#21b893" stop-opacity=".01"/></linearGradient></defs>
  ${marks}<polygon points="29,${bottom} ${pts} ${w-20},${bottom}" fill="url(#wash)"/>
  <path d="M29 ${y(level)}H${w-20}" stroke="#dc9a35" stroke-width="1.4" stroke-dasharray="5 4"/>
  <polyline fill="none" stroke="#009477" stroke-linejoin="round" stroke-width="2.4" points="${pts}"/>
  ${values.map((v,i)=>`${(count-1-i)%stride===0?`<text x="${x(i)}" y="${h-7}">${rows[i][0].slice(-3)}</text>`:''}
  ${count<=30&&w/count>20?`<text x="${x(i)}" y="${y(v)-10}" fill="#23574f" font-weight="600">${v}</text>`:''}
  ${count<=50?`<circle cx="${x(i)}" cy="${y(v)}" r="${count<31?4:2}" fill="white" stroke="${!metric&&v===9?'#d69028':'#009477'}" stroke-width="2.1"/>`:''}`).join('')}</svg><div class="tip" hidden></div>`;
  const tip=el.lastElementChild;
  el.onpointermove=e=>{
    let i=Math.max(0,Math.min(count-1,Math.round((e.clientX-el.getBoundingClientRect().left-29)/(w-49)*(count-1))));
    tip.textContent=rows[i][0]+' 期 · '+rows[i][2]+' · '+(metric?'跨度 ':'和值 ')+values[i];
    tip.hidden=false;tip.style.left=Math.min(w-105,Math.max(105,x(i)))+'px';
    tip.style.top=(y(values[i])<70?bottom-34:6)+'px';
  };
  el.onpointerleave=()=>tip.hidden=true;
}
function drawTable(rows){
  return `<div class="scroll"><table><thead><tr>${['期号','开奖日期','开奖号码','和值','跨度','形态','互补码','边距数','操作'].map(n=>`<th>${n}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(r=>{const [id,d,s]=r;
    return `<tr><td>${id}</td><td class="muted">${d}</td><td class="mini">${s}</td><td>${sum(s)===9?'<span class="tag">9</span>':sum(s)}</td><td>${span(s)}</td><td>${shape(s)}</td><td>${comp(s)}</td><td>${margin(s)}</td><td><button style="margin:auto" class="link" onclick="ref=${data.indexOf(r)};limit=30;go(1)">试算</button></td></tr>`}).join('')}</tbody></table></div>`;
}
function historyPage(){
  return `<section class="card"><div class="row adapt">${title('list','开奖明细')}<input type="search" placeholder="期号、日期或号码" aria-label="查询开奖" maxlength="10" value="${query}" oninput="query=this.value.replace(/[^0-9-]/g,'');this.value=query;$('results').innerHTML=results()"></div><div id="results">${results()}</div></section>`;
}
let resultLimit=100;
function results(){
  const rows=data.filter(r=>r.some(v=>v.includes(query)));
  return rows.length?drawTable(rows.slice(0,resultLimit))+(rows.length>resultLimit?`<button class="link panel" onclick="resultLimit+=100;$('results').innerHTML=results()">加载更多（${resultLimit} / ${rows.length}）</button>`:''):'<p class="panel muted">未找到记录，请换个期号或号码。</p>'
}
function download(rows,name,fields){
  const csv=[fields,...rows].map(r=>r.join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function summary(){return mode.map((v,i)=>v?modeNames[i][v]:'').filter(Boolean).join(' ＋ ')||'无限制'}
function chips(pool){return pool.map(s=>`<span class="chip">${s}</span>`).join('')}
function lab(){
  const [id,date,s]=data[ref],c=comp(s),b=margin(s),pool=numbers.filter(filterFor(s)),picks=ranked(ref,pool);
  const cards=[
    ['pair','互补数凑9',c,digits(s).map(d=>'9 − '+d+' = '+(9-d)).join('　'),'按百、十、个位比较。选择排除时，任一位置与互补码相同就剔除。'],
    ['span','首尾边距凑9',b,`跨度 ${Math.max(...s)} − ${Math.min(...s)} = ${span(s)}，边距 9 − ${span(s)} = ${b}`,'按最大数减最小数计算跨度。边距数出现在任一位置都算符合。'],
    ['sum','和值 9','55 种','009、126、234 等三位数的和为 9。','和数选 9 命中时每注奖金 19 元。9 的倍数另含和值为 0、18、27 的号码。']
  ];
  return `<section class="card"><div class="row adapt"><div class="flex"><h2>参考期</h2><select aria-label="参考期" onchange="ref=+this.value;limit=30;render()">${opts(data.map(([id,d],i)=>[i,id+' · '+d]),ref)}</select><strong class="mini">${s}</strong></div>
    <div class="pairs">${['0 + 9','1 + 8','2 + 7','3 + 6','4 + 5'].map(v=>`<b>${v}</b>`).join('')}</div></div></section>
    <div class="spread panel">${cards.map(([i,t,v,d,n],j)=>`<section class="card">${title(i,t)}<b class="big">${v}</b><div>${d}</div><div class="note">${n}</div><select aria-label="${t}" onchange="mode[${j}]=+this.value;limit=30;render()">${opts(modeNames[j].map((s,k)=>[k,s]),mode[j])}</select></section>`).join('')}</div>
    <section class="card panel"><div class="row adapt">${title('trend','下期模拟选号')}<button class="link" onclick="which=1;go(2)">回测这组规则 ${icon('arrow')}</button></div>
    <p class="note" style="margin-top:9px">${summary()}　·　符合条件 <b class="teal">${pool.length} / 1000</b> 个，理论覆盖率 ${percent(pool.length/1000)}</p>
    ${pool.length?`<div class="pool">${chips(picks)}</div><p class="note" style="margin-top:12px">从符合条件的号码中，按截至第 ${id} 期的近 ${Math.min(data.length-ref,15)} 期同位置频次之和取前 ${picks.length} 个，同分时小号优先。每个具体号码的理论概率仍是 0.1%。</p>`:'<p class="panel">没有同时满足条件的号码，试试把其中一项改为不限。</p>'}
    ${ref?`<p class="panel">下一期 ${data[ref-1][0]} 实开 <b class="mini">${data[ref-1][2]}</b>　${pool.includes(data[ref-1][2])?'符合筛选':'未通过筛选'}，${picks.includes(data[ref-1][2])?'模拟命中':'模拟未中'}。</p>`:''}
    </section>
    ${pool.length?`<section class="card panel"><div class="row adapt"><h2>符合规则的号码</h2><button class="btn" onclick="download(numbers.filter(filterFor(data[ref][2])).map(s=>[s]),'筛选号码${id}',['号码'])">${icon('down')}导出 ${pool.length} 个</button></div><div class="pool">${chips(pool.slice(0,limit))}</div>
    ${pool.length>limit?`<button class="link panel" onclick="limit+=100;render()">显示更多（${limit} / ${pool.length}）</button>`:''}</section>`:''}
    <details><summary>和数选 9 和直选 009 有什么区别？</summary><p>和数选 9 时，开奖为 009、090、900 或其他和值为 9 的号码均命中，共 55 个有序结果，概率 5.5%。直选 009 只在开奖号码为 009 时命中。以上为不同玩法，不能把 55 个号码都视为一注直选。</p></details>`
}
const tests=['组合筛选','模拟前 5 码','逐位互补全中','至少一位对应互补','任一位含边距数','和值等于 9','9 的倍数（含 000）','任意两位相加为 9'];
function backtest(){
  return data.slice(0,count).map(([id,date,s],i)=>{
    const prev=data[i+1][2],c=comp(prev),b=margin(prev);
    const pool=numbers.filter(filterFor(prev)),picks=ranked(i+1,pool);
    const checks=[
      [pool.includes(s),pool.length,pool.length+' 个号码'],
      [picks.includes(s),picks.length,picks.join(' · ')||'无候选'],
      [c===s,1,c],[match(s,c),271,c],[s.includes(b),271,b],
      [sum(s)===9,55,'和值 9'],[+s%9===0,112,'9 的倍数'],[filterFor(prev,[0,0,3])(s),270,'两位和为 9']
    ];
    return {id,date,s,prev,checks};
  })
}
function test(){
  const results=backtest();
  return `<section class="card"><div class="row adapt">${title('bars','规则表现')}<button class="link" onclick="go(1)">修改组合规则 ${icon('arrow')}</button></div>
  <p class="note" style="margin-top:10px">当前组合：${summary()}。逐期使用前一期推算，再与当期真实开奖比较。</p>
  <div class="scroll"><table><thead><tr><th>规则</th><th>符合期数</th><th>实际比例</th><th>随机基准</th><th>差值（百分点）</th><th>明细</th></tr></thead><tbody>
  ${tests.map((t,k)=>{
    let hit=results.filter(r=>r.checks[k][0]).length,base=results.reduce((a,r)=>a+r.checks[k][1],0)/(1000*count),diff=100*(hit/count-base);
    return `<tr ${which===k?'style="background:#f0faf6"':''}><td>${t}</td><td>${hit} / ${count}</td><td><b>${percent(hit/count)}</b></td><td>${percent(base)}</td><td>${diff>0?'+':''}${diff.toFixed(1)}</td><td><button class="link" style="margin:auto" onclick="which=${k};render();$('detail').scrollIntoView({behavior:'smooth'})">${which===k?'已选':'查看'}</button></td></tr>`
  }).join('')}</tbody></table></div>
  <div class="sep"></div>
  <p class="note">随机基准按每期符合规则的有序号码数 ÷ 1000 再取平均。符合筛选只说明开奖号码落入范围。模拟前 5 码按此前 15 期百、十、个位各自频次之和排序，同分取小号，最多取 5 个，按顺序完全一致才算命中。小样本波动大，反复调整规则会放大偶然差异。</p>
  </section>
  <section class="card panel" id="detail"><div class="row adapt"><h2>逐期明细</h2><select aria-label="回测规则" onchange="which=+this.value;render()">${opts(tests.map((t,i)=>[i,t]),which)}</select></div>
  <div class="scroll"><table><thead><tr><th>期号</th><th>上期号码</th><th>推算条件 / 结果</th><th>当期号码</th><th>符合规则</th></tr></thead><tbody>
  ${results.map(r=>`<tr><td>${r.id}</td><td>${r.prev}</td><td>${r.checks[which][2]}</td><td class="mini">${r.s}</td><td>${r.checks[which][0]?'<span class="tag">符合</span>':'<small>未符合</small>'}</td></tr>`).join('')}</tbody></table></div></section>`
}

// The notebook starts at issue 2026315. Its final three cells are cyclic
// differences from the previous draw's units digit, not complements.
// Keep the original paper coordinates for the five fixed forecast paths.
const paperCols=['百位','十位','个位','和十','和个','跨度','首尾差','数根','差百','差十','差个'];
// One-based inclusive bound for every scan from a lower cell toward the upper right.
const RIGHT_END=paperCols.indexOf('数根')+1;
const rightRule='右上斜线取到第 '+RIGHT_END+' 格「数根」为止，差百、差十、差个不计入。';
const TAIL_COL=4; // Original sheet, fifth numeric cell (sum modulo ten).
const SPAN_COL=TAIL_COL+1;
const gapCols=[0,1,2].map(i=>paperCols.length+i);
const cols=[...paperCols,'百位跨度','十位跨度','个位跨度'];
const PAIRS=4,ACROSS=5,ACROSS_TWO=6;
const boardState={range:50,dir:0,size:3,col:gapCols[2],end:-1,target:0,start:'2026315',until:'',redMode:0,up:true,match:null,gapPos:2,gapModes:[2,ACROSS,1],sameStride:false,tailMethod:0,tailPair:0};
const redSlope={enabled:true,firstCol:0,exact:false};
const gapSteps=['','每期','隔 1 期','隔 2 期','两期一组','隔期相减','隔 2 期相减'];
const gapModeName=(pos,mode)=>pos===2&&mode===ACROSS?'隔 1 期相减':gapSteps[mode];
// Hand annotations use issue numbers and fractional column / row units, never screen pixels.
const ink=(()=>{
  const key='shuji.3d.ink.v1';
  let strokes=[],undo=[],redo=[],mode='calc',session=null,pen=null,saved=true;
  const tools=[['calc','试算','trend'],['line','画红线','pen'],['free','手绘','wave'],['erase','擦除','eraser']];
  const hints={calc:'点格子查看算式，选「画红线」可手动标记。',line:'点数字划红线，再点取消。按住拖动可画直线。',free:'按住鼠标或用手指在数字区自由画线。',erase:'点按或划过手画的红线即可擦除。'};
  try{
    const raw=JSON.parse(localStorage.getItem(key)||'[]');
    if(Array.isArray(raw))strokes=raw.filter(s=>/^\d{7}$/.test(s.issue)&&Array.isArray(s.pts)&&s.pts.length>=2&&s.pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)));
  }catch{saved=false}
  function bar(){
    return `<div id="inkBar" class="inkBar">
      <div class="inkModes" role="group" aria-label="方格工具">${tools.map(([k,title,ic])=>`<button data-mode="${k}" onclick="ink.choose('${k}')">${icon(ic)}${title}</button>`).join('')}</div>
      <div class="inkActions"><button id="inkUndo" title="撤销 Ctrl+Z" onclick="ink.step(false)">${icon('undo')}撤销</button><button id="inkRedo" title="重做 Ctrl+Y" onclick="ink.step(true)">${icon('redo')}重做</button><button id="inkClear" onclick="ink.clear()">清空本图</button></div></div>
      <div class="inkHelp"><span id="inkHint"></span><small role="status" id="inkCount"></small></div>`;
  }
  function release(){
    session?.watch.disconnect();session=null;pen=null;
  }
  function choose(k){
    mode=k;pen=null;
    if(!session)return;
    session.board.dataset.mode=mode;
    $('inkBar').querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    $('inkHint').textContent=hints[mode];
    session.board.querySelectorAll('tbody td button').forEach(b=>{
      if(mode==='calc')b.title=b.getAttribute('aria-label');
      else b.removeAttribute('title');
    });
    paint();
  }
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(strokes));saved=true}
    catch{saved=false;toast('此浏览器无法保存标记，当前页面仍可使用。')}
    paint();
  }
  function commit(next){
    if(next.length===strokes.length&&next.every((v,i)=>v===strokes[i]))return;
    undo.push(strokes);if(undo.length>80)undo.shift();
    redo=[];strokes=next;persist();
  }
  function step(forward){
    const stack=forward?redo:undo;
    if(!stack.length||pen)return;
    (forward?undo:redo).push(strokes);strokes=stack.pop();persist();
  }
  function clear(){
    if(pen||!session)return;
    const visible=new Set(session.visible.map(it=>it.stroke));
    if(!visible.size)return;
    commit(strokes.filter(s=>!visible.has(s)));
    toast('已清除本图的手画红线，可以撤销。');
  }
  const svgPath=pts=>'<path vector-effect="non-scaling-stroke" d="M'+pts.map(p=>p.join(',')).join(' L')+'"/>';
  function paint(){
    if(!session)return;
    const {rows,offset,layer}=session, visible=[];
    for(const s of strokes){
      if(pen?.removed.has(s))continue;
      const dy=offset.get(s.issue);
      if(dy===undefined)continue;
      const pts=s.pts.map(([x,y])=>[x,y+dy]);
      if(pts.every(p=>p[1]<0)||pts.every(p=>p[1]>=rows))continue;
      visible.push({stroke:s,pts});
    }
    session.visible=visible;
    layer.innerHTML=visible.map(it=>svgPath(it.pts)).join('')+(pen?.points.length>1?svgPath(pen.points):'');
    $('inkCount').textContent=visible.length+' 笔 · '+(saved?(strokes.length?'已存本机':'自动保存'):'仅本次有效');
    $('inkUndo').disabled=!undo.length;
    $('inkRedo').disabled=!redo.length;
    $('inkClear').disabled=!visible.length;
  }
  const snap=n=>Math.round(n*1000)/1000;
  function make(points,underline=false){
    const top=Math.floor(points[0][1]);
    return {issue:session.issues[top],underline,pts:points.map(([x,y])=>[snap(x),snap(y-top)])};
  }
  function matches(s,x,y){
    return s.underline&&s.issue===session.issues[y]&&Math.floor(s.pts[0][0])===x;
  }
  function tap(x,y){
    const old=strokes.find(s=>matches(s,x,y));
    if(old)commit(strokes.filter(s=>s!==old));
    else if(mode==='erase')commit(strokes.filter(s=>!session.visible.some(it=>it.stroke===s&&near(it.pts,[x+.5,y+.5],15))));
    else commit([...strokes,make([[x+.18,y+.88],[x+.82,y+.88]],true)]);
  }
  function xy(e){
    const r=session.layer.getBoundingClientRect();
    return [Math.max(.005,Math.min(cols.length-.005,(e.clientX-r.left)*cols.length/r.width)),
            Math.max(.005,Math.min(session.rows-.005,(e.clientY-r.top)*session.rows/r.height))];
  }
  function near(pts,p,radius){
    const {cw,ch}=session;
    for(let i=1;i<pts.length;i++){
      const x=(pts[i-1][0]-p[0])*cw,y=(pts[i-1][1]-p[1])*ch;
      const dx=(pts[i][0]-pts[i-1][0])*cw,dy=(pts[i][1]-pts[i-1][1])*ch;
      const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
      if(Math.hypot(x+t*dx,y+t*dy)<=radius)return true;
    }
    return false;
  }
  function erase(p){
    for(const it of session.visible)if(near(it.pts,p,8)||matches(it.stroke,Math.floor(p[0]),Math.floor(p[1])))pen.removed.add(it.stroke);
  }
  function down(e){
    if(mode==='calc'||pen||!e.isPrimary||e.button!==0||!e.target.closest('tbody td button'))return;
    e.preventDefault();
    const start=xy(e);
    pen={id:e.pointerId,points:[start],removed:new Set(),start};
    session.board.setPointerCapture(e.pointerId);
    if(mode==='erase'){erase(start);paint()}
  }
  function move(e){
    if(!pen||pen.id!==e.pointerId)return;
    const p=xy(e),last=pen.points.at(-1);
    const d=Math.hypot((p[0]-last[0])*session.cw,(p[1]-last[1])*session.ch);
    if(d<(pen.points.length===1?4:1))return;
    if(mode==='erase'){
      const n=Math.ceil(d/5);
      for(let j=1;j<=n;j++)erase(last.map((v,k)=>v+(p[k]-v)*j/n));
      pen.points=[p];
    }else if(mode==='line')pen.points=[pen.start,p];
    else pen.points.push(p);
    paint();
  }
  function up(e){
    if(!pen||pen.id!==e.pointerId)return;
    move(e);
    const {removed,points,start}=pen;pen=null;
    if(mode==='erase'){commit(strokes.filter(s=>!removed.has(s)));paint()}
    else if(points.length===1)tap(Math.floor(start[0]),Math.floor(start[1]));
    else commit([...strokes,make(points)]);
  }
  function cancel(e){
    if(pen?.id===e.pointerId){pen=null;paint()}
  }
  function mount(){
    const board=$('gridScroll'),table=board.querySelector('table'),body=table.tBodies[0],layer=$('inkLayer');
    const issues=Array.from(body.rows,r=>r.dataset.issue);
    const offset=new Map(data.map(([id],i)=>[id,boardState.first-i]));
    issues.forEach((id,i)=>offset.set(id,i));
    const rows=issues.length;
    function fit(){
      if(session?.board!==board)return;
      const r=table.getBoundingClientRect(),td=body.rows[0].cells[1].getBoundingClientRect(),area=body.getBoundingClientRect();
      // The final text-only calculation is outside the drawing grid.
      const w=body.rows[0].cells[cols.length].getBoundingClientRect().right-td.left;
      Object.assign(layer.style,{left:(td.left-r.left)+'px',top:(area.top-r.top)+'px',width:w+'px',height:area.height+'px'});
      session.cw=w/cols.length;session.ch=area.height/rows;
    }
    const watch=new ResizeObserver(fit);
    session={board,issues,offset,rows,layer,watch,visible:[]};
    layer.setAttribute('viewBox','0 0 '+cols.length+' '+rows);
    fit();watch.observe(table);
    board.addEventListener('pointerdown',down);
    board.addEventListener('pointermove',move);
    board.addEventListener('pointerup',up);
    board.addEventListener('pointercancel',cancel);
    board.addEventListener('lostpointercapture',cancel);
    board.addEventListener('click',e=>{
      if(mode==='calc')return;
      if(e.target.closest('tfoot'))return;
      e.stopPropagation();
      const td=e.target.closest('tbody td');
      if(e.detail===0&&td&&td.cellIndex>0&&td.cellIndex<=cols.length)tap(td.cellIndex-1,td.parentNode.sectionRowIndex);
    },true);
    choose(mode);
  }
  document.addEventListener('keydown',e=>{
    if(!session||e.target.closest('input,select,textarea'))return;
    if(e.key==='Escape')choose('calc');
    const k=e.key.toLowerCase();
    if((e.ctrlKey||e.metaKey)&&['z','y'].includes(k)){
      e.preventDefault();step(e.shiftKey||k==='y');
    }
  });
  return {mount,release,bar,choose,step,clear};
})();

function cells(s,prev){
  const total=sum(s);
  return [...digits(s),Math.floor(total/10),total%10,span(s),Math.abs(s[0]-s[2]),
    total?1+(total-1)%9:0,...digits(s).map(v=>(v+10-Number(prev[2]))%10)];
}
const digitDiff=(current,prev,pos)=>Number(current[pos])-Number(prev[pos]);
const digitGap=(current,prev,pos)=>Math.abs(digitDiff(current,prev,pos));
const gapExpr=(current,prev,pos)=>`${current[pos]} − ${prev[pos]} = ${String(digitDiff(current,prev,pos)).replace('-','−')}`;
function gapCell(current,prev,pos){
  return `<td class="gapMath">${current&&prev?gapExpr(current,prev,pos):'–'}</td>`;
}
function gapComparison(i,pos,lag){
  const place=cols[pos];
  const [issue,,current]=data[i],prior=data[i+lag];
  if(!prior)return `<div class="gapComparison">第 ${issue} 期缺少对比号码，${place}跨度暂缺。</div>`;
  const [before,,prev]=prior;
  return `<div class="gapComparison" aria-label="${place}对比">
    <div>${issue} 期 <strong>${current}</strong>　${lag>1?'隔 '+(lag-1)+' 期':'上期'} ${before} <strong>${prev}</strong></div>
    <div>${place}相减 <b>${gapExpr(current,prev,pos)}</b>　${place}跨度 <b>${digitGap(current,prev,pos)}</b></div>
    <button class="link" onclick="changeBoard({up:true,dir:0,col:${gapCols[pos]},end:${i}})">上查${place}跨度 ↑</button>
  </div>`;
}
function boardCells(current,prev,ref=prev,pos=1){
  const values=cells(current,prev||'000');
  if(!prev)values.fill(null,8);
  for(let k=0;k<gapCols.length;k++){
    const other=k===pos?ref:prev;
    values.push(other?digitGap(current,other,k):null);
  }
  return values;
}
function boardControls(){
  const b=boardState;
  return `<select aria-label="方格图范围" onchange="changeBoard({range:+this.value,end:-1,until:''})">${opts([[15,'近 15 期'],[28,'手写原表 · 315–342 期'],...(b.range===29?[[29,'Excel · 315–343 期']]:[]),[30,'近 30 期'],[50,'近 50 期'],[100,'近 100 期'],[200,'近 200 期'],[500,'近 500 期']],b.range)}</select>`;
}
function boardRange(){
  const b=boardState,photo=b.range===28;
  const last=photo?data.findIndex(r=>r[0]==='2026342'):Math.max(0,data.findIndex(r=>r[0]===b.until));
  const first=Math.min(last+b.range-1,data.length-1);
  b.first=first;b.last=last;
  return {first,last,photo,future:last-1};
}
function boardJump(i,patch={}){
  const b=boardState,range=b.range===28?50:b.range;
  const inside=i>=b.last&&i<=b.first&&(b.range===28||i<b.last+range);
  const last=inside?b.last:Math.max(0,Math.min(data.length-range,i-Math.floor(range/2)));
  const newPage=inside?{}:{range,until:last?data[last][0]:''};
  if(!b.up&&!inside&&data.findIndex(r=>r[0]===b.start)<i&&!patch.start)newPage.start=data[Math.min(data.length-1,last+range-1)][0];
  changeBoard({...newPage,end:i,...patch});
  const end=$('gridScroll').querySelector('.end');
  if(end)focusCell(end);
  if(end)end.animate([{boxShadow:'inset 0 0 0 3px #d68732'},{boxShadow:'inset 0 0 0 0 transparent'}],{duration:1400});
}
function seekIssue(){
  const val=$('issueQuery').value.trim();
  const idx=data.findIndex(r=>r[0]===val||(/^\d{1,3}$/.test(val)&&r[0].endsWith(val.padStart(3,'0'))));
  if(idx<0)return toast('请输入已有期号，可查 '+data.at(-1)[0]+' 至 '+data[0][0]+' 期。');
  boardJump(idx);
}
function turnSheet(direction){
  const b=boardState,range=b.range===28?50:b.range;
  const last=direction>0?b.first+1:direction<0?Math.max(0,b.last-range):0;
  if(last>=data.length)return;
  changeBoard({range,until:last?data[last][0]:'',end:last?last:-1});
}
function boardNavigator(first,last){
  return `<div class="issueNav">
    <div class="issueWindow"><button class="pageArrow" aria-label="更早一期区间" title="更早的期次" onclick="turnSheet(1)" ${first===data.length-1?'disabled':''}>‹</button>
    <strong>${data[first][0]} – ${data[last][0]}</strong>
    <button class="pageArrow" aria-label="更新一期区间" title="更新的期次" onclick="turnSheet(-1)" ${!last?'disabled':''}>›</button>
    <button class="link" onclick="turnSheet(0)" ${!last?'disabled':''}>回最新</button></div>
    <form onsubmit="event.preventDefault();seekIssue()"><input id="issueQuery" aria-label="查找期号" inputmode="numeric" maxlength="7" placeholder="期号或末三位"><button>定位</button></form>
    </div>`;
}
function redGuide(grid,totals,start,last,col,end,photo){
  const b=boardState,redRows=[];
  for(let i=start;i>=last;i--)if(marked(i,col,grid,totals))redRows.push(i);
  const prev=redRows.filter(i=>i>end).at(-1),next=redRows.find(i=>i<end);
  const jump=(i,d)=>`<button class="link" ${i==null?'disabled':'onclick="boardJump('+i+')"'}>${d}${i==null?'':' · '+data[i][0].slice(-3)}</button>`;
  let sum=0,earlier=null;
  if(!photo&&b.redMode!==2){
    for(let i=start+1;i<grid.length;i++){
      if(grid[i][col]==null)break;
      sum+=grid[i][col];
      if(sum&&sum%9===0){earlier=i;break}
    }
  }
  const extra=earlier==null?'':`<div class="extendRed"><span>从 ${data[earlier][0]} 期算到 ${data[start+1][0]} 期，${cols[col]}合计 <b>${sum}</b>。可保留本列后续红线，其他列将按新起点重算。</span>
    <button class="link" onclick="boardJump(${start+1},{start:'${data[earlier][0]}',dir:0,col:${col}})">往前补线 ${icon('arrow')}</button></div>`;
  const t=totals[end]?.[col];
  return `<div class="redGuide">
    <div class="guideHead"><h3>${cols[col]} · 自动红线</h3>
      <select aria-label="红线规则" onchange="changeBoard({redMode:+this.value},false)">${opts([[0,'累计为 9 的倍数'],[1,'累计＋单格 9'],[4,'按手写表标线'],[2,'只看手画']],b.redMode)}</select></div>
    ${b.redMode===4?'<p class="note">和十列不标线，0 和 9 参与累计但不单独标线。</p>':''}
    ${b.redMode===2?'<p class="note">自动红线已隐藏，不影响累计和试算。</p>':`<div class="guideJumps">${jump(prev,'上一条')}${jump(next,'下一条')}</div>
    <p class="note">${t!=null?data[end][0]+' 期累计 <b>'+t+'</b>，'+(t>0&&t%9===0?'符合累计规则。':b.redMode===1&&grid[end][col]===9?'单格为 9。':'未达到 9 的正倍数。'):''}${redRows.length?'从 '+data[start][0]+' 期起共 '+redRows.length+' 条，首条在 <button class="link inlineJump" onclick="boardJump('+redRows[0]+')">'+data[redRows[0]][0]+' 期</button>。':'从 '+data[start][0]+' 期起还没有自动红线。'}</p>`}
    ${extra}
    ${!photo&&b.start!=='2026315'?'<button class="link restoreAnchor" onclick="changeBoard({start:\'2026315\',until:\'\',end:-1})">恢复手写表起点 2026315 期</button>':''}
    </div>`;
}
function marked(i,j,grid,totals){
  const n=totals[i]?.[j];
  if(boardState.redMode===4)return j<paperCols.length&&j!==3&&grid[i]?.[j]>0&&grid[i]?.[j]<9&&n>0&&n%9===0;
  return boardState.redMode!==2&&((n>0&&n%9===0)||(boardState.redMode===1&&grid[i]?.[j]===9));
}

function changeBoard(patch,focus=true){
  const prev=$('gridScroll'),saved=prev?[prev.scrollLeft,prev.scrollTop]:[0,0];
  if(['end','range','col','until','up'].some(k=>k in patch))boardState.match=null;
  Object.assign(boardState,patch);
  render();
  const el=$('gridScroll');
  el.scrollTo(...saved);
  if(focus)focusCell();
}
function focusCell(target){
  const el=$('gridScroll'),btn=target||el?.querySelector('.slopeEnd')||el?.querySelector('.upMatch')||el?.querySelector('.end');
  if(!btn)return;
  const q=el.getBoundingClientRect(),v=btn.getBoundingClientRect();
  if(btn.classList.contains('slopeEnd'))el.scrollTop+=v.bottom-q.bottom+32;
  else if(btn.classList.contains('upMatch'))el.scrollTop+=v.top-q.top-Math.min(176,Math.max(64,q.height*.32));
  else if(v.bottom>q.bottom-5||v.top<q.top+48)el.scrollTop+=v.top-q.top-q.height*.68;
  if(btn.classList.contains('slopeEnd'))el.scrollLeft=0;
  else if(gapCols.includes(boardState.col)&&el.querySelector('th.gapMath'))el.scrollLeft=el.scrollWidth;
  else if(v.left<q.left+85||v.right>q.right-2)el.scrollLeft+=v.left-q.left-q.width*.5;
}
function linkPath(){
  const nodes=Array.from(document.querySelectorAll('#gridScroll .path'));
  const rects=nodes.map(btn=>btn.getBoundingClientRect());
  nodes.slice(1).forEach((btn,i)=>{
    const a=rects[i],b=rects[i+1];
    const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2;
    btn.style.setProperty('--distance',Math.hypot(dx,dy)+'px');
    btn.style.setProperty('--angle',Math.atan2(dy,dx)+'rad');
    btn.classList.add('linked');
  });
}
window.addEventListener('resize',linkPath);
function selectCell(i,j){
  let {dir,size}=boardState;
  const edge=cols.length-1;
  if(dir===-1){
    if(j>=RIGHT_END-1)return toast('右上取数的起点需在数根左侧。');
    size=Math.min(size,RIGHT_END-j);
  }else if(dir===1&&j<size-1){
    if(j+size<=RIGHT_END)dir=-1;
    else if(j>0)size=j+1;
    else {dir=-1;size=RIGHT_END}
    toast('已按格子所在位置调整方向或长度，路径不跨边。');
  }
  if(boardState.up&&i>=boardState.last+boardState.range)boardJump(i,{col:j});
  else changeBoard({end:i,col:j,dir,size},boardState.up);
}
function example(k){
  const id=['2026318','2026319','2026342'][k],end=data.findIndex(r=>r[0]===id);
  changeBoard({range:28,up:false,dir:k?0:1,size:3,target:0,col:[8,0,7][k],start:'2026315',until:'',redMode:0,end});
}
const possible=cols.map((_,j)=>j===3?[0,1,2]:Array.from({length:10},(_,d)=>d));
function setDirection(n){
  if(n===3)return selectSlope({enabled:true});
  if(n===2&&boardState.col===TAIL_COL)redSlope.enabled=false;
  changeBoard({up:n===2,dir:n===2?0:n,match:null,redMode:0});
}
function selectSlope(patch){
  Object.assign(redSlope,patch);
  changeBoard({up:true,col:TAIL_COL,dir:0,match:null,redMode:0});
}
function stepUp(issue){
  changeBoard({match:issue});
  const target=$('gridScroll').querySelector('.upMatch');
  if(target){
    const r=target.getBoundingClientRect();
    if(r.top<0||r.bottom>innerHeight)target.scrollIntoView({block:'center',behavior:'smooth'});
  }
}
// Step advances to the next group. Lag chooses the second draw within a group.
function setGapMode(mode){
  const gapModes=boardState.gapModes.slice();
  gapModes[boardState.gapPos]=mode;
  changeBoard({gapModes,match:null});
}
function spanCode(gaps){
  return gaps.length>=3?gaps.slice(0,3).reverse().join(''):'';
}
function gapCalculation(from,step,limit,pos,lag){
  const terms=[];
  for(let i=from;i<=limit&&i+lag<data.length&&terms.length<3;i+=step){
    const [issue,,s]=data[i],[before,,prev]=data[i+lag];
    terms.push({issue,before,s,prev,a:s[pos],b:prev[pos],gap:digitGap(s,prev,pos)});
  }
  return {terms,code:spanCode(terms.map(t=>t.gap))};
}
function gapHistory(from,next,step,pos,lag){
  // Shift the input window and its target together. Every target is strictly
  // newer than all four or more draws used to compute its projected code.
  const hits=[];
  let total=0;
  for(let i=from+1;i+2*step+lag<data.length;i++){
    const target=data[next+i-from];
    const {code}=gapCalculation(i,step,data.length-1,pos,lag);
    total++;
    if(code===target[2])hits.push(target[0]+' 期 '+code);
  }
  if(!total)return '';
  return `<details class="gapHistory"><summary>历史核对　${total.toLocaleString('zh-CN')} 期中 ${hits.length} 次（${(hits.length/total*100).toFixed(3)}%）</summary>
    <p>按当前取数方式，每期只算 1 个号码，下一期百、十、个位顺序全对才计入。只用开奖前的数据。历史结果不能保证将来命中。</p>
    ${hits.length?`<p>命中记录　${hits.join('，')}</p>`:''}</details>`;
}
function manualGap(input,step,lag){
  const raw=input.value.normalize('NFKC').replace(/[^0-9]/g,'');
  const terms=[],values=[],needed=2*step+lag+1;
  for(let i=0;i+lag<raw.length&&values.length<3;i+=step){
    const value=Math.abs(Number(raw[i])-Number(raw[i+lag]));
    terms.push(`|${raw[i]} − ${raw[i+lag]}| = ${value}`);
    values.push(value);
  }
  const result=spanCode(values);
  input.nextElementSibling.textContent=terms.join('　')+(result?`　推算号 ${result}`:`　还需 ${needed-raw.length} 个数字`)+(raw.length>needed?`（只取前 ${needed} 个）`:'');
}
function placeTabs(){
  return `<div class="gapPlaces" role="group" aria-label="推算项目">${[...gapCols,TAIL_COL].map(j=>`<button aria-pressed="${boardState.col===j}" onclick="changeBoard({col:${j},end:-1})">${j===TAIL_COL?'和尾':cols[j]}</button>`).join('')}</div>`;
}
// End at the next row's span. A historical result may be shown for comparison,
// but must never be included in the sum used to find the missing digit.
function tailDiagonal(grid,from,limit,firstCol,exact){
  const path=[];
  let total=0;
  if(from+TAIL_COL-firstCol>limit)return {path,total:null,choices:[]};
  for(let col=firstCol;col<=TAIL_COL;col++){
    const row=from+TAIL_COL-col;
    const v=grid[row][col];
    total+=v;
    path.push({row,col,v,total});
  }
  const choices=possible[SPAN_COL].filter(v=>{
    const n=total+v;
    return exact?n===9:n>0&&n%9===0;
  });
  return {path,total,choices};
}
function tailDirection(){
  return `<div class="gapMethods" role="group" aria-label="和尾连线方式">
    <button class="slopeSwitch" aria-pressed="${redSlope.enabled}" onclick="selectSlope({enabled:true})">↘ 右下红线</button>
    <button aria-pressed="${!redSlope.enabled}" onclick="selectSlope({enabled:false})">↑ 纵向累加</button>
  </div>`;
}
function tailSlopePanel(grid,from,limit,tail){
  const {firstCol,exact}=redSlope;
  const result=tailDiagonal(grid,from,limit,firstCol,exact);
  const {path,total,choices}=result;
  const target=from-1,draw=data[target],latest=data[0];
  const issue=draw?.[0]||(latest[1].endsWith('12-31')?String(+latest[0].slice(0,4)+1)+'001':String(+latest[0]+1));
  const nextDigit=choices.join('/')||'–';
  const eq=choices.map(d=>`${total} + ${d} = ${total+d} = 9 × ${(total+d)/9}`);
  const message=total==null?'前面的期数不足，请缩短斜线。':!choices.length?'没有能恰好凑成 9 的补数。':'';
  const formula=total==null?'':`${path.map(p=>p.v).join(' + ')} = ${total}`;
  const actual=draw?span(draw[2]):null;
  const controls=`<div class="slopeBar">
    <div class="slopeFields">
      <label>斜线起点 <select aria-label="斜线起点" onchange="selectSlope({firstCol:+this.value})">${opts(paperCols.slice(0,TAIL_COL+1).map((name,i)=>[i,i===0?'百位 · 整条斜线':i===TAIL_COL?'只看上期和尾':name+' · 第 '+(i+1)+' 格']),firstCol)}</select></label>
      <label>凑数条件 <select aria-label="凑数条件" onchange="selectSlope({exact:this.value==='9'})">${opts([[0,'9 的正倍数'],[9,'恰好等于 9']],exact?9:0)}</select></label>
      <button class="link" onclick="locateSlope()">定位红线 ↓</button>
    </div>
    <div class="slopeSummary"><span>${data[from][0]} 期和尾 <b>${grid[from][TAIL_COL]}</b> ↘ ${issue} 期跨度补数 <strong>${nextDigit}</strong></span>
    <span>${message||eq.join('　')}</span></div></div>`;
  const side=`<section class="slopePanel" aria-label="右下斜线算式">
    <div class="row">${title('trend','和尾 ↘ 跨度')}<span class="tag">第 ${issue} 期</span></div>
    <div class="slopeResult"><small>${draw?'当期跨度补数':'下期跨度补数'}</small><strong>${choices.join(' 或 ')||'–'}</strong>
      ${formula?`<div class="slopeSum">${formula}</div>`:''}
      ${message?`<p>${message}</p>`:eq.map(s=>`<b>${s}</b>`).join('')}</div>
    ${path.length?`<div class="slopeTable"><div><span>期号</span><span>格子</span><span>数字</span><span>累计</span></div>
      ${path.map(p=>`<div><span>${data[p.row][0]}</span><span>${p.col===TAIL_COL?'和尾':cols[p.col]}</span><b>${p.v}</b><span>${p.total}</span></div>`).join('')}
      <div class="slopeLast"><span>${issue}</span><span>跨度补数</span><b>${nextDigit}</b><span>${choices.map(v=>total+v).join('/')||'–'}</span></div></div>`:''}
    ${draw?`<p class="slopeCheck">第 ${issue} 期开出 ${draw[2]}，实际跨度 ${actual}。${choices.length?(choices.includes(actual)?'与补数相符。':'与补数不符。'):''}</p>`:''}
    <p class="note">${choices.length===2?'补 0 和补 9 都能凑成 9 的正倍数。':''}补数只用于核对斜线，已存档的 5 组号码保持不变。</p>
    <div class="sep"></div></section>`;
  const slope={...result,from,target,issue,nextDigit,actual};
  return {from,tail,slope,totals:[],sampled:()=>false,strip:tail.body+controls,side:side+tail.side};
}
function locateSlope(){
  const el=$('gridScroll'),end=el.querySelector('.slopeEnd')||el.querySelector('.end');
  if(!end)return;
  focusCell(end);
  el.scrollIntoView({block:'center',inline:'nearest'});
  const overflow=end.getBoundingClientRect().bottom+18-innerHeight;
  if(overflow>0)window.scrollBy(0,overflow);
}

// Distances are relative to the selected draw, which is index zero in the
// window. Each subtraction reads older minus newer, in chronological order.
const tailRules=[
  {name:'第一种',label:'逐期相减',offsets:[5,4,3,2,1],length:4},
  {name:'第二种',label:'两期一组',offsets:[7,5,3,1],length:4},
  {name:'第三种',label:'错开一期',offsets:[6,4,2],length:3}
];
function calculateTails(grid,from,limit){
  const sources=[];
  for(let row=Math.min(from+7,limit);row>=from;row--){
    sources.push({row,value:grid[row][TAIL_COL]});
  }
  const methods=tailRules.map(rule=>{
    const terms=rule.offsets.map((offset,k)=>{
      const older=from+offset,newer=older-1;
      if(older>limit)return null;
      const a=grid[older][TAIL_COL],b=grid[newer][TAIL_COL];
      return {older,newer,a,b,diff:a-b,gap:Math.abs(a-b),extra:k>=rule.length};
    });
    const digits=terms.slice(0,rule.length);
    const code=digits.every(Boolean)?digits.map(t=>t.gap).join(''):'';
    return {...rule,terms,code,continuation:terms[rule.length]?.gap};
  });
  return {sources,methods};
}
function inspectTail(m,k){
  changeBoard({tailMethod:m,tailPair:k},false);
  const hit=$('gridScroll')?.querySelector('.tailPicked');
  if(hit)focusCell(hit);
}
function tailPanel(grid,from,limit){
  const {sources,methods}=calculateTails(grid,from,limit);
  const {tailMethod:m,tailPair:k}=boardState,active=methods[m];
  const picked=active.terms[k];
  const isPicked=i=>!!picked&&(i===picked.older||i===picked.newer);
  const short=i=>data[i][0].slice(-3);
  const signed=n=>String(n).replace('-','−');
  const caption=t=>`${data[t.older][0]} 期 ${data[t.older][2]} 与 ${data[t.newer][0]} 期 ${data[t.newer][2]}`;
  const source=sources.map(({row,value})=>`<div class="${isPicked(row)?'on':''}" title="${data[row][0]} 期 ${data[row][2]}，和值 ${sum(data[row][2])}，和尾 ${value}"><small>${short(row)} 期</small><b>${value}</b></div>`).join('');
  const rows=methods.map(({name,label,terms,code,continuation},idx)=>`<div class="tailLine ${m===idx?'chosen':''}">
    <button class="tailName" aria-pressed="${idx===m}" onclick="inspectTail(${idx},0)"><b>${name}</b><small>${label}</small></button>
    <div class="tailTerms">${terms.map((t,j)=>t?`<button class="${t.extra?'tailExtra':''}" aria-pressed="${idx===m&&j===k}" title="${caption(t)}" onclick="inspectTail(${idx},${j})"><span>${t.a}−${t.b}</span><b>${t.gap}</b></button>`:'<span class="tailMissing">–</span>').join('')}</div>
    <div class="tailCode"><strong>${code||'–'}</strong>${code&&continuation!=null?`<small>续算 ${continuation}</small>`:''}</div></div>`).join('');
  const body=`<section class="tailPanel" aria-label="和尾三种算法">
    <div class="gapTabs">${placeTabs()}${tailDirection()}<small>第 5 格 · 和个</small></div>
    <div class="tailCaption"><span>${data[sources[0].row][0]} – ${data[from][0]} 期　从早到晚取和尾</span>
      <div><button class="link" ${from+1>=limit?'disabled':''} onclick="boardJump(${from+1})">上一期</button>
      <button class="link" ${from<=boardState.last?'disabled':''} onclick="boardJump(${from-1})">下一期</button>
      <button class="link" ${!from?'disabled':''} onclick="turnSheet(0)">最新</button></div>
    </div>
    <div class="tailSource">${source}</div>
    ${rows}
    ${picked?`<p class="tailMobile">${short(picked.older)} 期与 ${short(picked.newer)} 期　${picked.a} − ${picked.b} = ${signed(picked.diff)}　取 ${picked.gap}</p>`:''}
    <p class="tailHint">${sources.length<8?'往前不足 8 期，缺少数据的结果显示为「–」。':'各组相减取绝对值。第一种前四项成行，第五项单列。'}点算式可查看对应两期。</p>
  </section>`;
  const side=`<section class="tailDetail" aria-label="和尾逐项核对">
    <div class="row">${title('list','和尾 · '+active.name)}<span class="tag">${active.label}</span></div>
    <div class="tailSteps">${active.terms.map((t,j)=>t?`<button title="${caption(t)}" aria-pressed="${j===k}" onclick="inspectTail(${m},${j})">
      <small>${short(t.older)} / ${short(t.newer)} 期</small><span>${t.a} − ${t.b} = ${signed(t.diff)}</span><b>${t.extra?'续':'取'} ${t.gap}</b></button>`:'').join('')}</div>
    ${active.code?`<div class="tailTotal">${active.continuation==null?'差值序列':'前四项'} <b>${active.code}</b>${active.continuation==null?'':`<span>含续项 <b>${active.code}${active.continuation}</b></span>`}</div>`:'<p class="note">缺少组成这一行的历史期数。</p>'}
    ${picked?`<p class="note">${caption(picked)} 的和尾分别为 ${picked.a} 和 ${picked.b}，差的绝对值为 ${picked.gap}。</p>`:''}
    <div class="sep"></div>
  </section>`;
  const byIssue=new Map(active.terms.filter(Boolean).map(t=>[t.newer,t]));
  function mathCell(i){
    const t=byIssue.get(i);
    return t?tailCalcCell(t.a,t.b):'<td class="gapMath">–</td>';
  }
  return {body,side,isPicked,mathCell};
}
function tailCalcCell(older,newer){
  return `<td class="gapMath">|${older} − ${newer}| = ${Math.abs(older-newer)}</td>`;
}
function gapControls(from,step,limit,mode,lag){
  const pos=boardState.gapPos;
  const options=[[1,2,3],[1,PAIRS,ACROSS],[1,PAIRS,ACROSS,ACROSS_TWO]][pos];
  const help=lag>1?'中间隔 '+(lag-1)+' 期，每次向上移 '+step+' 期':mode===PAIRS?'每两期一组，各期只用一次':mode===1?'每期和上期同一位相减':(boardState.end<boardState.last?'从试算行往上':'从所选期开始')+'，每 '+step+' 行取一次';
  const {terms,code}=gapCalculation(from,step,limit,pos,lag);
  const preview=terms.map(({issue,before,s,prev,a,b,gap},k)=>`<div title="${issue} 期 ${s} 与 ${before} 期 ${prev}"><small>${issue.slice(-3)} 期 − ${before.slice(-3)} 期</small><span>|${a} − ${b}| = <b>${gap}</b></span><em>填${cols[2-k]}</em></div>`);
  const next=boardState.end<boardState.last?boardState.last-1:from-1;
  const check=next>=0&&code?`下一期 ${data[next][0]} 期开 ${data[next][2]}，${code===data[next][2]?'三位相同':'未命中'}`:'下期开奖后才能核对';
  return `<div class="gapChoices"><div class="gapTabs" role="group" aria-label="跨度与取数间隔">
    ${placeTabs()}
    <div class="gapMethods">${options.map(n=>`<button aria-pressed="${n===mode}" onclick="setGapMode(${n})">${gapModeName(pos,n)}</button>`).join('')}</div>
    </div><div class="gapHelp"><small>${help}</small>${pos===2&&lag>1?`<select aria-label="个位每组移动期数" onchange="changeBoard({sameStride:this.value==='same',match:null})"><option value="one" ${step===1?'selected':''}>每次前移 1 期</option><option value="same" ${step===lag?'selected':''}>每次前移 ${lag} 期</option></select>`:''}</div>
    <div class="gapPreview">${preview.join('')}<div class="spanCode"><small>${cols[pos]}推算号</small><strong>${code||'–'}</strong></div></div>
    <div class="gapStatus">${code?`以 ${data[from][0]} 期 ${data[from][2]} 为取数起点，${check}。`:'数据不足三组，暂不拼号。'}</div>
    <div class="gapExtras">${code?gapHistory(from,next,step,pos,lag):''}
      <details><summary>自填${cols[pos]}试算</summary><p>从新到旧输入 ${2*step+lag+1} 个${cols[pos]}数字，仅在这里试算。</p>
      <input aria-label="手动输入${cols[pos]}数字" maxlength="36" autocomplete="off" inputmode="numeric" placeholder="${Array.from({length:2*step+lag+1},(_,j)=>data[from+j]?.[2][pos]??'').join('')}" oninput="manualGap(this,${step},${lag})"><output aria-live="polite"></output></details>
    </div></div>`;
}
function lookup(grid,from,col,first,photo,step,mode,lag){
  const stepName=gapModeName(boardState.gapPos,mode);
  const b=boardState,totals=[],matches=[],acc=Array(cols.length).fill(0);
  const limit=photo?first:grid.length-1,paired=mode===PAIRS;
  const tail=col===TAIL_COL?tailPanel(grid,from,limit):null;
  if(tail&&redSlope.enabled)return tailSlopePanel(grid,from,limit,tail);
  const lastStart=limit-(paired||lag>1?lag:0);
  const sampled=i=>i>=from&&i<=lastStart&&(i-from)%step===0;
  const countTo=i=>1+(i-from)/step;
  // Unselected columns retain their normal, consecutive running totals.
  for(let i=b.end<b.last?b.last:from;i<=limit;i++){
    totals[i]=grid[i].map((v,j)=>v==null||(j===col&&!sampled(i))?null:(acc[j]+=v));
    const n=totals[i][col];
    if(n>0&&n%9===0)matches.push(i);
  }
  const at=Math.max(0,matches.findIndex(i=>data[i][0]===b.match));
  const to=matches[at];
  b.match=to==null?null:data[to][0];
  const n=totals[to]?.[col],count=to==null?0:countTo(to);
  const unit=mode>1?' 组':' 期';
  const line=to==null?null:`${data[from][0]} ↑ ${data[to+Number(paired)][0]} · ${count}${unit}`;
  const eq=to==null?'':`${n} = 9 × ${n/9}`;
  const args=i=>i==null?'disabled':`onclick="stepUp('${data[i][0]}')"`;
  const more=`<button class="link" ${args(matches[at+1])}>继续往上找 ↑</button>`;
  const controls=tail?.body??(gapCols.includes(col)?gapControls(from,step,lastStart,mode,lag):`<div class="gapTabs">${placeTabs()}</div>`);
  const label=tail?'和尾原值':cols[col];
  const strip=`${controls}<div class="row upStrip"><span>${label}${mode>1?' · '+stepName:''}　${line||'记录内未找到符合项'}　<b>${eq}</b></span>${more}</div>`;
  const list=matches.slice(Math.max(0,at-1),at+4);
  const side=`${tail?.side||''}<div class="row">${title('trend',label+' · 向上凑9')}<span class="tag">${to==null?'暂无结果':'第 '+(at+1)+' 处'}</span></div>
    <div class="row adapt" style="margin-top:12px"><select aria-label="终点列" onchange="changeBoard({col:+this.value,match:null})">${opts(cols.map((s,j)=>[j,'上查 · '+s]),col)}</select>
    <button class="link" onclick="showNextRow(false)">回到末行 ${icon('arrow')}</button></div>
    ${to==null?'<p class="note panel">从选中的数字往上，当前记录内没有 9 的正倍数。</p>':`<div class="upResult">
    <small>第 ${data[from][0]} 期${mode>1?' · '+stepName+' ':''}向上累加至</small><div><b>第 ${data[to+Number(paired)][0]} 期</b>　共 ${count}${unit}</div>
    <strong>${eq}</strong><small>${paired||lag>1?`最后一组 ${data[to][0].slice(-3)} 期与 ${data[to+lag][0].slice(-3)} 期，${cols[col]}为 ${grid[to][col]}`:`${data[to][0]} 期开出 ${data[to][2]}，${cols[col]}为 ${grid[to][col]}`}</small></div>
    <div class="upNav"><button ${args(matches[at-1])}>回上一处</button><button class="goUp" ${args(matches[at+1])}>继续往上找 ↑</button></div>
    <div class="upList">${list.map(i=>`<button ${args(i)} class="${to===i?'on':''}"><span>${paired?data[i][0].slice(-3)+' / '+data[i+1][0].slice(-3):data[i][0]} 期 · ${countTo(i)} ${paired?'组':'格'}</span><b>${totals[i][col]} = 9 × ${totals[i][col]/9}</b></button>`).join('')}</div>
    <details ${gapCols.includes(col)&&count<=15?'open':''}><summary>查看 ${count}${unit}完整算式</summary><p class="note">${Array.from({length:count},(_,k)=>grid[from+k*step][col]).join(' + ')} = ${n}</p></details>`}
    <p class="note" style="margin-top:12px">在「试算」中点任一数字，就从这期开始往上加，包含起点和终点。继续查找时保留起点。${photo?'手写表模式只查这 28 期。':'若超出当前期数，会自动向前补行。'}</p>`;
  return {from,to,totals,strip,side,sampled,step,tail};
}

function showNextRow(latest=true){
  const b=boardState;
  if(latest&&b.last>0){
    changeBoard({range:b.range===28?50:b.range,until:'',end:-1,match:null});
  }else if(b.end!==b.last-1||!b.up)changeBoard({end:-1,match:null});
  const box=$('gridScroll'),row=box.querySelector('tr.trialRow')||box.querySelector('tr.future');
  if(!row)return;
  box.scrollTo(gapCols.includes(b.col)?box.scrollWidth:0,box.scrollHeight);
  (box.parentElement.querySelector('.trialNote')||row).scrollIntoView({block:'nearest',inline:'nearest'});
  row.animate([{boxShadow:'inset 0 0 0 2px #c68223'},{boxShadow:'inset 0 0 0 2px transparent'}],{duration:1300});
}
function boardForecast(last,lag){
  const pos=boardState.gapPos,base=data[lag-1];
  const plan=currentSimulation();
  if(!plan)return `<section class="card boardForecast">${title('lab','下一期预测')}<p class="note">等待最新开奖同步，随后自动保存下一期 5 组。</p></section>`;
  return `<section class="card boardForecast" aria-label="下一期预测">
    <div class="forecastHeading">${title('lab','首页 · 第 '+plan.issue+(plan.previous?' 期重算':' 期预测'))}<small>斜向凑9 ＋ 三期均值 ＋ 近 15 期频次</small></div>
    <div class="boardPicks">${plan.picks.map(s=>`<div><strong>${s}</strong><small>和值 ${sum(s)}<span> · </span>跨度 ${span(s)}</small><small title="与 ${base[0]} 期 ${base[2]} 比较，${gapExpr(s,base[2],pos)}">${cols[pos]}${lag>1?'隔期':''}跨度 ${digitGap(s,base[2],pos)}</small></div>`).join('')}</div>
    <div class="boardJump"><small>${plan.previous?'右上七格 · 原存档不变':'首页已存档 · 待开奖'}</small><button class="link" onclick="showNextRow()">${last?'回到最新一期':'定位下一期'} ↓</button></div>
  </section>`;
}

// Column complements are independent. Only the first three digits determine
// the code. Keep its formula values separate from the selected complements.
function solveTrial({choices,previous,base,pos},pins){
  const fixed=choices.map(list=>list.length===1?list[0]:null);
  const fields=fixed.slice(0,3).map((v,j)=>pins.has(j)?pins.get(j):v);
  const code=fields.every(v=>v!=null)?fields.join(''):'';
  const values=code?boardCells(code,previous[2],base[2],pos):null;
  const shown=cols.map((_,j)=>j<3?fields[j]:pins.get(j)??values?.[j]??fixed[j]);
  const pending=choices.flatMap((list,j)=>list.length>1&&pins.get(j)==null?[j]:[]);
  return {code,values,shown,pending};
}

const trialEditor=(()=>{
  let context,key,expanded=-1,onlyChoices=false;
  const pins=new Map();
  function view(lines,previous,issue,base=previous){
    const b=boardState,pos=b.gapPos,mode=b.gapModes[pos];
    const isGap=gapCols.includes(b.col),tail=b.up&&b.col===TAIL_COL;
    const ruleCol=isGap||tail?b.col:SPAN_COL,line=lines[ruleCol];
    const interval=isGap&&b.up&&mode>1?'（'+gapModeName(pos,mode)+'）':'';
    const prevDigit=Number(base[2][pos]),maxGap=Math.max(prevDigit,9-prevDigit);
    const unreachable=isGap?line?.choices.filter(d=>d>maxGap):null;
    const limitNote=unreachable?.length?`${base[0]} 期${cols[pos]}为 ${prevDigit}，${cols[pos]}跨度最大为 ${maxGap}，补数 ${unreachable.join('、')} 无法作为实际跨度。`:'';
    const rule=line?.choices.length
      ?`灰行按全段${tail?'和尾原值':cols[ruleCol]}${interval}合计 ${line.before}，凑 9 补数为 ${line.choices.join(' 或 ')}。${limitNote}`:'';
    const choices=lines.map(l=>l?.choices||[]);
    const nextKey=JSON.stringify([issue,previous,base,b.start,b.dir,b.size,b.up,b.target,choices]);
    if(nextKey!==key){
      pins.clear();expanded=-1;key=nextKey;
    }
    context={choices,lines,previous,base,pos,tail};
    const row=`<tr class="trialRow" aria-label="第 ${issue} 期整号试算">
      <td title="第 ${issue} 期 · 可改百、十、个位">${issue.slice(-3)} 期试算</td>
      ${cols.map((name,j)=>{
        if(j<3)return `<td><input class="trialDigit" aria-label="试算${name}" type="text" inputmode="numeric" maxlength="1" autocomplete="off" placeholder="?"
          onfocus="this.select()" onclick="this.select()" oninput="trialEditor.type(this,${j},event)" onpaste="trialEditor.paste(event,${j})" onkeydown="trialEditor.keydown(event,${j})"></td>`;
        const cls=j===SPAN_COL?'trialSpan':gapCols.includes(j)?['trialHundred','trialTen','trialUnit'][gapCols.indexOf(j)]:'';
        return `<td class="${cls}${j===(tail?TAIL_COL:gapCols[pos])?' trialActive':''}"><button type="button" onclick="trialEditor.open(${j})"><span></span></button></td>`;
      }).join('')}<td class="gapMath"></td></tr>`;
    const note=`<div class="trialNote">
      <div class="trialBar"><div id="trialResult" role="status"></div>
        <div class="trialActions"><button type="button" onclick="trialEditor.focus(0)">改号码</button>
        <button type="button" onclick="trialEditor.reset(true)">清空</button><button type="button" onclick="trialEditor.reset(false)">重置</button></div>
      </div>
      <div id="trialChoices"></div>
      <div id="trialTotals" role="status"></div>
      <small>只需选有多个补数的列。绿色数字是你的选择，再点可取消。改黄行前三格可重算整号。</small>
      ${rule?`<small>${rule}</small>`:''}
    </div>`;
    return {row,note};
  }

  function buttons(){
    const groups=context.choices.map((list,j)=>{
      const value=pins.get(j),open=expanded===j;
      if(!open&&list.length<2&&!(j>=3&&value!=null))return '';
      const options=open&&!onlyChoices?possible[j]:list.length>1?list:[value];
      const digits=[...new Set(value!=null&&j>=3?[...options,value]:options)];
      return `<div class="trialGroup${open?' expanded':''}" role="group" aria-label="${cols[j]}可选数字">
        <b>${cols[j]}</b>${digits.map(d=>`<button type="button" id="trial-${j}-${d}" aria-label="${cols[j]}选 ${d}" aria-pressed="${value===d}" class="${list.includes(d)?'suggested':''}" onclick="trialEditor.choose(${j},${d})">${d}</button>`).join('')}
        ${open?`${onlyChoices?`<button type="button" class="link" onclick="trialEditor.open(${j})">其他数字</button>`:''}
          <button type="button" class="link" onclick="selectCell(${boardState.last-1},${j})">查看路径</button>
          <button type="button" class="link" onclick="trialEditor.open(-1)">收起</button>`:''}
      </div>`;
    });
    $('trialChoices').innerHTML=groups.join('');
  }

  // Keep the table, keyboard focus, scroll offsets and drawing overlay intact.
  function refresh(){
    const row=document.querySelector('#gridScroll .trialRow');
    if(!row)return;
    const {previous,base,pos,tail}=context;
    const {shown,code,values,pending}=solveTrial(context,pins);
    row.dataset.code=code;
    const formula=code?`${Math.max(...code)} − ${Math.min(...code)} = ${values[SPAN_COL]}`:'';
    for(let j=0;j<cols.length;j++){
      const cell=row.cells[j+1],pinned=pins.get(j)!=null;
      cell.classList.toggle('trialPinned',pinned);
      if(j<3){
        const input=cell.firstElementChild;
        input.value=shown[j]??'';
        continue;
      }
      const button=cell.firstElementChild,v=shown[j]??'–';
      const ref=j===gapCols[pos]?base:previous;
      const detail=code&&gapCols.includes(j)?`对比 ${ref[0]} 期 ${ref[2]}，${gapExpr(code,ref[2],gapCols.indexOf(j))}，`:'';
      const actual=j===SPAN_COL&&formula?formula:values?.[j];
      cell.title=pinned?`${cols[j]}自选补数 ${v}${code?' · '+code+' 的'+cols[j]+' '+actual:''}`:
        `${detail}${cols[j]} ${actual??v} · 点击选数`;
      button.title=cell.title;
      button.setAttribute('aria-label',cell.title);
      button.setAttribute('aria-expanded',String(j===expanded));
      button.firstElementChild.textContent=v;
    }
    const older=sum(previous[2])%10;
    row.cells[cols.length+1].textContent=!code?'–':tail?
      `|${older} − ${values[TAIL_COL]}| = ${Math.abs(older-values[TAIL_COL])}`:gapExpr(code,base[2],pos);
    let result=code?`号码 <b>${code}</b>　和值 <b>${sum(code)}</b>　<span>整号跨度 <b>${formula}</b></span>`
      :'请选或填写'+cols.slice(0,3).filter((_,j)=>shown[j]==null).join('、');
    if(code)result+=tail?`　和尾 <b>${values[TAIL_COL]}</b>`:
      `　${cols[pos]}跨度（对比 ${base[0].slice(-3)} 期）<b>|${code[pos]} − ${base[2][pos]}| = ${values[gapCols[pos]]}</b>`;
    $('trialResult').innerHTML=result;
    const totals=context.lines.map((line,j)=>{
      const d=pins.get(j);
      if(d==null||(!line&&j<3))return '';
      const equation=line?.before!=null?`${line.before} + ${d} = ${line.before+d}`:d;
      return `<span>${cols[j]} <b>${equation}</b></span>`;
    }).join('');
    const status=pending.length?'待选　'+pending.map(j=>cols[j]).join('、'):
      context.choices.some(list=>list.length>1)?'补数已选齐':'';
    $('trialTotals').innerHTML=(status?`<strong>${status}</strong>`:'')+totals;
    buttons();
  }

  function focus(j){
    const input=document.querySelectorAll('#gridScroll .trialDigit')[j];
    if(!input)return;
    const box=$('gridScroll');
    box.scrollLeft=0;
    input.focus();input.select();
  }
  function enter(j,value){
    pins.set(j,value);
    refresh();
    if(value!=null&&j<2)focus(j+1);
  }
  function type(input,j,event){
    if(event.isComposing)return;
    const s=input.value.normalize('NFKC');
    if(!s||/^\d$/.test(s))enter(j,s===''?null:+s);
    else{refresh();input.select()}
  }
  function paste(event,j){
    event.preventDefault();
    const s=event.clipboardData.getData('text').normalize('NFKC').trim();
    if(/^\d$/.test(s))return enter(j,+s);
    if(!/^\d{3}$/.test(s))return toast('请粘贴一位数字或完整的三位号码。');
    digits(s).forEach((v,k)=>pins.set(k,v));refresh();focus(2);
  }
  function keydown(event,j){
    if(event.key==='Backspace'&&!event.target.value&&j>0){
      event.preventDefault();focus(j-1);enter(j-1,null);
    }else if(event.key==='Enter'&&j<2){
      event.preventDefault();focus(j+1);
    }
  }
  function choose(j,d){
    if(!possible[j].includes(d))return;
    if(pins.get(j)===d)pins.delete(j);
    else pins.set(j,d);
    refresh();
    // On a narrow screen the last gap columns may be visible initially.
    // Reveal the changed cell without moving the page or hiding it under the issue.
    const grid=$('gridScroll'),cells=grid.querySelector('.trialRow').cells;
    const box=grid.getBoundingClientRect(),cell=cells[j+1].getBoundingClientRect();
    const left=cells[0].getBoundingClientRect().right;
    if(cell.left<left||cell.right>box.right){
      grid.scrollLeft+=cell.right-box.right+2;
    }
    $('trial-'+j+'-'+d)?.focus({preventScroll:true});
  }
  function open(j,suggested=false){
    expanded=expanded===j&&onlyChoices===suggested?-1:j;
    onlyChoices=suggested;
    refresh();
    if(expanded>=0){
      const group=$('trialChoices').querySelector('.expanded');
      group.scrollIntoView({block:'nearest'});
      group.querySelector('button').focus({preventScroll:true});
    }
  }
  function reset(empty){
    pins.clear();expanded=-1;
    if(empty)for(let j=0;j<3;j++)pins.set(j,null);
    refresh();
    if(empty)focus(0);
  }
  return {view,refresh,focus,type,paste,keydown,choose,open,reset};
})();


// Right-hand tables from 电子表 P6:W43. The workbook stores the records
// as strings, not formulas. Spaces mark cell boundaries, not addition terms.
const ledger=(()=>{
  const [source,notes,originalLeft,originalMarks]=[[["786 107 62 110 93 12 115 3", "17 606 103 21 3", "84 81 72 191 15"], ["131 324 511 04 53 53 42 5", "33 41 055 45", "12 514 33 2"], ["45 24 02 21 14 24 37", "75 902 354 21 44 7", "40 39 20 21 23"], ["69 35 60 21 31 36 94 1", "211 63 62 33 91", "820 65 950 116 4"], ["133 356 511 23 64 233 42", "36 12 42 32", "13 55 13 43 4"], ["10 312 34 06 35 64", "109 543 132 46 54", "45 013 03 6"], ["68 24 50 77 21 35 84 1", "59 702 62 57 23 81", "49 64 84 071 54"], ["134 431 32 24 20 413 42 4", "322 134 12 40 14 4", "29 33 22 43 2"]], ["95 121 121 131 22", "91 111 211 111 1", "954121", "923382232", "912251231"], [["766", "322", []], ["145", "589", []], ["300", "855", []], ["226", "226", [8]], ["567", "901", [0, 1]], ["370", "603", []], ["089", "089", [4]], ["784", "895", []], ["683", "249", []], ["223", "990", [0]], ["943", "610", []], ["136", "803", []], ["768", "102", [6, 10]], ["853", "075", [2, 4]], ["820", "597", [8]], ["144", "144", []], ["709", "365", [6]], ["957", "068", []], ["863", "196", []], ["953", "620", []], ["955", "622", []], ["017", "562", [9]], ["366", "699", [6]], ["295", "639", [0]], ["049", "594", []], ["117", "228", [1, 6]], ["253", "586", []], ["770", "447", [7]], ["427", "427", [5, 8]]], [[1, 1, 0], [1, 0, 1], [2, 0, 1], [3, 1, 1], [1, 2, 2], [0, 0, 1], [2, 2, 0], [1, 2, 0]]];
  const base='2026343';
  const names=['百位','十位','个位','和尾','跨度','百个跨','数根','路和'];
  const keys=[0,1,2,4,5,6,7,null];
  const circled='①②③④⑤⑥⑦⑧';
  const single=['⊗','对中','对子','落码','大小和'];
  const methods=['逐期','两期','错期'];
  const yellow=new Set(['0-0-0','3-0-6','4-0-1','7-0-1']);
  const key='shuji.3d.paper.notes.v1';
  let edits={};
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved&&typeof saved==='object'&&!Array.isArray(saved))edits=saved;
  }catch{}
  const state={open:true,thin:true,raw:true,exact:false,k:3,m:0,direction:0,start:null,stop:null,step:null,three:true,pins:{}};
  let current,model,stamp='';
  const clean=str=>String(str).replace(/\D/g,'');
  const short=id=>id.slice(-3);
  const rule=['逐期取相邻两期的差。','从截止期起，每两期配成一对。','跳过截止期，再每两期配成一对。'];
  const readValue=(s,k)=>{
    const a=digits(s),n=sum(s);
    return k<3?a[k]:k===3?n%10:k===4?span(s):k===5?Math.abs(a[0]-a[2]):
      k===6?(n?(n-1)%9+1:0):a.reduce((t,x)=>t+x%3,0);
  };
  function complement(total,exact=state.exact){
    if(total==null)return [];
    return possible[0].filter(v=>exact?total+v===9:total+v>0&&(total+v)%9===0);
  }
  const calcVals=s=>names.map((_,k)=>readValue(s,k));
  const allVals=numbers.map(calcVals);
  const wayNames=['↙ 左斜','↓ 垂直','↘ 右斜'];
  // The right registers use three actual rows, with one column per digit.
  // Never pad a short row or skip to a different digit to finish a line.
  function trace(group,m,i,dir,exact){
    const points=group.map((_,r)=>[r,i+(r-m)*dir]);
    if(points.some(([r,x])=>!group[r].items[x]))return null;
    const values=points.map(([r,x])=>group[r].items[x].v);
    const total=sum(values);
    return {points,values,total,choices:complement(total,exact)};
  }
  function crossings(group,pin,exact){
    function at(m,i){
      const lines=[-1,0,1].map(d=>trace(group,m,i,d,exact));
      return {m,i,lines,count:lines.filter(Boolean).length};
    }
    if(pin&&group[pin.m]?.items[pin.i])return {...at(pin.m,pin.i),manual:true};
    let best=null;
    group.forEach(({items},m)=>items.forEach((item,i)=>{
      if(!item.mark)return;
      const a=at(m,i);
      if(!best||a.count>best.count||(a.count===best.count&&i>best.i))best=a;
    }));
    return best||{m:-1,i:-1,lines:[null,null,null],count:0};
  }
  function trial(sheet,pins={},exact=false){
    const {from,blocks}=sheet,[id,day,code]=data[from];
    const issue=data[from-1]?.[0]||(day.endsWith('12-31')?String(+id.slice(0,4)+1)+'001':String(+id+1));
    const areas=blocks.map((group,k)=>crossings(group,pins[k],exact));
    const cuts=areas.map(a=>[...new Set(a.lines.flatMap(l=>l?.choices||[]))].sort());
    const base=allVals[+code],valid=areas.reduce((n,a)=>n+a.count,0);
    const enough=data.length-from>=15;
    const pool=valid&&enough&&cuts.some(c=>c.length)?numbers.filter((s,n)=>cuts.every((cut,k)=>{
      const v=allVals[n][k];
      return !cut.includes(k===7?v:Math.abs(v-base[k]));
    })):[];
    return {areas,cuts,valid,enough,issue,pool,picks:ranked(from,pool)};
  }
  function running(items,exact,thin=state.thin){
    let total=0,begin=0;
    items.forEach((t,i)=>{
      total+=t.v;
      t.acc=total;
      if(total>0&&(exact?total===9:total%9===0)&&(!thin||t.v!==0&&t.v!==9)){
        t.mark=total;
        for(let j=begin;j<=i;j++)items[j].under=true;
        begin=i+1;
      }
    });
    return {items,total:items.length?total:null,choices:items.length?complement(total,exact):[]};
  }
  // Align all three histories at their right ends. On each new draw the
  // two alternating rows trade places so row 2 always includes the latest.
  function build(rows,from,raw,exact,fixedWindow=false){
    // The comparison uses the same row lengths and automatic markers at every cutoff.
    const pivot=fixedWindow?-1:rows.findIndex(r=>r[0]===base);
    const dated=pivot>=from,extra=dated?pivot-from:0;
    const original=raw&&dated;
    const blocks=source.map((group,k)=>group.map((_,m)=>{
      const origin=m&&extra%2?3-m:m;
      const seed=group[origin].split(' '),length=clean(group[origin]).length;
      const stride=m?2:1, offset=+(m===2),last=from+offset;
      const plus=m?Math.floor((extra+(m===1?1:0))/2):extra;
      const items=[];
      const right=length+plus;
      const layout=seed.flatMap((word,c)=>[...word].map((s,j)=>({s:+s,c,break:j===0})));
      for(let n=0;n<right;n++){
        const row=last+(right-1-n)*stride;
        if(row+(k===7?0:1)>=rows.length)continue;
        const s=rows[row][2],a=readValue(s,k),b=k===7?null:readValue(rows[row+1][2],k);
        const actual=b===null?a:Math.abs(a-b);
        const ref=dated?layout[n]:null;
        items.push({row,a,b,actual,ref:ref?.s,v:original&&ref?ref.s:actual,
          diff:!!ref&&ref.s!==actual,cut:ref?.break??(n===length||(n-length)%2===0),
          yellow:!!ref&&yellow.has([k,origin,ref.c].join('-')),
          addr:ref?String.fromCharCode(80+ref.c)+(6+5*k+origin):'',fresh:dated&&n>=length});
      }
      return {...running(items,exact,fixedWindow||state.thin),origin,seed:group[origin],k,m};
    }));
    return {from,blocks,dated,extra,original,pivot,issue:rows[from][0]};
  }
  function reference(t,k){
    if(!t)return '';
    const s=data[t.row][2],id=data[t.row][0];
    const detail=k===7?`${id} 期 ${s}，路和 ${digits(s).map(d=>d%3).join(' + ')} = ${t.actual}`:
      `${data[t.row+1][0]} → ${short(id)} 期　|${t.b} − ${t.a}| = ${t.actual}`;
    return detail+(t.ref!=null?`　${t.addr} 原记 ${t.ref}`:'');
  }
  function sumText(total,choices){
    if(total==null)return '期数不足';
    return choices.map(d=>`${total} + ${d} = ${total+d} = 9 × ${(total+d)/9}`).join('　')||`合计 ${total}，无法再补到 9`;
  }
  function sideRows(){
    // Only extend the two event sequences with a reproducible interpretation.
    // A leading 9 is kept exactly as written. Never use newer draws in a replay.
    const auto=single.map(()=>[]);
    const pair=i=>new Set(data[i][2]).size===2;
    const big=i=>sum(data[i][2])>=14;
    for(let i=model.pivot-1;i>=current;i--){
      if(pair(i)){
        let j=i+1;while(j<data.length&&!pair(j))j++;
        if(j<data.length)auto[2].push({n:j-i-1,label:`${data[j][0]} 与 ${data[i][0]} 两次对子之间`});
      }
      if(big(i)!==big(i+1)){
        let j=i+1;while(j<data.length&&big(j)===big(i+1))j++;
        if(j<data.length)auto[4].push({n:j-i-1,label:`${data[j-1][0]} 至 ${data[i+1][0]} 期连续${big(i+1)?'大':'小'}和`});
      }
    }
    return single.map((name,k)=>{
      const s=notes[k],given=s.split(' ').flatMap(word=>[...word].map((d,i)=>({v:+d,cut:!i})));
      const extension=auto[k].map(o=>({v:o.n,tip:o.label,cut:true,fresh:true}));
      const raw=clean(edits[k]||'').slice(0,80);
      const added=[...raw].map(d=>({v:+d,manual:true}));
      return {...running([...given,...extension,...added],state.exact),name,raw,extra:extension.length};
    });
  }
  function reset(){
    Object.assign(state,{start:null,stop:null,step:null});
  }
  function selected(){
    const {k,m,step,direction,start,stop}=state;
    const block=model.blocks[k],items=block[m].items,t=items[step]||items.at(-1);
    let points=[],warning='';
    if(Math.abs(direction)===1||direction===3){
      const line=t&&trace(block,m,items.indexOf(t),direction===3?0:direction,state.exact);
      if(line)points=line.points;
      else warning='这条线不足三格，请从有数字的地方重新选。';
    }else{
      let a=0,b=items.length-1;
      if(direction===2&&start!=null){
        a=Math.min(start,stop??start);b=Math.max(start,stop??start);
        if(stop==null)warning='已选起点，再点同一行的终点。';
      }
      for(let i=a;i<=b;i++)points.push([m,i]);
    }
    const values=points.map(([r,i])=>block[r].items[i].v);
    const total=values.length?sum(values):null;
    return {points,values,total,t,warning,choices:complement(total)};
  }
  function digit(t,attrs='',cls=''){
    const classes=[t.cut?'boundary':'',t.under?'under':'',t.mark?'nine':'',t.diff?'different':t.yellow?'verify':'',t.fresh?'continued':'',t.manual?'manual':'',cls].join(' ');
    const hint=t.tip||`累计 ${t.acc}${t.mark?' = 9 × '+t.mark/9:''}`;
    return `<button type="button" class="pwDigit ${classes}" ${attrs} title="${hint}"><span>${t.v}</span></button>`;
  }
  function eqCard(sel){
    const {k,m,direction}=state;
    const {t,values,total,choices,warning}=sel;
    const line=model.blocks[k][m];
    const msg=direction===1?'右下三格':direction===-1?'左下三格':direction===3?'垂直三格':direction===2?'选段':methods[m]+'整行';
    const change=t?.diff?`<span class="pwDiff">${t.addr} 记 ${t.ref}，重算 ${t.actual}</span>`:'';
    const last=k===7?'各位除以 3 的余数相加，直接记数。':rule[m]+'相减取绝对值。';
    return `<div class="pwCalc" aria-live="polite">
      <div class="pwInline"><strong>${names[k]} · ${msg}</strong>
       <select aria-label="小表取数方向" onchange="ledger.direction(+this.value)">${opts([[0,'整行累计'],[2,'手选一段'],[-1,'↙ 左下三格'],[3,'↓ 垂直三格'],[1,'↘ 右下三格']],direction)}</select></div>
      ${warning?`<p class="pwWarn">${warning}</p>`:''}
      ${values.length?`<p class="pwExpression">${values.join(' + ')} = <b>${total}</b></p><b class="pwEquation">${sumText(total,choices)}</b>`:''}
      ${t?`<div class="pwTrace"><span>${reference(t,k).split('　'+t.addr+' 原记')[0]} ${change}</span><button class="link" onclick="ledger.locate()">定位左表</button></div>`:'<p>没有足够的历史记录。</p>'}
      <details><summary>${last}${model.dated?'　核对原表':''}</summary>
        ${k===6?'数根取和值反复相加到一位。':k===5?'百个跨取百位与个位之差的绝对值。':''}
        ${model.dated?`<p>电子表第 ${6+k*5+line.origin} 行　<b>${line.seed}</b></p>
        <p>重算同段　<b>${line.items.filter(d=>!d.fresh).map(d=>d.actual).join('')}</b></p>
        ${line.items.filter(d=>d.diff).map(d=>`<button class="pwMismatch" onclick="ledger.point(${k},${m},${line.items.indexOf(d)},true)">${reference(d,k)}</button>`).join('')||'这一行与原记一致。'}`:''}
      </details>
    </div>`;
  }

  function trialSummary(result){
    const {issue,areas,cuts,valid,picks,pool,enough}=result;
    const problem=!enough?'需至少 15 期记录。':!valid?'没有完整的三格连线。':!cuts.some(c=>c.length)?'没有可用补数。':'没有同时符合条件的号码。';
    const changed=Object.keys(state.pins).length;
    const past=current>0?data[current-1][2]:null;
    const bins=[1,2,3].map(pos=>freq(data.slice(current,current+15),pos));
    const missing=areas.flatMap((a,k)=>a.lines.flatMap((l,j)=>l?[]:[{k,j}]));
    return `<section class="triSummary" aria-label="三向红线试算">
      <div class="pwInline"><h3>第 ${issue} 期 · 右图试算</h3><small>${model.original?'原表续算':'开奖重算'}</small></div>
      ${picks.length?`<div class="triPicks">${picks.map(s=>`<b>${s}</b>`).join('')}</div>`:`<p class="pwWarn">${problem}</p>`}
      <div class="triMeta">${valid} / 24 条完整${picks.length?'　保留 '+pool.length+' 组　取频次前 '+picks.length+' 组':''}</div>
      <button class="link triTest" onclick="go(10)">七格＋三向回测 ${icon('arrow')}</button>
      ${past&&picks.length?`<p>该期实开 <b>${past}</b>，${picks.includes(past)?'进入试算组':'未进入试算组'}。</p>`:''}
      <details class="pwHelp"><summary>查看频次排名、排除值和取数规则</summary>
        ${picks.length?`<table class="triRank" aria-label="近15期同位频次"><thead><tr><th>序</th><th>模拟号</th><th>百位</th><th>十位</th><th>个位</th><th>合计</th></tr></thead><tbody>
        ${picks.map((s,i)=>{
          const counts=digits(s).map((v,j)=>bins[j][v]);
          return `<tr><td>${i+1}</td><td><b>${s}</b></td>${counts.map(n=>`<td>${n}</td>`).join('')}<td><b>${sum(counts)}</b></td></tr>`;
        }).join('')}</tbody></table>`:''}
        <p>八区排除值 · 点区域名定位红线</p>
        <div class="triCuts">${areas.map((a,k)=>`<button onclick="document.getElementById('pwB${k}').scrollIntoView({block:'center'})">${circled[k]} ${names[k]}<b>${cuts[k].join('、')||'–'}</b></button>`).join('')}</div>
        <p>每区先选能连出最多完整线的红线末格，同样多时选最右一格。三条线从上向下读，每行取一位，缺格跳过。小表没有差百、差十、差个列。</p>
        <p>每条线独立求和，排除可补成${state.exact?'9':'9 的正倍数'}的数。同区补数合并去重。第①–⑦区筛选候选值与上期对应值的绝对差，第⑧区直接筛选路和。⑦和⑧暂按数根和路和解释。</p>
        <p>从 000 至 999 逐组检查，按截至 ${model.issue} 期的近 15 期同位频次之和排序，同分取小号。右图独立试算，不改首页存档。历史吻合不代表预测有效。</p>
      </details>
      <div class="pwInline triHint"><span>${changed?'已手选 '+changed+' 区，可点红心恢复自动。':'点数字换交点，缺格的线跳过。'}</span>
      ${missing.length===1?`<button class="link" onclick="document.getElementById('pwB${missing[0].k}').scrollIntoView({block:'center'})">${circled[missing[0].k]} ${wayNames[missing[0].j]}缺格</button>`:''}
      ${changed?'<button class="link" onclick="ledger.auto()">全部自动</button>':''}</div>
    </section>`;
  }
  function pathSVG(width,lines){
    if(!lines.length)return '';
    return `<svg aria-hidden="true" viewBox="0 0 ${width} 3" preserveAspectRatio="none">${lines.map(({points})=>
      `<line x1="${points[0][1]+0.5}" y1=".5" x2="${points[2][1]+0.5}" y2="2.5" vector-effect="non-scaling-stroke" />`).join('')}</svg>`;
  }
  function equations(area,k){
    if(area.i<0)return '<p class="pwInfo">没有红线末格，点数字可手选交点。</p>';
    return `<div class="triLines">${area.lines.map((line,i)=>{
      const name=wayNames[i];
      if(!line)return `<div class="triEmpty"><strong>${name}</strong><span>缺格</span><small>未计入</small></div>`;
      const {values,total,choices}=line;
      return `<div title="${sumText(total,choices)}"><strong>${name}</strong>
        <span>${values.join(' + ')} = ${total}</span>
        <small>${choices.length?'补 '+choices.join('/')+' → '+choices.map(d=>total+d).join('/'):'无补数'}</small></div>`;
    }).join('')}</div>
    ${area.manual?`<div class="pwInline triManual"><span>第 ${area.m+1} 行第 ${area.i+1} 格</span><button class="link" onclick="ledger.auto(${k})">恢复自动</button><button class="link" onclick="ledger.top()">看结果 ↑</button></div>`:''}`;
  }
  function mini(group,k,sel,area){
    const active=!area&&k===state.k;
    const count=group.flatMap(r=>r.items).filter(t=>t.diff).length;
    const diag=active&&(Math.abs(state.direction)===1||state.direction===3);
    const width=Math.max(1,...group.map(r=>r.items.length));
    const paths=area?area.lines.filter(Boolean):diag&&sel.points.length===3?[sel]:[];
    const at=area?paths.flatMap(l=>l.points):active?sel.points:[];
    const isIn=(m,i)=>at.some(([r,x])=>r===m&&i===x);
    const lines=group.map(({items},m)=>`<div class="pwDigits">
      ${items.map((t,i)=>{
        const tip=reference(t,k)+' · 累计 '+t.acc+(t.mark?' = 9 × '+t.mark/9:'');
        const anchor=area?.m===m&&area.i===i;
        const cls=anchor?'triAnchor':isIn(m,i)?(area?'triNode':diag?'pwSlash':'pwIn'):'';
        const picked=active&&state.m===m&&sel.t===t;
        return digit({...t,tip},`aria-label="${names[k]} 第${m+1}行第${i+1}格 ${tip}" ${area?'aria-pressed="'+anchor+'"':''} data-x="${i}" onclick="ledger.${area?'pin':'point'}(${k},${m},${i})"`,cls+(picked?' pwPicked':''));
      }).join('')}
      ${items.length?'':'<small>期数不足</small>'}
    </div>`).join('');
    const label=k===5?'百位与个位的跨度':k===6?'暂按数根差值':k===7?'暂按路和原值':'相邻两期的'+names[k]+'之差';
    return `<section class="pwBlock ${area?'triBlock':active?'chosen':''}" id="pwB${k}" aria-label="${circled[k]} ${names[k]}小表">
      <div class="pwInline"><button title="${label}" class="pwLabel" onclick="ledger.row(${k},0)">${circled[k]} ${names[k]}</button>
      ${count?`<button class="pwDiff" onclick="ledger.mismatch(${k})">${count} 处差异</button>`:''}
      <small>${k===7?'直接记数':'取差'}<i>累计</i><i>补数</i></small></div>
      <div class="pwMatrix">
        <div class="pwNames">${group.map((r,m)=>`<button onclick="ledger.row(${k},${m})" aria-label="${names[k]}${methods[m]}整行" aria-pressed="${active&&m===state.m}">${methods[m]}</button>`).join('')}</div>
        <div class="pwScroll"><div class="pwGrid" style="--cols:${width}">${lines}${pathSVG(width,paths)}</div></div>
        <div class="pwTotals">${group.map(({total,choices},m)=>`<button title="${sumText(total,choices)}" onclick="ledger.row(${k},${m})"><b>${total??'–'}</b><strong>${choices.join('/')||'–'}</strong></button>`).join('')}</div>
      </div>${area?equations(area,k):active?eqCard(sel):''}
    </section>`;
  }
  function bottom(){
    if(!model.dated)return '<p class="pwInfo">底部五行从第 2026343 期原表开始记录，早期回看不使用这些数。</p>';
    const records=sideRows();
    return `<section class="pwBottom"><div class="pwInline"><h3>单行记录</h3><small>原表续写<i>累计</i><i>补数</i></small></div>
      ${records.map(({name,items,raw,total,choices,extra},k)=>`<div class="pwSingle">
         <button class="pwName" aria-label="编辑${name}续写" onclick="ledger.edit(${k})">${name}</button>
         <div class="pwScroll"><div class="pwDigits">${items.map(t=>digit(t,`onclick="ledger.edit(${k})"`)).join('')}</div></div>
         <button class="pwResult" title="${sumText(total,choices)}" onclick="ledger.edit(${k})"><b>${total}</b><strong>${choices.join('/')||'–'}</strong></button>
         <div id="pwEdit${k}" hidden><b>${sumText(total,choices)}</b>
          <p>原记 ${notes[k]}${extra?'，自动续写 '+extra+' 项':''}</p>
          <form onsubmit="event.preventDefault();ledger.save(${k},this.elements.additions.value)">
            <input aria-label="${name}手动续写" inputmode="numeric" name="additions" value="${raw}" placeholder="逐个输入续写数字" maxlength="80">
            <button class="btn primary">保存</button><button type="button" class="link" onclick="ledger.edit(${k})">收起</button>
          </form>
         </div></div>`).join('')}
      <p class="pwInfo">点任一行可续写，保存在本浏览器。⊗、对中、落码暂按原记手动续写。对子暂记两次组三之间的期数，大小和暂记和值连续为大（≥14）或小（≤13）的期数，切换大小后再入表。</p>
    </section>`;
  }
  function content(){
    const issue=data[current][0];
    if(stamp!==issue){reset();state.pins={};state.direction=0;stamp=issue}
    model=build(data,current,state.raw,state.exact);
    const sel=selected();
    const result=state.three?trial(model,state.pins,state.exact):null;
    const msg=model.dated?(model.original?'保留原记':'按开奖复算')+(model.extra?'，已续算 '+model.extra+' 期':''):'按原表各行长度回看，期数不够时只取已有数据';
    return `<div class="pwHead"><div class="pwInline">${title('list','凑 9 小表')}<button class="link" onclick="ledger.toggle(false)">收起小表</button></div>
      <div class="pwInline pwDate"><span>截至 <b>${issue}</b> 期 · ${data[current][2]}</span>
      <div><button aria-label="小表往前一期" ${current===data.length-1?'disabled':''} onclick="ledger.jump(${current+1})">‹</button>
      <button aria-label="小表查看最新" onclick="ledger.jump(0)">回最新</button>
      <button aria-label="小表往后一期" ${current===0?'disabled':''} onclick="ledger.jump(${current-1})">›</button></div></div>
      <div class="pwInline pwSettings"><div class="tabs">
        <button class="${model.original?'on':''}" aria-pressed="${model.original}" ${model.dated?'':'disabled'} onclick="ledger.source(true)">原表续算</button>
        <button class="${!model.original?'on':''}" aria-pressed="${!model.original}" onclick="ledger.source(false)">开奖重算</button>
      </div><select aria-label="小表补数条件" onchange="ledger.exact(this.value==='9')">${opts([[0,'9 的倍数'],[9,'恰好为 9']],state.exact?9:0)}</select></div>
      <div class="pwCompare pwInline"><button class="link" onclick="go(8)">分歧核对 ${icon('arrow')}</button><label><input type="checkbox" ${state.thin?'checked':''} onchange="ledger.thin(this.checked)">0、9 不另画线</label></div>
      <div class="triMode" role="group" aria-label="右图连线模式">
        <button aria-pressed="${state.three}" onclick="ledger.mode(true)">三向红线</button>
        <button aria-pressed="${!state.three}" onclick="ledger.mode(false)">逐行核对</button></div>
      ${result?trialSummary(result):''}
      <p class="pwInfo">${msg}。${result?'红心是交点，三条线分别求和。':'点数字核对取数，点行名看整行。'}<u>红线</u>标出凑成的整段，<em>黄色</em>为差异或原表待核处。</p>
      <details class="pwHelp"><summary>取数和连线说明</summary><p>原表为 2026315 至 2026343 期。每个数字算一项，竖线保留原格分组。每行从左向右加，累计达到目标就画一段红线。勾选「0、9 不另画线」后，0 和 9 仍参与计算，右端列出整行累计和 0–9 中可补的数。正倍数可补 0 或 9，合计为零只能补 9。</p>
      <p>第一行逐期相减。第二行从所选期往前两期一组。第三行跳过所选期后两期一组。均按时间从早到晚排列。第 ⑦、⑧ 区标题原表不清，暂用数根差、路和原值。三向红线按上、中、下三行取数。点行名可单独查看左斜、垂直或右斜。换期或切换计算规则后恢复自动选点。</p>
      <p>按末项与原表截止期对齐，保留各行原有长度。新开奖后两组交替换行。重算只替换上面八区的值，历史记录不含未来开奖。小表仅作试算，保留原有 5 组。</p></details>
      </div>${model.blocks.map((group,k)=>mini(group,k,sel,result?.areas[k])).join('')}${bottom()}
      <div class="pwFoot"><button class="link" onclick="ledger.top()">回到小表顶部 ↑</button><button class="link" onclick="ledger.left()">回到斜线方格图</button></div>`;
  }
  function view(from){
    current=from;
    return state.open?`<section class="card paperWing" id="paperWing" aria-label="右侧凑9小表">${content()}</section>`:'';
  }
  function top(){$('paperWing')?.scrollIntoView({block:'start'})}
  function left(){$('gridScroll')?.scrollIntoView({block:'center'})}
  function toggle(open){
    state.open=open;
    changeBoard({},false);
    if(open)top();
    else left();
  }
  function jump(i){
    if(!i){turnSheet(0)}
    else boardJump(i);
    top();
  }
  function clearSource(){
    document.querySelectorAll('.pwSource').forEach(e=>e.classList.remove('pwSource'));
  }
  function locate(){
    const t=selected().t;if(!t)return;
    const last=state.k===7?t.row:t.row+1;
    if(last>boardState.first){
      const focused=current;
      const needed=last-boardState.last+1;
      const n=[30,50,100,200,500].find(x=>x>=needed);
      if(n)changeBoard({range:n,until:data[boardState.last][0],end:focused},false);
      else changeBoard({range:Math.max(50,last-focused+1),until:data[focused][0],end:focused},false);
    }
    const targets=[];
    clearSource();
    for(let i=t.row;i<=last;i++){
      const tr=$('gridScroll').querySelector('tr[data-issue="'+data[i][0]+'"]');
      if(!tr)continue;
      for(const c of state.k===7?[0,1,2]:[keys[state.k]]){
        const btn=tr.cells[c+1].querySelector('button');
        btn.classList.add('pwSource');targets.push(btn);
      }
    }
    if(!targets.length)return toast('对照期超出当前范围，请扩大左表期数。');
    const box=$('gridScroll'),r=targets[0].getBoundingClientRect(),bounds=box.getBoundingClientRect();
    box.scrollTop+=r.top-bounds.top-bounds.height*.5;
    box.scrollLeft+=r.left-bounds.left-bounds.width*.5;
    left();
  }
  function update(anchor,scrollEnd=false){
    const root=$('paperWing'),old=$(anchor)?.getBoundingClientRect().top;
    const scrolls=[...root.querySelectorAll('.pwScroll')].map(el=>el.scrollLeft);
    clearSource();
    root.innerHTML=content();
    root.querySelectorAll('.pwScroll').forEach((el,i)=>el.scrollLeft=scrollEnd?el.scrollWidth:scrolls[i]);
    if(old!=null)window.scrollBy(0,$(anchor).getBoundingClientRect().top-old);
    if(state.three){centerCrossings();return}
    const grid=root.querySelector('.chosen .pwScroll');
    const chosen=grid?.querySelector('.pwPicked');
    if(chosen){
      const r=chosen.getBoundingClientRect(),a=grid.getBoundingClientRect();
      if(r.left<a.left||r.right>a.right)grid.scrollLeft+=r.left-a.left-a.width/2;
    }
  }
  function centerCrossings(){
    document.querySelectorAll('#paperWing .triAnchor').forEach(btn=>{
      const el=btn.closest('.pwScroll');
      if(el.scrollWidth>el.clientWidth)el.scrollLeft=btn.offsetLeft+(btn.offsetWidth-el.clientWidth)/2;
    });
  }
  function pin(k,m,i){
    const old=state.pins[k];
    if(old?.m===m&&old.i===i)delete state.pins[k];
    else state.pins[k]={m,i};
    update('pwB'+k);
  }
  function auto(k){
    if(k==null)state.pins={};else delete state.pins[k];
    update(k==null?'paperWing':'pwB'+k);
  }
  function mode(three){
    state.three=three;
    update('paperWing');
  }
  function row(k,m){
    reset();Object.assign(state,{k,m,direction:0,three:false});
    update('pwB'+k);
  }
  function point(k,m,i,one=false){
    state.three=false;
    const same=state.k===k&&state.m===m;
    if(one)state.direction=0;
    if(state.direction===2){
      if(!same||state.start==null||state.stop!=null){state.start=i;state.stop=null}
      else state.stop=i;
    }
    Object.assign(state,{k,m,step:i});
    update('pwB'+k);
  }
  function direction(d){
    reset();state.direction=d;
    if(Math.abs(d)===1||d===3){
      const dir=d===3?0:d;
      const group=model.blocks[state.k];
      const end=Math.min(...group.map((r,y)=>r.items.length-1-y*dir));
      state.step=end+state.m*dir;
    }
    update('pwB'+state.k);
  }
  function mismatch(k){
    const group=model.blocks[k],m=group.findIndex(r=>r.items.some(t=>t.diff));
    if(m<0)return;
    point(k,m,group[m].items.findIndex(t=>t.diff),true);
    $('pwB'+k).querySelector('details').open=true;
  }
  function edit(k){
    const el=$('pwEdit'+k);el.hidden=!el.hidden;
    if(!el.hidden)el.scrollIntoView({block:'nearest'});
  }
  function save(k,str){
    const input=str.normalize('NFKC').trim();
    if(!/^\d*$/.test(input))return toast('续写只接受数字 0–9。');
    edits[k]=input;
    let ok=true;
    try{localStorage.setItem(key,JSON.stringify(edits))}catch{ok=false}
    update('pwEdit'+k);edit(k);
    toast(ok?'续写已保存，原表保留不变':'续写暂存本页，浏览器未能保存');
  }
  function mount(){
    document.querySelectorAll('#paperWing .pwScroll').forEach(el=>el.scrollLeft=el.scrollWidth);
    if(state.three)centerCrossings();
  }
  function enter(){
    state.open=true;state.three=true;
    boardState.col=TAIL_COL;boardState.up=true;redSlope.enabled=true;
    boardState.end=forecast.at?data.findIndex(r=>r[0]===forecast.at):-1;
    boardState.range=50;boardState.until=forecast.at;boardState.match=null;
    go(4);
  }

  // Freeze the comparison at the last date in the workbook. Never append a
  // later draw to these counts, even if the live tables have advanced.
  function inspect(){
    const pivot=data.findIndex(r=>r[0]===base);
    if(pivot<0||originalLeft.some(([s],i)=>data[pivot+28-i]?.[2]!==s))return null;
    const orig=build(data,pivot,true,false).blocks,calc=build(data,pivot,false,false).blocks;
    const mismatches=[],lines=[],entries=[],markers=[],left=[];
    orig.flat().forEach(r=>{
      const {k,m,items}=r,other=calc[k][m];
      const set=items.filter(t=>t.diff);
      const label=circled[k]+names[k]+' · '+methods[m];
      const count=items.filter(t=>t.acc>0&&t.acc%9===0&&t.v!==0&&t.v!==9).length;
      const baseMarks=items.filter(t=>t.acc>0&&t.acc%9===0).length;
      markers.push({k,m,count,baseMarks,n:originalMarks[k][m],label});
      entries.push(...items.map(t=>({...t,k,m})));
      if(!set.length)return null;
      const pre=items.slice(0,set.length).every(t=>t.diff);
      const index=items.findLastIndex(t=>t.diff);
      const out={k,m,label,set,pre,at9:pre&&set.at(-1).v===9,tail:items.length-index-1,
        old:r,new:other,len:items.length,first:items.indexOf(set[0]),index};
      for(const t of set){
        const i=t.row,d=data[i],f=data[i+1];
        const cross=m===0?[orig[k][1],orig[k][2]].flatMap(g=>g.items).find(e=>e.row===i):orig[k][0].items.find(e=>e.row===i);
        mismatches.push({...t,k,m,label,pre,idx:items.indexOf(t),which:lines.length,issue:d[0],before:k===7?'':f[0],
          draws:k===7?d[2]:f[2]+' → '+d[2],eq:k===7?digits(d[2]).map(v=>v%3).join(' + ')+' = '+t.actual:`|${t.b} − ${t.a}| = ${t.actual}`,
          cross:cross?cross.addr+' 记 '+cross.v:'–'});
      }
      lines.push(out);
    });
    const acc=paperCols.map(()=>0);
    originalLeft.forEach(([num,diff,marked],i)=>{
      const id='2026'+(315+i),a=digits(num),s=sum(num);
      const cells=[...a,Math.floor(s/10),s%10,span(num),Math.abs(a[0]-a[2]),s?(s-1)%9+1:0,...digits(diff)];
      cells.forEach((v,k)=>{
        acc[k]+=v;
        const mult=acc[k]>0&&acc[k]%9===0;
        left.push({id,k,name:k===4?'和尾':paperCols[k],addr:String.fromCharCode(67+k)+(i+6),v,total:acc[k],
          actual:marked.includes(k),mult,estimated:mult&&k!==3&&v!==0&&v!==9});
      });
    });
    const pairs=entries.filter(e=>e.m!==0&&e.k<7);
    const compare=(pool,fn)=>[pool.filter(e=>e.v===fn(e)).length,pool.length];
    const comparison=[1,2,3].map(lag=>compare(pairs,t=>Math.abs(t.a-readValue(data[t.row+lag][2],t.k))));
    // Test one interpretation of the leading 9. Look backward along the
    // same alternating lane, strictly within the workbook, for the nearest
    // multi-term block ending here that can be represented by a 9.
    const joins=lines.filter(v=>v.at9).map(v=>{
      const p=v.set.at(-1).row,k=v.k,seq=[];
      for(let i=p;i+Number(k!==7)<=pivot+28;i+=2){
        const a=readValue(data[i][2],k);
        seq.unshift(k===7?a:Math.abs(a-readValue(data[i+1][2],k)));
        const total=sum(seq);
        if(seq.length>1&&total>0&&total%9===0)return {label:v.label,end:data[p][0],seq,total};
      }
      return {label:v.label,end:data[p][0],seq,total:null};
    });
    const route=entries.filter(e=>e.k===7),root=entries.filter(e=>e.k===6);
    return {mismatches,lines,entries,markers,left,comparison,pivot,joins,
      root:compare(root,e=>e.actual),rootOther:compare(root,e=>e.a),
      route:compare(route,e=>e.actual),routeOther:compare(route,e=>Math.abs(e.a-readValue(data[e.row+1][2],7)))};
  }
  const auditState={filter:-1};
  function csv(){
    const q=inspect();if(!q)return;
    const d=x=>x.choices.join('/');
    download(q.mismatches.map(t=>{
      const line=q.lines[t.which];
      return [t.label,t.addr,t.idx+1,t.before,t.issue,'号码 '+t.draws,t.eq,t.v,t.actual,t.cross,
        line.old.total,line.new.total,'补 '+d(line.old),'补 '+d(line.new),t.pre?'行首连续差异':'行中单点差异'];
    }),'原表分歧核对_2026315-2026343',['区域与行','原表格','行内序号','前期','本期','开奖','按规则计算','原记','重算','另一行对照','原行累计','重算累计','原行补数','重算补数','位置']);
  }
  function openDetail(k,m,i){
    state.open=true;state.raw=true;state.exact=false;
    Object.assign(boardState,{col:TAIL_COL,up:true,end:data.findIndex(r=>r[0]===base),range:50,until:base,match:null});
    redSlope.enabled=true;
    if(location.hash!=='#diagonal')history.pushState(null,'','#diagonal');
    render();point(k,m,i,true);
    $('pwB'+k).querySelector('details').open=true;
    $('pwB'+k).scrollIntoView({block:'center'});
  }
  function originalLines(){
    state.open=true;
    Object.assign(boardState,{range:29,until:base,start:'2026315',dir:0,up:false,end:-1,col:5,target:0,redMode:4});
    history.pushState(null,'','#diagonal');render();left();
  }
  function filter(k){
    auditState.filter=k;
    const table=$('auditTable');
    table.querySelectorAll('tbody tr').forEach(r=>r.hidden=k!==-1&&Number(r.dataset.which)!==k);
    $('auditChoice').value=String(k);
    $('auditCount').textContent=Array.from(table.querySelectorAll('tbody tr')).filter(r=>!r.hidden).length+' 处';
    $('auditList').scrollIntoView({block:'start'});
  }
  function audit(){
    const q=inspect();
    if(!q)return '<section class="card">第 2026315–2026343 期与 Excel 左表不一致或期数不足，暂停原表比对。</section>';
    const {mismatches:bad,lines,entries,markers,left:sourceCells}=q;
    const front=bad.filter(t=>t.pre),omitted=sourceCells.filter(e=>e.mult&&!e.actual);
    const totals=sourceCells.filter(e=>e.mult).length,actual=sourceCells.filter(e=>e.actual).length;
    const count=markers.filter(e=>e.count===e.n).length;
    const common=bad.filter(t=>t.cross!=='–');
    const rate=([a,b])=>`${a} / ${b}（${(100*a/b).toFixed(1)}%）`;
    const lastDiff=Math.max(...front.map(t=>+t.issue));
    const late=entries.filter(t=>t.m>0&&+data[t.row][0]>lastDiff);
    const z=a=>a.choices.join('/');
    const pos=v=>v.pre?`开头 ${v.set.length} 项`:`第 ${v.index+1} 项`;
    const selected=auditState.filter;
    const mismatchRow=(t)=>`<tr data-which="${t.which}" ${selected!==-1&&selected!==t.which?'hidden':''}>
      <td><button class="link" title="定位到右侧小表" onclick="ledger.openDetail(${t.k},${t.m},${t.idx})">${t.label} ↗</button></td>
      <td>${t.addr} · 第 ${t.idx+1} 项</td><td>${t.before?short(t.before)+' → ':''}${short(t.issue)}</td><td>${t.draws}</td>
      <td>${t.eq}</td><td class="auBad">${t.v}</td><td class="auGood">${t.actual}</td><td>${t.cross}</td></tr>`;
    return `<div class="paperAudit">
      <section class="card auLead">
        <div class="pwInline">${title('list','原表核对结果')}<span class="tag">电子表 · 第 315–343 期</span></div>
        <div class="auStats">${[['已核对数字',entries.length,'右侧 8 区 × 3 行'],['与原记一致',entries.length-bad.length,percent((entries.length-bad.length)/entries.length)+' 为记录一致率'],['有分歧',bad.length,'涉及 '+lines.length+' 行'],['集中在行首',front.length,'另 1 处在跨度行中']].map(([name,n,sub])=>`<div><small>${name}</small><b>${n}</b><small>${sub}</small></div>`).join('')}</div>
        <p><b>最值得先核对的是第 337 期跨度。</b>第 336 期 017 的跨度为 7，第 337 期 366 的跨度为 3，差值是 4。逐期行 T26 的「64」首位记了 6，两期行 R27 的「42」首位记了 4。这个 4 同时得到开奖和另一行支持。改按 4 计算，整行累计从 57 变为 55，补数从 6 变为 8。</p>
        <div class="auJump"><button onclick="ledger.openDetail(4,0,11)">看 T26 原格 ↗</button><button onclick="ledger.filter(-1)">逐项明细 ↓</button><button onclick="$('auMarks').scrollIntoView()">红线核对 ↓</button></div>
      </section>
      <section class="card panel">
        <div class="pwInline">${title('bars','分歧集中在哪几行')}<small>累计与补数均按整行计算</small></div>
        <div class="auScroll"><table><thead><tr><th>右侧小表</th><th>分歧位置</th><th>原记 → 重算</th><th>后续连续一致</th><th>行累计</th><th>补数变化</th></tr></thead>
        <tbody>${lines.map((v,i)=>`<tr><td><button class="link" onclick="ledger.filter(${i})">${v.label} ↓</button></td><td>${pos(v)}</td>
          <td><b class="auBad">${v.set.map(t=>t.v).join('')}</b> → <b class="auGood">${v.set.map(t=>t.actual).join('')}</b></td>
          <td>${v.tail} 项</td><td>${v.old.total} → ${v.new.total}</td><td><b>${z(v.old)} → ${z(v.new)}</b></td></tr>`).join('')}</tbody></table></div>
        <p class="note">原表右侧只有数字，没有逐项期号。用最后一项对齐第 343 期，错期行对齐第 342 期，向前倒推。原记按单个数字相加，保留前导零。补数指把和补到 9 的正倍数所需的 0–9，达到正倍数时可补 0 或 9。</p>
      </section>
      <section class="card panel" id="auditList">
        <div class="pwInline">${title('list','逐项分歧')}<div class="tools"><span id="auditCount" class="tag">${selected===-1?bad.length:lines[selected].set.length} 处</span>
        <select id="auditChoice" aria-label="按分歧行筛选" onchange="ledger.filter(+this.value)">${opts([[-1,'全部分歧'],...lines.map((v,i)=>[i,v.label])],selected)}</select>
        <button class="btn" onclick="ledger.csv()">${icon('down')}导出全部</button></div></div>
        <div class="auScroll"><table id="auditTable"><thead><tr><th>回到小表</th><th>原格 · 行内序号</th><th>期号</th><th>开奖号</th><th>计算过程</th><th>原记</th><th>重算</th><th>另一行同项</th></tr></thead>
        <tbody>${bad.map(mismatchRow).join('')}</tbody></table></div>
        <p class="note">同一笔数在逐期行和配对行都有记录的分歧共 ${common.length} 处。空缺用「–」表示。表内期号均属 2026 年。路和直接加各位除以 3 的余数，只用当期号码。</p>
      </section>
      <section class="card panel auReason">
        ${title('trend','哪种取数方式最符合原表')}
        <p><b>1　先对齐末端，再查行首。</b>两期、错期行里有 ${front.length} 处差异，全部位于 ${lines.filter(v=>v.pre).length} 行开头连续的 1–4 项。第 ${short(String(lastDiff+1))}–343 期，这两种配对行可对照的 ${late.length} 项中 ${late.filter(t=>!t.diff).length} 项一致。${lines.filter(v=>v.at9).length} 行的差异段恰好以 9 结束，可能与前段合并或换段标记有关。原表没给起点，不能据此把 9 一律删除。</p>
        <p><b>2　每次往前移两期，组内仍用相邻两期作差。</b>固定相同的截止期和配对位置，对前七区的两期、错期行替换减数。三种方式的记录一致率如下。</p>
        <div class="auBars">${q.comparison.map((pair,i)=>`<div><span>${['相邻两期','隔一期相减','隔两期相减'][i]}</span><div><i style="width:${100*pair[0]/pair[1]}%"></i></div><b>${rate(pair)}</b></div>`).join('')}</div>
        <p><b>3　两个模糊标题可用原值和差值互相验证。</b>第 ⑦ 区取数根差，对上 ${q.root.join('/')} 项，直接记数根对上 ${q.rootOther.join('/')} 项。第 ⑧ 区直接记路和，对上 ${q.route.join('/')} 项，改记相邻路和差只对上 ${q.routeOther.join('/')} 项。以 427 为例，数根为 4，与上期 770 的数根 5 相差 1。路和为 1 + 2 + 1 = 4。</p>
        <p><b>4　行首的 9 能否代表前面一段？</b>固定分歧段末尾的 9 所对应的期号，沿同一行倒查到第 315 期，至少取两项。${q.joins.length} 行中有 ${q.joins.filter(v=>v.total).length} 行能找到一段和为 9 的正倍数。下表列出最近的一段，未找到的列出全部可查数字。</p>
        <div class="auScroll"><table><thead><tr><th>区域</th><th>截至期号</th><th>连续取数</th><th>能否凑成整段</th></tr></thead>
        <tbody>${q.joins.map(o=>`<tr><td>${o.label}</td><td>${o.end}</td><td>${o.seq.join(' + ')} = ${sum(o.seq)}</td><td>${o.total?'可以，9 × '+o.total/9:'在原表内未找到'}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">逐段往前找本来就可能凑到 9。只有一部分行能这样解释，且无法同时还原 9 之前的其他手记，所以保留原记，不自动合并或改写。</p>
      </section>
      <section class="card panel auReason" id="auMarks">
        <div class="pwInline">${title('pen','左表红线的 12 个例外')}<button class="btn" onclick="ledger.originalLines()">查看手写标线 ↗</button></div>
        <p>从第 315 期逐列累加，共有 ${totals} 格达到 9 的正倍数，原表只标了 ${actual} 格。未标的 ${omitted.length} 格中，${omitted.filter(t=>t.v===0||t.v===9).length} 格本身是 0 或 9，另两格都在和十列。</p>
        <div class="auScroll"><table><thead><tr><th>期号</th><th>原格</th><th>项目</th><th>数字</th><th>累计</th><th>可能不画线的原因</th></tr></thead>
        <tbody>${omitted.map(t=>`<tr><td>${t.id}</td><td>${t.addr}</td><td>${t.name}</td><td>${t.v}</td><td>${t.total} = 9 × ${t.total/9}</td><td>${t.k===3?'和十列单列记录':t.v===0?'加 0，累计不变':'单格为 9'}</td></tr>`).join('')}</tbody></table></div>
        <p><b>暂定标线规则</b>　每个数字都参与累计，和十列不画线，其余列只在末位数字为 1–8 且累计是 9 的正倍数时画线。按这条规则，左表 ${sourceCells.length} 格的标记有 ${sourceCells.filter(t=>t.actual===t.estimated).length} 格吻合。仅作为可切换的显示方式。</p>
        <p><b>再核对右表</b>　把上下方的「9」和中间行的红色竖线作为分段标记。只对照每行段数，按所有倍数画线时有 ${markers.filter(t=>t.baseMarks===t.n).length}/24 行相符，跳过单格 0 和 9 后有 ${count}/24 行相符。剩下的是跨度第一行，T26 若按 4 代替 6，原来第 14 项的累计 45 变成 43，额外的红线消失。这个观察支持优先核对 T26。</p>
        <p class="note">结果只衡量对这张手写表的还原程度。右下五行无逐期对照，未计入 299 项。没有用后续开奖号码检验中奖率，也没有改动已存档的 5 组。</p>
      </section>
    </div>`;
  }

  return {readValue,calcVals,allVals,trial,mode,pin,auto,audit,filter,openDetail,originalLines,inspect,csv,state,build,view,top,left,toggle,jump,point,row,direction,mismatch,edit,save,locate,enter,mount,
    thin(value){state.thin=value;auto()},source(raw){state.raw=raw;auto()},exact(flag){state.exact=flag;auto()}};
})();

function diagonal(){
  const b=boardState;
  const find=id=>data.findIndex(r=>r[0]===id);
  let {photo,first,last,future}=boardRange();
  if(b.end<future||b.end>first)b.end=future;
  const anchor=photo?first:Math.max(last,find(b.start));
  const start=photo?first:(find(b.start)<last?first:anchor);
  // The drawn ↙ path is traced from the selected lower cell toward the upper right.
  const maxLength=b.dir===-1?RIGHT_END:cols.length;
  b.size=Math.min(b.size,maxLength);
  const {dir,size,end,target}=b;
  const low=dir>0?size-1:0,high=dir<0?RIGHT_END-size:cols.length-1;
  b.col=Math.min(high,Math.max(low,b.col));
  const col=b.col;
  if(gapCols.includes(col))b.gapPos=gapCols.indexOf(col);
  const pos=b.gapPos,place=cols[pos];
  const mode=b.up&&gapCols.includes(col)?b.gapModes[pos]:1;
  const lag=mode===ACROSS_TWO?3:mode===ACROSS?2:1;
  const paired=mode===PAIRS,step=paired?2:lag>1?(pos===2&&b.sameStride?lag:1):mode;
  const grid=data.map((r,i)=>i<last?null:boardCells(r[2],data[i+1]?.[2],data[i+lag]?.[2]??null,pos));
  const recent=data[0][0],upcoming=data[0][1].endsWith('12-31')?String(+recent.slice(0,4)+1)+'001':String(+recent+1);
  const revealed=photo?boardCells(data[future][2],data[last][2],data[future+lag][2],pos)[col]:null;
  const totals=[],acc=Array(cols.length).fill(0);
  for(let i=start;i>=last;i--)totals[i]=grid[i].map((n,j)=>n==null?null:acc[j]+=n);
  const sampleStart=paired||lag>1?last:future+step;
  const from=end===future?sampleStart:end;
  const up=b.up?lookup(grid,from,col,first,photo,step,mode,lag):null;
  const slope=up?.slope;
  if(up?.to!=null&&up.to+(paired||lag>1?lag:0)>first)b.first=first=Math.min(grid.length-1,up.to+6);
  if(up?.tail&&!photo)b.first=first=Math.max(first,Math.min(data.length-1,from+7));
  const label=i=>i===future?(last?'续行 '+data[future][0].slice(-3):'下一期'):data[i][0].slice(-3)+' 期';
  const valid=n=>!up&&target===9?n===9:n>0&&n%9===0;
  function line(i,j,details=false){
    const n=dir?size:start-i+1;
    if(j<low||j>high||n<2||i+n-1>=grid.length)return null;
    const actual=i===future?null:grid[i][j];
    if(actual==null&&i!==future)return null;
    let before=0;
    if(dir){
      for(let k=1;k<n;k++){
        const value=grid[i+k][j-k*dir];
        if(value==null)return null;
        before+=value;
      }
    }else{
      before=totals[i+1]?.[j];
      if(before==null)return null;
    }
    const choices=possible[j].filter(d=>valid(before+d));
    const path=details?Array.from({length:n},(_,p)=>{
      const k=n-1-p,row=i+k,c=j-k*dir;
      return {row,c,v:row===future?null:grid[row][c]};
    }).filter(p=>p.v!=null||p.row===future):null;
    return {before,choices,actual,path,hit:choices.includes(actual)};
  }
  const route=up?null:line(end,col,true);
  const complements=cols.map((_,j)=>line(future,j));
  if(step>1){
    // The grey row always refers to the period after the visible history,
    // independently of any manual starting cell chosen for the upward search.
    let before=0,used=0;
    for(let i=sampleStart;i+Number(paired)<=start;i+=step){
      if(grid[i][col]!=null){before+=grid[i][col];used++}
    }
    complements[col]=used?{before,choices:possible[col].filter(d=>valid(before+d))}:null;
  }
  const trial=slope?{row:'',note:''}:trialEditor.view(complements,data[last],data[future]?.[0]||upcoming,data[future+lag]);
  const points=new Map(route?.path.map(p=>[p.row,p.c]));
  const paths=[],rows=[];
  for(let i=first;i>=future;i--){
    const next=i===future;
    const node=slope?.path.find(p=>p.row===i);
    const terminal=slope&&i===slope.target;
    const rowName=next?(slope?(terminal?slope.issue.slice(-3)+' 期补数':'下一期'):'逐列补数'):data[i][0];
    const mate=paired&&!next&&i>from&&up.sampled(i-1);
    const mathCell=up?.tail?up.tail.mathCell(i):mate?`<td class="gapMath pairNames">${data[i-1][0].slice(-3)} / ${data[i][0].slice(-3)} 期</td>`:
      gapCell(next||paired&&!up.sampled(i)?null:data[i][2],data[i+lag]?.[2],pos);
    rows.push(`<tr data-issue="${data[i]?.[0]||upcoming}" class="${next?(up&&!slope?'future upFuture':'future'):''}"><td>${rowName}</td>${cols.map((name,j)=>{
      if(slope){
        const endPoint=terminal&&j===SPAN_COL;
        const point=node?.col===j?node:null;
        const value=next?(endPoint?slope.nextDigit:''):(grid[i][j]??'–');
        if(next&&!endPoint)return '<td></td>';
        const link=b.redMode!==2&&(point||endPoint&&slope.choices.length);
        const mismatch=endPoint&&!next&&!slope.choices.includes(slope.actual);
        const cls=[link?'path slopePoint':'',endPoint?'slopeEnd':'',mismatch?'slopeMismatch':'',i===from&&j===TAIL_COL?'end':'',
          point&&point.total>0&&point.total%9===0&&b.redMode!==2?'red':'',
          endPoint&&link&&!mismatch?'red':'',j===TAIL_COL&&up.tail.isPicked(i)?'tailPicked':''].join(' ');
        const note=endPoint?`${slope.issue} 期 · 跨度补数 ${slope.nextDigit}${next?'':' · 实际跨度 '+value}`:
          `${data[i][0]} 期 · ${j===TAIL_COL?'和尾':name} ${value}${point?' · 斜线累计 '+point.total:''}`;
        const action=endPoint?'locateSlope()':point&&j!==TAIL_COL?`selectSlope({firstCol:${j}})`:`selectCell(${i},${j})`;
        return `<td><button type="button" class="${cls}" title="${note}" aria-label="${note}" onclick="${action}"><span>${value}</span></button></td>`;
      }
      // The bottom row uses the regular column totals even when searching upward.
      const r=next?complements[j]:up?null:line(i,j),v=next?r?.choices.join('/')||'–':(grid[i][j]??'–');
      const red=!next&&(b.redMode!==3||j===col)&&marked(i,j,grid,up?up.totals:totals);
      const selected=up?j===col&&up.sampled(i)&&i<=up.to:points.get(i)===j;
      const skip=step>1&&j===col&&!next&&!up.sampled(i)&&i<=up.to;
      const pairRole=paired&&j===pos&&!next&&i<=up.to+1?(mate?'pairFirst':up.sampled(i)?'pairLast':''):'';
      const activeTail=j===TAIL_COL&&up?.tail?.isPicked(i);
      const cls=[red?'red':'',r?.hit?'hit':'',selected?'path':'',selected&&step>1?'spaced':'',skip?'skipGap':'',(up?up.from:end)===i&&col===j?'end':'',up?.to===i&&j===col?'upMatch':'',pairRole,activeTail?'tailPicked':''].join(' ');
      if(j===col&&!next&&r)paths.push(r);
      const ref=data[i+(j===gapCols[pos]?lag:1)];
      const detail=!next&&gapCols.includes(j)?(ref?` · ${gapExpr(data[i][2],ref[2],gapCols.indexOf(j))}（${ref[0]} 期 ${ref[2]}）`:' · 缺少对比期'):'';
      const hint=next?`第 ${data[i]?.[0]||upcoming} 期 · ${name}补数 ${v}${r?' · 此前合计 '+r.before:''}`:up?`${label(i)} · ${name} ${v}${detail}${up.totals[i]?.[j]!=null?' · 向上累计 '+up.totals[i][j]:''}`:`${label(i)} · ${name} ${v}${detail}${totals[i]?.[j]!=null?' · 纵向累计 '+totals[i][j]:v==='–'?(detail?'':' · 缺少上一期'):' · 累计起点之前'}`;
      const unused=paired&&j===col&&!next&&!up.sampled(i);
      const desc=unused?label(i)+(mate?' · 已与 '+data[i-1][0]+' 期配对':' · 未参与配对')+'，点此改为起点':hint+(skip?' · 本次跳过':'');
      const choose=next&&r?.choices.length>1;
      const action=choose?`trialEditor.open(${j},true)`:`selectCell(${i},${j})`;
      const tip=desc+(choose?' · 点击选数':'');
      return `<td><button type="button" class="${cls}${choose?' trialMulti':''}" title="${tip}" aria-label="${tip}" onclick="${action}"><span>${unused?'–':v}</span></button></td>`;
    }).join('')}${mathCell}</tr>`);
  }
  const hits=paths.filter(r=>r.hit).length;
  const details=route?.path.length>6?[...route.path.slice(0,1),null,...route.path.slice(-3)]:route?.path;
  const eq=route?route.path.slice(0,-1).map(p=>p.v).join(' + '):'';
  const wanted=route?.choices.join(' 或 ')||'无可用值';
  const display=route?.actual===null?wanted:route?.actual;
  const total=route&&route.actual!==null?route.before+route.actual:null;
  const dirName=dir===1?'右下':dir===-1?'右上取数':'纵向';
  const cond=target?'恰好为 9':'为 9 的正倍数';
  const outside=route&&route.path[0].row>first;
  const formula=route?`<div class="routes">${details.map(p=>p?`<span><small>${label(p.row)}</small><small>${cols[p.c]}</small><b>${p.v??'?'}</b></span>`:'…').join(dir===1?' ↘ ':dir===-1?' ↙ ':' ↓ ')}</div>
    <div class="scenario"><small>${label(end)} · ${cols[col]}${end===future?'补数':'实值'}</small><br><b>${display}</b>
    <p>${route.path.length>6?'前 '+(route.path.length-1)+' 格累计 '+route.before:eq+' = '+route.before}</p>
    <p>${total===null?(route.choices.map(d=>route.before+' + '+d+' = '+(route.before+d)).join('　')||'该列没有符合条件的数字'):route.before+' + '+route.actual+' = '+total+'，'+(route.hit?'符合':'未符合')+'条件'}</p>
    ${total!==null?`<p>可补数字：${wanted}</p>`:''}
    ${outside?'<small>路径含表格上方的历史期次。</small>':''}</div>
    ${route.path.length>6?`<details><summary>展开完整算式</summary><p>${eq} = ${route.before}</p></details>`:''}`:
    '<div class="scenario">此格在累计起点之前或为首格，无法向前取数。请选择后续期次。</div>';

  const gapHelp=paired?place+'从最新一期开始，两期一组，只累计完整配对的跨度。':lag>1?place+'与往前第 '+lag+' 期比较，每次前移 '+step+' 期。':step>1?`百位跨度从试算行往上每 ${step} 行取一次。`:'';
  return `${boardForecast(last,lag)}<div class="sheet ${ledger.state.open?'withWing':''}"><section class="card">
    <div class="row adapt">${title('list','斜线方格图')}<div class="tools">
    <select aria-label="走向" onchange="setDirection(+this.value)">${opts([[2,'↑ 向上凑9'],[3,'↘ 和尾右下红线'],[-1,'↗ 右上取数（↙ 左下连线）'],[1,'↘ 右下'],[0,'↓ 纵向累计']],slope?3:up?2:dir)}</select>
    ${dir?`<select aria-label="连线长度" onchange="changeBoard({size:+this.value})">${opts(Array.from({length:maxLength-1},(_,j)=>[j+2,(j+2)+' 格']),size)}</select>`:''}
    ${up?`<select aria-label="红线显示" onchange="changeBoard({redMode:+this.value},false)">${opts(slope?[[0,'显示斜线'],[2,'只看手画']]:[[0,'全部自动红线'],[3,'只标本列'],[2,'只看手画']],slope&&b.redMode===3?0:b.redMode)}</select>`:`<select aria-label="凑数条件" onchange="changeBoard({target:+this.value})">${opts([[0,'9 的倍数'],[9,'恰好等于 9']],target)}</select>`}</div></div>
    ${boardNavigator(first,last)}
    ${up?.strip||''}
    ${ink.bar()}
    <div class="board ${trial.row?'hasTrial':''}" id="gridScroll"><div class="inkSheet"><table><thead><tr><th>期号</th>${cols.map((name,j)=>`<th style="${j===col?'background:#116150;color:white':''}">${gapCols.includes(j)?`<span title="本期与${j===gapCols[pos]&&lag>1?"往前第 "+lag+" 期":"上期"}的${name.slice(0,2)}数字相减，取绝对值">${name.slice(0,2)}<wbr>跨度</span>`:name}</th>`).join('')}${up?.tail?'<th class="gapMath" title="所选和尾算法的差值">和尾差值</th>':`<th class="gapMath" title="本期${place}减${lag>1?"往前第 "+lag+" 期":"上期"}${place}">${place}相减</th>`}</tr></thead><tbody>${rows.join('')}</tbody>${trial.row?`<tfoot>${trial.row}</tfoot>`:''}</table><svg id="inkLayer" preserveAspectRatio="none" aria-hidden="true"></svg></div></div>
    ${trial.note}
    ${up?.tail?'':gapComparison(up?.from??Math.max(last,end),pos,lag)}
    <div class="caption keyColors">${slope?'<span class="slopeKey">和尾右下斜线</span>':'<span class="tag">选中路径</span>'}${up?'':'<span class="signal">符合条件的终点</span>'}${b.redMode===2?'':'<span class="redmark">自动红线</span>'}<span class="penMark">手画红线</span></div>
    ${first===data.length-1?'<p class="note">缺少对比期的格子显示「–」，不计入累计。</p>':''}
    <p class="note boardExplain">${slope?'从左上往右下，每期移一格，经过第 5 格和尾，到下一期第 6 格跨度。点和尾可以切换期号。历史格保留实际开奖数据，补数单独显示。':up?`红线从选中期向上查。灰色行按第 ${data[start][0]} 至 ${data[last][0]} 期逐列累计，分别求凑成 9 的正倍数所需的补数。${gapHelp}`:`${dir===-1?rightRule+'连线长度含终点。':dir===1?'每往下一期，向右走一列。':'从第 '+data[start][0]+' 期向下累加。'}灰色行逐列求使总和${cond}的补数。`}“–”表示越界或无解。${trial.row?'绿格显示手填或自选的数字。各列单独补数，整号算式只用百、十、个位计算。':''}${last?'当前为历史试算，顶部 5 组对应最新待开奖期。':'试算仅供核对，开奖核对以首页存档为准。'}</p>
    <div class="sep"></div>
    ${up?'':`<div class="row adapt"><h3>红线累计起点</h3>${photo?'<small>手写表固定从 2026315 期开始</small>':`<select aria-label="累计起点" onchange="changeBoard({start:this.value})">${opts(data.slice(last+1).map(([id])=>[id,id+' 期']),data[start][0])}</select>`}</div>`}
    <p class="note" style="margin-top:9px">百位、十位、个位跨度取两期对应位数字之差的绝对值。上方推算号把前三个跨度依次填入个、十、百位。跨度取同一期最大数字减最小数字。和十、和个是两位和值的十位和个位。首尾差取百位与个位之差的绝对值。数根将和值各位反复相加到一位。差百、差十、差个用本期各位减去上期个位，负数加 10。</p>
    </section>
    ${ledger.view(end===future?last:end)}
    <aside class="card">${up?up.side:`${redGuide(grid,totals,start,last,col,end,photo)}<div class="row">${title('trend','路径试算')}<span class="tag">${dirName} · ${dir?size+' 格':'累计'}</span></div>
    <div class="row adapt" style="margin-top:16px"><select aria-label="终点列" onchange="changeBoard({col:+this.value})">${opts(cols.map((s,j)=>[j,'终点 · '+s]).slice(low,high+1),col)}</select>
    <button class="link" onclick="changeBoard({end:-1})">回到末行 ${icon('arrow')}</button></div>
    ${formula}
    ${end!==future&&totals[end]?.[col]!=null?`<p class="note">该格从第 ${data[start][0]} 期纵向累加为 <b>${totals[end][col]}</b>。</p>`:''}
    ${photo&&end===future?`<p class="note">按第 342 期封表。第 343 期实开 ${data[future][2]}，本列实值 ${revealed}，${route?.choices.includes(revealed)?'符合':'未符合'}条件。</p>`:''}
    <div class="sep"></div><h3>${cols[col]} · 相同走法回看</h3>
    <p class="note" style="margin-top:6px">表内可检验 ${paths.length} 期，符合 ${hits} 期${paths.length?'（'+percent(hits/paths.length)+'）':''}。只统计这一列的条件，整注命中需三位全部相同。</p>
    `}<div class="sep"></div><h3>手写表对照</h3>
    <button class="case" onclick="example(0)">↘ 第 316–318 期，4 + 3 + 2 = 9</button>
    <button class="case" onclick="example(1)">↓ 第 319 期，百位累计 18</button>
    <button class="case" onclick="example(2)">↓ 第 342 期，数根累计 135</button>
    <p class="note">自动红线按各列从起点累计，手画红线只用于标记，不参与计算。</p>
    </aside></div>`;
}


// Offsets count rows above the first blank row; the issue label is never a cell.
// A path does not include the origin. Use the same entries for the line, total and exclusion.
const fields=['百位','十位','个位','和尾','跨度'];
const baseCells=[1,4,9,9,11];
const forecast={at:'',active:0,origins:baseCells.slice(),zero:0,roll:15};
const values10=Array.from({length:10},(_,i)=>i);
const features=numbers.map((s,i)=>[...digits(s),sums[i]%10,span(s)]);
function scanSheet(i,grid,config=forecast){
  const lines=config.origins.map((origin,k)=>{
    const offset=k===4?1:0,step=k===0?1:-1;
    const entries=[];
    let total=0;
    const lastCol=step>0?RIGHT_END:paperCols.length;
    for(let j=origin+step;j>=1&&j<=lastCol;j+=step){
      const row=i+offset+entries.length,v=grid[row][j-1];
      total+=v;entries.push({row,j,v,total});
    }
    const cut=values10.filter(d=>(total+d)%9===0&&(total%9!==0||config.zero===0||d===(config.zero===1?9:0)));
    const keep=values10.filter(d=>!cut.includes(d));
    return {origin,offset,step,entries,total,cut,keep};
  });
  const pool=numbers.filter((s,n)=>lines.every((r,k)=>!r.cut.includes(features[n][k])));
  return {lines,pool,picks:ranked(i,pool)};
}
function historyScan(i,grid){
  const n=Math.min(forecast.roll,data.length-i-15);
  const rows=[];
  for(let k=i;k<i+n;k++){
    const {pool,picks,lines}=scanSheet(k+1,grid);
    const [issue,day,s]=data[k];
    rows.push({issue,s,kept:pool.includes(s),hit:picks.includes(s),size:pool.length,picks,
      excluded:lines.flatMap((l,j)=>l.cut.includes(features[+s][j])?[fields[j]]:[])});
  }
  return rows;
}
function originLabel(k){
  const origin=forecast.origins[k];
  return (k===4?'上行':'空白行')+'第 '+origin+' 格 '+(k===0?'↗':'↖');
}
function scanGrid(i,grid,line){
  const cols=paperCols;
  const k=forecast.active;
  const list=[];
  for(let r=i+10;r>=i-1;r--){
    const blank=r===i-1;
    const origin=r===i+line.offset-1;
    const digit=line.entries.find(p=>p.row===r);
    list.push(`<tr class="${blank?'future':''}"><td>${blank?'空白行':data[r][0]}</td>${cols.map((name,c)=>{
      const start=origin&&c+1===line.origin,tracked=digit?.j===c+1;
      const cls=start?'path end':tracked?'path':'';
      const val=blank?(start?'起':''):grid[r][c];
      return `<td><button type="button" tabindex="-1" class="${cls}" title="${start?'起点，不计入总和 · ':''}第 ${c+1} 格 · ${name} ${val}"><span>${val}</span></button></td>`
    }).join('')}</tr>`);
  }
  return `<div class="row">${title('trend',fields[k]+'取数路线')}<span class="tag">${originLabel(k)}　共 ${line.entries.length} 格</span></div>
    <div class="board${line.step>0?' rightScan':''}" id="gridScroll"><table><thead><tr><th>期号</th>${cols.map((n,j)=>`<th><small>${j+1}</small><br>${n}</th>`).join('')}</tr></thead><tbody>${list.join('')}</tbody></table></div>
    <div class="explain">${line.entries.map(p=>p.v).join(' + ')} = ${line.total}</div>
    <p class="note">${line.cut.map(d=>line.total+' + '+d+' = '+(line.total+d)).join('，')}，排除${fields[k]} <b>${line.cut.join('、')}</b>。${k===0?rightRule:k===4?'从空白行上方的起点再走一步，起点本身不参加求和。':''}</p>
    <details><summary>逐格核对</summary><div class="scroll calcSteps"><table><thead><tr><th>期号</th><th>格号</th><th>列名</th><th>数值</th><th>累计</th></tr></thead><tbody>${line.entries.map(p=>`<tr><td>${data[p.row][0]}</td><td>${p.j}</td><td>${cols[p.j-1]}</td><td>${p.v}</td><td>${p.total}</td></tr>`).join('')}</tbody></table></div></details>`
}
function prediction(){
  const f=forecast,i=Math.max(0,data.findIndex(r=>r[0]===f.at));
  const grid=data.slice(0,-1).map(([,,s],j)=>j<i?null:cells(s,data[j+1][2]));
  const {lines,pool,picks}=scanSheet(i,grid),line=lines[f.active];
  const results=historyScan(i,grid),n=results.length;
  const selected=results.filter(r=>r.kept).length,hits=results.filter(r=>r.hit).length;
  const avg=results.reduce((a,r)=>a+r.size,0)/(1000*n);
  const refId=data[i][0],next=i?data[i-1][0]:upcomingIssue();
  const select=`<label>截止期号<select aria-label="截止期号" onchange="forecast.at=this.value;render()">${opts(data.slice(0,-15).map(([id,,num],k)=>[k?id:'',id+' · '+num+(k===0?'（最新）':id==='2026342'?'（照片）':'')]),f.at)}</select></label>`;
  const settings=`<section class="card pick-settings">${select}
    <label>总和已是 9 的倍数时<select aria-label="整除处理" onchange="forecast.zero=+this.value;render()">${opts([[0,'排除 0 和 9'],[1,'只排除 9'],[2,'只排除 0']],f.zero)}</select></label>
    <button class="link" onclick="forecast.origins=baseCells.slice();forecast.at='';forecast.zero=0;forecast.active=0;render()">恢复默认</button></section>`;
  const controls=lines.map((l,k)=>`<div class="selectLine">
    <button class="${k===f.active?'on':''}" onclick="forecast.active=${k};render()">${fields[k]} ${k===0?'↗':'↖'}</button>
    <small>总和 ${l.total} · 排除 ${l.cut.join('、')}</small>
    <select aria-label="${fields[k]}起点" onchange="forecast.origins[${k}]=+this.value;forecast.active=${k};render()">${opts((k===0?values10.slice(0,RIGHT_END-1):values10).map(v=>v+(k===0?1:2)).map(c=>[c,(k===4?'上行':'空白行')+'第 '+c+' 格']),l.origin)}</select></div>
    <div class="banlist" onclick="forecast.active=${k};render()" style="cursor:pointer">${values10.map(v=>`<span class="${l.cut.includes(v)?'cut':''}">${v}</span>`).join('')}</div>`).join('');
  const info=`<section class="card"><div class="row">${title('list','五项排除')}<span class="tag">绿色保留 · 划线排除</span></div>
     ${controls}
     <p class="note">点选上方任一项可查看对应斜线。右上取到数根，左上取到百位，只用最终总和排除补数。${f.origins[2]===f.origins[3]?'个位与和尾共用同一条线，分别筛选个位和三位和的个位数。':''}跨度为最大数减最小数。</p></section>`;
  const output=`<section class="card panel">
    <div class="row adapt">${title('lab','第 '+next+' 期 · '+(i?'历史回看':'按当前设置试算'))}<button class="btn" onclick="exportScan()">${icon('down')}导出全部 ${pool.length} 组</button></div>
    <div class="pick-stat"><div><small>五项筛选后保留</small><b>${pool.length} / 1000</b></div>
    <div><small>理论覆盖率</small><b>${percent(pool.length/1000)}</b></div>
    <div><small>近 15 期同位置频次前 ${picks.length} 组</small><div class="flex adapt" style="margin-top:4px">${chips(picks)}</div></div></div>
    <div class="note">这里使用上方所选期号和斜线，按五项排除后直接排序，不加三期均值。按截至第 ${refId} 期的近 15 期同位置频次之和降序排列，同分按号码升序。页首始终显示最新一期的默认方案。</div>
    ${i?`<div class="scenario">第 ${next} 期实开 <b>${data[i-1][2]}</b>，${pool.includes(data[i-1][2])?'通过五项筛选':'未通过五项筛选'}，${picks.includes(data[i-1][2])?'进入前 5 组':'未进入前 5 组'}。</div>`:''}
    <details><summary>查看所有保留号码（按号码升序）</summary><div class="pool">${chips(pool)}</div></details></section>`;
  const stats=`<section class="card panel"><div class="row adapt">${title('bars','逐期验证')}
    <select aria-label="排除回测期数" onchange="forecast.roll=+this.value;render()">${opts([15,30,50,100,200].map(v=>[v,'近 '+v+' 期']),f.roll)}</select></div>
    <div class="pick-stat"><div><small>实开号码被保留</small><b>${selected} / ${n} 期</b></div>
    <div><small>实际保留率</small><b>${percent(selected/n)}</b></div>
    <div><small>随机号码平均覆盖率</small><b>${percent(avg)}</b></div>
    <div><small>前 5 组按顺序全中</small><b>${hits} / ${n} 期</b></div></div>
    <p class="note">截至第 ${refId} 期，用每期之前的记录重新画线。${n<f.roll?'历史记录不足，已按可用期数计算。':''}保留率表示实开号码没有被排除的比例。每期保留的组合越多，随机覆盖率也越高。</p>
    <details><summary>查看 ${n} 期验证明细</summary><div class="scroll"><table><thead><tr><th>期号</th><th>实际开奖</th><th>保留组数</th><th>筛选结果</th><th>模拟前 5 组</th><th>全中</th></tr></thead>
    <tbody>${results.map(r=>`<tr><td>${r.issue}</td><td class="mini">${r.s}</td><td>${r.size}</td><td>${r.kept?'<span class="tag">保留</span>':r.excluded.join('、')+'排除'}</td><td>${r.picks.join(' · ')}</td><td>${r.hit?'是':'否'}</td></tr>`).join('')}</tbody></table></div></details></section>`;
  return nextForecastPanel()+settings+`<div class="predict"><section class="card">${scanGrid(i,grid,line)}</section>${info}</div>`+output+extraChecks(i,pool)+stats;
}
function extraChecks(i,pool){
  const featuresOf=(s,prev)=>{
    const a=digits(s);
    return [sum(s),a.reduce((t,x)=>t+x%3,0),Number(new Set(s).size===2),a.filter(x=>x>=5).length,
      Math.abs(a[0]-a[2]),Number([...s].some(d=>prev.includes(d)))];
  };
  const source=data.slice(i,i+15).map((r,k)=>featuresOf(r[2],data[i+k+1][2]));
  const labels=['总和','路和','对子','大小和','首尾跨度','落码'];
  const rules=['三位数字相加','各位除以 3 的余数相加','恰好两位相同记 1，其他记 0','5–9 记 1，0–4 记 0，三位相加','百位与个位之差的绝对值','上期任一数字重现记 1，否则记 0'];
  const sums=labels.map((_,k)=>source.reduce((t,a)=>t+a[k],0));
  const cut=[27,6,1,3,9,1].map((end,k)=>Array.from({length:end+1},(_,d)=>d).filter(d=>(sums[k]+d)>0&&(sums[k]+d)%9===0));
  const show=(k,d)=>k===2?(d?'对子':'非对子'):k===5?(d?'落码':'不落码'):d;
  const filtered=pool.filter(s=>featuresOf(s,data[i][2]).every((d,k)=>!cut[k].includes(d)));
  return `<section class="card panel"><div class="row adapt">${title('sum','六项凑 9 试算')}<span class="tag">独立试算 · 未纳入原法回测</span></div>
  <p class="note panel">这六项的取数路线尚未确认，暂用截至第 ${data[i][0]} 期的最近 15 期逐项累加。若累计值加上候选值为 9 的正倍数，就排除该值。此处检查全部正倍数，单独计算。学习模型将这六项当作特征，自行估计权重。</p>
  <div class="scroll"><table><thead><tr><th>名称</th><th>暂用定义</th><th>最近一期</th><th>15 期累计</th><th>排除值</th></tr></thead><tbody>
  ${labels.map((s,k)=>`<tr><td>${s}</td><td>${rules[k]}</td><td>${show(k,source[0][k])}</td><td>${sums[k]}</td><td>${cut[k].map(d=>show(k,d)).join('、')||'无'}</td></tr>`).join('')}</tbody></table></div>
  <details><summary>叠加六项后保留 ${filtered.length} 组（原法 ${pool.length} 组）</summary><div class="pool">${chips(filtered)}</div></details></section>`;
}
function exportScan(){
  const i=Math.max(0,data.findIndex(r=>r[0]===forecast.at));
  const grid=data.slice(0,-1).map(([,,s],j)=>j<i?null:cells(s,data[j+1][2]));
  const {pool}=scanSheet(i,grid);
  download(pool.map(s=>[s,...features[+s]]),'斜向排除_'+data[i][0],['号码',...fields]);
}

// Both workers read a chronological grid. t is the draw to predict, never an input.
function fixedTotals(sheet,t){
  let hundred=0,ten=0,unit=0,span=0;
  for(let j=0;j<10;j++){
    const row=sheet[t-1-j];
    if(j+2<=RIGHT_END)hundred+=row[1+j];
    if(j<3)ten+=row[2-j];
    if(j<8)unit+=row[7-j];
    span+=sheet[t-2-j][9-j];
  }
  return [hundred,ten,unit,unit,span];
}
function studyWorkerSource(calculate){
  return `const RIGHT_END=${RIGHT_END};${fixedTotals.toString()}
    const run=${calculate.toString()};onmessage=e=>postMessage(run(e.data));`;
}
// Fixed chronological protocol. This entire function also runs in a Web Worker.
// Oldest 1000 for fitting, then 750 for selection, 1000 for testing,
// then the 250 previously inspected draws, then newly synchronized draws.
function runStudy(input){
  // A historical sheet may request a model fit ending before its target.
  const before=Array.isArray(input)?0:input.before;
  const records=(Array.isArray(input)?input:input.draws).slice().reverse();
  if(records.length<3000||records[2999][0]!=='2026343')throw Error('历史记录与固定分段不符');
  if(!Number.isInteger(before)||before<0||before>records.length-1750)throw Error('Invalid prediction date');
  records.length-=before;
  const N=records.length;
  const codes=Array.from({length:1000},(_,i)=>String(i).padStart(3,'0'));
  const actual=records.map(r=>+r[2]);
  const pre=codes.map((s,n)=>{
    const a=Math.floor(n/100),b=Math.floor(n/10)%10,c=n%10,h=a+b+c;
    return [a,b,c,h%10,Math.max(a,b,c)-Math.min(a,b,c),h,a%3+b%3+c%3,
      +(new Set([a,b,c]).size===2),+(a>=5)+(b>=5)+(c>=5),Math.abs(a-c),(1<<a)|(1<<b)|(1<<c)];
  });
  const sheet=actual.map((n,t)=>{
    const [a,b,c,u,d,h,,,,gap]=pre[n],v=t?actual[t-1]%10:0;
    return [a,b,c,Math.floor(h/10),u,d,gap,h?1+(h-1)%9:0,(10+a-v)%10,(10+b-v)%10,(10+c-v)%10];
  });
  const best5=(arr,eligible=null)=>{
    const top=[];
    for(let i=0;i<1000;i++){
      if((eligible&&!eligible[i])||arr[i]===-Infinity||top.length===5&&arr[i]<=arr[top[4]])continue;
      let j=top.length;
      while(j>0&&arr[i]>arr[top[j-1]])j--;
      top.splice(j,0,i);
      if(top.length>5)top.pop();
    }
    return top.map(n=>codes[n]);
  };
  // A seeded draw without replacement, independent of the target value.
  function random5(t){
    let state=(1939281+Math.imul(t,2654435761))>>>0;
    const a=new Set();
    while(a.size<5){
      state^=state<<13;state^=state>>>17;state^=state<<5;
      a.add(codes[Math.floor((state>>>0)*1000/4294967296)]);
    }
    return [...a];
  }
  const losses=[0,0,0],validationHits=[0,0,0],rows=[];
  const freq15=new Int32Array(30),freq60=new Int32Array(30),trans=new Int32Array(300);
  const scores=Array.from({length:4},()=>new Float64Array(1000));
  const eligible=new Uint8Array(1000);
  const weights=new Float64Array(420),grad=new Float64Array(420);
  const ids=Array.from({length:1000},()=>new Int32Array(15));
  // Multinomial logistic regression with one-hot features. Features 0-9:
  // positions, sum tail, range, sum, mod-3 sum, pair, count >=5, end gap.
  const offsets=[0,10,20,30,40,50,78,85,87,91];
  for(let n=0;n<1000;n++)for(let k=0;k<10;k++)ids[n][k]=offsets[k]+pre[n][k];
  let model=-1;
  for(let t=0;t<=N;t++){
    if(t){
      for(let k=0;k<3;k++){
        const d=k*10+pre[actual[t-1]][k];
        freq15[d]++;freq60[d]++;
        if(t>15)freq15[k*10+pre[actual[t-16]][k]]--;
        if(t>60)freq60[k*10+pre[actual[t-61]][k]]--;
        if(t>=2)trans[k*100+pre[actual[t-2]][k]*10+pre[actual[t-1]][k]]++;
      }
    }
    if(t<15)continue;
    if(t===1750)model=losses.indexOf(Math.min(...losses));
    const prev=pre[actual[t-1]],mask=prev[10];
    const sums=fixedTotals(sheet,t);
    const Z=[0,0,0];let size=0;
    for(let n=0;n<1000;n++){
      const v=pre[n],a=v[0],b=v[1],c=v[2],x=ids[n];
      const da=prev[0]*10+a,db=100+prev[1]*10+b,dc=200+prev[2]*10+c;
      const passes=(sums[0]+a)%9&&(sums[1]+b)%9&&(sums[2]+c)%9&&(sums[3]+v[3])%9&&(sums[4]+v[4])%9;
      eligible[n]=Number(!!passes);
      if(passes)size++;
      scores[3][n]=passes?freq15[a]+freq15[10+b]+freq15[20+c]:-Infinity;
      scores[0][n]=(freq60[a]+4)*(freq60[10+b]+4)*(freq60[20+c]+4);
      scores[1][n]=(trans[da]+5)*(trans[db]+5)*(trans[dc]+5);
      x[10]=101+Number(!!(v[10]&mask));x[11]=103+Number(!!passes);
      x[12]=105+da;x[13]=105+db;x[14]=105+dc;
      let logit=0;
      for(let k=0;k<x.length;k++)logit+=weights[x[k]];
      scores[2][n]=Math.exp(logit);
      for(let k=0;k<3;k++)Z[k]+=scores[k][n];
    }
    if(t>=1000&&t<1750)for(let j=0;j<3;j++){
      losses[j]-=Math.log(scores[j][actual[t]]/Z[j])/750;
      validationHits[j]+=Number(best5(scores[j]).includes(records[t][2]));
    }
    if(t>=1750){
      // Rank only the survivors with the same fitted model, before updating it.
      const hybrid=best5(scores[model],eligible);
      // Fix the frequency gate before comparing the strategies. Same tie break as the baseline.
      const order=[];
      for(let n=0;n<1000;n++)if(eligible[n])order.push(n);
      order.sort((a,b)=>scores[3][b]-scores[3][a]||a-b);
      const freqSize=Math.ceil(size/2);
      const shortlist=new Uint8Array(1000);
      for(let j=0;j<freqSize;j++)shortlist[order[j]]=1;
      const triple=best5(scores[model],shortlist);
      // The two masks may share digits. A single matching digit can satisfy both.
      const mean2=Math.floor((actual[t-1]+actual[t-2])/2);
      const mean3=Math.floor((actual[t-1]+actual[t-2]+actual[t-3])/3);
      const matches3=order.filter(n=>pre[n][10]&pre[mean3][10]);
      const both=matches3.filter(n=>pre[n][10]&pre[mean2][10]);
      const survivors=both.slice(0,Math.max(5,Math.ceil(both.length/2)));
      const gate=new Uint8Array(1000);
      for(const v of survivors)gate[v]=1;
      const first5=pool=>pool.slice(0,5).map(v=>codes[v]);
      const fill=group=>{
        for(const v of order){
          if(group.length>=5)break;
          if(!group.includes(codes[v]))group.push(codes[v]);
        }
        return group;
      };
      const stages={mean2:codes[mean2],mean3:codes[mean3],bothSize:both.length,finalSize:survivors.length};
      const predictions=[best5(scores[3]),best5(scores[model]),random5(t),hybrid,triple,
        fill(first5(matches3)),fill(first5(both)),fill(best5(scores[model],gate))];
      if(t===N){
        // Extend the same trained scores and gates for the full home sheet.
        // Retain the existing top five (including its deterministic fill).
        const modelOrder=codes.map((_,i)=>i).sort((a,b)=>scores[model][b]-scores[model][a]||a-b);
        const ordered=(k,priority,tail=modelOrder)=>[...new Set([...predictions[k],...priority.map(v=>codes[v]),...tail.map(v=>codes[v])])];
        const orders={
          1:ordered(1,[]),3:ordered(3,modelOrder.filter(v=>eligible[v])),
          4:ordered(4,modelOrder.filter(v=>shortlist[v])),
          6:ordered(6,both,order),7:ordered(7,modelOrder.filter(v=>gate[v]))
        };
        return {model,losses,validationHits,rows,next:predictions,orders,size,freqSize,...stages};
      }
      const [issue,date,s]=records[t];
      rows.push({issue,date,s,predictions,hits:predictions.map(group=>group.includes(s)),...stages,
        bothKeep:both.includes(actual[t]),finalKeep:!!gate[actual[t]],
        size,freqSize,freqKeep:!!shortlist[actual[t]],keep:scores[3][actual[t]]!==-Infinity,loss:-Math.log(scores[model][actual[t]]/Z[model])});
    }
    // Only now reveal the target to the learning step.
    grad.fill(0);
    for(let n=0;n<1000;n++){
      const delta=Number(n===actual[t])-scores[2][n]/Z[2],x=ids[n];
      for(let k=0;k<x.length;k++)grad[x[k]]+=delta;
    }
    for(let k=0;k<weights.length;k++)weights[k]=.995*weights[k]+.03*grad[k];
  }
}
const studyNames=['凑9＋频次','原学习模型','随机抽取','凑9＋学习','凑9＋频次＋学习','凑9＋三期均值＋频次','凑9＋双均值＋频次','双均值组合模型'];
const studyOrder=[7,5,6,4,0,3,1,2];
const modelNames=['近 60 期位置频次','相邻两期同位转移','多特征在线回归'];
let studyData=null,studyInput=null,studyJob=null,studySet=3,studyFilter=0,studyError=false;
function launchStudy(){
  const snapshot=data;
  if(studyJob)studyJob.terminate();
  studyInput=snapshot;studyData=null;studyError=false;
  const src=studyWorkerSource(runStudy);
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  const worker=new Worker(url);studyJob=worker;URL.revokeObjectURL(url);
  worker.onmessage=e=>{
    if(studyJob!==worker)return;
    studyData=e.data;worker.terminate();studyJob=null;
    if(page===6)render();
  };
  worker.onerror=()=>{
    if(studyJob!==worker)return;
    worker.terminate();studyJob=null;studyError=true;if(page===6)render();
  };
  worker.postMessage(snapshot);
}
function getStudyRows(){
  const a=studyData.rows;
  return studySet===0?a.slice(0,1000):studySet===1?a.slice(1000,1250):studySet===3?a.slice(0,1250):a.slice(1250)
}
function pairedSummary(rows){
  let added=0,lost=0,shared=0;
  for(const {hits:h} of rows){
    if(h[5]&&h[7])shared++;
    else if(h[5])lost++;
    else if(h[7])added++;
  }
  const n=added+lost;
  let mass=2**(-n),sum=mass;
  for(let k=1;k<=Math.min(added,lost);k++){mass*=(n-k+1)/k;sum+=mass}
  return {added,lost,shared,p:Math.min(1,2*sum)};
}
function outcome(r){
  return r.hits[7]?(r.hits[5]?'共同命中':'仅新法命中'):r.hits[5]?'仅原法命中':'均未命中';
}
function studyCsv(rows){
  return [['期号','日期','实开','两期均值','三期均值','凑9后组数','双均值后组数','频次后组数','凑9保留实开','双均值保留实开','频次保留实开',...studyOrder.map(k=>studyNames[k]),...studyOrder.map(k=>studyNames[k]+'全中'),'与凑9＋三期均值＋频次相比'],
    ...rows.map(r=>[r.issue,r.date,r.s,r.mean2,r.mean3,r.size,r.bothSize,r.finalSize,Number(r.keep),Number(r.bothKeep),Number(r.finalKeep),...studyOrder.map(k=>r.predictions[k].join(' ')),...studyOrder.map(k=>Number(r.hits[k])),outcome(r)])];
}
function exportStudy(){
  const rows=getStudyRows(),[header,...csv]=studyCsv(rows);
  download(csv,'福彩3D双均值回测_'+rows[0].issue+'-'+rows.at(-1).issue,header);
}
function interval(h,n){
  const p=h/n,z=1.96,x=p+z*z/(2*n),r=z*Math.sqrt(p*(1-p)/n+(z/(2*n))**2);
  return [x-r,x+r].map(v=>(Math.max(0,v)*100/(1+z*z/n)).toFixed(2)+'%').join(' – ');
}
function study(){
  if(studyInput!==data)launchStudy();
  if(studyError)return '<section class="card">学习未完成，请检查历史数据。<button class="btn panel" onclick="launchStudy();render()">重新运行</button></section>';
  if(!studyData)return `<section class="card">正在按时间顺序学习 ${data.length} 期记录，逐期验证…</section>`;
  const report=studyData,rows=getStudyRows(),n=rows.length;
  const scores=studyNames.map((_,k)=>rows.reduce((a,b)=>a+Number(b.hits[k]),0));
  const {added,lost,shared,p}=pairedSummary(rows);
  const effect=added-lost;
  const delta=effect===0?'持平':(effect>0?'提高':'下降')+(100*Math.abs(effect)/n).toFixed(2)+' 个百分点';
  const max=Math.max(...scores),scale=Math.max(0.01,1.1*max/Math.max(n,1));
  const summary=`<section class="card pick-settings"><div class="tools adapt">
  <div class="tabs" style="flex-wrap:wrap">${[[3,'合计 · 1250 期'],[0,'原检验 · 1000 期'],[1,'复查 · 250 期'],[2,'新增 · '+(report.rows.length-1250)+' 期']].map(([k,name])=>`<button class="${studySet===k?'on':''}" onclick="studySet=${k};render()">${name}</button>`).join('')}</div></div>
  <small style="flex-basis:auto">${n?rows[0].date+' 至 '+rows.at(-1).date:'同步新开奖后显示'}</small></section>`;
  const chart=n?`<div class="compare"><section class="card">
    <div class="row adapt">${title('bars','直选全中率')}<div class="caption"><i class="legend"></i>随机理论值 0.50%</div></div>
    ${studyOrder.map(k=>`<div class="methodRow"><b>${studyNames[k]}<span class="chartLabel">${scores[k]} / ${n} 期</span></b>
    <div class="track"><i style="background:${['#d19941','#9686c8','#9ab2af','#4984c4','#648c88','#d38c37','#5197bc','#00866b'][k]};width:${scores[k]/n/scale*100}%"></i><em style="left:${.5/scale}%"></em></div><strong>${(100*scores[k]/n).toFixed(2)}%</strong></div>`).join('')}
    <div class="note">95% 区间（Wilson）　新法 ${interval(scores[7],n)}　原法 ${interval(scores[5],n)}</div></section>
    <section class="card latest"><div class="row"><h2>双均值组合模型</h2><small>每期 5 组</small></div>
    <div class="score">${(100*scores[7]/n).toFixed(2)}%</div>
    <p>与凑9＋三期均值＋频次相比，命中率${delta}。两者共同命中 ${shared} 期，仅新法命中 ${added} 期，仅原法命中 ${lost} 期。</p>
    <p>双侧配对精确检验 p = ${p.toFixed(3)}。${p>=.05?'目前没有足够证据说明命中率存在稳定差异。':'仍需用新开奖验证。'}</p>
    </section></div>
    <section class="card panel">
    <div class="row adapt">${title('trend','每期如何从 1,000 组选到 5 组')}<button class="link" onclick="go(5)">查看斜线算法 ${icon('arrow')}</button></div>
    <div class="pick-stat"><div><small>① 凑9后平均保留</small><b>${(rows.reduce((a,r)=>a+r.size,0)/n).toFixed(1)} 组</b><small>包含实开 ${rows.filter(x=>x.keep).length} 期</small></div>
    <div><small>② 同时符合两种均值</small><b>${(rows.reduce((a,r)=>a+r.bothSize,0)/n).toFixed(1)} 组</b><small>包含实开 ${rows.filter(x=>x.bothKeep).length} 期</small></div>
    <div><small>③ 频次取前一半</small><b>${(rows.reduce((a,r)=>a+r.finalSize,0)/n).toFixed(1)} 组</b><small>包含实开 ${rows.filter(x=>x.finalKeep).length} 期</small></div>
    <div><small>④ 模型按分数取前 5</small><b>5 组</b><small>全中 ${scores[7]} 期</small></div></div>
    <p class="note">凑9固定使用空白行第 1、4、9、9 格及上行第 11 格，整除时排除 0 和 9。分别计算前两期、前三期三位数的算术平均，向下取整并补足三位。候选号码至少包含两期均值中的一个数字，并至少包含三期均值中的一个数字，同一数字可同时满足两项。按此前 15 期百、十、个位对应数字的出现次数之和排序，保留前 50%（组数向上取整）。再由原学习模型从中选出 5 组。每步同分优先小号。原法只用凑9和三期均值过滤，按频次取前 5 组。双均值频次对照只加两期均值，不用模型。</p>
    <p class="note">${rightRule}1,250 期为已看过的历史记录。新增开奖单列，便于跟踪后续表现。</p></section>`:
    `<section class="card">第 2026343 期之后暂无新增记录。同步后按固定规则逐期复算，计算每一期时只使用该期之前的数据。</section>`;
  const models=`<section class="card panel">
    <div class="row adapt">${title('lab','学习和选型')}<span class="tag">入选 · ${modelNames[report.model]}</span></div>
    <p class="note panel">用最早 1,000 期建立模型，再用 750 期比较概率预测的平均对数损失，越低越好。选定算法后保持参数更新规则不变。接下来 1,000 期先预测、再核对、再学习。最后 250 期在设计模型前看过，单独报告。</p>
    <div class="scroll"><table><thead><tr><th>候选方法</th><th>选型期全中次数</th><th>平均对数损失</th><th>结果</th></tr></thead><tbody>
    ${modelNames.map((m,k)=>`<tr><td>${m}</td><td>${report.validationHits[k]} / 750</td><td>${report.losses[k].toFixed(4)}</td><td>${k===report.model?'<span class="tag">入选</span>':'未选'}</td></tr>`).join('')}
    <tr><td>均匀概率参考</td><td>—</td><td>${Math.log(1000).toFixed(4)}</td><td>基准</td></tr></tbody></table></div>
    ${n?`<p class="calcInfo">当前分段的模型损失为 ${(rows.reduce((a,r)=>a+r.loss,0)/n).toFixed(4)}，${rows.reduce((a,r)=>a+r.loss,0)/n>=Math.log(1000)?'没有优于':'低于'}均匀概率参考值 ${Math.log(1000).toFixed(4)}。</p>`:''}
    <details><summary>模型特征、样本划分和来源</summary><p>训练 2018122–2021099，选型 2021100–2023147，独立检验 2023148–2026093，补充复查 2026094–2026343。检验期不参与算法选择，期内较早的结果可用于之后的预测。随机对照每期按固定种子抽取 5 个不同号码。所列区间为命中比例的近似范围。</p>
    <p>频次法按位置各加 4 平滑，转移法统计相邻两期各位置数字的变化，各加 5 平滑。在线多项逻辑回归对 1,000 个候选归一化，使用逐位数字、同位转移、是否通过斜向筛选、和尾、跨度及下列 6 个特征。每次开奖后更新一次，学习率 0.03，权重保留系数 0.995。</p>
    <p>暂按以下口径用作学习特征，不另设固定排除条件。总和取三数之和，路和取三个数字各自除以 3 的余数之和，对子指恰好两位相同，大小和取 5–9 的个数（大记 1、小记 0），首尾跨度取百位与个位之差的绝对值，落码指与上期存在至少一个相同数字，不限位置。</p>
    <p>最新开奖优先同步<a href="https://www.cwl.gov.cn/ygkj/wqkjgg/fc3d/" target="_blank" rel="noopener">中国福彩网</a>，历史及备用数据来自<a href="https://caipiao.eastmoney.com/pub/Result/History/fc3d?page=1" target="_blank" rel="noopener">东方财富</a>。按<a href="https://opencai.com/lot/fc3d/history.html" target="_blank" rel="noopener">开奖历史</a>补齐 2024062–2024065，按<a href="https://www.3d178.cn/kaijiang/2023/2023311.shtml" target="_blank" rel="noopener">第 2023311 期记录</a>核正日期。</p></details>
    </section>`;
  const future=`<section class="card panel">${title('list','下期模拟记录')}<p class="note">已学习至第 ${data[0][0]} 期。两期均值 ${report.mean2}，三期均值 ${report.mean3}。凑9保留 ${report.size} 组，双均值保留 ${report.bothSize} 组，频次保留 ${report.finalSize} 组，再按模型得分取前 5 组。同步后可在“新增”中核对。</p>
    <div class="trial panel">${studyOrder.map(k=>`<div><b>${studyNames[k]}</b>${chips(report.next[k])}</div>`).join('')}</div></section>`;
  const visible=rows.filter(r=>[true,r.hits.some(Boolean),r.hits[7],r.hits[7]!==r.hits[5]][studyFilter]).reverse();
  const detail=n?`<section class="card panel"><div class="row adapt">${title('list','逐期验证')}<div class="tools adapt" style="max-width:100%"><div style="max-width:100%;overflow:auto">${tabs(['全部','任一命中','新法命中期','两法差异'],studyFilter,'studyFilter')}</div><button class="btn" onclick="exportStudy()">${icon('down')}导出 ${n} 期</button></div></div>
  <div class="scroll checkList"><table><thead><tr><th>开奖期号</th><th>实开</th><th>与三期均值原法对照</th><th>两期 / 三期</th><th>凑9 → 双均值 → 频次</th>${studyOrder.map(k=>'<th>'+studyNames[k]+'</th>').join('')}</tr></thead><tbody>
  ${visible.map(r=>`<tr><td>${r.issue}</td><td class="mini">${r.s}</td><td>${outcome(r)}</td><td>${r.mean2} / ${r.mean3}</td><td>${r.size} → ${r.bothSize} → ${r.finalSize}</td>${studyOrder.map(k=>`<td>${r.predictions[k].map(s=>s===r.s?'<b class="tag">'+s+' ✓</b>':s).join('　')}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="13">此筛选下暂无记录</td></tr>'}</tbody></table></div></section>`:'';
  return summary+chart+future+models+detail;
}
// Formula comparison. Refreshing data appends rows without changing the two historical segments.
function formulaStudy(input,nextOnly=false,fullIndex=-1){
  const records=(nextOnly?input.slice(0,15):input.slice()).reverse();
  if(!nextOnly&&records[2999]?.[0]!=='2026343')throw Error('数据范围有变');
  const digits=Array.from({length:1000},(_,n)=>[Math.floor(n/100),Math.floor(n/10)%10,n%10]);
  const masks=digits.map(([a,b,c])=>(1<<a)|(1<<b)|(1<<c));
  const nums=records.map(r=>+r[2]);
  const sorted=nums.map(n=>Number(digits[n].slice().sort().join('')));
  const matrix=nums.map((n,i)=>{
    const [a,b,c]=digits[n],s=a+b+c,u=i?nums[i-1]%10:0;
    return [a,b,c,Math.floor(s/10),s%10,Math.max(a,b,c)-Math.min(a,b,c),Math.abs(a-c),s?1+(s-1)%9:0,(a-u+10)%10,(b-u+10)%10,(c-u+10)%10];
  });
  const values=Array.from({length:1000},(_,i)=>i);
  const output=[];
  // The next draw has no target. Return its picks without adding a row to any backtest.
  for(let t=15;t<records.length+Number(nextOnly);t++){
    const prev=nums[t-1],[a,b,c]=digits[prev],sum=a+b+c;
    const unique=n=>[...new Set(String(n).split('').reverse())].slice(0,3).reduce((m,v)=>m|(1<<Number(v)),0);
    const filters=[
      1<<((4*a+9*b+9*c+3)%10),
      (1<<((sum+1)%10))|(1<<((sum+9)%10)),
      masks[Math.floor((prev+nums[t-2])/2)],
      masks[Math.floor((prev+nums[t-2]+nums[t-3])/3)],
      masks[Math.floor((sorted[t-1]+sorted[t-2]+sorted[t-3]+sorted[t-4])/4)],
      unique((sum+digits[nums[t-3]][1]+6)*614),
      unique((a*147+b*258+c*369)*179)
    ];
    const f=new Int16Array(30),s=fixedTotals(matrix,t);
    for(let j=0;j<15;j++){
      const r=matrix[t-j-1];
      f[r[0]]++;f[10+r[1]]++;f[20+r[2]]++;
    }
    const rank=values.map(n=>f[digits[n][0]]+f[10+digits[n][1]]+f[20+digits[n][2]]);
    const order=values.slice().sort((i,j)=>rank[j]-rank[i]||i-j);
    const picks=Array.from({length:21},()=>[]),sizes=Array(21).fill(0),kept=Array(21).fill(false);
    const target=nums[t],priority=[];
    const add=(k,n)=>{
      if(k===fullIndex)priority.push(n);
      sizes[k]++;
      if(n===target)kept[k]=true;
      if(picks[k].length<5)picks[k].push(String(n).padStart(3,'0'));
    };
    for(const n of order){
      const [x,y,z]=digits[n];
      const original=(s[0]+x)%9&&(s[1]+y)%9&&(s[2]+z)%9&&(s[3]+(x+y+z)%10)%9&&(s[4]+Math.max(x,y,z)-Math.min(x,y,z))%9;
      if(original)add(0,n);
      const use=k=>{add(k,n);if(original)add(k+10,n)};
      if(x!==9-a&&y!==9-b&&z!==9-c)use(1);
      if(x!==(a+5)%10&&y!==(b+5)%10&&z!==(c+5)%10)use(2);
      if(x!==a*a%10&&y!==b*b%10&&z!==c*c%10)use(3);
      for(let j=0;j<filters.length;j++)if(masks[n]&filters[j])use(4+j);
    }
    for(const p of picks)if(p.length<5)for(const code of picks[0])if(p.length<5&&!p.includes(code))p.push(code);
    if(nextOnly){
      if(fullIndex<0)return {picks,sizes};
      const pool=[...new Set([...picks[fullIndex].map(Number),...priority,...order])].map(n=>String(n).padStart(3,'0'));
      return {picks,sizes,pool};
    }
    const [issue,date,win]=records[t];
    output.push({issue,date,win,picks,sizes,kept,hits:picks.map(p=>p.includes(win)),
      squareMatches:digits[target].filter((v,j)=>v!==digits[prev][j]**2%10).length});
  }
  return output;
}

const methodLinks=['https://www.17500.cn/arts/sdetail-1042555.html','https://www.cz89.com/read_3612664.htm','https://m.17500.cn/arts-m/sdetail-1117415.html'];
const formulas=[
 ['斜向凑9','原五条斜线排除后按频次选 5 组。',-1],
 ['合9对码','每个位置排除 9 减去上期同位数字的结果。',0],
 ['差5对码','各位置排除上期同位数字加 5 的个位数。',0],
 ['平方尾','各位置排除上期同位数字平方的个位数。',0],
 ['加权独胆','上期百、十、个位分别乘 4、9、9，求和加 3 取个位。',1],
 ['和尾邻码','上期和值尾数分别加减 1，逢 10 回绕。',2],
 ['两期均值','前两期三位数的算术平均，向下取整。',1],
 ['三期均值','前三期三位数相加后除以 3，向下取整并补足三位。',1],
 ['四期排序均值','前四期各自从小到大重排三位数，再求平均并向下取整。',1],
 ['614 取胆','上期和值、前三期中最早一期的十位和 6 相加，再乘以 614，从右取最多三个不同数字。',1],
 ['179 取胆','上期百、十、个位分别乘 147、258、369，相加后乘 179，从右取最多三个不同数字。',2]
];
let methodData,methodInput,methodWorker,methodError=false,methodIndex=17,methodSet=1,methodOnly=1;
function prepareMethods(){
  if(methodWorker)methodWorker.terminate();
  methodInput=data;methodData=null;methodError=false;
  const src=studyWorkerSource(formulaStudy);
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  const w=methodWorker=new Worker(url);URL.revokeObjectURL(url);
  const finish=rows=>{
    if(w!==methodWorker)return;
    w.terminate();methodWorker=null;methodError=!rows;methodData=rows;
    if(page===7)render();
    if(page===0&&$('planScore')){
      $('planScore').innerHTML=scoreLine();
      $('planHistory').innerHTML=planHistory();
    }
  };
  w.onmessage=e=>finish(e.data);w.onerror=()=>finish(null);
  w.postMessage(data);
}
function methodName(k){return (k>10?'凑9＋':'')+formulas[k>10?k-10:k][0]}
function methodExport(){
  const header=['期号','日期','实开','区间',...methodData[0].picks.map((_,k)=>methodName(k)+'·5组'),...methodData[0].picks.map((_,k)=>methodName(k)+'·全中')];
  const rows=methodData.map((r,i)=>[r.issue,r.date,r.win,i<1735?'前段':i<2985?'后段':'新增',...r.picks.map(x=>x.join(' ')),...r.hits.map(Number)]);
  download(rows,'福彩3D民间公式逐期验证',header)
}
function methodsPage(){
  if(methodInput!==data)prepareMethods();
  const upcoming=nextForecastPanel();
  if(methodError)return upcoming+'<section class="card">回测读取失败，<button class="link" onclick="prepareMethods();render()">重新计算</button></section>';
  if(!methodData)return upcoming+'<section class="card">正在逐期计算 20 种组合的候选范围和命中情况…</section>';
  const pre=methodData.slice(0,1735),post=methodData.slice(1735,2985),all=methodData.slice(0,2985),fresh=methodData.slice(2985);
  const group=[pre,post,all,fresh],rows=group[methodSet],n=rows.length;
  const totals=group.map(g=>formulas.flatMap((_,i)=>i?[i,i+10]:[0]).sort((a,b)=>a-b).map(k=>g.reduce((s,r)=>s+Number(r.hits[k]),0)));
  const best=v=>v.indexOf(Math.max(...v.slice(1)),1);
  const early=best(totals[0]),late=best(totals[1]);
  const pct=(v,d)=>(100*v/d).toFixed(2)+'%';
  const rate=(k,s)=>pct(totals[s][k],group[s].length);
  const k=methodIndex,j=k>10?k-10:k,def=formulas[j];
  const nextPicks=formulaStudy(data,true).picks[k];
  const cell=(id,g)=>`<td>${group[g].length?`<b class="${id===best(totals[g])?'teal':''}">${rate(id,g)}</b> · ${totals[g][id]} 次`:'—'}</td>`;
  const controls=`<div class="row adapt">${title('bars','按时间分段比较')}<button class="btn" onclick="methodExport()">${icon('down')}导出全部逐期结果</button></div>`;
  const head=`<div class="compare"><section class="card">
    ${title('trend','民间公式 · 固定区间回测')}
    <div class="pick-stat"><div><small>前段第一 · ${methodName(early)}</small><b>${rate(early,0)} → ${rate(early,1)}</b></div><div><small>后段第一 · ${methodName(late)}</small><b>${rate(late,0)} → ${rate(late,1)}</b></div></div>
    <p class="note">此处统计截至第 2026343 期，箭头从前 1,735 期指向后 1,250 期。后段最高分来自同时比较 20 种方案，不能直接视为未来命中率。每期选 5 组的随机理论值是 0.50%。</p></section>
    <section class="card latest"><div class="row"><h2>${methodName(late)}</h2><small>固定后段最高</small></div><div class="score">${rate(late,1)}</div>
    <p>后段命中 ${totals[1][late]} 次，前后合计 ${totals[2][late]} / 2,985 期（${rate(late,2)}）。</p></section></div>`;
  const ranking=`<section class="card panel">${controls}
    <p class="note panel">${rightRule}全部按此前 15 期同位置频次之和降序取前 5 组，同分优先小号。点方法名可查看公式来源、取值与命中期号。</p>
    <div class="scroll checkList"><table><thead><tr><th>方法</th><th>前段 · 1,735 期</th><th>后段 · 1,250 期</th><th>合计 · 2,985 期</th><th>新增 · ${fresh.length} 期</th></tr></thead><tbody>
    ${[0,...Array.from({length:20},(_,i)=>i+1).sort((a,b)=>totals[1][b]-totals[1][a]||a-b)].map(id=>`<tr style="${id===k?'background:#e7f7f0':''}"><td><button class="link" onclick="methodIndex=${id};render();$('formulaDetails').scrollIntoView({block:'start'})">${methodName(id)} ${id===0?'（对照）':id===k?' · 已选':''}</button></td>${group.map((g,i)=>cell(id,i)).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  const selected=rows.filter(r=>!methodOnly||r.hits[k]).reverse();
  const details=`<section class="card panel" id="formulaDetails"><div class="row adapt">
  <select aria-label="民间公式" onchange="methodIndex=+this.value;render()">${opts(totals[0].map((_,i)=>[i,methodName(i)]),k)}</select>
  <div style="overflow:auto;max-width:100%">${tabs(['前段','后段','合计','新增'],methodSet,'methodSet')}</div></div>
  <div class="ndRow ndSelected"><div class="ndName"><h3>所选公式试算 · ${upcomingIssue()} 期</h3><small>${methodName(k)} · 近 15 期频次</small></div>
    <div class="forecastChips">${nextPicks.map(s=>`<strong>${s}</strong>`).join('')}</div></div>
  <p class="note panel">${def[1]}${j>=4?'保留至少包含一个所取数字的号码。':''}${k>10?'同时应用原五条斜线排除条件。':''} ${j?`<a href="${methodLinks[def[2]]}" target="_blank" rel="noopener">公式原文 ↗</a>`:''}</p>
  ${n?`<div class="pick-stat"><div><small>统计区间</small><b style="font-size:15px">${rows[0].date} 至 ${rows.at(-1).date}</b></div>
  <div><small>平均保留</small><b>${(rows.reduce((a,r)=>a+r.sizes[k],0)/n).toFixed(1)} 组</b></div>
  <div><small>保留范围包含实开</small><b>${pct(rows.filter(r=>r.kept[k]).length,n)}</b></div>
  <div><small>最终 5 组命中</small><b>${totals[methodSet][k]} 次 · ${rate(k,methodSet)}</b></div></div>
  ${tabs(['全部期次','只看命中'],methodOnly,'methodOnly')}
  <div class="scroll checkList"><table><thead><tr><th>期号</th><th>日期</th><th>实开</th><th>筛选余量</th><th>最终 5 组</th></tr></thead><tbody>${selected.map(r=>`<tr><td>${r.issue}</td><td>${r.date}</td><td class="mini">${r.win}</td><td>${r.sizes[k]}${r.sizes[k]<5?'（补足）':''}</td><td>${r.picks[k].map(s=>s===r.win?'<b class="tag">'+s+' ✓</b>':s).join('　')}</td></tr>`).join('')||'<tr><td colspan="5">该时段没有命中</td></tr>'}</tbody></table></div>`:'<p class="note panel">第 2026343 期之后暂无记录，点击同步开奖可继续验证。</p>'}</section>`;
  return upcoming+head+ranking+details+`<section class="card panel">${title('info','为什么排除准确率高，全中率却很低？')}
  <p class="note panel">以平方尾为例，每个位置排除一个数字，即使随机排除也有 90% 的机会避开正确数字。后段共 3,750 个位置，实测避开率 ${pct(post.reduce((a,r)=>a+r.squareMatches,0),3750)}。三个位置各剩 9 个选择，仍有 729 组，最终选 5 组时命中率为 ${rate(3,1)}。</p>
  <p class="note panel">原帖主要提供排除条件或候选数字。取整、保留前导零、邻码回绕、至少包含一个候选数字、叠加凑9、频次排序及同分处理是本次统一的实测约定。少于 5 组时按凑9＋频次补足。前 15 期只提供历史数据，后续逐期计算。新增开奖不参与历史排名。</p></section>`
}


// An independent simulation. Every possible draw is evaluated from the same
// cut-off. Inserting it affects row 1 and the alternating row that skipped
// the reference draw. The other pair history carries over without a new term.
const combine=(()=>{
  let at='',n=5,method=0,chosen=0,showAll=false,active=null;
  const labels=['百位','十位','个位','和尾','跨度','百个跨','数根','路和'];
  const methods=['开奖重算','原表续算','两表同时筛选'];
  const names=['逐期','两期','错期'];
  const fmt=a=>a.join('/')||'–';
  const comp=total=>values10.filter(d=>total+d>0&&(total+d)%9===0);
  const {calcVals,allVals}=ledger;
  const webCode=id=>String(id);
  function make(i=0,mode=0,qty=5){
    if(i<0||data.length-i<29)return null;
    const [basis,day,previous]=data[i];
    const issue=data[i-1]?.[0]||(day.endsWith('12-31')?String(+basis.slice(0,4)+1)+'001':String(+basis+1));
    const actual=ledger.build(data,i,false,false),original=ledger.build(data,i,true,false);
    const raw=original.original;
    if(!raw)mode=0;
    const base=calcVals(previous);
    const grid=[];
    for(let j=i;j<=i+10;j++)grid[j]=cells(data[j][2],data[j+1][2]);
    const {lines,pool}=scanSheet(i,grid,{origins:baseCells,zero:0});
    const mean=String(Math.floor(data.slice(i,i+3).reduce((sum,r)=>sum+Number(r[2]),0)/3)).padStart(3,'0');
    const prior=data.slice(i,i+15),f=[1,2,3].map(p=>freq(prior,p));
    const cut=actual.blocks.map((rows,k)=>[0,2].map(m=>{
      const a=rows[m].choices,b=original.blocks[k][m].choices;
      return mode===2?[...new Set([...a,...b])].sort():mode===1?b:a;
    }));
    const qualify=pool.filter(s=>[...mean].some(d=>s.includes(d)));
    const allow=s=>{
      const val=allVals[+s],delta=val.map((v,k)=>k===7?v:Math.abs(v-base[k]));
      const hits=[];
      cut.forEach((r,k)=>r.forEach((choices,j)=>{if(choices.includes(delta[k]))hits.push(labels[k]+(j?'错期':'逐期'))}));
      const freq=s.split('').map((d,j)=>f[j][d]);
      return {s,val,delta,hits,freq,score:sum(freq),left:cells(s,previous)};
    };
    const candidates=qualify.map(allow).filter(t=>!t.hits.length).sort((a,b)=>b.score-a.score||+a.s- +b.s);
    const picks=candidates.slice(0,qty);
    const archived=plans.find(p=>p.basis===basis&&p.issue===issue);
    const compare=(archived?.picks||[]).map(s=>({...allow(s),selected:picks.some(t=>s===t.s)}));
    const working=mode===1?original:actual;
    const rows=working.blocks.flatMap((g,k)=>g.map((row,m)=>{
      const orig=original.blocks[k][m],rec=actual.blocks[k][m];
      return {k,m,orig,rec,row,changed:orig.items.some(t=>t.diff),pos:[0,2,1][m]};
    }));
    const start=Math.max(i+28,actual.pivot),acc=paperCols.map(()=>0),history=[];
    for(let j=start;j>=i;j--){
      const [id,,code]=data[j],v=boardCells(code,data[j+1]?.[2]).slice(0,paperCols.length);
      const red=v.map((x,k)=>{
        if(x==null)return false;
        acc[k]+=x;
        return k!==3&&x>0&&x<9&&acc[k]%9===0;
      });
      history.push({id,code,v,red});
    }
    return {basis,issue,previous,base,mode,qty,mean,lines,raw,rows,cut,history,acc,pool:pool.length,
      matched:qualify.length,candidates,picks,compare,win:i?data[i-1][2]:'',i};
  }
  function extend(r,p){
    const addition=r.m===1?null:p.delta[r.k];
    const total=r.row.total+(addition??0);
    return {addition,total,choices:comp(total),origTotal:r.orig.total+(addition??0),reTotal:r.rec.total+(addition??0)};
  }
  function markedLeft(row){
    return row.left.map((n,k)=>n>0&&n<9&&k!==3&&(active.acc[k]+n)%9===0);
  }
  function select(patch){
    if(patch.at!=null)at=patch.at;
    if(patch.n!=null)n=patch.n;
    if(patch.method!=null)method=patch.method;
    chosen=patch.chosen??0;
    render();
  }
  function show(){
    const i=Math.max(0,data.findIndex(r=>r[0]===at));
    active=make(i,method,n);
    if(!active)return '<section class="card">至少需要 29 期记录才能完整合成。</section>';
    const a=active;
    method=a.mode;
    if(chosen>=a.picks.length)chosen=0;
    const p=a.picks[chosen],changed=a.rows.filter(r=>r.changed);
    const settings=`<div class="mxControls">
      <label>截止期号<select aria-label="合成截止期号" onchange="combine.select({at:this.value})">${opts(data.slice(0,Math.min(200,data.length-28)).map(([id,,s],idx)=>[idx?id:'',id+' · '+s+(idx===0?'（最新）':'')]),i?at:'')}</select></label>
      <label>八区取数<select aria-label="八区取数" onchange="combine.select({method:+this.value})">${opts(methods.slice(0,a.raw?3:1).map((v,j)=>[j,v]),method)}</select></label>
      <label>合成组数<select aria-label="合成组数" onchange="combine.select({n:+this.value})">${opts([3,5,8,10].map(m=>[m,m+' 组']),n)}</select></label>
      <button class="link" onclick="combine.select({at:'',n:5,method:0})">恢复最新</button>
    </div>`;
    const stage=[['全部号码',1000],['斜向凑 9',a.pool],['三期均值 '+a.mean,a.matched],['八区筛选',a.candidates.length],['频次排序',a.picks.length]];
    const tie=p&&a.candidates[n]?.score===a.picks.at(-1).score;
    const header=`<section class="card mxTop">
      ${settings}
      <div class="pwInline mxHead">${title('lab','第 '+a.issue+' 期 · '+a.picks.length+' 组合成结果')}<span class="tag">${i?'历史试算':'随开奖更新'} · 独立模拟</span></div>
      <div class="mxPicks" style="--count:${n===3?3:n===8?4:5}">${a.picks.map((r,j)=>`<button type="button" aria-label="合成第 ${j+1} 组 ${r.s}" aria-pressed="${j===chosen}" onclick="combine.select({chosen:${j}})"><strong>${r.s}</strong><small>和值 ${sum(r.s)} · 跨度 ${r.val[4]}</small><small>频次合计 ${r.score}</small></button>`).join('')}</div>
      ${a.picks.length<n?`<p class="mxTip">满足全部条件的只有 ${a.picks.length} 组，未用不合条件的号码补齐。</p>`:''}
      <div class="mxFlow">${stage.map(([txt,total])=>`<span>${txt}<b>${total}</b></span>`).join('<em>›</em>')}</div>
      <p class="note">每组都从第 ${a.basis} 期的 ${a.previous} 单独往下填一行。点选号码可查看两侧表格。${tie?'末位有同分号码，按号码从小到大取前 '+n+' 组。':''}${a.mode===2?'两种口径的补数都避开，续写表按开奖重算展示。':''}</p>
      ${a.win?`<div class="mxTip">历史对照　第 ${a.issue} 期实开 <b>${a.win}</b>，${a.picks.some(r=>r.s===a.win)?'进入':'未进入'}这 ${a.picks.length} 组。实开仅供事后核对。</div>`:''}
    </section>`;
    const lead=`<section class="card panel mxSummary">
      <div class="pwInline">${title('list','各组合成表')}<button class="link" onclick="combine.csv()">${icon('down')} 导出全部组</button></div>
      <div class="auScroll"><table class="mxCompare"><thead><tr><th>模拟号</th>${[...labels,'和值','形态','位置频次'].map(s=>`<th>${s}</th>`).join('')}</tr></thead>
      <tbody>${a.picks.map((row,j)=>`<tr class="${j===chosen?'mxOn':''}"><td><button class="link" onclick="combine.select({chosen:${j}})">${row.s}</button></td>${row.val.map(v=>`<td>${v}</td>`).join('')}<td>${sum(row.s)}</td><td>${shape(row.s)}</td><td>${row.freq.join(' + ')} = ${row.score}</td></tr>`).join('')}</tbody></table></div>
      <details><summary>查看五条斜线和八区的排除值</summary>
        <p class="note">${rightRule}五条斜线排除 ${a.lines.map((l,k)=>fields[k]+' '+fmt(l.cut)).join('、')}。在剩余号码中，至少含三期均值 ${a.mean} 的一个数字，才进入八区筛选。</p>
        <div class="auScroll"><table><thead><tr><th>原行</th>${labels.map(s=>`<th>${s}</th>`).join('')}</tr></thead>
        <tbody>${['逐期','错期'].map((s,m)=>`<tr><td>${s}</td>${a.cut.map(t=>`<td>${fmt(t[m])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="note">每次模拟仅追加一期。第 ① 至 ⑦ 区先算新值与上期值的差，取绝对值。第 ⑧ 区直接取新路和。按你的凑 9 排除法，如果新增项让原逐期行或原错期行的累计达到 9 的正倍数，就排除该号码。0、9 都参与计算。原两期行直接转为下一期的错期行。</p>
        <p class="note">其余号码按近 15 期百、十、个位各自出现次数相加排序，同分按号码升序。频次只是排序依据。未确定含义的单行手记不参与筛选。</p>
      </details>
      ${a.compare.length?`<details><summary>与原存档 5 组对照　重合 ${a.compare.filter(r=>r.selected).length} 组</summary>
       <div class="mxSaved">${a.compare.map(r=>`<div><b>${r.s}</b><span>${r.selected?'也在本次合成内':r.hits.length?'遇到补数 · '+r.hits.join('、'):'通过筛选，排在本次组数之外'}</span></div>`).join('')}</div></details>`:''}
    </section>`;
    return `<div class="mxPage">${header}${p?lead+diffTable(a,p)+paper(a,p):''}
      <p class="note panel">本页自动生成试算表，保留原始开奖、手写记录与预测存档。历史吻合程度无法证明未来开奖概率提高。</p></div>`;
  }
  function diffTable(a,p){
    const list=a.rows.filter(r=>showAll||r.changed||!a.raw);
    return `<section class="card panel mxDiff">
      <div class="pwInline">${title('pair',p.s+' · 补数变化表')}${a.raw?`<div class="tabs"><button aria-pressed="${!showAll}" class="${showAll?'':'on'}" onclick="combine.all(false)">只看分歧 ${a.rows.filter(r=>r.changed).length} 行</button><button aria-pressed="${showAll}" class="${showAll?'on':''}" onclick="combine.all(true)">全部 24 行</button></div>`:''}</div>
      <p class="note">${a.raw?'原记与重算按相同的截止期对照。':'早于手写表截止期，只使用当时的开奖记录。'}最后两列按${a.mode===1?'原表续算':'开奖重算'}填入 ${p.s}，显示追加后的累计和补数。</p>
      <div class="auScroll"><table><thead><tr><th>区域 · 原行</th>${a.raw?'<th>原记 → 重算</th><th>累计变化</th><th>补数变化</th>':'<th>累计</th><th>补数</th>'}<th>新行 · 新增</th><th>合成累计</th><th>合成补数</th></tr></thead>
      <tbody>${list.map(r=>{
        const dif=r.orig.items.filter(t=>t.diff),v=extend(r,p);
        return `<tr><td>${labels[r.k]} · ${names[r.m]}</td>
        ${a.raw?`<td>${dif.length?`<span class="auBad">${dif.map(t=>t.v).join('')}</span> → <span class="auGood">${dif.map(t=>t.actual).join('')}</span>`:'一致'}</td><td>${r.orig.total} → ${r.rec.total}</td><td>${fmt(r.orig.choices)} → ${fmt(r.rec.choices)}</td>`:`<td>${r.rec.total}</td><td>${fmt(r.rec.choices)}</td>`}
        <td>${names[r.pos]} · ${v.addition==null?'沿用':'+ '+v.addition}</td><td>${v.total}</td><td class="auGood">${fmt(v.choices)}</td></tr>`;
      }).join('')}</tbody></table></div>
      <p class="note">补数随每一行的累计单独变化。点上方任一号码，表格会重新计算。</p>
    </section>`;
  }

  function paper(a,p){
    const header=`<tr><th>期号</th>${paperCols.map((s,i)=>`<th>${i===4?'和尾':s}</th>`).join('')}</tr>`;
    const row=(id,v,marked,cls='')=>`<tr class="${cls}"><td>${id}</td>${v.map((x,j)=>`<td><span class="${marked[j]?'mxRed':''}">${x??'–'}</span></td>`).join('')}</tr>`;
    const left=`<div class="mxSheet"><table><thead>${header}</thead><tbody>${a.history.map(t=>row(t.id,t.v,t.red)).join('')}</tbody>
      <tfoot>${row('模拟 '+a.issue.slice(-3),p.left,markedLeft(p),'mxFuture')}</tfoot></table></div>`;
    const right=labels.map((s,k)=>{
      const rows=a.rows.filter(r=>r.k===k).sort((r,t)=>r.pos-t.pos);
      const note=k===7?p.s.split('').map(v=>+v%3).join(' + ')+' = '+p.delta[k]:`|${a.base[k]} − ${p.val[k]}| = ${p.delta[k]}`;
      return `<section class="mxSide"><div class="pwInline"><h3>${'①②③④⑤⑥⑦⑧'[k]} ${s}</h3><small>${note}</small></div>
        ${rows.map(r=>{
          const x=extend(r,p);
          return `<div class="mxLine"><small>${names[r.pos]}</small><div class="mxStrip">${r.row.items.map(t=>`<span class="${t.under?'mxRed':''} ${t.diff?'mxAmber':''}">${t.v}</span>`).join('')}${x.addition!=null?`<b>${x.addition}</b>`:''}</div><strong title="累计 ${x.total}">${x.total}</strong><b title="补数 ${fmt(x.choices)}">${fmt(x.choices)}</b></div>`;
        }).join('')}</section>`;
    }).join('');
    return `<section class="card panel mxPrint">
      <div class="pwInline"><div>${title('list','模拟填表 · '+p.s)}<p class="note">绿色是新增项，黄底标出原记与重算的分歧。右侧末两列为累计和补数。</p></div>
      <div class="tabs mxPicker">${a.picks.map((t,j)=>`<button class="${j===chosen?'on':''}" onclick="combine.select({chosen:${j}})">${t.s}</button>`).join('')}</div></div>
      <div class="mxLeaves"><div>${left}<p class="note">左表从第 ${a.history[0].id} 期逐列累计，沿用手写标线。模拟行和手画红线互不影响。</p></div><div>${right}</div></div>
      <div class="pwInline"><button class="btn" onclick="combine.drawing()">${icon('pen')}打开原红线表</button><button class="link" onclick="window.scrollTo(0,0)">回到合成结果 ↑</button></div>
    </section>`;
  }
  function csv(){
    const a=active;
    if(!a?.picks.length)return toast('当前没有符合条件的合成组。');
    const headings=['截止期','模拟期','取数方式','组号','模拟号',...paperCols,'路和','和值','形态','位置频次','区域','原行','原记累计','重算累计','原记补数','重算补数','新行','新增项','合成累计','合成补数','合成后数列（空格分隔）'];
    const rows=a.picks.flatMap((p,j)=>a.rows.map(r=>{
      const x=extend(r,p),seq=r.row.items.map(t=>t.v);
      if(x.addition!=null)seq.push(x.addition);
      return [a.basis,a.issue,methods[a.mode],j+1,'号码 '+p.s,...p.left,p.val[7],sum(p.s),shape(p.s),p.score,labels[r.k],names[r.m],
        a.raw?r.orig.total:'',r.rec.total,a.raw?'补 '+fmt(r.orig.choices):'','补 '+fmt(r.rec.choices),
        names[r.pos],x.addition??'沿用',x.total,'补 '+fmt(x.choices),seq.join(' ')];
    }));
    download(rows,'自动合成_'+a.issue+'_'+a.picks.length+'组',headings);
  }
  function drawing(){
    ledger.state.open=false;
    Object.assign(boardState,{up:true,dir:0,redMode:0,range:50,col:TAIL_COL,end:-1,until:''});
    redSlope.enabled=true;
    if(location.hash!=='#diagonal')history.pushState(null,'','#diagonal');
    render();ink.choose('line');locateSlope();
  }
  function mount(){
    const el=document.querySelector('.mxSheet');
    if(el)el.scrollTop=el.scrollHeight;
    document.querySelectorAll('.mxStrip').forEach(t=>t.scrollLeft=t.scrollWidth);
  }
  return {make,extend,show,select,csv,mount,drawing,all(v){showAll=v;render()}};
})();

// Compare a fixed pair of policies. The target digit is read only after both lists are locked.
const pairTest=(()=>{
  const cutoff='2026343',windowSize=26;
  let snapshot,cache=new Map(),part=0,filter=0,offset=0,job=0;
  function predict(i,full=false){
    const base=planForNext(i);
    const right=ledger.trial(ledger.build(data,i,false,false,true));
    const allowed=new Set(right.pool);
    const pool=base.filtered.filter(s=>allowed.has(s));
    const picks=ranked(i,pool),strict=picks.length;
    for(const code of base.picks){
      if(picks.length===5)break;
      if(!picks.includes(code))picks.push(code);
    }
    return {basis:data[i][0],issue:right.issue,seven:base.picks,picks,fill:picks.slice(strict),
      core:base.remaining,size:pool.length,lines:right.valid,mean:base.mean,
      pool:full?[...new Set([...picks,...ranked(i,pool,pool.length),...ranked(i,base.filtered,base.filtered.length),...ranked(i,numbers,1000)])]:undefined};
  }
  function check(i){
    const r=predict(i);
    const [,date,win]=data[i-1];
    return {...r,date,win,old:r.seven.includes(win),hit:r.picks.includes(win)};
  }
  function ranges(){
    const pivot=data.findIndex(r=>r[0]===cutoff),n=data.length-windowSize-pivot;
    return [[pivot+1,Math.min(n,1250),'原对照'],[pivot+1,Math.min(n,250),'近期'],[pivot+1,n,'完整历史'],[1,pivot,'新增']];
  }
  function rows(){
    const [start,n]=ranges()[part];
    return Array.from({length:n},(_,j)=>cache.get(start+j));
  }
  function view(){
    if(snapshot!==data){snapshot=data;cache=new Map();offset=0}
    const token=++job;
    if(!data.some(r=>r[0]===cutoff))return '<section class="card">缺少对照截止期，无法复现原区间。</section>';
    const [start,n]=ranges()[part];
    const tabs=`<div class="tabs ptTabs">${ranges().map(([_,len,label],j)=>`<button class="${part===j?'on':''}" onclick="pairTest.segment(${j})">${label} · ${len} 期</button>`).join('')}</div>`;
    if(!n)return tabs+'<section class="card panel">第 '+cutoff+' 期以后还没有新开奖。</section>';
    let i=start;
    const advance=()=>{while(i<start+n&&cache.has(i))i++};
    advance();
    if(i===start+n)return tabs+report(rows());
    function batch(){
      if(job!==token||page!==10||snapshot!==data)return;
      const deadline=performance.now()+16;
      do{cache.set(i,check(i));advance()}while(i<start+n&&performance.now()<deadline);
      if(i===start+n){render();return}
      $('ptProgress').textContent=(i-start)+' / '+n;
      setTimeout(batch,0);
    }
    setTimeout(batch,0);
    return tabs+`<section class="card panel" role="status">正在逐期核对两种方法　<b id="ptProgress">${i-start} / ${n}</b></section>`;
  }
  function report(list){
    const n=list.length,count=f=>list.filter(f).length,rate=x=>(100*x/n).toFixed(2)+'%';
    const a=count(r=>r.old),b=count(r=>r.hit),both=count(r=>r.old&&r.hit);
    const filled=count(r=>r.fill.length),picked=count(r=>r.fill.includes(r.win));
    const avg=key=>(list.reduce((t,r)=>t+r[key],0)/n).toFixed(1);
    const gain=a===b?'两法持平':(b>a?'多':'少')+'中 '+Math.abs(b-a)+' 期';
    const next=predict(0);
    return `<div class="ptCompare panel">
      <section class="card"><div class="row adapt">${title('bars','直选命中率')}<small>${list.at(-1).issue} – ${list[0].issue} 期</small></div>
        <div class="ptMetrics"><div><span>七格法</span><b>${rate(a)}</b><small>${a} / ${n} 期</small></div>
          <div><span>七格＋三向</span><b>${rate(b)}</b><small>${b} / ${n} 期</small></div>
          <div><span>组合变化</span><b>${gain}</b><small>${b>a?'+':''}${(100*(b-a)/n).toFixed(2)} 个百分点</small></div></div>
        <p class="note">两法共同命中 ${both} 期，七格法独中 ${a-both} 期，组合独中 ${b-both} 期。</p>
      </section>
      <section class="card"><div class="row adapt">${title('lab','第 '+next.issue+' 期组合试算')}</div>
        <div class="triPicks">${next.picks.map(s=>`<b>${s}</b>`).join('')}</div>
        <p class="note">截至 ${next.basis} 期，含三期均值 ${next.mean} 中任一位的 ${next.core} 组经三向排除后剩 ${next.size} 组。${next.fill.length?'另补 '+next.fill.join('、')+'。':''}独立模拟，首页存档不变。</p>
      </section>
    </div>
    <section class="card panel ptRules">
      <h3>每期如何选足 5 组</h3>
      <p>加入三向排除后，平均每期从 ${avg('core')} 组减至 ${avg('size')} 组。${filled} 期不足 5 组，按七格法的原排名补入不重复号码。组合共命中 ${b} 期，其中直接入选 ${b-picked} 期，补位命中 ${picked} 期。</p>
      <details><summary>核对取数条件和回测区间</summary>
        <p>七格法按原五条线筛选，百位只取右上七格，再保留包含三期均值任一数字的号码。组合只增加右图的三向排除。两法都按近 15 期同位置频次之和降序，同分按号码升序。</p>
        <p>固定右表八区各行长度，用开奖数据重算。0、9 参与累计但不另作端点。优先选能画出最多完整线的红线末格，再选最右的，同列取上行。左斜、垂直、右斜分别取三格凑 9 的正倍数，缺格跳过。前七区排除与上期的绝对差，第八区排除路和。手选交点不参与回测。</p>
        <p>每次仅用开奖前的记录。最早 26 期用于填满右表。原对照、近期和完整历史都截至第 ${cutoff} 期，新增开奖单列。每期五个不同号码随机直选的理论命中率为 0.50%。历史表现无法保证未来命中率。</p>
      </details>
    </section>
    <section class="card panel ptRecords"><div class="row adapt">${title('list','逐期号码')}
      <div class="tools"><select aria-label="回测明细筛选" onchange="pairTest.filter(+this.value)">${opts(['全部期次','任一命中','组合命中','需要补位'].map((s,i)=>[i,s]),filter)}</select>
      <button class="btn" onclick="pairTest.csv()">${icon('down')}导出 ${n} 期</button></div></div>
      <div id="ptList">${table(list)}</div></section>`;
  }
  function table(list){
    const selected=list.filter(r=>!filter||(filter===1?r.hit||r.old:filter===2?r.hit:r.fill.length));
    const size=50,total=selected.length;
    const codes=(r,set)=>set.map(s=>`<span class="${s===r.win?'ptHit':''} ${set===r.picks&&r.fill.includes(s)?'ptFill':''}">${s}</span>`).join('');
    return `<div class="row adapt ptNav"><small>${total?offset+1:0}–${Math.min(total,offset+size)} / ${total} 期　绿色为命中，橙色下划线为补位</small>
      <div class="tools"><button class="link" onclick="pairTest.flip(-50)" ${offset===0?'disabled':''}>上一页</button>
      <button class="link" onclick="pairTest.flip(50)" ${offset+size>=total?'disabled':''}>下一页</button></div></div>
      <div class="auScroll checkList"><table><thead><tr><th>期号</th><th>实开</th><th>七格法 5 组</th><th>组合 5 组</th><th>筛后余量</th><th>补位数</th><th>命中方法</th></tr></thead>
      <tbody>${selected.slice(offset,offset+size).map(r=>`<tr><td>${r.issue}</td><td><b>${r.win}</b></td><td>${codes(r,r.seven)}</td><td>${codes(r,r.picks)}</td><td>${r.size}</td><td>${r.fill.length}</td><td>${r.hit?r.old?'两法':'组合':r.old?'七格法':'—'}${r.fill.includes(r.win)?'（补位）':''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function csv(){
    const list=rows();
    download(list.map(r=>[r.issue,r.date,'号码 '+r.win,r.basis,r.seven.join(' '),r.picks.join(' '),+r.old,+r.hit,r.core,r.lines,r.size,r.fill.length,r.fill.length?'补 '+r.fill.join(' '):'无',+r.fill.includes(r.win)]),
      '七格与三向红线_'+list.at(-1).issue+'-'+list[0].issue,['期号','日期','实开','计算截止期','七格5组','组合5组','七格命中','组合命中','均值后余量','完整红线数','组合补位前余量','补位数','补位号码','补位命中']);
  }
  return {view,predict,check,csv,segment(k){part=k;filter=offset=0;render()},
    filter(k){filter=k;offset=0;$('ptList').innerHTML=table(rows())},
    flip(n){offset+=n;$('ptList').innerHTML=table(rows())}};
})();
function backoff(e){
  if(e.status===402){
    const day=86400000,now=Date.now()+8*3600000;
    nextStatusPoll=Date.now()+day-now%day;
  }else nextStatusPoll=Date.now()+300000;
}
// A direct ledger visit starts from locally available results. Only the normal
// scheduled draw refresh may subsequently need the authenticated results service.
let bookSeed=false;
function showSnapshot(){
  const latest=drawFeed.cached(publicDraws);
  if(!data.length||latest[0][0]>=data[0][0])installSnapshot(latest);
}
function installSnapshot(rows){
  if(data[0]?.[0]!==rows[0][0])finalSheet.follow();
  data=rows;plans=[];snapshot=true;ref=0;
  const due=Date.parse(data[0][1]+'T21:30:00+08:00')+86400000;
  live={latest:data[0][0],nextCheck:new Date(due).toISOString()};
  if(!bookRoute())comparison.start();
}
async function openPage(){
  if(!location.hash||location.hash==='#home')finalSheet.follow();
  if(location.hash==='#riddles'){render();return}
  if(location.hash==='#handan'){render();return}
  if(bookRoute()){
    if(!data.length&&publicDraws.length&&!opening){
      showSnapshot();bookSeed=!offlineFile;
    }
    if(data.length||opening){
      render();pollState();return;
    }
  }
  if(opening||data.length&&!bookSeed){render();pollState();return}
  bookSeed=false;
  opening=true;loadError='';render();
  try{
    if(offlineFile)showSnapshot();
    else await loadState();
  }catch(e){
    if(e.status===401||e.status===403)loadError='当前账号没有访问开奖数据的权限，请重新登录。';
    else if(publicDraws.length){showSnapshot();backoff(e)}
    else loadError='数据暂时无法加载，请稍后刷新页面。';
  }finally{opening=false}
  if(bookRoute()){
    if(!data.length&&loadError){$('main').textContent=loadError;return}
    render();pollState();return;
  }
  if(!data.length){render();return}
  const query=new URLSearchParams(location.search);
  if(location.hash==='#diagonal'&&(query.has('hewei')||query.has('right')))boardState.col=TAIL_COL;
  if(location.hash==='#diagonal'&&query.has('draw'))combine.drawing();
  else if(location.hash==='#diagonal'&&query.has('paper'))example(0);
  else{
    render();
    if(page===4&&query.has('right'))ledger.top();
    else if(page===4&&boardState.col===TAIL_COL&&query.has('line'))locateSlope();
  }
  if(live.nextCheck)pollState();
}
window.addEventListener('hashchange',()=>{openPage();window.scrollTo(0,0)});
window.addEventListener('resize',draw);
window.addEventListener('storage',e=>{
  if(!bookRoute())return;
  if(e.key==='shuji.public.draws'&&publicDraws.length&&e.newValue){
    try{
      const newest=JSON.parse(e.newValue)[0]?.[0];
      if(newest&&newest>data[0]?.[0]){showSnapshot();bookSeed=!offlineFile}
    }catch{}
  }
  if(!e.key||e.key===cashbook.storage||e.key==='shuji.public.draws')cashbook.refresh(data,true);
});
setInterval(pollState,30000);
if(!offlineFile||reportFile){
  window.addEventListener('online',()=>{nextStatusPoll=0;if(data.length&&(snapshot||drawFeed.stale()))drawFeed.check(true);pollState()});
  document.addEventListener('visibilitychange',pollState);
  window.addEventListener('focus',pollState);
}
if(globalThis.location)Promise.resolve().then(openPage);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});

