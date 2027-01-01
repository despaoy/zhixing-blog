// A per-collection authority. A Web Lock orders callbacks, not the
// localStorage views of different renderers. Read/check/put all run in the
// SAME IDB transaction; its completion (not put success) is the receipt.
(() => {
  "use strict";
  function create(key) {
    const name = key + "-tx-v1", table = "data", row = "raw";
    let channel, cleanupPending = false;
    const listeners = new Set();
    try {
      channel = new BroadcastChannel(name);
      channel.onmessage = event => {
        if (event.data === "changed") for (const fn of listeners) fn();
      };
    } catch {} // Each activation, navigation and explicit operation also reads.
    const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
    const legacy = () => localStorage.getItem(key);
    function run(edit, {signal,oncommit} = {}) {
      return new Promise((resolve,reject) => {
        const cancelled = () => new DOMException("Draft operation cancelled","AbortError");
        if (signal?.aborted) { reject(cancelled()); return; }
        let req, db, tx, problem, value, imported, changed = false, done = false, rolledBackNoop = false;
        const abort = () => {
          problem = cancelled();
          if (tx) { try { tx.abort(); } catch {} }
          else finish(problem);
        };
        function finish(error) {
          if (done) return;
          done = true;
          signal?.removeEventListener("abort",abort);
          db?.close();
          if (error) { reject(error); return; }
          if (changed) {
            // Never touch the legacy key before commit. Never remove a
            // visibly different value (e.g. an old tab still writing).
            if (imported != null) {
              try {
                const left = legacy();
                if (left === imported) localStorage.removeItem(key);
                else cleanupPending = left !== null;
              } catch { cleanupPending = true; }
            }
            try { channel?.postMessage("changed"); } catch {}
            try { oncommit?.(); } catch {} // observer failures cannot undo a durable write
          }
          resolve(value);
        }
        function apply(old, store, first) {
          try {
            if (old === undefined) value = imported = legacy();
            else {
              if (typeof old !== "string") throw Error("Unexpected draft record");
              value = old;
              // An interrupted retirement may survive a restart. Surface it
              // without reading the legacy bytes or trusting them over IDB.
              try { cleanupPending = Object.prototype.hasOwnProperty.call(localStorage,key); } catch {}
            }
            if (signal?.aborted) throw cancelled();
            const next = edit?.(value);
            if (next !== undefined) {
              if (typeof next !== "string") throw Error("Unexpected draft serialization");
              store.put(next,row);
              value = next; changed = true;
            } else if (first) {
              // No successful mutation = no new schema or empty durable store.
              rolledBackNoop = true; tx.abort();
            }
          } catch (err) { problem = err; tx.abort(); }
        }
        signal?.addEventListener("abort",abort,{once:true});
        try { req = indexedDB.open(name,1); }
        catch (err) { finish(err); return; }
        req.onblocked = () => finish(Error("Draft database blocked"));
        req.onupgradeneeded = () => {
          db = req.result; tx = req.transaction;
          if (done) { tx.abort(); db.close(); return; }
          try {
            // Initialize AND edit atomically. A corrupt legacy source, failed
            // put, no-op import or abandoned form cannot leave a migration.
            if (!edit) {
              value = legacy(); rolledBackNoop = true; tx.abort(); return;
            }
            apply(undefined, db.createObjectStore(table), true);
          } catch (err) { problem = err; tx.abort(); }
        };
        req.onerror = () => finish(problem || (rolledBackNoop && req.error?.name === "AbortError" ? null : req.error || Error("Draft database open failed")));
        req.onsuccess = () => {
          db = req.result;
          if (done) { db.close(); return; }
          db.onversionchange = () => db.close();
          // Upgrade success is reported AFTER its transaction committed.
          if (tx) { finish(); return; }
          try {
            tx = edit ? db.transaction(table,"readwrite",{durability:"strict"}) : db.transaction(table,"readonly");
            tx.oncomplete = () => finish();
            tx.onabort = () => finish(problem || tx.error || Error("Draft transaction aborted"));
            const store = tx.objectStore(table), get = store.get(row);
            get.onsuccess = () => {
              // Every committed instance of this schema has one record, even
              // when its array is empty. A missing row is corruption, not
              // permission to resurrect an old localStorage copy.
              if (get.result === undefined) { problem = Error("Missing draft record"); tx.abort(); return; }
              apply(get.result,store,false);
            };
          } catch (err) { finish(err); }
        };
      });
    }
    return {read:() => run(), change:run, subscribe, get cleanupPending() { return cleanupPending; }};
  }
  globalThis.ZXDraftStore = Object.freeze({create});
})();
