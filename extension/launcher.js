(() => {
  if (globalThis.__bugclipLauncher) return;
  globalThis.__bugclipLauncher = true;
  let host, abortPick, timer;
  const send = (action, data={}) => chrome.runtime.sendMessage({to:'worker', action,...data});
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(s.id!==chrome.runtime.id||m?.to!=='launcher')return;
    if(m.action==='hideForScreenshot'&&host){
      host.style.setProperty('visibility','hidden','important');
      clearTimeout(timer);
      timer=setTimeout(()=>host?.style.removeProperty('visibility'),2500);
      requestAnimationFrame(()=>requestAnimationFrame(()=>reply(true)));
      return true;
    }
    if(m.action==='restoreAfterScreenshot'){clearTimeout(timer);host?.style.removeProperty('visibility');reply(true);}
  });
  async function refresh() {
    try {
      const {enabled}=await send('launcherAllowed') ?? {};
      if (!enabled) {abortPick?.abort();host?.remove();host=undefined;return;}
      if (host?.isConnected) return;
      host=document.createElement('bugclip-launcher');
      host.style.cssText='all:initial!important;position:fixed!important;inset:auto 16px 16px auto!important;z-index:2147483647!important;display:block!important';
      const shadow=host.attachShadow({mode:'closed'});
      const make=(label,action,parent=shadow)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=label;
        b.style.cssText='font:600 13px system-ui,sans-serif;color:#fff;background:#2346a3;border:1px solid #fff;border-radius:999px;padding:9px 14px;cursor:pointer;box-shadow:0 2px 10px #0004;margin:2px';
        b.addEventListener('click',async e=>{
          if(!e.isTrusted||b.disabled)return;
          b.disabled=true;
          try{await action();}catch{b.textContent='다시 시도';setTimeout(()=>{b.textContent=label;},1800);}
          finally{b.disabled=false;}
        });
        parent.append(b);return b;
      };
      const menu=document.createElement('div');menu.hidden=true;
      const hint=document.createElement('span');hint.style.cssText='font:600 12px system-ui;color:#fff;background:#17213b;padding:8px;border-radius:6px;display:block';
      const normal=()=>{abortPick?.abort();hint.textContent='스크린샷: Alt/Option + Shift + U';};
      normal();
      const open=async(action,data)=>{
        if(!(await send(action,data))?.ok)throw new Error();
        menu.hidden=true;
      };
      make('한 줄 제보',()=>open('launcherOpen'),menu);
      make('요소 찍기',()=>{
        abortPick?.abort();abortPick=new AbortController();
        const {signal}=abortPick;
        hint.textContent='문제 요소를 한 번 클릭하세요. Esc 취소';
        window.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Escape')normal();},{capture:true,signal});
        window.addEventListener('click',async e=>{
          if(!e.isTrusted||e.composedPath().includes(host)||!(e.target instanceof Element))return;
          e.preventDefault();e.stopImmediatePropagation();
          const target=e.target.closest('button,a,input,textarea,select,[role]')??e.target;
          const r=target.getBoundingClientRect();
          const element={tag:target.localName,role:target.getAttribute('role'),bounds:[r.x,r.y,r.width,r.height].map(Math.round)};
          normal();
          try{await open('launcherPick',{element});}catch{hint.textContent='요소를 열지 못했어요. 다시 시도해 주세요.';}
        },{capture:true,signal});
      },menu);
      menu.append(hint);
      shadow.append(menu);
      make('버그 제보',()=>{menu.hidden=!menu.hidden;normal();});
      document.documentElement.append(host);
    } catch {host?.remove();host=undefined;}
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.launcherSites) void refresh();
  });
  void refresh();
})();
