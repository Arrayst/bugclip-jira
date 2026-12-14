import {attachmentName} from './report-format.js';
export {safePage} from './report-format.js';
export function site(value) {
  const u = new URL(value.trim());
  if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.atlassian\.net$/.test(u.hostname)
    || u.port || u.username || u.password || u.pathname !== '/' || u.search || u.hash) {
    throw new Error('https://팀이름.atlassian.net 형식으로 입력해 주세요.');
  }
  return u.origin;
}
const GATEWAY=/^https:\/\/api\.atlassian\.com\/ex\/jira\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const AUTH_HINT='이메일과 API 토큰을 확인해 주세요. 범위 포함 토큰이면 read:jira-work, write:jira-work가 있어야 해요.';
export function base(value) {
  const v=String(value??'').trim();
  return GATEWAY.test(v)?v:site(v);
}
export function gatewayBase(tenantInfo) {
  const id=String(tenantInfo?.cloudId??'').toLowerCase();
  const url='https://api.atlassian.com/ex/jira/'+encodeURIComponent(id);
  return GATEWAY.test(url)?url:'';
}
export function parentCandidates(issues) {
  return (issues??[]).filter(i=>i?.fields?.issuetype&&!i.fields.issuetype.subtask)
    .map((i,n)=>({i,n,level:Number(i.fields.issuetype.hierarchyLevel)||0}))
    .sort((a,b)=>b.level-a.level||a.n-b.n)
    .map(({i})=>({key:issueKey(i.key),label:[issueKey(i.key),String(i.fields.issuetype.name??'').trim(),String(i.fields.summary??'').trim()].join(' · ')}));
}
export const RECENT_MAX=5;
export function rememberRecent(list, item) {
  const key=issueKey(item.key);
  const entry={key,label:String(item.label??key).slice(0,300),project:String(item.project??'')};
  return [entry,...(Array.isArray(list)?list:[]).filter(x=>x?.key!==key)].slice(0,RECENT_MAX);
}
export function withRecent(candidates, recent, project) {
  const mine=(Array.isArray(recent)?recent:[]).filter(x=>x&&String(x.project)===String(project));
  const keys=new Set(mine.map(x=>x.key));
  return {recent:mine.map(({key,label})=>({key,label})),rest:(candidates??[]).filter(c=>!keys.has(c.key))};
}
const authError=()=>Object.assign(new Error(AUTH_HINT),{status:401});
export async function connect(config, transport = fetch) {
  const origin=site(config.site);
  const attempt=async b=>{const client=jira({...config,base:b},transport);return {base:b,client,projects:await client.projects()};};
  // 범위 포함 토큰은 사이트 주소에서 익명으로 처리되어 빈 프로젝트 목록(200)이 올 수 있다. 계정 확인은 익명이면 401이다.
  try{await jira({...config,base:origin},transport).me();return await attempt(origin);}catch(e){if(e.status!==401)throw e;}
  let info;
  try{
    const res=await transport(origin+'/_edge/tenant_info',{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Accept:'application/json'}});
    info=res.ok?await res.json():undefined;
  }catch{info=undefined;}
  const gateway=gatewayBase(info);
  if(!gateway)throw authError();
  try{return await attempt(gateway);}catch(e){throw e.status===401?authError():e;}
}
export function issueKey(value) {
  const key=String(value??'').trim().toUpperCase();
  if(!/^[A-Z][A-Z0-9_]*-\d{1,12}$/.test(key))throw new Error('상위 티켓 키를 입력해 주세요. 예: PROJ-123');
  return key;
}
export function jira(config, transport = fetch) {
  const origin = config.base ? base(config.base) : site(config.site);
  const Authorization = 'Basic '+btoa(config.email.trim()+':'+config.token);
  async function call(path, init={}) {
    const res = await transport(origin+'/rest/api/3/'+path, {
      ...init, redirect:'error', credentials:'omit', cache:'no-store',
      signal:AbortSignal.timeout(45000),
      headers:{Accept:'application/json',Authorization,...init.headers}
    });
    if (!res.ok) {
      const error = new Error(({400:'Jira 필수 필드 또는 입력값을 확인해 주세요.',
        401:'이메일과 API 토큰을 확인해 주세요.',403:'프로젝트 또는 첨부 권한이 없습니다.',
        413:'Jira 첨부 크기 제한을 초과했습니다.',429:'Jira 요청 제한에 걸렸습니다. 잠시 후 다시 시도해 주세요.'})[res.status] ?? 'Jira 요청 실패 ('+res.status+')');
      error.status = res.status; throw error;
    }
    return res.json();
  }
  async function list(path, key) {
    const results = [];
    for (let start=0, page=0; page<30;page++) {
      const r = await call(path+'?startAt='+start+'&maxResults=50');
      const batch = r[key] ?? r.values ?? [];
      results.push(...batch); start += batch.length;
      if (!batch.length || r.isLast === true || (Number.isFinite(r.total) && start >= r.total)) break;
    }
    return results;
  }
  return {
    me: () => call('myself'),
    projects: () => list('project/search','values'),
    types: project => list('issue/createmeta/'+encodeURIComponent(project)+'/issuetypes','issueTypes'),
    parent: async input => {
      const key=issueKey(input);
      const res=await call('issue/'+encodeURIComponent(key)+'?fields=summary,project,issuetype');
      if(!res.fields?.project?.id || res.fields?.issuetype?.subtask!==false)
        throw new Error('이미 하위 작업인 티켓은 상위로 선택할 수 없어요.');
      return {key:issueKey(res.key),summary:res.fields.summary,project:String(res.fields.project.id)};
    },
    parents: async project => {
      if(!/^\d+$/.test(String(project)))throw new Error('프로젝트를 다시 골라 주세요.');
      const q=new URLSearchParams({jql:'project = '+project+' AND statusCategory != Done AND issuetype not in subTaskIssueTypes() ORDER BY updated DESC',
        fields:'summary,issuetype',maxResults:'50'});
      return parentCandidates((await call('search/jql?'+q)).issues);
    },
    create: (data) => call('issue',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({fields:{project:{id:data.project},issuetype:{id:data.type},
        summary:data.title,description:data.description,...(data.parent?{parent:{key:issueKey(data.parent)}}:{})}})}),
    attach: (key, blob, name = attachmentName(1, blob.type)) => {
      const body = new FormData();
      if(!['image/jpeg','video/webm','video/mp4'].includes(blob.type.split(';')[0]))throw new Error('지원하지 않는 파일 형식이에요.');
      body.append('file',blob,name);
      return call('issue/'+encodeURIComponent(key)+'/attachments',{method:'POST',body,headers:{'X-Atlassian-Token':'no-check'}});
    }
  };
}
