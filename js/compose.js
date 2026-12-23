(function(App){
  'use strict';
  const E=App.editor,N=App.nodes,dialog=document.getElementById('compose');
  const svg=document.getElementById('canvas');
  function form(title,body,save){
    dialog.innerHTML=`<form><header><h2 id="compose-title">${title}</h2><button type="button" aria-label="Chiudi">×</button></header>
      ${body}<p role="alert"></p><footer><button type="button">Annulla</button><button type="submit">Conferma</button></footer></form>`;
    const f=dialog.querySelector('form');
    f.onkeydown=e=>e.stopPropagation();
    f.querySelectorAll('header button,footer [type=button]').forEach(b=>b.onclick=()=>dialog.close());
    f.onsubmit=e=>{e.preventDefault();if(save()!==false)dialog.close();};
    dialog.onclose=()=>{if(!dialog.open){dialog.replaceChildren();svg.focus();}};
    return f;
  }
  function table(n){
    const map=N.active();
    if(!map||!App.sync.canWrite(map.id)||dialog.open)return;
    const draft=n?.cells.map(row=>row.slice())||[];
    const f=form(n?'Modifica tabella':'Nuova tabella',`
      <div class="format"><label>Righe <input type="number" name="rows" required min="1" max="50"></label>
      <label>Colonne <input type="number" name="cols" required min="1" max="20"></label></div>
      <div class="sheet"></div>`,()=>{
      if(map!==N.active()||!App.sync.canWrite(map.id)||n&&!map.nodes.includes(n))return;
      const cells=Array.from({length:+rows.value},(_,i)=>draft[i].slice(0,+cols.value));
      if(n&&n.cells.some((row,i)=>row.some((v,j)=>v&&cells[i]?.[j]===undefined))&&!confirm('Eliminare le celle compilate fuori dalla nuova tabella?'))return false;
      const text=cells.flat().filter(Boolean).join(' · ')||'Tabella';
      if(text.length>App.security.SECURITY_LIMITS.maxTextLength){App.security.warn('Troppo testo nella tabella. Dividila in due tabelle.');return false;}
      if(n)return N.change(()=>Object.assign(n,{cells,text}));
      else{
        const r=svg.getBoundingClientRect(),p=E.toWorld(r.left+r.width/2,r.top+r.height/2);
        const width=+cols.value*120,height=+rows.value*48;
        n=App.model.createNode({x:p.x-width/2,y:p.y-height/2,width,height,shape:'rectangle',cells,text});
        if(N.change(m=>m.nodes.push(n))===false)return false;E.select('node',n.id,false);
        if(width*E.getViewport().zoom>r.width-80||height*E.getViewport().zoom>r.height-100)E.fitToContent();
      }
    });
    const {rows,cols}=f.elements,grid=f.querySelector('.sheet');
    rows.value=draft.length||3;cols.value=draft[0]?.length||3;
    function draw(){
      if(!rows.validity.valid||!cols.validity.valid)return;
      grid.replaceChildren();grid.style.gridTemplateColumns='repeat('+cols.value+',minmax(110px,1fr))';
      for(let i=0;i<+rows.value;i++){
        draft[i]||=[];
        for(let j=0;j<+cols.value;j++){
          const cell=document.createElement('textarea');cell.rows=2;
          cell.setAttribute('aria-label','Riga '+(i+1)+', colonna '+(j+1));
          cell.value=draft[i][j]??='';cell.oninput=()=>draft[i][j]=cell.value;grid.append(cell);
        }
      }
    }
    rows.oninput=cols.oninput=draw;draw();dialog.showModal();(n?grid.firstChild:rows).focus();
  }
  function open(id,type){
    if(dialog.open)return;
    if(type==='edge')return N.editText(id,type);
    const m=N.active(),n=m?.nodes.find(a=>a.id===id);
    if(!n||!App.sync.canWrite(m.id))return;
    if(n.cells)return table(n);
    const draft={image:n.image||'',bold:!!n.bold,italic:!!n.italic,underline:!!n.underline};
    const f=form('Modifica nodo',`
      <div class="format">
      <select aria-label="Carattere" name="font"><option value="sans-serif">Sans serif</option><option value="serif">Serif</option><option value="monospace">Monospace</option></select>
      <input aria-label="Dimensione testo" name="size" required type="number" min="8" max="120">
      <button type="button" data-key="bold" aria-label="Grassetto"><b>G</b></button>
      <button type="button" data-key="italic" aria-label="Corsivo"><i>C</i></button>
      <button type="button" data-key="underline" aria-label="Sottolineato"><u>S</u></button>
      <select name="align" aria-label="Allineamento"><option value="left">Sinistra</option><option value="center">Centro</option><option value="right">Destra</option></select>
      <input name="ink" type="color" aria-label="Colore testo"></div>
      <div class="content"><section>Immagine<img hidden alt="Anteprima"><input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Scegli immagine">
      <input name="scale" type="range" min="32" max="480" aria-label="Dimensione immagine"><button type="button">Rimuovi</button></section>
      <label>Titolo<textarea name="heading" rows="4"></textarea></label></div>
      <label>Approfondimento<textarea name="notes" rows="4"></textarea></label>
      <label>Link facoltativo <input type="text" name="url" maxlength="2048"></label>
      <button type="button" class="open-link">Apri link</button>`,()=>{
      if(N.active()!==m||!m.nodes.includes(n))return;
      const raw=f.elements.url.value.trim(),url=App.security.sanitizeUrl(raw);
      if(raw&&!url){App.security.warn('Usa un indirizzo HTTP, HTTPS o mailto valido.');return false;}
      if(raw||n.url)draft.url=url||'';
      return N.change(()=>Object.assign(n,draft,{font:font.value,fontSize:+size.value,align:align.value,imageSize:+scale.value,text:heading.value,notes:notes.value}));
    });
    const {heading,notes,size,font,align,scale,ink}=f.elements;
    f.elements.url.value=n.url||'';
    f.querySelector('.open-link').onclick=()=>{
      const url=App.security.sanitizeUrl(f.elements.url.value.trim());
      if(!url)return App.security.warn('Link non valido.');
      const a=document.createElement('a');a.href=url;
      if(/^https?:/.test(url)){a.target='_blank';a.rel='noopener noreferrer';}
      a.click();
    };
    heading.value=n.text;notes.value=n.notes??n.note??'';size.value=n.fontSize||16;
    font.value=n.font||'sans-serif';if(!font.value)font.selectedIndex=0;
    align.value=n.align||'center';scale.value=n.imageSize||96;ink.value=n.textColor||'#172033';
    ink.oninput=()=>draft.textColor=ink.value;
    const img=f.querySelector('img'),file=f.querySelector('[type=file]'),remove=f.querySelector('section button');
    function preview(){
      Object.assign(heading.style,{fontFamily:font.value,fontSize:size.value+'px',fontWeight:draft.bold?'bold':'normal',fontStyle:draft.italic?'italic':'normal',textDecoration:draft.underline?'underline':'none',textAlign:align.value,color:draft.textColor||n.textColor||''});
      img.hidden=scale.hidden=remove.hidden=!draft.image;
      if(draft.image){img.src=draft.image;img.style.width=scale.value+'px';}
      for(const b of f.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',String(draft[b.dataset.key]));
    }
    for(const b of f.querySelectorAll('[data-key]'))b.onclick=()=>{draft[b.dataset.key]=!draft[b.dataset.key];preview();};
    f.oninput=preview;
    remove.onclick=()=>{draft.image='';file.value='';preview();};
    file.onchange=async()=>{
      const imgFile=file.files[0];if(!imgFile)return;
      const submit=f.querySelector('[type=submit]'),error=f.querySelector('p');
      submit.disabled=file.disabled=remove.disabled=true;error.textContent='';
      try{
        if(imgFile.size>App.security.SECURITY_LIMITS.maxFileSizeBytes){error.textContent='Immagine oltre 32 MiB.';return;}
        if(!/^image\/(png|jpeg|webp)$/.test(imgFile.type))throw Error();
        const pic=new Image(),url=URL.createObjectURL(imgFile);
        try{pic.src=url;await pic.decode();}finally{URL.revokeObjectURL(url);}
        const canvas=document.createElement('canvas'),ratio=Math.min(1,1024/Math.max(pic.width,pic.height));
        canvas.width=Math.max(1,pic.width*ratio);canvas.height=Math.max(1,pic.height*ratio);
        canvas.getContext('2d').drawImage(pic,0,0,canvas.width,canvas.height);
        draft.image=canvas.toDataURL('image/webp',.88);preview();
      }catch{error.textContent='Scegli un’immagine PNG, JPEG o WebP valida.';}
      finally{submit.disabled=file.disabled=remove.disabled=false;}
    };
    preview();dialog.showModal();heading.focus();heading.select();
  }
  App.compose={open,table};
})(window.App);

// La geometria viene salvata in coordinate della mappa, anche a zoom diverso da 100%.
(function(App){
  const E=App.editor,N=App.nodes,svg=document.getElementById('canvas');
  let drag;
  window.addEventListener('pointerdown',e=>{
    if(!svg.contains(e.target)||e.button!==0||svg.dataset.tool==='pan')return;
    const corner=e.target.dataset.resize,edge=e.target.closest('.editor-edge text');
    if(!corner&&!edge)return;
    if(e.pointerType!=='mouse' && App.touch?.tracking())return;
    const m=N.active();if(!m||!App.sync.canWrite(m.id))return;
    e.stopImmediatePropagation();e.preventDefault();
    if(drag)return;
    const id=corner?e.target.parentNode.dataset.nodeId:edge.parentNode.dataset.edgeId;
    const item=(corner?m.nodes:m.edges).find(a=>a.id===id);
    E.select(corner?'node':'edge',id,false);
    drag={id:e.pointerId,item,m,corner,start:E.toWorld(e.clientX,e.clientY),base:{...item},ids:new Set([id]),box:corner&&E.dimensions(item)};
    e.target.setPointerCapture(e.pointerId);
  },true);
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    e.stopImmediatePropagation();
    const {item,m,base,box,start,corner}=drag,p=E.toWorld(e.clientX,e.clientY);
    const dx=p.x-start.x,dy=p.y-start.y;
    if(N.active()!==m||!App.sync.canWrite(m.id)){finish(e,true);return;}
    if(!drag.moved&&Math.hypot(dx,dy)*E.getViewport().zoom<3)return;
    if(!drag.moved){drag.before=N.snapshot(m);svg.setPointerCapture(e.pointerId);}
    drag.moved=true;
    if(corner){
      const west=corner.includes('w'),north=corner.includes('n');
      item.width=Math.max(40,box.w+(west?-dx:dx));
      item.height=Math.max(32,box.h+(north?-dy:dy));
      const {w,h}=E.dimensions(item);
      item.x=base.x+(west?box.w-w:0);item.y=base.y+(north?box.h-h:0);
    }else{
      item.labelX=(+base.labelX||0)+dx;item.labelY=(+base.labelY||0)+dy;
    }
    if(!drag.frame)drag.frame=requestAnimationFrame(()=>{
      drag.frame=0;
      E.redraw(m,corner?drag.ids:null,corner?null:drag.ids,false,true);
    });
  },true);
  function finish(e,cancel){
    if(!drag||drag.id!==e.pointerId)return;
    e.stopImmediatePropagation();
    const {m,before,item,base,moved,corner,frame,ids}=drag;drag=null;
    if(frame)cancelAnimationFrame(frame);
    if(!moved){
      if(!cancel && !corner && (e.pointerType==='touch'||e.pointerType==='pen')){
        App.touch.tap({type:'edge',id:item.id},{x:e.clientX,y:e.clientY});
      }
      return;
    }
    if(cancel||m!==N.active()||!App.sync.canWrite(m.id)){
      for(const k of corner?['width','height','x','y']:['labelX','labelY']){
        if(k in base)item[k]=base[k];else delete item[k];
      }
      E.render();
    }else if(!N.commit(m,before))E.redraw(m,corner?ids:null,corner?null:ids);
  }
  window.addEventListener('pointercancel',e=>finish(e,true),true);
  window.addEventListener('pointerup',e=>finish(e,false),true);
})(window.App);
