// Only request fixed public list pages and dated article paths from this column.
const columnURL='https://www.cai8.cn/3d/zmthds/';
async function columnHTML(path){
  const result=await fetch(columnURL+path,{redirect:'error',headers:{Accept:'text/html','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(6500)});
  if(!result.ok)throw Error('Column unavailable');
  return result.text();
}
function columnTitle(text){
  return text?.replace(/\s+/g,' ').trim().match(/^(?:福彩)?3D\s*((?:20)?\d{2})年?(\d{3})期\s*[\[【]邯郸道[\]】]\s*太湖解释\s*([^<>&]{0,80})$/i);
}
async function handanArticles(){
  // The author can be on page 2 or later, even on the publication date.
  for(let n=1;n<=4;n++){
    let html;
    try{html=await columnHTML(n===1?'':'list_6_'+n+'.html')}catch{continue}
    for(const row of html.matchAll(/<h1\b[^>]*>\s*<a\b[^>]*\bhref="https:\/\/www\.cai8\.cn\/3d\/zmthds\/(\d{8}_\d{1,12}\.html)"[^>]*>([^<]+)<\/a>\s*<span>(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)<\/span>/gi)){
      const [,file,headline,published]=row;
      const match=columnTitle(headline);
      if(!match||!file.startsWith(published.slice(0,10).replace(/-/g,'')))continue;
      const issue=match[1].padStart(4,'20')+match[2];
      if(!issue.startsWith(published.slice(0,4))||!Number.isFinite(Date.parse(published.replace(' ','T')+'+08:00')))continue;
      // Never construct an article number from a draw or a date. Verify the original.
      const detail=await columnHTML(file);
      const title=columnTitle(detail.match(/<h1\b[^>]*>([^<]+)<\/h1>/i)?.[1]);
      if(!title||title[0]!==match[0]||!detail.includes(published))throw Error('Article mismatch');
      return {issue,published,file,title:match[3].trim()||'太湖解释'};
    }
  }
  throw Error('No verified article');
}
