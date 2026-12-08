'use strict';
if(typeof importScripts==='function')importScripts('site-config.js','scratch-main.js');
(() => {
  const site=globalThis.DogSiteConfig||(typeof module!=='undefined'&&module.exports?require('./site-config.js'):null);
  function allowed(value,origin){return !!site?.allowed(value,origin);}
  async function activateExistingTabs(api,origin=site?.configuredOrigin()){
    if(!origin)return [];
    const tabs=await api.tabs.query({url:site.matchPatterns(origin)});
    return Promise.allSettled(tabs.filter(tab=>Number.isInteger(tab.id)&&allowed(tab.url,origin)).map(tab=>api.scripting.executeScript({target:{tabId:tab.id},files:site.files})));
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={allowed,activateExistingTabs};
  if(typeof chrome!=='undefined'&&chrome.runtime?.onInstalled){
    chrome.runtime.onInstalled.addListener(()=>activateExistingTabs(chrome).catch(error=>console.warn('合并面板未接入已有页面：',error.message)));
    chrome.runtime.onStartup.addListener(()=>activateExistingTabs(chrome).catch(error=>console.warn(error.message)));
  }
  if(typeof chrome!=='undefined'&&chrome.runtime?.onMessage&&typeof importScripts==='function'){
    chrome.runtime.onMessage.addListener((request,sender,respond)=>{
      if(request?.type!=='dog-suite-scratch')return;
      const origin=site.configuredOrigin();
      if(!origin||!allowed(sender.url,origin)||sender.id!==chrome.runtime.id||!Number.isInteger(sender.tab?.id)){
        respond({ok:false,message:'当前页面不允许此操作。'});return;
      }
      const input={expectedOrigin:origin,taskId:request.taskId,startMs:request.startMs,endMs:request.endMs,marker:request.marker,labelName:request.labelName};
      chrome.scripting.executeScript({target:{tabId:sender.tab.id},world:'MAIN',func:dogScratchMain,args:[input]})
        .then(results=>respond(results?.[0]?.result||{ok:false,message:'未收到工作台的处理结果，请检查当前片段。'}))
        .catch(()=>respond({ok:false,message:'处理结果未返回，请先检查当前片段，避免重复操作。'}));
      return true;
    });
  }
})();
