import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {buildSetupLink,parseSetupLink} from '../extension/handoff.js';
const dir=new URL('../fixtures/jira-setup-handoff/',import.meta.url);
const load=f=>JSON.parse(readFileSync(new URL(f,dir),'utf8'));
for(const f of readdirSync(dir).filter(f=>f.startsWith('build-'))){
  const fx=load(f);
  test('fixture: '+fx.name,()=>{
    const {config,...opts}=fx.input;
    const link=buildSetupLink(config,{...opts,now:fx.now});
    assert.equal(link,fx.expected);
    assert.deepEqual(parseSetupLink(link,{now:fx.now}).value?.site,config.site);
  });
}
for(const c of load('parse-cases.json').cases){
  test('fixture: 읽기 '+c.name,()=>assert.deepEqual(parseSetupLink(c.link,{now:c.now}),c.expected));
}
