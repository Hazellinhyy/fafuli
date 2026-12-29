// Same 32 methods as the original report, plus two unranked controls.
const comparison=(()=>{
  const learned=[1,2,3,4,6,7];
  const names=[...Array.from({length:21},(_,i)=>methodName(i)),...learned.map(i=>studyNames[i]),
    '七格＋三向红线','凑9实验室默认','近15期同位频次','自动合成（开奖重算）','最后预测·直选前五','最后预测·对子前五','太湖字谜'];
  const random=names.indexOf('随机抽取'),auto=names.indexOf('自动合成（开奖重算）'),riddle=names.length-1;
  const rankedIds=names.map((_,k)=>k).filter(k=>k!==random&&k!==auto);
  const cache=[];
  // Pick lists are computed with data[i] as the newest draw, not the target at i-1.
  function groupsFor(i,predictions){
    const prior=data.slice(i,i+15);
    const f=formulaStudy(prior,true).picks;
    const sheet=finalSheet.reference(i);
    return [...f,...learned.map(k=>predictions?.[k]),pairTest.predict(i).picks,
      ranked(i,numbers.filter(filterFor(data[i][2],[1,0,0]))),ranked(i,numbers),
      combine.make(i,0,5).picks.map(v=>v.s),sheet.straight.split(' ').slice(0,5),sheet.pair.split(' ').slice(0,5)];
  }
  function compute(i,study){
    const groups=groupsFor(i,study.predictions);
    if(study.issue!==data[i-1][0]||groups.length!==riddle||groups.some((group,k)=>
      (k!==auto&&group.length!==5)||new Set(group).size!==group.length||group.some(s=>!/^\d{3}$/.test(s))))throw Error('Invalid comparison row');
    return groups.map(g=>g.join('')).join('.');
  }
  function build(){
    const study=runStudy(data).rows;
    return study.map((row,j)=>[row.issue,row.s,compute(study.length-j,row)]);
  }
  // All puzzle features are either embedded history or public character IDs.
  // Score first, then learn the real result. Missing questions remain missing.
  function puzzles(rows,features,nextId,limit=5){
    const seed=new Map(riddleSeed.samples.map(([id,chars])=>[id,chars]));
    const answers=new Map(),model=puzzleModel();let seen=0;
    for(const [id,,s] of rows){
      const chars=seed.get(id)||features.get(id);
      if(!chars)continue;
      if(seen++>=100)answers.set(id,model.rank(chars).codes.join(''));
      model.train(chars,s);
    }
    if(nextId&&features.has(nextId)&&!answers.has(nextId))
      answers.set(nextId,model.rank(features.get(nextId),limit).codes.join(''));
    return answers;
  }
  const list=s=>s?.match(/\d{3}/g)||[];
  const hit=(row,k)=>list(row[3][k]).includes(row[2]);
  function score(rows){
    const counts=names.map(()=>0);
    for(const row of rows)for(let k=0;k<names.length;k++){
      if(row[3][k]==null)counts[k]=null;
      else if(counts[k]!=null&&hit(row,k))counts[k]++;
    }
    const order=rankedIds.filter(k=>counts[k]!=null).sort((a,b)=>counts[b]-counts[a]||a-b);
    return {counts,order};
  }
  const ranges={all:['近600期',-600],learn:['前400期',-600,-200],hold:['后200期',-200],last:['近100期',-100],long:['全部',0]};
  let rows=[],key='',generation=0,failed=false,worker=null;
  let nextResult=null;
  // The rolling ranking is independent of the comparison page's selected date tab.
  function winner(history){
    const window=history.slice(-600);
    if(window.length!==600)return null;
    const {order,counts}=score(window);
    const k=order[0],hits=counts[k];
    return {k,hits,from:window[0][0],through:window.at(-1)[0],size:order.length,
      tied:order.filter(id=>counts[id]===hits).length};
  }
  function next(){
    if(failed)return {error:true};
    if(!nextResult||nextResult.through!==data[0]?.[0]||nextResult.issue!==upcomingIssue())return null;
    return nextResult;
  }
  function waitingForPuzzle(){
    return !!nextResult&&nextResult.k===riddle&&!nextResult.picks.length&&nextResult.issue===upcomingIssue();
  }
  // The two legacy sheet entries in the leaderboard always use their frozen
  // definition. Feeding the winning sheet back into them would be circular.
  function poolFor(i,k,orders,features=drawFeed.features){
    if(k<21)return formulaStudy(data.slice(i,i+15),true,k).pool;
    if(!rankedIds.includes(k))throw Error('Not a ranked method');
    if(k===riddle){
      const id=i?data[i-1][0]:upcomingIssue();
      if(!features.has(id)&&!riddleSeed.samples.some(r=>r[0]===id))return [];
      const chars=features.get(id)||riddleSeed.samples.find(r=>r[0]===id)[1];
      const samples=new Map(features);
      samples.set(id,chars);
      return list(puzzles(data.slice(i).reverse(),samples,id,1000).get(id));
    }
    if(k===27)return pairTest.predict(i,true).pool;
    const byFreq=()=>ranked(i,numbers,1000);
    if(k===28){
      const order=byFreq();
      return [...new Set([...order.filter(filterFor(data[i][2],[1,0,0])),...order])];
    }
    if(k===29)return byFreq();
    if(k===31||k===32){
      const order=finalSheet.referencePool(i),kind=k===31?3:2;
      return [...new Set([...order.filter(v=>new Set(v).size===kind),...order])];
    }
    const order=orders[learned[k-21]];
    return order.length===1000?order:[...new Set([...order,...byFreq()])];
  }
  function makeSheet(i,lead,picks,orders){
    if(!picks.length)return {message:'等待本期太湖字谜，题面同步后自动试算。'};
    const pool=poolFor(i,lead.k,orders);
    if(pool.length!==1000||new Set(pool).size!==1000||pool.slice(0,5).join()!==picks.join())
      throw Error('Sheet order does not match the selected method');
    return {name:label(lead.k),hits:lead.hits,through:lead.through,size:lead.size,sheet:finalSheet.fromPool(pool)};
  }
  const sheets=new Map();
  let replay=null;
  function sheetFor(i){
    if(failed)return {message:'暂时无法核对排名，请重新同步开奖。'};
    const id=i?data[i-1][0]:upcomingIssue();
    if(sheets.has(id))return sheets.get(id);
    if(!i||!nextResult)return {message:'正在按近 600 期排名生成清单…'};
    // The selected issue and every later result are excluded from its ranking.
    const stop=rows.length-i,lead=winner(rows.slice(0,stop));
    if(!lead)return {message:'本期之前不足 600 期可比记录。'};
    const picks=list(rows[stop][3][lead.k]);
    if(lead.k>=21&&lead.k<27){
      if(replay?.id!==id){
        replay?.worker.terminate();
        const url=URL.createObjectURL(new Blob([studyWorkerSource(runStudy)],{type:'text/javascript'}));
        const w=new Worker(url);URL.revokeObjectURL(url);
        replay={id,worker:w};
        const finish=orders=>{
          w.terminate();
          if(replay?.worker!==w)return;
          replay=null;
          try{sheets.set(id,makeSheet(i,lead,picks,orders))}
          catch{sheets.set(id,{message:'本期学习模型未能复算。'})}
          if(page===0)finalSheet.paint();
        };
        w.onmessage=e=>finish(e.data.orders);w.onerror=()=>finish();
        w.postMessage({draws:data,before:i});
      }
      return {message:'正在用本期之前的记录复算学习模型…'};
    }
    try{sheets.set(id,makeSheet(i,lead,picks))}
    catch{sheets.set(id,{message:'本期候选排序未通过核对，请重新同步开奖。'})}
    return sheets.get(id);
  }
  function notify(){
    if((page===5||page===7)&&$('nextForecast'))$('nextForecast').outerHTML=nextForecastPanel();
    if(page===14&&$('comparison'))$('comparison').innerHTML=content();
    if(page===0&&$('comparisonLink'))$('comparisonLink').innerHTML=teaser();
    if(page===0&&$('finalSheet'))finalSheet.paint();
  }
  function learnedRows(input){
    if(studyInput===input&&studyData)return Promise.resolve(studyData);
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(new Blob([studyWorkerSource(runStudy)],{type:'text/javascript'}));
      const w=worker=new Worker(url);URL.revokeObjectURL(url);
      w.onmessage=e=>{w.terminate();if(worker===w)worker=null;resolve(e.data)};
      w.onerror=()=>{w.terminate();reject(Error('Study unavailable'))};
      w.postMessage(input);
    });
  }
  async function start(force=false){
    if(data.length<3000||bookRoute()||page===12||page===13)return;
    const input=data,features=drawFeed.features;
    // The public fallback and the signed-in endpoint can deliver the same
    // draw in either order. Their array identities are not a new generation.
    const target=input[0][0]+'|'+input.map(r=>r[2]).join('')+'|'+features.size;
    if(key===target&&!force)return;
    key=target;const job=++generation;
    if(worker){worker.terminate();worker=null}
    failed=false;nextResult=null;sheets.clear();
    replay?.worker.terminate();replay=null;
    if(rows.at(-1)?.[0]!==input[0][0])rows=[];
    notify();
    try{
      const history=input.slice().reverse(),section=history.slice(1750);
      let cut=0,learner=null;
      while(cut<cache.length&&cut<section.length&&cache[cut][0]===section[cut][0]&&cache[cut][1]===section[cut][2])cut++;
      if(cut<section.length){
        learner=await learnedRows(input);
        const study=learner.rows;
        if(job!==generation||input[0][0]!==data[0][0])return;
        cache.length=cut;
        for(let j=cut;j<section.length;j++){
          const [id,,win]=section[j];
          cache.push([id,win,compute(section.length-j,study[j])]);
          if(j%4===0)await new Promise(r=>setTimeout(r,0));
          if(job!==generation||input[0][0]!==data[0][0])return;
        }
      }
      const issue=upcomingIssue(),bank=puzzles(history,features,issue);
      rows=section.map(([id,date,win],j)=>[id,date,win,[...cache[j][2].split('.'),bank.get(id)]]);
      const lead=winner(rows);
      if(lead){
        if(!learner&&lead.k>=21&&lead.k<21+learned.length){
          learner=await learnedRows(input);
          if(job!==generation||input[0][0]!==data[0][0])return;
        }
        const picks=lead.k===riddle?list(bank.get(issue)):groupsFor(0,learner?.next)[lead.k];
        if((lead.k!==riddle||picks.length)&&
            (picks.length!==5||new Set(picks).size!==5||picks.some(x=>!/^\d{3}$/.test(x))))throw Error('Invalid next picks');
        nextResult={...lead,issue,name:label(lead.k),picks};
        try{sheets.set(issue,makeSheet(0,lead,picks,learner?.orders))}
        catch(e){
          console.error('Sheet unavailable',e.message);
          sheets.set(issue,{message:'候选排序未通过核对，请重新同步开奖。'});
        }
      }
      if(rows.slice(-600).some(r=>!r[3][riddle])||waitingForPuzzle())drawFeed.check();
    }catch(e){if(job===generation){failed=true;console.error('Comparison unavailable',e.message)}}
    finally{if(job===generation){offset=0;notify()}}
  }
  const label=k=>k===17?'七格凑9＋三期均值':names[k];
  const text=(ids,n=2)=>ids.slice(0,n).map(label).join('、')+(ids.length>n?'等 '+ids.length+' 种':'');
  function highlight(){
    const period=rows.slice(-600),{counts,order}=score(period),best=counts[order[0]];
    return {best,leaders:order.filter(k=>counts[k]===best),size:order.length};
  }
  function teaser(){
    const {best,leaders,size}=rows.length?highlight():{};
    const note=failed?'计算未完成，点击重试':!rows.length?'正在逐期核对…':
      '近600期最高命中 '+best+' 期 · '+text(leaders)+(size<32?' · 字谜待补':'');
    return `<button class="cmpLink" onclick="go(14)"><span>32种算法对比 <small>截至 ${data[0][0]} 期</small></span><span>${note} ${icon('arrow')}</span></button>`;
  }
  let range='all',left=17,right=31,filter=0,offset=0,expanded=false;
  const button=(s,action,on=false)=>`<button type="button" aria-pressed="${on}" onclick="comparison.change('${action}')">${s}</button>`;
  function content(){
    if(failed)return `<section class="card">计算未完成，未显示旧排名。<button class="btn" onclick="comparison.start(true)">重新计算</button></section>`;
    if(!rows.length)return `<section class="card" role="status">正在核对截至第 ${data[0][0]} 期的记录…</section>`;
    const [title,from,to]=ranges[range],part=rows.slice(from,to),n=part.length;
    const {counts,order}=score(part),top=counts[order[0]],leaders=order.filter(k=>counts[k]===top);
    const pct=x=>(100*x/n).toFixed(2)+'%';
    const all=order.concat([random,auto]);
    if(!all.includes(left))left=17;
    if(!all.includes(right)||left===right)right=left===31?17:31;
    const options=side=>all.map(k=>`<option value="${k}" ${k===side?'selected':''}>${label(k)}</option>`).join('');
    const missing=part.filter(r=>!r[3][riddle]);
    const tally=[0,0,0,0];
    const matches=part.slice().reverse().filter(r=>{
      const outcome=Number(hit(r,left))+2*Number(hit(r,right));tally[outcome]++;
      return filter===4||(filter===0?outcome!==0:outcome===filter);
    });
    const codes=(r,k)=>list(r[3][k]).map(s=>`<span class="${s===r[2]?'cmpHit':''}">${s}</span>`).join('')||'无输出';
    const newer=rows.at(-1);
    return `<section class="card cmpHead">
      <div class="row"><h2>${n} 期排名 · ${order.length} 种方法</h2><small>最新开奖　${newer[0]} 期　${newer[2]}</small></div>
      <h3>${text(leaders)}${leaders.length>1?' 并列第一':''}</h3>
      <p>命中 <strong>${top}</strong> 期　·　${pct(top)}　·　每期 5 组，三位顺序全中</p>
      <div class="cmpTabs">${Object.entries(ranges).map(([k,[name]])=>button(k==='long'?'全部 '+rows.length+' 期':name,k,k===range)).join('')}</div>
      <p class="note">${part[0][0]} – ${part.at(-1)[0]} 期　·　${part[0][1]} 至 ${part.at(-1)[1]}</p>
      ${missing.length?`<p class="note">${range==='long'?'早期缺少字谜样本，长区间单列其余 31 种。':'太湖字谜缺 '+missing.length+' 期题面（含第 '+missing.at(-1)[0]+' 期），补齐后自动参评。'}</p>`:''}
      <div class="cmpTable"><table><thead><tr><th>排名</th><th>方法</th><th>命中</th><th>命中率</th></tr></thead><tbody>
      ${(expanded?order:order.slice(0,8)).map(k=>`<tr class="${k===left?'cmpChosen':''}"><td>${order.findIndex(i=>counts[i]===counts[k])+1}</td><td><button onclick="comparison.pick(0,${k},true)">${label(k)}</button></td><td><b>${counts[k]}</b></td><td>${pct(counts[k])}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="cmpTabs">${button(expanded?'收起排名':'展开全部 '+order.length+' 种方法','more')}</div>
      <p class="note">固定随机对照命中 ${counts[random]} 期，自动合成命中 ${counts[auto]} 期。自动合成有 ${part.filter(r=>list(r[3][auto]).length<5).length} 期不足 5 组，两项均不计排名。</p>
    </section><section class="card panel" id="cmpDetails">
      <h2>逐期核对</h2><div class="cmpPair">${[left,right].map((v,j)=>`<label>${j?'乙':'甲'}<select onchange="comparison.pick(${j},+this.value)">${options(v)}</select></label>`).join('')}</div>
      <p>甲命中 ${counts[left]} 期，乙命中 ${counts[right]} 期，共同命中 ${tally[3]} 期。</p>
      <div class="cmpTabs">${['任一命中 '+(n-tally[0]),'甲独中 '+tally[1],'乙独中 '+tally[2],'共同命中 '+tally[3],'全部 '+n].map((v,k)=>button(v,'f'+k,k===filter)).join('')}</div>
      <div class="cmpTable cmpAudit"><table><thead><tr><th>期号</th><th>实开</th><th>甲 · 候选</th><th>乙 · 候选</th></tr></thead><tbody>
      ${matches.slice(offset,offset+10).map(r=>`<tr><td>${r[0]}<small>${r[1]}</small></td><td><b>${r[2]}</b></td><td>${codes(r,left)}</td><td>${codes(r,right)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="cmpTabs">${offset?button('上一页','prev'):''}<small>${matches.length?(offset+1)+' – '+Math.min(offset+10,matches.length)+' / '+matches.length+' 期':'没有符合条件的记录'}</small>${offset+10<matches.length?button('下一页','next'):''}</div>
      <details><summary>回测口径</summary><p class="note">前 400 期与后 200 期随最近 600 期滚动。长区间从 2023148 期算起。各方法只用当期以前的开奖，字谜另用当期题面，先出结果再学习。原首页五组与七格凑9＋三期均值合并，斜向凑9与凑9＋频次合并。表中最后预测的两项沿用原七格凑9＋三期均值清单的直选或对子前 5 组，不使用手填清单或动态榜首结果。每期最多计 1 次。若 000 到 999 独立等可能，5 个不同号码的单期命中率为 0.5%。历史排名不代表未来概率。</p></details>
    </section>`;
  }
  function view(){return `<div id="comparison">${content()}</div>`}
  function pick(side,k,scroll){
    if(side){if(left===k)left=right;right=k}else{if(right===k)right=left;left=k}
    filter=offset=0;notify();if(scroll)$('cmpDetails').scrollIntoView({block:'start'});
  }
  function change(v){
    if(v==='next'||v==='prev')offset+=v==='next'?10:-10;
    else if(v==='more')expanded=!expanded;
    else{offset=0;if(v[0]==='f')filter=+v[1];else{range=v;filter=0}}
    notify();
  }
  function showRecent(){range="all";expanded=true;filter=offset=0;left=next()?.k??17;go(14)}
  return {sheetFor,poolFor,showRecent,start,view,teaser,pick,change,build,compute,score,puzzles,names,next,waitingForPuzzle,winner,groupsFor};
})();
