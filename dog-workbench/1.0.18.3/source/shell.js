(() => {
  'use strict';
  if(globalThis.DogAnnotationSuite)return;
  const demo=document.documentElement.dataset.dogSuiteDemo==='true';
  if(!demo&&!globalThis.DogSiteConfig?.allowed(location.href))return;
  const old=['dog-review-plugin-root','dog-suspect-player-root','task-submit-control-root','dog-task-next-root'].some(id=>document.getElementById(id));
  const host=document.createElement('div');host.id='dog-annotation-suite-root';host.dataset.version='1.0.18.3';
  const root=host.attachShadow({mode:'open'});document.documentElement.append(host);
  root.innerHTML=`<style>
    :host{all:initial;position:fixed;right:18px;top:94px;z-index:2147483646;color:#243244;font:13px/1.5 system-ui,'Microsoft YaHei',sans-serif}
    *{box-sizing:border-box}[hidden]{display:none!important}button{font:inherit;cursor:pointer;color:inherit;border:1px solid #d6dfeb;border-radius:7px;background:white;padding:7px 10px}button:hover{background:#f2f5fb}button:focus-visible{outline:2px solid #5e55ce;outline-offset:2px}
    .panel{width:min(344px,calc(100vw - 16px));background:white;border:1px solid #d6dfeb;box-shadow:0 10px 35px #1b315b30;border-radius:12px;overflow:hidden;display:flex;flex-direction:column;max-height:calc(100vh - 110px)}
    .head{padding:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#f8f9fe;cursor:grab;touch-action:none;user-select:none}.head strong{font-size:15px}.head small{font-size:11px;color:#758198;margin-left:5px}.head button{font-size:12px;padding:4px 8px}.content{overflow:auto;overscroll-behavior:contain;min-height:0}.step{border-top:1px solid #e8edf5}.stepToggle{width:100%;border:0;border-radius:0;display:flex;align-items:center;gap:9px;text-align:left;padding:11px 13px;font-weight:650}.stepToggle[aria-expanded=true]{color:#5444c4;background:#f4f2ff}.number{display:grid;place-items:center;width:22px;height:22px;border-radius:7px;background:#edf0f8}.stepToggle[aria-expanded=true] .number{background:#6553da;color:white}.key{margin-left:auto;font-size:11px;font-weight:400;color:#738097}.stepBody{padding:0 2px 7px}.foot{padding:10px 12px;border-top:1px solid #e8edf5;font-size:11px;color:#63738a;background:#fafbfe}.busy{color:#a95310;margin-bottom:5px;font-weight:600}.busy button{padding:2px 7px;margin-left:8px;font-size:11px}.warning{margin:12px;padding:12px;background:#fff3df;border-radius:8px;font-size:12px}#launcher{background:#6553da;color:white;border-color:#6553da;font-weight:650;box-shadow:0 5px 20px #13213b30;touch-action:none;user-select:none}:host([data-dragging]) .head,:host([data-dragging]) #launcher{cursor:grabbing}
  </style><button id="launcher" title="按住拖动，单击展开；快捷键不会自动弹出面板">⠿ 犬动作工作台</button><section class="panel" aria-label="犬动作工作台合并面板" hidden>
  <div class="head"><strong>⠿ 犬动作工作台<small>双列表 1.0.18.3</small></strong><button id="fold" aria-label="收起合并面板">收起</button></div>
  <div class="content"><div class="warning" id="warning" hidden>检测到旧插件仍在当前页运行。请先保存草稿，停用旧“逐项审核、疑似快看、独立提交”三个扩展，再刷新网页。刷新后只会保留本合并面板。</div>
  ${[['player','看片','← / →'],['review','标注','L 开始 / 停止'],['submit','提交','N 提交下一条']].map(([id,name,key],i)=>`<section class="step" data-step="${id}"><button class="stepToggle" id="tab-${id}" aria-expanded="${i===0}" aria-controls="body-${id}"><span class="number">${i+1}</span>${name}<span class="key">${key}</span></button><div class="stepBody" id="body-${id}" ${i?'hidden':''}></div></section>`).join('')}</div>
  <div class="foot"><div class="busy" id="busy" hidden><span id="busyText"></span><button id="stop">停止</button></div><div id="extraStatus" role="status"></div>疑似片段用 ←／→ 切换 · L 批量标为活动／停止<br>已标注片段用 A／D 切换 · L 当前条改为活动<br>两列表：X 静止/休息 · Z 抓挠-头颈耳 · C 抓挠-躯干 · T 甩头/抖身 · R 抖身 · S 坐 · Y 仰卧 · E 舔前肢 · H 舔后肢 · K 啃后肢 · O 喝水 · J 进食 · F 吠叫 · P 原行有排除时可用<br>Q 撤回当前选中片段 · V 展开／收起已标注<br>B 批量通过 · W 批量撤销，按当前筛选处理，再按同键停止<br>人工判断动作 · 完成后按 N 提交。</div></section>`;
  const $=id=>root.getElementById(id),panel=root.querySelector('.panel');
  const visibilityKey='dog-annotation-suite:visibility:v1';
  let expanded=false;
  try{expanded=sessionStorage.getItem(visibilityKey)==='open';}catch{}
  panel.hidden=!expanded;$('launcher').hidden=expanded;
  function rememberVisibility(open){try{sessionStorage.setItem(visibilityKey,open?'open':'folded');}catch{}}
  const modules=new Map(),components=new Map();
  const busy=name=>!!modules.get(name)?.busy();
  function position(x,y){
    const box=host.getBoundingClientRect(),w=document.documentElement.clientWidth,h=document.documentElement.clientHeight,pad=8;
    host.style.right='auto';host.style.left=Math.max(pad,Math.min(x,w-box.width-pad))+'px';
    host.style.top=Math.max(pad,Math.min(y,h-Math.min(box.height,h-16)-pad))+'px';
    panel.style.maxHeight=Math.max(80,h-parseFloat(host.style.top)-pad)+'px';
  }
  const fit=()=>{const box=host.getBoundingClientRect();position(box.left,box.top);};
  function show(name,{manual=false}={}){
    // Playback, labeling and submission must not change the user's panel state.
    // Only the launcher (also used by the extension popup) explicitly opens it.
    if(!manual)return;
    if(name&&!components.has(name)&&!old)return;
    panel.hidden=false;$('launcher').hidden=true;
    rememberVisibility(true);
    if(name)for(const id of ['player','review','submit']){$('body-'+id).hidden=id!==name;$('tab-'+id).setAttribute('aria-expanded',String(id===name));}
    fit();
  }
  for(const name of ['player','review','submit'])$('tab-'+name).onclick=()=>{
    const open=$('body-'+name).hidden;
    for(const id of ['player','review','submit']){$('body-'+id).hidden=!open||id!==name;$('tab-'+id).setAttribute('aria-expanded',String(open&&id===name));}
    fit();
  };
  $('fold').onclick=()=>{panel.hidden=true;$('launcher').hidden=false;rememberVisibility(false);fit();};
  let drag=null,suppressClick=false;
  $('launcher').onclick=()=>{if(suppressClick){suppressClick=false;return;}show(undefined,{manual:true});};
  for(const handle of [root.querySelector('.head'),$('launcher')])handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||(handle!==$('launcher')&&e.target.closest('button')))return;
    const box=host.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:box.left,top:box.top,handle,moved:false};
    handle.setPointerCapture(e.pointerId);e.preventDefault();
  });
  root.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>4)drag.moved=true;
    if(drag.moved){host.dataset.dragging='true';position(drag.left+dx,drag.top+dy);e.preventDefault();}
  });
  function end(e){if(!drag||e.pointerId!==drag.id)return;if(drag.moved&&drag.handle===$('launcher')){suppressClick=true;setTimeout(()=>{suppressClick=false;},0);}drag=null;delete host.dataset.dragging;}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(name,end);
  window.addEventListener('resize',fit);new ResizeObserver(fit).observe(panel);
  $('stop').onclick=()=>{for(const name of ['review','submit'])if(busy(name))modules.get(name).stop();};
  setInterval(()=>{
    const name=busy('submit')?'submit':busy('review')?'review':null;
    $('busy').hidden=!name;$('busyText').textContent=name==='submit'?'正在提交并打开下一条':name?'正在读取或标注':'';
    $('launcher').textContent=name?'⠿ 工作台 · '+(name==='submit'?'提交中':'标注中'):'⠿ 犬动作工作台';
  },150);
  globalThis.DogAnnotationSuite={ready:!old,has:name=>components.has(name),busy,show,
    mount(name,node){components.set(name,node);$('body-'+name).append(node);},
    register(name,api){modules.set(name,api);},
    embed(name,node){
      const style=document.createElement('style');
      style.textContent=`:host{all:initial!important;display:block!important;position:static!important;inset:auto!important;width:100%!important;font:13px/1.5 system-ui,'Microsoft YaHei',sans-serif!important;color:#243244!important}.panel{display:block!important;width:100%!important;max-height:none!important;overflow:visible!important;box-shadow:none!important;border:0!important;border-radius:0!important;background:white!important;padding:0!important}.head,#launcher{display:none!important}.body{padding:10px 11px!important;margin-top:0!important}`;
      node.shadowRoot.append(style);node.shadowRoot.querySelector('.panel').hidden=false;
    }
  };
  if(old){$('warning').hidden=false;for(const node of root.querySelectorAll('.step'))node.hidden=true;}
})();
