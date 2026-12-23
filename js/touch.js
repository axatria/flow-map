(function (App) {
  'use strict';
  document.addEventListener('DOMContentLoaded', () => {
    const $ = id => document.getElementById(id);
    const tool = key => document.querySelector('[data-touch='+key+']');
    const svg=$('canvas'), menu=$('mobile-menu'), E=App.editor, N=App.nodes;
    const panels=[$('left-panel'),$('right-panel')], pointers=new Map();
    const edgeButton=tool('edge'), context=document.createElement('div');
    let gesture=null, previousTap=null, edgeSource=null, timer, hintTimer, lastTouch=0;
    let currentMap=N.active();

    function status(text,persistent=false) {
      clearTimeout(hintTimer);
      $('touch-status').textContent=text;
      if(text&&!persistent)hintTimer=setTimeout(()=>$('touch-status').textContent='',2600);
    }
    function closePanels(){
      panels.forEach(p=>p.classList.remove('is-open'));
      for(const id of ['left-toggle','right-toggle','mobile-title'])$(id).setAttribute('aria-expanded','false');
      tool('style').setAttribute('aria-expanded','false');
    }
    function closeMenu(){
      menu.classList.remove('is-open');
      $('mobile-menu-toggle').setAttribute('aria-expanded','false');
    }
    function panel(id){
      const el=$(id),open=!el.classList.contains('is-open');
      closePanels();closeMenu();
      if(!open)return;
      el.classList.add('is-open');
      const left=id==='left-panel';
      $(left?'left-toggle':'right-toggle').setAttribute('aria-expanded','true');
      (left?$('mobile-title'):tool('style')).setAttribute('aria-expanded','true');
      el.querySelector('[data-close-panel]').focus({preventScroll:true});
    }
    $('mobile-menu-toggle').onclick=()=>{
      const open=menu.classList.toggle('is-open');
      $('mobile-menu-toggle').setAttribute('aria-expanded',String(open));
      if(open)closePanels();
    };
    $('mobile-title').onclick=$('left-toggle').onclick=()=>panel('left-panel');
    $('right-toggle').onclick=tool('style').onclick=()=>panel('right-panel');
    document.querySelectorAll('[data-close-panel]').forEach(b=>b.onclick=()=>{
      closePanels();
      (b.closest('aside').id==='left-panel'?$('mobile-title'):svg).focus({preventScroll:true});
    });
    document.body.classList.add('simple-mobile');
    $('simple-toggle').onclick=e=>{
      const simple=document.body.classList.toggle('simple-mobile');
      e.currentTarget.setAttribute('aria-pressed',String(simple));
      e.currentTarget.textContent='Modalità semplificata: '+(simple?'attiva':'disattiva');
    };
    function title(){
      const text=N.active()?.title||'Nessuna mappa';
      if($('mobile-title').textContent!==text)$('mobile-title').textContent=text;
    }
    title();
    App.bus.on('map:changed',title);

    function edgeMode(on){
      previousTap=null;
      edgeSource=on?(E.getSelection().find(s=>s.type==='node')?.id||true):null;
      edgeButton.setAttribute('aria-pressed',String(on));
      status(on?(edgeSource===true?'Tocca il primo nodo.':'Tocca il secondo nodo.'):'',on);
    }
    function writable(){
      const m=N.active();
      return !!m && App.sync.canWrite(m.id);
    }
    function action(fn){
      return ()=>{
        closeMenu();closePanels();edgeMode(false);
        if(!N.active())return status('Crea una mappa dal menu File.');
        if(!writable())return status('Mappa in sola lettura.');
        fn();
      };
    }
    tool('node').onclick=action(()=>$('new-node').click());
    tool('table').onclick=action(()=>App.compose.table());
    tool('fit').onclick=()=>{closePanels();closeMenu();edgeMode(false);E.fitToContent();};
    for(const key of ['undo','redo'])tool(key).onclick=action(()=>$(key).click());
    edgeButton.onclick=()=>{closeMenu();closePanels();edgeMode(!edgeSource);};
    context.className='touch-context';
    context.hidden=true;
    context.setAttribute('role','group');
    context.setAttribute('aria-label','Azioni elemento');
    context.innerHTML='<button data-action="style">Stile</button><button data-action="delete">Elimina</button><button data-action="close">Chiudi</button>';
    document.body.appendChild(context);
    context.onclick=e=>{
      context.hidden=true;
      if(e.target.dataset.action==='style')panel('right-panel');
      if(e.target.dataset.action==='delete'&&writable())N.removeSelected();
    };
    document.addEventListener('click',e=>{
      if(!context.contains(e.target))context.hidden=true;
      if(innerWidth>1200)return;
      if(!e.target.closest('#mobile-menu-toggle,summary,select,option'))closeMenu();
      if(e.target.closest('#map-list button:first-child,#remote-maps button'))closePanels();
    });
    $('export-as').addEventListener('change',closeMenu);
    function longPress(e) {
      if(!gesture?.item||gesture.moved||gesture.mode!=='single')return;
      gesture.long=true;
      previousTap=null;
      E.select(gesture.item.type,gesture.item.id,false);
      context.hidden=false;
      context.querySelector('[data-action=delete]').disabled=!writable();
      context.style.left=Math.max(8,Math.min(e.clientX,innerWidth-context.offsetWidth-8))+'px';
      context.style.top=Math.max(8,Math.min(e.clientY,innerHeight-context.offsetHeight-8))+'px';
      context.querySelector('button').focus({preventScroll:true});
    }
    function pos(e){
      const r=svg.getBoundingClientRect();
      return {x:e.clientX-r.left,y:e.clientY-r.top};
    }
    // La posizione provvisoria resta fuori dal modello fino al rilascio.
    function drawMove(g){
      const d=g.drag;
      d.frame=0;
      if(d.map!==N.active())return;
      E.previewMove(d.id,d.to);
    }
    function finishMove(g,commit){
      const d=g?.drag;
      if(!d)return;
      if(d.frame)cancelAnimationFrame(d.frame);
      if(d.map!==N.active())return;
      const node=d.map.nodes.find(n=>n.id===d.id);
      if(!node)return;
      if(commit&&writable()&&node===d.node&&(node.x!==d.to.x||node.y!==d.to.y)){
        N.change(()=>Object.assign(node,d.to));
      }else E.previewMove(d.id,node);
    }
    function pinch(){
      clearTimeout(timer);
      finishMove(gesture,false);
      previousTap=null;
      const [a,b]=[...pointers.values()],v=E.getViewport();
      gesture={mode:'pinch',distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),view:v,
        anchor:{x:((a.x+b.x)/2-v.x)/v.zoom,y:((a.y+b.y)/2-v.y)/v.zoom}};
    }
    function down(e){
      if(!svg.contains(e.target)||!['touch','pen'].includes(e.pointerType))return;
      e.stopPropagation();e.preventDefault();
      lastTouch=Date.now();context.hidden=true;
      if(innerWidth<=1200){closeMenu();closePanels();}
      if(document.activeElement?.classList.contains('inline-editor'))document.activeElement.blur();
      svg.setPointerCapture(e.pointerId);
      const p=pos(e),hit=e.target.closest('[data-node-id],[data-edge-id]');
      pointers.set(e.pointerId,p);
      if(pointers.size===2)return pinch();
      if(pointers.size>2)return;
      const item=hit?{type:hit.dataset.nodeId?'node':'edge',id:hit.dataset.nodeId||hit.dataset.edgeId}:null;
      gesture={mode:'single',start:p,last:p,moved:false,item,long:false};
      if(item&&!edgeSource)timer=setTimeout(()=>longPress(e),550);
    }
    function move(e){
      if(!pointers.has(e.pointerId))return;
      e.stopPropagation();e.preventDefault();
      const p=pos(e),g=gesture;
      pointers.set(e.pointerId,p);
      if(!g||g.long)return;
      if(g.mode==='pinch'){
        const [a,b]=[...pointers.values()];
        const zoom=Math.max(.1,Math.min(4,g.view.zoom*Math.hypot(a.x-b.x,a.y-b.y)/g.distance));
        E.setViewport({zoom,x:(a.x+b.x)/2-g.anchor.x*zoom,y:(a.y+b.y)/2-g.anchor.y*zoom});
        return;
      }
      const dx=p.x-g.start.x,dy=p.y-g.start.y,v=E.getViewport();
      if(!g.moved){
        if(Math.hypot(dx,dy)<7)return;
        g.moved=true;clearTimeout(timer);previousTap=null;
        if(g.item?.type==='node'&&!edgeSource&&svg.dataset.tool!=='pan'&&writable()){
          const map=N.active(),node=map.nodes.find(n=>n.id===g.item.id);
          if(node){
            E.select('node',node.id,false);
            g.drag={node,map,id:node.id,x:node.x,y:node.y};
          }
        }
      }
      if(g.drag){
        const d=g.drag;
        d.to=E.snapPoint({x:d.x+dx/v.zoom,y:d.y+dy/v.zoom});
        if(!d.frame)d.frame=requestAnimationFrame(()=>drawMove(g));
      }else E.setViewport({...v,x:v.x+p.x-g.last.x,y:v.y+p.y-g.last.y});
      g.last=p;
    }
    function tap(item,p){
      const now=Date.now();
      if(item)E.select(item.type,item.id,false);
      else E.clearSelection();
      if(edgeSource){
        if(!item){edgeMode(false);return;}
        if(item.type!=='node')return;
        if(edgeSource===true){edgeSource=item.id;status('Tocca il secondo nodo.',true);}
        else if(edgeSource!==item.id){
          const result=App.edges.create(edgeSource,item.id);
          edgeMode(false);
          status(result?'Collegamento creato.':'Collegamento non disponibile.');
        }
        return;
      }
      if(previousTap&&previousTap.id===item?.id&&previousTap.type===item?.type&&now-previousTap.time<400&&
         Math.hypot(p.x-previousTap.x,p.y-previousTap.y)<32){
        previousTap=null;
        if(item)App.compose.open(item.id,item.type);
        else if(writable()){
          const v=E.getViewport();
          N.create((p.x-v.x)/v.zoom-80,(p.y-v.y)/v.zoom-30);
        }
      }else previousTap={...item,...p,time:now};
    }
    function end(e){
      if(e.type==='lostpointercapture'&&e.target!==svg)return;
      if(!pointers.has(e.pointerId))return;
      e.stopPropagation();e.preventDefault();clearTimeout(timer);
      lastTouch=Date.now();pointers.delete(e.pointerId);
      const g=gesture;
      if(g?.mode==='pinch'&&pointers.size>=2)return pinch();
      if(pointers.size===1){
        const p=[...pointers.values()][0];
        gesture={mode:'single',start:p,last:p,moved:true};
        return;
      }
      gesture=null;
      if(!g)return;
      const cancelled=e.type!=='pointerup';
      if(cancelled)previousTap=null;
      if(g.drag)finishMove(g,!cancelled);
      else if(!cancelled&&!g.moved&&!g.long&&g.mode==='single')tap(g.item,g.start);
    }
    function cancelGesture(){
      clearTimeout(timer);finishMove(gesture,false);
      pointers.clear();gesture=previousTap=null;
      context.hidden=true;edgeMode(false);
    }
    window.addEventListener('pointerdown',down,true);
    window.addEventListener('pointermove',move,true);
    for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,end,true);
    function checkMap(){
      const next=N.active();
      if(next!==currentMap){cancelGesture();closePanels();}
      currentMap=next;title();
    }
    App.bus.on('workspace:changed',checkMap);
    App.bus.on('storage:restored',checkMap);
    window.addEventListener('blur',cancelGesture);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){cancelGesture();closeMenu();closePanels();}
    });
    window.addEventListener('resize',()=>{if(innerWidth>1200){closePanels();closeMenu();}});
    App.touch={closePanels,tap,recentTap:()=>Date.now()-lastTouch<650,tracking:()=>pointers.size>0};
  });
})(window.App);
