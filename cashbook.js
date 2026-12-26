// Local ledger. Only the site's existing public draw feed enters the browser calculations.
const cashbook=(()=>{
  const storage='shuji.3d.actual.v1.'+(globalThis.document?.currentScript?.dataset?.bookUser||'local');
  const {day,next,groups,plays,prepare,details,posName,statement,valid,yuan}=bookRules;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const cash=n=>fmt.format(n/100);
  const signed=n=>(n>0?'+':'')+cash(n);
  const tone=n=>n<0?'bkLoss':n>0?'bkGain':'';
  const empty=()=>({uid:crypto.randomUUID(),version:0,id:'',pick:'',position:'',quantity:'1'});
  let rows=[],draft=null,selected='',target='',today='',draws=new Map(),latest='',issueList=[],offset=0;
  let error='',notice='',stale=false,historyRows=[];
  const pageSize=20;
  function read(){
    const list=JSON.parse(localStorage.getItem(storage)||'[]');
    if(!Array.isArray(list)||list.some(r=>!valid(r))||new Set(list.map(r=>r.uid)).size!==list.length)throw Error();
    return list;
  }
  function reload(){
    try{rows=read();error=''}
    catch{error='本机记录读取失败。请检查浏览器存储权限，原记录不会被覆盖。'}
  }
  const due=last=>!!last&&Date.now()>=Date.parse(last[1]+'T21:30:00+08:00')+86400000;
  const cutoff=()=>new Date(Date.now()-13.5*3600000).toISOString().slice(0,10);
  const waiting=k=>k.startsWith('wait.');
  const resolved=new Map();
  function context(history){
    historyRows=history;
    resolved.clear();
    for(const r of rows)if(r.after&&!resolved.has(r.after))
      resolved.set(r.after,bookRules.afterIssue(history,r.after));
    const last=history[0],newTarget=!last?'':due(last)?'wait.'+cutoff():next(last);
    if(target&&target!==newTarget){
      if(selected===target){
        if(waiting(target))selected=resolved.get(target.slice(5))||newTarget;
        else if(!rows.some(r=>keyOf(r)===target))selected=newTarget;
      }
      if(draft?.id)notice='记账期号已变化，请重新核对玩法和号码。';
      draft=null;
    }
    target=newTarget;latest=last?.[0]||'';
    today=day();
    draws=new Map(history.map(([id,,win])=>[id,win]));
    stale=due(last);
    if(!draft)draft=empty();
  }
  function view(history){
    reload();context(history);
    return `<div class="bkPage" id="bkRoot">${content()}</div>`;
  }
  function update(){
    if($('bkRoot'))$('bkRoot').innerHTML=content();
  }
  function refresh(history,changed=false){
    if(!$('bkRoot'))return;
    if(changed)reload();
    const last=history[0];
    if(changed||latest!==(last?.[0]||'')||today!==day()||
       stale!==due(last)||(stale&&target!=='wait.'+cutoff())){
      context(history);update();
    }
  }
  const keyOf=r=>r.after?(resolved.get(r.after)||'wait.'+r.after):r.issue||'old';
  const nameOf=k=>k==='old'?'旧账 · 无期号':waiting(k)?k.slice(10)+' 后下期':`第 ${k} 期`;
  const chooseRows=k=>rows.filter(r=>keyOf(r)===k);
  function content(){
    const first=rows.reduce((id,r)=>keyOf(r)<id?keyOf(r):id,latest);
    const available=[...draws.keys()].filter((id,i)=>i<30||id>=first);
    issueList=[...new Set([target,...available,...rows.map(keyOf)].filter(Boolean))].sort((a,b)=>a==='old'?1:b==='old'?-1:b.localeCompare(a));
    if(!issueList.includes(selected))selected=target||issueList[0]||'';
    if(!selected)return '<section class="card bkEmpty">正在读取最近一期开奖，请稍候…</section>';
    const index=issueList.indexOf(selected),current=target===selected,win=draws.get(selected);
    const list=chooseRows(selected),s=statement(list,win);
    const label=k=>waiting(k)?'待同步':k===target?'下一期':draws.has(k)?'已开奖':k==='old'?'':'待核对';
    const prior=latest?chooseRows(latest):[];
    const priorTotal=prior.length?statement(prior,draws.get(latest)):null;
    const info=win?'开奖号码 '+win:current?(stale?'等待同步':'待开奖'):selected==='old'?'无对应期号':'等待本期结果';
    const metric=(name,value,cls='')=>`<div><small>${name}</small><b class="${cls}">${value}</b></div>`;
    const emptyLabel=s.pending&&!list.some(r=>!r.ticket)?(stale?'待同步':'待开奖'):'待核对';
    const totals=[...s.totals].map(([name,cost])=>name+' '+cash(cost)+' 元').join(' ＋ ');
    return `<section class="card bkPeriod">
      <div class="bkControls"><div class="bkSwitch">
        <button class="btn" onclick="cashbook.step(1)" ${index===issueList.length-1?'disabled':''}>上一期</button>
        <select id="bk-period" aria-label="查看期号" onchange="cashbook.period(this.value)">${opts(issueList.map(k=>[k,nameOf(k)+' '+label(k)]),selected)}</select>
        <button class="btn" onclick="cashbook.step(-1)" ${index===0?'disabled':''}>下一期</button></div>
        ${current?'':`<button class="link" onclick="cashbook.current()">返回${waiting(target)?'下一期':nameOf(target)}记账 ${icon('arrow')}</button>`}
        <span class="bkDraw">${info}</span></div>
      <div class="bkSummary">
      ${metric('本期成本（元）',cash(s.cost))}
      ${metric('本期奖金（元）',!list.length?'—':s.paid===null?emptyLabel:cash(s.paid))}
      ${metric('本期收益（元）',!list.length?'—':s.net===null?emptyLabel:signed(s.net),tone(s.net))}
      </div>
      ${totals?`<div class="bkBreak">${totals}</div>`:''}
      ${current&&priorTotal?`<button class="link bkPrior" onclick="cashbook.period('${latest}')">上期 ${latest} 开出 ${draws.get(latest)}　${priorTotal.net===null?'查看明细':'收益 '+signed(priorTotal.net)+' 元'} ${icon('arrow')}</button>`:''}
      ${notice?`<p class="bkNotice" role="status">${notice}</p>`:''}
      ${stale?`<p class="bkNotice">最新已知开奖为第 ${latest} 期，同步延迟，新记录先按日期暂存，等开奖号更新后自动归入下一期。</p>`:''}
      ${error?`<p class="bkLoss" role="alert">${error}</p>`:''}
    </section>
    ${current?`<section class="card" id="bkEntry">${editor()}</section>`:''}
    <section class="card"><div class="bkControls">${title('list',nameOf(selected)+' · '+list.length+' 笔')}
      <div class="tools"><button class="btn" onclick="cashbook.csv()" ${list.length&&!error?'':'disabled'}>${icon('down')}导出本期</button>
      <button class="btn" onclick="cashbook.csv(true)" ${rows.length&&!error?'':'disabled'}>导出全部</button></div></div>
      ${historyTable(s.lines)}
      <p class="note bkFoot">收益 = 实际命中的奖金合计 − 本期成本。${list.some(r=>!r.ticket)?'旧账缺少选号且没有记录奖金时保留成本，整期待核对。':''}</p>
    </section>`;
  }
  function editor(){
    const rule=plays.get(draft.id);
    const choices=[...groups].map(([group,list])=>`<optgroup label="${group}">${opts(list.map(p=>[p.id,p.name]),draft.id)}</optgroup>`).join('');
    const positions=rule?.positions;
    const rate=rule?rule.award/rule.unit:0;
    const multiple=rule?((rule.award*10000)%rule.unit===0?String(rate):'约 '+rate.toFixed(4))+' 倍':'—';
    const amount=v=>v===undefined?'—':cash(v)+' 元';
    return `<div class="bkControls">${title('sum',draft.version?'修改记录':'记一笔')}
      <div class="bkStamp"><span id="bk-date">${(draft.date||today).replaceAll('-','.')}</span><b id="bk-issue">${waiting(target)?'下期 · 期号待同步':nameOf(target)}</b></div></div>
      <div class="bkForm">
        <label>玩法参考<select id="bk-play" onchange="cashbook.template(this.value)"><option value="">选择玩法</option>${choices}</select></label>
        ${positions?`<label>定位<select id="bk-position" onchange="cashbook.field('position',this.value)">${opts(positions.map(p=>[p,posName(p)]),draft.position)}</select></label>`:''}
        ${!rule||rule.size?`<label>${rule?.drag?'胆码 + 拖码':'所选号码'}<input id="bk-pick" inputmode="numeric" autocomplete="off" maxlength="30" value="${esc(draft.pick)}" placeholder="${rule?'填 '+rule.size+' 位数字':'先选择玩法'}" oninput="cashbook.field('pick',this.value)" ${rule?'':'disabled'}></label>`:''}
        <label>份数<input id="bk-quantity" inputmode="numeric" maxlength="6" autocomplete="off" value="${esc(draft.quantity)}" oninput="cashbook.field('quantity',this.value)"></label>
      </div>
      ${rule?`<p class="note bkHelp">${rule.hint}</p>`:''}
      <div class="bkTerms"><span>每份本金 <b>${amount(rule?.unit)}</b></span><span>每份中奖奖金 <b>${amount(rule?.award)}</b></span><span>固定倍数 <b id="bk-multiple">${multiple}</b></span></div>
      <div class="bkTotal" id="bkEstimate" aria-live="polite">${estimate()}</div>
      <div class="bkControls bkSave"><small id="bkHint" role="status">${hint()}</small><div class="tools">
        <button type="button" class="btn" onclick="cashbook.clear()">${draft.version?'取消编辑':'清空'}</button>
        <button type="button" class="btn primary" onclick="cashbook.save()" ${error||!target?'disabled':''}>${draft.version?'保存修改':'记入本期'}</button></div></div>`;
  }
  function estimate(){
    const {cost,note}=prepare(draft);
    return `<div><small>本笔成本（元）</small><strong>${cost?cash(cost):'—'}</strong></div>
      <span>备注　<b id="bk-note">${note||'选好玩法后自动生成'}</b></span>`;
  }
  function hint(){
    return '按所选玩法的固定金额核对，仅在本机记账。';
  }
  function warn(msg){
    $('bkHint').innerHTML=`<span class="bkLoss">${msg}</span>`;
  }
  function field(k,v){
    draft[k]=v;
    $('bkHint').textContent=hint();$('bkEstimate').innerHTML=estimate();
  }
  function template(id){
    const rule=plays.get(id);
    draft.id=id;draft.pick='';draft.position=rule?.positions?.[0]||'';
    $('bkEntry').innerHTML=editor();
  }
  function clear(){
    draft=empty();notice='';update();
  }
  const labelOf=r=>r.ticket?plays.get(r.ticket.id).name:'旧账';
  const choiceOf=r=>r.ticket?details(plays.get(r.ticket.id),r.ticket.pick,r.ticket.position):'';
  function historyTable(lines){
    const n=lines.length;
    if(!n)return '<div class="bkEmpty">本期暂无记录。</div>';
    if(offset>=n)offset=Math.floor((n-1)/pageSize)*pageSize;
    const list=lines.slice(offset,offset+pageSize);
    return `<div class="bkList"><div class="bkHead"><span>日期 / 玩法</span><span>所选号码 / 备注</span>
      <span>成本（元）</span><span>奖金（元）</span><span>收益（元）</span><span>操作</span></div>
      ${list.map(({row:r,paid,net,label})=>`<div class="bkRow">
        <div>${labelOf(r)}${r.ticket?' × '+r.ticket.quantity+' 份':''}<small>${r.date.replaceAll('-','.')}</small></div>
        <div>${choiceOf(r)||'—'}<small>${esc(r.note)}</small></div>
        <div><em>成本</em>${cash(r.cost)}</div>
        <div><em>奖金</em>${paid===null?'—':cash(paid)}<small>${label}</small></div>
        <div class="${tone(net)}"><em>收益</em>${net===null?'—':signed(net)}</div>
        <div class="tools">${r.ticket&&keyOf(r)===target?`<button class="link" onclick="cashbook.edit('${r.uid}')">编辑</button>`:''}
        <button class="link bkDelete" onclick="cashbook.remove('${r.uid}')">删除</button></div>
      </div>`).join('')}</div>
      ${n>pageSize?`<div class="bkControls bkSave"><small>${offset+1}–${offset+list.length} / ${n} 笔</small>
        <div class="tools"><button class="btn" ${offset?'':'disabled'} onclick="cashbook.flip(-1)">上一页</button>
        <button class="btn" ${offset+list.length>=n?'disabled':''} onclick="cashbook.flip(1)">下一页</button></div></div>`:''}`;
  }
  function edit(uid){
    const r=rows.find(r=>r.uid===uid);
    if(!r?.ticket||target!==keyOf(r))return;
    draft={uid,version:r.version,date:r.date,...r.ticket,quantity:String(r.ticket.quantity)};
    notice='';update();
    $('bkEntry').scrollIntoView({block:'nearest'});
    ($('bk-pick')||$('bk-quantity')).focus({preventScroll:true});
  }
  function write(row,remove=false){
    try{
      const base=read(),old=base.find(r=>r.uid===row.uid);
      if((old?.version??0)!==row.version)throw Error('409');
      const result=base.filter(r=>r.uid!==row.uid);
      if(!remove)result.unshift({...row,version:row.version+1});
      localStorage.setItem(storage,JSON.stringify(result));
      rows=result;notice='';
      if(!remove||draft.uid===row.uid)draft=empty();
      if(!remove)offset=0;
      toast(remove?'已删除这笔记录':row.after?'已在本机暂存，等待同步期号':'已记入第 '+row.issue+' 期');
    }catch(e){
      notice=e.message==='409'?'记录已在其他页面变动，请重新编辑。':'保存失败，请检查本机存储权限和空间。';
      reload();toast(notice);
    }
    update();
  }
  function save(){
    if(!target||target!==selected||error)return;
    if(stale!==due(historyRows[0])||(stale&&target!=='wait.'+cutoff())){
      context(historyRows);update();return;
    }
    if(!draft.version&&today!==day()){
      today=day();update();
    }
    const {cost,note,ticket,error:problem}=prepare(draft);
    if(problem)return warn(problem);
    const row={uid:draft.uid,version:draft.version,date:draft.date||day(),issue:target,cost,note,ticket};
    if(waiting(target)){row.issue='';row.after=target.slice(5)}
    if(!valid(row))return warn('请检查所选玩法、号码和份数。');
    write(row);
  }
  function remove(uid){
    const row=rows.find(r=>r.uid===uid);
    if(row&&confirm(`确定删除${nameOf(keyOf(row))}的 ${labelOf(row)}，成本 ${cash(row.cost)} 元吗？`))write(row,true);
  }
  function csv(all=false){
    const quote=v=>'"'+(/^\s*[=+\-@＝＋－＠]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
    const list=all?rows:chooseRows(selected);
    const output=list.map(r=>{
      const issue=keyOf(r),win=draws.get(issue),{paid,label}=bookRules.settle(r,win);
      return [issue==='old'?'':waiting(issue)?nameOf(issue):issue,r.date,quote(labelOf(r)),quote(choiceOf(r)),r.ticket?.quantity??'',yuan(r.cost),
        win||'',label,paid===null?'':yuan(paid),paid===null?'':yuan(paid-r.cost),quote(r.note)];
    });
    download(output,'分期账本_'+(all?'全部':selected),['期号','日期','玩法','选号','份数','成本(元)','开奖号','状态','奖金(元)','收益(元)','备注']);
  }
  function period(k){
    if(!issueList.includes(k))return;
    selected=k;offset=0;notice='';update();
  }
  return {view,refresh,edit,clear,field,template,save,remove,csv,period,
    current(){period(target)},
    step(dir){period(issueList[issueList.indexOf(selected)+dir])},
    flip(dir){offset=Math.max(0,offset+dir*pageSize);update()},
    storage};
})();
