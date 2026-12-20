/* UI only. The packager puts the shared rtcCore and rtcView in this same script. */
(() => {
  'use strict';
  if (typeof rtcCore === 'undefined' ||
      typeof rtcView === 'undefined' ||
      typeof rtcSamples === 'undefined' ||
      typeof rtcSamples.before !== 'string' ||
      typeof rtcSamples.after !== 'string' ||
      typeof atob !== 'function' ||
      typeof rtcCore.parseStateInkExport !== 'function' ||
      typeof rtcCore.compareStateInkData !== 'function' ||
      typeof rtcView.stateInkPairPresentation !== 'function' ||
      !Number.isInteger(rtcCore.maxStateInkBytes) ||
      rtcCore.maxStateInkBytes <= 0) return;

  const $ = (id) => document.getElementById(id);
  const el = {
    sampleMode: $('mode-sample'), ownMode: $('mode-own'), workflow: $('workflow'),
    before: $('before'), after: $('after'), transition: $('transition'),
    beforeTitle: $('before-title'), beforeTitleLabel: $('before-title-label'),
    afterTitleLabel: $('after-title-label'), beforeOwn: $('before-own'), afterOwn: $('after-own'),
    ownLock: $('own-lock'), unlockWrap: $('unlock-wrap'), ownAfterActions: $('own-after-actions'),
    scopeHelp: $('scope-help'), sampleBefore: $('sample-before'), sampleBeforeOrder: $('sample-before-order'),
    sampleBeforeDirection: $('sample-before-direction'), sampleSwap: $('sample-swap'),
    sampleOptions: $('sample-options'), sampleExpectReverse: $('sample-expect-reverse'),
    sampleExpectForward: $('sample-expect-forward'), sampleActions: $('sample-actions'),
    sampleAfterPair: $('sample-after-pair'), sampleAfterSame: $('sample-after-same'),
    from: $('expect-from'), to: $('expect-to'), fields: $('scope-fields'),
    lock: $('lock'), unlock: $('unlock'), lockedText: $('locked-scope'), scopePreview: $('scope-preview'),
    beforeHelp: $('before-help'), afterHelp: $('after-help'),
    clearAfter: $('clear-after'), reset: $('reset'), status: $('status'),
    result: $('result'), resultTitle: $('result-title'), resultScope: $('result-scope'),
    resultOrigin: $('result-origin'), resultObserved: $('result-observed'),
    sampleResultActions: $('sample-result-actions'), sampleCompareAgain: $('sample-compare-again'),
    sampleToOwn: $('sample-to-own'),
    rows: $('result-rows'), resultNext: $('result-next'), resultLimit: $('result-limit'),
    pass: $('count-pass'), review: $('count-review'), unverified: $('count-unverified')
  };
  if (Object.values(el).some((element) => !element)) return;

  const caps = rtcCore.maxStateInkBytes;
  const beforeDescription = '端末内で読み取ります。書き出したファイルは変更しません。';
  const beforeError = '前のJSONを読み取れませんでした。StateInkの書き出し直後のJSONを選び直してください。';
  const afterError = '後のJSONを読み取れませんでした。StateInkの書き出し直後のJSONを選び直してください。';
  const lockedHelp = 'ファイルを選ぶと、この固定した条件で端末内だけで照合します。';
  let older = null;        // { data: maps from core, bytes: bounded local contents }
  let frozen = null;       // Immutable, completed before the second picker is enabled.
  let generation = 0;      // An older File.arrayBuffer() completion cannot restore a result.
  let mode = null;
  let sampleReversed = false;
  let sampleRecovery = null;

  // Fixed, synthetic-fixture StateInk exports. This intent is made explicit
  // by the person clicking a direction, independently of the later export.
  const sampleEdge = 'qa-link';
  const sampleA = 'qa-a';
  const sampleB = 'qa-b';
  const ownScopeHelp = '前のファイルから対象を選び、後のファイルを開く前に期待する向きを決めます。';
  const sampleScopeHelp = 'この見本の課題は A → B を B → A に直すこと。どちらを期待するか、後と比べる前に固定します。';
  const waitingForScope = '先に比較の条件を固定してください。';

  function announce(message, tone) {
    el.status.dataset.tone = tone || '';
    el.status.textContent = message;
  }

  function option(id, label) {
    const element = document.createElement('option');
    element.value = id;
    element.textContent = label;
    return element;
  }

  function fillSelect(select, placeholder, choices) {
    select.replaceChildren(option('', placeholder));
    const fragment = document.createDocumentFragment();
    for (const [id, label] of choices) fragment.append(option(id, label));
    select.append(fragment);
    select.value = '';
  }

  function stateLabel(id) {
    return displayName(older.data, id) + '（ID: ' + id + '）';
  }

  function labeledDirection(from, to) {
    return stateLabel(from) + ' → ' + stateLabel(to);
  }

  function showDraftIntent(edge) {
    const ready = mode === 'own' && Boolean(edge) && !el.lock.disabled;
    el.scopePreview.hidden = !ready;
    el.scopePreview.textContent = '';
    el.scopePreview.dataset.tone = '';
    if (!ready) return;
    const {value: from} = el.from;
    const {value: to} = el.to;
    const sameDirection = edge.from === from && edge.to === to;
    el.scopePreview.textContent = '前のJSONで読んだ向き：' + labeledDirection(edge.from, edge.to) +
      '。固定前の期待：' + labeledDirection(from, to) + '。' +
      (sameDirection ? ' 前と同じ向きです。前のファイルか指定した期待を確認してください。' : '');
    if (sameDirection) el.scopePreview.dataset.tone = 'check';
  }

  function dropResult() {
    el.result.hidden = true;
    el.resultTitle.textContent = '';
    el.resultScope.textContent = '';
    el.resultOrigin.textContent = '';
    el.resultObserved.textContent = '';
    el.resultObserved.hidden = true;
    el.sampleResultActions.hidden = true;
    sampleRecovery = null;
    el.rows.replaceChildren();
    el.resultNext.textContent = '';
    el.resultLimit.textContent = '';
    el.pass.textContent = '';
    el.review.textContent = '';
    el.unverified.textContent = '';
  }

  function dropAfter() {
    el.after.value = '';
    el.after.removeAttribute('aria-busy');
    el.clearAfter.hidden = true;
    dropResult();
  }

  function applyControls() {
    const hasEdges = Boolean(older?.data.edges.size);
    const selectedEdge = older?.data.edges.get(el.transition.value);
    const hasTransition = Boolean(selectedEdge);
    const hasFrom = Boolean(older?.data.states.has(el.from.value));
    const hasTo = Boolean(older?.data.states.has(el.to.value));
    el.fields.disabled = !hasEdges || frozen !== null;
    el.transition.disabled = !hasEdges || frozen !== null;
    el.from.disabled = !hasTransition || frozen !== null;
    el.to.disabled = !hasTransition || frozen !== null;
    el.lock.hidden = frozen !== null;
    el.lock.disabled = !hasTransition || !hasFrom || !hasTo || el.from.value === el.to.value || frozen !== null;
    showDraftIntent(selectedEdge);
    el.unlockWrap.hidden = frozen === null;
    el.unlock.disabled = frozen === null;
    el.lockedText.hidden = frozen === null;
    el.after.disabled = mode !== 'own' || frozen === null;
    const demo = mode === 'sample';
    el.sampleOptions.hidden = !demo || frozen !== null;
    el.sampleExpectReverse.disabled = el.sampleExpectForward.disabled = !demo || !older || frozen !== null;
    el.sampleAfterPair.disabled = el.sampleAfterSame.disabled = !demo || frozen === null;
    el.afterHelp.textContent = frozen ? (demo ?
      '組になる見本と同じ「前」で、判定の差を比べられます。' : lockedHelp) : waitingForScope;
    if (frozen) {
      el.lockedText.textContent = demo ? '付属の見本｜固定した期待：' +
        displayName(older.data, frozen.from) + ' → ' + displayName(older.data, frozen.to) :
        '固定した遷移：' + frozen.transition +
        '。固定した期待：' + labeledDirection(frozen.from, frozen.to);
    } else el.lockedText.textContent = '';
  }

  function emptyMenus() {
    fillSelect(el.transition, '前のJSONを選ぶと候補が出ます', []);
    fillSelect(el.from, '移動元を選ぶ', []);
    fillSelect(el.to, '移動先を選ぶ', []);
  }

  function populateOlderMenus() {
    const data = older.data;
    const edges = [];
    for (const [id, edge] of data.edges) {
      const event = typeof edge.event === 'string' && edge.event.trim() ? edge.event : 'イベントなし';
      const from = data.states.get(edge.from)?.name || '名前なし';
      const to = data.states.get(edge.to)?.name || '名前なし';
      edges.push([id, event + '｜' + from + ' → ' + to + '（遷移ID: ' + id + '）']);
    }
    fillSelect(el.transition, edges.length ? '対象の遷移を選ぶ' : '対象の遷移がありません', edges);
    transitionChanged(false);
  }

  const orderText = (a, b) => a === b ? 0 : a < b ? -1 : 1;

  function transitionChanged(onInput = true) {
    const edge = older?.data.edges.get(el.transition.value);
    // A native select should not move a state's position merely because the
    // first file contains the opposite arrow or lists its states differently.
    const endpoints = edge ? [...new Set([edge.from, edge.to])]
      .sort((a,b) => orderText(displayName(older.data,a),displayName(older.data,b)) || orderText(a,b))
      .map(id => [id, stateLabel(id)]) : [];
    fillSelect(el.from, '移動元を選ぶ', endpoints);
    fillSelect(el.to, '移動先を選ぶ', endpoints);
    if (onInput && mode === 'own') editChoice(false);
    if (edge?.from === edge?.to && edge) {
      announce('同じ状態に戻る矢印は反転比較の対象外です。別の遷移を選んでください。', 'hold');
    }
  }

  class LocalInputError extends Error {}
  class LocalSizeError extends Error {}
  async function readFile(file, side) {
    if (!file || file.size <= 0 || file.size > caps) throw new LocalSizeError();
    const bytes = new Uint8Array(await file.arrayBuffer());
    let data;
    try { data = rtcCore.parseStateInkExport(bytes, side, false); }
    catch(error) { throw new LocalInputError(error.message); }
    if (!(data?.states instanceof Map) || !(data?.edges instanceof Map)) throw new Error('Invalid input');
    return { bytes, data };
  }

  function sizeExplanation(error, message) {
    if (error instanceof LocalInputError) return error.message;
    return error instanceof LocalSizeError ? '空ではない、上限 ' +
      caps.toLocaleString('ja-JP') + ' バイト以内のJSONを選んでください。' : message;
  }

  function bytesAreIdentical(a, b) {
    if (a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i += 1) if (a[i] !== b[i]) return false;
    return true;
  }

  function displayName(data, id) {
    const name = data.states.get(id)?.name;
    return typeof name === 'string' && name.trim() ? name : '名前なし';
  }

  function sampleDirection(snapshot) {
    const edge = snapshot.data.edges.get(sampleEdge);
    if (!edge) throw new Error('Incomplete bundled pair');
    return displayName(snapshot.data, edge.from) + ' → ' + displayName(snapshot.data, edge.to);
  }

  function sampleSnapshot(key, side) {
    const bytes = Uint8Array.from(atob(rtcSamples[key]), character => character.charCodeAt(0));
    return {bytes, data: rtcCore.parseStateInkExport(bytes, side, false)};
  }

  function resetComparison() {
    ++generation;
    older = null;
    frozen = null;
    el.before.value = '';
    el.before.removeAttribute('aria-busy');
    el.beforeHelp.textContent = beforeDescription;
    el.reset.hidden = true;
    dropAfter();
    emptyMenus();
  }

  function loadSampleBefore() {
    resetComparison();
    el.sampleBeforeOrder.textContent = sampleReversed ? '付属の見本｜前後を逆にした対照' : '付属の見本｜もとの順序';
    el.sampleSwap.textContent = sampleReversed ? '前後を元に戻す' : '前後を入れ替える';
    el.sampleBeforeDirection.textContent = '';
    try {
      const parsed = sampleSnapshot(sampleReversed ? 'after' : 'before', 'before');
      el.sampleBeforeDirection.textContent = '「前」のJSONにある向き：' + sampleDirection(parsed);
      older = parsed;
      announce('付属の見本の「前」を読みました。期待する向きを選んでください。');
    } catch {
      announce('付属の見本を読み取れませんでした。配布されたHTMLを開き直してください。', 'hold');
    }
    applyControls();
  }

  function startMode(nextMode) {
    if (mode === nextMode) return;
    mode = nextMode;
    sampleReversed = false;
    const demo = mode === 'sample';
    el.sampleMode.setAttribute('aria-pressed', String(demo));
    el.ownMode.setAttribute('aria-pressed', String(!demo));
    el.workflow.hidden = false;
    el.beforeTitleLabel.textContent = demo ? '付属の見本の「前」を見る' : '前のファイルを選ぶ';
    el.afterTitleLabel.textContent = demo ? '後にする見本を選んで照合' : '後のファイルを選ぶ';
    el.beforeOwn.hidden = el.fields.hidden = el.ownLock.hidden =
      el.afterOwn.hidden = el.ownAfterActions.hidden = demo;
    el.sampleBefore.hidden = el.sampleActions.hidden = !demo;
    el.scopeHelp.textContent = demo ? sampleScopeHelp : ownScopeHelp;
    if (demo) {
      loadSampleBefore();
      el.beforeTitle.focus();
    } else {
      resetComparison();
      el.sampleBeforeOrder.textContent = '';
      el.sampleBeforeDirection.textContent = '';
      applyControls();
      announce('自分のファイルを比べます。まず前のJSONを選んでください。');
      el.before.focus();
    }
  }

  function swapSample() {
    if (mode !== 'sample') return;
    sampleReversed = !sampleReversed;
    loadSampleBefore();
    el.beforeTitle.focus();
  }

  function beforeChanged() {
    if (mode !== 'own') return;
    const token = ++generation;
    const file = el.before.files?.[0];
    older = null;
    frozen = null;
    dropAfter();
    emptyMenus();
    el.before.removeAttribute('aria-busy');
    el.beforeHelp.textContent = beforeDescription;
    el.reset.hidden = !file;
    applyControls();
    if (!file) {
      announce('まず前のJSONを選んでください。');
      return;
    }
    el.before.setAttribute('aria-busy', 'true');
    el.beforeHelp.textContent = '前のJSONを読み取っています。';
    announce('前のJSONを読み取っています。');
    readFile(file, 'before').then((parsed) => {
      if (token !== generation) return;
      older = parsed;
      populateOlderMenus();
      applyControls();
      el.before.removeAttribute('aria-busy');
      el.beforeHelp.textContent = parsed.data.edges.size ?
        '前のJSONを読み取りました。下で対象の遷移と期待する向きを選んでください。' :
        '照合できる遷移がありません。別の前のJSONを選んでください。';
      announce(el.beforeHelp.textContent, parsed.data.edges.size ? '' : 'hold');
    }).catch((error) => {
      if (token !== generation) return;
      el.before.removeAttribute('aria-busy');
      el.beforeHelp.textContent = sizeExplanation(error, beforeError);
      announce(el.beforeHelp.textContent, 'hold');
    });
  }

  function editChoice(clearDirection) {
    ++generation;
    frozen = null;
    dropAfter();
    if (clearDirection) {
      el.from.value = '';
      el.to.value = '';
    }
    applyControls();
    if (el.from.value && el.to.value && el.from.value === el.to.value) {
      announce('移動元と移動先は別の状態を選んでください。', 'hold');
    } else if (!el.lock.disabled) {
      announce('期待する向きを確認し、条件を固定してください。');
    } else {
      announce('対象の遷移と、期待する移動元・移動先を選んでください。');
    }
  }

  function lock() {
    if (mode !== 'own' || el.lock.disabled || !older) return;
    ++generation;
    dropAfter();
    frozen = Object.freeze({
      transition: el.transition.value, from: el.from.value, to: el.to.value
    });
    applyControls();
    announce('比較条件を固定しました。後のJSONを選んでください。');
    el.after.focus();
  }

  function lockSample(expectReverse) {
    if (mode !== 'sample' || !older || frozen) return;
    ++generation;
    dropAfter();
    frozen = Object.freeze({
      transition: sampleEdge, from: expectReverse ? sampleB : sampleA, to: expectReverse ? sampleA : sampleB
    });
    applyControls();
    announce('見本の期待を固定しました。照合する見本を選んでください。');
    el.sampleAfterPair.focus();
  }

  function unlock() {
    if (!frozen) return;
    if (mode === 'sample') {
      ++generation;
      frozen = null;
      dropAfter();
      applyControls();
      announce('固定を外しました。見本の期待を選び直してください。');
      el.sampleExpectReverse.focus();
    } else {
      editChoice(false);
      el.transition.focus();
    }
  }

  function sampleNext(result, defaultMessage) {
    if (result.next === 'same_files') {
      return '同じ見本では向きが変わりません。「別の見本で照合する」から「組になる見本で照合」を選べます。JSONの用意は不要です。';
    }
    if (result.next === 'check_file_order') {
      return sampleReversed ?
        '順序が逆です。「前後を元に戻す」で同じ B → A を固定すると、組を正しい順で比較できます。' :
        'この見本の課題は B → A です。「条件を変更」して B → A を固定し、組を比べ直してください。';
    }
    return defaultMessage;
  }

  function render(result, observations) {
    const view = rtcView.stateInkPairPresentation(result, false);
    if (!view || !Array.isArray(view.rows) || !['heading', 'scope', 'limit'].every((key) => typeof view[key] === 'string') ||
        typeof view.next?.label !== 'string' || typeof view.next?.message !== 'string' ||
        !['pass', 'review', 'unverified'].every((key) =>
          Number.isInteger(view.counts?.[key]) && view.counts[key] >= 0)) throw new Error('Invalid result');

    const origin = mode === 'sample' ? '付属の見本' : '自分のファイル';
    el.resultOrigin.textContent = origin;
    el.resultTitle.textContent = view.heading;
    el.resultScope.textContent = view.scope;
    el.resultObserved.hidden = typeof observations !== 'string';
    el.resultObserved.textContent = observations || '';
    const demo = mode === 'sample';
    el.sampleResultActions.hidden = !demo;
    if (demo) {
      sampleRecovery = result.next === 'check_file_order' ? (sampleReversed ? 'order' : 'intent') : 'pair';
      el.sampleCompareAgain.textContent = sampleRecovery === 'order' ? '前後を元に戻す' :
        sampleRecovery === 'intent' ? '期待する向きを選び直す' : '別の見本で照合する';
    }
    el.resultNext.textContent = view.next.label + (mode === 'sample' ?
      sampleNext(result,view.next.message) : view.next.message);
    el.resultLimit.textContent = view.limit;
    el.pass.textContent = String(view.counts.pass);
    el.review.textContent = String(view.counts.review);
    el.unverified.textContent = String(view.counts.unverified);
    const fragment = document.createDocumentFragment();
    for (const row of view.rows) {
      const item = document.createElement('li');
      const top = document.createElement('div');
      top.className = 'row-title';
      const name = document.createElement('strong');
      name.className = 'row-name';
      name.textContent = row.name;
      const badge = document.createElement('span');
      badge.className = 'row-status';
      badge.dataset.kind = ['PASS', 'REVIEW', 'UNVERIFIED'].includes(row.status) ? row.status : '';
      badge.textContent = row.statusLabel;
      const why = document.createElement('p');
      why.textContent = row.reason;
      top.append(name, badge);
      item.append(top, why);
      fragment.append(item);
    }
    el.rows.replaceChildren(fragment);
    el.result.hidden = false;
    el.resultTitle.focus({preventScroll:true});
    el.result.scrollIntoView({block:'start'});
    const success = view.counts.pass === 3 && view.counts.review === 0 && view.counts.unverified === 0;
    announce(origin + '。' + view.heading + ' 合格 ' + view.counts.pass + '、要確認 ' +
      view.counts.review + '、未確認 ' + view.counts.unverified + '。', success ? 'pass' : 'hold');
  }

  function compareSnapshots(before, after, intent, observations) {
    const result = rtcCore.compareStateInkData(before.data, after.data, {
      ...intent, sameBytes: bytesAreIdentical(before.bytes, after.bytes), en: false
    });
    render(result, observations);
  }

  function compareSample(repeatBefore) {
    if (mode !== 'sample' || !older || !frozen) return;
    ++generation;
    dropResult();
    try {
      const expected = displayName(older.data, frozen.from) + ' → ' + displayName(older.data, frozen.to);
      const beforeKey = sampleReversed ? 'after' : 'before';
      const pairedKey = sampleReversed ? 'before' : 'after';
      const newer = sampleSnapshot(repeatBefore ? beforeKey : pairedKey, 'after');
      const observation = '固定した期待：' + expected + '。保存データの向き：前 ' +
        sampleDirection(older) + ' ／ 後 ' + sampleDirection(newer) + '。';
      compareSnapshots(older, newer, frozen, observation);
    } catch {
      dropResult();
      announce('付属の見本の照合を完了できませんでした。配布されたHTMLを開き直してください。', 'hold');
    }
  }

  function afterChanged() {
    if (mode !== 'own') return;
    if (!older || !frozen) {
      ++generation;
      dropAfter();
      announce('先に比較の条件を固定してください。');
      return;
    }
    const token = ++generation;
    const beforeSnapshot = older;
    const frozenSnapshot = frozen;
    const file = el.after.files?.[0];
    dropResult(); // The previous report need not remain accessible while reading.
    el.after.removeAttribute('aria-busy');
    el.clearAfter.hidden = !file;
    el.afterHelp.textContent = lockedHelp;
    if (!file) {
      announce('後のJSONは選ばれていません。照合は行っていません。');
      return;
    }
    el.after.setAttribute('aria-busy', 'true');
    el.afterHelp.textContent = '後のJSONを読み取っています。';
    announce('後のJSONを読み取っています。');
    readFile(file, 'after').then((parsed) => {
      if (token !== generation || beforeSnapshot !== older || frozenSnapshot !== frozen) return;
      el.after.removeAttribute('aria-busy');
      try {
        compareSnapshots(beforeSnapshot, parsed, frozenSnapshot);
        el.afterHelp.textContent = 'この入力で照合しました。別の後のJSONを選ぶと、現在の判定は消えます。';
      } catch {
        dropResult();
        el.afterHelp.textContent = '照合を完了できませんでした。入力と固定した条件を確認してください。';
        announce(el.afterHelp.textContent, 'hold');
      }
    }).catch((error) => {
      if (token !== generation || frozenSnapshot !== frozen) return;
      el.after.removeAttribute('aria-busy');
      dropResult();
      el.afterHelp.textContent = sizeExplanation(error, afterError);
      announce(el.afterHelp.textContent, 'hold');
    });
  }

  function clearAfterInput() {
    if (mode !== 'own') return;
    ++generation;
    dropAfter();
    applyControls();
    announce('後のJSONを外しました。判定は消えました。');
    el.after.focus();
  }

  function reset() {
    if (mode !== 'own') return;
    el.before.value = '';
    beforeChanged();
    el.before.focus();
  }

  const listen = (element, type, callback) => element.addEventListener(type, callback);
  listen(el.sampleMode, 'click', () => startMode('sample'));
  listen(el.ownMode, 'click', () => startMode('own'));
  listen(el.sampleSwap, 'click', swapSample);
  listen(el.sampleExpectReverse, 'click', () => lockSample(true));
  listen(el.sampleExpectForward, 'click', () => lockSample(false));
  listen(el.sampleAfterPair, 'click', () => compareSample(false));
  listen(el.sampleAfterSame, 'click', () => compareSample(true));
  listen(el.sampleCompareAgain, 'click', () => {
    if (mode !== 'sample' || !frozen || !sampleRecovery) return;
    if (sampleRecovery === 'order') swapSample();
    else if (sampleRecovery === 'intent') unlock();
    else {
      el.sampleAfterPair.focus({preventScroll:true});
      el.sampleActions.scrollIntoView({block:'start'});
    }
  });
  listen(el.sampleToOwn, 'click', () => startMode('own'));
  listen(el.before, 'change', beforeChanged);
  listen(el.transition, 'change', () => transitionChanged());
  listen(el.from, 'change', () => { if (mode === 'own') editChoice(false); });
  listen(el.to, 'change', () => { if (mode === 'own') editChoice(false); });
  listen(el.lock, 'click', lock);
  listen(el.unlock, 'click', unlock);
  listen(el.after, 'change', afterChanged);
  listen(el.clearAfter, 'click', clearAfterInput);
  listen(el.reset, 'click', reset);
  emptyMenus();
  applyControls();
  $('fallback').hidden = true;
  $('app').hidden = false;
})();
