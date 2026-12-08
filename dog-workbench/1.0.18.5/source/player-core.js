(function(global){
  'use strict';
  const defaultBinding=(code,extra={})=>({code,ctrl:false,alt:false,shift:false,meta:false,...extra});
  const defaults={enabled:true,next:defaultBinding('ArrowRight'),previous:defaultBinding('ArrowLeft'),replay:defaultBinding('KeyE'),pause:defaultBinding('KeyQ')};
  const clean=text=>String(text||'').normalize('NFKC').replace(/[\s\u200b\uFEFF]/g,'');
  function binding(event){
    if(!event.code||/^(?:Shift|Control|Alt|Meta)(?:Left|Right)$/.test(event.code)||event.isComposing||event.keyCode===229||event.getModifierState?.('AltGraph'))return null;
    return {code:event.code,ctrl:!!event.ctrlKey,alt:!!event.altKey,shift:!!event.shiftKey,meta:!!event.metaKey};
  }
  function label(value){return [value.ctrl?'Ctrl':'',value.alt?'Alt':'',value.shift?'Shift':'',value.meta?'Meta':'',value.code.replace(/^Key/,'').replace(/^Digit/,'')].filter(Boolean).join('+');}
  function matches(event,value){const actual=binding(event);return actual&&['code','ctrl','alt','shift','meta'].every(key=>actual[key]===value[key]);}
  function settings(value){
    const result={enabled:value?.enabled!==false};
    for(const name of ['next','previous','replay','pause']){
      const candidate=value?.[name]||defaults[name];
      if(!candidate||typeof candidate.code!=='string'||!/^(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1\d|2[0-4])|Space|Arrow(?:Left|Right|Up|Down)|Home|End|PageUp|PageDown|Enter|Escape|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Decimal|Enter))$/.test(candidate.code))throw Error('请选择有效的快捷键。');
      result[name]=defaultBinding(candidate.code,Object.fromEntries(['ctrl','alt','shift','meta'].map(key=>[key,!!candidate[key]])));
    }
    if(new Set(['next','previous','replay','pause'].map(name=>label(result[name]))).size!==4)throw Error('四个操作需要使用不同的快捷键。');
    return result;
  }
  function editing(path){return path.some(node=>node?.matches?.('input,textarea,select,[role="textbox"],[role="combobox"]')||node?.isContentEditable);}
  function times(text){return (String(text).match(/\d{1,2}:\d{2}:\d{2}(?:\.\d+)?/g)||[]).map(value=>value.split(':').reduce((sum,part)=>sum*60+Number(part),0));}
  function key(item){return JSON.stringify([item.start,item.end,item.track||'']);}
  function choose(rows,cursor,direction){
    if(!rows.length)return -1;
    if(!cursor)return 0;
    const current=rows.findIndex(row=>row.key===cursor.key);
    if(current>=0){const index=current+direction;return index>=0&&index<rows.length?index:-1;}
    if(direction===0)return -1;
    const neighbors=direction<0?(cursor.previousKeys||[cursor.previousKey]):(cursor.nextKeys||[cursor.nextKey]);
    const positions=new Map();rows.forEach((row,index)=>{if(!positions.has(row.key))positions.set(row.key,index);});
    for(const neighbor of neighbors)if(neighbor&&positions.has(neighbor))return positions.get(neighbor);
    return -1;
  }
  const api={defaults,clean,binding,label,matches,settings,editing,times,key,choose};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  global.DogSuspectKeys=api;
})(typeof globalThis!=='undefined'?globalThis:window);
