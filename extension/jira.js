export function site(value) {
  const u = new URL(value.trim());
  if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.atlassian\.net$/.test(u.hostname)
    || u.port || u.username || u.password || u.pathname !== '/' || u.search || u.hash) {
    throw new Error('https://팀이름.atlassian.net 형식으로 입력해 주세요.');
  }
  return u.origin;
}
export function safePage(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.origin : ''; }
  catch { return ''; }
}
export function report({ steps, actual, expected, error, page, network, element }) {
  return [['재현 단계', steps], ['실제 결과', actual], ['기대 결과', expected],
    ['오류 메모', error], ['찍은 요소', element], ['페이지 출처', safePage(page)], ['네트워크 상태', network]]
    .filter(([,v]) => v?.trim()).map(([k,v]) => [k,v.trim()]);
}
export function adf(sections) {
  const text = (value) => ({type:'text', text:value});
  return {type:'doc',version:1,content:sections.flatMap(([label, body]) => [
    {type:'heading',attrs:{level:3},content:[text(label)]},
    ...body.replace(/\r/g,'').split('\n').map(x=>({type:'paragraph',content:x?[text(x)]:[]}))
  ])};
}
export function issueKey(value) {
  const key=String(value??'').trim().toUpperCase();
  if(!/^[A-Z][A-Z0-9_]*-\d{1,12}$/.test(key))throw new Error('상위 티켓 키를 입력해 주세요. 예: PROJ-123');
  return key;
}
export function jira(config, transport = fetch) {
  const origin = site(config.site);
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
    projects: () => list('project/search','values'),
    types: project => list('issue/createmeta/'+encodeURIComponent(project)+'/issuetypes','issueTypes'),
    parent: async input => {
      const key=issueKey(input);
      const res=await call('issue/'+encodeURIComponent(key)+'?fields=summary,project,issuetype');
      if(!res.fields?.project?.id || res.fields?.issuetype?.subtask!==false)
        throw new Error('이미 하위 작업인 티켓은 상위로 선택할 수 없어요.');
      return {key:issueKey(res.key),summary:res.fields.summary,project:String(res.fields.project.id)};
    },
    create: (data) => call('issue',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({fields:{project:{id:data.project},issuetype:{id:data.type},
        summary:data.title.trim(),description:adf(data.sections),...(data.parent?{parent:{key:issueKey(data.parent)}}:{})}})}),
    attach: (key, blob) => {
      const body = new FormData();
      if(!['image/jpeg','video/webm'].includes(blob.type.split(';')[0]))throw new Error('지원하지 않는 파일 형식이에요.');
      body.append('file',blob,blob.type==='image/jpeg'?'bugclip.jpg':'bugclip.webm');
      return call('issue/'+encodeURIComponent(key)+'/attachments',{method:'POST',body,headers:{'X-Atlassian-Token':'no-check'}});
    }
  };
}
