import { safePage } from './jira.js';
let opening;
let starting = false;
async function ensureRecorder() {
  if ((await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})).length) return;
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
    if(m.action==='editor') { await editor(); return; }
    if(m.action==='badge'){
      await chrome.action.setBadgeText({text:m.recording?'REC':''});
      if(m.recording)await chrome.action.setBadgeBackgroundColor({color:'#b91c43'});
      return;
    }
    if(m.action==='stop') {
      await ensureRecorder();
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'stop'});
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
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'start',streamId,page:safePage(tab.url)});
      if(!r?.ok)throw new Error(r?.error??'녹화를 시작하지 못했어요.');
    } finally {starting=false;}
  })().then(()=>reply({ok:true}),e=>reply({ok:false,error:e.message}));
  return true;
});
