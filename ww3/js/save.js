/** Browser saves. IndexedDB first, localStorage if the database is blocked. */

const DB = "high-command";
const STORE = "slots";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSlot(name, data) {
  const payload = JSON.stringify(data);
  try {
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(payload, name);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    localStorage.setItem("hc-slot:" + name, payload);
  }
}

export async function loadSlot(name) {
  try {
    const db = await open();
    const payload = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(name);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (payload) return JSON.parse(payload);
  } catch { /* fall through */ }
  const raw = localStorage.getItem("hc-slot:" + name);
  return raw ? JSON.parse(raw) : null;
}

export async function listSlots() {
  const names = new Set();
  try {
    const db = await open();
    const keys = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    for (const key of keys) names.add(String(key));
  } catch { /* ignore */ }
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith("hc-slot:")) names.add(key.slice(8));
  }
  return [...names];
}

export function downloadScenario(data, filename) {
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
