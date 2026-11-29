  function step(d,b,dc,sub){
    const t=d+b;
    if(d===1)return{p:0,minus:sub||0,mk:0,sn:0,df:1,txt:'натуральная 1',c:'b'};
    let r;
    if(t>=dc+10)r={p:t,mk:2,sn:0,df:0,txt:'успех на 10+',c:'g'};
    else if(t>=dc+5)r={p:t,mk:1,sn:0,df:0,txt:'успех на 5+',c:'g'};
    else if(t>=dc)r={p:t,mk:0,sn:0,df:0,txt:'успех',c:'g'};
    else if(t>=dc-4)r={p:t/2,mk:0,sn:1,df:0,txt:'провал на 1–4',c:'m'};
    else r={p:0,mk:0,sn:0,df:1,txt:'провал на 5+',c:'b'};
    if(d===20){r={p:t*2,mk:Math.max(r.mk,0)+1,sn:0,df:0,txt:'натуральная 20',c:'g'};}
    r.minus=0;return r;
  }
  function avg(b,dc){let s=0;for(let d=2;d<=20;d++)s+=step(d,b,dc).p;s-=10.5;return s/20;}
