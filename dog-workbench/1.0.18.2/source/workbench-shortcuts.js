(function(global){
  'use strict';
  if(global.DogWorkbenchShortcuts?.installed)return;
  const XP={
    speed:'//*[@id=":r20uq:"]/div/div/div[4]/span/div/div[5]/div/div/div[1]',
    pass:'/html/body/div[12]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[1]/div/div/div[1]/span/span/span/div/div[8]/button',
    passConfirm:'//*[@id=":r25s:"]/div/div/div[2]/button[2]',
    undoNew:'/html/body/div[5]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[2]/div/div/div[2]/div/div/div/div/div/div/div/div/table/tbody/tr[7]/td[8]/div/div[6]/button',
    undo:'/html/body/div[2]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[2]/div/div/div[2]/div/div/div/div/div/div/div/div/table/tbody/tr[10]/td[8]/div/div[5]/button',
    undoConfirm:'//*[@id=":r2h3:"]/div/div/div[2]/button[2]',
    labeledPass:'/html/body/div[2]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[1]/div/div/div[2]/div/div/div/div/div/div/div/div[2]/div[1]/div/div/div[1]/div[9]/div/div[3]/button',
    labeledUndo:'/html/body/div[2]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[1]/div/div/div[2]/div/div/div/div/div/div/div/div[2]/div[1]/div/div/div[3]/div[9]/div/div[3]/button',
    labeledUndoLegacy:'/html/body/div[3]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[1]/div/div/div[2]/div/div/div/div/div/div/div/div[2]/div[1]/div/div/div[1]/div[9]/div/div[3]/button'
  };
  const singleLabels={
    '活动':{primary:'活动',secondary:'不细分'},
    '抓挠':{primary:'抓挠',secondary:'不细分'},
    '抓挠-头颈耳':{primary:'抓挠',secondary:'头颈耳'},
    '抓挠-躯干':{primary:'抓挠',secondary:'躯干'},
    '抓挠-肩胸':{primary:'抓挠',secondary:'肩胸'},
    '甩头/抖身':{primary:'甩头/抖身',secondary:'不细分'},
    '排除':{disposition:'exclude'},
    '甩头':{primary:'甩头/抖身',secondary:'甩头'},
    '抖身':{primary:'甩头/抖身',secondary:'抖身'},
    '坐':{primary:'坐',secondary:'不细分'},
    '吠叫':{primary:'吠叫',secondary:'不细分'},
    '舔前肢':{primary:'舔',secondary:'前肢'},
    '舔后肢':{primary:'舔',secondary:'后肢'},
    '啃后肢':{primary:'啃',secondary:'后肢'},
    '喝水':{primary:'饮水',secondary:'不细分'},
    '进食':{primary:'进食',secondary:'不细分'},
    '静止/休息':{primary:'静止/休息',secondary:'不细分'},
    '侧卧':{primary:'卧',secondary:'侧卧'},
    '趴卧':{primary:'卧',secondary:'趴卧'},
    '仰卧':{primary:'卧',secondary:'仰卧'}
  };
  const clean=value=>String(value||'').replace(/\s+/g,'');
  const shortcuts={
    KeyA:'labeledPrev',KeyD:'labeledNext',KeyV:'expand',KeyB:'approve',KeyQ:'undo',KeyW:'bulkUndo',
    KeyZ:'抓挠-头颈耳',KeyX:'静止/休息',KeyC:'抓挠-躯干',KeyL:'活动',KeyT:'甩头/抖身',KeyR:'抖身',
    KeyS:'坐',KeyY:'仰卧',KeyE:'舔前肢',KeyH:'舔后肢',KeyK:'啃后肢',KeyO:'喝水',KeyJ:'进食',KeyF:'吠叫',KeyP:'排除'
  };
  const keyCode=event=>event.code||(/^Arrow/.test(event.key||'')?event.key:'Key'+String(event.key||'').toUpperCase());
  function shortcut(event,path){
    if(event.defaultPrevented||event.repeat||event.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.shiftKey||event.metaKey||event.getModifierState?.('AltGraph'))return null;
    if(path.some(node=>node?.matches?.('input,textarea,select,[role="textbox"],[role="combobox"]')||node?.isContentEditable))return null;
    return shortcuts[keyCode(event)]||null;
  }
  async function nativeScratch(doc, target, guard, resolve, labelName) {
    if (!global.chrome?.runtime?.sendMessage) throw Error('抓挠连接模块未就绪，请重新加载扩展。');
    const item=resolve(), marker='scratch-'+Date.now()+'-'+Math.random().toString(36).slice(2);
    guard();target.setAttribute('data-dog-scratch-token',marker);
    try {
      let reply;
      try {reply=await global.chrome.runtime.sendMessage({type:'dog-suite-scratch',taskId:global.DogSiteConfig?.currentTaskId ? global.DogSiteConfig.currentTaskId(doc) : new URL(doc.defaultView.location.href).searchParams.get('task'),startMs:Math.round(item.start*1000),endMs:Math.round(item.end*1000),marker,labelName});}
      catch {throw Error('工作台处理结果未返回，请先检查当前片段，避免重复操作。');}
      if(!reply?.ok) throw Error(reply?.message||'抓挠操作未完成，请检查当前片段。');
      return {already:false};
    } finally {if(target.getAttribute('data-dog-scratch-token')===marker)target.removeAttribute('data-dog-scratch-token');}
  }
  function create(doc,{suite,onStatus=()=>{},core=global.DogReviewCore,bridge=global.DogReviewBridge,scratch=nativeScratch}){
    const win=doc.defaultView;
    const visible=node=>!!node?.isConnected&&!!node.getClientRects().length&&win.getComputedStyle(node).visibility!=='hidden'&&!node.closest('[hidden],[inert],[aria-hidden="true"]');
    const enabled=node=>visible(node)&&!node.disabled&&node.getAttribute('aria-disabled')!=='true'&&!node.closest('.ant-btn-loading,.ant-tag-disabled,[aria-disabled="true"]');
    const task=()=>global.DogSiteConfig?.currentTaskId ? global.DogSiteConfig.currentTaskId(doc) : new URL(win.location.href).searchParams.get('task');
    const xpath=path=>{try{return doc.evaluate(path,doc,null,win.XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;}catch{return null;}};
    function editor(){
      if(!task())return null;
      if(doc.documentElement.dataset.dogSuiteDemo!=='true'&&!global.DogSiteConfig?.allowed(win.location.href))return null;
      const candidates=[...doc.querySelectorAll('.ant-modal-content,[role="dialog"],.el-dialog')].filter(node=>visible(node)&&/标注.*任务\s*#?\s*\d+/.test(node.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||''));
      const inner=candidates.filter(node=>!candidates.some(other=>other!==node&&node.contains(other)));
      return inner.length===1?inner[0]:null;
    }
    function speedInput(scope){
      const valid=node=>node?.tagName==='INPUT'&&enabled(node)&&!node.readOnly&&scope.contains(node)&&
        Number(node.getAttribute('aria-valuemin')||node.min)===0.25&&Number(node.getAttribute('aria-valuemax')||node.max)===5;
      const exact=xpath(XP.speed),input=exact?.matches?.('input')?exact:exact?.querySelector?.('input');
      if(valid(input))return input;
      const matches=[...scope.querySelectorAll('input[role="spinbutton"],input[type="number"]')].filter(valid);
      return matches.length===1?matches[0]:null;
    }
    function setRate(input,rate){
      if(!Number.isFinite(rate)||rate<0.25||rate>5)throw Error('播放速度需在 0.25–5× 之间。');
      if(Number(input.value)===rate)return;
      // Use the native value setter so React/Ant InputNumber receives the edit.
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value').set.call(input,String(rate));
      input.dispatchEvent(new win.Event('input',{bubbles:true}));
      input.dispatchEvent(new win.Event('change',{bubbles:true}));
      input.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}));
      input.dispatchEvent(new win.KeyboardEvent('keyup',{key:'Enter',code:'Enter',bubbles:true}));
    }
    function header(scope){
      const matches=[...scope.querySelectorAll('.ant-collapse-header,[role="button"][aria-expanded]')].filter(node=>visible(node)&&/^已标注片段[（(]/.test(clean(node.textContent)));
      const unique=[...new Set(matches)];
      if(unique.length!==1)throw Error('未找到唯一的“已标注片段”区域。');
      return unique[0];
    }
    function expand(scope){
      const target=header(scope);
      if(target.getAttribute('aria-expanded')==='false')target.click();
      return target;
    }
    function passButton(target){
      const valid=node=>node?.matches?.('button,[role="button"]')&&target.contains(node)&&!node.closest('tr')&&enabled(node)&&/^(当前筛选全部通过|全部通过|通过)$/.test(clean(node.textContent));
      const exact=xpath(XP.pass);if(valid(exact))return exact;
      const matches=[...target.querySelectorAll('button,[role="button"]')].filter(valid);
      if(matches.length>1)throw Error('“已标注片段”区域中存在多个通过按钮。');
      return matches[0]||null;
    }
    function passConfirmation(before){
      const valid=(node,exact=false)=>{
        if(!node?.matches?.('button,[role="button"]')||before.has(node)||!enabled(node)||! /^(确定|确认|确认通过|全部通过|通过|是)$/.test(clean(node.textContent)))return false;
        // Only the confirmation opened by this B operation, never final Submit.
        const scope=node.closest('.ant-popconfirm,.ant-popover,.ant-modal-confirm,.ant-modal-content,[role="alertdialog"],[role="dialog"]');
        if(!scope||scope.querySelector('table')||/(提交|删除|放弃|认领)/.test(scope.textContent))return false;
        return exact||(/(通过|人工确认|确认标注|标记.*确认|标为.*确认)/.test(scope.textContent)&&/(全部|批量|筛选|已标注|片段)/.test(scope.textContent));
      };
      const exact=xpath(XP.passConfirm);if(valid(exact,true))return exact;
      const matches=[...doc.querySelectorAll('button,[role="button"]')].filter(node=>valid(node));
      if(matches.length>1)throw Error('找到多个批量通过确认按钮，请手动处理当前确认框。');
      return matches[0]||null;
    }
    let lastTask=null,lastEditor=null,defaultApplied=false,busy=false,labeledSelection=null,undoArea='疑似',undoHint=null,bulkRun=null;
    const labeled=global.DogLabeledNavigation.create(doc,{suite,editor,core,onStatus,onSelect:()=>{undoArea='已标注';global.DogSuspectPlayer?.clearSelection?.();}});
    const rowSelector='tr,.ant-table-row,[role="row"],[data-row-key]';
    function labeledRegion(scope){
      const item=header(scope).closest('.ant-collapse-item');
      if(!item||!scope.contains(item))throw Error('未找到已标注片段的列表容器。');
      return item;
    }
    function labeledItem(row,scope){
      if(!labeledRegion(scope).contains(row))throw Error('选中行不属于已标注片段。');
      const table=row.closest('table'),container=row.closest('.ant-table-container,.ant-table-wrapper,[role="table"]');
      const head=table?.querySelector('thead tr:last-child')||container?.querySelector('thead tr:last-child');
      const columns=[...(head?.children||[])].map(cell=>clean(cell.textContent));
      const cells=[...row.children].filter(cell=>cell.tagName==='TD'||cell.matches?.('.ant-table-cell,[role="cell"],[role="gridcell"]'));
      const start=core.times(cells[columns.indexOf('开始')]?.textContent||'')[0],end=core.times(cells[columns.indexOf('结束')]?.textContent||'')[0];
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('无法核对已标注片段时间，未撤回。');
      const source=cells[columns.indexOf('来源')]?.textContent.trim()||'';
      return {kind:'已标注',row,start,end,track:cells[columns.indexOf('轨')]?.textContent.trim()||'',label:cells[columns.indexOf('标签')]?.textContent.trim()||'',source,
        approvalStatus:cells[columns.indexOf('状态')]?.textContent.trim()||'',
        pageStatus:cells[columns.indexOf('状态')]?.textContent.trim()||source};
    }
    function clearLabeled(){labeledSelection?.row.removeAttribute('data-dog-labeled-current');labeledSelection=null;}
    function onClick(event){
      const target=event.target,row=target?.closest?.(rowSelector),scope=editor();
      if(!row||!scope||!scope.contains(row))return;
      let region;try{region=labeledRegion(scope);}catch{return;}
      if(region.contains(row)){
        if(busy||labeled.busy)return;
        undoArea='已标注';
        if(!labeled.select(row,scope)){clearLabeled();labeled.clear();}
      }else if(/循环播放/.test(target.closest?.('button,a,[role="button"]')?.textContent||'')){clearLabeled();labeled.clear();undoArea='疑似';}
    }
    function labeledTarget(scope){
      const selected=labeledSelection,{row}=selected;
      const guard=()=>{
        if(labeledSelection!==selected||task()!==selected.task||editor()!==scope||selected.scope!==scope||!row.isConnected||!visible(row)||suite.busy('review')||suite.busy('submit'))throw Error('任务或已标注选中行已改变，已停止撤回。');
        const fresh=labeledItem(row,scope);
        if(fresh.start!==selected.start||fresh.end!==selected.end||fresh.track!==selected.track||fresh.label!==selected.label)throw Error('已标注列表行已变化，已停止撤回。');
      };
      guard();return {row,guard,resolve:()=>labeledItem(row,scope),kind:'已标注'};
    }
    function tick(){
      const scope=editor(),id=task();
      if(!scope){lastTask=null;lastEditor=null;defaultApplied=false;return;}
      if(id!==lastTask||scope!==lastEditor){lastTask=id;lastEditor=scope;defaultApplied=false;}
      if(defaultApplied)return;
      const input=speedInput(scope);if(!input)return;
      defaultApplied=true;
      try{setRate(input,3);onStatus('当前任务已设为 3×；在原倍速框输入数值后按 Enter 可调整。');}
      catch(error){onStatus('设置倍速失败：'+error.message);}
    }
    async function approve(scope){
      if(busy)return;
      if(suite.busy('review')||suite.busy('submit')){onStatus('正在标注或提交，请结束后再按 B。');return;}
      busy=true;const id=task();
      try{
        undoArea='已标注';
        const target=expand(scope);let button=passButton(target);
        const deadline=Date.now()+1500;
        while(!button&&Date.now()<deadline){
          if(task()!==id||editor()!==scope||suite.busy('submit'))throw Error('当前任务已切换或正在提交。');
          await new Promise(resolve=>win.setTimeout(resolve,75));button=passButton(target);
        }
        if(task()!==id||editor()!==scope||suite.busy('submit'))throw Error('当前任务已切换或正在提交。');
        if(!button)throw Error('当前区域没有可用的“当前筛选全部通过”按钮。');
        const before=new Set([...doc.querySelectorAll('button,[role="button"]')].filter(visible));
        button.click();onStatus('已点击“当前筛选全部通过”，等待确认按钮…');
        const confirmDeadline=Date.now()+5000;let confirm=null;
        do{
          if(task()!==id||editor()!==scope||suite.busy('submit'))throw Error('当前任务已切换或正在提交，未点击批量通过确认。');
          confirm=passConfirmation(before);if(confirm)break;
          await new Promise(resolve=>win.setTimeout(resolve,75));
        }while(Date.now()<confirmDeadline);
        if(!confirm)throw Error('已点击全部通过，但未找到对应确认按钮；请检查网页确认框，没有重复点击。');
        confirm.click();onStatus('已点击“当前筛选全部通过”及其确认按钮。');
      }catch(error){onStatus('B 操作未完成：'+error.message);}finally{busy=false;}
    }
    function selectedRow(scope){
      const rows=[...scope.querySelectorAll('tr[data-dog-suspect-playing="true"]')].filter(visible);
      if(rows.length!==1)throw Error('请先用 ←／→ 或原行循环播放选中一条疑似片段。');
      return rows[0];
    }
    function rowItem(row){
      const table=row.closest('table'),container=table?.closest('.ant-table-container,.ant-table-wrapper,.el-table');
      const head=table?.querySelector('thead tr:last-child')||container?.querySelector('thead tr:last-child');
      const columns=[...(head?.children||[])].map(cell=>clean(cell.textContent));
      const at=columns.indexOf('时间'),statusAt=columns.indexOf('状态'),trackAt=columns.findIndex(name=>name==='轨'||name==='对象');
      if(at<0||statusAt<0||!columns.some(name=>/线索|模型看到了什么|置信度/.test(name)))throw Error('选中的原行不是疑似片段。');
      const cells=[...row.children].filter(cell=>cell.tagName==='TD'),range=core.times(cells[at]?.textContent||'');
      if(range.length!==2||!(range[1]>range[0]))throw Error('无法核对当前片段时间，未修改标签。');
      return {kind:'疑似',row,start:range[0],end:range[1],track:cells[trackAt]?.textContent.trim()||'',
        label:cells[columns.indexOf('线索')]?.textContent.trim()||'',pageStatus:cells[statusAt]?.textContent.trim()||''};
    }
    function currentTarget(scope){
      const id=task(),row=selectedRow(scope),initial=rowItem(row);
      const guard=()=>{
        if(task()!==id||editor()!==scope||suite.busy('review')||suite.busy('submit'))throw Error('任务已改变，已停止单条操作。');
        if(!visible(row)||selectedRow(scope)!==row)throw Error('选中原行已改变，已停止单条操作。');
        const fresh=rowItem(row);
        if(fresh.start!==initial.start||fresh.end!==initial.end||fresh.track!==initial.track)throw Error('当前片段时间或对象已改变，已停止单条操作。');
        return fresh;
      };
      guard();return {row,guard,resolve:guard};
    }
    const pendingLabels=new WeakMap();
    const pendingLabelTimeout=3200;
    const pendingKey=item=>JSON.stringify([task(),item.row.getAttribute('data-row-key')||item.track,item.start,item.end]);
    function hasPendingLabel(scope,item){
      const pending=pendingLabels.get(scope);
      if(!pending?.size)return false;
      const key=pendingKey(item);
      if(!pending.has(key))return false;
      const outcome=core.outcome(item);
      if(Date.now()>=pending.get(key)||outcome.ready||outcome.excluded){pending.delete(key);return false;}
      return true;
    }
    function rememberPendingLabel(scope,key){
      let pending=pendingLabels.get(scope);
      if(!pending){pending=new Map();pendingLabels.set(scope,pending);}
      const deadline=Date.now()+pendingLabelTimeout;
      pending.set(key,deadline);
      win.setTimeout(()=>{if(pending.get(key)===deadline)pending.delete(key);},pendingLabelTimeout);
    }
    async function labelCurrent(scope,secondary){
      if(busy)return;
      if(suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('正在标注、提交或切换播放，请完成后再给单条标注。');return;}
      busy=true;
      try{
        const selection=singleLabels[secondary];
        if(!selection||!core||!bridge)throw Error('单条标注模块尚未就绪。');
        if(undoArea==='已标注')throw Error('请先用 ←／→ 选中疑似行。');
        const {row,guard,resolve}=currentTarget(scope),initial=resolve();
        if(hasPendingLabel(scope,initial)){onStatus('该片段的标签已交给网页处理，可按 → 查看下一条。');return;}
        const key=pendingKey(initial);
        onStatus(secondary==='排除'?'正在排除当前单条…':'正在将当前单条标为“'+secondary+'”…');
        const isScratch=selection.primary==='抓挠';
        const buttons=isScratch?[...row.querySelectorAll('button,a,[role="button"]')]:[];
        const parts=isScratch?[...row.querySelectorAll('button,a,[role="button"],.ant-tag')]:[];
        const scratchConfirm=buttons.some(node=>clean(node.textContent)==='确认是抓挠');
        const directPart=selection.secondary==='不细分'||parts.some(node=>clean(node.textContent)===clean(selection.secondary)&&enabled(node));
        const pageMenu=buttons.some(node=>enabled(node)&&buttonNames(node).some(name=>/^(改成别的|改标)$/.test(name)));
        const labelName=isScratch?'抓挠'+(selection.secondary==='不细分'?'':'-'+selection.secondary):'';
        const result=isScratch&&!pageMenu&&!(scratchConfirm&&directPart)
          ? await scratch(doc,row,guard,resolve,labelName)
          : await bridge.apply({doc,core,guard,resolve,waitForResult:false,selection:{disposition:'keep',...selection}});
        if(result.dispatched){
          rememberPendingLabel(scope,key);
          onStatus('已选择“'+secondary+'”，可按 → 查看下一条。');return;
        }
        onStatus(secondary==='排除'?(result.already?'当前单条已排除。':'已排除当前单条，可按 → 查看下一条。'):(result.already?'当前单条已是':'已将当前单条标为')+'“'+secondary+'”，可按 → 查看下一条。');
      }catch(error){onStatus('单条标注未完成：'+error.message);}finally{busy=false;}
    }
    function buttonNames(node){
      return [node?.textContent,node?.getAttribute?.('aria-label'),node?.getAttribute?.('title')].map(clean);
    }
    function undoSignature(node){
      const icon=node?.querySelector?.('[data-icon]');
      if(icon?.getAttribute('data-icon'))return 'icon:'+icon.getAttribute('data-icon');
      const paths=[...(node?.querySelectorAll?.('svg path')||[])].map(path=>path.getAttribute('d'));
      return paths.length?'svg:'+JSON.stringify(paths):null;
    }
    function isUndoButton(node){
      if(!enabled(node))return false;
      if(buttonNames(node).some(name=>/^(撤回|撤销)(通过|确认|审核)?$/.test(name)))return true;
      const signature=undoSignature(node);
      return /^(icon:)(undo|rollback)$/.test(signature||'')||!!(signature&&undoHint?.task===task()&&undoHint.signature===signature);
    }
    function undoButton(row,kind='已标注'){
      const paths=kind==='已标注'?[XP.labeledUndo,XP.labeledUndoLegacy]:[XP.undoNew,XP.undo];
      let exact=null;
      for(const path of paths){
        const node=xpath(path);
        if(!node||!row.contains(node)||!enabled(node))continue;
        if(isUndoButton(node)){
          const signature=undoSignature(node);
          if(kind==='已标注'&&signature&&(!undoHint||undoHint.task!==task()))undoHint={task:task(),signature};
          exact=node;break;
        }
        // The supplied XPath is also an anchor for an icon-only native undo action.
        // Keep that icon fixed for this task; another action occupying its slot is not undo.
        const signature=undoSignature(node);
        if(kind==='已标注'&&signature&&buttonNames(node).every(name=>!/[\p{L}\p{N}]/u.test(name))&&(!undoHint||undoHint.task!==task())){
          undoHint={task:task(),signature};exact=node;break;
        }
      }
      const matches=[...row.querySelectorAll('button,a,[role="button"]')].filter(isUndoButton);
      if(matches.length>1)throw Error('当前行有多个撤回按钮，请在原行核对。');
      return exact||matches[0]||null;
    }
    async function retractTarget({row,guard,resolve,kind,removed},progress=onStatus){
        const button=undoButton(row,kind);
        if(!button)throw Error('当前选中行没有可用的“撤回”按钮；未操作其他行。');
        const initialState=clean(resolve()?.pageStatus);
        const before=new Set([...doc.querySelectorAll('button,[role="button"]')].filter(visible));
        function confirmation(){
          const valid=(node,exact=false)=>{
            if(!node?.matches?.('button,[role="button"]')||before.has(node)||!enabled(node)||! /^(确定|确认|确认撤回|确认撤销|撤回|撤销)$/.test(clean(node.textContent)))return false;
            const popup=node.closest('.ant-popconfirm,.ant-popover,.ant-modal-confirm,.ant-modal-content,[role="alertdialog"],[role="dialog"]');
            if(!popup||popup.querySelector('table')||/(提交|删除|认领|放弃|全部通过|批量通过)/.test(popup.textContent))return false;
            return exact||/撤回|撤销/.test(popup.textContent);
          };
          const exact=xpath(XP.undoConfirm);if(valid(exact,true))return exact;
          const matches=[...doc.querySelectorAll('button,[role="button"]')].filter(node=>valid(node));
          if(matches.length>1)throw Error('找到多个撤回确认按钮，请手动处理当前确认框。');
          return matches[0]||null;
        }
        guard();button.click();progress('已点击“撤回”，等待撤回确认…');
        const deadline=Date.now()+5000;let confirmed=false;
        do{
          guard();
          const fresh=resolve(),state=clean(fresh?.pageStatus);
          // 来源 may remain AI待确认 after approval; require a transition or a disappeared undo action.
          const restored=kind==='已标注'
            ? (/待确认|未确认/.test(state)&&state!==initialState)||(fresh&&!undoButton(fresh.row,kind))
            : state==='待确认';
          if(restored||removed?.()){progress(kind==='已标注'?'当前已标注单条已撤回通过，恢复待确认。':'当前单条已撤回，可使用单条标注快捷键重新标注。');return;}
          if(!confirmed){const target=confirmation();if(target){guard();target.click();confirmed=true;progress('已点击撤回确认，等待原行恢复待确认…');}}
          await new Promise(resolve=>win.setTimeout(resolve,75));
        }while(Date.now()<deadline);
        throw Error('已点击撤回，但未观察到原行恢复待确认，请核对网页；没有重复点击。');
    }
    async function undoCurrent(scope){
      if(busy)return;
      if(suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('正在标注、提交或切换播放，请完成后再撤回。');return;}
      busy=true;
      try{
        if(undoArea==='已标注'&&!labeledSelection)throw Error('请先点击已标注片段中需要撤回的一行，再按 Q；未操作疑似片段。');
        await retractTarget(undoArea==='已标注'?labeledTarget(scope):{...currentTarget(scope),kind:'疑似'});
      }catch(error){onStatus('单条撤回未完成：'+error.message);}finally{busy=false;}
    }
    const pause=ms=>new Promise(resolve=>win.setTimeout(resolve,ms));
    const itemKey=item=>JSON.stringify([item.start,item.end,item.track,item.label]);
    function filterKey(scope){
      const fields=[...header(scope).querySelectorAll('.ant-select-selection-item,select,input:not([type="checkbox"]):not([type="radio"]),input[type="radio"]:checked')];
      return JSON.stringify(fields.map(node=>[node.tagName,node.getAttribute('type')||'',node.value??node.textContent]));
    }
    function rowUndoAction(row,includeDisabled=false){
      const valid=node=>node&&row.contains(node)&&(includeDisabled?visible(node):enabled(node))&&buttonNames(node).some(name=>/^(撤销|撤回)(通过|确认|审核)?$/.test(name));
      const exact=xpath(XP.labeledUndo);
      const matches=[...row.querySelectorAll('button,a,[role="button"]')].filter(valid);
      if(matches.length>1)throw Error('同一片段有多个撤销操作，已停止。');
      return valid(exact)?exact:matches[0]||null;
    }
    async function bulkUndo(scope){
      if(bulkRun){bulkRun.stop=true;onStatus('W 已请求停止：当前条完成后停止后续撤销。');return;}
      if(busy||suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('其他操作正在处理，请完成后再按 W。');return;}
      busy=true;const run={stop:false};bulkRun=run;let count=0;
      try{
        undoArea='已标注';clearLabeled();expand(scope);
        const id=task(),region=labeledRegion(scope),filters=filterKey(scope),done=new Set();
        const key=item=>item.row.getAttribute('data-row-key')??itemKey(item);
        function guard(){
          if(task()!==id||editor()!==scope||!region.isConnected||!visible(region)||suite.busy('review')||suite.busy('submit'))throw Error('任务或已标注列表已改变。');
          if(filterKey(scope)!==filters)throw Error('当前筛选条件已改变。');
        }
        function rows(){
          const anchors=[XP.labeledPass,XP.labeledUndo].map(xpath).map(node=>node?.closest?.(rowSelector)).filter(row=>row&&region.contains(row));
          const found=[];
          for(const row of new Set([...region.querySelectorAll(rowSelector),...anchors])){
            if(!visible(row))continue;
            try{found.push(labeledItem(row,scope));}catch(error){if(rowUndoAction(row,true))throw error;}
          }
          const keys=found.map(key);if(new Set(keys).size!==keys.length)throw Error('已标注列表存在无法区分的重复片段。');
          return found;
        }
        const displayed=()=>{const match=clean(header(scope).textContent).match(/显示(\d+)[\/／]共\d+/);return match?Number(match[1]):null;};
        const scroller=()=>region.querySelector('.ant-table-tbody-virtual-holder,.rc-virtual-list-holder');
        const signature=()=>rows().map(key).join('|');
        function watchList(){
          if(!win.MutationObserver)return {changed:pause(0),close(){}};
          let observer,timer,finish;
          const changed=new Promise(resolve=>{finish=resolve;});
          const close=()=>{observer.disconnect();win.clearTimeout(timer);};
          observer=new win.MutationObserver(()=>{close();finish();});
          observer.observe(region,{subtree:true,childList:true,characterData:true,attributes:true});
          timer=win.setTimeout(()=>{close();finish();},1500);
          return {changed,close};
        }
        async function nativeChange(change,settled){
          const deadline=Date.now()+1500;let watch=watchList();
          try{
            guard();change();await Promise.resolve();guard();
            while(!settled()){
              if(Date.now()>=deadline)return false;
              await watch.changed;watch.close();guard();watch=watchList();
            }
            return true;
          }finally{watch.close();}
        }
        async function scrollTo(holder,top){
          const before=signature(),previous=holder.scrollTop;
          const settled=await nativeChange(()=>{holder.scrollTop=top;holder.dispatchEvent(new win.Event('scroll',{bubbles:true}));},
            ()=>holder.scrollTop===previous||signature()!==before||rows().length>=(displayed()??Infinity));
          if(!settled)throw Error('虚拟列表滚动后未加载新行，请检查当前列表。');
        }
        await pause(0);guard();
        let holder=scroller();if(holder&&holder.scrollTop>0)await scrollTo(holder,0);
        while(!run.stop){
          guard();const list=rows(),item=list.find(item=>!done.has(key(item))&&rowUndoAction(item.row));
          if(item){
            const identity=key(item),beforeCount=displayed(),button=rowUndoAction(item.row);
            // Observe native commits instead of imposing a timer after every row.
            const restored=await nativeChange(()=>button.click(),()=>{
              const fresh=rows().find(candidate=>key(candidate)===identity);
              return fresh?!rowUndoAction(fresh.row,true):beforeCount!==null&&displayed()!==null&&displayed()<beforeCount;
            });
            if(!restored)throw Error('本行已点击撤销，但尚未观察到恢复通过状态；未重复点击。');
            done.add(identity);count++;onStatus('W 正在完成当前筛选全部撤销，已完成 '+count+' 条。再次按 W 可停止。');
            continue;
          }
          holder=scroller();
          if(holder&&holder.scrollTop+holder.clientHeight<holder.scrollHeight-2){await scrollTo(holder,Math.min(holder.scrollHeight-holder.clientHeight,holder.scrollTop+Math.max(32,holder.clientHeight*.8)));continue;}
          const next=region.querySelector('li.ant-pagination-next button');
          if(next&&enabled(next)&&!next.closest('.ant-pagination-disabled,[aria-disabled="true"]')){
            const before=signature();guard();next.click();const deadline=Date.now()+1500;
            do{await pause(25);guard();}while(signature()===before&&Date.now()<deadline);
            if(signature()===before)throw Error('已标注下一页未加载，未重复翻页。');
            holder=scroller();if(holder&&holder.scrollTop>0)await scrollTo(holder,0);continue;
          }
          break;
        }
        onStatus((run.stop?'W 已停止后续撤销':'W 当前筛选全部撤销完成')+'，已核对 '+count+' 条；未点击通过、删除或疑似片段。');
      }catch(error){onStatus('W 已停止，已核对撤销 '+count+' 条：'+error.message);}finally{bulkRun=null;busy=false;}
    }
    function onKey(event){
      const key=keyCode(event);if(!shortcuts[key])return;
      const scope=editor();if(!scope)return;
      const focus=doc.activeElement;
      const navigation=shortcuts[key]==='labeledPrev'||shortcuts[key]==='labeledNext';
      const inLabeled=undoArea==='已标注'&&labeled.isSelected(scope);
      if(key==='KeyL'&&!inLabeled)return;
      const filterShortcut=navigation||(!inLabeled&&Object.hasOwn(singleLabels,shortcuts[key]));
      const inSuspectFilter=filterShortcut&&global.DogSiteConfig?.isSuspectFilterInput?.(focus);
      const releaseFocus=(navigation||key==='KeyL')&&labeled.isClosedCategoryInput(scope,focus);
      const path=[...(event.composedPath?.()||[event.target]),focus].filter(node=>!(releaseFocus||inSuspectFilter)||node!==focus);
      const action=shortcut(event,path);if(!action)return;
      event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();
      const labeledAction=navigation||action==='approve'||(inLabeled&&(action==='undo'||Object.hasOwn(singleLabels,action)));
      if(labeledAction&&busy){onStatus('其他操作进行中，请稍后处理已标注片段。');return;}
      if(!labeledAction&&labeled.busy){onStatus('已标注片段操作进行中，请稍后再操作。');return;}
      if(releaseFocus)focus.blur();
      if(navigation){undoArea='已标注';void labeled.move(scope,action==='labeledNext'?1:-1);return;}
      if(action==='approve'){void labeled.approve(scope);return;}
      if(Object.hasOwn(singleLabels,action)){
        if(inLabeled)void labeled.change(scope,singleLabels[action],action);else void labelCurrent(scope,action);return;
      }
      if(action==='undo'){if(inLabeled)void labeled.undo(scope);else void undoCurrent(scope);return;}
      if(action==='bulkUndo'){void bulkUndo(scope);return;}
      try{
        const target=header(scope),open=target.getAttribute('aria-expanded')!=='true';
        target.click();
        if(open)target.scrollIntoView({block:'nearest'});
        onStatus(open?'已展开“已标注片段”。':'已收起“已标注片段”。');
      }
      catch(error){onStatus('V 操作未完成：'+error.message);}
    }
    return {tick,onKey,onClick,editor,speedInput,setRate,expand,approve,labelCurrent,undoCurrent,bulkUndo,
      hasLabeledSelection(){const scope=editor();return !!scope&&undoArea==='已标注'&&labeled.isSelected(scope);},
      hasPendingLabel(item){
        const scope=item.row.closest('.ant-modal-content,[role="dialog"],.el-dialog');
        return !!scope&&hasPendingLabel(scope,item);
      },
      clearLabeledSelection(){clearLabeled();labeled.clear();undoArea='疑似';},get busy(){return busy||labeled.busy;}};
  }
  const api={create,shortcut,installed:false};global.DogWorkbenchShortcuts=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  const suite=global.DogAnnotationSuite;
  if(!global.document||!suite?.ready)return;
  api.installed=true;
  const controller=create(document,{suite,onStatus:text=>{
    const root=document.getElementById('dog-annotation-suite-root')?.shadowRoot;
    const status=root?.getElementById('extraStatus');if(status)status.textContent=text;
    const launcher=root?.getElementById('launcher');if(launcher)launcher.title=text+' · 单击展开，按住拖动';
  }});
  api.clearLabeledSelection=()=>controller.clearLabeledSelection();
  api.hasLabeledSelection=()=>controller.hasLabeledSelection();
  api.hasPendingLabel=item=>controller.hasPendingLabel(item);
  suite.register('workbench',{busy:()=>controller.busy});
  document.addEventListener('keydown',controller.onKey,true);
  document.addEventListener('click',controller.onClick,true);
  const style=document.createElement('style');style.textContent='[data-dog-labeled-current="true"]{outline:2px solid #6553da!important;outline-offset:-2px}';document.documentElement.append(style);
  controller.tick();setInterval(controller.tick,400);
})(globalThis);
