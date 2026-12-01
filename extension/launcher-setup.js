import {launcherPattern} from './launcher-sites.js';
const query=new URLSearchParams(location.hash.slice(1));
const origin=query.get('origin'),tabId=Number(query.get('tab'));
const pattern=launcherPattern(origin);
const button=document.getElementById('allow'),result=document.getElementById('result');
document.getElementById('siteLabel').textContent=pattern?origin:'유효한 사이트가 아니에요.';
if(pattern&&Number.isInteger(tabId)){
  button.disabled=false;
  button.onclick=async()=>{
    button.disabled=true;
    try{
      if(!await chrome.permissions.request({origins:[pattern]}))throw new Error('이 사이트 권한이 허용되지 않았어요.');
      const r=await chrome.runtime.sendMessage({to:'worker',action:'launcherSet',tabId,origin,enabled:true});
      if(!r?.ok)throw new Error(r?.error??'사이트 설정을 완료하지 못했어요.');
      result.textContent='켰어요. 원래 탭으로 돌아가면 오른쪽 아래 버튼을 사용할 수 있어요.';
    }catch(e){result.textContent=e.message;button.disabled=false;}
  };
}
