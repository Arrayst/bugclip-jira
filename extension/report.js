import {defaultParent,parentRules} from './capture.js';
import {clip} from './store.js';
import {jira,site,connect,rememberRecent,withRecent} from './jira.js';
import {buildSetupLink,QR_VISIBLE_MS} from './handoff.js';
import qrcode from './vendor/qrcode.mjs';
import {describeNetwork} from './network.js';
import {buildReport,toAdf,toMarkdown,validate,attachmentName,describeEnvironment} from './report-format.js';
const $=id=>document.getElementById(id);
const fields=['title','steps','actual','expected','error'];
let recording, objectURL, api, connectedSite='', created='', failedClip, busy=false, typeGeneration=0, parent, parentGeneration=0;
let availableTypes=[], source='', picked='', quick;
const route=location.hash.slice(1);
const quickKey=/^quick-[0-9a-f-]{36}$/.test(route)?route:'';
const draftKey=quickKey?'draft-'+quickKey:'draft';
const receiptKey=quickKey?'receipt-'+quickKey:'';
let linkedConfig, qrTimer;
let applyingDefault=false, destinationEdited=false, pickGeneration=0, pickProject='';
const API_ORIGIN='https://api.atlassian.com/*';
const origins=config=>[site(config.site)+'/*',...(config.base&&config.base!==site(config.site)?[API_ORIGIN]:[])];
const status=text=>{$('status').textContent=text;};
const values=()=>Object.fromEntries(fields.map(n=>[n,$(n).value]));
const environment=describeEnvironment({appVersion:chrome.runtime.getManifest().version,
  userAgentData:navigator.userAgentData,userAgent:navigator.userAgent,screen});
const current=()=>buildReport({...values(),page:$('includePage').checked?source:'',element:picked,
  network:$('includeNetwork').checked?describeNetwork(recording?.network):'',
  environment:$('includeEnv').checked?environment:''},{platform:'웹'});
const mediaName=()=>recording?attachmentName(1,recording.blob.type):'';
function blocked(){
  const problem=validate(values());
  if(problem){status(problem);$('actual').focus();}
  return problem;
}
function renderPreview(){
  const r=current(), box=$('jiraPreview'), el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
  box.replaceChildren(el('strong',r.title||'(실제 결과를 적으면 제목이 정해져요)','preview-title'));
  for(const [name,body] of r.sections)box.append(el('h3',name),el('p',body,'preview-body'));
  box.append(el('small',r.footer));
  if($('attach').checked&&recording)box.append(el('p','첨부: '+mediaName(),'preview-attach'));
}
const option=(value,label)=>new Option(label,value);
function clearParent(){
  parent=undefined;parentGeneration++;$('parentTitle').textContent='';$('saveParent').hidden=true;toggle();
}
function refreshTypes(){
  const children=$('asChild').checked;
  $('parentBox').hidden=!children;
  $('type').replaceChildren(option('','유형 선택'));
  const types=availableTypes.filter(t=>Boolean(t.subtask)===children);
  for(const t of types)$('type').append(option(t.id,t.name));
  $('type').disabled=!types.length;
  const favorite=children?(types.find(t=>/^버그\s*\(하위\)$|^sub[- ]?task bug$|^bug\s*\(sub[- ]?task\)$/i.test(t.name))??types[0]):types.find(t=>/^bug$|^버그$/i.test(t.name));
  if(favorite)$('type').value=favorite.id;
  if(children&&availableTypes.length&&!types.length)status('이 프로젝트에서 만들 수 있는 하위 작업 유형이 없어요.');
  toggle();
}
function clearPicks(){
  pickGeneration++;pickProject='';
  $('parentPick').replaceChildren(option('','목록에서 고르기'));$('parentPick').disabled=true;
}
async function loadParents(){
  const id=$('project').value;
  if(!api||!id||!$('asChild').checked){clearPicks();return;}
  if(id===pickProject)return;
  clearPicks();const turn=pickGeneration;pickProject=id;
  try{
    const list=await api.parents(id);
    const {recentParents}=await chrome.storage.local.get('recentParents');
    if(turn!==pickGeneration)return;
    const {recent,rest}=withRecent(list,recentParents?.[connectedSite],id);
    const group=(label,items)=>{if(!items.length)return;const g=document.createElement('optgroup');g.label=label;for(const c of items)g.append(option(c.key,c.label));$('parentPick').append(g);};
    group('최근 보낸 곳',recent);group('진행 중인 티켓',rest);
    $('parentPick').disabled=!(recent.length+rest.length);
    if([...recent,...rest].some(c=>c.key===$('parentKey').value.trim().toUpperCase()))$('parentPick').value=$('parentKey').value.trim().toUpperCase();
    if(!recent.length&&!rest.length)status('고를 수 있는 상위 티켓이 없어요. 키를 직접 입력해 주세요.');
  }catch(e){if(turn===pickGeneration){pickProject='';status('상위 티켓 목록을 불러오지 못했어요. 키를 직접 입력해 주세요. '+e.message);}}
}
function hideQr(message=''){
  clearTimeout(qrTimer);qrTimer=undefined;
  $('handoffQr').removeAttribute('src');$('handoffBox').hidden=true;$('handoffStatus').textContent=message;
}
function clearChoices(){
  typeGeneration++;availableTypes=[];clearPicks();hideQr();linkedConfig=undefined;
  $('asChild').checked=false;$('asChild').disabled=true;$('parentBox').hidden=true;$('parentKey').value='';clearParent();
  $('project').replaceChildren(option('','프로젝트 선택'));
  $('type').replaceChildren(option('','유형 선택'));
  $('project').disabled=$('type').disabled=true;
  $('submit').disabled=true;
}
function toggle(){ $('submit').disabled=busy||!!created||!api||!$('type').value||($('asChild').checked&&(!parent||parent.project!==$('project').value)); summarizeDestination(); $('handoffShow').disabled=busy||!api||!linkedConfig?.token; }
function summarizeDestination(){
  const ready=!!api&&!!$('type').value&&(!$('asChild').checked||(parent&&parent.project===$('project').value));
  const project=$('project').selectedOptions[0]?.textContent??'';
  const type=$('type').selectedOptions[0]?.textContent??'';
  $('destSummary').textContent=ready?[project,type,$('asChild').checked&&parent?parent.key+' 아래':''].filter(Boolean).join(' · '):(api?'목적지를 골라 주세요':'연결 안 됨');
  $('destSummary').classList.toggle('ready',ready);
}
// 저장된 목적지(기본 상위 티켓, 최근 보낸 곳)로 바로 준비되면 01을 접는다.
function collapseIfReady(){ summarizeDestination(); if($('destSummary').classList.contains('ready'))$('destBox').open=false; }
function refreshClip(){
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=recording?URL.createObjectURL(recording.blob):'';
  const image=recording?.kind==='image';
  $('preview').src=image?'':objectURL;$('shotPreview').src=image?objectURL:'';
  $('preview').hidden=!recording||image;$('shotPreview').hidden=!image;
  $('download').href=objectURL;$('download').download=mediaName();
  for(const n of ['download','discard'])$(n).hidden=!recording;
  $('attach').disabled=!recording;
  $('networkPreview').hidden=!recording?.network&&!recording?.networkUnavailable;
  $('networkPreview').textContent=recording?.networkUnavailable?'이 탭의 네트워크 요약을 가져오지 못했어요. 영상은 정상 저장됐어요.':describeNetwork(recording?.network);
  $('networkReview').hidden=!recording?.network;$('includeNetwork').checked=false;
  $('attach').checked=!!recording;
  $('includePage').disabled=!source;
  if(!source)$('includePage').checked=false;
  $('clipInfo').textContent=recording?
    (image?'현재 탭 스크린샷':`${Math.max(1,Math.round(recording.ms/1000))}초 · ${(recording.blob.size/1048576).toFixed(1)} MB · 소리 없음`):
    '첨부 없이 글로도 제보할 수 있어요.';
  renderPreview();
}
async function init(){
  const data=await chrome.storage.session.get([draftKey,'lastCaptureError',...(quickKey?[quickKey,receiptKey]:[])]);
  const {lastCaptureError}=data,draft=data[draftKey]??{};
  for(const n of fields)$(n).value=draft[n]??'';
  const conf=await chrome.storage.local.get(['jiraSite','jiraEmail']);
  $('site').value=conf.jiraSite??'';$('email').value=conf.jiraEmail??'';
  quick=quickKey?(data[quickKey]??await clip('get',undefined,quickKey)):undefined;
  recording=quickKey?(quick?.kind==='image'?quick:undefined):await clip('get');
  source=quick?.page??recording?.page??'';
  picked=quick?.element??'';
  $('pickedElement').textContent=picked?'찍은 요소: '+picked:'';
  $('pickedElement').hidden=!picked;
  refreshClip();
  if(quickKey)$('actual').focus();
  if(quick?.captureError)$('clipInfo').textContent=quick.captureError+' 글로 계속 제보할 수 있어요.';
  if(lastCaptureError&&!quickKey)status('최근 녹화 실패: '+lastCaptureError);
  const receipt=receiptKey?data[receiptKey]:undefined;
  if(receipt?.key&&receipt?.site){
    created=receipt.key;connectedSite=site(receipt.site);showIssue();
    status(receipt.pendingMedia?'이미 만든 이슈예요. Jira에서 첨부 여부를 확인하세요.':'이미 만든 이슈예요.');
  }
  const {jiraSession}=await chrome.storage.session.get('jiraSession');
  if(jiraSession && await chrome.permissions.contains({origins:origins(jiraSession)})){
    $('remember').checked=true;$('disconnect').hidden=false;
    lock(true);
    try{
      if(created){
        if(jiraSession.site===connectedSite&&receipt.pendingMedia&&recording?.blob){
          api=jira(jiraSession);failedClip=recording.blob;$('retry').hidden=false;
        }
      }else await loadProjects(jiraSession);
    }catch(e){status('Jira 연결을 다시 확인해 주세요. '+e.message);}finally{lock(false);}
  }
}
$('envText').textContent=environment;
for(const n of fields)$(n).addEventListener('input',()=>{renderPreview();chrome.storage.session.set({[draftKey]:values()}).catch(()=>{});});
for(const n of ['includePage','includeNetwork','includeEnv','attach'])$(n).addEventListener('change',renderPreview);
$('discard').onclick=async()=>{
  if(busy)return;
  try{await clip('delete',undefined,quickKey||'latest'); recording=undefined; refreshClip();}catch(e){status(e.message);}
};
$('export').onclick=()=>{
  if(blocked())return;
  const body=toMarkdown(current());
  const url=URL.createObjectURL(new Blob([body],{type:'text/markdown;charset=utf-8'}));
  const a=document.createElement('a'); a.href=url;a.download='bugclip-report.md';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
};
for(const n of ['site','email','token'])$(n).addEventListener('input',()=>{
  if(!busy&&!created){api=undefined;clearChoices();}
});
function lock(on){busy=on; for(const n of ['site','email','token'])$(n).disabled=on||!!created; toggle();}
async function loadProjects(config,fresh=false){
  let candidate,projects,linked;
  if(fresh)({client:candidate,projects,base:linked}=await connect(config));
  else{candidate=jira(config);projects=await candidate.projects();linked=config.base;}
  for(const p of projects)$('project').append(option(p.id,p.key+' · '+p.name));
  api=candidate;connectedSite=config.site;linkedConfig={...config,base:linked||config.base};
  $('project').disabled=!projects.length;$('asChild').disabled=!projects.length;
  status(projects.length?'프로젝트와 이슈 유형을 골라 주세요.':'접근 가능한 프로젝트가 없어요.');
  const {siteParents}=await chrome.storage.local.get('siteParents');
  const key=defaultParent(siteParents,connectedSite,source);
  $('removeParent').hidden=!key;
  if(key&&!destinationEdited&&projects.length){
    applyingDefault=true;
    try{
      $('asChild').checked=true;refreshTypes();
      $('parentKey').value=key;
      await verifyParent(true);
    }finally{applyingDefault=false;}
  }else if(projects.length&&!destinationEdited){
    const {recentProject}=await chrome.storage.local.get('recentProject');
    const last=recentProject?.[connectedSite];
    if(last&&projects.some(p=>String(p.id)===String(last))){$('project').value=String(last);await $('project').onchange();destinationEdited=false;}
  }
  collapseIfReady();
  return linked;
}
$('handoffShow').onclick=()=>{
  if(!api||!linkedConfig)return;
  try{
    const link=buildSetupLink(linkedConfig,{project:$('project').value,parent:$('asChild').checked&&parent?parent.key:'',includeToken:$('handoffToken').checked,now:Date.now()});
    const qr=qrcode(0,'M');qr.addData(link);qr.make();
    $('handoffQr').src=qr.createDataURL(4,4);$('handoffBox').hidden=false;
    $('handoffStatus').textContent=$('handoffToken').checked?'':'토큰 없이 보냈어요. 앱에서 토큰만 직접 넣어 주세요.';
    clearTimeout(qrTimer);qrTimer=setTimeout(()=>hideQr('보안을 위해 QR을 숨겼어요. 다시 누르면 새로 만들어요.'),QR_VISIBLE_MS);
  }catch(e){hideQr(e.message);}
};
$('handoffHide').onclick=()=>hideQr();
$('handoffToken').onchange=()=>{if(!$('handoffBox').hidden)$('handoffShow').click();};
$('disconnect').onclick=async()=>{
  if(busy||created)return;
  try{
    await chrome.storage.session.remove('jiraSession');$('disconnect').hidden=true;
    $('token').value='';$('remember').checked=false;api=undefined;clearChoices();status('세션 연결을 지웠어요.');
  }catch(e){status(e.message);}
};
$('connect').onsubmit=async e=>{
  e.preventDefault(); if(busy||created)return; lock(true); api=undefined;clearChoices();
  try{
    const origin=site($('site').value);
    const pattern=origin+'/*';
    const granted=await chrome.permissions.request({origins:[pattern,API_ORIGIN]});
    if(!granted)throw new Error('Jira 사이트 권한이 허용되지 않았어요.');
    const config={site:origin,email:$('email').value.trim(),token:$('token').value.trim()};
    config.base=await loadProjects(config,true);
    await chrome.storage.local.set({jiraSite:origin,jiraEmail:config.email});
    if($('remember').checked)await chrome.storage.session.set({jiraSession:config});
    else await chrome.storage.session.remove('jiraSession');
    $('disconnect').hidden=!$('remember').checked;
    $('token').value='';
  }catch(err){status(err.message);}
  finally{lock(false);}
};
$('project').onchange=async()=>{
  destinationEdited=true;
  const turn=++typeGeneration, id=$('project').value;
  availableTypes=[];clearParent();refreshTypes();loadParents();
  if(!id||!api)return;
  try{
    const types=await api.types(id);
    if(turn!==typeGeneration)return;
    availableTypes=types;$('asChild').disabled=false;
    status(types.length?'선택한 프로젝트에 보낼 내용을 확인해 주세요.':'이 프로젝트에서 만들 수 있는 이슈 유형이 없어요.');
    refreshTypes();
  }catch(e){if(turn===typeGeneration)status(e.message);}
};
$('asChild').onchange=()=>{destinationEdited=true;clearParent();refreshTypes();loadParents();};
$('parentPick').onchange=()=>{
  const key=$('parentPick').value;if(!key||busy)return;
  destinationEdited=true;$('parentKey').value=key;verifyParent();
};
$('parentKey').oninput=()=>{destinationEdited=true;clearParent();};
async function verifyParent(fromDefault=false){
  if(!api||(!fromDefault&&busy)||!$('asChild').checked)return;
  clearParent();const turn=parentGeneration;
  try{
    const found=await api.parent($('parentKey').value);
    if(turn!==parentGeneration)return;
    if(!Array.from($('project').options).some(o=>o.value===found.project))
      throw new Error('상위 티켓의 프로젝트에서 이슈를 만들 수 없어요.');
    if($('project').value!==found.project || !availableTypes.length){
      const branch=++typeGeneration;
      availableTypes=[];$('project').value=found.project;refreshTypes();
      const types=await api.types(found.project);
      if(branch!==typeGeneration||turn!==parentGeneration)return;
      availableTypes=types;refreshTypes();
    }
    loadParents();
    parent=found;$('parentTitle').textContent=(fromDefault?'기본 상위 티켓 · ':'')+found.key+' · '+(found.summary??'');
    $('saveParent').hidden=!source;toggle();
  }catch(e){if(turn===parentGeneration)$('parentTitle').textContent=(fromDefault?'기본값 확인 불가. 상위 티켓을 직접 골라 주세요. ':'')+e.message;}
}
$('verifyParent').onclick=()=>verifyParent();
$('saveParent').onclick=async()=>{
  if(!source||!parent||applyingDefault||busy)return;
  try{
    const {siteParents}=await chrome.storage.local.get('siteParents');
    await chrome.storage.local.set({siteParents:parentRules(siteParents,connectedSite,source,parent.key)});
    $('removeParent').hidden=false;status('다음 제보부터 이 사이트의 기본 상위 티켓으로 불러와요.');
  }catch(e){status(e.message);}
};
$('removeParent').onclick=async()=>{
  if(!source||!connectedSite||busy)return;
  try{
    const {siteParents}=await chrome.storage.local.get('siteParents');
    await chrome.storage.local.set({siteParents:parentRules(siteParents,connectedSite,source,'')});
    $('removeParent').hidden=true;status('다음 제보부터 이 사이트의 기본값을 불러오지 않아요.');
  }catch(e){status(e.message);}
};
$('type').onchange=toggle;
async function rememberDestination(data,child){
  const {recentParents,recentProject}=await chrome.storage.local.get(['recentParents','recentProject']);
  const next={recentProject:{...recentProject,[connectedSite]:String(data.project)}};
  if(child&&parent){
    const picked=Array.from($('parentPick').options).find(o=>o.value===parent.key)?.textContent;
    next.recentParents={...recentParents,[connectedSite]:rememberRecent(recentParents?.[connectedSite],{key:parent.key,label:picked||parent.key+' · '+(parent.summary??''),project:data.project})};
  }
  await chrome.storage.local.set(next);
}
function showIssue(){
  const a=$('issue');a.href=connectedSite+'/browse/'+encodeURIComponent(created);
  a.textContent=created+' 열기';a.hidden=false;
}
const receipt=(pendingMedia)=>receiptKey?chrome.storage.session.set({[receiptKey]:{key:created,site:connectedSite,pendingMedia}}):Promise.resolve();
async function upload(){
  $('retry').hidden=true;
  try{await api.attach(created,failedClip,attachmentName(1,failedClip.type));failedClip=undefined;await receipt(false).catch(()=>{});status('이슈 생성 및 파일 첨부 완료.');}
  catch(e){status('이슈는 생성됐지만 파일 첨부가 실패했어요. '+e.message+' 재시도 전 Jira에서 첨부 여부를 확인해 주세요.');$('retry').hidden=false;}
}
$('submit').onclick=async()=>{
  if(busy||created||!api||!$('type').value)return;
  const child=$('asChild').checked;
  if(child && (!parent||parent.project!==$('project').value))return;
  if(blocked())return;
  const r=current();
  const data={title:r.title,description:toAdf(r),project:$('project').value,type:$('type').value,parent:child?parent.key:null};
  const media=$('attach').checked?recording?.blob:undefined;
  const p=$('project').selectedOptions[0]?.textContent;
  if(!confirm(`${connectedSite} / ${p}${data.parent?' / '+data.parent+' 하위':''}\n이슈 1건${media?'과 첨부 파일':''}을 Jira로 보낼까요?`))return;
  lock(true); $('project').disabled=$('type').disabled=$('asChild').disabled=$('parentKey').disabled=$('verifyParent').disabled=$('parentPick').disabled=true;status('Jira 이슈를 만드는 중…');
  try{
    const result=await api.create(data);
    if(!/^[A-Z][A-Z0-9_]*-\d+$/.test(result.key??''))throw new Error('Jira에서 정상 이슈 키를 받지 못했어요.');
    created=result.key;showIssue();
    void rememberDestination(data,child).catch(()=>{});
    await receipt(Boolean(media)).catch(()=>{});
    void chrome.storage.session.remove(draftKey).catch(()=>{});
    if(media){failedClip=media;await upload();}else status('이슈 생성 완료.');
  }catch(e){status(e.message+' 이미 생성됐는지 Jira에서 확인한 다음 다시 시도해 주세요.');}
  finally{if(!created){$('project').disabled=$('type').disabled=$('asChild').disabled=$('parentKey').disabled=$('verifyParent').disabled=false;$('parentPick').disabled=$('parentPick').options.length<2;}lock(false);}
};
$('retry').onclick=async()=>{
  if(busy||!created||!failedClip)return;
  lock(true);try{await upload();}finally{lock(false);}
};
init().catch(e=>status('리포트 로드 실패: '+e.message));
