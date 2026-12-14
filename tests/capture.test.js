import test from 'node:test';
import assert from 'node:assert/strict';
import {browserPage,elementDetails,defaultParent,parentRules} from '../extension/capture.js';
import {jira} from '../extension/jira.js';
test('report context omits query, private path, page text and attributes',()=>{
  assert.equal(browserPage('https://qa.example.com/customer/123?token=secret#edit'),'https://qa.example.com');
  assert.equal(elementDetails({tag:'button',role:'button',bounds:[1,2,3,4],text:'customer 123',selector:'#private'}),'button · button · 화면 내 위치 1, 2, 3, 4');
  assert.equal(elementDetails({tag:'bad<tag>',bounds:[1,2,3,4]}),'');
});
test('default parents are isolated per QA site and Jira workspace',()=>{
  const alpha='https://alpha.atlassian.net', beta='https://beta.atlassian.net';
  const source='https://qa.example.com/order';
  const a=parentRules({},alpha,source,'a-1');
  const both=parentRules(a,beta,source,'b-2');
  assert.equal(defaultParent(both,alpha,source),'A-1');
  assert.equal(defaultParent(both,beta,source),'B-2');
  assert.equal(defaultParent(both,alpha,'https://other.example.com'),'');
  const removed=parentRules(both,alpha,source,'');
  assert.equal(defaultParent(removed,alpha,source),'');
  assert.equal(defaultParent(removed,beta,source),'B-2');
});
test('Jira image is sent as JPEG and never treated as a video',async()=>{
  const api=jira({site:'https://sample.atlassian.net',email:'test@example.com',token:'test'},async(_url,init)=>{
    assert.equal(init.body.get('file').name,'bugclip-1.jpg');
    return new Response('[]');
  });
  await api.attach('BUG-1',new Blob(['image'],{type:'image/jpeg'}));
});
