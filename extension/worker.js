import { safePage } from './jira.js';
import { networkSnapshot } from './network.js';
let opening;
let starting = false;
const recorderContexts = () => chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']});
async function ensureRecorder() {
  if ((await recorderContexts()).length) return;
  opening ??= chrome.offscreen.createDocument({
    url:'recorder.html',reasons:['USER_MEDIA','BLOBS'],
    justification:'Record the explicitly selected tab and save its clip locally.'
  }).finally(()=>{opening=undefined;});
  await opening;
}
const editor = () => chrome.tabs.create({url:chrome.runtime.getURL('report.html')});
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if (m?.to!=='worker' || s.id !== chrome.runtime.id || !s.url?.startsWith(chrome.runtime.getURL(''))) return;
  (async()=>{
    if(m.action==='status'){
      if(!(await recorderContexts()).length)return {recording:false};
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'status'});
      if(!r?.ok)throw new Error(r?.error??'녹화 상태를 확인하지 못했어요.');
      return {recording:r.recording};
    }
    if(m.action==='editor') { await editor(); return; }
    if(m.action==='recordState'){
      if(s.url!==chrome.runtime.getURL('recorder.html'))throw new Error('잘못된 녹화 상태 요청이에요.');
      if(m.error)await chrome.storage.session.set({lastCaptureError:m.error});
      else await chrome.storage.session.remove('lastCaptureError');
      await chrome.action.setBadgeText({text:m.recording?'REC':''});
      if(m.recording)await chrome.action.setBadgeBackgroundColor({color:'#b91c43'});
      return;
    }
    if(m.action==='stop') {
      await ensureRecorder();
      let network=null, networkUnavailable=false;
      if(m.withNetwork===true){
        try{
          const rec=await chrome.runtime.sendMessage({to:'recorder',action:'status'});
          const [active]=await chrome.tabs.query({active:true,currentWindow:true});
          if(!rec?.recording || active?.id!==rec.tabId || safePage(active.url??'')!==rec.page)throw new Error();
          const results=await chrome.scripting.executeScript({target:{tabId:active.id},func:networkSnapshot,args:[rec.started]});
          network=results[0]?.result??null;
          if(!network)throw new Error();
        }catch{networkUnavailable=true;}
      }
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'stop',network,networkUnavailable});
      if(!r?.ok) throw new Error(r?.error??'녹화를 종료하지 못했어요.');
      await editor(); return;
    }
    if(m.action!=='start')throw new Error('지원하지 않는 요청이에요.');
    if(starting)throw new Error('녹화를 준비하고 있어요.');
    starting=true;
    try{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!tab?.id||!safePage(tab.url??''))throw new Error('일반 웹 페이지에서 확장을 눌러 주세요.');
      const streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:tab.id});
      await ensureRecorder();
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'start',streamId,tabId:tab.id,page:safePage(tab.url)});
      if(!r?.ok)throw new Error(r?.error??'녹화를 시작하지 못했어요.');
    } finally {starting=false;}
  })().then(data=>reply({ok:true,...data}),e=>reply({ok:false,error:e.message}));
  return true;
});
