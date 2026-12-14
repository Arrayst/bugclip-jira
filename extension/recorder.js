import {clip} from './store.js';
import {pickVideoType} from './report-format.js';
let current;
const state = (recording, error) => chrome.runtime.sendMessage({to:'worker',action:'recordState',recording,error}).catch(()=>{});
async function start({streamId,page,tabId}) {
  if(current)throw new Error('이미 녹화 중이에요.');
  const stream=await navigator.mediaDevices.getUserMedia({
    audio:false,video:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:streamId,maxWidth:1600,maxHeight:1000,maxFrameRate:20}}
  });
  let media;
  try {
    const videoType=pickVideoType(t=>MediaRecorder.isTypeSupported(t));
    media=new MediaRecorder(stream,{mimeType:videoType.recorder,videoBitsPerSecond:1000000});
    const chunks=[];
    let bytes=0, timer, invalid=false;
    const extras={};
    const started=Date.now();
    media.ondataavailable=e=>{
      if(e.data.size){chunks.push(e.data);bytes+=e.data.size;}
      if(bytes>30*1024*1024&&media.state==='recording')media.stop();
    };
    const done=new Promise((resolve,reject)=>{
      media.onerror=()=>{invalid=true;};
      media.onstop=async()=>{
        clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());
        try{
          if(invalid||!bytes)throw new Error('녹화 파일을 만들지 못했어요.');
          await clip('put',{blob:new Blob(chunks,{type:videoType.blob}),page,started,ms:Date.now()-started,...extras});
          await state(false);
          resolve();
        } catch(e){
          await state(false,e.message);
          reject(e);
        } finally {
          current=undefined;
        }
      };
    });
    done.catch(()=>{});
    media.start(500);
    current={media,done,tabId,page,started,extras};
    timer=setTimeout(()=>{if(media.state==='recording')media.stop();},120000);
    await state(true);
  }catch(e){stream.getTracks().forEach(t=>t.stop());throw e;}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(m?.to!=='recorder'||s.id!==chrome.runtime.id)return;
  (async()=>{
    if(m.action==='status')return {recording:!!current,tabId:current?.tabId,page:current?.page,started:current?.started};
    if(m.action==='start') await start(m);
    else if(m.action==='stop'&&current){const {media,done,extras}=current;extras.network=m.network;extras.networkUnavailable=m.networkUnavailable;if(media.state==='recording')media.stop();await done;}
  })().then(data=>reply({ok:true,...data}),e=>reply({ok:false,error:e.message}));
  return true;
});
