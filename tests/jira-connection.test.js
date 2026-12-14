import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {connect,jira,base,parentCandidates} from '../extension/jira.js';

const dir=new URL('../fixtures/jira-connection/',import.meta.url);
const load=f=>JSON.parse(readFileSync(new URL(f,dir),'utf8'));
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});

for(const file of readdirSync(dir).filter(f=>f.startsWith('base-'))){
  const fx=load(file);
  test('fixture: '+fx.name,async()=>{
    const calls=[];
    const transport=async url=>{
      if(url.startsWith(fx.site+'/_edge/tenant_info')){calls.push('tenantInfo');return json(fx.responses.tenantInfo.body,fx.responses.tenantInfo.status);}
      if(url.startsWith(fx.site+'/rest/api/3/myself')){calls.push('site:myself');return fx.responses.site===200?json({accountId:'abc'}):new Response('secret detail',{status:fx.responses.site});}
      if(url.startsWith(fx.site+'/rest/')){calls.push('site:projects');return json({values:[{id:'10'}],isLast:true});}
      if(url.startsWith('https://api.atlassian.com/ex/jira/')){calls.push('gateway');return fx.responses.gateway===200?json({values:[{id:'10'}],isLast:true}):new Response('secret detail',{status:fx.responses.gateway});}
      throw new Error('unexpected '+url);
    };
    const config={site:fx.site,email:'qa@example.com',token:'dummy'};
    if(fx.expected.error){
      await assert.rejects(connect(config,transport),e=>e.message===fx.expected.error&&!e.message.includes('secret'));
    }else{
      const r=await connect(config,transport);
      assert.equal(r.base,fx.expected.base);
      assert.deepEqual(r.projects.map(p=>p.id),['10']);
    }
    assert.deepEqual(calls,fx.expected.calls);
  });
}

test('fixture: parents-order',()=>{
  const fx=load('parents-order.json');
  assert.deepEqual(parentCandidates(fx.input.issues),fx.expected);
});

test('base accepts only site origins or gateway with uuid',()=>{
  const g='https://api.atlassian.com/ex/jira/0f9c2a6e-1b3d-4e5f-8a7b-9c0d1e2f3a4b';
  assert.equal(base(g),g);
  assert.equal(base('https://demo.atlassian.net'),'https://demo.atlassian.net');
  for(const v of ['https://api.atlassian.com/ex/jira/x','https://api.atlassian.com/ex/jira/'+g.slice(-36)+'/x','https://evil.example'])
    assert.throws(()=>base(v),v);
});

test('gateway client sends create and attach to gateway paths and never retries writes',async()=>{
  const g='https://api.atlassian.com/ex/jira/0f9c2a6e-1b3d-4e5f-8a7b-9c0d1e2f3a4b';
  const calls=[];
  const client=jira({site:'https://demo.atlassian.net',base:g,email:'qa@example.com',token:'t'},async(url,init)=>{
    calls.push(url);
    return init.method==='POST'&&url.endsWith('/issue')?json({key:'QA-1'}):new Response('x',{status:401});
  });
  assert.equal((await client.create({project:'1',type:'2',title:'t',description:{}})).key,'QA-1');
  await assert.rejects(client.attach('QA-1',new Blob(['a'],{type:'image/jpeg'})),e=>e.status===401);
  assert.deepEqual(calls,[g+'/rest/api/3/issue',g+'/rest/api/3/issue/QA-1/attachments']);
});

test('parents queries search/jql for a numeric project only',async()=>{
  const urls=[];
  const client=jira({site:'https://demo.atlassian.net',email:'a@b.c',token:'t'},async url=>{urls.push(url);return json({issues:[]});});
  assert.deepEqual(await client.parents('10001'),[]);
  const u=new URL(urls[0]);
  assert.equal(u.pathname,'/rest/api/3/search/jql');
  assert.match(u.searchParams.get('jql'),/^project = 10001 AND statusCategory != Done/);
  assert.equal(u.searchParams.get('maxResults'),'50');
  await assert.rejects(client.parents('1 OR 1=1'),/프로젝트/);
  assert.equal(urls.length,1);
});

test('fixture: recent-first',async()=>{
  const {rememberRecent,withRecent}=await import('../extension/jira.js');
  const fx=load('recent-first.json');
  let list=fx.remember.start;for(const item of fx.remember.add)list=rememberRecent(list,item);
  assert.deepEqual(list.map(x=>x.key),fx.remember.expectedKeys);
  const r=withRecent(fx.merge.candidates,list,fx.merge.project);
  assert.deepEqual({recent:r.recent.map(x=>x.key),rest:r.rest.map(x=>x.key)},fx.merge.expected);
  assert(!JSON.stringify(list).includes('token'));
});
