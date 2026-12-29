// Read-only public draw fallback. This path has no account, plan or book fields.
const drawFeed=(()=>{
  const bundled={draws:[],features:[]};
  const urls=['https://raw.githubusercontent.com/Hazellinhyy/fafuli/main/public-feed.json',
    'https://api.github.com/repos/Hazellinhyy/fafuli/contents/public-feed.json?ref=main'];
  const features=new Map(bundled.features);
  const key='shuji.public.features.v1',cacheKey='shuji.public.draws';
  const cnDay=t=>new Date(t+28800000).toISOString().slice(0,10);
  const due=(now=Date.now())=>cnDay(now-(21*60+30)*60000);
  const stale=()=>!!data.length&&data[0][1]<due();
  const following=([i,date])=>date.endsWith('-12-31')?String(+i.slice(0,4)+1)+'001':String(+i+1);
  function join(rows,base,now=Date.now()){
    if(!Array.isArray(rows)||!base.length||rows.length>10000)return base;
    const fresh=[];
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==3||!row.every(v=>typeof v==='string'))return base;
      const [issue,day,code]=row;
      const ts=Date.parse(day+'T21:15:00+08:00');
      if(!/^20\d{5}$/.test(issue)||!/^\d{4}-\d\d-\d\d$/.test(day)||!/^\d{3}$/.test(code)||
        !Number.isFinite(ts)||ts>now||cnDay(ts)!==day||day.slice(0,4)!==issue.slice(0,4))return base;
      if(issue<=base[0][0]){
        if(issue===base[0][0]&&(day!==base[0][1]||code!==base[0][2]))return base;
        break;
      }
      fresh.push(row);
    }
    if(!fresh.length)return base;
    for(let j=0;j<fresh.length;j++){
      const prev=fresh[j+1]||base[0];
      if(fresh[j][0]!==following(prev)||fresh[j][1]<=prev[1])return base;
    }
    return fresh.concat(base);
  }
  function addFeatures(items){
    if(!Array.isArray(items))return false;
    let changed=false;
    for(const item of items){
      if(!Array.isArray(item))continue;
      const [id,chars]=item;
      if(!/^20\d{5}$/.test(id)||features.has(id)||!Array.isArray(chars)||!chars.length||chars.length>90||
        !chars.every(c=>Number.isInteger(c)&&(c>=48&&c<=57||c>=0x3400&&c<=0x9fff)))continue;
      features.set(id,[...new Set(chars)]);changed=true;
    }
    if(changed)try{localStorage.setItem(key,JSON.stringify([...features]))}catch{}
    return changed;
  }
  try{addFeatures(JSON.parse(localStorage.getItem(key)))}catch{}
  function cached(base){
    if(!base.length)return base;
    const seed=join(bundled.draws,base);
    try{return join(JSON.parse(localStorage.getItem(cacheKey)),seed)}catch{return seed}
  }
  function persist(draws){
    if(!publicDraws.length)return;
    try{localStorage.setItem(cacheKey,JSON.stringify(draws.filter(r=>r[0]>publicDraws[0][0])))}catch{}
  }
  let lastRead=0,checking=null;
  async function fetchFeed(){
    for(const [i,url] of urls.entries()){
      try{
        const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
          headers:{Accept:i?'application/vnd.github.raw+json':'application/json'},signal:AbortSignal.timeout(7000)});
        if(!res.ok)continue;
        const feed=await res.json();
        if(!Array.isArray(feed.draws)||!feed.draws.length)continue;
        const next=join(feed.draws,data);
        if(next===data&&feed.draws[0][0]!==data[0][0])continue;
        const changed=addFeatures(feed.features);
        if(next!==data){
          installSnapshot(next);persist(next);
          if(!bookRoute())render();
          else cashbook.refresh(data,true);
        }else if(changed)comparison.start();
        if(!stale())break;
      }catch{}
    }
  }
  function check(force=false){
    if(!data.length||offlineFile&&!reportFile||bookRoute()||location.hash==='#riddles'||location.hash==='#handan')return;
    if(checking)return checking;
    const end=riddleSeed.samples.at(-1)[0];
    const gaps=data.slice(0,600).some(([id])=>id>end&&!features.has(id));
    if(gaps||comparison.waitingForPuzzle())missingPuzzle();
    if(!force&&(Date.now()-lastRead<180000||!stale()&&!gaps))return;
    lastRead=Date.now();
    checking=fetchFeed().finally(()=>{checking=null});
    return checking;
  }
  let lastPuzzle=0;
  async function missingPuzzle(){
    if(offlineFile||bookRoute()||Date.now()-lastPuzzle<600000||Date.now()<nextStatusPoll&&snapshot||!data.length)return;
    lastPuzzle=Date.now();
    try{
      const rows=await readJSON(puzzleAPI),draws=new Map(data.slice(0,50).map(r=>[r[0],r[2]]));
      if(!Array.isArray(rows))return;
      // For a leading riddle method, accept the next public question only, never its answer.
      if(comparison.waitingForPuzzle())draws.set(upcomingIssue(),'');
      const update=rows.filter(r=>Array.isArray(r)&&draws.has(r[0])&&typeof r[1]==='string'&&(!r[2]||r[2]===draws.get(r[0])));
      if(addFeatures(update.map(r=>[r[0],puzzleFeatures(r[1])])))comparison.start();
    }catch{}
  }
  return {cached,join,persist,features,stale,due,check,missingPuzzle};
})();
