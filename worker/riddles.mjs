async function fetchPuzzles(){
  const url='https://www.cpzj.com/3d/thzm/zimi.html';
  const reply=await fetch(url,{redirect:'error',headers:{'User-Agent':'Mozilla/5.0',Accept:'text/html'},signal:AbortSignal.timeout(10000)});
  if(!reply.ok)throw Error('Riddle list unavailable');
  const html=await reply.text(),rows=[];
  // Skip the trial-machine cell. Never parse recommendations as results.
  const pattern=/<tr>\s*<td>(20\d{5})<\/td>\s*<td class=['"]td_th['"]>([^<>]{4,90})<\/td>\s*<td>[^<>]*<\/td>\s*<td>(\d{3}|)<\/td>/gi;
  for(const [,issue,text,result] of html.matchAll(pattern)){
    if(/^[\u3400-\u9fff0-9，。！？、；：,.!?·\s“”‘’《》]+$/.test(text))rows.push([issue,text.trim(),result]);
  }
  if(!rows.length)throw Error('No riddles');
  return rows.slice(0,35);
}
