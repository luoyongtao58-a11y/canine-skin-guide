(() => {
  'use strict';
  const site=globalThis.DogSiteConfig;
  function show(){
    const host=document.getElementById('dog-annotation-suite-root');if(!host)return null;
    if(host.dataset.version!=='1.0.18.4')return 'stale';
    host.shadowRoot.getElementById('launcher').click();return 'shown';
  }
  document.getElementById('open').onclick=async()=>{
    try{
      if(!site?.configuredOrigin())throw Error('插件尚未配置工作台，请先生成或重新加载扩展。');
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!site.allowed(tab?.url||''))throw Error('请先切换到已配置的标注工作台页面。');
      const target={tabId:tab.id};let result=(await chrome.scripting.executeScript({target,func:show}))[0]?.result;
      if(!result){await chrome.scripting.executeScript({target,files:site.files});result=(await chrome.scripting.executeScript({target,func:show}))[0]?.result;}
      if(result==='stale')throw Error('页面仍在运行旧版，请保存草稿后刷新任务页。');
      if(result!=='shown')throw Error('面板未接入，请重新加载扩展后再试。');
      document.getElementById('status').textContent='面板已显示。若提示旧插件冲突，请停用三个旧扩展，再保存草稿并刷新网页。';
    }catch(error){document.getElementById('status').textContent=error.message;}
  };
})();
