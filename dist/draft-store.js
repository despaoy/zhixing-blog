// A per-collection authority. A Web Lock orders callbacks, not the
// localStorage views of different renderers. Read/check/put all run in the
// SAME IDB transaction; its completion (not put success) is the receipt.
(() => {
  "use strict";
  function create(key,{hasLegacy=true}={}) {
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
    const legacy = () => hasLegacy ? localStorage.getItem(key) : null;
    // A canonical database may coexist with an old renderer’s localStorage
    // copy. Report observations separately; there is no cross-store atomic
    // snapshot, clock or safe "latest wins" rule.
    function observation(authority,current) {
      let raw = null, legacyUnavailable = false;
      if (hasLegacy && authority !== "pre-migration") {
        // Do not load or even call getItem on a retired legacy value. An
        // own-key presence check also avoids consulting a stale renderer
        // reader when there is no separate recovery copy to inspect.
        try { if (Object.prototype.hasOwnProperty.call(localStorage,key)) raw = legacy(); }
        catch { legacyUnavailable = true; }
      }
      return {authority,current,legacy:raw,legacyUnavailable};
    }
    function run(edit, {signal,oncommit,inspect=false} = {}) {
      return new Promise((resolve,reject) => {
        const cancelled = () => new DOMException("Draft operation cancelled","AbortError");
        if (signal?.aborted) { reject(cancelled()); return; }
        let req, db, tx, problem, value, imported, changed = false, done = false, rolledBackNoop = false, canonical = false;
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
          if (inspect) {
            resolve(observation(canonical || changed ? "canonical" : "pre-migration",value)); return;
          }
          resolve(value);
        }
        function apply(old, store, first) {
          try {
            if (old === undefined) value = imported = legacy();
            else {
              if (typeof old !== "string") throw Error("Unexpected draft record");
              value = old; canonical = true;
              // An interrupted retirement may survive a restart. Surface it
              // without reading the legacy bytes or trusting them over IDB.
              try { cleanupPending = hasLegacy && Object.prototype.hasOwnProperty.call(localStorage,key); } catch {}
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
    const inspect = async () => {
      try { return await run(undefined,{inspect:true}); }
      catch { return observation("unavailable",null); }
    };
    return {read:() => run(), inspect, change:run, subscribe, get cleanupPending() { return cleanupPending; }};
  }
  function downloadRaw(downloadData,raw,stem,ext="txt") {
    if (typeof raw !== "string") return;
    if (!/\p{Surrogate}/u.test(raw)) {
      downloadData(raw,stem+"."+ext,ext==="json"?"application/json":"text/plain"); return;
    }
    // Blob string conversion cannot preserve unpaired UTF-16 code units.
    const bytes=new Uint8Array(raw.length*2);
    for(let i=0;i<raw.length;i++){const unit=raw.charCodeAt(i);bytes[2*i]=unit&255;bytes[2*i+1]=unit>>>8}
    downloadData(new Blob([bytes]),stem+".utf16le.bin","application/octet-stream");
  }
  globalThis.ZXDraftStore = Object.freeze({create,downloadRaw});
})();
