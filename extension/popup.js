import {launcherOrigin, launcherOrigins, launcherPattern} from './launcher-sites.js';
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

async function initLauncher(){
  const checkbox=document.getElementById('launcher'), hint=document.getElementById('launcherStatus');
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const origin=launcherOrigin(tab?.url);
  if(!origin||!tab?.id){hint.textContent='일반 웹 페이지에서 사이트별로 켤 수 있어요.';return;}
  const pattern=launcherPattern(origin);
  const {launcherSites}=await chrome.storage.local.get('launcherSites');
  checkbox.checked=launcherOrigins(launcherSites).includes(origin)&&await chrome.permissions.contains({origins:[pattern]});
  checkbox.disabled=false;
  checkbox.onchange=async()=>{
    const enabled=checkbox.checked;
    checkbox.disabled=true;
    try {
      // Request only the selected site and only from this user gesture.
      if(enabled&&!await chrome.permissions.contains({origins:[pattern]})){
        const q=new URLSearchParams({origin,tab:String(tab.id)});
        await chrome.tabs.create({url:chrome.runtime.getURL('launcher-setup.html#'+q)});
        window.close();return;
      }
      const r=await send('launcherSet',{tabId:tab.id,origin,enabled});
      if(!r?.ok)throw new Error(r?.error??'설정을 저장하지 못했어요.');
      hint.textContent=enabled?'오른쪽 아래에 제보 버튼을 표시해요.':'이 사이트의 제보 버튼을 숨겼어요.';
    }catch(e){checkbox.checked=!enabled;hint.textContent=e.message;}
    finally{checkbox.disabled=false;}
  };
}
initLauncher().catch(()=>{document.getElementById('launcherStatus').textContent='사이트 설정을 확인하지 못했어요.';});

document.getElementById('shot').onclick=async()=>{
  const button=document.getElementById('shot');
  button.disabled=true;
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const r=await send('screenshot',{tabId:tab?.id});
    if(!r?.ok)throw new Error(r?.error??'스크린샷을 찍지 못했어요.');
    window.close();
  }catch(e){status.textContent=e.message;button.disabled=false;}
};
