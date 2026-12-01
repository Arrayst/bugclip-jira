const record=document.getElementById('record'), status=document.getElementById('status');
const send=(action,data={})=>chrome.runtime.sendMessage({to:'worker',action,...data});
async function refresh(){
  const state=await send('status');
  if(!state?.ok)throw new Error(state?.error??'녹화 상태를 확인하지 못했어요.');
  const active=state.recording;
  document.getElementById('networkRow').hidden=!active;
  record.textContent=active?'녹화 끝내고 버그 쓰기':'현재 탭 녹화 시작';
  record.disabled=false;
  record.onclick=async()=>{
    record.disabled=true;
    try{
      const r=await send(active?'stop':'start',{withNetwork:active&&document.getElementById('network').checked});if(!r?.ok)throw new Error(r?.error);
      window.close();
    }catch(e){status.textContent=e.message;await refresh();}
  };
}
document.getElementById('editor').onclick=async()=>{try{await send('editor');window.close();}catch(e){status.textContent=e.message;}};
refresh().catch(e=>{status.textContent=e.message;});
