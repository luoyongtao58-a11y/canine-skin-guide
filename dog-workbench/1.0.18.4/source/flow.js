(function(global){
  'use strict';
  const KEY='task-submit-control:pending:v1';
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function create({port,storage,onStatus=()=>{},now=Date.now,delay=sleep,timeout=25000}) {
    let running=false,active=null;
    const save=op=>{storage.setItem(KEY,JSON.stringify(op));if(storage.getItem(KEY)!==JSON.stringify(op))throw Error('流程进度无法保存，已停止。');};
    const clear=()=>storage.removeItem(KEY);
    const check=op=>{
      if(active!==op||op.cancelled)throw Error('操作已停止；已执行的提交不会撤回，请核对原网页状态。');
      if(!port.allowed())throw Error('已离开任务页，流程停止。');
      if(now()-op.startedAt>180000)throw Error('流程已超时，已停止；请核对当前任务。');
    };
    async function wait(op,read,message) {
      const end=now()+timeout;
      do {check(op);const result=read();if(result)return result;await delay(120);}while(now()<end);
      throw Error(message);
    }
    function guardSource(op) {
      check(op);const id=port.currentId();
      if(id&&id!==op.sourceId)throw Error('当前任务已改变，已停止，未点击另一条任务的提交或确认。');
    }
    async function drive(op){
      if(running)return {ok:false,busy:true};
      running=true;active=op;
      try {
        check(op);
        if(op.phase==='submit') {
          guardSource(op);
          if(port.confirm())throw Error('页面已有确认窗口，请先人工处理后再按 N。');
          if(!port.submit())throw Error('未找到唯一可用的提交按钮，请先进入可编辑任务。');
          op.phase='confirm';save(op); // Save before each click; navigation cannot repeat it.
          onStatus(`正在提交任务 #${op.sourceId}，等待原网页确认窗口…`);
          port.clickSubmit(op.sourceId);
        }
        if(op.phase==='confirm') {
          onStatus(`等待任务 #${op.sourceId} 的提交确认窗口…`);
          await wait(op,()=>{guardSource(op);return port.confirm();},'未出现唯一的提交确认窗口。可能存在未完成片段或网页校验提示，请在原网页处理；没有重复提交。');
          guardSource(op);op.phase='list';save(op);
          port.clickConfirm(op.sourceId);
        }
        if(op.phase==='list') {
          onStatus('已点击提交确认，等待返回任务列表…');
          await wait(op,()=>{guardSource(op);return port.isList();},'提交后没有返回任务列表。请核对原网页提示；没有重复点击确认。');
          op.submitted=true;save(op);
          onStatus('已返回列表，正在定位同项目的下一条可编辑任务…');
          const next=await port.next(op.plan,()=>{check(op);if(!port.isList())throw Error('列表已被切换，停止打开下一条。');});
          check(op);
          if(!next){clear();onStatus('本条已提交；当前项目在此位置之后没有可编辑任务，流程结束。');return {ok:true,end:true};}
          if(!next.id||next.id===op.sourceId)throw Error('下一条任务编号无法确认，已停止，没有点击编辑。');
          op.nextId=next.id;op.phase='edit';save(op);
          port.clickEdit(next);
        }
        if(op.phase==='edit') {
          onStatus(`正在打开下一条 #${op.nextId}…`);
          await wait(op,()=>{
            const id=port.currentId();
            if(id&&id!==op.sourceId&&id!==op.nextId)throw Error('打开的任务编号与计划不同，已停止。');
            return id===op.nextId&&port.submit();
          },'点击编辑后未进入预期任务。请检查是否有权限或加载提示；没有重复点击。');
          clear();onStatus(`任务 #${op.sourceId} 已提交，已打开 #${op.nextId}。请人工审核完成后再按 N。`);
          return {ok:true,nextId:op.nextId};
        }
        throw Error('流程状态无法识别，已停止。');
      }catch(error){try{clear();}catch{}onStatus(op.submitted?`任务 #${op.sourceId} 已提交；下一条未打开：${error.message}`:'已停止：'+error.message,true);return {ok:false,error:error.message};}
      finally{running=false;active=null;}
    }
    async function start(){
      if(running)return {ok:false,busy:true};
      try {
        if(!port.allowed())throw Error('请在原网页任务页使用。');
        const blocked=port.submitBlockReason?.();if(blocked)throw Error(blocked);
        if(port.reviewBusy())throw Error('标注插件仍在批量处理，请等它完成后再提交。');
        const sourceId=port.currentId();if(!sourceId)throw Error('请先进入当前任务的编辑页面；列表页不会直接提交。');
        let plan;
        try{plan=port.capture(sourceId);}catch(error){plan={sourceId,deferred:true,note:error.message};}
        if(!plan)plan={sourceId,deferred:true};
        const op={schema:1,sourceId,plan,startedAt:now(),phase:'submit'};
        return await drive(op);
      }catch(error){onStatus('未开始：'+error.message,true);return {ok:false,error:error.message};}
    }
    async function resume(){
      if(running)return;
      let op;
      try{op=JSON.parse(storage.getItem(KEY)||'null');}catch{try{clear();}catch{}return;}
      if(!op)return;
      if(op.schema!==1||!op.plan||!/^\d+$/.test(op.sourceId)||!Number.isFinite(op.startedAt)||op.startedAt>now()||!['confirm','list','edit'].includes(op.phase)||(op.phase==='edit'&&!/^\d+$/.test(op.nextId))||now()-op.startedAt>180000){clear();onStatus('旧流程已失效。请检查页面后重新按 N。',true);return;}
      return drive(op);
    }
    function stop(){if(active)active.cancelled=true;try{clear();}catch{}onStatus('已请求停止。已执行的提交不会撤回，请核对原网页。');}
    return {start,resume,stop,get busy(){return running;}};
  }
  const api={create,KEY};global.DogTaskNextFlow=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
