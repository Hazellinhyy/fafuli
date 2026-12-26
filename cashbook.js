// The Creght build points at an authenticated table. Other single-user builds
// keep a separate device ledger. Never silently switch stores on a failed save.
const bookApi='';
const cashbook=(()=>{
  const storage='shuji.3d.actual.v1.'+(globalThis.document?.currentScript?.dataset?.bookUser||'local');
  let device=!bookApi||globalThis.location?.hash==='#localbook';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const format=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const cash=n=>format.format(n/100);
  const rate=(net,cost)=>cost?(100*net/cost).toFixed(2)+'%':'—';
  const tone=n=>n<0?'bkLoss':n>0?'bkGain':'';
  const today=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const empty=()=>({uid:crypto.randomUUID(),version:0,date:today(),issue:'',cost:'',paid:'',note:''});
  let rows=[],draft=null,month='',pendingOnly=false,offset=0,saving=false,loaded=false,loading=false,error='',editError='';
  const pageSize=20;
  function cents(s){
    if(typeof s!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(s.trim()))return null;
    const [whole,part='']=s.trim().split('.');
    const value=Number(whole)*100+Number(part.padEnd(2,'0'));
    return value<=1e10?value:null;
  }
  function stats(list){
    let cost=0,paid=0,waiting=0,pending=0;
    for(const r of list){
      cost+=r.cost;
      if(r.paid===-1){waiting+=r.cost;pending++}
      else paid+=r.paid;
    }
    const settled=cost-waiting;
    return {cost,paid,waiting,pending,settled,net:paid-settled};
  }
  function tabs(){
    return `<div class="tabs bkTabs"><button class="${page===11?'on':''}" onclick="go(11)">实际账本</button><button class="${page===12?'on':''}" onclick="go(12)">收益预测</button></div>`;
  }
  function localRows(){
    const list=JSON.parse(localStorage.getItem(storage)||'[]');
    if(!Array.isArray(list)||list.some(r=>!bookEntry(r)))throw Error();
    return list;
  }
  async function request(method,payload){
    const r=await fetch(bookApi+method,{method:'POST',cache:'no-store',credentials:'same-origin',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!r.ok){
      const body=await r.json().catch(()=>({}));
      throw Error(String(body.code===402?402:r.status));
    }
    return r.json();
  }
  async function readAll(){
    if(device)return localRows();
    const result=[];
    let total;
    do{
      const part=await request('list',{offset:result.length});
      if(!Array.isArray(part.rows)||!Number.isSafeInteger(part.total)||part.rows.some(r=>!bookEntry(r)))throw Error();
      if((total!=null&&part.total!==total)||(!part.rows.length&&part.total>result.length))throw Error('409');
      total=part.total;
      result.push(...part.rows);
    }while(result.length<total);
    if(new Set(result.map(r=>r.uid)).size!==total)throw Error('409');
    return result;
  }
  function view(){
    if(!draft)draft=empty();
    return `<div class="bkPage" id="bkRoot">${content()}</div>`;
  }
  function update(){
    if($('bkRoot'))$('bkRoot').innerHTML=content();
  }
  async function mount(){
    if(loading||saving)return;
    loading=true;error='';update();
    try{
      rows=await readAll();loaded=true;
    }catch(e){
      error=e.message==='402'?'今日云端调用额度已用完，零点恢复。可切换到本机账本单独记账。':
        '无法读取账本，请刷新重试。此前保存的记录不会被覆盖。';
    }
    finally{loading=false;update()}
  }
  function filter(){
    return rows.filter(r=>r.date.startsWith(month)&&(!pendingOnly||r.paid===-1))
      .sort((a,b)=>b.date.localeCompare(a.date)||b.issue.localeCompare(a.issue));
  }
  function content(){
    const months=[...new Set([today().slice(0,7),month,...rows.map(r=>r.date.slice(0,7))].filter(Boolean))].sort().reverse();
    const controls=`<div class="bkControls"><div class="tools">
      <select aria-label="账本月份" onchange="cashbook.period(this.value)">${opts([['','全部月份'],...months.map(m=>[m,m])],month)}</select>
      <button class="btn" onclick="cashbook.mount()" ${loading||saving?'disabled':''}>${icon('sync')}刷新账本</button></div>
      <div class="tools"><small>${device?'本机账本 · 仅存此浏览器，不自动同步':'云端账本 · 当前账号'}</small>
      ${bookApi?`<button class="link" onclick="cashbook.switchBook()" ${loading||saving?'disabled':''}>切换到${device?'云端':'本机'}账本</button>`:''}</div></div>`;
    if(error||!loaded)return controls+`<section class="card bkEmpty" role="status">${error||'正在读取账本…'}</section>`;
    const list=rows.filter(r=>r.date.startsWith(month)),s=stats(list);
    const metric=(label,value,hint)=>`<div><small>${label}</small><b>${value}</b><small>${hint}</small></div>`;
    return controls+`<section class="bkSummary">
      ${metric('已结算净收益（元）',cash(s.net),'收益率 '+rate(s.net,s.settled))}
      ${metric('实际投入（元）',cash(s.cost),'共 '+list.length+' 笔，含待结算')}
      ${metric('到账奖金（元）',cash(s.paid),'已结算 '+(list.length-s.pending)+' 笔')}
      ${metric('待结算投入（元）',cash(s.waiting),s.pending+' 笔，暂不计盈亏')}
    </section>
    <section class="card" id="bkEntry">${editor()}</section>
    <section class="card">${history()}</section>`;
  }
  function editor(){
    const input=(key,label,placeholder,attrs='')=>`<label>${label}<input id="bk-${key}" value="${esc(draft[key])}" placeholder="${placeholder}" ${attrs}
      oninput="cashbook.field('${key}',this.value)" autocomplete="off"></label>`;
    return `<div class="row adapt">${title('list',draft.version?'编辑记录':'记一笔')}
      <small>奖金留空为待结算，填 0 表示未中奖。</small></div>
      <div class="bkForm">
        ${input('date','日期','','type="date" min="2000-01-01" max="2099-12-31"')}
        ${input('issue','期号','选填 · 7 位','inputmode="numeric" maxlength="7"')}
        ${input('cost','实际投入（元）','请输入金额','inputmode="decimal"')}
        ${input('paid','到账奖金（元）','留空待结算','inputmode="decimal"')}
        ${input('note','备注','选填','maxlength="80"')}
      </div>
      <div class="bkControls"><div id="bkHint" role="status">${hint()}</div>
        <div class="tools"><button type="button" class="btn" onclick="cashbook.clear()" ${saving?'disabled':''}>${draft.version?'取消编辑':'清空'}</button>
        <button type="button" class="btn primary" onclick="cashbook.save()" ${saving||loading?'disabled':''}>${saving?'正在保存…':draft.version?'保存修改':'保存记录'}</button></div></div>`;
  }
  function hint(){
    if(editError)return `<span class="bkLoss">${editError}</span>`;
    const c=cents(draft.cost),p=cents(draft.paid);
    if(c==null||c===0)return '<small>净收益等于到账奖金减去已结算投入。</small>';
    if(!draft.paid.trim())return '<small>这笔投入会计入待结算，开奖后可补填奖金。</small>';
    if(p==null)return '<span class="bkLoss">金额最多保留两位小数。</span>';
    return `本笔净收益　<b class="${tone(p-c)}">${cash(p-c)} 元</b>`;
  }
  function history(){
    const all=filter(),n=all.length;
    if(offset>=n)offset=Math.max(0,Math.floor((n-1)/pageSize)*pageSize);
    const list=all.slice(offset,offset+pageSize);
    const actions=`<div class="row adapt">${title('bars','收支明细')}
      <div class="tools"><button class="btn" aria-pressed="${pendingOnly}" onclick="cashbook.pending()">${pendingOnly?'查看全部':'仅待结算'}</button>
      <button class="btn" onclick="cashbook.csv()" ${n?'':'disabled'}>${icon('down')}导出 ${n} 笔</button></div></div>`;
    if(!n)return actions+`<div class="bkEmpty">${pendingOnly?'这个时间范围内没有待结算记录。':month?'本月暂无收支记录。':'还没有记录。在上方填写第一笔投入，奖金可以稍后补。'}</div>`;
    return actions+`<div class="bkList">
      <div class="bkHead"><span>日期 / 期号</span><span>备注</span><span>投入（元）</span><span>奖金（元）</span><span>净收益（元）</span><span>操作</span></div>
      ${list.map(r=>`<div class="bkRow">
        <div>${r.date}${r.issue?`<small>第 ${r.issue} 期</small>`:''}</div>
        <div>${esc(r.note)||'—'}</div>
        <div><small>投入</small>${cash(r.cost)}</div>
        <div><small>奖金</small>${r.paid===-1?'<em>待结算</em>':cash(r.paid)}</div>
        <div class="${r.paid<0?'':tone(r.paid-r.cost)}"><small>净收益</small>${r.paid===-1?'—':cash(r.paid-r.cost)}</div>
        <div class="tools"><button class="link" onclick="cashbook.edit('${r.uid}')">${r.paid===-1?'结算':'编辑'}</button>
        <button class="link bkDelete" onclick="cashbook.remove('${r.uid}')">删除</button></div>
      </div>`).join('')}</div>
      ${n>pageSize?`<div class="bkControls"><small>${offset+1}–${offset+list.length} / ${n} 笔</small>
        <div class="tools"><button class="btn" ${offset?'':'disabled'} onclick="cashbook.flip(-1)">上一页</button>
        <button class="btn" ${offset+list.length>=n?'disabled':''} onclick="cashbook.flip(1)">下一页</button></div></div>`:''}`;
  }

  function field(k,value){
    if(saving)return;
    draft[k]=value;editError='';$('bkHint').innerHTML=hint();
  }
  function clear(){
    if(saving)return;
    draft=empty();editError='';update();
  }
  function edit(uid){
    if(saving||loading)return;
    const r=rows.find(r=>r.uid===uid);
    if(!r)return;
    draft={...r,cost:(r.cost/100).toFixed(2),paid:r.paid<0?'':(r.paid/100).toFixed(2)};
    editError='';update();
    $('bkEntry').scrollIntoView({block:'nearest'});
    $(r.paid<0?'bk-paid':'bk-cost').focus({preventScroll:true});
  }
  async function write(row,remove=false){
    if(saving||loading)return;
    saving=true;editError='';update();
    document.querySelectorAll('#bkEntry input').forEach(el=>el.disabled=true);
    try{
      let saved,base=rows;
      if(!device){
        const res=await request(remove?'remove':'save',row);
        if(remove?!res.ok:!bookEntry(res.row))throw Error();
        saved=res.row;
      }else{
        base=localRows();
        const old=base.find(r=>r.uid===row.uid);
        if((old?.version??0)!==row.version)throw Error('409');
        saved={...row,version:row.version+1};
      }
      const next=base.filter(r=>r.uid!==row.uid);
      if(!remove)next.unshift(saved);
      if(device)localStorage.setItem(storage,JSON.stringify(next));
      rows=next;
      if(!remove||draft.uid===row.uid)draft=empty();
      if(!remove){
        if(month&&!row.date.startsWith(month))month=row.date.slice(0,7);
        if(row.paid>=0)pendingOnly=false;
        offset=0;
      }
      toast(remove?'已删除这笔记录':'已保存，收支汇总已更新');
    }catch(e){
      editError=e.message==='402'?'今日云端调用额度已用完，零点恢复。当前记录未保存。':
        e.message==='409'?'记录已变动，请刷新账本后重新编辑。':
        '未能确认保存结果，请刷新账本核对后再试。';
      toast(editError);
    }finally{saving=false;update()}
  }
  function save(){
    const cost=cents(draft.cost),paid=draft.paid.trim()===''?-1:cents(draft.paid);
    const row=bookEntry({...draft,cost,paid});
    if(!row){
      editError=!cost?'请输入大于 0 的投入金额，最多两位小数。':paid==null?'请输入有效的非负奖金，最多两位小数。':
        !/^(\d{7})?$/.test(draft.issue)?'期号请填 7 位数字或留空。':'请检查日期和备注。';
      $('bkHint').innerHTML=hint();return;
    }
    return write(row);
  }
  function remove(uid){
    const r=rows.find(r=>r.uid===uid);
    if(!r||saving||loading)return;
    if(confirm(`确定删除 ${r.date} 投入 ${cash(r.cost)} 元的记录吗？`))return write(r,true);
  }
  function csv(){
    const quote=v=>'"'+(/^[\s]*[=+\-@＝＋－＠]/.test(v)?"'":'')+v.replaceAll('"','""')+'"';
    const yuan=v=>(v/100).toFixed(2);
    download(filter().map(r=>[r.date,r.issue,yuan(r.cost),r.paid<0?'':yuan(r.paid),r.paid<0?'':yuan(r.paid-r.cost),
      r.paid<0?'待结算':'已结算',quote(r.note)]),'实际账本_'+(month||'全部月份')+(pendingOnly?'_待结算':''),
      ['日期','期号','实际投入(元)','到账奖金(元)','净收益(元)','状态','备注']);
  }

  // Optional transcription of the user's sheet, separate from real receipts.
  const labels='一二三四五六七八九';
  const seq=(first,cost,payouts,name)=>payouts.map((prize,i)=>[name(i+first),Array.isArray(cost)?cost[i]:cost,prize]);
  const templates=[
    ['常用玩法',[['直选',2,1800],['组六',2,300],['组三',2,600],['独胆',10,34],['双飞',10,160],['对飞',10,300],['豹子全包',20,1800],['一码定位',10,90],['二码定位',10,900]]],
    ['复式',seq(3,10,[334,141,72,42,25,17,12.3],n=>'复式'+labels[n-1]+'码')],
    ['直选复式',seq(3,[12,48,120,240,420,672,1008],Array(7).fill(1800),n=>labels[n-1]+'码复式直选')],
    ['跨度',seq(0,10,[900,166,93,70,62,60,62,70,93,166],n=>'跨度 '+n)],
    ['组六多码',[...seq(4,10,[375,150,75,43,27,18],n=>'组六'+labels[n-1]+'码'),['组六全包',10,12.5]]],
    ['组三多码',[...seq(2,10,[1500,500,250,150,100,72,54,42],n=>'组三'+(n===2?'两':labels[n-1])+'码'),['组三全包',10,33.3]]],
    ['和值',[...seq(0,10,[9000,3000,1500,900,600,428,320,250,200,163,142,130,123,120],n=>`和值 ${n} / ${27-n}`),
      ['和值 15（原图另列）',10,120],['和值大（14–27）',50,90],['和值小（0–13）',50,90],['和值单',50,90],['和值双',50,90]]],
    ['组六胆拖',seq(2,10,[1500,500,250,150,100,70,54,40],n=>'1码拖'+n+'码')],
    ['组三胆拖',seq(2,10,[750,500,370,300,250,200,185,160],n=>'1码拖'+n+'码')]
  ];
  const model={unit:'',prize:'',periods:'',quantity:'',hits:'',outlay:'',income:''};
  let byTotal=false,group=0,selection=-1;
  function estimate(m,total){
    let cost,paid,detail='';
    if(total){
      cost=cents(m.outlay);paid=cents(m.income);
      if(!cost||paid==null)return {error:'填写总投入和总奖金，未中奖请填 0。'};
    }else{
      const count=s=>/^\d{1,6}$/.test(s)?Number(s):null;
      const unit=cents(m.unit),prize=cents(m.prize),n=count(m.periods),q=count(m.quantity),h=count(m.hits);
      if(!unit||!n||!q||h==null||h>0&&prize==null||m.prize!==''&&prize==null)
        return {error:'请填入每份本金、每期份数、期数和中奖份数。中奖时还需填写每份奖金。'};
      if(h>n*q)return {error:'中奖份数不能超过总份数。'};
      cost=unit*n*q;paid=(prize||0)*h;
      if(!Number.isSafeInteger(cost)||!Number.isSafeInteger(paid))return {error:'合计金额过大，请缩小测算范围。'};
      detail=`投入 ${cash(unit)} × ${q} 份 × ${n} 期，奖金 ${cash(prize||0)} × ${h} 份。`;
    }
    return {cost,paid,net:paid-cost,detail};
  }
  function forecast(){
    const input=(key,label,number=false)=>`<label>${label}<input inputmode="${number?'numeric':'decimal'}" value="${esc(model[key])}"
      id="bk-${key}" placeholder="${number?'填整数':'填金额'}" oninput="cashbook.assume('${key}',this.value)" autocomplete="off"></label>`;
    return `<div class="bkPage"><div class="bkForecast">
      <section class="card"><div class="row adapt">${title('sum','填写假设')}
      <div class="tabs"><button class="${byTotal?'':'on'}" onclick="cashbook.mode(false)">按份数</button>
      <button class="${byTotal?'on':''}" onclick="cashbook.mode(true)">按总额</button></div></div>
      ${byTotal?'':`<div class="bkRef">${reference()}</div>`}
      <div class="bkInputs">${byTotal?input('outlay','总投入（元）')+input('income','总奖金（元）'):
        input('unit','每份本金（元）')+input('prize','每份中奖奖金（元）')+
        input('quantity','每期份数',true)+input('periods','期数',true)+input('hits','合计中奖份数',true)} </div>
      <div class="bkControls"><small>金额最多两位小数，未中奖填 0。</small><button class="btn" onclick="cashbook.reset()">清空测算</button></div>
      </section>
      <section class="card bkOutcome" id="bkEstimate" aria-live="polite"></section>
    </div><div class="note">仅按你填写的假设计算。实际开奖结果无法预知，测算结果不会写入账本。</div></div>`;
  }
  function reference(){
    const list=templates[group][1];
    return `<div class="row adapt"><b>图片参考表</b><small>可选，带入后可改</small></div>
    <div class="bkSelectors"><select aria-label="参考分类" onchange="cashbook.group(+this.value)">${opts(templates.map(([k],i)=>[i,k]),group)}</select>
    <select aria-label="参考玩法" onchange="cashbook.template(+this.value)">${opts([[-1,'手动输入'],...list.map(([label],i)=>[i,label])],selection)}</select></div>
    <small>按你提供的图片录入，金额仅作参考。${group===6?'原表有两条和值 15，按原行分开列出。':''}</small>`;
  }
  function calculate(){
    const {error,cost,paid,net,detail}=estimate(model,byTotal);
    const bar=(name,n,cls)=>`<div class="bkMeter"><div class="row"><span>${name}</span><b>${cash(n)} 元</b></div>
      <div><i class="${cls}" style="width:${100*n/Math.max(cost,paid)}%"></i></div></div>`;
    $('bkEstimate').innerHTML=`${title('bars','测算结果')}<div class="bkTotal"><small>情景净收益（元）</small>
      <strong class="${tone(net)}">${error?'—':cash(net)}</strong><span>收益率　${error?'—':rate(net,cost)}</span></div>`+
      (error?`<p class="note">${error}</p>`:
        bar('总投入',cost,'bkSpent')+bar('总奖金',paid,'bkEarned')+
        `<p class="note">${detail}净收益 = ${cash(paid)} − ${cash(cost)} = ${cash(net)} 元。</p>
        <p class="bkRisk">如果没有奖金，亏损为 ${cash(cost)} 元。</p>`);
  }
  function assume(k,value){
    model[k]=value;
    if((k==='unit'||k==='prize')&&selection!==-1){
      selection=-1;document.querySelector('.bkRef').innerHTML=reference();
    }
    calculate();
  }
  function template(i){
    selection=i;
    const row=templates[group][1][i];
    model.unit=row?String(row[1]):'';
    model.prize=row?String(row[2]):'';
    $('bk-unit').value=model.unit;$('bk-prize').value=model.prize;
    calculate();
  }
  return {view,forecast,calculate,tabs,mount,field,edit,clear,save,remove,csv,assume,template,
    local:()=>Boolean(bookApi)&&device,
    switchBook(){
      if(saving||loading||!bookApi)return;
      if((draft.cost||draft.paid||draft.issue||draft.note)&&!confirm('尚未保存的输入将被清空。切换账本吗？'))return;
      device=!device;rows=[];draft=empty();offset=0;month='';pendingOnly=false;loaded=false;editError='';
      window.history.replaceState(null,'',device?'#localbook':'#accounts');
      mount();
    },
    period(value){month=value;pendingOnly=false;offset=0;update()},
    pending(){pendingOnly=!pendingOnly;offset=0;update()},
    flip(dir){offset=Math.max(0,offset+dir*pageSize);update()},
    mode(total){byTotal=total;render()},
    reset(){for(const k of Object.keys(model))model[k]='';group=0;selection=-1;render()},
    group(i){if(selection!==-1)template(-1);group=i;document.querySelector('.bkRef').innerHTML=reference()},
    stats,cents,estimate,templates};
})();
