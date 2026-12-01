import test from 'node:test';
import assert from 'node:assert/strict';

test('launcher allows a registered origin only and opens a report only for a foreground top frame',async()=>{
  let listener, spec, allowed=true;
  const local={launcherSites:[]}, opened=[];
  const hook={addListener(){}};
  const tab={id:4,active:true,url:'http://localhost:8765/demo.html',windowId:2,index:1};
  const base='chrome-extension://sample/';
  globalThis.chrome = {
    runtime:{id:'sample',getURL:p=>base+p,onInstalled:hook,onStartup:hook,onMessage:{addListener:f=>{listener=f;}}},
    permissions:{contains:async ({origins})=>allowed&&origins[0]==='http://localhost/*',onRemoved:hook},
    storage:{local:{get:async()=>local,set:async data=>{Object.assign(local,data);}},session:{set:async data=>{Object.assign(local,data);}}},
    tabs:{get:async()=>({...tab}),create:async data=>{opened.push(data);}},
    scripting:{getRegisteredContentScripts:async()=>spec?[spec]:[],registerContentScripts:async([x])=>{spec=x;},
      updateContentScripts:async([x])=>{spec=x;},unregisterContentScripts:async()=>{spec=undefined;},executeScript:async()=>[]}
  };
  await import('../extension/worker.js');
  const popup={id:'sample',url:base+'popup.html'};
  const page=()=>({id:'sample',url:tab.url,tab:{id:4},frameId:0});
  function send(action,sender,data={}){
    return new Promise(resolve=>{
      if(listener({to:'worker',action,...data},sender,resolve)!==true)resolve(undefined);
    });
  }
  assert.equal((await send('launcherAllowed',page())).enabled,false);
  assert.equal((await send('launcherSet',popup,{enabled:true,tabId:4,origin:'http://localhost:8765'})).ok,true);
  assert.deepEqual(spec.matches,['http://localhost/*']);
  assert.equal((await send('launcherAllowed',page())).enabled,true);
  assert.equal(await send('launcherOpen',{...page(),frameId:1}),undefined);
  tab.active=false;
  assert.equal((await send('launcherOpen',page())).ok,false);
  tab.active=true;tab.url='http://localhost:8766/demo.html';
  assert.equal((await send('launcherOpen',page())).ok,false);
  tab.url='http://localhost:8765/demo.html';allowed=false;
  assert.equal((await send('launcherOpen',page())).ok,false);
  allowed=true;
  assert.equal((await send('launcherOpen',page())).ok,true);
  assert.equal(opened.length,1);
  assert.match(opened[0].url,/report\.html#quick-[0-9a-f-]{36}$/);
  assert.deepEqual(local[opened[0].url.split('#')[1]],{kind:'text',page:'http://localhost:8765',element:''});
  assert.equal((await send('launcherPick',page(),{element:{tag:'button',bounds:[5,10,60,20],text:'private'}})).ok,true);
  assert.deepEqual(local[opened[1].url.split('#')[1]],{kind:'text',page:'http://localhost:8765',element:'button · 화면 내 위치 5, 10, 60, 20'});
  assert.equal((await send('launcherSet',popup,{enabled:false,tabId:4,origin:'http://localhost:8765'})).ok,true);
  assert.equal(spec,undefined);
  assert.equal((await send('launcherAllowed',page())).enabled,false);
});
