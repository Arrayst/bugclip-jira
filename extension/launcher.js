(() => {
  if (globalThis.__bugclipLauncher) return;
  globalThis.__bugclipLauncher = true;
  let host;
  const send = action => chrome.runtime.sendMessage({to:'worker', action});
  async function refresh() {
    try {
      const {enabled}=await send('launcherAllowed') ?? {};
      if (!enabled) {host?.remove(); host=undefined; return;}
      if (host?.isConnected) return;
      host=document.createElement('bugclip-launcher');
      host.style.cssText='all:initial!important;position:fixed!important;inset:auto 16px 16px auto!important;z-index:2147483647!important;display:block!important';
      const shadow=host.attachShadow({mode:'closed'});
      const button=document.createElement('button');
      button.type='button';
      button.textContent='버그 제보';
      button.style.cssText='font:600 13px system-ui,sans-serif;color:#fff;background:#2346a3;border:1px solid #fff;border-radius:999px;padding:9px 14px;cursor:pointer;box-shadow:0 2px 10px #0004';
      button.addEventListener('click',async event=>{
        if(!event.isTrusted || button.disabled)return;
        button.disabled=true;
        try {
          const result=await send('launcherOpen');
          if(!result?.ok)throw new Error();
        } catch {
          button.textContent='다시 시도';
          setTimeout(()=>{button.textContent='버그 제보';},1800);
        } finally {button.disabled=false;}
      });
      shadow.append(button);
      document.documentElement.append(host);
    } catch {host?.remove(); host=undefined;}
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes.launcherSites) void refresh();
  });
  void refresh();
})();
