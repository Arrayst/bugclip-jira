import {test} from 'node:test';
import assert from 'node:assert/strict';
import {site,safePage,report,adf,jira} from '../extension/jira.js';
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
  const d=adf(report({steps:'눌러보기\n<test>',expected:'완료',actual:'오류',error:'',page:'https://private.example/path'}));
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
  const r=await client.create({project:'123',type:'456',title:'샘플 오류',sections:[['실제 결과','끊김']]});
  await client.attach(r.key,new Blob(['demo'],{type:'video/webm'}));
  const [create,upload]=calls;
  assert.equal(create[0],config.site+'/rest/api/3/issue');
  assert.equal(create[1].redirect,'error');
  assert.equal(create[1].credentials,'omit');
  const body=JSON.parse(create[1].body).fields;
  assert.equal(body.project.id,'123');assert.equal(body.issuetype.id,'456');assert.equal(body.description.type,'doc');
  assert.equal(upload[0],config.site+'/rest/api/3/issue/BR-42/attachments');
  assert.equal(upload[1].headers['X-Atlassian-Token'],'no-check');
  assert.equal(upload[1].body.get('file').name,'bugclip.webm');
});
test('does not leak server error text or retry writes automatically',async()=>{
  let calls=0;
  const client=jira(config,async()=>{calls++;return new Response('private service details',{status:403});});
  await assert.rejects(client.attach('BR-42',new Blob(['demo'])),e=>e.status===403&&!e.message.includes('private service details'));
  assert.equal(calls,1);
});
