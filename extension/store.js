async function database() {
  return new Promise((ok, bad) => {
    const req = indexedDB.open('bugclip', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('clips');
    req.onerror = () => bad(req.error);
    req.onsuccess = () => ok(req.result);
  });
}
export async function clip(method, value) {
  const db = await database();
  try {
    return await new Promise((ok, bad) => {
      const t = db.transaction('clips', method === 'get' ? 'readonly' : 'readwrite');
      const s = t.objectStore('clips');
      const r = method === 'put' ? s.put(value, 'latest') : s[method]('latest');
      t.oncomplete = () => ok(r.result);
      t.onabort = t.onerror = () => bad(t.error ?? r.error);
    });
  } finally { db.close(); }
}
