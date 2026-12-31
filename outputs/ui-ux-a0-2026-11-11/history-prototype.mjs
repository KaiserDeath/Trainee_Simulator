// A0 experiment only. Not imported by application code.
// Deliberately reports unowned entries instead of guessing a history delta.
export function installHistoryPrototype() {
  const key = '__trezHubA0';
  const session = crypto.randomUUID();
  let index = 0;
  let committed = location.href;
  let restoring = false;
  let pending = null;
  const state = { dirty: false, rendered: committed, decisions: 0, unsupported: null };
  const mark = () => history.replaceState({ ...history.state, [key]: { session, index } }, '', location.href);
  mark();
  const commit = () => { committed = location.href; state.rendered = committed; };
  function navigate(hash) {
    history.pushState({ [key]: { session, index: ++index } }, '', hash);
    commit();
  }
  function pop() {
    const target = history.state?.[key];
    if (!target || target.session !== session) {
      state.unsupported = 'unknown-history-delta';
      return;
    }
    if (restoring) {
      restoring = false;
      window.scrollTo(...pending.scroll);
      pending.focus?.focus({ preventScroll: true });
      pending = null;
      return;
    }
    if (state.dirty) {
      state.decisions++;
      if (!window.confirm('Discard draft?')) {
        pending = { scroll: [window.scrollX, window.scrollY], focus: document.activeElement };
        restoring = true;
        history.go(index - target.index);
        return;
      }
      state.dirty = false;
    }
    index = target.index;
    commit();
  }
  window.addEventListener('popstate', pop);
  window.a0 = { state, navigate, dispose: () => window.removeEventListener('popstate', pop) };
}
