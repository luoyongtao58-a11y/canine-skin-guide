(function(global){
  'use strict';
  const message=error=>String(error?.message||error||'未知错误');
  const clone=value=>JSON.parse(JSON.stringify(value));
  const stable=value=>JSON.stringify(sort(value));
  function sort(value){return Array.isArray(value)?value.map(sort):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sort(value[key])])):value;}
  function records(value){
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.values(value).some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw Error('本地记录格式无效');
    return value;
  }
  function create({extension=()=>null,site,onFallback=()=>{}}){
    let extensionMode=null,primaryFailure=null,lastRevision=0,lastNotice='',background=null;
    const pendingWrites=new Map();
    const backupKey=key=>'dog-review:verified-backup:'+key,metaKey=key=>key+':storage-meta';
    function api(){
      if(primaryFailure)return null;
      try{const value=extension();extensionMode=!!value;return value;}
      catch(error){extensionMode=true;primaryFailure=error;return null;}
    }
    function notify(error,saved=true){const notice=String(saved)+message(error);if(notice!==lastNotice){lastNotice=notice;onFallback(message(error),saved);}}
    function getSite(key){return site().getItem(key);}
    function verifiedSiteWrite(key,value){
      const encoded=JSON.stringify(value);site().setItem(key,encoded);
      const actual=getSite(key);
      if(actual!==encoded)throw Error('网页本地存储写入后核验不符');
    }
    async function read(key){
      const store=api();let primary=null,backup=null,backupError=null;
      if(!extensionMode){const raw=getSite(key);return raw?clone(records(JSON.parse(raw))):{};}
      try{
        const raw=getSite(backupKey(key));
        if(raw){backup=JSON.parse(raw);if(backup.taskKey!==key||backup.schemaVersion!==1||!Number.isFinite(backup.revision))throw Error('本地备份格式无效');records(backup.records);}
      }catch(error){backup=null;backupError=error;}
      if(store){
        try{const result=await store.get([key,metaKey(key)]);if(!result||typeof result!=='object')throw Error('扩展存储未返回读取结果');
          primary={records:records(result[key]||{}),revision:Number(result[metaKey(key)]?.revision)||0};
        }catch(error){primaryFailure=error;}
      }
      if(primary||backup){
        const selected=backup&&(!primary||backup.revision>primary.revision||(backup.revision===primary.revision&&stable(backup.records)!==stable(primary.records)))?backup:primary;
        lastRevision=Math.max(lastRevision,selected.revision);
        if(selected===backup)notify(primaryFailure||'已恢复较新的网页本地备份');
        return clone(selected.records);
      }
      if(backupError)throw Error('扩展进度和网页备份均无法读取：'+message(primaryFailure)+'；'+message(backupError));
      // No backup yet; allow new work only when its fallback store can be read.
      getSite(backupKey(key));notify(primaryFailure||'扩展存储不可用',false);return {};
    }
    async function flush(){while(background)await background;}
    function syncInBackground(){
      if(background)return;
      background=Promise.resolve().then(async()=>{
        while(pendingWrites.size){
          const [key,entry]=pendingWrites.entries().next().value;pendingWrites.delete(key);
          if(primaryFailure){notify(primaryFailure);pendingWrites.clear();break;}
          try{
            await entry.store.set({[key]:entry.snapshot,[metaKey(key)]:{revision:entry.revision}});
            const result=await entry.store.get([key,metaKey(key)]);
            if(result?.[metaKey(key)]?.revision!==entry.revision||stable(result?.[key])!==stable(entry.snapshot))throw Error('扩展存储写入后核验不符');
          }catch(error){primaryFailure=error;notify(error);pendingWrites.clear();}
        }
      }).finally(()=>{background=null;if(pendingWrites.size)syncInBackground();});
    }
    async function writeFast(value,key){
      const snapshot=clone(records(value)),store=api();
      if(!extensionMode){verifiedSiteWrite(key,snapshot);return {backend:'site'};}
      const revision=lastRevision=Math.max(Date.now(),lastRevision+1);
      const envelope={schemaVersion:1,taskKey:key,revision,savedAt:new Date().toISOString(),records:snapshot};
      try{verifiedSiteWrite(backupKey(key),envelope);}
      catch(error){await flush();return write(snapshot,key);}
      if(store&&!primaryFailure){pendingWrites.set(key,{store,snapshot,revision});syncInBackground();}
      else notify(primaryFailure||'扩展存储不可用');
      return {backend:'site-backup',background:!!store};
    }
    async function write(value,key){
      await flush();
      const snapshot=clone(records(value)),store=api();
      if(!extensionMode){verifiedSiteWrite(key,snapshot);return {backend:'site'};}
      const revision=lastRevision=Math.max(Date.now(),lastRevision+1);
      const envelope={schemaVersion:1,taskKey:key,revision,savedAt:new Date().toISOString(),records:snapshot};
      let backupSaved=false,backupError=null;
      try{verifiedSiteWrite(backupKey(key),envelope);backupSaved=true;}catch(error){backupError=error;}
      if(store){
        try{
          await store.set({[key]:snapshot,[metaKey(key)]:{revision}});
          const result=await store.get([key,metaKey(key)]);
          if(result?.[metaKey(key)]?.revision!==revision||stable(result?.[key])!==stable(snapshot))throw Error('扩展存储写入后核验不符');
          return {backend:'extension',backupSaved};
        }catch(error){primaryFailure=error;}
      }
      if(backupSaved){notify(primaryFailure||'扩展存储不可用');return {backend:'site-backup'};}
      throw Error('扩展保存失败：'+message(primaryFailure)+'；网页备份保存失败：'+message(backupError));
    }
    return {read,write,writeFast,flush,backupKey};
  }
  const api={create};if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.DogReviewStorage=api;
})(typeof globalThis!=='undefined'?globalThis:window);
