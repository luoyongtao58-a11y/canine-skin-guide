(() => {
  'use strict';
  const suite=globalThis.DogAnnotationSuite;
  if(!suite?.ready||suite.has('submit')||!globalThis.DogTaskNextFlow||!globalThis.DogTaskNextWorkbench)return;
  const port=DogTaskNextWorkbench.create(document);
  if(!port.allowed()&&!globalThis.DogSiteConfig?.allowed(location.href))return;
  port.reviewBusy=()=>suite.busy('review')||suite.busy('player')||suite.busy('workbench');
  document.addEventListener('click',port.rememberEdit,true);
  const host=document.createElement('div');host.id='task-submit-control-root';host.dataset.version='0.1.2';
  const root=host.attachShadow({mode:'open'});suite.mount('submit',host);
  root.innerHTML=`<style>
    :host{all:initial;position:fixed;left:20px;top:94px;z-index:2147483645;font:13px/1.5 system-ui,'Microsoft YaHei',sans-serif;color:#203449}
    *{box-sizing:border-box}[hidden]{display:none!important}button{font:inherit;cursor:pointer;background:white;color:#203449;border:1px solid #ccd8e6;border-radius:7px;padding:8px}button:disabled{opacity:.45;cursor:default}
    .panel{width:min(292px,calc(100vw - 16px));max-height:calc(100vh - 24px);overflow:auto;border:1px solid #ccd8e6;border-radius:12px;background:white;box-shadow:0 8px 30px #20344930}.head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border-bottom:1px solid #edf1f7;cursor:grab;touch-action:none;user-select:none}.head strong{font-size:14px}.body{padding:12px}.muted{font-size:12px;color:#66778c;margin:0 0 10px}.primary{background:#2763ce;color:white;border-color:#2763ce;width:100%}.row{display:flex;gap:7px;margin-top:8px}.row button{flex:1}.status{font-size:12px;padding:10px;background:#eff4fc;border-radius:7px;white-space:pre-wrap;margin-top:10px}.error{background:#fff0e8;color:#9d4326}#launcher{touch-action:none;box-shadow:0 5px 15px #20344928;background:#2763ce;color:white;border-color:#2763ce;font-weight:650}
  </style><button id="launcher" title="独立控件，按住拖动，单击展开">⠿ 独立提交 · N</button>
  <section class="panel" aria-label="独立提交控件" hidden><div class="head"><strong>⠿ 独立提交控件 <small>0.1.2</small></strong><button id="close" aria-label="收起提交面板">收起</button></div><div class="body">
  <p class="muted">人工审核完成后按 N：提交 → 确认 → 打开同项目下一条编辑。会执行原网页的真实提交。</p>
  <button class="primary" id="run" aria-keyshortcuts="N">提交、确认并编辑下一条（N）</button>
  <div class="row"><button id="stop" disabled>停止后续操作</button><button id="diagnose">检查定位</button></div>
  <div id="status" class="status" role="status">当前任务审核完成后按 N，提交并打开同项目下一条。无需先展开任务列表。</div>
  <p class="muted" style="margin-top:10px;margin-bottom:0">输入框、下拉框和输入法组词时不触发。长按不重复；下一条打开后等待你审核。</p>
  </div></section>`;
  suite.embed('submit',host);
  const $=id=>root.getElementById(id),panel=root.querySelector('.panel');
  const show=()=>{suite.show('submit');panel.hidden=false;$('launcher').hidden=true;};
  let flow;
  function update(){if(!flow)return;$('run').disabled=flow.busy;$('stop').disabled=!flow.busy;}
  function status(text,error=false){$('status').textContent=text;$('status').className='status'+(error?' error':'');const shared=document.getElementById('dog-annotation-suite-root')?.shadowRoot;if(shared?.getElementById('extraStatus'))shared.getElementById('extraStatus').textContent=text;if(shared?.getElementById('launcher'))shared.getElementById('launcher').title=text;update();}
  const suspectGate=globalThis.DogSuspectGate.install(document,port,message=>status(message,true));
  flow=DogTaskNextFlow.create({port,storage:sessionStorage,onStatus:status});
  suite.register('submit',{busy:()=>flow.busy,stop:()=>flow.stop()});
  $('run').onclick=async()=>{
    show();
    const legacy=document.getElementById('dog-task-next-root')?.shadowRoot;
    if(legacy&&legacy.getElementById('stop')?.disabled===false){status('上一版 N 控件仍在运行，请先停止旧流程。',true);return;}
    try{suspectGate.assertClear();}catch(error){status(error.message,true);return;}
    await flow.start();update();
  };
  $('stop').onclick=()=>{flow.stop();update();};
  $('diagnose').onclick=()=>{try{status(port.diagnose());}catch(error){status(error.message,true);}};
  $('close').onclick=()=>{panel.hidden=true;$('launcher').hidden=false;fit();};
  $('launcher').onclick=()=>{if(suppressClick){suppressClick=false;return;}show();};
  let suppressClick=false;
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.repeat||e.isComposing||e.keyCode===229||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||e.getModifierState?.('AltGraph')||!port.allowed())return;
    if(e.code!=='KeyN'&&(e.code||String(e.key).toLowerCase()!=='n'))return;
    const path=[...(e.composedPath?.()||[e.target]),document.activeElement,root.activeElement];
    if(path.some(el=>el?.matches?.('input,textarea,select,[role="textbox"],[role="combobox"]')||el?.isContentEditable))return;
    e.preventDefault();e.stopPropagation();if(!flow.busy)$('run').click();
  },true);
  if(document.getElementById('dog-task-next-root')){
    status('检测到上一版 N 控件。请停用旧 N 插件，保存草稿后刷新任务页，以清除旧快捷键；三个旧插件都需停用。',true);
  } else if(port.allowed())flow.resume().then(update).catch(error=>status(error.message,true));
})();
