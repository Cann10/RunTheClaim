// Fictional AI implementation for the demo. Three intentional mistakes.
// A shared Map models local storage across two independent app instances.
export function open(storage = new Map()) {
  const notes = [...(storage.get('notes') ?? [])];
  return {
    save(text) {
      notes.push(text);
      return 'Saved'; // claims success, but never persists the updated notes
    },
    latest() { return notes.at(-1) ?? null; },
    search(text) { return notes.filter(n => n.includes(text)); },
    exportNote() { return notes.at(-1).toMarkdown(); }, // no such String method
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
  pin() { one().pin(); }, // runs without checking the result
  // No self-test for clear. The implementation does exist.
};
