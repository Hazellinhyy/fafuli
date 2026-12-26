// Amounts are integer fen throughout storage, multiplication and summation.
function cents(s){
  if(typeof s!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(s.trim()))return null;
  const [whole,part='']=s.trim().split('.');
  const n=Number(whole)*100+Number(part.padEnd(2,'0'));
  return n<=1e10?n:null;
}
function expenseCost({unit,quantity,multiple,periods}){
  const counts=[quantity,multiple,periods];
  if(!Number.isSafeInteger(unit)||unit<=0||!counts.every(n=>Number.isInteger(n)&&n>0&&n<=999999))return null;
  const total=unit*quantity*multiple*periods;
  return total<=1e10?total:null;
}
function bookEntry(input){
  if(typeof input?.uid!=='string'||!/^[a-f0-9-]{36}$/.test(input.uid))return null;
  const {uid,version,date,issue,cost,note,calc}=input;
  if(!Number.isSafeInteger(version)||version<0||version>1e8)return null;
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
    new Date(date).toISOString().slice(0,10)!==date)return null;
  if(typeof issue!=='string'||!/^(\d{7})?$/.test(issue)||typeof note!=='string'||note.length>80)return null;
  if(!Number.isSafeInteger(cost)||cost<=0||cost>1e10)return null;
  const row={uid,version,date,issue,cost,note:note.trim()};
  // Old entries contain an amount only. Keep them editable as direct totals.
  if(calc!=null){
    if(expenseCost(calc)!==cost||typeof calc.play!=='string'||calc.play.length>40)return null;
    const {unit,quantity,multiple,periods,play}=calc;
    row.calc={unit,quantity,multiple,periods,play};
  }
  return row;
}
