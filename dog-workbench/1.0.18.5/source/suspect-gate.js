(function(global){
  'use strict';
  const XP='/html/body/div[2]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[2]/div/div/div[2]/div/div/div/div/div/div/div/div/table/tbody/tr[3]/td[7]/span';
  const MESSAGE='疑似片段仍有“待确认”，已锁定提交；请全部确认后再提交。';
  const clean=value=>String(value||'').replace(/\s+/g,'');
  function hasPending(doc,scope){
    if(!scope)return false;
    // The header count remains available when rows are folded or filtered out.
    for(const header of scope.querySelectorAll('.ant-collapse-header,[role="button"][aria-expanded]')){
      const count=clean(header.textContent).match(/^疑似片段[（(](\d+)待确认[\/／]/);
      if(count&&Number(count[1])>0)return true;
    }
    const tables=new Set(scope.querySelectorAll('table'));
    try{
      const node=doc.evaluate(XP,doc,null,doc.defaultView.XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;
      if(node&&scope.contains(node))tables.add(node.closest('table'));
    }catch{}
    for(const table of tables){
      if(!table)continue;
      const head=table.querySelector('thead tr:last-child')||table.closest('.ant-table-wrapper,.ant-table-container')?.querySelector('thead tr:last-child');
      const columns=[...(head?.children||[])].map(cell=>clean(cell.textContent));
      if(!columns.includes('时间')||!columns.includes('状态')||!columns.some(name=>/线索|模型看到了什么|频谱/.test(name)))continue;
      const statusAt=columns.indexOf('状态');
      // Include loaded hidden rows; folding the list must not bypass the lock.
      for(const row of table.querySelectorAll('tbody tr')){
        if(row.closest('table')!==table)continue;
        const cells=[...row.children].filter(cell=>cell.tagName==='TD');
        if(/^待确认(?:$|[（(：:])/.test(clean(cells[statusAt]?.textContent)))return true;
      }
    }
    return false;
  }
  function install(doc,port,onBlocked=()=>{}){
    function scope(){
      const submit=port.submit();
      if(submit)return submit.closest('[role="dialog"],[role="alertdialog"],.ant-modal-content,.el-dialog');
      const id=port.currentId();
      const dialogs=[...doc.querySelectorAll('.ant-modal-content,[role="dialog"],.el-dialog')].filter(node=>{
        const title=node.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||'';
        return title.match(/任务\s*#?\s*(\d+)/)?.[1]===id;
      });
      return dialogs.find(node=>!dialogs.some(other=>other!==node&&node.contains(other)))||null;
    }
    function assertClear(){if(hasPending(doc,scope()))throw Error(MESSAGE);}
    for(const name of ['clickSubmit','clickConfirm']){
      const original=port[name];
      port[name]=(...args)=>{assertClear();return original(...args);};
    }
    doc.addEventListener('click',event=>{
      const button=event.target.closest?.('button');
      if(!button||!/^(提交|提交标注|确认|确定|确认提交|确定提交)$/.test(clean(button.textContent)))return;
      let native;
      try{native=button===port.submit()||button===port.confirm();}catch{return;}
      if(!native||!hasPending(doc,scope()))return;
      event.preventDefault();event.stopImmediatePropagation();onBlocked(MESSAGE);
    },true);
    return {assertClear,hasPending:()=>hasPending(doc,scope())};
  }
  const api={hasPending,install,MESSAGE};global.DogSuspectGate=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
