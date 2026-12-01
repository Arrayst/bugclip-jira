import {clip} from './store.js';
import {jira,report,site} from './jira.js';
const $=id=>document.getElementById(id);
const fields=['title','steps','actual','expected','error'];
let recording, objectURL, api, connectedSite='', created='', failedClip, busy=false, typeGeneration=0;
const status=text=>{$('status').textContent=text;};
const values=()=>Object.fromEntries(fields.map(n=>[n,$(n).value]));
const sections=()=>report({...values(),page:$('includePage').checked?recording?.page:''});
const option=(value,label)=>new Option(label,value);
function clearChoices(){
  typeGeneration++;
  $('project').replaceChildren(option('','프로젝트 선택'));
  $('type').replaceChildren(option('','유형 선택'));
  $('project').disabled=$('type').disabled=true;
  $('submit').disabled=true;
}
function toggle(){ $('submit').disabled=busy||!!created||!api||!$('type').value; }
function refreshClip(){
  if(objectURL)URL.revokeObjectURL(objectURL);
  objectURL=recording?URL.createObjectURL(recording.blob):'';
  $('preview').src=objectURL;$('download').href=objectURL;
  for(const n of ['preview','download','discard'])$(n).hidden=!recording;
  $('attach').disabled=!recording;
  if(!recording)$('attach').checked=false;
  $('includePage').disabled=!recording?.page;
  if(!recording?.page)$('includePage').checked=false;
  $('clipInfo').textContent=recording?
    `${Math.max(1,Math.round(recording.ms/1000))}초 · ${(recording.blob.size/1048576).toFixed(1)} MB · 소리 없음`:
    '녹화 없음. 탭에서 확장 아이콘을 눌러 시작하세요.';
}
async function init(){
  const {draft={},lastCaptureError} = await chrome.storage.session.get(['draft','lastCaptureError']);
  for(const n of fields)$(n).value=draft[n]??'';
  const conf=await chrome.storage.local.get(['jiraSite','jiraEmail']);
  $('site').value=conf.jiraSite??'';$('email').value=conf.jiraEmail??'';
  recording=await clip('get');refreshClip();
  if(lastCaptureError)status('최근 녹화 실패: '+lastCaptureError);
}
for(const n of fields)$(n).addEventListener('input',()=>chrome.storage.session.set({draft:values()}).catch(()=>{}));
$('discard').onclick=async()=>{
  if(busy)return;
  try{await clip('delete'); recording=undefined; refreshClip();}catch(e){status(e.message);}
};
$('export').onclick=()=>{
  const body=['# '+($('title').value.trim()||'버그 리포트'),...sections().flatMap(([k,v])=>['','## '+k,'',v])].join('\n')+'\n';
  const url=URL.createObjectURL(new Blob([body],{type:'text/markdown;charset=utf-8'}));
  const a=document.createElement('a'); a.href=url;a.download='bugclip-report.md';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
};
for(const n of ['site','email','token'])$(n).addEventListener('input',()=>{
  if(!busy&&!created){api=undefined;clearChoices();}
});
function lock(on){busy=on; for(const n of ['site','email','token'])$(n).disabled=on||!!created; toggle();}
$('connect').onsubmit=async e=>{
  e.preventDefault(); if(busy||created)return; lock(true); api=undefined;clearChoices();
  try{
    const origin=site($('site').value);
    const pattern=origin+'/*';
    const granted=await chrome.permissions.request({origins:[pattern]});
    if(!granted)throw new Error('Jira 사이트 권한이 허용되지 않았어요.');
    const candidate=jira({site:origin,email:$('email').value,token:$('token').value.trim()});
    const projects=await candidate.projects();
    await chrome.storage.local.set({jiraSite:origin,jiraEmail:$('email').value});
    for(const p of projects)$('project').append(option(p.id,p.key+' · '+p.name));
    api=candidate;connectedSite=origin;
    $('project').disabled=!projects.length;
    status(projects.length?'프로젝트와 이슈 유형을 골라 주세요.':'접근 가능한 프로젝트가 없어요.');
  }catch(err){status(err.message);}
  finally{lock(false);}
};
$('project').onchange=async()=>{
  const turn=++typeGeneration, id=$('project').value;
  $('type').replaceChildren(option('','유형 선택')); $('type').disabled=true;toggle();
  if(!id||!api)return;
  try{
    const types=(await api.types(id)).filter(it=>!it.subtask);
    if(turn!==typeGeneration)return;
    for(const t of types)$('type').append(option(t.id,t.name));
    $('type').disabled=!types.length;
    const bug=types.find(t=>/^bug$|^버그$/i.test(t.name));
    if(bug)$('type').value=bug.id;
    status(types.length?'선택한 프로젝트에 보낼 내용을 확인해 주세요.':'이 프로젝트에서 만들 수 있는 이슈 유형이 없어요.');
    toggle();
  }catch(e){if(turn===typeGeneration)status(e.message);}
};
$('type').onchange=toggle;
function showIssue(){
  const a=$('issue');a.href=connectedSite+'/browse/'+encodeURIComponent(created);
  a.textContent=created+' 열기';a.hidden=false;
}
async function upload(){
  $('retry').hidden=true;
  try{await api.attach(created,failedClip);failedClip=undefined;status('이슈 생성 및 영상 첨부 완료.');}
  catch(e){status('이슈는 생성됐지만 영상 첨부가 실패했어요. '+e.message+' 재시도 전 Jira에서 첨부 여부를 확인해 주세요.');$('retry').hidden=false;}
}
$('submit').onclick=async()=>{
  if(busy||created||!api||!$('type').value)return;
  const data={...values(),project:$('project').value,type:$('type').value,sections:sections()};
  if(!data.title.trim()){status('제목을 적어 주세요.');$('title').focus();return;}
  if(![data.steps,data.actual,data.error].some(v=>v.trim())){status('재현 단계, 실제 결과, 오류 메모 중 하나는 적어 주세요.');return;}
  const media=$('attach').checked?recording?.blob:undefined;
  const p=$('project').selectedOptions[0]?.textContent;
  if(!confirm(`${connectedSite} / ${p}\n이슈 1건${media?'과 녹화 파일':''}을 Jira로 보낼까요?`))return;
  lock(true); $('project').disabled=$('type').disabled=true;status('Jira 이슈를 만드는 중…');
  try{
    const result=await api.create(data);
    if(!/^[A-Z][A-Z0-9_]*-\d+$/.test(result.key??''))throw new Error('Jira에서 정상 이슈 키를 받지 못했어요.');
    created=result.key;showIssue();
    if(media){failedClip=media;await upload();}else status('이슈 생성 완료.');
  }catch(e){status(e.message+' 이미 생성됐는지 Jira에서 확인한 다음 다시 시도해 주세요.');}
  finally{if(!created)$('project').disabled=$('type').disabled=false;lock(false);}
};
$('retry').onclick=async()=>{
  if(busy||!created||!failedClip)return;
  lock(true);try{await upload();}finally{lock(false);}
};
init().catch(e=>status('리포트 로드 실패: '+e.message));
