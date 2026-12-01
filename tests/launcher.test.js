import test from 'node:test';
import assert from 'node:assert/strict';
import {launcherOrigin,launcherPattern,launcherOrigins} from '../extension/launcher-sites.js';

test('launcher ignores unsupported and credential-bearing URLs',()=>{
  for(const url of ['chrome://settings','file:///tmp/test.html','https://u:p@example.com','<all_urls>','https://*.example.com']){
    if(url.includes('*'))assert.equal(launcherPattern(url),'');
    else assert.equal(launcherOrigin(url),'');
  }
});

test('launcher uses scoped host patterns and keeps an exact origin allowlist',()=>{
  const a='http://127.0.0.1:8765',b='http://127.0.0.1:8766';
  assert.equal(launcherOrigin(a+'/demo.html?secret=abc'),a);
  assert.equal(launcherPattern(a),'http://127.0.0.1/*');
  assert.deepEqual(launcherOrigins([a,a,'https://*.example.com','https://qa.example.com/path',null]),[a]);
  assert.equal(launcherOrigins([a]).includes(b),false);
});
