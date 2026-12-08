(function(global){
  'use strict';
  const XP={
    action:'/html/body/div[5]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[1]/div/div/div[2]/div/div/div/div/div/div/div/div[2]/div[1]/div/div/div/div[9]/div/div[5]/button'
  };
  const clean=value=>String(value||'').normalize('NFKC').replace(/[\s\u200b\ufeff]/g,'');
  const rowSelector='tr.ant-table-row,.ant-table-row[data-row-key],[role="row"][data-row-key],tbody tr[data-row-key]';
  function create(doc,{suite,editor,core,onStatus=()=>{},onSelect=()=>{}}){
    const win=doc.defaultView;
    const visible=node=>!!node?.isConnected&&!!node.getClientRects().length&&win.getComputedStyle(node).visibility!=='hidden'&&win.getComputedStyle(node).display!=='none'&&!node.closest('[hidden],[inert],[aria-hidden="true"]');
    const enabled=node=>visible(node)&&!node.disabled&&!node.closest('[aria-disabled="true"],button:disabled,.ant-btn-loading');
    const names=node=>[node?.textContent,node?.getAttribute?.('aria-label'),node?.getAttribute?.('title')].map(clean).filter(Boolean);
    const task=()=>{const u=new URL(win.location.href);const id=global.DogSiteConfig?.currentTaskId ? global.DogSiteConfig.currentTaskId(doc) : u.searchParams.get('task');return u.origin+u.pathname+'?task='+(id||'');};
    const xpath=(path,node=doc)=>{try{return doc.evaluate(path,node,null,win.XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;}catch{return null;}};
    let selected=null,marked=null,busy=false;
    let listCache=null,listObserver=null,observedSection=null,listDirty=true,cachedRows=new Map();
    function clear(){if(marked?.isConnected)marked.removeAttribute('data-dog-labeled-current');marked=null;selected=null;}
    function header(scope){
      const found=[...new Set([...scope.querySelectorAll('.ant-collapse-header,[role="button"][aria-expanded]')].filter(node=>visible(node)&&/^已标注片段(?:[（(]|$)/.test(clean(node.textContent))))];
      if(found.length!==1)throw Error('未找到唯一的已标注片段区域。');return found[0];
    }
    function region(scope){const section=header(scope).closest('.ant-collapse-item');if(!section||!scope.contains(section))throw Error('未找到已标注片段列表。');return section;}
    function item(row,section){
      if(!section.contains(row))throw Error('当前行不属于已标注片段。');
      const table=row.closest('table'),container=row.closest('.ant-table-container,.ant-table-wrapper,[role="table"]');
      const head=table?.querySelector('thead tr:last-child')||container?.querySelector('thead tr:last-child');
      const headers=[...(head?.children||[])].map(cell=>clean(cell.textContent));
      const find=value=>headers.findIndex(name=>name.startsWith(value));
      const cells=[...row.children].filter(cell=>cell.tagName==='TD'||cell.matches?.('.ant-table-cell,[role="cell"],[role="gridcell"]'));
      const start=core.times(cells[find('开始')]?.textContent||'')[0],end=core.times(cells[find('结束')]?.textContent||'')[0];
      if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('无法核对已标注片段的起止时间。');
      const labelCell=cells[find('标签')];
      const track=clean(cells[find('轨')]?.textContent),label=clean((labelCell?.querySelector('.ant-select-selection-item')||labelCell)?.textContent),id=row.getAttribute('data-row-key');
      return {row,start,end,track,label,labelCell,key:id?'id:'+id:'time:'+JSON.stringify([start,end,track])};
    }
    function listChanged(records){
      if(!listCache||listDirty)return true;
      try{
        const checked=new Set();
        for(const record of records){
          const target=record.target.nodeType===3?record.target.parentElement:record.target;
          const row=target?.closest?.(rowSelector);
          if(!row||!listCache.section.contains(row)||!row.isConnected)return true;
          if(checked.has(row))continue;checked.add(row);
          const saved=cachedRows.get(row),shown=visible(row);
          const playable=shown&&!!(action(row,'loop')||action(row,'playing'));
          if(!saved){if(playable)return true;continue;}
          if(!shown||!playable)return true;
          const fresh=item(row,listCache.section);
          if(fresh.key!==saved.key||!same(fresh,saved))return true;
        }
        return false;
      }catch{return true;}
    }
    function list(scope){
      const section=region(scope),rows=[];
      if(listObserver&&listChanged(listObserver.takeRecords()))listDirty=true;
      if(listCache&&listObserver&&!listDirty&&listCache.scope===scope&&listCache.section===section)return listCache;
      for(const row of new Set([...section.querySelectorAll(rowSelector)].filter(visible))){
        try{const value=item(row,section);if(action(row,'loop')||action(row,'playing'))rows.push(value);}catch(error){if(/多个同名/.test(error.message))throw error;}
      }
      if(new Set(rows.map(value=>value.key)).size!==rows.length)throw Error('已标注列表存在无法区分的重复片段。');
      listCache={scope,section,rows};cachedRows=new Map(rows.map(value=>[value.row,value]));
      if(win.MutationObserver){
        if(!listObserver)listObserver=new win.MutationObserver(records=>{if(listChanged(records))listDirty=true;});
        if(observedSection!==section){listObserver.disconnect();observedSection=section;listObserver.observe(section,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','disabled','aria-hidden','aria-disabled','aria-expanded','aria-label','title','role','data-row-key']});}
        else listObserver.takeRecords();
        listDirty=false;
      }
      return listCache;
    }
    function action(row,kind){
      const patterns={loop:/^循环(?:播放)?$/,playing:/^停止(?:播放|循环)?$/,pass:/^通过$/,undo:/^(撤销|撤回|撤销通过|撤回通过)$/,exclude:/^排除$/};
      const candidates=[...row.querySelectorAll('button,a,[role="button"]')].filter(node=>names(node).some(name=>patterns[kind].test(name))&&!node.querySelector('button,a,[role="button"]')&&enabled(node));
      if(kind==='pass'||kind==='undo'){
        const hints=[xpath(XP.action),xpath('./div[9]/div/div[5]/button',row),xpath('./td[9]/div/div[5]/button',row),xpath('./div[8]/div/div[5]/button',row)];
        for(const hint of hints)if(hint&&row.contains(hint)&&candidates.includes(hint))return hint;
      }
      if(candidates.length>1)throw Error('当前行有多个同名按钮，请在网页核对。');return candidates[0]||null;
    }
    const sameWindow=(a,b)=>a.start===b.start&&a.end===b.end;
    const sameInterval=(a,b)=>sameWindow(a,b)&&a.track===b.track;
    const same=(a,b)=>sameInterval(a,b)&&a.label===b.label;
    function findSelected(rows,saved){
      const exact=rows.findIndex(value=>value.key===saved.key);
      if(exact>=0)return sameWindow(rows[exact],saved)?exact:-1;
      const matches=rows.map((value,index)=>sameInterval(value,saved)?index:-1).filter(index=>index>=0);
      return matches.length===1?matches[0]:-1;
    }
    const isSelected=scope=>selected?.scope===scope&&selected.task===task();
    function isClosedCategoryInput(scope,input){
      if(!input?.matches('input[role="combobox"][aria-expanded="false"]')||input.value)return false;
      if(input.closest('.ant-popover')&&isSelected(scope))return /改成哪个类别/.test(input.closest('.ant-popover').textContent);
      const row=input.closest(rowSelector);
      if(!row||!scope.contains(row))return false;
      try{return item(row,region(scope)).labelCell?.contains(input)||false;}catch{return false;}
    }
    function mark(value,current,scope){
      if(marked?.isConnected&&marked!==value.row)marked.removeAttribute('data-dog-labeled-current');
      marked=value.row;marked.setAttribute('data-dog-labeled-current','true');const index=current.rows.findIndex(row=>row.key===value.key);
      selected={...value,task:task(),scope,section:current.section,previous:current.rows[index-1]?.key||null,next:current.rows[index+1]?.key||null};onSelect(value);
    }
    function select(row,scope){try{const current=list(scope),value=current.rows.find(x=>x.row===row);if(value){mark(value,current,scope);return true;}}catch(error){onStatus(error.message);}return false;}
    const pause=ms=>new Promise(resolve=>win.setTimeout(resolve,ms));
    async function waitForRows(scope,id,current){
      const deadline=Date.now()+450;
      while(!current.rows.length&&Date.now()<deadline){
        await pause(35);
        if(task()!==id||editor()!==scope)throw Error('任务已切换，已停止。');
        current=list(scope);
      }
      return current;
    }
    function holder(section){return [...section.querySelectorAll('.ant-table-tbody-virtual-holder,.ant-table-body,.ant-table-tbody-virtual,[role="rowgroup"]')].find(node=>node.scrollHeight>node.clientHeight+2&&/(auto|scroll)/.test(win.getComputedStyle(node).overflowY))||null;}
    async function move(scope,direction){
      if(busy)return;if(suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('其他操作进行中，请稍后切换已标注片段。');return;}
      busy=true;const id=task();
      try{
        const title=header(scope);if(title.getAttribute('aria-expanded')==='false'){title.click();await pause(120);}
        let current=list(scope);
        if(!current.rows.length)current=await waitForRows(scope,id,current);
        if(!current.rows.length)throw Error('未找到可循环播放的已标注片段，请展开列表并检查筛选。');
        if(selected&&!isSelected(scope))clear();
        let index=selected?findSelected(current.rows,selected):-1;
        if(selected&&index<0){const neighbor=direction>0?selected.next:selected.previous;index=neighbor?current.rows.findIndex(value=>value.key===neighbor):-1;if(index<0)throw Error('当前行已离开列表，请用鼠标重新选择。');}
        else if(!selected)index=0;else index+=direction;
        if(index<0||index>=current.rows.length){
          const scroller=holder(current.section);if(!scroller)throw Error(direction>0?'已到已加载列表末尾。':'已到已加载列表开头。');
          const before=scroller.scrollTop,max=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
          scroller.scrollTop=Math.max(0,Math.min(max,before+direction*Math.max(30,scroller.clientHeight*.55)));
          if(Math.abs(scroller.scrollTop-before)<1)throw Error(direction>0?'已到列表末尾。':'已到列表开头。');
          await pause(160);if(task()!==id||editor()!==scope)throw Error('任务已切换，已停止。');
          current=list(scope);const old=selected?findSelected(current.rows,selected):-1;
          if(old<0)throw Error('滚动后当前行无法核对，请重新选择。');
          index=old+direction;if(index<0||index>=current.rows.length)throw Error('新行尚未加载，请再按一次。');
        }
        const value=current.rows[index],playing=action(value.row,'playing'),loop=action(value.row,'loop');
        if(!playing&&!loop)throw Error('该行没有可用的循环播放按钮。');
        value.row.scrollIntoView({block:'nearest',inline:'nearest'});
        if(task()!==id||editor()!==scope||!value.row.isConnected)throw Error('列表刚刚更新，请重新选择。');
        mark(value,current,scope);if(loop)loop.click();onStatus('已选择已标注片段并循环播放。');
      }catch(error){onStatus('已标注切换未完成：'+error.message);}finally{busy=false;}
    }
    const categoryPopovers=()=>[...doc.querySelectorAll('.ant-popover')].filter(node=>visible(node)&&/改成哪个类别/.test(node.textContent||''));
    const categoryDropdowns=()=>[...doc.querySelectorAll('.ant-select-dropdown,.ant-tree-select-dropdown')].filter(visible);
    function categoryTriggers(row){
      const named=[...row.querySelectorAll('button,a,[role="button"]')].filter(node=>enabled(node)&&names(node).some(name=>name==='改类别'));
      const groups=[...row.querySelectorAll('.ant-space-compact')].filter(group=>[...group.querySelectorAll('button')].some(button=>enabled(button)&&names(button).some(name=>/^改成/.test(name))));
      const arrows=groups.flatMap(group=>[...group.querySelectorAll('button')].filter(button=>enabled(button)&&button.querySelector('[aria-label="down"],.anticon-down')));
      return [...new Set([...named,...arrows])];
    }
    function categoryItem(root,name,parent=null){
      const found=[],ancestors=[];
      for(const node of [...root.querySelectorAll('[role="treeitem"]')].filter(visible)){
        const content=node.querySelector('.ant-select-tree-title,.ant-select-tree-node-content-wrapper,.ant-tree-title,.ant-tree-node-content-wrapper');
        const text=core.normLabel(content?.textContent||node.textContent);
        const depth=Number(node.getAttribute('aria-level'))||node.querySelectorAll('.ant-select-tree-indent-unit,.ant-tree-indent-unit').length+1;
        ancestors[depth]=node;
        const belongs=parent?(depth>1&&(ancestors[depth-1]===parent||parent.contains(node))):depth===1;
        if(belongs&&text===core.normLabel(name))found.push(node);
      }
      if(found.length>1)throw Error('标签菜单中存在多个同名选项。');return found[0]||null;
    }
    async function closeCategoryPopup(popup,input,guard){
      const closing=()=>!visible(popup)||[...popup.classList].some(name=>/(?:^|-)leave(?:-|$)/.test(name));
      if(doc.activeElement===input)input.blur();
      if(closing())return true;
      const triggers=categoryTriggers(guard().value.row);if(triggers.length!==1)return false;
      const trigger=triggers[0],described=trigger.getAttribute('aria-describedby');
      if(described&&popup.id!==described&&![...popup.querySelectorAll('[id]')].some(node=>node.id===described))return false;
      trigger.click();const deadline=Date.now()+500;
      while(!closing()&&Date.now()<deadline)await pause(25);
      return closing();
    }
    async function change(scope,selection,labelName){
      if(selection.disposition==='exclude'){await apply(scope,'exclude');return;}
      if(busy)return;
      if(suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('其他操作进行中，请稍后再修改已标注片段。');return;}
      busy=true;const saved=selected,id=task(),{primary,secondary}=selection;
      try{
        if(!isSelected(scope))throw Error('请先用 A／D 或鼠标选中一条已标注片段。');
        const matches=value=>{
          if(secondary==='不细分')return core.normLabel(value.label)===core.normLabel(primary);
          return core.labelMatches(primary,secondary,value.label);
        };
        let originalLabel=null,chosen=false;
        const guard=()=>{
          if(task()!==id||editor()!==scope||selected!==saved||suite.busy('submit')||suite.busy('review'))throw Error('任务或当前行已改变，请重新选择。');
          const current=list(scope),value=current.section===saved.section?current.rows[findSelected(current.rows,saved)]:null;
          if(!value)throw Error('当前片段已离开列表，请核对当前筛选。');
          if(!chosen&&originalLabel!==null&&value.label!==originalLabel)throw Error('当前片段标签已变化，请核对网页。');
          return {current,value};
        };
        let fresh=guard();
        originalLabel=fresh.value.label;
        if(matches(fresh.value)){mark(fresh.value,fresh.current,scope);onStatus('当前片段已经是“'+labelName+'”。');return;}
        let popup=null,input=fresh.value.labelCell?.querySelector('input[role="combobox"]'),deadline;
        if(!enabled(input)){
          const triggers=categoryTriggers(fresh.value.row);if(triggers.length!==1)throw Error('本行没有唯一可用的改类别入口。');
          const before=new Set(categoryPopovers());guard();triggers[0].click();deadline=Date.now()+1600;
          while(Date.now()<deadline){guard();const found=categoryPopovers().filter(node=>!before.has(node));if(found.length>1)throw Error('出现多个类别弹窗，请手动核对。');if(found.length===1){popup=found[0];break;}await pause(35);}
          input=popup?.querySelector('input[role="combobox"]');
        }
        const selector=input?.closest('.ant-select-selector')||input;
        if(!input||!enabled(input)||!selector)throw Error('未找到类别下拉框。');
        const previous=new Set(categoryDropdowns());guard();selector.dispatchEvent(new win.MouseEvent('mousedown',{bubbles:true,cancelable:true,view:win,button:0}));input.focus();
        let menu=null;deadline=Date.now()+1600;
        while(Date.now()<deadline){guard();const found=categoryDropdowns().filter(node=>!previous.has(node)&&node.querySelector('[role="tree"]'));if(found.length>1)throw Error('出现多个标签列表，请手动核对。');if(found.length===1){menu=found[0];break;}await pause(35);}
        if(!menu)throw Error('未展开标签树，请核对网页。');
        const parent=categoryItem(menu,primary);if(!parent)throw Error('标签树中没有“'+primary+'”分类。');
        let target=parent;
        if(secondary!=='不细分'){
          if(parent.getAttribute('aria-expanded')==='false'){
            const expand=parent.querySelector('.ant-select-tree-switcher_close,.ant-tree-switcher_close');if(!expand||!visible(expand))throw Error('“'+primary+'”分类无法展开。');guard();expand.click();
          }
          target=null;deadline=Date.now()+1200;
          while(Date.now()<deadline){guard();target=categoryItem(menu,secondary,parent);if(target)break;await pause(35);}
          if(!target)throw Error('标签树中没有“'+labelName+'”。');
        }
        const choice=target.querySelector('.ant-select-tree-node-content-wrapper,.ant-tree-node-content-wrapper')||target;
        guard();if(!enabled(choice)||target.matches('.ant-select-tree-treenode-disabled,.ant-tree-treenode-disabled'))throw Error('该标签在网页上不可选。');
        chosen=true;choice.click();onStatus('已选择“'+labelName+'”，正在核对…');deadline=Date.now()+4000;
        while(Date.now()<deadline){
          fresh=guard();
          if(matches(fresh.value)){
            if(doc.activeElement===input)input.blur();
            const closed=!popup||await closeCategoryPopup(popup,input,guard);fresh=guard();mark(fresh.value,fresh.current,scope);
            onStatus('当前已标注片段已改为“'+labelName+'”'+(closed?'。':'，请手动关闭分类菜单。'));return;
          }
          await pause(50);
        }
        throw Error('已点击标签，但尚未看到原行更新；请先检查网页。');
      }catch(error){onStatus('改类别未完成：'+error.message);}finally{busy=false;}
    }
    function dialogs(){return [...doc.querySelectorAll('.ant-popconfirm,.ant-modal-confirm,[role="alertdialog"],[role="dialog"]')].filter(visible);}
    function confirmation(previous,kind){
      const words=kind==='pass'?/通过/:kind==='exclude'?/排除/:/撤销|撤回/;
      const popups=dialogs().filter(node=>!previous.has(node)&&words.test(node.textContent)&&!/(全部|批量|提交|删除)/.test(node.textContent));
      const buttons=[...new Set(popups.flatMap(node=>[...node.querySelectorAll('button,[role="button"]')].filter(button=>enabled(button)&&names(button).some(name=>/^(确定|确认|是|确认通过|确认撤销|确认撤回|确认排除)$/.test(name)))))];
      if(buttons.length>1)throw Error('存在多个确认按钮，请手动核对。');return buttons[0]||null;
    }
    function watchConfirmation(kind){
      const previous=new Set(dialogs());
      return ()=>confirmation(previous,kind);
    }
    function slotPath(row,node){const path=[];for(let value=node;value&&value!==row;value=value.parentElement){if(!value.parentElement)throw Error('无法定位当前按钮。');path.unshift([...value.parentElement.children].indexOf(value));}return path;}
    function slotNode(row,path){return path.reduce((node,index)=>node?.children?.[index]||null,row);}
    async function apply(scope,kind){
      if(busy)return;if(suite.busy('review')||suite.busy('submit')||suite.busy('player')){onStatus('其他操作进行中，请稍后再操作。');return;}
      busy=true;const saved=selected,id=task();
      try{
        if(!saved||saved.task!==id||saved.scope!==scope)throw Error('请先用 A／D 或鼠标选中一条已标注片段。');
        let current=list(scope),value=current.rows[findSelected(current.rows,saved)];
        if(current.section!==saved.section||!value)throw Error('当前片段已变化，请重新选择。');
        const initial=value,button=action(value.row,kind);
        if(!button)throw Error(kind==='pass'?'当前行没有可用的通过按钮。':kind==='exclude'?'当前已标注行没有“排除”操作。':'当前行没有可用的撤销按钮。');
        const slot=slotPath(value.row,button),findConfirmation=watchConfirmation(kind);button.click();let confirmed=false;const deadline=Date.now()+5000;
        do{
          if(task()!==id||editor()!==scope||selected!==saved)throw Error('任务或当前行已改变，请核对网页。');
          if(!confirmed){const button=findConfirmation();if(button){button.click();confirmed=true;}}
          current=list(scope);value=current.section===saved.section?current.rows[findSelected(current.rows,initial)]:null;
          if(kind==='exclude'&&(value?names(value.row).some(name=>/已排除/.test(name)):!initial.row.isConnected)){onStatus('当前已标注片段已排除。');return;}
          if(!value||!same(value,initial))throw Error('操作后当前行已变化，请核对网页；未重复点击。');
          const opposite=kind==='pass'?/^(撤销|撤回|撤销通过|撤回通过)$/:/^通过$/,fresh=slotNode(value.row,slot);
          if(kind!=='exclude'&&enabled(fresh)&&names(fresh).some(name=>opposite.test(name))){mark(value,current,scope);onStatus(kind==='pass'?'当前已标注片段已通过。':'当前已标注片段已撤销。');return;}
          await pause(60);
        }while(Date.now()<deadline);
        throw Error('已点击当前行，但尚未观察到结果；请核对网页，未重复点击。');
      }catch(error){onStatus('已标注操作未完成：'+error.message);}finally{busy=false;}
    }
    return {move,approve:scope=>apply(scope,'pass'),undo:scope=>apply(scope,'undo'),change,select,clear,isSelected,isClosedCategoryInput,watchConfirmation,get busy(){return busy;}};
  }
  const api={create};global.DogLabeledNavigation=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
