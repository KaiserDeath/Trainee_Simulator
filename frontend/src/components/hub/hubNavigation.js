// Native entry keys identify legacy/unowned entries without rewriting history.
// Cross-document exits remain protected by the browser's beforeunload contract.
export function createHubNavigation({shouldBlock, confirmLeave, onChange}) {
  const native = window.navigation;
  const supported = Boolean(native?.currentEntry?.key && native?.traverseTo);
  let committed = {url:location.href, key:native?.currentEntry?.key};
  let position = {x:scrollX,y:scrollY,focus:document.activeElement};
  let pending = false, disposed = false, allowedKey = null;
  const remember = () => { if (!pending) position = {x:scrollX,y:scrollY,focus:document.activeElement}; };
  const commit = () => {
    committed = {url:location.href,key:native?.currentEntry?.key};
    remember(); onChange(location.hash);
  };
  const traverse = key => {
    const result = native.traverseTo(key);
    result.committed.catch(() => {});
    return result.finished;
  };
  const restore = async () => {
    if(native.currentEntry.key !== committed.key) await traverse(committed.key);
    window.scrollTo(position.x,position.y);
    position.focus?.isConnected && position.focus.focus({preventScroll:true});
  };
  const changed = event => {
    const key = native?.currentEntry?.key;
    if (pending) {
      event.stopImmediatePropagation();
      // Repeated Back while the leave dialog is open must return to the same
      // committed entry; never add an entry or replace another entry's URL.
      if(key !== committed.key) void restore().catch(() => {});
      return;
    }
    if(location.href === committed.url && key === committed.key) return;
    if(key === allowedKey) { allowedKey = null; commit(); return; }
    if(supported && shouldBlock(new URL(location.href))) {
      event.stopImmediatePropagation();
      const targetKey = key;
      pending = true;
      void (async () => {
        try {
          await restore();
          const leave = await confirmLeave();
          if(disposed) return;
          await restore();
          pending = false;
          if(leave) { allowedKey = targetKey; await traverse(targetKey); }
        } finally { pending = false; }
      })().catch(() => { /* Keep the session draft if the browser aborts a traversal. */ });
    } else commit();
  };
  async function request(url, action) {
    if(pending) return false;
    const target = new URL(url,location.href);
    if(shouldBlock(target)) {
      pending = true;
      const leave = await confirmLeave();
      pending = false;
      if(!leave || disposed) return false;
    }
    if(action) { action(); commit(); }
    else if(target.origin === location.origin && target.pathname === location.pathname && target.search === location.search) {
      if(target.href !== location.href) history.pushState(null,'',target);
      commit();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else location.assign(target);
    return true;
  }
  const click = event => {
    const link = event.target.closest?.('a[href]');
    if(!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.download || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    // Only take ownership when there is private work to protect. Preserve the
    // existing learner assessment navigation locks and ordinary anchor behavior.
    if(shouldBlock(url)) { event.preventDefault(); event.stopPropagation(); void request(url); }
  };
  window.addEventListener('popstate',changed,true);
  window.addEventListener('hashchange',changed,true);
  window.addEventListener('scroll',remember,{passive:true});
  document.addEventListener('focusin',remember);
  document.addEventListener('click',click,true);
  return {supported, request, dispose() {
    disposed = true;
    window.removeEventListener('popstate',changed,true);
    window.removeEventListener('hashchange',changed,true);
    window.removeEventListener('scroll',remember);
    document.removeEventListener('focusin',remember);
    document.removeEventListener('click',click,true);
  }};
}
