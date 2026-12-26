// Local, versioned rules from the supplied table. Amounts and payouts are integer fen.
// Use the two listed amounts, never a rounded display multiple, for settlement.
const bookRules=(()=>{
  const plays=new Map(),groups=new Map();
  const names='零一二三四五六七八九';
  const distinct=s=>new Set(s).size;
  const ordered=s=>[...s].sort().join('');
  const contains=(s,d)=>[...d].every(n=>s.includes(n));
  const yuan=n=>(n/100).toFixed(2);
  const day=(now=new Date())=>[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const next=([issue,date])=>date.endsWith('12-31')?String(+issue.slice(0,4)+1)+'001':String(+issue+1);
  const posName=s=>[...s].map(k=>'百十个'[k]+'位').join('、');
  function add(group,id,name,cost,prize,size,hint,match,options={}){
    const play={id,name,unit:cost*100,award:Math.round(prize*100),size,hint,match,...options};
    plays.set(id,play);
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(play);
  }
  const main='常用玩法';
  add(main,'direct','直选',2,1800,3,'按百、十、个位填写，顺序须完全相同。',(w,p)=>w===p);
  add(main,'g6','组六',2,300,3,'填 3 个不同数字，顺序不限。',(w,p)=>ordered(w)===ordered(p),{unique:true});
  add(main,'g3','组三',2,600,3,'填 3 位，其中两位相同。重复的数字须一致，顺序不限。',(w,p)=>ordered(w)===ordered(p),{pair:true});
  add(main,'single','独胆',10,34,1,'所填数字出现在任一位置。',(w,p)=>w.includes(p));
  add(main,'both','双飞',10,160,2,'两个不同数字均须出现，顺序不限。',contains,{unique:true});
  add(main,'pair','对飞',10,300,1,'同一个指定数字出现至少两次，含豹子。',(w,p)=>[...w].filter(n=>n===p).length>=2);
  add(main,'triple','豹子全包',20,1800,0,'三位相同即中。',w=>distinct(w)===1);
  for(const [n,positions] of [[1,['0','1','2']],[2,['01','02','12']]]){
    add(main,'pos'+n,names[n]+'码定位',10,n===1?90:900,n,'按选定位置的先后顺序填写。',(w,p,pos)=>[...pos].map(k=>w[k]).join('')===p,{positions});
  }
  for(let n=3;n<=9;n++){
    add('复式','multi'+n,'复式'+names[n]+'码',10,[334,141,72,42,25,17,12.3][n-3],n,
      '填 '+n+' 个不同数字，三位都在所选范围内即中，含对子和豹子。',(w,p)=>contains(p,w),{unique:true});
    add('直选复式','perm'+n,names[n]+'码复式直选',[12,48,120,240,420,672,1008][n-3],1800,n,
      '填 '+n+' 个不同数字，开奖三位须互不相同且都在所选范围内。',(w,p)=>distinct(w)===3&&contains(p,w),{unique:true});
  }
  [900,166,93,70,62,60,62,70,93,166].forEach((v,n)=>add('跨度','span'+n,'跨度 '+n,10,v,0,
    '最大数字减最小数字等于 '+n+'。',w=>Math.max(...w)-Math.min(...w)===n));
  for(const [k,count,start,list] of [['组六',3,4,[375,150,75,43,27,18,12.5]],['组三',2,2,[1500,500,250,150,100,72,54,42,33.3]]]){
    list.forEach((v,i)=>{
      const n=start+i,all=n===10;
      add(k+'多码','group'+count+'-'+n,k+(all?'全包':(n===2?'两':names[n])+'码'),10,v,all?0:n,
        (all?'':'填 '+n+' 个不同数字，开奖号全部在所选范围内。')+(count===3?'三位须互不相同。':'仅中两位相同的号码，豹子不中。'),
        (w,p)=>distinct(w)===count&&(all||contains(p,w)),{unique:true});
    });
  }
  const sum=w=>[...w].reduce((a,b)=>a+Number(b),0);
  const awards=[9000,3000,1500,900,600,428,320,250,200,163,142,130,123,120];
  for(let n=0;n<=27;n++){
    add('和值','sum'+n,'和值 '+n,10,awards[Math.min(n,27-n)],0,
      '三位数字之和等于 '+n+'。',w=>sum(w)===n);
  }
  for(const [id,name,hit] of [['large','大（14–27）',s=>s>=14],['small','小（0–13）',s=>s<14],['odd','单',s=>s%2===1],['even','双',s=>s%2===0]]){
    add('和值','sum-'+id,'和值'+name,50,90,0,'按三位数字之和判断。',w=>hit(sum(w)));
  }
  for(const [k,count,list] of [['组六',3,[1500,500,250,150,100,70,54,40]],['组三',2,[750,500,370,300,250,200,185,160]]]){
    list.forEach((v,i)=>{
      const n=i+2;
      add(k+'胆拖','drag'+count+'-'+n,k+' 1码拖'+n+'码',10,v,n+1,
        '首位填胆码，其后填 '+n+' 个拖码，不能重复。开奖须含胆码，其余数字在所选范围内且符合'+k+'。',
        (w,p)=>distinct(w)===count&&w.includes(p[0])&&contains(p,w),{unique:true,drag:true});
    });
  }
  function details(play,pick,pos){
    if(!play.size)return '';
    if(play.positions)return posName(pos)+' '+pick;
    if(play.drag)return '胆 '+pick[0]+' · 拖 '+pick.slice(1);
    return pick;
  }
  function validPick(play,pick,pos){
    return typeof pick==='string'&&pick.length===play.size&&/^[0-9]*$/.test(pick)&&
      (!play.unique||distinct(pick)===play.size)&&(!play.pair||distinct(pick)===2)&&
      (play.positions?play.positions.includes(pos):pos==='');
  }
  function prepare(draft){
    const rule=plays.get(draft.id);
    if(!rule)return {error:'请选择玩法。'};
    const quantity=/^\d{1,6}$/.test(draft.quantity)?Number(draft.quantity):0;
    if(!quantity)return {error:'份数请填写大于 0 的整数。'};
    const cost=rule.unit*quantity,note=rule.name+' '+yuan(cost)+' 元';
    const pick=rule.size?String(draft.pick).replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296)).replace(/[\s,，、+]/g,''):'';
    const position=rule.positions?draft.position:'';
    if(!validPick(rule,pick,position))return {cost,note,error:'请核对号码。'+rule.hint};
    return {cost,note,ticket:{rules:1,id:rule.id,pick,position,quantity}};
  }
  // If results are late, bind a new entry to the first draw after the last due
  // drawing day. The delayed result itself must never settle this entry.
  function afterIssue(history,cutoff){
    if(!history.length||history[0][1]<cutoff)return '';
    const i=history.findIndex(r=>r[1]<=cutoff);
    if(i===0)return next(history[0]);
    return i>0?history[i-1][0]:'';
  }
  function valid(r){
    if(!r||typeof r.uid!=='string'||!/^[a-f0-9-]{36}$/.test(r.uid)||!Number.isSafeInteger(r.version)||r.version<0||
      typeof r.issue!=='string'||!/^(\d{7})?$/.test(r.issue)||typeof r.date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(r.date)||
      !Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date||
      !Number.isSafeInteger(r.cost)||r.cost<=0||r.cost>1e10||typeof r.note!=='string'||r.note.length>80)return false;
    if(r.ticket===undefined)return true; // Expense-only records from earlier releases.
    const t=r.ticket,rule=plays.get(t?.id);
    const bound=r.after===undefined?!!r.issue:!r.issue&&typeof r.after==='string'&&/^20\d\d-\d\d-\d\d$/.test(r.after);
    return !!(bound&&rule&&t.rules===1&&Number.isInteger(t.quantity)&&t.quantity>0&&t.quantity<=999999&&
      r.cost===rule.unit*t.quantity&&validPick(rule,t.pick,t.position));
  }
  function settle(row,win){
    if(!row.ticket){
      const paid=Number.isSafeInteger(row.paid)&&row.paid>=0&&row.paid<=1e10?row.paid:null;
      return {paid,label:paid===null?'旧账缺少选号':'原记录奖金'};
    }
    if(typeof win!=='string'||!/^\d{3}$/.test(win))return {paid:null,label:'待开奖'};
    const t=row.ticket,rule=plays.get(t.id);
    const hit=rule.match(win,t.pick,t.position);
    return {paid:hit?rule.award*t.quantity:0,label:hit?'已中奖':'未中奖'};
  }
  function statement(rows,win){
    let cost=0,paid=0,pending=0;
    const totals=new Map();
    const lines=rows.map(row=>{
      const result=settle(row,win),name=plays.get(row.ticket?.id)?.name||'旧账';
      totals.set(name,(totals.get(name)||0)+row.cost);
      cost+=row.cost;
      if(result.paid===null)pending++;
      else paid+=result.paid;
      return {row,...result,net:result.paid===null?null:result.paid-row.cost};
    });
    return {cost,paid:pending?null:paid,net:pending?null:paid-cost,pending,totals,lines};
  }
  return {day,next,afterIssue,plays,groups,prepare,details,posName,valid,settle,statement,yuan};
})();
