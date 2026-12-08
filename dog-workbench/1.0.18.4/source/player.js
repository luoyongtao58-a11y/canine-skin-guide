(() => {
  'use strict';
  const suite=globalThis.DogAnnotationSuite;
  if(!suite?.ready||suite.has('player'))return;
  const C=globalThis.DogSuspectKeys;
  const demo=document.documentElement.dataset.suspectKeysDemo==='true';
  const site=globalThis.DogSiteConfig;
  const taskPage=()=>demo||!!site?.isAnnotationPage(document);
  if(!C||(!demo&&!site?.allowed(location.href)))return;
  const seedXPath='/html/body/div[11]/div/div[2]/div/div[1]/div/div[2]/div/div/div/div[3]/div[2]/div/div/div[2]/div/div/div/div/div/div/div/div/table/tbody/tr[2]/td[8]/div/div[3]/button';
  const host=document.createElement('div');host.id='dog-suspect-player-root';host.dataset.version='0.1.2';
  const root=host.attachShadow({mode:'open'});suite.mount('player',host);
  root.innerHTML=`<style>:host{all:initial;position:fixed;bottom:16px;left:16px;z-index:2147483610;font:13px/1.5 system-ui,"Microsoft YaHei",sans-serif;color:#173c44}*{box-sizing:border-box}button{font:inherit;border:1px solid #c5dddd;border-radius:6px;padding:6px 9px;background:white;color:#173c44;cursor:pointer}button:disabled{opacity:.45;cursor:default}.panel{width:min(286px,calc(100vw - 32px));border:1px solid #b3d5d2;border-radius:10px;background:#f5fcfb;box-shadow:0 4px 24px #12333324;padding:10px}.head{display:flex;align-items:center;justify-content:space-between;gap:10px}.body{margin-top:8px}.actions{display:flex;gap:5px;margin:8px 0}.actions button{flex:1}#position{font-weight:600}#range,#keys{font-size:12px;color:#577375}#message{font-size:12px;white-space:pre-line;margin-top:6px}#next{background:#087f8c;color:white;border-color:#087f8c}#enabled{margin-top:8px}[hidden]{display:none!important}</style>
  <button id="launcher" hidden>疑似快看</button><section class="panel" aria-label="疑似片段快捷播放"><div class="head"><strong>疑似快看 · 快捷播放</strong><button id="fold" aria-label="收起快捷播放面板">收起</button></div><div class="body"><div id="position">正在读取疑似列表…</div><div id="range">展开原网页疑似片段列表即可使用。</div><div class="actions"><button id="previous">上一条</button><button id="replay">循环播放</button><button id="next">下一条</button></div><button id="pause">暂停／继续片段</button><div id="keys"></div><button id="enabled">暂停快捷键</button><div id="message" role="status">首次按 → 播放第一条，也可先用鼠标选一条。</div></div></section>`;
  const $=id=>root.getElementById(id),pageStyle=document.createElement('style');
  suite.embed('player',host);
  pageStyle.textContent='tr[data-dog-suspect-playing="true"]{outline:2px solid #087f8c!important;outline-offset:-2px}';
  document.documentElement.append(pageStyle);
  const taskKey=()=>{const url=new URL(location.href);const id=globalThis.DogSiteConfig?.currentTaskId ? globalThis.DogSiteConfig.currentTaskId(document) : url.searchParams.get('task');return url.origin+url.pathname+'?task='+(id||'');};
  let prefs=C.settings(C.defaults),cursor=null,busy=false,task=taskKey(),marked=null,lastList=[],lastError='',settingsReady=false;
  suite.register('player',{busy:()=>busy,stop:()=>{}});
  const visible=node=>!!node?.isConnected&&!!node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&!node.closest('[hidden],[inert],[aria-hidden="true"]');
  const enabled=node=>!node.disabled&&!node.closest('[aria-disabled="true"],button:disabled');
  function button(row,type){
    return [...row.querySelectorAll('button,a,[role="button"]')].find(node=>{
      if(!visible(node)||!enabled(node))return false;
      if(node.querySelector('button,a,[role="button"]'))return false;
      const text=C.clean(node.textContent||node.getAttribute('aria-label')||node.title).replace(/[▶▸⏸⏯↻↺⟳]/g,'');
      return text.length<24&&(type==='loop'?/循环播放/.test(text):type==='stop'?/停止循环/.test(text):/暂停.*继续|^(?:暂停|继续|恢复播放|暂停播放|继续播放)$/.test(text));
    });
  }
  function headers(table){
    const container=table.closest('.ant-table-container,.ant-table-wrapper,.el-table,.el-table__inner-wrapper');
    const head=table.querySelector('thead tr')||container?.querySelector('thead tr');
    return head?[...head.children].map(cell=>C.clean(cell.textContent)):[];
  }
  function suspectTable(table){const h=headers(table);return h.includes('时间')&&h.includes('状态')&&h.some(name=>/线索|置信度|模型看到了什么/.test(name));}
  function collect(){
    const tables=[...document.querySelectorAll('table')].filter(table=>visible(table)&&suspectTable(table));
    let anchor=null;try{const node=document.evaluate(seedXPath,document,null,XPathResult.FIRST_ORDERED_NODE_TYPE,null).singleNodeValue;const table=node?.closest?.('table');if(node?.matches?.('button,a,[role="button"]')&&visible(node)&&tables.includes(table))anchor=table;}catch{}
    const result=[];
    for(const table of anchor?[anchor]:tables){
      const h=headers(table),timeAt=h.indexOf('时间'),trackAt=h.findIndex(name=>name==='轨'||name==='对象');
      for(const row of table.querySelectorAll('tbody tr')){
        if(!visible(row)||row.closest('table')!==table||(!button(row,'loop')&&!button(row,'stop')))continue;
        const cells=[...row.children].filter(node=>node.tagName==='TD'),range=C.times(cells[timeAt]?.textContent);
        if(range.length!==2||!(range[1]>range[0]))continue;
        const item={row,start:range[0],end:range[1],track:cells[trackAt]?.textContent.trim()||'',range:cells[timeAt].textContent.trim()};item.key=C.key(item);result.push(item);
      }
    }
    if(new Set(result.map(item=>item.key)).size!==result.length)throw Error('疑似列表中存在相同时间的多个目标，请先筛选到一个目标后再播放。');
    return result;
  }
  function say(text){$('message').textContent=text;}
  function setPrefs(value){
    prefs=C.settings({...C.defaults,enabled:value?.enabled!==false});$('keys').textContent='← 上一条 · → 下一条（自动循环播放）';
    $('enabled').textContent=prefs.enabled?'暂停快捷键':'启用快捷键';
    if(!prefs.enabled)say('快捷键已暂停；原网页仍可照常操作。');
  }
  let rowObserver=null, observedTables=[], listDirty=true, cachedRows=new Set();
  function identityChanges(records){
    return records.some(record=>{
      const target=record.target.nodeType===3?record.target.parentElement:record.target;
      const row=target?.closest?.('tr');
      if(!row||target===row)return true; // Rows or cells were added/replaced.
      const cell=target.closest?.('td,th');if(!cell)return true;
      const table=row.closest('table'),h=table?headers(table):[],cells=[...row.children].filter(node=>node.tagName==='TD');
      const column=cells.indexOf(cell),track=h.findIndex(name=>name==='轨'||name==='对象');
      if(column<0||column===h.indexOf('时间')||(track>=0&&column===track))return true;
      // Recheck the changed row, including when its last button was removed.
      // Normal loop/stop text changes remain playable and need no full rescan.
      const usable=visible(row)&&!!(button(row,'loop')||button(row,'stop'));
      return usable!==cachedRows.has(row);
    });
  }
  function watchRows(items){
    if(typeof MutationObserver==='undefined')return;
    const tables=[...new Set(items.map(item=>item.row.closest('table')).filter(Boolean))];
    if(!rowObserver)rowObserver=new MutationObserver(records=>{if(identityChanges(records))listDirty=true;});
    if(tables.length!==observedTables.length||tables.some((table,i)=>table!==observedTables[i])){
      rowObserver.disconnect();observedTables=tables;
      for(const table of tables){
        const region=table.closest('.ant-collapse-item,.ant-table-wrapper,.el-table')||table;
        rowObserver.observe(region,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden','disabled','aria-hidden','aria-disabled','aria-expanded','aria-label','title','role','data-row-key']});
      }
    }else rowObserver.takeRecords();
    listDirty=false;
  }
  function sync(){
    const currentTask=taskKey();
    if(currentTask!==task){task=currentTask;cursor=null;if(marked)marked.removeAttribute('data-dog-suspect-playing');marked=null;listDirty=true;say('任务已切换，下一次从第一条开始。');}
    if(!taskPage()){lastList=[];lastError='请返回工作台任务页。';$('position').textContent=lastError;for(const name of ['previous','replay','next','pause'])$(name).disabled=true;return;}
    if(rowObserver&&identityChanges(rowObserver.takeRecords()))listDirty=true;
    if(marked&&!marked.isConnected)listDirty=true;
    if(!observedTables.length||observedTables.some(table=>!table.isConnected||!visible(table)))listDirty=true;
    try{if(listDirty||!rowObserver){lastList=collect();cachedRows=new Set(lastList.map(item=>item.row));watchRows(lastList);}lastError='';const index=cursor?lastList.findIndex(item=>item.key===cursor.key):-1;
      const current=index>=0?lastList[index].row:null;
      if(marked!==current){if(marked)marked.removeAttribute('data-dog-suspect-playing');marked=current;if(marked)marked.setAttribute('data-dog-suspect-playing','true');}
      $('position').textContent=index>=0?`第 ${index+1} / ${lastList.length} 条`:`疑似片段 ${lastList.length} 条${cursor?' · 当前行已隐藏或移除':''}`;
      $('range').textContent=index>=0?lastList[index].range:'按循环播放或下一条从第一条开始；也可先用鼠标选一条。';
    }catch(error){lastList=[];if(marked)marked.removeAttribute('data-dog-suspect-playing');marked=null;lastError=error.message;$('position').textContent='列表需要确认';say(lastError);}
    for(const name of ['previous','replay','next','pause'])$(name).disabled=busy||!settingsReady;
  }
  function select(item,list){
    const index=list.findIndex(row=>row.row===item.row);
    cursor={key:item.key,start:item.start,end:item.end,nextKey:list[index+1]?.key,previousKey:list[index-1]?.key,nextKeys:list.slice(index+1).map(row=>row.key),previousKeys:list.slice(0,index).reverse().map(row=>row.key)};
    if(marked&&marked!==item.row)marked.removeAttribute('data-dog-suspect-playing');
    marked=item.row;marked.setAttribute('data-dog-suspect-playing','true');
    globalThis.DogWorkbenchShortcuts?.clearLabeledSelection?.();
    sync();
  }
  async function run(direction){
    suite.show('player');
    if(suite.busy('review')||suite.busy('submit')||suite.busy('workbench')){say('标注或提交流程运行中，请等它结束后再切换播放。');return;}
    if(busy||!settingsReady)return;
    sync();if(lastError){say(lastError);return;}
    const list=lastList,index=C.choose(list,cursor,direction);
    if(index<0){say(!list.length?'未找到可循环播放的疑似片段。请展开疑似列表；只读取当前已加载的行。':direction===0?'当前片段已隐藏或移除，请按下一条选择后续片段。':direction>0?'已到最后一条。加载更多片段后可以继续。':'已到第一条。');return;}
    const item=list[index],expectedTask=task;busy=true;sync();
    try{
      let target=button(item.row,'loop');
      if(!target){
        const stop=button(item.row,'stop');if(!stop)throw Error('当前行循环播放按钮不可用。');
        stop.click();
        const deadline=Date.now()+1500;
        while(Date.now()<deadline&&!target){
          if(taskKey()!==expectedTask||!visible(item.row))throw Error('任务或原行已改变，请重新选择。');
          target=button(item.row,'loop');if(!target)await new Promise(resolve=>setTimeout(resolve,60));
        }
      }
      if(taskKey()!==expectedTask||!visible(item.row)||!target?.isConnected)throw Error('未找到当前行的循环播放按钮，请检查原网页。');
      item.row.scrollIntoView({block:'nearest',inline:'nearest'});target.click();select(item,list);
      say(`已调用第 ${index+1} 条原行“循环播放”。`);
    }catch(error){say('播放未完成：'+error.message);}finally{busy=false;sync();}
  }
  globalThis.DogSuspectPlayer={clearSelection(){if(!cursor&&!marked)return;cursor=null;if(marked)marked.removeAttribute('data-dog-suspect-playing');marked=null;sync();}};
  $('next').onclick=()=>run(1);$('previous').onclick=()=>run(-1);$('replay').onclick=()=>run(0);
  function pause(){
    suite.show('player');
    if(suite.busy('submit')){say('提交流程运行中，请稍后再操作。');return;}
    if(busy||!settingsReady)return;
    sync();const item=cursor?lastList.find(item=>item.key===cursor.key):null;
    if(!item){say('请先按循环播放快捷键选定一个片段。');return;}
    const target=button(item.row,'pause');
    if(!target){say('当前行没有可用的暂停／继续按钮，请先开始循环播放。');return;}
    target.click();say('已调用当前片段原行的“暂停／继续”。');
  }
  $('pause').onclick=pause;
  $('fold').onclick=()=>{root.querySelector('.panel').hidden=true;$('launcher').hidden=false;};
  $('launcher').onclick=()=>{root.querySelector('.panel').hidden=false;$('launcher').hidden=true;sync();};
  $('enabled').onclick=async()=>{
    setPrefs({...prefs,enabled:!prefs.enabled});
    try{if(!demo)await chrome.storage.local.set({suspectPlayerSettings:prefs});}catch(error){say('本页设置已生效，保存设置失败：'+error.message);}
  };
  function currentMarkerValid(){
    if(!cursor||!marked||!visible(marked)||taskKey()!==task||marked.getAttribute('data-dog-suspect-playing')!=='true')return false;
    if(!rowObserver||listDirty)return false;
    if(identityChanges(rowObserver.takeRecords())){listDirty=true;return false;}
    const table=marked.closest('table');if(!table||!suspectTable(table))return false;
    const h=headers(table),cells=[...marked.children].filter(node=>node.tagName==='TD'),times=C.times(cells[h.indexOf('时间')]?.textContent);
    if(times.length!==2)return false;
    const trackAt=h.findIndex(name=>name==='轨'||name==='对象');
    return C.key({start:times[0],end:times[1],track:cells[trackAt]?.textContent.trim()||''})===cursor.key;
  }
  document.addEventListener('keydown',event=>{
    if(!settingsReady||!taskPage())return;
    const direction=C.matches(event,prefs.next)?1:C.matches(event,prefs.previous)?-1:0;
    const mayLabel=/^Key[A-Z]$/.test(event.code)&&event.code!=='KeyA'&&event.code!=='KeyD';
    if(!direction&&!mayLabel)return;
    const path=event.composedPath(),focus=document.activeElement;
    const inSuspectFilter=site?.isSuspectFilterInput?.(focus);
    const editing=C.editing(inSuspectFilter?path.filter(node=>node!==focus):path);
    // Most shortcuts can use the existing row; rescan after identity changes.
    if(cursor&&!event.repeat&&mayLabel&&!editing&&!currentMarkerValid())sync();
    if(!direction||!prefs.enabled||event.defaultPrevented||editing)return;
    event.preventDefault();event.stopImmediatePropagation();if(busy||event.repeat)return;
    void run(direction);
  },true);
  // Observe native playback clicks only. Never cancel native clicks or submit.
  document.addEventListener('click',event=>{
    if(busy||event.composedPath().includes(host))return;
    const target=event.target.closest?.('button,a,[role="button"]'),row=target?.closest('tr');
    if(!row||!C.clean(target.textContent).includes('循环播放'))return;
    sync();const item=lastList.find(item=>item.row===row);if(item)select(item,lastList);
  },true);
  setPrefs(C.defaults);
  (async()=>{
    try{if(!demo){const result=await chrome.storage.local.get('suspectPlayerSettings');setPrefs(result.suspectPlayerSettings||C.defaults);}}
    catch(error){say('使用默认快捷键；读取设置失败：'+error.message);}
    finally{settingsReady=true;sync();}
  })();
  if(!demo&&typeof chrome!=='undefined')chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.suspectPlayerSettings){try{setPrefs(changes.suspectPlayerSettings.newValue||C.defaults);}catch(error){say(error.message);}}});
  setInterval(sync,1000);
})();
