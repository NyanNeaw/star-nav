/* Saved results, kept on this phone (IndexedDB): the answer, the solver's
   record of how it got there (for the method view, offline), and a small
   copy of the picture. Nothing leaves the phone. */
const DB = 'starnav', ST = 'results';
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, bad) => { const t = d.transaction(ST, mode); const r = fn(t.objectStore(ST)); t.oncomplete = () => ok(r && r.result); t.onerror = () => bad(t.error); }); };
export const saveResult = rec => tx('readwrite', s => s.add({ ...rec, savedAt: Date.now() }));
export const listResults = () => tx('readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.savedAt - x.savedAt));
export const getResult = id => tx('readonly', s => s.get(id));
export const deleteResult = id => tx('readwrite', s => s.delete(id));
