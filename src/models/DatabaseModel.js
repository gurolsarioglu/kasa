export class DatabaseModel {
    constructor() {
        this.db = null;
        this.ready = false;
    }

    init() {
        return new Promise(resolve => {
            const req = indexedDB.open('PumpScanPro', 1);

            req.onupgradeneeded = e => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('trades')) {
                    const ts = db.createObjectStore('trades', { keyPath: 'id' });
                    ts.createIndex('by_date', 'date', { unique: false });
                }
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }
            };

            req.onsuccess = e => {
                this.db = e.target.result;
                this.ready = true;
                resolve(true);
            };

            req.onerror = () => {
                console.warn('[DB] IndexedDB kullanılamıyor, localStorage kullanılıyor');
                resolve(false);
            };
        });
    }

    _store(name, mode) {
        if (!this.ready || !this.db) return null;
        return this.db.transaction(name, mode).objectStore(name);
    }

    getAllTrades() {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readonly');
            if (!s) { resolve([]); return; }
            const r = s.getAll();
            r.onsuccess = () => resolve(r.result || []);
            r.onerror   = () => reject(r.error);
        });
    }

    putTrade(trade) {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.put(trade);
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    deleteTrade(id) {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.delete(id);
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    clearTrades() {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.clear();
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    getSetting(key, def = null) {
        return new Promise(resolve => {
            const s = this._store('settings', 'readonly');
            if (!s) { resolve(def); return; }
            const r = s.get(key);
            r.onsuccess = () => resolve(r.result ? r.result.value : def);
            r.onerror   = () => resolve(def);
        });
    }

    setSetting(key, value) {
        return new Promise((resolve, reject) => {
            const s = this._store('settings', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.put({ key, value });
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }
}

export const dbModel = new DatabaseModel();
