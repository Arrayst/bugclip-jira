import {safePage,issueKey} from './jira.js';
export function browserPage(raw){
  try {const u=new URL(raw);return safePage(raw)?u.origin:'';}catch{return '';}
}
export function elementDetails(data){
  const tag=String(data?.tag??'').toLowerCase();
  if(!/^[a-z][a-z0-9-]{0,40}$/.test(tag))return '';
  const v=data?.bounds;
  if(!Array.isArray(v)||v.length!==4||v.some(n=>!Number.isInteger(n)||Math.abs(n)>1000000))return '';
  const role=['button','link','checkbox','dialog','textbox','tab','menuitem'].includes(data.role)?' · '+data.role:'';
  return tag+role+' · 화면 내 위치 '+v.join(', ');
}
export function defaultParent(rules,jiraSite,source){
  try {const key=rules?.[safePage(source)]?.[jiraSite];return key?issueKey(key):'';}catch{return '';}
}
export function parentRules(rules,jiraSite,source,key){
  const origin=safePage(source);
  if(!origin)throw new Error('일반 웹 사이트에서 먼저 리포트를 열어 주세요.');
  const all={...rules};
  const targets={...all[origin]};
  if(key)targets[jiraSite]=issueKey(key);
  else delete targets[jiraSite];
  if(Object.keys(targets).length)all[origin]=targets;
  else delete all[origin];
  return all;
}
