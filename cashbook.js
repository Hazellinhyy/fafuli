// Browser-only expense ledger. Drawing data and the network are never needed.
const cashbook=(()=>{
  const storage='shuji.3d.actual.v1.'+(globalThis.document?.currentScript?.dataset?.bookUser||'local');
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const format=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const cash=n=>format.format(n/100);
  const yuan=n=>(n/100).toFixed(2);
  const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const empty=()=>({uid:crypto.randomUUID(),version:0,date:today(),issue:'',note:'',total:false,cost:'',
    play:'',unit:'',quantity:'1',multiple:'1',periods:'1'});
  let rows=[],draft=null,month='',offset=0,error='',editError='';
  const pageSize=20;

  // Only the principal column from the supplied reference is used. The unit is editable.
  const labels='一二三四五六七八九';
  const seq=(a,b,name,cost=10)=>Array.from({length:b-a+1},(_,i)=>[name(a+i),Array.isArray(cost)?cost[i]:cost]);
  const groups=[
    ['常用玩法',[['直选',2],['组六',2],['组三',2],['独胆',10],['双飞',10],['对飞',10],['豹子全包',20],['一码定位',10],['二码定位',10]]],
    ['复式',seq(3,9,n=>'复式'+labels[n-1]+'码')],
    ['直选复式',seq(3,9,n=>labels[n-1]+'码复式直选',[12,48,120,240,420,672,1008])],
    ['跨度',seq(0,9,n=>'跨度 '+n)],
    ['组六多码',[...seq(4,9,n=>'组六'+labels[n-1]+'码'),['组六全包',10]]],
    ['组三多码',[...seq(2,9,n=>'组三'+(n===2?'两':labels[n-1])+'码'),['组三全包',10]]],
    ['和值',[...seq(0,13,n=>`和值 ${n} / ${27-n}`),['和值 15',10],
      ['和值大（14–27）',50],['和值小（0–13）',50],['和值单',50],['和值双',50]]],
    ...['组六','组三'].map(k=>[k+'胆拖',seq(2,9,n=>k+' 1码拖'+n+'码')])
  ];
  const prices=new Map(groups.flatMap(([,items])=>items));
  function read(){
    const list=JSON.parse(localStorage.getItem(storage)||'[]');
    if(!Array.isArray(list)||list.some(r=>!bookEntry(r))||new Set(list.map(r=>r.uid)).size!==list.length)throw Error();
    return list;
  }
  function reload(){
    try{rows=read();error=''}
    catch{error='无法读取本机记录，仍可计算花费。请检查浏览器存储权限，原记录不会被覆盖。'}
  }
  function view(){
    if(!draft)draft=empty();
    reload();
    return `<div class="bkPage" id="bkRoot">${content()}</div>`;
  }
  function update(){
    if($('bkRoot'))$('bkRoot').innerHTML=content();
  }
  function filtered(){
    return rows.filter(r=>r.date.startsWith(month))
      .sort((a,b)=>b.date.localeCompare(a.date)||b.issue.localeCompare(a.issue));
  }
  function content(){
    const months=[...new Set([today().slice(0,7),month,...rows.map(r=>r.date.slice(0,7))].filter(Boolean))].sort().reverse();
    const list=filtered(),sum=list.reduce((n,r)=>n+r.cost,0);
    return `<section class="card" id="bkEntry">${editor()}</section>
    <section class="card"><div class="bkControls">${title('list','支出明细')}
      <div class="tools">
        <select aria-label="账本月份" onchange="cashbook.period(this.value)">${opts([['','全部月份'],...months.map(m=>[m,m])],month)}</select>
        <button class="btn" onclick="cashbook.csv()" ${list.length&&!error?'':'disabled'}>${icon('down')}导出明细</button>
      </div></div>
      ${error?`<div class="bkEmpty" role="alert">${error}</div>`:`<div class="bkSummary">${month||'全部月份'} · ${list.length} 笔支出<span>合计 <b>¥ ${cash(sum)}</b></span></div>${history(list)}`}
    </section>`;
  }
  function editor(){
    const input=(key,label,placeholder,attrs='')=>`<label>${label}<input id="bk-${key}" value="${esc(draft[key])}" placeholder="${placeholder}" ${attrs}
      oninput="cashbook.field('${key}',this.value)" autocomplete="off"></label>`;
    const choices=groups.map(([k,items])=>`<optgroup label="${k}">${opts(items.map(([name,unit])=>[name,name+' · '+unit+' 元']),draft.play)}</optgroup>`).join('');
    return `<div class="bkControls">${title('sum',draft.version?'编辑支出':'算花费')}
      <div class="tabs"><button class="${draft.total?'':'on'}" onclick="cashbook.mode(false)">按公式</button>
      <button class="${draft.total?'on':''}" onclick="cashbook.mode(true)">直接填总额</button></div></div>
      <div class="bkForm">
        ${draft.total?input('cost','支出总额（元）','填写实际花费','inputmode="decimal"'):`
        <label>玩法参考（选填）<select id="bk-play" onchange="cashbook.template(this.value)"><option value="">手动填写单价</option>${choices}</select></label>
        ${input('unit','每份单价（元）','可自行修改','inputmode="decimal"')}
        ${input('quantity','每期份数','正整数','inputmode="numeric"')}
        ${input('multiple','倍数','正整数','inputmode="numeric"')}
        ${input('periods','期数','正整数','inputmode="numeric"')}`}
      </div>
      <div class="bkTotal" id="bkEstimate" aria-live="polite">${estimate()}</div>
      <div class="bkForm bkMeta">
        ${input('date','日期','','type="date" min="2000-01-01" max="2099-12-31"')}
        ${input('issue','期号（选填）','7 位数字','inputmode="numeric" maxlength="7"')}
        ${input('note','备注（选填）','记录这笔花费','maxlength="80"')}
      </div>
      <div class="bkControls bkSave"><small id="bkHint" role="status">${hint()}</small><div class="tools">
        <button type="button" class="btn" onclick="cashbook.clear()">${draft.version?'取消编辑':'清空'}</button>
        <button type="button" class="btn primary" onclick="cashbook.save()" ${error?'disabled':''}>${draft.version?'保存修改':'记一笔'}</button></div></div>`;
  }
  const count=s=>/^\d{1,6}$/.test(s)?Number(s):null;
  function calculate(m){
    if(m.total)return {cost:cents(m.cost)};
    const calc={unit:cents(m.unit),quantity:count(m.quantity),multiple:count(m.multiple),periods:count(m.periods),play:m.play};
    return {cost:expenseCost(calc),calc};
  }
  const formula=c=>`${cash(c.unit)} 元 × ${c.quantity} 份 × ${c.multiple} 倍 × ${c.periods} 期`;
  function estimate(){
    const {cost,calc}=calculate(draft);
    const detail=calc?(cost?formula(calc):'每份单价 × 每期份数 × 倍数 × 期数'):'按填写的总额记录';
    return `<div><small>本次花费（元）</small><strong>${cost?cash(cost):'—'}</strong></div><span>${detail}</span>`;
  }
  function hint(){
    return editError?`<span class="bkLoss">${editError}</span>`:draft.version?'修改后请点击「保存修改」。':'点击「记一笔」才会计入支出明细。';
  }
  function history(all){
    const n=all.length;
    if(offset>=n)offset=Math.max(0,Math.floor((n-1)/pageSize)*pageSize);
    const list=all.slice(offset,offset+pageSize);
    if(!n)return `<div class="bkEmpty">${month?'这个月还没有支出记录。':'还没有支出记录。'}</div>`;
    return `<div class="bkList">
      <div class="bkHead"><span>日期 / 期号</span><span>玩法与计算明细</span><span>备注</span><span>花费（元）</span><span>操作</span></div>
      ${list.map(r=>`<div class="bkRow">
        <div>${r.date}${r.issue?`<small>第 ${r.issue} 期</small>`:''}</div>
        <div>${r.calc?`${esc(r.calc.play)||'自填单价'}<small>${formula(r.calc)}</small>`:'直接填总额'}</div>
        <div>${esc(r.note)||'—'}</div>
        <div>¥ ${cash(r.cost)}</div>
        <div class="tools"><button class="link" onclick="cashbook.edit('${r.uid}')">编辑</button>
        <button class="link bkDelete" onclick="cashbook.remove('${r.uid}')">删除</button></div>
      </div>`).join('')}</div>
      ${n>pageSize?`<div class="bkControls bkSave"><small>${offset+1}–${offset+list.length} / ${n} 笔</small>
        <div class="tools"><button class="btn" ${offset?'':'disabled'} onclick="cashbook.flip(-1)">上一页</button>
        <button class="btn" ${offset+list.length>=n?'disabled':''} onclick="cashbook.flip(1)">下一页</button></div></div>`:''}`;
  }
  function field(k,value){
    draft[k]=value;editError='';
    $('bkHint').innerHTML=hint();
    $('bkEstimate').innerHTML=estimate();
  }
  function template(play){
    draft.play=play;
    const unit=prices.get(play);
    if(unit)$('bk-unit').value=String(unit);
    field('unit',$('bk-unit').value);
  }
  function clear(){
    draft=empty();editError='';update();
  }
  function edit(uid){
    const r=rows.find(r=>r.uid===uid);
    if(!r)return;
    draft={...empty(),...r,total:!r.calc,cost:yuan(r.cost)};
    if(r.calc){
      draft.unit=yuan(r.calc.unit);draft.play=r.calc.play;
      for(const k of ['quantity','multiple','periods'])draft[k]=String(r.calc[k]);
    }
    editError='';update();
    $('bkEntry').scrollIntoView({block:'nearest'});
    $(r.calc?'bk-unit':'bk-cost').focus({preventScroll:true});
  }
  function write(row,remove=false){
    try{
      const base=read(),old=base.find(r=>r.uid===row.uid);
      if((old?.version??0)!==row.version)throw Error('409');
      const next=base.filter(r=>r.uid!==row.uid);
      if(!remove){
        const saved={...old,...row,version:row.version+1};
        if(!row.calc)delete saved.calc;
        next.unshift(saved);
      }
      localStorage.setItem(storage,JSON.stringify(next));
      rows=next;editError='';
      if(!remove||draft.uid===row.uid)draft=empty();
      if(!remove){
        if(month&&!row.date.startsWith(month))month=row.date.slice(0,7);
        offset=0;
      }
      toast(remove?'已删除这笔支出':'支出已保存到本机');
    }catch(e){
      editError=e.message==='409'?'这笔支出已在其他页面改动，请重新编辑。':'保存失败，请检查浏览器存储空间和权限。';
      reload();toast(editError);
    }
    update();
  }
  function save(){
    const {cost,calc}=calculate(draft);
    const row=bookEntry({...draft,cost,calc});
    if(!row){
      editError=!cost?'请填写正数金额（最多两位小数），份数、倍数和期数须为正整数，总额不超过一亿元。':
        !/^(\d{7})?$/.test(draft.issue)?'期号请填 7 位数字或留空。':'请检查日期和备注。';
      $('bkHint').innerHTML=hint();return;
    }
    write(row);
  }
  function remove(uid){
    const r=rows.find(r=>r.uid===uid);
    if(r&&confirm(`确定删除 ${r.date} 花费 ${cash(r.cost)} 元的记录吗？`))write(r,true);
  }
  function csv(){
    const quote=v=>'"'+(/^\s*[=+\-@＝＋－＠]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
    download(filtered().map(({date,issue,cost,note,calc:c})=>[date,issue,quote(c?.play||''),c?yuan(c.unit):'',
      c?.quantity??'',c?.multiple??'',c?.periods??'',yuan(cost),quote(note)]),'支出明细_'+(month||'全部月份'),
      ['日期','期号','玩法','单价(元)','每期份数','倍数','期数','花费(元)','备注']);
  }
  return {view,field,edit,clear,save,remove,csv,template,calculate,prices,
    period(value){month=value;offset=0;update()},
    flip(dir){offset=Math.max(0,offset+dir*pageSize);update()},
    mode(total){draft.total=total;editError='';update()}};
})();
