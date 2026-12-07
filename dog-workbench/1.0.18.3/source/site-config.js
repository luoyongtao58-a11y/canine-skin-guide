(function (root) {
  'use strict';
  // Local builds fill this value; direct unpacked installs may use the single
  // origin already present in their local manifest.
  const origin = '';
  const files = ['site-config.js','shell.js','core.js','storage.js','bridge.js','player-core.js','flow.js','workbench.js','suspect-gate.js','review.js','player.js','submit.js','labeled-navigation.js','workbench-shortcuts.js'];
  function configuredOrigin() {
    if (origin) return origin;
    try {
      const permissions = root.chrome?.runtime?.getManifest?.().host_permissions || [];
      if (permissions.length !== 1 || !permissions[0].endsWith('/*')) return '';
      const candidate = new URL(permissions[0].slice(0,-2));
      return ['http:','https:'].includes(candidate.protocol) && !candidate.username && !candidate.password && candidate.pathname === '/' && !candidate.search && !candidate.hash ? candidate.origin : '';
    } catch { return ''; }
  }
  function allowed(value, configured = configuredOrigin()) {
    if (!configured) return false;
    try {
      const url = new URL(value);
      return url.origin === configured;
    } catch { return false; }
  }
  function matchPatterns(configured = configuredOrigin()) {
    return configured ? [configured + '/*'] : [];
  }
  // Some workspaces open the editor as a modal without changing the URL.
  function editorCandidates(doc) {
    const win = doc?.defaultView;
    if (!win || !doc.querySelectorAll) return [];
    const candidates = [...doc.querySelectorAll('.ant-modal-content,[role="dialog"],.el-dialog')].filter(node => {
      if (!node.isConnected || !node.getClientRects().length || node.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
      const style = win.getComputedStyle(node);
      return style.visibility !== 'hidden' && style.display !== 'none' && /标注.*?任务\s*#?\s*\d+/.test(node.querySelector('.ant-modal-title,h1,h2,h3')?.textContent || '');
    });
    return candidates.filter(node => !candidates.some(other => other !== node && node.contains(other)));
  }
  function activeEditor(doc) {
    const inner = editorCandidates(doc);
    return inner.length === 1 ? inner[0] : null;
  }
  function currentTaskId(doc) {
    let urlId = null;
    try { urlId = new URL(doc.defaultView.location.href).searchParams.get('task'); } catch { return null; }
    if (urlId && !/^\d+$/.test(urlId)) return null;
    const inner = editorCandidates(doc);
    if (inner.length > 1) return null;
    const modalId = inner[0]?.querySelector('.ant-modal-title,h1,h2,h3')?.textContent?.match(/标注.*?任务\s*#?\s*(\d+)/)?.[1] || null;
    return urlId && modalId && urlId !== modalId ? null : modalId || urlId || null;
  }
  function isAnnotationPage(doc) {
    const location = doc?.defaultView?.location;
    if (!allowed(location?.href)) return false;
    return /^\/(?:tasks|skin|projects)\/?$/.test(location.pathname) ||
      (activeEditor(doc) !== null && currentTaskId(doc) !== null);
  }
  function suspectFilters(section) {
    const header=section?.querySelector('.ant-collapse-header');
    if(!header||!/^疑似片段/.test(header.textContent.trim()))return null;
    const options=[...header.querySelectorAll('label')].filter(label=>label.getClientRects().length&&
      label.ownerDocument.defaultView.getComputedStyle(label).visibility!=='hidden'&&label.querySelector('input[type=radio]:enabled'));
    const named=pattern=>options.find(label=>pattern.test(label.textContent.trim()));
    const pending=named(/^待确认\s*\d+$/),all=named(/^全部\s*\d+$/);
    if(!pending||!all)return null;
    return {pending,all,pendingSelected:pending.querySelector('input').checked,allSelected:all.querySelector('input').checked};
  }
  function selectSuspectFilter(label) {
    const doc=label.ownerDocument,previous=doc.activeElement;
    label.click();
    const focused=doc.activeElement;
    if(focused!==previous&&label.contains(focused))focused.blur();
  }
  function isSuspectFilterInput(node) {
    if(!node?.matches?.('input[type="radio"]'))return false;
    const label=node.closest('label');
    const filters=suspectFilters(label?.closest('.ant-collapse-item'));
    return !!filters&&(label===filters.pending||label===filters.all);
  }
  const api = { origin, files, configuredOrigin, allowed, matchPatterns, activeEditor, currentTaskId, isAnnotationPage, suspectFilters, selectSuspectFilter, isSuspectFilterInput };
  root.DogSiteConfig = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
