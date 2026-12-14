import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site,safePage,jira} from '../extension/jira.js';
import {buildReport,toAdf} from '../extension/report-format.js';
const config={site:'https://demo.atlassian.net',email:'qa@example.com',token:'dummy'};
const mock=body=>new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
test('restrict Jira destination and reduce page URLs to origin',()=>{
  assert.equal(site(config.site),config.site);
  for(const value of ['http://demo.atlassian.net','https://demo.atlassian.net.fake.org',
    'https://u:p@demo.atlassian.net','https://demo.atlassian.net:8443','https://demo.atlassian.net/path',
    'https://demo.atlassian.net/?token=never','https://atlassian.net','javascript:alert(1)'])assert.throws(()=>site(value),value);
  assert.equal(safePage('https://test.example/private?token=secret#hash'),'https://test.example');
  assert.equal(safePage('file:///home/report'),'');
});
test('structured report retains multiline text as text, not markup',()=>{
  const d=toAdf(buildReport({steps:'눌러보기\n<test>',expected:'완료',actual:'오류',error:'',page:'https://private.example/path'},{platform:'웹'}));
  assert.equal(d.type,'doc');
  assert(d.content.some(x=>x.type==='paragraph'&&x.content[0]?.text==='<test>'));
  assert(!JSON.stringify(d).includes('/path'));
});
test('fetches paginated projects and available issue types',async()=>{
  const client=jira(config,async (url)=>{
    const u=new URL(url);
    if(u.pathname.includes('issuetypes'))return mock({issueTypes:[{id:'42'}],total:1});
    return u.searchParams.get('startAt')==='0'?mock({values:[{id:'10'}],total:2}):mock({values:[{id:'20'}],isLast:true});
  });
  assert.deepEqual((await client.projects()).map(x=>x.id),['10','20']);
  assert.equal((await client.types('10'))[0].id,'42');
});
test('explicit create and attachment use chosen project and safe multipart',async()=>{
  const calls=[];const client=jira(config,async (url,init)=>{calls.push([url,init]);return mock({key:'BR-42'});});
  const report=buildReport({actual:'끊김'},{platform:'웹'});
  const r=await client.create({project:'123',type:'456',title:report.title,description:toAdf(report)});
  await client.attach(r.key,new Blob(['demo'],{type:'video/webm'}));
  await client.attach(r.key,new Blob(['demo'],{type:'image/jpeg'}),'bugclip-2.jpg');
  const [create,upload,second]=calls;
  assert.equal(create[0],config.site+'/rest/api/3/issue');
  assert.equal(create[1].redirect,'error');
  assert.equal(create[1].credentials,'omit');
  const body=JSON.parse(create[1].body).fields;
  assert.equal(body.project.id,'123');assert.equal(body.issuetype.id,'456');
  assert.equal(body.summary,'끊김');
  assert.deepEqual(body.description,toAdf(report));
  assert.equal(body.description.content.at(-1).content[0].text,'BugClip · 웹');
  assert.equal(upload[0],config.site+'/rest/api/3/issue/BR-42/attachments');
  assert.equal(upload[1].headers['X-Atlassian-Token'],'no-check');
  assert.equal(upload[1].body.get('file').name,'bugclip-1.webm');
  assert.equal(second[1].body.get('file').name,'bugclip-2.jpg');
});
test('does not leak server error text or retry writes automatically',async()=>{
  let calls=0;
  const client=jira(config,async()=>{calls++;return new Response('private service details',{status:403});});
  await assert.rejects(client.attach('BR-42',new Blob(['demo'],{type:'video/webm'})),e=>e.status===403&&!e.message.includes('private service details'));
  assert.equal(calls,1);
});

test('resolves a parent key and puts that verified parent on a child payload',async()=>{
  const calls=[];
  const client=jira(config,async(url,init)=>{
    calls.push([url,init]);
    return mock(init.method==='POST'?{key:'BR-101'}:{key:'BR-42',fields:{summary:'parent',project:{id:'12'},issuetype:{subtask:false}}});
  });
  const p=await client.parent(' br-42 ');
  assert.deepEqual(p,{key:'BR-42',project:'12',summary:'parent'});
  await client.create({project:p.project,type:'21',title:'child',parent:p.key,description:toAdf(buildReport({actual:'child'},{platform:'웹'}))});
  assert.deepEqual(JSON.parse(calls[1][1].body).fields.parent,{key:'BR-42'});
  await assert.rejects(()=>client.parent('../other'),/상위 티켓 키/);
  assert.equal(calls.length,2);
});
test('rejects selecting a subtask as a parent',async()=>{
  const client=jira(config,async()=>mock({key:'BR-42',fields:{project:{id:'12'},issuetype:{subtask:true}}}));
  await assert.rejects(()=>client.parent('BR-42'),/상위로 선택/);
});
