// Eseguire App.layouts.testAll() nella console. Le mappe di prova restano in memoria.
(function (App) {
  function check(ok, msg) { if (!ok) throw Error(msg); }
  function sample(count, degree) {
    const nodes = Array.from({length:count}, (_,i) => App.model.createNode({
      text:'Nodo ' + i + (i%7 ? '' : ' con testo più lungo'), fontSize:14+i%9,
      shape: ['rounded','diamond','ellipse','cut'][i%4], x:i*3, y:count-i,
      order:count-i, date:new Date(Date.UTC(2026,0,count-i)).toISOString().slice(0,10)
    }));
    const edges = degree ? nodes.slice(1).map((n,i) => App.model.createEdge({
      source:nodes[Math.floor(i/degree)].id,target:n.id,relationType:'hierarchical'
    })) : [];
    return App.model.createMap({nodes,edges});
  }
  function separated({nodes}, gap) {
    nodes.forEach((a,i) => {
      check([a.x,a.y,a.width,a.height].every(Number.isFinite),'Geometria non valida');
      for (const b of nodes.slice(i+1)) {
        const dx = Math.max(0,b.x-a.x-a.width,a.x-b.x-b.width);
        const dy = Math.max(0,b.y-a.y-a.height,a.y-b.y-b.height);
        check(Math.hypot(dx,dy)>=gap-1e-6,'Spaziatura insufficiente '+a.text+' / '+b.text);
      }
    });
  }
  App.layouts.testAll = () => {
    const L = App.layouts;
    for (const degree of [0,1,3,49]) separated(L.layoutRadial(sample(50,degree)),40);
    for (const direction of ['horizontal','vertical']) {
      const key = direction==='horizontal'?'x':'y';
      for (const fn of [L.layoutHierarchical,L.layoutTree]) {
        const m = fn(sample(100,3),{direction,spacing:54});
        separated(m,54);
        for (const [i,n] of m.nodes.slice(1).entries())
          check(n[key]>m.nodes[Math.floor(i/3)][key],'Gerarchia errata');
      }
      for (const dates of [true,false]) {
        const m = sample(20,0);
        m.nodes.forEach(n => { if (!dates) delete n.date; else n.order=0; });
        L.layoutTimeline(m,{direction});
        separated(m,40);
        check(m.nodes.slice(1).every((n,i)=>n[key]<m.nodes[i][key]),'Ordine errato');
      }
    }
    const m = sample(30,3);
    separated(L.layoutComparison(m,{columns:3}),40);
    const original = JSON.stringify(m);
    check(JSON.stringify(L.layoutFree(m))===original,'Layout libero modificato');
    m.edges.push(App.model.createEdge({source:m.nodes[9].id,target:m.nodes[0].id}));
    separated(L.layoutRadial(m),40);
    return 'OK: radiale, gerarchico, albero, timeline, confronto, libero e ciclo';
  };
  App.layouts.sample = sample;
})(window.App);
