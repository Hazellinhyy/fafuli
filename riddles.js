'use strict';
// One categorical digit per position. Each distinct character contributes once.
// Smoothed character likelihoods shrink rare characters toward the corpus mean.
function puzzleFeatures(text){
  return [...new Set((text.match(/[\u3400-\u9fff0-9]/g)||[]).map(c=>c.codePointAt(0)))].sort((a,b)=>a-b);
}
function puzzleModel(){
  const seen=new Map(),totals=Array(30).fill(0);
  let size=0;
  function train(chars,answer){
    size++;
    for(let pos=0;pos<3;pos++)totals[pos*10+Number(answer[pos])]++;
    for(const id of chars){
      if(!seen.has(id))seen.set(id,Array(31).fill(0));
      const counts=seen.get(id);
      counts[30]++;
      for(let pos=0;pos<3;pos++)counts[pos*10+Number(answer[pos])]++;
    }
  }
  function rank(chars,limit=5){
    const used=chars.filter(c=>seen.has(c));
    const scores=totals.map((n,i)=>{
      let score=Math.log((n+1)/(size+10));
      for(const id of used){
        const count=seen.get(id),base=count[30]/size;
        score+=Math.log((count[i]+100*base)/((n+100)*base));
      }
      return score;
    });
    // In a score tie the smaller code comes first. The full sheet needs all 1,000 triples.
    const top=[0,10,20].map(start=>Array.from({length:10},(_,i)=>i)
      .sort((a,b)=>scores[start+b]-scores[start+a]||a-b).slice(0,Math.min(10,limit)));
    const codes=[];
    for(const a of top[0])for(const b of top[1])for(const c of top[2])
      codes.push([scores[a]+scores[10+b]+scores[20+c],''+a+b+c]);
    codes.sort((a,b)=>b[0]-a[0]||Number(a[1])-Number(b[1]));
    return {positions:top.map(p=>p.slice(0,3)),codes:codes.slice(0,limit).map(pair=>pair[1]),used,size};
  }
  return {train,rank};
}
function puzzleFit(records,issue){
  const before=records.filter(r=>r[0]<issue).sort((a,b)=>a[0].localeCompare(b[0]));
  const model=puzzleModel(),checks=[];
  for(let i=0;i<before.length;i++){
    const [id,chars,answer]=before[i];
    if(i>=Math.max(30,before.length-100)){
      const pred=model.rank(chars);
      checks.push({id,answer,...pred,hit:pred.codes.includes(answer)});
    }
    model.train(chars,answer);
  }
  return {model,checks,last:before.at(-1)?.[0],count:before.length};
}
const riddles=(()=>{
  const storage='shuji.taihu.v1',saved='shuji.taihu.check';
  const get=id=>document.getElementById(id);
  const safe=row=>Array.isArray(row)&&row.length===3&&row.every(s=>typeof s==='string')&&
    /^20\d{5}$/.test(row[0])&&/^[\u3400-\u9fff0-9，。！？、；：,.!?·\s“”‘’《》]{4,90}$/.test(row[1])&&
    puzzleFeatures(row[1]).length&&/^(?:\d{3})?$/.test(row[2]);
  const source='https://www.cpzj.com/3d/thzm/zimi.html';
  const inPage=()=>location.hash==='#riddles'&&get('pzText');
  let rows=[],issue='',draft=null,message='',pending=false,checked=0,fit,loaded=false;
  function merge(items){
    if(!Array.isArray(items)||!items.length||items.length>1000||!items.every(safe))throw Error('Invalid list');
    const index=new Map(rows.map(r=>[r[0],r]));
    for(const [id,text,result] of items){
      const old=index.get(id);
      index.set(id,[id,text,result||old?.[2]||'']);
    }
    rows=[...index.values()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,1000);
    fit=null;
  }
  function remember(){
    try{localStorage.setItem(storage,JSON.stringify(rows))}
    catch{message+=' 当前浏览器不能持久保存，请导出数据。'}
  }
  function prepare(){
    if(loaded)return;
    loaded=true;
    merge(riddleSeed.recent);
    try{merge(JSON.parse(localStorage.getItem(storage)))}catch{}
    try{checked=Number(localStorage.getItem(saved))||0}catch{}
    if(offlineFile&&globalThis.localPuzzleFeed?.length){
      try{merge(globalThis.localPuzzleFeed);remember()}catch{}
    }
    issue=rows[0][0];
  }
  function train(){
    const known=new Map([...publicDraws,...data].map(([i,,number])=>[i,number]));
    const samples=new Map(riddleSeed.samples.map(r=>[r[0],r]));
    for(const [id,text,result] of rows){
      const answer=known.get(id)||result;
      if(answer&&!samples.has(id))samples.set(id,[id,puzzleFeatures(text),answer]);
    }
    fit=puzzleFit([...samples.values()],issue);
  }
  function predict(){
    const text=get('pzText').value,chars=puzzleFeatures(text),target=get('pzResult');
    const result=fit.model.rank(chars);
    if(!chars.length||!result.used.length||result.size<30){
      target.innerHTML='<p class="pzEmpty">本期可用的历史样本或相同汉字不足，暂不生成参考数。</p>';
      return;
    }
    const {used,positions,codes}=result;
    target.innerHTML=`<div class="pzCap">五组参考数</div><div class="pzNumbers">${codes.map(code=>`<b>${code}</b>`).join('')}</div>
    <div class="pzPositions">${positions.map((values,i)=>`<div><small>${['百位','十位','个位'][i]}前三</small><strong>${values.join(' ')}</strong></div>`).join('')}</div>
    <p class="muted">有历史记录的字　${used.map(c=>String.fromCodePoint(c)).join(' · ')}</p>`;
  }
  function report(){
    const {checks,last}=fit;
    if(!checks.length)return '<p>暂无可逐期回测的记录。</p>';
    const hits=checks.filter(r=>r.hit).length;
    const counts=[0,1,2].map(i=>checks.filter(r=>r.positions[i].includes(+r.answer[i])).length);
    return `<div class="row"><h2>逐期回测</h2><span class="muted">截至第 ${last} 期</span></div>
      <div class="pzMetrics">${[hits,...counts].map((n,i)=>`<div><small>${['五组顺序全中','百位前三命中','十位前三命中','个位前三命中'][i]}</small><b>${n} <i>/ ${checks.length} 期</i></b></div>`).join('')}</div>
      <p class="muted">每期只用更早的样本。均匀随机开奖时，五个不同三位数按顺序命中的概率为 0.5%，单个位置选三个数字为 30%。历史表现不能预测下期。</p>
      <details><summary>查看逐期结果</summary><div class="pzTable"><table><thead><tr><th>期号</th><th>当期回测的五组数</th><th>实开</th><th>全中</th></tr></thead><tbody>${checks.slice().reverse().map(r=>`<tr><td>${r.id}</td><td>${r.codes.join('　')}</td><td>${r.answer}</td><td>${r.hit?'是':'否'}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  function show(){
    if(!fit)train();
    const current=rows.find(r=>r[0]===issue);
    get('main').innerHTML=`<section class="pzPage">
      <div class="row top adapt"><div><h1>太湖字谜试算</h1><p class="muted">本机训练 · 按汉字统计百、十、个位 · 不调用云端模型</p></div>
      <div class="tools"><button class="btn" onclick="go(12)">邯郸道解析 ↗</button>
      ${offlineFile?'':`<button class="btn primary" id="pzSync" onclick="riddles.check(true)">${icon('sync')}抓取最新字谜</button>`}</div></div>
      <div class="pzGrid"><div class="card">
        <div class="row"><h2>谜面</h2><select aria-label="字谜期号" onchange="riddles.select(this.value)">${rows.map(([id,,answer],i)=>`<option value="${id}" ${issue===id?'selected':''}>${i===0?'最新 · ':''}${id} 期${answer?' · 已开':''}</option>`).join('')}</select></div>
        <textarea id="pzText" rows="3" maxlength="90" aria-label="手填谜面" oninput="riddles.edit(this.value)" placeholder="输入四句谜面，自动生成参考数"></textarea>
        <div class="row"><button class="link" onclick="riddles.reset()">恢复原谜面</button><a href="${source}" target="_blank" rel="noopener noreferrer">彩之家原表 ↗</a></div>
        <p id="pzStatus" class="muted" role="status"></p>
      </div><div class="card pzAnswer"><div id="pzResult"></div>
        <div class="pzNote">训练样本 ${fit.last?'截至 '+fit.last+' 期 · ':''}${fit.count} 期${current?.[2]?'　·　本期实开 '+current[2]:''}</div></div></div>
      <div class="card pzBack">${report()}</div>
      <div class="card pzLocal"><h2>离线使用</h2>
      <p class="muted">${offlineFile?'已内置历史样本。断网可改写上方谜面，或导入新一期的字谜文件。':'抓取时只读取公开的期号、谜面和开奖号。手填内容留在本机，可导出字谜文件带到离线版。'} 模型按汉字出现情况做平滑贝叶斯统计，不理解谜底，也不保证命中。</p>
      <div class="tools"><button class="btn" onclick="riddles.exportRows()">导出字谜</button><button class="btn" onclick="document.getElementById('pzImport').click()">导入字谜</button>
      <input type="file" id="pzImport" accept=".json,application/json" hidden onchange="riddles.importRows(this.files[0]);this.value=''"></div>
      <details><summary>手动补录新一期或补填开奖号</summary>
      <form class="pzAdd" onsubmit="event.preventDefault();riddles.save()">
        <label>期号<input required id="pzNewId" maxlength="7" inputmode="numeric" placeholder="七位期号"></label>
        <label>新谜面<input id="pzNewText" maxlength="90" placeholder="补开奖号时可留空"></label>
        <label>开奖号<input id="pzNewWin" maxlength="3" inputmode="numeric" placeholder="未开留空"></label>
        <button class="btn" type="submit">保存并试算</button>
      </form><p class="muted" id="pzError" role="alert"></p></details></div>
    </section>`;
    get('pzText').value=draft??current[1];
    predict();status();
  }
  function status(){
    if(!inPage())return;
    const btn=get('pzSync');
    if(btn)btn.disabled=pending;
    get('pzStatus').textContent=pending?'正在核对最新一期…':message||(offlineFile?'离线模式 · 手填后自动试算。':'改动文字即可试算，不覆盖原文。');
  }
  function update(items){
    const prev=rows[0][0],follow=issue===prev&&draft===null;
    merge(items);
    if(follow)issue=rows[0][0];
    message='已保存至第 '+rows[0][0]+' 期。'+(!follow&&rows[0][0]>prev?'可在期号中切换，已保留当前输入。':'');
    remember();
    if(inPage())show();
  }
  async function check(force=false){
    if(offlineFile||pending||!inPage()||document.hidden&&!force)return;
    const now=Date.now(),bj=new Date(now+8*3600000);
    const boundary=Date.parse(bj.toISOString().slice(0,10)+'T21:40:00+08:00');
    const windowStart=now<boundary?boundary-86400000:boundary;
    if(!force&&checked>=windowStart&&checked<=now&&now-checked<6*3600000)return;
    checked=now;pending=true;status();
    try{
      const list=await readJSON(puzzleAPI);
      update(list);
      try{localStorage.setItem(saved,String(now))}catch{}
    }catch{message='本次未能更新，仍可使用已保存的字谜、手填或导入。'}
    finally{pending=false;status()}
  }
  return {
    open(){prepare();fit=null;show();check()},check,
    select(id){issue=id;draft=null;fit=null;show()},
    edit(text){draft=text;predict()},
    reset(){draft=null;get('pzText').value=rows.find(r=>r[0]===issue)[1];predict()},
    save(){
      const id=get('pzNewId').value.trim(),old=rows.find(r=>r[0]===id);
      const row=[id,get('pzNewText').value.trim()||old?.[1]||'',get('pzNewWin').value.trim()];
      if(!safe(row)||id.slice(4)==='000'||+id.slice(4)>366||id.slice(0,4)>String(new Date().getFullYear()+1)){
        get('pzError').textContent='请填写七位期号和中文谜面，开奖号留空或填三位数字。';return;
      }
      if(old&&(old[1]!==row[1]||old[2]&&old[2]!==row[2])){
        get('pzError').textContent='这期已保存。可在上方临时修改谜面试算，原记录会保留。';return;
      }
      issue=id;draft=null;merge([row]);message='已保存第 '+id+' 期。';remember();show();get('pzText').focus();
    },
    exportRows(){
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify(rows)],{type:'application/json'}));
      link.download='太湖字谜-'+rows[0][0]+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    },
    async importRows(file){
      if(!file)return;
      try{if(file.size>500000)throw Error();update(JSON.parse(await file.text()))}
      catch{message='文件无法识别。请选择导出的字谜 JSON 文件，原数据未变。';status()}
    }
  };
})();
