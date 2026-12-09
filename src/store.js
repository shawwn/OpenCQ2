// IndexedDB cache for the assets extracted from the player's own SWF, plus
// small localStorage helpers for settings and saves.

const DB_NAME = 'opencq2';
const STORE = 'assets';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAssets(pack) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(pack, 'pack');
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadAssets() {
  try {
    const db = await openDb();
    const pack = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get('pack');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return pack;
  } catch (e) {
    console.warn('asset cache unavailable', e);
    return null;
  }
}

export async function clearAssets() {
  const db = await openDb();
  await new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete('pack');
    tx.oncomplete = resolve;
    tx.onerror = resolve;
  });
  db.close();
}

export function getJson(key, fallback) {
  try {
    const v = localStorage.getItem('opencq2.' + key);
    return v == null ? fallback : JSON.parse(v);
  } catch (e) {
    return fallback;
  }
}

export function setJson(key, value) {
  try {
    if (value === undefined) localStorage.removeItem('opencq2.' + key);
    else localStorage.setItem('opencq2.' + key, JSON.stringify(value));
  } catch (e) {
    console.warn('save failed', e);
  }
}
