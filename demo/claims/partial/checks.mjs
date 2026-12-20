// Fixed coverage example: clear is declared but deliberately not run.
// The implementation is chosen by this trusted script, not by a JSON input.
import {record} from '../../../claims.mjs';
await record(import.meta.url, './notes.mjs', ({open, selfTests}) => {
  function one(text = 'mint') { const app = open(); app.save(text); return app; }
  const probes = {
    save(input) {
      const storage = new Map();
      open(storage).save(input);
      return open(storage).latest();
    },
    search(input) { return one().search(input).length; },
    export(input) { return one(input).exportNote(); },
    pin(input) { const app = one(input); app.pin(); return app.pinned(); },
    clear(input) {
      const storage = new Map();
      const app = open(storage); app.save(input); app.clear();
      return open(storage).count();
    },
    count(input) {
      const app = open();
      for (let i = 0; i < input; i++) app.save(String(i));
      return app.count();
    },
  };
  return Object.fromEntries(Object.entries(probes).filter(([id]) => id !== 'clear').map(([id, probe]) =>
    [id, {test: selfTests[id], probe, ...(id==='export'?{probeOrigin:'application_call'}:{})}]));
});
