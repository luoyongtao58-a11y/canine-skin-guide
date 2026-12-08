(() => {
  'use strict';
  const suite=globalThis.DogAnnotationSuite;
  if(!suite?.ready||suite.has('review'))return;
  const C=globalThis.DogReviewCore;
  if(!C||!globalThis.DogReviewStorage)return;
  const demo=document.documentElement.dataset.dogReviewDemo==='true';
  const site=globalThis.DogSiteConfig;
  const annotationPage=()=>demo||!!site?.isAnnotationPage(document);
  if(!demo&&!site?.allowed(location.href))return;
  const host=document.createElement('div');host.id='dog-review-plugin-root';
  const root=host.attachShadow({mode:'open'});suite.mount('review',host);
  root.innerHTML=`<style>
    :host{font:13px/1.5 system-ui,'Microsoft YaHei',sans-serif;color:#243244}
    *{box-sizing:border-box}[hidden]{display:none!important}
    button{font:inherit;cursor:pointer;border:1px solid #d2d9e3;border-radius:7px;padding:8px 10px;background:#fff;color:inherit}
    button:hover:not(:disabled){background:#eef3ff}button:disabled{opacity:.42;cursor:not-allowed}
    .body{padding:10px 11px}.row{display:flex;gap:8px;margin:9px 0}.row>*{flex:1;min-width:0}
    .primary{background:#6553da;color:white;border-color:#6553da}.primary:hover:not(:disabled){background:#5140c3}
    .muted{font-size:12px;color:#627086}.status{font-size:12px;background:#f0f3fa;padding:9px;border-radius:6px;white-space:pre-line;margin-top:10px}
    .status.error{background:#fff0eb;color:#a44122}#summary{margin-top:8px}
  </style><section class="panel" aria-label="活动批量标注"><div class="body">
    <button id="scan" style="width:100%">读取本页片段</button>
    <div id="summary" class="muted">先展开需要处理的片段列表。</div>
    <div class="row"><button id="bulkActivity" class="primary" aria-keyshortcuts="L">待确认一键标为活动（L）</button><button id="bulkStop" aria-keyshortcuts="L" hidden>停止（L）</button></div>
    <div class="muted">疑似列表中按 L 开始／停止一键活动。选中已标注片段时，L 只修改当前条。</div>
    <p class="muted">先人工处理其他动作并收起已处理行；仅将当前待确认、未标注片段设为活动／不细分。</p>
    <div id="storageNotice" class="status" role="status" hidden></div>
    <div id="status" class="status" role="status">正在读取本地进度。</div>
  </div></section>`;
  const $=id=>root.getElementById(id);
  suite.embed('review',host);
  const makeTaskKey=()=>`dog-review:v2:${location.origin}:${location.pathname}:${(globalThis.DogSiteConfig?.currentTaskId ? globalThis.DogSiteConfig.currentTaskId(document) : new URLSearchParams(location.search).get('task'))||'demo'}`;
  let taskKey=makeTaskKey(),queue=[],records={},loading=true,bulkSession=null,saveChain=Promise.resolve();
  suite.register('review',{busy:()=>!!bulkSession||loading,stop:()=>$('bulkStop').click()});
  const setStatus=(text,error=false)=>{$('status').textContent=text;$('status').className=`status${error?' error':''}`;};
  const isVisible=node=>!!node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden';
  const canBatchActivity=item=>C.bulkActivityCandidate(item,records[item.key])&&!globalThis.DogWorkbenchShortcuts?.hasPendingLabel?.(item);
  const storage=globalThis.DogReviewStorage.create({
    extension:()=>!demo&&typeof chrome!=='undefined'?chrome.storage?.local:null,
    site:()=>localStorage,
    onFallback:(reason,saved)=>{
      $('storageNotice').hidden=false;
      $('storageNotice').textContent=(saved?'进度已使用网页本地备份保存，可继续。':'扩展存储不可用，将尝试网页本地备份并核验。')+'原因：'+reason+'。若扩展上下文失效，请重新加载扩展并刷新任务页。';
    }
  });
  function persist(fast=false){
    const snapshot=JSON.parse(JSON.stringify(records)),key=taskKey;
    saveChain=saveChain.catch(()=>{}).then(()=>fast&&storage.writeFast?storage.writeFast(snapshot,key):storage.write(snapshot,key));
    return saveChain;
  }
  function parseTable(table, includeHidden = false, onlyRow = null) {
    const headerRows = [...table.querySelectorAll('thead tr')];
    const container = table.closest('.ant-table-container,.ant-table-wrapper,.el-table,.el-table__inner-wrapper,.table-container');
    const siblingHeaders = container ? [...container.querySelectorAll('thead tr')] : [];
    const headerRow = headerRows[headerRows.length - 1] || siblingHeaders[siblingHeaders.length - 1] || table.querySelector('tr');
    if (!headerRow) return [];
    const headers = [...headerRow.children].map(x => x.textContent.trim());
    const find = s => headers.findIndex(x => x === s || x.startsWith(s));
    const begin = find('开始'), finish = find('结束'), at = find('时间');
    if (!(begin >= 0 && finish >= 0) && at < 0) return [];
    const labelAt = find('标签') >= 0 ? find('标签') : find('线索');
    const sourceAt = find('来源'), trackAt = find('轨'), statusAt = find('状态');
    const kind = begin >= 0 ? '已标注' : '疑似';
    const result = [];
    for (const row of onlyRow ? [onlyRow] : table.querySelectorAll('tbody tr')) {
      if (!includeHidden && !isVisible(row)) continue;
      const cells = [...row.children].filter(x => x.tagName === 'TD');
      if (!cells.length) continue;
      const startTimes = C.times(cells[begin >= 0 ? begin : at]?.textContent || '');
      const endTimes = begin >= 0 ? C.times(cells[finish]?.textContent || '') : startTimes.slice(1);
      const start = startTimes[0], end = endTimes[0];
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const item = {kind, start, end,
        label: cells[labelAt]?.textContent.trim() || '未提供标签',
        assignedLabel: find('标签') >= 0 ? cells[find('标签')]?.textContent.trim() || '' : '',
        track: cells[trackAt]?.textContent.trim() || '',
        source: cells[sourceAt]?.textContent.trim() || '', pageStatus: cells[statusAt]?.textContent.trim() || '', row};
      item.key = C.key(item); result.push(item);
    }
    return result;
  }
  function collect() {
    const map = new Map();
    for (const table of document.querySelectorAll('table')) {
      if (!isVisible(table)) continue;
      for (const item of parseTable(table)) if (!map.has(item.key)) map.set(item.key, item);
    }
    return [...map.values()].sort((a, b) => a.start - b.start || a.end - b.end || a.key.localeCompare(b.key));
  }
  function updateSummary(){
    const saved=queue.filter(item=>C.canNext(records[item.key])).length;
    const pending=queue.filter(canBatchActivity).length;
    $('summary').textContent=`本批已读取 ${queue.length} 条 · 本地已记录通过 ${saved} 条 · 可标为活动 ${pending} 条`;
  }
  function scan(){
    if(!syncTask())return;
    if(loading||bulkSession){setStatus('正在读取或标注，请稍后。');return;}
    queue=collect();updateSummary();
    setStatus(queue.length?'已读取当前可见片段；按 L 或点击按钮开始一键活动。':'未识别到片段表格，请先展开片段列表。',!queue.length);
  }
  function sameBatchRow(a,b) {
    return a.kind === b.kind && a.track === b.track && Math.abs(a.start-b.start)<0.005 && Math.abs(a.end-b.end)<0.005;
  }
  function batchRow(anchor) {
    const matches = [...document.querySelectorAll('table')].filter(isVisible).flatMap(table=>parseTable(table)).filter(item=>sameBatchRow(item,anchor));
    if (matches.length > 1) throw new Error('存在相同时间的多条候选，已停止，请人工核对。');
    if (matches.length === 1) return matches[0];
    if (anchor.row.isConnected && anchor.table.isConnected) {
      const retained = parseTable(anchor.table,true).filter(item => item.row === anchor.row && sameBatchRow(item,anchor));
      if (retained.length === 1) return retained[0];
    }
    return null;
  }
  function batchRowResolver() {
    // Reuse the time/track index while individual status cells change. Rebuild
    // it when rows or identity cells change, including React list rerenders.
    const Observer = window.MutationObserver;
    if (!Observer || !document.documentElement) return {find:batchRow,close(){}};
    let dirty = true, indexed = [];
    const hasRow = node => node?.nodeType === 1 && (node.matches?.('tr,table,tbody') || node.querySelector?.('tr,table,tbody'));
    const changed = mutations => {
      for (const m of mutations) {
        if (m.type === 'childList' && [...m.addedNodes,...m.removedNodes].some(hasRow)) { dirty=true; return; }
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        const cell = el?.closest?.('td');
        if (!cell) continue;
        const table=cell.closest('table'), info=indexed.find(entry=>entry.table===table);
        if (info?.identityColumns.has(cell.cellIndex)) { dirty=true; return; }
      }
    };
    const observer = new Observer(changed);
    observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true});
    const refresh = () => {
      indexed = [...document.querySelectorAll('table')].filter(isVisible).map(table=>{
        const headerRows=[...table.querySelectorAll('thead tr')];
        const container=table.closest('.ant-table-container,.ant-table-wrapper,.el-table,.el-table__inner-wrapper,.table-container');
        const siblingHeaders=container?[...container.querySelectorAll('thead tr')]:[];
        const header=headerRows[headerRows.length-1]||siblingHeaders[siblingHeaders.length-1]||table.querySelector('tr');
        const headers=header?[...header.children].map(x=>x.textContent.trim()):[];
        const identityColumns=new Set(headers.map((name,i)=>/^(时间|开始|结束|轨)/.test(name)?i:-1).filter(i=>i>=0));
        return {table,identityColumns,items:parseTable(table)};
      });
      dirty=false;
    };
    return {
      find(anchor){
        changed(observer.takeRecords());
        if(dirty)refresh();
        let matches=indexed.flatMap(entry=>entry.items).filter(item=>sameBatchRow(item,anchor));
        if(matches.length>1)throw new Error('存在相同时间的多条候选，已停止，请人工核对。');
        if(matches.length===1){
          const cached=matches[0], table=cached.row.closest('table');
          const live=table?.isConnected&&cached.row.isConnected?parseTable(table,false,cached.row)[0]:null;
          if(live&&sameBatchRow(live,anchor))return live;
          dirty=true;refresh();
          matches=indexed.flatMap(entry=>entry.items).filter(item=>sameBatchRow(item,anchor));
          if(matches.length>1)throw new Error('存在相同时间的多条候选，已停止，请人工核对。');
          if(matches.length===1)return matches[0];
        }
        if(anchor.row.isConnected&&anchor.table.isConnected){
          const retained=parseTable(anchor.table,true,anchor.row)[0];
          if(retained&&sameBatchRow(retained,anchor))return retained;
        }
        return null;
      },
      close(){observer.disconnect();}
    };
  }
  function processedToggle(pattern) {
    const matches = [...document.querySelectorAll('button,a,[role=button]')].filter(node =>
      !host.contains(node) && !node.closest('tr') && isVisible(node) && !node.disabled && pattern.test(node.textContent.trim()));
    return matches.length === 1 ? matches[0] : null;
  }
  const suspectFilters=section=>site?.suspectFilters?.(section);
  function reportBulk(text,error=false) {
    setStatus(text,error);
  }
  $('bulkStop').onclick = () => {
    if (!bulkSession) return;
    bulkSession.cancelled = true;
    reportBulk(`正在停止；已保存 ${bulkSession.completed} 条。已点击的当前原行请核对。`);
  };
  $('bulkActivity').onclick = async () => {
    if(!annotationPage()){setStatus('请先打开标注任务，再执行一键活动。',true);return;}
    if(suite.busy('workbench')){setStatus('单条标注或批量通过处理中，请稍后再操作。',true);return;}
    suite.show('review');
    if(suite.busy('submit')){setStatus('提交流程运行中，请等它结束后再标注。',true);return;}
    if (!syncTask() || loading || bulkSession) return;
    if(suite.busy('player')){setStatus('播放切换中，请稍后再标注。',true);return;}
    const bridge = globalThis.DogReviewBridge;
    if (!bridge) { setStatus('缺少网页联动模块，请更新完整插件。',true); return; }
    const targets = collect().filter(canBatchActivity).map(item => ({...item,table:item.row.closest('table')}));
    if (!targets.length) { reportBulk('当前页面没有可处理的待确认、未标注疑似片段；已处理、有标签及存疑条目均跳过。'); return; }
    const session = {task:taskKey,cancelled:false,completed:0,skipped:0,allowedRow:null,startedAt:Date.now(),pageMs:0,saveMs:0,selectMs:0,waitMs:0}; bulkSession = session;
    const controls = ['scan','bulkActivity'];
    const disabled = new Map(controls.map(id=>[id,$(id).disabled]));
    controls.forEach(id=>$(id).disabled=true); $('bulkStop').hidden=false;
    let restoreFold = false, restorePending = false, failure = null;
    const section=targets[0].row.closest('.ant-collapse-item');
    const resolver=batchRowResolver();
    const assertRun = () => {
      if (bulkSession !== session || session.cancelled) throw new Error('操作已停止');
      if (makeTaskKey() !== session.task || taskKey !== session.task) throw new Error('任务已切换，已停止');
    };
    const selection = {primary:'活动',secondary:'不细分',disposition:'keep'};
    const isActivity = item => { const e=C.outcome(item); return e.ready && C.labelMatches('活动','不细分',e.label); };
    try {
      reportBulk('正在检查本地进度能否保存…');
      try{await persist();}catch(error){throw Error('本地保存检查失败，尚未改动网页标签：'+(error.message||String(error)));}
      assertRun();
      // Freeze pending targets before temporarily revealing processed rows.
      // This lets the original page expose each successful result for verification.
      const filters=suspectFilters(section);
      if(filters?.pendingSelected){
        site.selectSuspectFilter(filters.all);
        restorePending=true;
        const deadline=Date.now()+1200;
        while(!suspectFilters(section)?.allSelected){
          assertRun();
          if(Date.now()>=deadline)throw Error('未能切到当前窗口的全部片段，无法核对活动结果。');
          await new Promise(resolve=>setTimeout(resolve,40));
        }
      } else if(!filters) {
        const reveal=processedToggle(/^(?:展开|显示|取消收起).*(?:刚处理|已处理)/);
        if(reveal){reveal.click();restoreFold=true;await new Promise(resolve=>setTimeout(resolve,120));}
      }
      for (const anchor of targets) {
        assertRun(); const before=resolver.find(anchor);
        if (!before || !isVisible(before.row) || !canBatchActivity(before)) { session.skipped++; continue; }
        session.allowedRow=before.row;
        reportBulk(`一键活动：${session.completed} / ${targets.length} 条已保存，正在处理 ${anchor.start.toFixed(3)} 秒处的片段…`);
        const resolve = () => resolver.find(anchor);
        const guard = () => {
          assertRun(); const item=resolve();
          if (!item) throw new Error('当前原行已消失，无法核对结果，请展开已处理行后重试');
          session.allowedRow=item.row;
          if (!C.bulkActivityCandidate(item,records[item.key]) && !isActivity(item)) throw new Error('当前原行已被处理或标签发生改变，已停止');
          if (!isVisible(item.row) && !isActivity(item)) throw new Error('当前原行已隐藏且尚未确认结果，已停止');
        };
        const pageStart=Date.now();
        const itemTiming={};
        await bridge.apply({doc:document,core:C,resolve,guard,selection,timing:itemTiming});
        const pageElapsed=Date.now()-pageStart;
        assertRun(); const after=resolve();
        if (!after || !isActivity(after)) throw new Error('尚未观察到活动标签的明确处理结果，已停止');
        const oldRecord=records[anchor.key], newRecord=records[after.key];
        records[after.key]={...selection,actionChecked:true,requiredChecks:['action'],coverage:0,minimumCoverage:0,
          playbackIntervals:[],video:-1,status:'passed',approvedAt:new Date().toISOString(),
          approvalSource:'manual-bulk-activity',originalLabel:anchor.label,workbenchObserved:true,workbenchEvidence:C.outcome(after)};
        if (anchor.key !== after.key) delete records[anchor.key];
        const saveStart=Date.now();
        try { await persist(true); }
        catch(error) {
          if (newRecord) records[after.key]=newRecord; else delete records[after.key];
          if (anchor.key !== after.key && oldRecord) records[anchor.key]=oldRecord;
          throw new Error('网页已标为活动，但两种本地存储均未保存成功：'+(error.message||String(error))+'。已停止，请复查当前原行');
        }
        const queued=queue.find(item=>sameBatchRow(item,anchor)); if (queued) Object.assign(queued,after);
        session.pageMs+=pageElapsed;session.saveMs+=Date.now()-saveStart;session.selectMs+=itemTiming.selectMs||0;session.waitMs+=itemTiming.waitMs||0;
        session.completed++;
      }
    } catch(error) { failure=error.message || '网页选标未完成，已停止'; }
    finally {
      resolver.close();
      if(storage.flush)try{await storage.flush();}catch(error){failure=failure||'扩展进度同步失败：'+(error.message||String(error));}
      session.allowedRow=null;
      if (makeTaskKey() === session.task && taskKey === session.task) {
        if(restorePending){
          const filters=suspectFilters(section);
          if(filters?.allSelected)site.selectSuspectFilter(filters.pending);
        }else if(restoreFold){
          processedToggle(/^收起.*(?:刚处理|已处理)/)?.click();
          await new Promise(resolve=>setTimeout(resolve,120));
        }
      }
      bulkSession=null; $('bulkStop').hidden=true;
      controls.forEach(id=>$(id).disabled=disabled.get(id));
      if (makeTaskKey() === session.task && taskKey === session.task && !loading) {
        queue=collect(); updateSummary();
        const timing=session.completed ? `平均每条 ${Math.round((Date.now()-session.startedAt)/session.completed)} 毫秒（网页操作 ${Math.round(session.pageMs/session.completed)} 毫秒：选菜单 ${Math.round(session.selectMs/session.completed)} 毫秒、等待网页结果 ${Math.round(session.waitMs/session.completed)} 毫秒；本地保存 ${Math.round(session.saveMs/session.completed)} 毫秒）。` : '';
        reportBulk(`${failure ? '已停止：'+failure.replace(/[。.!]+$/,'')+'。' : '一键活动完成。'}已写入并保存 ${session.completed} 条，运行中跳过 ${session.skipped} 条；目标共 ${targets.length} 条。${timing}底部提交仍由你操作。`,!!failure);
      }
    }
  };
  $('scan').onclick=scan;
  function activityShortcut(e){
    if(e.defaultPrevented||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||e.isComposing||e.keyCode===229||e.getModifierState?.('AltGraph'))return;
    if(e.code!=='KeyL'&&(e.code||String(e.key).toLowerCase()!=='l'))return;
    if(!annotationPage())return;
    const focus=document.activeElement;
    const inSuspectFilter=site?.isSuspectFilterInput?.(focus);
    if(!bulkSession&&!inSuspectFilter&&globalThis.DogWorkbenchShortcuts?.hasLabeledSelection?.())return;
    const path=[...(e.composedPath?.()||[e.target]),focus,root.activeElement]
      .filter(node=>!inSuspectFilter||node!==focus);
    if(path.some(el=>el?.matches?.('input,textarea,select,[role="textbox"],[role="combobox"]')||el?.isContentEditable))return;
    e.preventDefault();e.stopPropagation();
    if(e.repeat)return;
    if(bulkSession){if(!bulkSession.cancelled)$('bulkStop').click();return;}
    if(loading||$('bulkActivity').disabled)return;
    $('bulkActivity').click();
  }
  window.addEventListener('keydown',activityShortcut,true);
  async function loadProgress(key){
    try{
      const saved=await storage.read(key);
      if(taskKey!==key)return;
      records=saved;loading=false;
      setStatus('本地进度已就绪。请点击“读取本页片段”，或按 L 开始。');
    }catch(error){
      if(taskKey!==key)return;
      loading=false;setStatus('进度读取失败：'+(error.message||String(error))+'。请核对当前网页结果；开始前会再次检查存储能否保存。',true);
    }
  }
  function syncTask(){
    const key=makeTaskKey();if(key===taskKey)return true;
    if(bulkSession)bulkSession.cancelled=true;
    queue=[];records={};taskKey=key;loading=true;
    $('summary').textContent='任务已切换，请重新读取片段。';
    $('storageNotice').hidden=true;setStatus('正在读取当前任务的本地进度。');
    loadProgress(key);return false;
  }
  setInterval(syncTask,750);
  loadProgress(taskKey);
})();
