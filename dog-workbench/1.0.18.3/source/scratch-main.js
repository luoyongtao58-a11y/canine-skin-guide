// This function runs in the workbench page only for the scratch shortcuts.
// It uses the page's own save/refresh callbacks around its candidate endpoint.
async function dogScratchMain(input) {
  const fail = message => ({ok:false,message});
  let sent = false;
  try {
    if (!input || location.origin !== input.expectedOrigin) return fail('当前页面不是指定标注工作台。');
    if (!['抓挠','抓挠-头颈耳','抓挠-躯干','抓挠-肩胸'].includes(input.labelName) || !/^\d+$/.test(String(input.taskId)) || !/^scratch-[a-z0-9-]+$/.test(input.marker) || !Number.isInteger(input.startMs) || !Number.isInteger(input.endMs) || input.endMs<=input.startMs) return fail('片段信息无效，未修改标签。');
    const knownPath = /^\/(?:tasks|skin|projects)\/?$/.test(location.pathname);
    const findContext = () => {
      const rows = [...document.querySelectorAll('tr[data-dog-scratch-token]')].filter(row=>row.getAttribute('data-dog-scratch-token')===input.marker && row.getAttribute('data-dog-suspect-playing')==='true' && row.isConnected && row.getClientRects().length);
      if (rows.length!==1) throw Error('当前选中片段已改变，已停止。');
      const row=rows[0],scope=row.closest('.ant-modal-content,[role="dialog"],.el-dialog');
      const title=scope?.querySelector('.ant-modal-title,h1,h2,h3')?.textContent||'';
      const modalId=title.match(/标注.*?任务\s*#?\s*(\d+)/)?.[1]||null;
      const urlId=new URL(location.href).searchParams.get('task');
      if (!knownPath&&!modalId) throw Error('请先打开标注任务，再使用抓挠快捷键。');
      if ((!urlId&&!modalId)||(urlId&&urlId!==String(input.taskId))||(modalId&&modalId!==String(input.taskId))) throw Error('任务已切换，已停止。');
      const key=Object.keys(row).find(k=>k.startsWith('__reactFiber$'));
      let fiber=key&&row[key],props=null;
      for(let hops=0;fiber&&hops<150;hops++,fiber=fiber.return){
        const p=fiber.memoizedProps;
        if(Array.isArray(p?.candidates)&&Array.isArray(p?.labels)&&typeof p.onBeforeDecide==='function'&&typeof p.onDecided==='function'){props=p;break;}
      }
      if(!props)throw Error('未能安全连接工作台的候选片段流程，未修改标签。');
      // The workbench keeps a set of recently handled IDs in the candidate
      // component. Its own handler adds the ID before refreshing the list.
      const recentHooks=[];
      for(let hook=fiber.memoizedState,n=0;hook&&n<100;hook=hook.next,n++) {
        if(Object.prototype.toString.call(hook.memoizedState)==='[object Set]' && typeof hook.queue?.dispatch==='function') recentHooks.push(hook);
      }
      if(recentHooks.length!==1)throw Error('未找到工作台的刚处理记录，未修改标签；请手动处理本条。');
      const candidates=props.candidates.filter(c=>c.start_time_ms===input.startMs&&c.end_time_ms===input.endMs&&c.status==='pending');
      if(candidates.length!==1)throw Error('当前时间对应的待确认候选不唯一或已处理，未修改标签。');
      const labels=props.labels.filter(l=>l.display_name===input.labelName&&l.id!=null);
      if(labels.length!==1)throw Error('当前项目所选抓挠标签不唯一或不存在，未修改标签。');
      return {props,candidate:candidates[0],label:labels[0],remember:recentHooks[0].queue.dispatch};
    };
    let initial=findContext();
    const candidateId=initial.candidate.id,labelId=initial.label.id;
    if(candidateId==null||!/^[0-9]+$/.test(String(candidateId))||!/^[0-9]+$/.test(String(labelId)))return fail('片段或标签编号无效，未修改标签。');
    await initial.props.onBeforeDecide();
    const current=findContext();
    if(current.candidate.id!==candidateId||current.label.id!==labelId) return fail('保存后片段或标签发生变化，已停止。');
    let token;
    try {token=JSON.parse(localStorage.getItem('smart-label-auth')||'null')?.state?.accessToken;} catch {}
    if(!token)return fail('未读取到当前工作台登录状态，请刷新后重试。');
    const before=await fetch('/api/v1/candidates?task_id='+encodeURIComponent(input.taskId),{headers:{'Authorization':'Bearer '+token}});
    if(!before.ok)return fail('无法核对工作台当前候选片段，未修改标签。');
    let beforeData;try{beforeData=await before.json();}catch{return fail('无法读取工作台当前候选片段，未修改标签。');}
    const pending=Array.isArray(beforeData?.data)?beforeData.data:Array.isArray(beforeData)?beforeData:null;
    const sameTime=pending?.filter(c=>c.status==='pending'&&c.start_time_ms===input.startMs&&c.end_time_ms===input.endMs);
    if(!sameTime||sameTime.length!==1||sameTime[0].id!==candidateId)return fail('工作台候选片段已变化或时间不唯一，未修改标签。');
    const latest=findContext();
    if(latest.candidate.id!==candidateId||latest.label.id!==labelId)return fail('候选片段或标签已变化，未修改标签。');
    sent = true;
    const response=await fetch('/api/v1/candidates/'+encodeURIComponent(candidateId)+'/decide',{
      method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},
      body:JSON.stringify({decision:'confirmed',label_id:labelId,uncertain_reason:null})
    });
    if(!response.ok)return fail('工作台拒绝了抓挠确认（HTTP '+response.status+'），请在网页检查该片段。');
    let reply;try{reply=await response.json();}catch{return fail('请求已发送，但无法核对工作台返回结果；请检查该片段，避免重复操作。');}
    if(reply&&typeof reply==='object'&&'code' in reply&&reply.code!==0)return fail('工作台未接受抓挠确认，请检查该片段。');
    try {
      current.remember(previous=>new Set([...previous,candidateId]));
      await current.props.onDecided(current.candidate,'confirmed');
    }
    catch{return fail('工作台已接受请求，但列表刷新失败；请检查当前片段，避免重复操作。');}
    const check=await fetch('/api/v1/candidates?task_id='+encodeURIComponent(input.taskId),{headers:{'Authorization':'Bearer '+token}});
    if(!check.ok)return fail('抓挠请求已完成，但无法核对结果；请检查该片段。');
    let data;try{data=await check.json();}catch{return fail('抓挠请求已完成，但无法读取核对结果；请检查该片段。');}
    const rows=Array.isArray(data?.data)?data.data:Array.isArray(data)?data:null;
    const verified=rows?.filter(c=>c.id===candidateId && c.status==='confirmed' && c.decided_label_id===labelId && c.start_time_ms===input.startMs && c.end_time_ms===input.endMs);
    if(!verified || verified.length!==1)return fail('抓挠请求已完成，但候选结果尚未匹配；请检查该片段。');
    return {ok:true};
  } catch (error) {return fail(sent?'请求已发送但结果不明，请先检查该片段，避免重复操作。':error?.message||'操作未完成，请检查当前片段。');}
}
if (typeof module!=='undefined'&&module.exports) module.exports={dogScratchMain};
