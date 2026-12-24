import React, {useState, useEffect, useRef} from 'react';
import {useAuth} from 'talizen/auth';
import {mark,scriptURL,bodyHtml} from '../components/layout';

export default function Index(){
  const {user,loading,login,logout}=useAuth();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [allowed,setAllowed]=useState(false);
  const mounted=useRef(false);
  async function leave(){
    try{await logout(); window.location.replace('/login')}
    catch{setError('暂时无法退出，请稍后重试。')}
  }
  useEffect(()=>{
    if(!user||loading)return;
    let active=true;
    fetch('/func/results.status',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',credentials:'same-origin'}).then(async r=>{
      if(!active)return;
      if(r.ok&&typeof (await r.json()).latest==='string'){setAllowed(true);return}
      setError(r.status===401?'当前账号没有访问权限。':'数据服务暂时不可用，请稍后重试。');
    }).catch(()=>{if(active)setError('网络连接异常，请稍后重试。')});
    return ()=>{active=false};
  },[user?.id,loading]);
  useEffect(()=>{
    if(!allowed||!user||mounted.current)return;
    mounted.current=true;
    const tag=document.createElement('script');
    tag.src=scriptURL;
    tag.onerror=()=>setError('数据面板加载失败，请刷新页面。');
    document.body.appendChild(tag);
  },[allowed,user?.id]);
  async function enter(e){
    e.preventDefault();
    if(busy)return;
    setError('');setBusy(true);
    const fields=new FormData(e.currentTarget);
    try{await login(String(fields.get('username')).trim(),String(fields.get('password')))}
    catch{setError('登录失败，请检查用户名、密码和网络连接。')}
    finally{setBusy(false)}
  }
  if(user&&allowed)return <>
    {error&&<p role="alert">{error}</p>}
    <div onSubmit={e=>{e.preventDefault();leave()}} dangerouslySetInnerHTML={{__html:bodyHtml}}/>
  </>;
  return <div className="shujiLogin"><main>
    <header dangerouslySetInnerHTML={{__html:mark}}/>
    {user?<div className="p-8"><p role="status">{error||'正在核对登录状态…'}</p>
      {error&&<button onClick={leave}>退出登录</button>}</div>:
      <form method="post" action="/login" onSubmit={enter}>
        <h1>登录研究室</h1>
        <label htmlFor="username">用户名</label>
        <input id="username" name="username" autoComplete="username" required maxLength={80} />
        <label htmlFor="password">密码</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128}/>
        <p role="alert">{error}</p>
        <button type="submit" disabled={loading||busy}>{loading?'正在加载…':busy?'登录中…':'登录'}</button>
        <p>每日 21:30 自动同步开奖 · 北京时间</p>
      </form>}
  </main></div>;
}
