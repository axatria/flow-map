(function(App){
  'use strict';
  const L=Object.freeze({maxNodesPerMap:3000,maxEdgesPerMap:9000,maxNodesImport:10000,
    maxFileSizeBytes:32*1024*1024,maxJsonDepth:20,maxSearchLength:200,maxMapTitleLength:180,
    maxTitleLength:180,maxTextLength:8192,maxNoteLength:32768,maxTagLength:64,maxTagsPerNode:32});
  const forbidden=new Set(['__proto__','constructor','prototype']);
  const plain=v=>v!==null && typeof v==='object' && !Array.isArray(v) &&
    (Object.getPrototypeOf(v)===null || Object.getPrototypeOf(Object.getPrototypeOf(v))===null);
  const fail=msg=>{throw Error(msg)};
  function inspect(value){
    let count=0;
    function walk(v,d){
      if(++count>500000 || d>L.maxJsonDepth) fail('Dati troppo complessi.');
      if(typeof v==='number'&&!Number.isFinite(v)) fail('Numero non finito.');
      if(typeof v==='string'&&v.length>L.maxFileSizeBytes) fail('Stringa troppo lunga.');
      if(!v||typeof v!=='object')return;
      if(!Array.isArray(v)&&!plain(v))fail('Oggetto non valido.');
      for(const k of Object.keys(v)){
        if(forbidden.has(k))fail('Chiave riservata nei dati.');
        walk(v[k],d+1);
      }
    }
    walk(value,0);
  }
  function sanitizeText(v,{maxLength=L.maxTextLength,multiline=false}={}){
    if(typeof v!=='string')return '';
    let s=v.normalize('NFC').replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'');
    if(!multiline)s=s.replace(/[\n\t]/g,' ');
    return s.slice(0,maxLength).replace(/[\ud800-\udbff]$/,'');
  }
  const id=v=>typeof v==='string'&&!forbidden.has(v)&&/^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,127}$/.test(v)?v:null;
  function color(v){
    if(typeof v!=='string'||v.length>64)return null;
    if(/^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(v))return v;
    const m=/^(rgba?)\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0?\.\d+|[01](?:\.0+)?)\s*)?\)$/i.exec(v);
    return m && m.slice(2,5).every(n=>+n<=255) && (m[1].length===4)===!!m[5]?v:null;
  }
  function url(v){
    if(typeof v!=='string'||v.length>2048||/[\x00-\x1f\x7f]|%0[ad]/i.test(v))return null;
    try{const u=new URL(v);return ['http:','https:','mailto:'].includes(u.protocol)&&!u.username&&!u.password&&u.href.length<=2048?u.href:null}catch{return null}
  }
  const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function validateFileName(v,ext){
    if(!/^\.?(mappa|mappa-workspace|svg|png|pdf)$/.test(ext))fail('Estensione non valida.');
    const suffix='.'+ext.replace(/^\./,'');
    let s=sanitizeText(v,{maxLength:200}).replace(/[\\/:*?"<>|]/g,'_').trim().replace(/^\.+/,'');
    if(s.toLowerCase().endsWith(suffix))s=s.slice(0,-suffix.length);
    return (s.slice(0,120).trim()||'mappa')+suffix;
  }
  const num=(lo,hi)=>v=>Number.isFinite(v)&&v>=lo&&v<=hi?v:null;
  const one=choices=>v=>choices.includes(v)?v:null;
  const bool=one([true,false]);
  const str=(maxLength,multiline=false)=>v=>typeof v==='string'&&v.length<=maxLength?sanitizeText(v,{maxLength,multiline}):null;
  const font=one(['sans-serif','serif','monospace','Arial','Verdana','Georgia','Times New Roman','Courier New','system-ui']);
  const coord=num(-10000000,10000000),dimension=num(1,100000);
  const box={id,x:coord,y:coord,width:dimension,height:dimension};
  const tags=v=>{
    if(typeof v==='string')v=v.split(',');
    if(!Array.isArray(v)||v.length>L.maxTagsPerNode)return null;
    const a=v.map(str(L.maxTagLength));
    return a.includes(null)?null:[...new Set(a.map(t=>t.trim()).filter(Boolean))];
  };
  const cell=str(2048,true);
  function cells(v){
    if(!Array.isArray(v)||!v.length||v.length>50||!v.every(r=>Array.isArray(r)&&r.length>0&&r.length<=20&&r.length===v[0].length&&r.every(x=>cell(x)!==null)))return null;
    return v.map(r=>r.map(cell));
  }
  const image=v=>typeof v==='string'&&v.length<=4194304&&(!v||/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v))?v:null;
  const node={...box,type:v=>one(App.model.NODE_TYPES)(v),shape:v=>one(App.model.SHAPES)(v),
    text:str(L.maxTextLength,true),notes:str(L.maxNoteLength,true),note:str(L.maxNoteLength,true),
    icon:str(64),tags,url:v=>v===''?'':url(v),color,textColor:color,borderColor:color,borderWidth:num(0,32),
    image,imageSize:num(1,1024),font,fontSize:num(8,120),align:one(['left','center','right']),
    bold:bool,italic:bool,underline:bool,shadow:bool,cells,date:str(64),order:v=>Number.isFinite(v)?v:str(40)(v)};
  const edge={id,source:id,target:id,label:str(8192,true),labelX:coord,labelY:coord,
    type:v=>one(App.model.EDGE_TYPES)(v),relationType:one(['hierarchical','associative','cross']),
    lineStyle:one(['solid','dashed','thick']),color};
  const area={...box,title:str(180),nodeIds:v=>Array.isArray(v)&&v.length<=3000&&v.every(id)?v.slice():null};
  function shape(v,schema,report,path){
    if(!plain(v))fail(path+' non valido.');
    const out={};
    for(const k of Object.keys(v)){
      const rule=Object.hasOwn(schema,k)?schema[k]:null;
      const clean=rule?rule(v[k]):null;
      if(clean===null||clean===undefined){
        if(!report)fail(path+': campo non valido o limite superato ('+sanitizeText(k,{maxLength:40})+').');
        report(path+'.'+sanitizeText(k,{maxLength:40})+' scartato');
      }else{
        out[k]=clean;
        if(report&&clean!==v[k]&&JSON.stringify(clean)!==JSON.stringify(v[k]))report(path+'.'+k+' normalizzato');
      }
    }
    return out;
  }
  function limits(m){
    if(!plain(m)||!Array.isArray(m.nodes)||!Array.isArray(m.edges))fail('Struttura mappa non valida.');
    if(m.nodes.length>L.maxNodesPerMap||m.edges.length>L.maxEdgesPerMap||(m.areas?.length||0)>500)fail('Limite di nodi, relazioni o aree superato.');
  }
  function cleanMap(m,report){
    limits(m);inspect(m);
    const ids=new Set(), links=new Set();
    function list(items,schema,name){
      if(!Array.isArray(items))fail(name+' non valido.');
      return items.map((item,i)=>shape(item,schema,report,name+'['+i+']'));
    }
    const result=shape(m,{id,title:str(180),nodes:v=>list(v,node,'Nodo'),edges:v=>list(v,edge,'Relazione'),
      areas:v=>list(v,area,'Area')},report,'Mappa');
    if(!result.id||typeof result.title!=='string')fail('ID o titolo mappa non valido.');
    for(const n of result.nodes){
      if(!n.id||ids.has(n.id)||!Number.isFinite(n.x)||!Number.isFinite(n.y)||typeof n.text!=='string')fail('Nodo incompleto o ID duplicato.');
      ids.add(n.id);
      if(report)for(const [k,val] of Object.entries({shape:'rounded',color:'#DBEAFE',type:'text'})){
        if(!n[k]){n[k]=val;report('Nodo '+n.id+': ripristinato '+k)}
      }
    }
    result.edges=result.edges.filter((e,i)=>{
      if(!e.id||links.has(e.id)||!ids.has(e.source)||!ids.has(e.target)||e.source===e.target){
        if(!report)fail('ID duplicato o riferimento a un nodo inesistente o a sé stesso.');
        report('Relazione '+i+' scartata');return false;
      }
      links.add(e.id);return true;
    });
    if(result.nodes.reduce((n,x)=>n+(x.cells?x.cells.length*x.cells[0].length:0),0)>20000)fail('Limite di 20.000 celle per mappa superato.');
    if(result.areas?.some(a=>!a.nodeIds&&![a.x,a.y,a.width,a.height].every(Number.isFinite)))fail('Area incompleta.');
    if(report){
      // Solo i cicli gerarchici sono ambigui. Le associazioni possono essere reciproche.
      const next=new Map([...ids].map(k=>[k,[]])),degree=new Map([...ids].map(k=>[k,0]));
      for(const e of result.edges)if(e.relationType==='hierarchical'){
        next.get(e.source).push(e.target);degree.set(e.target,degree.get(e.target)+1);
      }
      const queue=[...ids].filter(k=>degree.get(k)===0);
      for(const k of queue)for(const to of next.get(k)){
        degree.set(to,degree.get(to)-1);if(!degree.get(to))queue.push(to);
      }
      if(queue.length!==ids.size)report('Ciclo nella gerarchia. Collegamenti conservati.');
    }
    return result;
  }
  function preferences(v,report){
    inspect(v);
    return shape(v,{theme:one(['light','dark','system']),a11y:a=>shape(a,{minimap:bool,contrast:bool,palette:bool,reduce:bool,
      font:one(['system','readable','dyslexia']),size:one(['small','medium','large']),spacing:one(['normal','wide','wider'])},report,'Accessibilità')},report,'Preferenze');
  }
  function message(m){
    const keys=(o,list)=>plain(o)&&Object.keys(o).every(k=>list.includes(k));
    return keys(m,['type','id','maps','hello','from','active','timestamp','nonce'])&&
      ['map:opened','map:closed','map:changed','map:saved','workspace:changed','tab:activated'].includes(m.type)&&
      !!id(m.from)&&!!id(m.nonce)&&(!m.type.startsWith('map:')?m.id==null||!!id(m.id):!!id(m.id))&&
      (m.active==null||!!id(m.active))&&typeof m.hello==='boolean'&&Number.isSafeInteger(m.timestamp)&&m.timestamp>0&&
      Array.isArray(m.maps)&&m.maps.length<=500&&m.maps.every(x=>keys(x,['id','title'])&&id(x.id)&&str(180)(x.title)===x.title);
  }
  function inputLimit(el){
    if(el.type==='search')return L.maxSearchLength;
    if(el.name==='notes')return L.maxNoteLength;
    if(el.name==='url')return 2048;
    if(el.closest('.sheet'))return 2048;
    return L.maxTextLength;
  }
  function handleInput(e){
    const el=e.target;
    if(e.isComposing||!el.matches?.('textarea,input[type=text],input[type=search],input[type=url]'))return;
    const maxLength=inputLimit(el),multiline=el.tagName==='TEXTAREA';
    if(e.type==='paste'){
      e.preventDefault();
      const raw=e.clipboardData?.getData('text/plain');
      if(!raw)return;
      if(raw.length+el.value.length-(el.selectionEnd-el.selectionStart)>maxLength)return warn('Limite di '+maxLength+' caratteri.');
      el.setRangeText(sanitizeText(raw,{maxLength,multiline}),el.selectionStart,el.selectionEnd,'end');
      el.dispatchEvent(new Event('input',{bubbles:true}));return;
    }
    if(el.value.length>maxLength)warn('Limite di '+maxLength+' caratteri.');
    const clean=sanitizeText(el.value,{maxLength,multiline});
    if(clean!==el.value){const pos=el.selectionStart;el.value=clean;el.setSelectionRange(pos,pos)}
  }
  if(typeof document!=='undefined')for(const type of ['paste','input','blur','compositionend'])document.addEventListener(type,handleInput,true);
  function warn(msg){const el=document.querySelector?.('#compose[open] [role=alert]')||document.getElementById?.('action-error');if(el)el.textContent=msg}
  function verifyEntry(entry,id){
    if(!plain(entry)||entry.owner!=null&&!App.security.sanitizeId(entry.owner)||
      ['stamp','expires'].some(k=>entry[k]!=null&&(!Number.isSafeInteger(entry[k])||entry[k]<0))||
      entry.dirty!==undefined&&typeof entry.dirty!=='boolean')fail('Metadati locali non validi.');
    const map=App.model.deserializeMap(entry.map);
    if(map.id!==id||entry.id!==id)throw Error('ID archivio incoerente.');
    if(entry.baseline){
      if(entry.baseline.id!==id||!App.model.validateMap(entry.baseline).ok)throw Error('Copia locale non valida.');
      entry.baseline=App.security.cleanMap(entry.baseline);
    }
    entry.map.map=map;entry.map.checksum=App.model.checksum(map);
    return map;
  }
  App.security={verifyEntry,SECURITY_LIMITS:L,inspect,limits,cleanMap,preferences,message,warn,shape,
    sanitizeId:id,sanitizeText,sanitizeColor:color,sanitizeUrl:url,validateFileName,isPlainObject:plain,
    sanitizeEnum:(v,a,f)=>a.includes(v)?v:f,clampNumber:(v,l,h,f)=>Number.isFinite(v)?Math.max(l,Math.min(v,h)):f,
    isValidFontFamily:v=>!!font(v),isValidSvgId:v=>!!id(v),isValidCssClass:v=>typeof v==='string'&&/^[a-z_][\w-]{0,63}$/i.test(v),
    escapeHtml:escape,escapeXml:escape,safeSetText:(el,v)=>{el.textContent=String(v)},
    safeSetAttribute(el,k,v){
      if(!['title','aria-label','role','aria-describedby','aria-hidden','alt','data-node-id','data-edge-id'].includes(k))return false;
      el.setAttribute(k,sanitizeText(v));return true;
    },
    deepSanitizeObject(v,schema){inspect(v);return shape(v,schema,()=>{},'Dati')},
    hasPrototypePollutionKeys(v){try{inspect(v);return false}catch{return true}}
  };
})(window.App);
