const record=document.getElementById('record'), status=document.getElementById('status');
const send=action=>chrome.runtime.sendMessage({to:'worker',action});
async function refresh(){
  const tabs=await chrome.tabCapture.getCapturedTabs();
  const active=tabs.some(x=>['active','pending'].includes(x.status));
  record.textContent=active?'녹화 끝내고 버그 쓰기':'현재 탭 녹화 시작';
  record.disabled=false;
  record.onclick=async()=>{
    record.disabled=true;
    try{
      const r=await send(active?'stop':'start');if(!r?.ok)throw new Error(r?.error);
      window.close();
    }catch(e){status.textContent=e.message;await refresh();}
  };
}
document.getElementById('editor').onclick=async()=>{try{await send('editor');window.close();}catch(e){status.textContent=e.message;}};
refresh().catch(e=>{status.textContent=e.message;});
