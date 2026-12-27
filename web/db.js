// IndexedDB storage for user ROM packages and game saves.  Nothing here leaves
// the device: the stores are local to this origin.

const DB_NAME = 'paradise-web';
const DB_VERSION = 1;
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('此浏览器不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('roms')) {
        db.createObjectStore('roms', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('saves')) {
        const saves = db.createObjectStore('saves', { keyPath: 'id' });
        saves.createIndex('byRom', 'romId', { unique: false });
      }
    };
    req.onerror = () => reject(req.error || new Error('无法打开本地数据库'));
    req.onsuccess = () => resolve(req.result);
  });
  return dbPromise;
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('数据库操作失败'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('数据库事务失败'));
    tx.onabort = () => reject(tx.error || new Error('数据库事务被取消'));
  });
}

export async function putRom(rom) {
  const db = await openDb();
  const tx = db.transaction('roms', 'readwrite');
  tx.objectStore('roms').put(rom);
  await transactionDone(tx);
}

export async function getRom(id) {
  if (!id) return null;
  const db = await openDb();
  const tx = db.transaction('roms', 'readonly');
  return request(tx.objectStore('roms').get(id));
}

export async function listRoms() {
  const db = await openDb();
  const tx = db.transaction('roms', 'readonly');
  const all = await request(tx.objectStore('roms').getAll());
  return all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function deleteRom(id) {
  const db = await openDb();
  const tx = db.transaction(['roms', 'saves'], 'readwrite');
  tx.objectStore('roms').delete(id);
  const index = tx.objectStore('saves').index('byRom');
  const saves = await request(index.getAll(IDBKeyRange.only(id)));
  for (const save of saves) tx.objectStore('saves').delete(save.id);
  await transactionDone(tx);
}

export async function putSave(save) {
  const db = await openDb();
  const tx = db.transaction('saves', 'readwrite');
  tx.objectStore('saves').put(save);
  await transactionDone(tx);
}

export async function getSave(id) {
  if (!id) return null;
  const db = await openDb();
  const tx = db.transaction('saves', 'readonly');
  return request(tx.objectStore('saves').get(id));
}

export async function listSaves(romId) {
  const db = await openDb();
  const tx = db.transaction('saves', 'readonly');
  const index = tx.objectStore('saves').index('byRom');
  const all = await request(index.getAll(IDBKeyRange.only(romId)));
  return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function deleteSave(id) {
  const db = await openDb();
  const tx = db.transaction('saves', 'readwrite');
  tx.objectStore('saves').delete(id);
  await transactionDone(tx);
}

export async function renameSave(id, name) {
  const save = await getSave(id);
  if (!save) return false;
  save.name = name;
  save.updatedAt = Date.now();
  await putSave(save);
  return true;
}

export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      return await navigator.storage.persist();
    }
  } catch (_) { /* not supported */ }
  return false;
}

export async function storageEstimate() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      return await navigator.storage.estimate();
    }
  } catch (_) { /* not supported */ }
  return null;
}
