(function(global){
  'use strict';
  const XP={submit:'/html/body/div[3]/div/div[2]/div/div[1]/div/div[3]/div/div[2]/button',confirm:'/html/body/div[4]/div/div[2]/div/div/div/div[2]/button[2]',edit:'/html/body/div[1]/div/div/main/div/div[2]/div/div/div/div/div/table/tbody/tr[13]/td/div[4]/div/div/div/div/div/table/tbody/tr[8]/td[9]/div/div[1]/button'};
  const clean=value=>String(value||'').replace(/\s+/g,'').trim();
  function create(doc){
    const win=doc.defaultView;
    const visible=el=>!!el?.isConnected&&el.getClientRects().length>0&&win.getComputedStyle(el).visibility!=='hidden'&&win.getComputedStyle(el).display!=='none';
    const enabled=el=>visible(el)&&!el.disabled&&!el.closest('[aria-disabled="true"],.ant-btn-loading,.ant-pagination-disabled');
    const label=el=>clean(el.textContent||el.getAttribute('aria-label')||el.getAttribute('title'));
    const controls=scope=>[...scope.querySelectorAll('button,a,[role="button"]')];
    const one=nodes=>{const unique=[...new Set(nodes)].filter(enabled);if(unique.length>1)throw Error('找到多个同名按钮，请关闭其他弹窗后重试。');return unique[0]||null;};
    const xpath=path=>{try{return doc.evaluate(path,doc,null,win.XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;}catch{return null;}};
    const allowed=()=>doc.documentElement.dataset.dogTaskNextDemo==='true'||!!global.DogSiteConfig?.isAnnotationPage(doc);
    const currentId=()=>global.DogSiteConfig?.currentTaskId ? global.DogSiteConfig.currentTaskId(doc) : new URL(win.location.href).searchParams.get('task')||null;
    const dialog=el=>el?.closest('[role="dialog"],[role="alertdialog"],.ant-modal-content,.el-message-box,.el-dialog');
    function belongsToCurrent(scope){
      const title=scope?.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||'';
      const mentioned=title.match(/任务\s*#?\s*(\d+)/);
      return !mentioned||mentioned[1]===currentId();
    }
    function submit(){
      if(!currentId())return null;
      const valid=el=>el&&/^(提交|提交标注)$/.test(label(el))&&enabled(el)&&belongsToCurrent(dialog(el));
      const exact=xpath(XP.submit);if(valid(exact))return exact;
      return one(controls(doc).filter(el=>valid(el)&&dialog(el)));
    }
    function confirmationScope(el){
      let scope=dialog(el);
      if(!scope){for(let node=el?.parentElement,depth=0;node&&depth<5;node=node.parentElement,depth++){if(node.querySelectorAll('button').length>=2&&/提交/.test(node.textContent)&&!node.querySelector('table')){scope=node;break;}}}
      if(!scope||!(/提交/.test(scope.textContent))||/(删除|放弃|认领)/.test(scope.textContent))return null;
      const task=scope.textContent.match(/任务\s*#?\s*(\d+)/);
      if(task&&currentId()&&task[1]!==currentId())return null;
      const confirmDialog=scope.matches('[role="alertdialog"]')||scope.querySelector('.ant-modal-confirm-body,.ant-modal-confirm-title')||
        (/(确认|确定|是否|提交后)/.test(scope.textContent)&&controls(scope).some(button=>label(button)==='取消'));
      return confirmDialog?scope:null;
    }
    function confirm(){
      const valid=el=>el&&/^(确定|确认|确认提交|确定提交|提交)$/.test(label(el))&&enabled(el)&&confirmationScope(el);
      const exact=xpath(XP.confirm);if(valid(exact))return exact;
      return one(controls(doc).filter(valid));
    }
    const ownHeaders=table=>[...table.querySelectorAll('thead th')].filter(th=>th.closest('table')===table).map(th=>clean(th.textContent));
    function projectId(table){
      const outer=table.parentElement.closest('tr');
      return table.getAttribute('data-project-id')||outer?.getAttribute('data-project-id')||outer?.previousElementSibling?.getAttribute('data-row-key')||table.id||'';
    }
    function tables(includeHidden=false){
      return [...doc.querySelectorAll('table')].filter(table=>(includeHidden||visible(table))&&ownHeaders(table).some(h=>h.startsWith('任务ID')));
    }
    function taskRows(table,includeHidden=false){
      const heads=ownHeaders(table),idIndex=heads.findIndex(h=>h.startsWith('任务ID')),statusIndex=heads.findIndex(h=>h.startsWith('状态'));
      return [...table.querySelectorAll('tbody tr')].filter(row=>row.closest('table')===table&&(includeHidden||visible(row))).map(row=>{
        const cells=[...row.cells],id=clean(cells[idIndex]?.textContent);
        const edit=one(controls(row).filter(el=>el.closest('tr')===row&&/^(编辑|编辑标注)$/.test(label(el))));
        const status=clean(cells[statusIndex]?.textContent);
        const done=/^(待审核|已提交|已完成|已通过|已审核|审核通过)/.test(status);
        return {id,row,edit:done?null:edit,status,table};
      }).filter(item=>/^\d+$/.test(item.id));
    }
    function filterKey(table){
      const scope=table.parentElement.closest('tr')||table.closest('.ant-table-wrapper')||table.parentElement;
      // Radio captions include live counts (e.g. 标注中 98 -> 97 after submit).
      // Compare their stable values, not the changing caption/count or React ID.
      return [...scope.querySelectorAll('input:checked,input[type="search"],input[placeholder*="任务ID"]')].map(el=>el.type==='radio'||el.type==='checkbox'?el.type+':'+el.value:el.value).join('|');
    }
    const pageKey=table=>clean((table.closest('.ant-table-wrapper')||table.parentElement).querySelector('.ant-pagination-item-active')?.getAttribute('title')||'1');
    const ANCHOR='task-submit-control:last-edited:v1';
    function projectHint(){
      const title=dialog(submit())?.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||'';
      const date=title.match(/20\d{2}-\d{2}-\d{2}/)?.[0];
      if(!date)return null;
      const found=[];
      for(const table of doc.querySelectorAll('table')){
        const heads=ownHeaders(table),idIndex=heads.findIndex(h=>h==='项目ID'),nameIndex=heads.findIndex(h=>h==='项目');
        if(idIndex<0||nameIndex<0)continue;
        for(const row of table.querySelectorAll('tbody tr'))if(row.closest('table')===table&&clean(row.cells[nameIndex]?.textContent)===date){
          const id=clean(row.cells[idIndex]?.textContent);if(/^\d+$/.test(id))found.push(id);
        }
      }
      return found.length===1?found[0]:null;
    }
    function capture(sourceId){
      // The editor may hide/unmount the list. List metadata helps choose the
      // next task, but must never be a prerequisite for clicking Submit.
      const found=tables(true).flatMap(table=>taskRows(table,true)).filter(row=>row.id===sourceId);
      if(found.length===1){
        const current=found[0],rows=taskRows(current.table,true),index=rows.findIndex(row=>row.id===sourceId),project=projectId(current.table);
        if(project)return {project,sourceId,after:rows.slice(index+1).map(row=>row.id),seen:rows.map(row=>row.id),filter:filterKey(current.table),page:pageKey(current.table)};
      }
      try{
        const saved=JSON.parse(win.sessionStorage.getItem(ANCHOR)||'null');
        if(saved?.plan?.sourceId===sourceId&&Date.now()-saved.at<12*3600000)return saved.plan;
      }catch{}
      return {sourceId,deferred:true,projectHint:projectHint()};
    }
    function rememberEdit(event){
      const button=event.target?.closest?.('button,a,[role="button"]');
      if(!button||! /^(编辑|编辑标注)$/.test(label(button)))return;
      const row=button.closest('tr'),table=row?.closest('table');if(!table)return;
      const id=taskRows(table,true).find(item=>item.row===row)?.id;if(!id)return;
      const plan=capture(id);if(plan.deferred)return;
      try{win.sessionStorage.setItem(ANCHOR,JSON.stringify({at:Date.now(),plan}));}catch{}
    }
    function suppliedEdit(plan){
      const button=xpath(XP.edit);
      if(!button||!enabled(button)||! /^(编辑|编辑标注)$/.test(label(button)))return null;
      const row=button.closest('tr'),table=row?.closest('table');if(!table)return null;
      const project=projectId(table),item=taskRows(table).find(item=>item.row===row&&item.edit===button);
      if(!project||!item||item.id===plan.sourceId||(plan.projectHint&&project!==plan.projectHint))return null;
      return {id:item.id,project,via:'supplied-xpath'};
    }
    async function resolveDeferred(plan,check){
      const started=Date.now(),end=started+60000;let expanded=false,pages=0,table=null,signature=null,stableAt=started;
      while(Date.now()<end&&pages<50){
        check();
        const found=tables().flatMap(table=>taskRows(table)).filter(row=>row.id===plan.sourceId);
        if(found.length>1)throw Error('列表中有多个同编号任务，未点击编辑。');
        if(found.length===1){const fresh=capture(plan.sourceId);if(fresh.deferred)throw Error('无法确定任务所属项目，未点击编辑。');return {plan:fresh};}
        const supplied=suppliedEdit(plan);if(supplied)return {target:supplied};
        if(plan.projectHint){
          table=oneTable(tables().filter(table=>projectId(table)===plan.projectHint));
          if(!table&&!expanded){
            const projectRows=[...doc.querySelectorAll('tr[data-row-key]')].filter(row=>row.getAttribute('data-row-key')===plan.projectHint&&row.querySelector('[aria-label="展开行"]'));
            if(projectRows.length===1){const button=projectRows[0].querySelector('[aria-label="展开行"]');if(enabled(button)){check();button.click();expanded=true;}}
          }
          if(table){
            const rows=taskRows(table),currentSignature=rows.map(row=>row.id).join('|');
            if(currentSignature!==signature){signature=currentSignature;stableAt=Date.now();}
            const wrapper=table.closest('.ant-table-wrapper')||table.parentElement,pager=wrapper.querySelector('li.ant-pagination-next button,[data-task-next-page]');
            if(!pager||!enabled(pager)){
              if(Date.now()-stableAt<(rows.length?1200:5000)){await new Promise(resolve=>setTimeout(resolve,120));continue;}
              break;
            }
            const beforePage=currentSignature;check();pager.click();pages++;
            const pageEnd=Date.now()+12000;let changed=false;
            do{check();await new Promise(resolve=>setTimeout(resolve,120));table=oneTable(tables().filter(table=>projectId(table)===plan.projectHint));if(table&&taskRows(table).map(row=>row.id).join('|')!==beforePage){changed=true;break;}}while(Date.now()<pageEnd);
            if(!changed)throw Error('列表下一页未加载成功，没有重复翻页。');
            continue;
          }
        }else if(Date.now()-started>=5000)break;
        await new Promise(resolve=>setTimeout(resolve,120));
      }
      throw Error('返回列表后仍无法确认下一条位置；未点击编辑，也不会重复提交。');
    }
    function findTable(plan){return oneTable(tables().filter(table=>projectId(table)===plan.project));}
    function oneTable(found){if(found.length>1)throw Error('同项目出现多张任务表，无法唯一定位。');return found[0]||null;}
    async function next(plan,check){
      if(plan.deferred){const resolved=await resolveDeferred(plan,check);if(resolved.target)return resolved.target;plan=resolved.plan;}
      let table=findTable(plan),expanded=false;
      const end=Date.now()+60000;
      for(let pages=0;pages<50&&Date.now()<end;){
        check();
        if(!table){
          const projectRows=[...doc.querySelectorAll('tr[data-row-key]')].filter(row=>row.getAttribute('data-row-key')===plan.project&&row.querySelector('[aria-label="展开行"]'));
          if(!expanded&&projectRows.length===1){const toggle=projectRows[0].querySelector('[aria-label="展开行"]');if(enabled(toggle)){toggle.click();expanded=true;}}
          await new Promise(resolve=>setTimeout(resolve,120));table=findTable(plan);continue;
        }
        if(filterKey(table)!==plan.filter)throw Error('返回列表后筛选条件已改变。请恢复原筛选后人工打开下一条，避免跳错顺序。');
        if(!pages&&pageKey(table)!==plan.page)throw Error('返回列表后页码已改变，请恢复原页码后人工打开下一条，避免跳错顺序。');
        const rows=taskRows(table);
        let candidate=null;
        if(pages){candidate=rows.find(row=>row.edit);}
        else {
          for(const id of plan.after){const row=rows.find(row=>row.id===id&&row.edit);if(row){candidate=row;break;}}
          const index=rows.findIndex(row=>row.id===plan.sourceId);
          if(!candidate&&index>=0)candidate=rows.slice(index+1).find(row=>row.edit);
          // A filtered list may remove the just-submitted row and pull a new row
          // into the last slot; use new IDs rather than reusing a numeric index.
          if(!candidate)candidate=rows.find(row=>row.edit&&!plan.seen.includes(row.id));
        }
        if(candidate)return {id:candidate.id,project:plan.project};
        const wrapper=table.closest('.ant-table-wrapper')||table.parentElement;
        const pager=wrapper.querySelector('li.ant-pagination-next button,[data-task-next-page]');
        if(!pager||!enabled(pager))return null;
        const signature=rows.map(row=>row.id).join('|');
        check();pager.click();pages++;
        const pageEnd=Date.now()+12000;let changed=false;
        do{check();await new Promise(resolve=>setTimeout(resolve,120));table=findTable(plan);if(table&&taskRows(table).map(row=>row.id).join('|')!==signature){changed=true;break;}}while(Date.now()<pageEnd);
        if(!changed)throw Error('下一页没有加载成功，已停止，没有重复翻页。');
      }
      throw Error('项目列表尚未加载或翻页范围过大，请在列表人工定位下一条。');
    }
    function click(el){if(!enabled(el))throw Error('目标按钮已隐藏或不可用，请检查原网页。');el.click();}
    function isList(){
      if(currentId()||confirm())return false;
      // The URL can change before the editor's closing animation finishes.
      // Wait until its actual submit control disappears before opening another.
      return !controls(doc).some(el=>visible(el)&&/^(提交|提交标注)$/.test(label(el))&&
        /任务\s*#?\s*\d+/.test(dialog(el)?.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||''));
    }
    function reviewBusy(){const button=doc.getElementById('dog-review-plugin-root')?.shadowRoot?.getElementById('bulkStop');return !!button&&!button.hidden;}
    return {allowed,currentId,submit,confirm,capture,next,isList,reviewBusy,rememberEdit,submitBlockReason:()=>/^\/skin\/?$/.test(win.location.pathname)?'此页面无法确认下一条任务，请在任务列表中使用 N，或在网页手动提交。':'',
      clickSubmit:id=>{if(currentId()!==id)throw Error('任务已切换，停止提交。');click(submit());},
      clickConfirm:id=>{if(currentId()!==id)throw Error('任务已切换，停止确认。');click(confirm());},
      clickEdit:target=>{
        const found=tables().filter(t=>projectId(t)===target.project).flatMap(taskRows).filter(row=>row.id===target.id&&row.edit);
        if(found.length!==1)throw Error('下一条编辑目标已变化，停止点击。');click(found[0].edit);
      },
      diagnose:()=>`当前任务：${currentId()||'列表'}；提交：${submit()?'已定位':'未定位'}；确认：${confirm()?'已定位':'未显示'}；可见任务表：${tables().length}；XPath 编辑示例：${xpath(XP.edit)?'存在':'当前未出现'}`};
  }
  const api={create,XP};global.DogTaskNextWorkbench=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
