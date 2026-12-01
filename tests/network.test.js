import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {networkSnapshot,describeNetwork} from '../extension/network.js';

test('samples only selected timeframe Fetch/XHR and does not return request details',()=>{
  const entry=(initiatorType,startTime,responseStatus)=>({initiatorType,startTime,responseStatus,name:'https://private.invalid/reset?token=secret'});
  const ctx={
    performance:{timeOrigin:1000,getEntriesByType:()=>[
      entry('fetch',1,500),entry('img',20,500),entry('fetch',20,404),
      entry('xmlhttprequest',21,503),entry('fetch',22,0),entry('fetch',23,204)
    ]},
    navigator:{onLine:true,connection:{effectiveType:'4g'}}
  };
  const result=vm.runInNewContext('('+networkSnapshot.toString()+')(1010)',ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{online:true,effective:'4g',observed:4,clientErrors:1,serverErrors:1,unknown:1});
  assert(!JSON.stringify(result).includes('secret'));
  assert.match(describeNetwork(result),/HTTP 4xx: 1건/);
});
