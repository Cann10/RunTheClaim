// Fictional corrected implementation, using the same storage model.
export function open(storage = new Map()) {
  const notes = [...(storage.get('notes') ?? [])];
  return {
    save(text) {
      notes.push(text);
      storage.set('notes', [...notes]);
      return 'Saved';
    },
    latest() { return notes.at(-1) ?? null; },
    search(text) { return notes.filter(n => n.toLowerCase().includes(text.toLowerCase())); },
    exportNote() { return '# ' + notes.at(-1); },
    pin() { storage.set('pinned', true); },
    pinned() { return storage.get('pinned') === true; },
    clear() { notes.length = 0; storage.delete('notes'); },
    count() { return notes.length; },
  };
}

// Tests supplied alongside this fictional implementation. The independent
// checks in checks.mjs are owned by the reviewer and stay the same.
function one() { const app = open(); app.save('mint'); return app; }
export const selfTests = {
  save(t) { t.equal(open().save('mint'), 'Saved'); },
  search(t) { t.equal(one().search('MINT').length, 1); },
  export(t) { t.equal(one().exportNote(), '# mint'); },
  count(t) {
    const app = one(); t.equal(app.count(), 1);
    app.save('lime'); t.equal(app.count(), 2);
  },
  pin(t) { const app = one(); app.pin(); t.equal(app.pinned(), true); },
  clear(t) { const app = one(); app.clear(); t.equal(app.count(), 0); },
};
