(function (global) {
  'use strict';
  const clean = text => String(text || '').normalize('NFKC').replace(/舐/g, '舔').replace(/(?:\(少见\)|\(后躯附近\))/g, '').replace(/[\s_\-‐‑–—·・【】（）()/:：]/g, '');
  function targetNames(primary, secondary) {
    const names = [primary + (secondary === '不细分' ? '' : '-' + secondary)];
    if (primary === '舔') names.push(names[0].replace(/^舔/, '舐'));
    if (primary === '甩头/抖身' && ['甩头', '抖身'].includes(secondary)) names.push(secondary);
    if (primary === '疑似如厕' && ['排尿','排便'].includes(secondary)) names.push(secondary);
    if (primary === '活动' && ['行走','奔跑','跳跃','游泳','上下楼'].includes(secondary)) names.push(secondary);
    if (primary === '卧' && ['侧卧','趴卧','仰卧'].includes(secondary)) names.push(secondary);
    if (primary === '静止/休息' && secondary === '不细分') names.push('休息');
    return names.map(clean);
  }
  const visible = node => !!node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden' && getComputedStyle(node).display !== 'none';
  const enabled = node => !node.disabled && !node.closest('[aria-disabled="true"],button:disabled,.ant-dropdown-menu-item-disabled,.ant-tag-disabled');
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(read, timeout = 2400, doc = null) {
    const Observer = doc?.defaultView?.MutationObserver;
    if (Observer && doc.documentElement) {
      return new Promise((resolve, reject) => {
        let done = false, timer = null;
        const end = Date.now() + timeout;
        const observer = new Observer(() => check());
        const finish = (value, error) => {
          if (done) return;
          done = true; observer.disconnect(); clearTimeout(timer);
          if (error) reject(error); else resolve(value);
        };
        const check = () => {
          if (done) return;
          try {
            const value = read();
            if (value) return finish(value);
            if (Date.now() >= end) return finish(null);
          } catch (error) { finish(null, error); }
        };
        const poll = () => {
          check();
          if (!done) timer = setTimeout(poll, Math.min(80, Math.max(0, end - Date.now())));
        };
        observer.observe(doc.documentElement, {subtree:true, childList:true, attributes:true, characterData:true});
        poll();
      });
    }
    const end = Date.now() + timeout;
    do { const result = read(); if (result) return result; await delay(80); } while (Date.now() < end);
    return null;
  }
  function one(nodes, predicate) {
    const found = [...nodes].filter(node => predicate(node) && visible(node) && enabled(node));
    // Tags often contain a span with identical text. Prefer the deepest target.
    const leaves = found.filter(node => !found.some(other => other !== node && node.contains(other)));
    if (leaves.length > 1) throw new Error('找到多个同名控件，请先关闭其他菜单，再重试。');
    return leaves[0] || null;
  }
  function rowButton(row, text, allowTag = false) {
    return one(row.querySelectorAll(allowTag ? 'button,a,[role="button"],.ant-tag' : 'button,a,[role="button"]'), node => clean(node.textContent.trim().replace(/[▼▾⌄∨⌵↓]+$/, '')) === clean(text));
  }
  function popupRoots(doc, row) {
    const known = [...doc.querySelectorAll('[role="menu"],[role="listbox"],[role="tree"],.ant-dropdown,.ant-dropdown-menu,.ant-select-dropdown,.el-dropdown-menu,.el-popper,[data-dog-review-menu],body > div > div > ul')];
    // User supplied this concrete root. Also use structural discovery because
    // body div indexes change when other popups or the extension are present.
    try {
      const supplied = doc.evaluate('/html/body/div[7]/div/ul', doc, null, doc.defaultView.XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
      if (supplied) known.push(supplied);
    } catch { /* structural matching remains available */ }
    // Custom tag menus are either in the current row or outside the table rows.
    const rowSelector='tr,.ant-table-row,[role="row"]';
    const candidates=new Set(doc.querySelectorAll('div[style*="position"]'));
    const visited=new Set();
    for(const tag of doc.querySelectorAll('.ant-tag')){
      const owner=tag.closest(rowSelector);
      if(owner&&owner!==row)continue;
      for(let parent=tag.parentElement;parent&&parent!==doc.body&&!parent.contains(row)&&!visited.has(parent);parent=parent.parentElement){
        visited.add(parent);
        if(parent.tagName==='DIV')candidates.add(parent);
      }
    }
    const custom = [...candidates].filter(node => {
      if (node.id === 'dog-review-plugin-root' || node.contains(row)) return false;
      if (!row.contains(node) && node.closest(rowSelector)) return false;
      const style = getComputedStyle(node);
      if (!['absolute','fixed'].includes(style.position) || !visible(node)) return false;
      const box = node.getBoundingClientRect();
      return box.width >= 50 && box.width <= 600 && box.height >= 20 && box.height <= 1100;
    });
    return [...new Set([...known, ...custom])].filter(visible);
  }
  function createPopupScanner(doc, row) {
    const Observer = doc.defaultView?.MutationObserver;
    if (!Observer || !doc.documentElement) return {read:()=>popupRoots(doc,row),close(){}};
    let dirty=true, cached=[];
    const observer=new Observer(()=>{dirty=true;});
    observer.observe(doc.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','aria-hidden','open']});
    return {
      read(){
        if(observer.takeRecords().length)dirty=true;
        if(dirty){cached=popupRoots(doc,row);dirty=false;}
        return cached.filter(root=>root.isConnected && visible(root));
      },
      close(){observer.disconnect();}
    };
  }
  function labelTexts(node) {
    const values = ['data-label','data-name','aria-label','title'].map(name => node.getAttribute(name)).filter(Boolean);
    const direct = [...node.childNodes].filter(child => child.nodeType === 3).map(child => child.textContent).join('');
    values.push(direct);
    if (!node.querySelector('ul,ol,[role="group"],li,[role="menuitem"],[role="treeitem"]')) values.push(node.textContent);
    return [...new Set(values.flatMap(value => String(value).split(/\r?\n/)).map(value => clean(value.replace(/^[\s▶►▸›•✓✔]+|[\s▶►▸›▼▾⌄∨⌵↓]+$/g,''))).filter(Boolean))];
  }
  function menuNodes(roots) {
    const nodes = new Set();
    for (const root of roots) {
      for (const node of root.querySelectorAll('button,a,[role="menuitem"],[role="option"],[role="treeitem"],.ant-tag,span,li,div,summary')) nodes.add(node);
    }
    return nodes;
  }
  function actionContext(node, roots, primary) {
    const names = targetNames(primary,'不细分');
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      if (!roots.some(root => root === parent || root.contains(parent))) break;
      if (names.includes(clean(parent.getAttribute('data-action')))) return true;
      if (labelTexts(parent).some(text => names.includes(text))) return true;
      for (const child of parent.children) {
        if (!child.contains(node) && child !== node && ['SPAN','BUTTON','SUMMARY','A'].includes(child.tagName) && labelTexts(child).some(text => names.includes(text))) return true;
      }
    }
    return roots.some(root => [...root.querySelectorAll('[aria-selected="true"],.ant-cascader-menu-item-active')].some(selected => labelTexts(selected).some(text => names.includes(text))));
  }
  const antBranchSelector='.ant-dropdown-menu-submenu-title[aria-haspopup="true"][aria-controls]';
  const antSubmenuSelector='.ant-dropdown-menu-sub';
  function antBranch(roots, names, topLevel=false) {
    const branches=new Set(roots.flatMap(root=>[...root.querySelectorAll(antBranchSelector)]));
    return one(branches,node=>(!topLevel||!node.closest(antSubmenuSelector))&&labelTexts(node).some(text=>names.includes(text)));
  }
  function antMenuState(roots, selection, names) {
    const specific=selection.secondary!=='不细分';
    let branch=antBranch(roots,names,true)||(specific&&antBranch(roots,targetNames(selection.primary,'不细分'),true));
    if(!branch)return null;
    const expected=new Set(names);
    for(const name of names)expected.add('就是'+name);
    expected.add(clean(selection.secondary));
    const visited=new Set();
    while(!visited.has(branch)){
      visited.add(branch);
      const menu=branch.ownerDocument.getElementById(branch.getAttribute('aria-controls'));
      if(branch.getAttribute('aria-expanded')!=='true'||!menu||!visible(menu))return {branch,target:null};
      const target=one(menu.querySelectorAll('.ant-dropdown-menu-item[role="menuitem"]'),node=>
        labelTexts(node).some(text=>expected.has(text)));
      if(target)return {branch,target};
      const nested=antBranch([menu],names)||(specific&&antBranch([menu],[clean(selection.secondary)]));
      if(!nested)return {branch,target:null,menu};
      branch=nested;
    }
    return {branch,target:null};
  }
  function menuTarget(roots, names, selection) {
    const ant=selection&&antMenuState(roots,selection,names);
    if(ant)return ant.target;
    return genericMenuTarget(roots,names,selection);
  }
  function genericMenuTarget(roots, names, selection) {
    const nodes = menuNodes(roots);
    const exact = one(nodes, node => !node.closest(antBranchSelector)&&labelTexts(node).some(text => names.includes(text)));
    if (exact || !selection || selection.secondary === '不细分') return exact;
    return one(nodes, node => !node.closest(antBranchSelector)&&labelTexts(node).includes(clean(selection.secondary)) && actionContext(node,roots,selection.primary));
  }
  function enter(node) {
    const win = node.ownerDocument.defaultView;
    const box = node.getBoundingClientRect();
    const options = {view:win, clientX:box.left + box.width / 2, clientY:box.top + box.height / 2, relatedTarget:null};
    if (win.PointerEvent) {
      node.dispatchEvent(new win.PointerEvent('pointerover', {...options, bubbles:true, pointerType:'mouse'}));
      node.dispatchEvent(new win.PointerEvent('pointerenter', {...options, bubbles:false, pointerType:'mouse'}));
    }
    node.dispatchEvent(new win.MouseEvent('mouseover', {...options, bubbles:true}));
    node.dispatchEvent(new win.MouseEvent('mouseenter', {...options, bubbles:false}));
  }
  function leave(node) {
    const win = node.ownerDocument.defaultView;
    const options = {view:win, relatedTarget:node.ownerDocument.body};
    if (win.PointerEvent) {
      node.dispatchEvent(new win.PointerEvent('pointerout', {...options, bubbles:true, pointerType:'mouse'}));
      node.dispatchEvent(new win.PointerEvent('pointerleave', {...options, bubbles:false, pointerType:'mouse'}));
    }
    node.dispatchEvent(new win.MouseEvent('mouseout', {...options, bubbles:true}));
    node.dispatchEvent(new win.MouseEvent('mouseleave', {...options, bubbles:false}));
  }
  function maskAutomaticMenu(doc) {
    // Ant renders its portal at (0,0) before positioning it. Keep the menu
    // measurable and clickable, but invisible during synthetic selection.
    const style = doc.createElement('style');
    style.textContent = '.ant-dropdown,.ant-dropdown-menu-sub,.el-dropdown-menu,[data-dog-review-menu]{opacity:0!important;transition:none!important;animation:none!important}';
    (doc.head || doc.documentElement).append(style);
    return () => setTimeout(() => style.remove(), 600);
  }
  function holdHover(trigger, row) {
    const doc = trigger.ownerDocument, win = doc.defaultView;
    const token = 'hover-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const nodes = [];
    for (let node = trigger; node && row.contains(node); node = node.parentElement) {
      nodes.push([node, node.getAttribute('data-dog-review-hover')]);
      node.setAttribute('data-dog-review-hover', token);
      enter(node);
      if (node === row) break;
    }
    // Synthetic events do not set CSS :hover. Mirror only accessible hover rules
    // whose selector matches this row; the temporary attribute scopes them here.
    const styles = [];
    const readRules = rules => {
      for (const rule of rules) {
        if (rule.selectorText?.includes(':hover') && rule.style) {
          const selector = rule.selectorText.replace(/:hover\b/g, `[data-dog-review-hover="${token}"]`);
          try {
            if (row.matches(selector) || row.querySelector(selector)) styles.push(selector + '{' + rule.style.cssText + '}');
          } catch { /* unsupported selectors do not enable a guessed menu */ }
        } else if (rule.cssRules) {
          if (rule.media && !win.matchMedia(rule.conditionText).matches) continue;
          if (rule.constructor?.name === 'CSSSupportsRule' && !win.CSS.supports(rule.conditionText)) continue;
          readRules(rule.cssRules);
        }
      }
    };
    for (const sheet of doc.styleSheets) {
      try { readRules(sheet.cssRules); } catch { /* cross-origin rules cannot be read */ }
    }
    const style = doc.createElement('style');
    style.textContent = styles.join('\n');
    (doc.head || doc.documentElement).append(style);
    return () => {
      style.remove();
      for (const [node, previous] of nodes) {
        if (node.getAttribute('data-dog-review-hover') !== token) continue;
        if (previous === null) node.removeAttribute('data-dog-review-hover');
        else node.setAttribute('data-dog-review-hover', previous);
        leave(node);
      }
    };
  }
  function scrollContainers(roots) {
    const nodes = new Set();
    for (const root of roots) {
      for (const node of [root, ...root.querySelectorAll('div,ul,ol,[role="group"]')]) {
        if (visible(node) && node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY)) nodes.add(node);
      }
    }
    return [...nodes];
  }
  function revealTarget(target, roots) {
    let scrolled = false;
    for (const container of scrollContainers(roots).filter(node => node.contains(target)).reverse()) {
      const box = container.getBoundingClientRect(), targetBox = target.getBoundingClientRect();
      if (targetBox.bottom > box.bottom) {container.scrollTop += targetBox.bottom - box.bottom + 4;scrolled = true;}
      else if (targetBox.top < box.top) {container.scrollTop -= box.top - targetBox.top + 4;scrolled = true;}
    }
    enter(target);
    return scrolled;
  }
  function waitForMenuChange(roots, timeout = 90) {
    const Observer = roots[0]?.ownerDocument?.defaultView?.MutationObserver;
    if (!Observer) return delay(timeout);
    return new Promise(resolve => {
      let done = false;
      const observer = new Observer(finish);
      const timer = setTimeout(finish, timeout);
      function finish() {
        if (done) return;
        done = true; observer.disconnect(); clearTimeout(timer); resolve();
      }
      roots.forEach(root => observer.observe(root, {subtree:true, childList:true, attributes:true, characterData:true}));
    });
  }
  async function findByScrolling(readRoots, desired, ensure, selection, releases) {
    const positions = new Map(), expanded = new Set(), deadline = Date.now() + 10000;
    let idleSince = null;
    while (Date.now() < deadline) {
      ensure();
      const roots = readRoots(), ant=antMenuState(roots,selection,desired);
      const target=ant?ant.target:genericMenuTarget(roots,desired,selection);
      if (target) {
        // The target is already mounted and can be clicked through the page's
        // DOM even when clipped by the menu viewport. Avoid scrolling an item
        // that has already been found; virtual lists are still scanned below.
        releases.push(() => leave(target));
        enter(target);
        await Promise.resolve();
        ensure();
        const fresh = menuTarget(readRoots(), desired, selection);
        if (fresh) return fresh;
      }
      let moved = false;
      const nativeBranch=ant?.branch;
      if (nativeBranch||selection.secondary !== '不细分') {
        const primaryNames = targetNames(selection.primary,'不细分');
        const branch = nativeBranch||one(menuNodes(roots), node => !expanded.has(node) && labelTexts(node).some(text => primaryNames.includes(text)));
        if (branch&&!expanded.has(branch)) {
          expanded.add(branch);
          const owner = nativeBranch?branch.closest('[role="menu"],.ant-dropdown-menu'):roots.find(root => root.contains(branch));
          revealTarget(branch,owner?[owner]:roots); ensure();
          releases.push(nativeBranch?()=>leave(branch):holdHover(branch,owner));
          const expandControl = branch.closest('[aria-expanded="false"],summary');
          if (expandControl && owner?.contains(expandControl)) { ensure(); expandControl.click(); }
          moved = true;
          let nested = menuTarget(readRoots(),desired,selection);
          if (!nested) {
            const next = await waitFor(() => {
              ensure();
              const currentRoots=readRoots();
              if(!nativeBranch)return menuTarget(currentRoots,desired,selection);
              const state=antMenuState(currentRoots,selection,desired);
              return state?.target||(state?.branch&&!expanded.has(state.branch)?state.branch:null);
            },160,branch.ownerDocument);
            if(next?.matches(antBranchSelector))continue;
            nested=next;
          }
          if (nested) {
            releases.push(() => leave(nested));
            enter(nested);
            await Promise.resolve();
            ensure(); const fresh=menuTarget(readRoots(),desired,selection); if (fresh) return fresh;
          }
        }
      }
      for (const node of scrollContainers(ant?.menu?[ant.menu]:roots)) {
        if (!positions.has(node)) {
          positions.set(node, true); node.scrollTop = 0; moved = true;
        } else {
          const previous = node.scrollTop;
          node.scrollTop = Math.min(node.scrollHeight - node.clientHeight, previous + Math.max(30, node.clientHeight * .7));
          if (Math.abs(node.scrollTop - previous) > 1) moved = true;
        }
      }
      // A visible popup can still be empty while its items render. Reaching the
      // bottom is not proof that a delayed/virtual menu has no matching label.
      if (moved) idleSince = null;
      else {
        if (idleSince === null) idleSince = Date.now();
        if (Date.now() - idleSince >= 1400) return null;
      }
      await waitForMenuChange(roots,90);
    }
    return null;
  }
  async function apply({doc, core, resolve, guard, selection, timing, waitForResult=true}) {
    const measureStart=Date.now();let labelClickAt=null;
    const ensure = () => {
      guard();
      const item = resolve();
      if (!item?.row?.isConnected) throw new Error('当前原行已隐藏、删除或时间改变，请展开列表后重新读取。');
      return item;
    };
    const matches = item => {
      const e = core.outcome(item);
      return selection.disposition === 'exclude' ? !!e.excluded : e.ready && core.labelMatches(selection.primary, selection.secondary, e.label);
    };
    let item = ensure();
    if (matches(item)) return {already: true};
    const e = core.outcome(item);
    if (e.ready || e.excluded) throw new Error('原行已处理且与所选结论不同，请先在网页原行撤回，再应用。');
    const click = (node, isLabel=true) => { ensure(); if (!node || !node.isConnected || !visible(node) || !enabled(node)) throw new Error('原行操作控件不可用，请重新读取。'); if(isLabel)labelClickAt=Date.now(); node.click(); };
    if (selection.disposition === 'exclude') {
      const exclude = rowButton(item.row, '排除');
      if (!exclude) throw new Error('当前行未找到“排除”按钮，请在网页原行处理。');
      click(exclude);
    } else {
      if (!selection.primary || !selection.secondary) throw new Error('请先选择一级、二级标签。');
      const confirmation = [...item.row.querySelectorAll('button,a,[role="button"]')].filter(visible).map(node => node.textContent.trim()).find(text => /^确认是/.test(text));
      const action = confirmation ? confirmation.replace(/^确认是/, '') : '';
      const sameAction = clean(action) === clean(selection.primary);
      const shortcut = sameAction && selection.secondary !== '不细分' ? rowButton(item.row, selection.secondary, true) : null;
      const confirm = sameAction && selection.secondary === '不细分' ? rowButton(item.row, confirmation) : null;
      const unchanged = item.kind === '已标注' && core.labelMatches(selection.primary, selection.secondary, item.label);
      const approve = unchanged ? rowButton(item.row, '通过') : null;
      if (shortcut || confirm || approve) click(shortcut || confirm || approve);
      else {
        const desired = targetNames(selection.primary, selection.secondary);
        let targetClicked = false, lastOpened = false;
        // Retry menu discovery only. Never repeat a label click or ignore an
        // ambiguous menu, a changed row, cancellation, or a task switch.
        for (let attempt = 0; attempt < 2 && !targetClicked; attempt++) {
          item = ensure();
          const trigger = rowButton(item.row, '改成别的') || rowButton(item.row, '改标');
          if (!trigger) throw new Error('当前行未找到“改成别的／改标”。请定位原行处理；插件没有写入标签。');
          trigger.scrollIntoView({block:'nearest', inline:'nearest'});
          ensure();
          const popupScanner = createPopupScanner(doc,item.row);
          try {
          const before = new Set(popupScanner.read());
          const readRoots = () => {
            const controlId = trigger.getAttribute('aria-controls');
            const controlled = controlId && doc.getElementById(controlId);
            const anchoredToTrigger = root => {
              const box = root.getBoundingClientRect(), anchor = trigger.getBoundingClientRect();
              return box.left <= anchor.right + 12 && box.right >= anchor.left - 12 &&
                (Math.abs(box.top - anchor.bottom) <= 20 || Math.abs(box.bottom - anchor.top) <= 20);
            };
            return controlled && visible(controlled) ? [controlled] : popupScanner.read().filter(root => !before.has(root) || item.row.contains(root) || anchoredToTrigger(root));
          };
          const releaseMask = maskAutomaticMenu(doc);
          let releaseHover = () => {};
          const nestedReleases = [];
          try {
            if (attempt) { click(trigger,false); await delay(120); ensure(); }
            releaseHover = holdHover(trigger, item.row);
            let opened = await waitFor(() => { ensure(); return readRoots().length; }, 900,doc);
            // Retain support for workbenches that use a click dropdown.
            if (!opened) {
              click(trigger,false);
              opened = await waitFor(() => { ensure(); return readRoots().length; }, 1400,doc);
            }
            lastOpened = !!opened;
            const target = opened && await findByScrolling(readRoots, desired, ensure, selection, nestedReleases);
            if (target) { click(target); targetClicked = true; }
          } finally { nestedReleases.reverse().forEach(release => release()); releaseHover(); releaseMask(); }
          if (!targetClicked && !attempt) { await delay(180); ensure(); }
          } finally { popupScanner.close(); }
        }
        if (!targetClicked) {
          if (!lastOpened) throw new Error('重新展开后仍未检测到当前行的标签菜单。请将鼠标放到本行“改成别的”上展开菜单，再点击应用重试。');
          throw new Error(`等待菜单加载并重新展开后，仍未找到唯一的“${selection.primary}${selection.secondary === '不细分' ? '' : '-' + selection.secondary}”。请在本行“改成别的”菜单手动选择；不要使用“待定”原因菜单。`);
        }
      }
    }
    if(!waitForResult)return {already:false,dispatched:true};
    const observed = await waitFor(() => {
      const fresh=ensure();
      return matches(fresh)?fresh:null;
    },3200,doc);
    if (!observed) throw new Error('已点击原网页控件，但尚未观察到匹配的原行结果。请检查是否有确认窗口、处理行被隐藏或网页未保存；本条不会自动通过。');
    if(timing && labelClickAt!==null){timing.selectMs=labelClickAt-measureStart;timing.waitMs=Date.now()-labelClickAt;}
    return {already: false, evidence: core.outcome(observed)};
  }
  const api = {apply, clean, targetNames, labelTexts};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.DogReviewBridge = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
