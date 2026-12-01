import { safePage } from './jira.js';
import { networkSnapshot } from './network.js';
import { launcherOrigin, launcherOrigins, launcherPattern } from './launcher-sites.js';
const LAUNCHER='bugclip-site-launcher';
let launcherQueue=Promise.resolve();
const queueLauncher=fn=>{
  const pending=launcherQueue.then(fn);
  launcherQueue=pending.catch(()=>{});
  return pending;
};
async function applyLaunchers(origins) {
  const hosts=[...new Set(origins.map(launcherPattern))];
  const matches=(await Promise.all(hosts.map(async pattern=>
    await chrome.permissions.contains({origins:[pattern]})?pattern:''))).filter(Boolean);
  const [existing]=await chrome.scripting.getRegisteredContentScripts({ids:[LAUNCHER]});
  if(!matches.length){
    if(existing)await chrome.scripting.unregisterContentScripts({ids:[LAUNCHER]});
    return;
  }
  const spec={id:LAUNCHER,matches,js:['launcher.js'],runAt:'document_idle',persistAcrossSessions:true};
  if(existing)await chrome.scripting.updateContentScripts([spec]);
  else await chrome.scripting.registerContentScripts([spec]);
}
async function allowedLauncher(origin) {
  if(!origin)return false;
  const {launcherSites}=await chrome.storage.local.get('launcherSites');
  return launcherOrigins(launcherSites).includes(origin)
    && await chrome.permissions.contains({origins:[launcherPattern(origin)]});
}
function reconcileLaunchers(){
  void queueLauncher(async()=>{
    const {launcherSites}=await chrome.storage.local.get('launcherSites');
    await applyLaunchers(launcherOrigins(launcherSites));
  }).catch(()=>{});
}
chrome.runtime.onInstalled.addListener(reconcileLaunchers);
chrome.runtime.onStartup.addListener(reconcileLaunchers);
chrome.permissions.onRemoved.addListener(reconcileLaunchers);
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
  if (m?.to!=='worker' || s.id !== chrome.runtime.id) return;
  if(m.action==='launcherAllowed'||m.action==='launcherOpen'){
    if(s.frameId!==0||!Number.isInteger(s.tab?.id))return;
    (async()=>{
      const origin=launcherOrigin(s.url);
      const tab=await chrome.tabs.get(s.tab.id);
      const enabled=(m.action==='launcherAllowed'||tab.active)&&launcherOrigin(tab.url)===origin&&await allowedLauncher(origin);
      if(m.action==='launcherOpen'){
        if(!enabled)throw new Error('이 사이트에서는 제보 버튼을 사용할 수 없어요.');
        await chrome.tabs.create({url:chrome.runtime.getURL('report.html'),windowId:tab.windowId,index:tab.index+1});
      }
      return {enabled};
    })().then(data=>reply({ok:true,...data}),()=>reply({ok:false}));
    return true;
  }
  if(!s.url?.startsWith(chrome.runtime.getURL('')))return;
  (async()=>{
    if(m.action==='status'){
      if(!(await recorderContexts()).length)return {recording:false};
      const r=await chrome.runtime.sendMessage({to:'recorder',action:'status'});
      if(!r?.ok)throw new Error(r?.error??'녹화 상태를 확인하지 못했어요.');
      return {recording:r.recording};
    }
    if(m.action==='launcherSet'){
      if(s.url!==chrome.runtime.getURL('popup.html')||typeof m.enabled!=='boolean')throw new Error('잘못된 설정 요청이에요.');
      await queueLauncher(async()=>{
        const tab=await chrome.tabs.get(m.tabId);
        const origin=launcherOrigin(tab.url);
        if(!origin||origin!==m.origin)throw new Error('탭이 바뀌었어요. 다시 시도해 주세요.');
        const {launcherSites}=await chrome.storage.local.get('launcherSites');
        const before=launcherOrigins(launcherSites);
        const after=m.enabled?[...new Set([...before,origin])]:before.filter(v=>v!==origin);
        const pattern=launcherPattern(origin);
        if(m.enabled&&!await chrome.permissions.contains({origins:[pattern]}))throw new Error('이 사이트 권한이 필요해요.');
        await applyLaunchers(after);
        await chrome.storage.local.set({launcherSites:after});
        if(m.enabled)await chrome.scripting.executeScript({target:{tabId:tab.id},files:['launcher.js']}).catch(()=>{});
        // Do not revoke permissions here: a Jira connection may share the host.
      });
      return;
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
