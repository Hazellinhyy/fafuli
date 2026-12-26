// Shared by the owner-only Creght function and the browser.
// All amounts are integer fen. A blank payout stays pending until settlement.
function bookEntry(input){
  if(typeof input?.uid!=='string'||!/^[a-f0-9-]{36}$/.test(input.uid))return null;
  const {uid,version,date,issue,cost,paid,note}=input;
  if(!Number.isSafeInteger(version)||version<0||version>1e8)return null;
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||
    new Date(date).toISOString().slice(0,10)!==date)return null;
  if(typeof issue!=='string'||!/^(\d{7})?$/.test(issue)||typeof note!=='string'||note.length>80)return null;
  if(!Number.isSafeInteger(cost)||cost<=0||cost>1e10||!Number.isSafeInteger(paid)||paid< -1||paid>1e10)return null;
  return {uid,version,date,issue,cost,paid,note:note.trim()};
}
