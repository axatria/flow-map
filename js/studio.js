// Comandi aggiuntivi. I controlli originali restano collegati agli stessi moduli.
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const $ = id => document.getElementById(id), E=App.editor, N=App.nodes;
  const panel=$('map-panel'), svg=$('canvas'), menu=$('mobile-menu'), left=$('left-panel');
  const el=(parent,tag,cls='',text='')=>{
    const child=document.createElement(tag);
    child.className=cls; child.textContent=text; parent.append(child); return child;
  };
  const button=(parent,name,icon,action,cls='')=>{
    const b=el(parent,'button',cls,icon);
    b.type='button'; b.title=name; b.setAttribute('aria-label',name); b.onclick=action; return b;
  };
  const click=id=>()=>$(id).click();
  const paths={
    save:'M4 3h13l4 4v14H3V3z M8 3v6h8V3M7 21v-8h10v8',
    folder:'M2 19V5h8l2 3h9v3M2 19l3-8h17l-3 8z',
    undo:'M9 4L3 10l6 6M4 10h11a5 5 0 010 10h-4',
    redo:'M15 4l6 6-6 6M20 10H9a5 5 0 000 10h4',
    layout:'M9 2h6v5H9zM12 7v5M5 17v-5h14v5M2 17h6v5H2zM16 17h6v5h-6z',
    plus:'M17 10a7 7 0 11-14 0 7 7 0 1114 0M15 15l7 7M7 10h6M10 7v6',
    minus:'M17 10a7 7 0 11-14 0 7 7 0 1114 0M15 15l7 7M7 10h6',
    pan:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
    pointer:'M4 2l16 12-8 1-4 7zM12 15l5 7',
    box:'M5 5h14v14H5zM3 3h4v4H3zM17 17h4v4h-4z',
    pen:'M3 21l2-6L17 3l4 4L9 19zM14 6l4 4',
    link:'M3 4h3q6 0 6 6v4q0 6 6 6h3M17 16l4 4-4 3',
    bin:'M3 6h18M9 6V3h6v3M5 6l2 15h10l2-15M10 10v7m4-7v7',
    fill:'M4 3l9 9M3 13l9-9 8 8-9 8zM3 22h18M20 15l-1 3h2z',
    grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',
    align:'M4 3v18M7 6h9M7 12h14M7 18h10',
    tools:'M4 3l4 1 1 4 12 11-2 2L7 10l-4-1zM14 8l5-5 2 2-5 5M9 14l-6 6 1 1 6-6'
  };
  function icon(b,key) {
    b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
    return b;
  }
  const quick=(p,name,key,fn,tone='')=>icon(button(p,name,'',fn,tone),key);
  const props=click('right-toggle'), zoom=k=>()=>E.setZoom(E.getViewport().zoom*k);
  const ids=type=>new Set(E.getSelection().filter(s=>s.type===type).map(s=>s.id));
  function update(fn,type='node'){
    const chosen=ids(type);
    if(chosen.size) {N.change(m=>m[type+'s'].filter(n=>chosen.has(n.id)).forEach(fn));N.properties();}
    else props();
  }
  function connect(){
    const pair=[...ids('node')];
    if(pair.length===2) App.edges.create(...pair);
    else if(!desktop.matches || matchMedia('(any-pointer:coarse)').matches) document.querySelector('[data-touch=edge]').click();
    else {
      const alert=$('action-error');
      alert.textContent='Seleziona due nodi con Maiusc e premi R oppure trascina il punto laterale del nodo.';
      setTimeout(()=>{if(alert.textContent.startsWith('Seleziona due nodi')) alert.textContent='';},5000);
    }
  }
  const desktop=matchMedia('(min-width:1201px)');
  const bar=el(menu,'div','commands'), theme=button(menu,'Tema','',()=>{
    const field=$('settings').querySelector('[name=theme]');
    field.value=document.documentElement.dataset.theme==='dark'?'light':'dark';
    field.dispatchEvent(new Event('change',{bubbles:true}));
  },'mode');
  function mode(){
    const dark=document.documentElement.dataset.theme==='dark';
    theme.textContent=dark?'☀':'☾'; theme.title=dark?'Attiva tema chiaro':'Attiva tema scuro';
    theme.setAttribute('aria-label',theme.title);
  }
  theme.disabled=$('settings-open').disabled;
  App.ready.then(()=>{},()=>{}).then(()=>{ theme.disabled=false; });
  mode(); document.addEventListener('flow-theme',mode);
  const menus=[];
  function dropdown(name,controls){
    const d=el(bar,'details'); menus.push(d);
    el(d,'summary','',name);
    const list=el(d,'div','drop card');
    for(const c of controls) {
      if(typeof c==='string') list.append($(c));
      else button(list,c[0],c[0],c[1]);
    }
    d.addEventListener('toggle',()=>{if(d.open) menus.forEach(other=>{if(other!==d) other.open=false;});});
    list.addEventListener('click',e=>{if(e.target.closest('button')) d.open=false;});
  }
  dropdown('File',['new-map','open-file','save-map','export-map','export-as','backup-workspace','active-map-info']);
  dropdown('Strumenti',[['Collega due nodi',connect],'settings-open']);
  document.addEventListener('pointerdown',e=>menus.forEach(d=>{if(!d.contains(e.target)) d.open=false;}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape') menus.forEach(d=>{if(d.open){d.open=false;d.firstChild.focus();}});});
  const tools=el(bar,'div','quick');
  function tool(name){
    svg.dataset.tool=name;
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===name)));
  }
  for(const [name,key,fn,tone] of [
    ['Salva','save',click('save-map'),'blue'],['Apri file','folder',click('open-file'),'orange'],
    ['Annulla','undo',click('undo')],['Ripeti','redo',click('redo')],
    ['Zoom avanti','plus',zoom(1.2),'blue'],
    ['Zoom indietro','minus',zoom(1/1.2),'red'],['Pan','pan',()=>tool(svg.dataset.tool==='pan'?'select':'pan'),'orange']
  ]) { const b=quick(tools,name,key,fn,tone); if(key==='pan') b.dataset.mode='pan'; }
  menu.prepend(bar);

  $('present-start').setAttribute('aria-label','Presenta');
  $('present-start').title='Presenta';
  const add=button(panel,'Aggiungi elementi','+',()=>toggle(pop.hidden),'add card');
  const pop=el(panel,'div','insert card');
  function toggle(open){pop.hidden=!open;add.setAttribute('aria-expanded',String(open));}
  toggle(false);
  button(pop,'Nuovo nodo','＋  Nodo',()=>{toggle(false);$('new-node').click();});
  button(pop,'Nuova tabella','▦  Tabella',()=>{toggle(false);App.compose.table();});
  document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target)&&!add.contains(e.target))toggle(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!pop.hidden){toggle(false);add.focus();}});
  const rail=el(panel,'div','rail card'), right=el(panel,'div','rail right card');
  quick(rail,'Seleziona','pointer',()=>tool('select'),'blue').dataset.mode='select';
  quick(rail,'Selezione rettangolare','box',()=>tool('box'),'green').dataset.mode='box';
  tool('select');
  quick(rail,'Stile','fill',props,'blue');
  quick(rail,'Collega due nodi','link',connect,'violet');
  quick(tools,'Inquadra mappa','layout',E.fitToContent,'green');
  quick(rail,'Inquadra','layout',E.fitToContent,'green');
  for(const step of [2,-2]) button(right,step>0?'Ingrandisci testo':'Riduci testo',step>0?'A↑':'A↓',()=>update(n=>n.fontSize=Math.min(120,Math.max(8,(n.fontSize||16)+step))));
  for(const step of [16,-16]) button(right,step>0?'Ingrandisci immagine':'Riduci immagine',step>0?'▧+':'▧−',()=>update(n=>{if(n.image)n.imageSize=Math.min(480,Math.max(32,(n.imageSize||96)+step));}));

  const palette=el(panel,'div','palette card'), context=el(panel,'div','context card');
  let field='color';
  const colors=['Nero','Grigio','Rosso','Arancione','Giallo','Verde','Azzurro','Viola','Rosa'];
  colors.forEach((name,i)=>{
    const b=button(palette,name,'',()=>{
      const color=getComputedStyle(b).getPropertyValue('--chip').trim();
      update(n=>{n[field]=color;
        if(field==='color') n.textColor=getComputedStyle(b).getPropertyValue(i===0||i===7?'--white':'--ink').trim();
      });
    },'swatch');
    b.style.setProperty('--chip','var(--c'+i+')');
  });
  function choose(key){
    field=key;
    for(const b of palette.querySelectorAll('[data-field]'))b.setAttribute('aria-pressed',String(key===b.dataset.field));
  }
  for(const [name,key] of [['Riempimento','color'],['Testo','textColor']])button(palette,name,name,()=>choose(key)).dataset.field=key;
  choose(field);
  quick(context,'Colore riempimento','fill',()=>{choose('color');palette.firstChild.focus();});
  button(context,'Colore testo','',()=>{choose('textColor');palette.firstChild.focus();},'wheel');
  quick(context,'Elimina nodo','bin',()=>N.removeSelected());
  function place(){
    if(!desktop.matches)return;
    const selected=ids('node');
    right.hidden=!selected.size;
    const hasImage=selected.size && N.active()?.nodes.some(n=>n.image&&selected.has(n.id));
    [...right.children].slice(2).forEach(b=>b.hidden=!hasImage);
    const shape=selected.size===1 && svg.querySelector('.editor-node.is-selected > :first-child');
    context.hidden=!shape||E.getSelection().length!==1||!App.sync.canWrite(App.state.activeMapId);
    if(context.hidden)return;
    const r=shape.getBoundingClientRect(), p=panel.getBoundingClientRect();
    context.hidden=r.right<p.left||r.left>p.right||r.bottom<p.top||r.top>p.bottom;
    context.style.left=Math.max(6,Math.min(p.width-context.offsetWidth-6,r.left-p.left+(r.width-context.offsetWidth)/2))+'px';
    context.style.top=Math.max(6,r.top-p.top-context.offsetHeight-16)+'px';
  }
  for(const event of ['selection:changed','viewport:changed','map:changed']) App.bus.on(event,place);
  new ResizeObserver(place).observe(panel);
  place();
  function responsive(){if(!desktop.matches) menus.forEach(d=>d.open=false);else place();}
  desktop.addEventListener('change',responsive);responsive();
});
