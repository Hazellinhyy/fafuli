'use strict';
// The supplied sheet belongs to one draw. Never use it as a model input.
const finalSheet=(()=>{
  const exampleId='2026348';
  const example={
    one:'2',two:'12 25 24 57 45',five:'12457',six:'124567',seven:'1245679',
    straight:'542 152 247 492 592 127 926 265 547 561 549 456 147 941',
    pair:'122 224 522 622 722 922 551 552 455 655 755 955',
    hundreds:'124567',tens:'245679',ones:'124579'
  };
  const fields={one:'独胆',two:'双胆',five:'五码',six:'六码',seven:'七码',
    straight:'直选',pair:'对子',hundreds:'百',tens:'十',ones:'个'};
  const length={one:1,five:5,six:6,seven:7,hundreds:6,tens:6,ones:6};
  const keys=Object.keys(fields),places=keys.slice(-3);
  const owner=globalThis.document?.currentScript?.dataset?.bookUser||'local';
  const prefix='shuji.final.v1.'+owner+'.';
  const storage=id=>prefix+id;
  const clean=s=>s.normalize('NFKC').replace(/[\s,、;。.·]+/g,' ').trim();
  const distinct=s=>new Set(s).size;
  function parse(values){
    const sheet={};
    for(const key of keys){
      const value=typeof values?.[key]==='string'?clean(values[key]):'';
      const error=msg=>({key,error:fields[key]+msg});
      if(!value||!/^[0-9 ]+$/.test(value))return error('请填写数字。');
      if(length[key]){
        const digits=value.replaceAll(' ','');
        if(digits.length!==length[key]||distinct(digits)!==digits.length)
          return error('需填 '+length[key]+' 个不重复的数字。');
        sheet[key]=digits;
      }else{
        const codes=value.split(' '),pair=key==='two';
        if(codes.length>50)return error('最多填写 50 组。');
        if(codes.some(s=>s.length!==(pair?2:3)))return error('每组应为 '+(pair?2:3)+' 位，组间用空格或顿号分开。');
        if(pair&&codes.some(s=>distinct(s)!==2))return error('每组应为两个不同的数字。');
        if(key==='pair'&&codes.some(s=>distinct(s)!==2))return error('每组应有两位相同，例如 122。');
        if(new Set(codes.map(s=>pair?[...s].sort().join(''):s)).size!==codes.length)return error('请去掉重复的组。');
        sheet[key]=value;
      }
    }
    return {sheet};
  }
  function format(sheet,id){
    const lines=['福彩3D · 第 '+id+' 期'];
    for(const key of keys){
      if(key==='straight'||key==='hundreds')lines.push('');
      if(key==='hundreds')lines.push('六码复式定位');
      lines.push(fields[key]+'：'+sheet[key].replaceAll(' ','、'));
    }
    return lines.join('\n');
  }
  function parseText(text,id){
    const s=text.normalize('NFKC').replace(/\*|\\|&#x20;/g,'');
    const issue=s.match(/(20\d{5})\s*期/);
    if(issue&&issue[1]!==id)return {error:'粘贴的是第 '+issue[1]+' 期，请先切换到对应期号。'};
    const table={},labels=Object.values(fields);
    const hits=[...s.matchAll(/(?:^|\n)[ \t#·•-]*(独胆|双胆|五码|六码|七码|直选|对子|百|十|个)(?:位)?[ \t]*:[ \t]*/g)];
    for(let i=0;i<hits.length;i++){
      const h=hits[i],key=keys[labels.indexOf(h[1])];
      if(key in table)return {error:'请一次只粘贴一期福彩3D清单。'};
      const segment=s.slice(h.index+h[0].length,hits[i+1]?.index);
      table[key]=segment.replace(/六码复式定位\s*:?\s*$/,'').trim();
    }
    return parse(table);
  }
  // Keep the original two historical baselines independent of the live leaderboard.
  function referencePool(i){
    const {filtered}=planForNext(i);
    return [...new Set([...ranked(i,filtered,filtered.length),...ranked(i,numbers,1000)])];
  }
  function reference(i){
    const {filtered}=planForNext(i);
    return fromPool(ranked(i,filtered,filtered.length),()=>ranked(i,numbers,1000));
  }
  // Every field on the live sheet comes from a single ordered pool.
  function fromPool(pool,extend){
    const core=pool.slice(0,60);
    const score=(a,b)=>b[1]-a[1]||Number(a[0])-Number(b[0]);
    const count=(candidates,hit)=>candidates.map(n=>[n,core.filter(c=>hit(c,n)).length]).sort(score).map(r=>r[0]);
    const digits=[...'0123456789'],order=count(digits,(s,d)=>s.includes(d));
    const top=(list,n)=>list.slice(0,n).sort().join('');
    const shortlist=order.slice(0,5).sort();
    const pairs=shortlist.flatMap((a,j)=>shortlist.slice(j+1).map(b=>a+b));
    const choices=count(pairs,(s,p)=>s.includes(p[0])&&s.includes(p[1]));
    const list=(kind,n)=>{
      const picks=pool.filter(code=>distinct(code)===kind);
      if(picks.length<n&&extend)picks.push(...extend().filter(code=>distinct(code)===kind&&!picks.includes(code)));
      return picks.slice(0,n).join(' ');
    };
    const result={one:order[0],two:choices.slice(0,5).join(' '),five:top(order,5),six:top(order,6),
      seven:top(order,7),straight:list(3,14),pair:list(2,12)};
    places.forEach((key,p)=>{result[key]=top(count(digits,(s,d)=>s[p]===d),6)});
    return result;
  }
  let selected='',mode='',collapsed=false,current,latest='';
  function follow(){
    selected='';mode='auto';collapsed=false;
  }
  function saved(id){
    try{return parse(JSON.parse(localStorage.getItem(storage(id)))).sheet}catch{return null}
  }
  function selectSource(){
    const next=upcomingIssue();
    if(latest&&latest!==next)follow();
    latest=next;
    const recent=data.slice(0,Math.min(30,Math.max(0,data.length-15))).map(r=>r[0]);
    const ids=new Set([next,...recent,exampleId]);
    // Older saved sheets remain accessible after leaving the 30-draw window.
    try{
      for(let j=0;j<localStorage.length;j++){
        const key=localStorage.key(j);
        if(!key?.startsWith(prefix))continue;
        const id=key.slice(prefix.length);
        if(/^20\d{5}$/.test(id)&&!ids.has(id)&&saved(id))ids.add(id);
      }
    }catch{}
    const choices=[...ids].sort().reverse();
    if(!choices.includes(selected))selected='';
    const id=selected||next;
    const i=id===next?0:data.findIndex(row=>row[0]===id)+1;
    const manual=saved(id),original=id===exampleId?example:null;
    const variants=[];
    if(manual)variants.push(['saved','本机保存']);
    if(original)variants.push(['input','原始清单']);
    if((id===next||i>0)&&data.length-i>=15)variants.push(['auto','公式试算']);
    const preferred=mode||(id===next&&next!=='2026348'?'auto':'');
    const source=variants.find(v=>v[0]===preferred)||variants[0];
    const method=source[0]==='auto'?comparison.sheetFor(i):null;
    const sheet=method?method.sheet:source[0]==='input'?original:manual;
    return {id,sheet,next,choices,variants,source,method};
  }
  function view(){
    current=selectSource();
    const {id,sheet:s,next,choices,variants,source,method}=current;
    const sourceNote=method?`${method.name} · 近 600 期直选命中 ${method.hits} 期，按该方法的候选排序生成全表。`:
      source[0]==='input'?'按本期提供的号码展示。':'已保存在本机当前浏览器。';
    const numberList=key=>{
      const codes=s[key].split(' ');
      return `<div class="fsGroup ${key}"><h3>${fields[key]}<small>${codes.length} 组</small></h3>
        <div>${codes.map(c=>`<b>${c}</b>`).join('')}</div></div>`;
    };
    const archived=data.find(r=>r[0]===id);
    const tabs=variants.length===1?`<span class="fsOnly">${source[1]}</span>`:
      `<div class="tabs">${variants.map(([k,name])=>`<button aria-pressed="${k===source[0]}" class="${k===source[0]?'on':''}" onclick="finalSheet.source('${k}')">${name}</button>`).join('')}</div>`;
    return `<section class="card fsBox" id="finalSheet" aria-label="福彩3D最后预测">
      <div class="fsHeader"><div class="fsTitle"><span class="fsMark">福</span><div>
        <h2>福彩3D · 最后预测</h2><select aria-label="预测期号" onchange="finalSheet.choose(this.value)">${choices.map(v=>`<option value="${v}" ${v===id?'selected':''}>第 ${v} 期${v===next?' · 下期':''}</option>`).join('')}</select></div></div>
        <div class="fsControls">${tabs}
        <button class="btn" ${s?'':'disabled'} onclick="finalSheet.edit()">${icon('pen')}编辑清单</button>
        <button class="btn primary" ${s?'':'disabled'} onclick="finalSheet.copy()"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg>复制全文</button></div>
        <button class="fsFold" aria-label="${collapsed?'展开':'收起'}最后预测" aria-expanded="${!collapsed}" aria-controls="fsBody" onclick="finalSheet.toggle()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg></button>
      </div>
      ${id!==next?`<button class="btn cmpBack" onclick="finalSheet.choose('${next}')">回到最新 · 第 ${next} 期</button>`:''}
      <div id="fsBody"  ${collapsed?'hidden':''}>
        ${!s?`<p class="fsNote" role="status">${method.message}</p>`:`<div class="fsGrid"><div class="fsOverview">
          <div class="fsLead"><div><span>独胆</span><b>${s.one}</b></div>
            <div><span>双胆</span><div class="fsDoubles">${s.two.split(' ').map(v=>`<b>${v}</b>`).join('')}</div></div></div>
          <div class="fsSets">${['five','six','seven'].map(k=>`<div><span>${fields[k]}</span><b>${s[k]}</b></div>`).join('')}</div>
        </div><div class="fsDetail">
          ${numberList('straight')}${numberList('pair')}
          <div class="fsPositions"><h3>六码复式定位</h3>${places.map(k=>`<div><span>${fields[k]}</span><b>${s[k]}</b></div>`).join('')}</div>
        </div></div>
        <div class="fsNote">${archived?`<b>本期实开 ${archived[2]}</b>　`:''}${sourceNote}仅供参考，不影响下方模拟存档。</div>`}
      </div></section>`;
  }
  function paint(){if($('finalSheet'))$('finalSheet').outerHTML=view()}
  function dialog(label,body){
    const el=document.createElement('dialog');
    el.className='fsDialog';el.setAttribute('aria-label',label);
    el.innerHTML=`<div class="row"><h2>${label}</h2><button type="button" aria-label="关闭" class="fsClose">×</button></div>${body}`;
    el.querySelector('.fsClose').onclick=()=>el.close();
    const close=()=>el.close();
    window.addEventListener('hashchange',close,{once:true});
    el.onclose=()=>{window.removeEventListener('hashchange',close);el.remove()};
    document.body.append(el);el.showModal();return el;
  }
  function edit(){
    const {id,sheet}=current;
    const el=dialog('编辑第 '+id+' 期',`<p>可直接修改数字，也可在任意输入框粘贴带栏目名的整份清单。多组用空格或顿号分开。</p>
      <form><div class="fsForm">${keys.map(key=>`<label class="fsField-${key}">${fields[key]}${places.includes(key)?'位':''}
        ${['straight','pair'].includes(key)?`<textarea name="${key}" rows="2" maxlength="300">${sheet[key]}</textarea>`:
        `<input name="${key}" value="${sheet[key]}" ${key!=='two'?'inputmode="numeric"':''} maxlength="${key==='two'?200:30}">`}</label>`).join('')}</div>
      <p role="alert"></p>
      <div class="fsActions"><button class="btn" type="button">取消</button>
      <button class="btn primary" type="submit">保存到本机</button></div></form>`);
    const form=el.querySelector('form'),error=el.querySelector('[role=alert]');
    form.querySelector('button[type=button]').onclick=()=>el.close();
    form.onpaste=e=>{
      const text=e.clipboardData?.getData('text')||'';
      if(!text.includes('独胆')&&!text.includes('双胆'))return;
      e.preventDefault();
      const result=parseText(text,id);
      error.textContent=result.error||'';
      if(result.sheet)for(const k of keys)form.elements[k].value=result.sheet[k];
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const result=parse(Object.fromEntries(new FormData(form)));
      if(result.error){error.textContent=result.error;form.elements[result.key].focus();return}
      try{localStorage.setItem(storage(id),JSON.stringify(result.sheet))}
      catch{error.textContent='保存失败，请检查浏览器的本地存储权限。';return}
      selected=id===upcomingIssue()?'':id;mode='saved';collapsed=false;
      el.close();paint();toast('已保存第 '+id+' 期清单');
    };
  }
  async function copy(){
    const {sheet,id}=current,text=format(sheet,id);
    try{await navigator.clipboard.writeText(text);toast('已复制第 '+id+' 期完整清单')}
    catch{
      const el=dialog('复制第 '+id+' 期清单','<p>浏览器未允许自动复制，请复制下方已选中的内容。</p><textarea aria-label="完整清单" rows="14" readonly></textarea>');
      const input=el.querySelector('textarea');input.value=text;input.focus();input.select();
    }
  }
  return {view,copy,edit,reference,referencePool,fromPool,paint,follow,choose(id){selected=id===upcomingIssue()?'':id;mode='';collapsed=false;paint()},
    source(key){mode=key;collapsed=false;paint()},toggle(){collapsed=!collapsed;paint()}};
})();
