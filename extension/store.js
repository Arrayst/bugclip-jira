async function database() {
  return new Promise((ok, bad) => {
    const req = indexedDB.open('bugclip', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips');
    req.onerror = () => bad(req.error);
    req.onsuccess = () => ok(req.result);
  });
}
export async function clip(method, value, key = 'latest') {
  const db = await database();
  try {
    return await new Promise((ok, bad) => {
      const t = db.transaction('clips', method === 'get' ? 'readonly' : 'readwrite');
      const s = t.objectStore('clips');
      const r = method === 'put' ? s.put(value, key) : s[method](key);
      if(method==='put'&&key.startsWith('quick-')){
        const now=Date.now();
        const cursor=s.openCursor(IDBKeyRange.bound('quick-','quick-\uffff'));
        const keep=[];
        cursor.onsuccess=()=>{
          const item=cursor.result;
          if(item){
            const captured=item.value.capturedAt??0;
            if(now-captured>86400000)item.delete();
            else keep.push([item.key,captured]);
            item.continue();
          }else{
            keep.sort((a,b)=>b[1]-a[1]);
            for(const [old] of keep.slice(8))s.delete(old);
          }
        };
      }
      t.oncomplete = () => ok(r.result);
      t.onabort = t.onerror = () => bad(t.error ?? r.error);
    });
  } finally { db.close(); }
}
