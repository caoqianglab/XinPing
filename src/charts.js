let observer,canvasState,focusID=null,hiddenTypes=new Set(),lasso=false,drawLinks=true,pairOnly=false;
const INK='#211f1c', TEAL='#186e6a', CLAY='#a85031';
function resetMap(){
 focusID=null;hiddenTypes.clear();lasso=false;pairOnly=false;canvasState=null;
}
function activeCells(){return S.cells.filter(c=>c.section===S.query.section)}
function shown(c){return !hiddenTypes.has(c.type)&&(!pairOnly||[S.query.source,S.query.target].includes(c.type))}
function barLength(unit,max){
 const x=max/unit,b=Math.pow(10,Math.floor(Math.log10(x)));
 return (x/b>=5?5:x/b>=2?2:1)*b;
}
const um=(v,precision)=>(precision?Number(v.toPrecision(precision)):v)+' µm';
function bounds(cells,w,h){
 let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
 for(const p of cells){a=Math.min(a,p.x);b=Math.min(b,p.y);c=Math.max(c,p.x);d=Math.max(d,p.y)}
 let span=(c-a)+(d-b)>0?Math.min((w-56)/(c-a||1e-16),(h-68)/(d-b||1e-16)):Math.min(w,h)/200;
 return {cx:(a+c)/2,cy:(b+d)/2,scale:Math.max(1e-10,Math.min(span,1e8)),w,h};
}
function bindMap(){
 const cv=$('#tissue');if(!cv)return;
 const cells=activeCells(),byId=new Map(cells.map(c=>[c.id,c])),ctx=cv.getContext('2d');
 if(!byId.has(focusID)||!shown(byId.get(focusID)))focusID=null;
 let gesture=null,poly=[],camera;
 // Binary search in tissue space keeps hit testing responsive on dense sections.
 const byX=cells.slice().sort((a,b)=>a.x-b.x);
 let frame=0;
 function paintGesture(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(cv.isConnected)draw()})
 }
 function size(){
  let {width:w,height:h}=cv.getBoundingClientRect();
  if(!w||!h||!cv.isConnected)return;
  if(camera&&(camera.w!==w||camera.h!==h)){gesture=null;poly=[];tip.hidden=true}
  const dpr=Math.min(2,devicePixelRatio||1);
  cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  camera=bounds(cells,w,h);
  // Pan offsets are in CSS pixels. Keep the same tissue coordinate centered
  // when the map resizes, including after a tab change or a fresh analysis.
  const v=state();
  if(v.base!==camera.scale){
   const ratio=camera.scale/v.base;v.x*=ratio;v.y*=ratio;v.base=camera.scale;
  }
  draw()
 }
 const state=()=>canvasState||(canvasState={x:0,y:0,k:1,base:camera.scale});
 const scale=()=>camera.scale*state().k;
 const screen=(x,y)=>[(x-camera.cx)*scale()+camera.w/2+state().x,(y-camera.cy)*scale()+camera.h/2+state().y];
 const world=(x,y)=>[(x-camera.w/2-state().x)/scale()+camera.cx,(y-camera.h/2-state().y)/scale()+camera.cy];
 const point=event=>{let r=cv.getBoundingClientRect();return [event.clientX-r.left,event.clientY-r.top]};
 function zoom(t,x=camera.w/2,y=camera.h/2){
  if(gesture)return;
  tip.hidden=true;
  const v=state(),k=Math.min(80,Math.max(.5,v.k*t));
  v.x=x-camera.w/2-(x-camera.w/2-v.x)*k/v.k;v.y=y-camera.h/2-(y-camera.h/2-v.y)*k/v.k;v.k=k;draw()
 }
 const radius=()=>Math.min(9,Math.max(1.2,Math.sqrt(camera.w*camera.h/cells.length)*.162*Math.sqrt(state().k)));
 function draw(){
  if(!camera)return;
  const {w,h}=camera;ctx.clearRect(0,0,w,h);
  const focus=byId.get(focusID),r=radius();
  if(focus){
   ctx.fillStyle='#debd7e3b';ctx.strokeStyle='#543821';ctx.setLineDash([4,3]);ctx.beginPath();ctx.arc(...screen(focus.x,focus.y),Math.min(1e7,S.query.radius*scale()),0,Math.PI*2);ctx.stroke();ctx.fill();ctx.setLineDash([])
  }
  if(drawLinks){
   ctx.strokeStyle='#49362388';ctx.lineWidth=1.3;ctx.beginPath();
   for(const [a,b] of S.R.links){let i=byId.get(a),j=byId.get(b);if(i&&j&&shown(i)&&shown(j)){ctx.moveTo(...screen(i.x,i.y));ctx.lineTo(...screen(j.x,j.y))}}
   ctx.stroke();
  }
  const palette=new Map(S.types.map(k=>[k,color(k)]));
  for(const c of cells){
   if(!shown(c))continue;
   const [x,y]=screen(c.x,c.y);if(x<-r||x>w+r||y<-r||y>h+r)continue;
   const main=c.type===S.query.source||c.type===S.query.target;
   const R=r*(main?1.16:.86);ctx.globalAlpha=main?.99:.8;ctx.fillStyle=palette.get(c.type);
   ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fill();
   if(R>2){
    ctx.strokeStyle='#fff';ctx.lineWidth=.8;ctx.stroke();
    ctx.fillStyle=main?'#231a194f':'#130c1240';ctx.beginPath();ctx.arc(x-.06*R,y-.12*R,R*.46,0,Math.PI*2);ctx.fill();
   }
  }
  ctx.globalAlpha=1;
  if(focus){ctx.strokeStyle='#000';ctx.lineWidth=2;ctx.beginPath();ctx.arc(...screen(focus.x,focus.y),r*1.4+1.5,0,Math.PI*2);ctx.stroke()}
  let roi=poly.length?poly:S.query.polygon;
  if(roi?.length){
   ctx.beginPath();for(let i=0;i<roi.length;i++){const a=screen(...roi[i]);if(i)ctx.lineTo(...a);else ctx.moveTo(...a)}
   ctx.closePath();ctx.strokeStyle='#442611';ctx.lineWidth=1.65;ctx.fillStyle='#daaf6e35';ctx.fill();ctx.stroke();
  }
  const val=barLength(scale(),Math.min(w*.21,108)),len=val*scale();
  ctx.fillStyle='#fffefaeb';ctx.fillRect(8,h-31,len+112,25);ctx.fillStyle='#000';ctx.fillRect(16,h-18,len,2);ctx.font='14px "Times New Roman"'; ctx.fillText(um(val,5),len+24,h-13);
  $('#zoomValue').textContent=f(state().k,1)+'×';
  cv.classList.toggle('lasso',lasso);
 }
 function find(x,y){
  let dist=Math.max(7,radius()+3)**2,best=null;
  const cx=world(x,y)[0],dx=Math.sqrt(dist)/scale();
  let l=0,r=byX.length;
  while(l<r){const m=(l+r)>>>1;if(byX[m].x<cx-dx)l=m+1;else r=m}
  for(let j=l;j<byX.length&&byX[j].x<=cx+dx;j++){
   const c=byX[j];if(!shown(c))continue;
   const a=screen(c.x,c.y),d=(x-a[0])**2+(y-a[1])**2;
   // Coincident observations are painted in input order. Inspect the visible
   // (last painted) observation, including after a layer is hidden.
   if(d<dist||(best&&d===dist&&c.x===best.x&&c.y===best.y)){best=c;dist=d}
  }
  return best;
 }
 const tip=$('#tooltip');
 function pan(x,y){
  if(!gesture.dragged&&Math.hypot(x-gesture.x,y-gesture.y)<4)return;
  gesture.dragged=true;
  state().x=gesture.dx+x-gesture.x;state().y=gesture.dy+y-gesture.y;
 }
 cv.onwheel=ev=>{ev.preventDefault();tip.hidden=true;zoom(Math.exp(-ev.deltaY*.0017),...point(ev))};
 cv.onpointerdown=ev=>{
  if(ev.button!==0||gesture||pending())return;cv.setPointerCapture(ev.pointerId);let [x,y]=point(ev);
  tip.hidden=true;gesture={x,y,dx:state().x,dy:state().y,id:ev.pointerId};
  if(lasso)poly=[world(x,y)];
 };
 cv.onpointermove=ev=>{
  const [x,y]=point(ev);
  if(gesture){
   if(ev.pointerId!==gesture.id)return;
   if(lasso){let p=screen(...poly.at(-1));if(Math.hypot(x-p[0],y-p[1])>=3)poly.push(world(x,y));if(poly.length>850)poly=poly.filter((p,i)=>i%2===0)}
   else pan(x,y);
   paintGesture();return;
  }
  const c=find(x,y);tip.hidden=!c;if(!c)return;
  tip.innerHTML=`<b>${e(c.type)}</b><br>${e(c.id)} · ${e(c.zone)}<br>${f(c.x,1)}, ${f(c.y,1)} µm`;
  tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-9,ev.clientX+16))+'px';
  tip.style.top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-9,ev.clientY+15))+'px';
 };
 cv.onpointerleave=()=>tip.hidden=true;
 cv.onpointercancel=cv.onlostpointercapture=ev=>{
  if(gesture?.id===ev.pointerId){gesture=null;poly=[];draw()}
 };
 cv.onpointerup=ev=>{
  if(!gesture||gesture.id!==ev.pointerId)return;
  const [x,y]=point(ev);
  if(!lasso)pan(x,y);
  const dragged=gesture.dragged;gesture=null;
  if(lasso){
   const pg=poly;poly=[];draw();
   if(pg.length>=3)runQuery({polygon:pg});else notify('Drag a closed loop around the cells of interest.');
  }else if(dragged)draw();
  else{
   const c=find(x,y);focusID=c?.id??null;draw();$('#inspection').innerHTML=inspect(c,cells)
  }
 };
 $('#inspection').innerHTML=inspect(byId.get(focusID),cells);
 size();observer=new ResizeObserver(size);observer.observe(cv);cv.zoom=zoom;cv.redraw=draw;
}
function inspect(c,cells){
 if(!c)return '<p class="hint">Select a '+unitLabel(true)+' to inspect its neighbors. Draw a region with the lasso to compare it with the whole section.</p>';
 const neighbors=NWEngine.neighbors(c,cells,S.query.radius);
 const count=new Map();for(const p of neighbors)count.set(p.type,(count.get(p.type)||0)+1);
 return `<div class="inspect">${titleBar(e(c.id),tool('deselect','Clear selected '+unitLabel(true),'close'))}${dot(c.type)}${e(c.type)} · ${e(c.zone)}<p>${neighbors.length} neighbor${neighbors.length===1?'':'s'} within ${um(S.query.radius)}</p>${[...count].sort((a,b)=>b[1]-a[1]).map(([t,v])=>`<div class="row">${dot(t)}${e(t)}<b class="push">${v}</b></div>`).join('')}</div>`;
}
function svgWrap(w,h,content,label){return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Times New Roman,serif" font-size="15" fill="#101010" role="img" aria-label="${e(label)}"><rect width="100%" height="100%" fill="white"/>${content}</svg>`}
function svgText(x,y,text,anchor='middle',ex=''){return `<text x="${x}" y="${y}" text-anchor="${anchor}" ${ex}>${e(text)}</text>`}
const snip=(s,len=22)=>Array.from(s).length>len?Array.from(s).slice(0,len-1).join('')+'…':s;
function fitText(x,y,text,width,size=15,anchor='middle',bold=false){
 const ctx=document.createElement('canvas').getContext('2d');
 ctx.font=(bold?'bold ':'')+size+'px "Times New Roman",serif';
 let label=String(text);
 if(ctx.measureText(label).width>width){
  const chars=Array.from(label);
  while(chars.length&&ctx.measureText(chars.join('')+'…').width>width)chars.pop();
  label=chars.join('')+'…';
 }
 return '<g><title>'+e(text)+'</title>'+svgText(x,y,label,anchor,'font-size="'+size+'"'+(bold?' font-weight="bold"':''))+'</g>';
}
function mapSvg(){
 const cells=activeCells(),w=1020,h=680,b=bounds(cells,w,h);
 const sx=x=>f((x-b.cx)*b.scale+w/2),sy=y=>f((y-b.cy)*b.scale+h/2+65);
 let g=fitText(22,31,(S.synthetic?'Simulated · ':'')+S.name,970,23,'start',true)+
 fitText(22,57,S.query.section+'   /   '+S.query.source+' → '+S.query.target+'   /   '+um(S.query.radius),970,15,'start');
 let r=Math.min(7,Math.max(.65,Math.sqrt(w*h/cells.length)*.145));
 for(const c of cells)g+=`<circle cx="${sx(c.x)}" cy="${sy(c.y)}" r="${f(r)}" fill="${color(c.type)}" stroke="white" stroke-width="0.35"/>`;
 if(S.query.polygon)g+=`<defs><clipPath id="field"><rect x="2" y="65" width="1016" height="655"/></clipPath></defs><polygon clip-path="url(#field)" points="${S.query.polygon.map(([x,y])=>sx(x)+','+sy(y)).join(' ')}" fill="#b38352" fill-opacity=".13" stroke="#361c0e" stroke-width="2"/>`;
 const len=barLength(b.scale,110);
 g+=`<path d="M30 736h${len*b.scale}" stroke="black" stroke-width="3"/>`+svgText(38+len*b.scale,741,um(len,5),'start');
 S.R.types.forEach((t,i)=>{const x=i%4*249+30,y=776+Math.floor(i/4)*26;g+=`<circle cx="${x}" cy="${y-5}" r="6" fill="${color(t)}"/>`+fitText(x+13,y,t,216,15,'start')});
 return svgWrap(w,780+26*Math.ceil(S.R.types.length/4),g,'Full tissue section, all '+unitLabel(true)+' types');
}
function curveSvg(rows){
 const y=v=>168-135*v;
 let g='';
 for(const i of [0,.5,1])g+=`<path d="M47 ${y(i)}H368" stroke="#dedbd3"/>`+svgText(39,y(i)+5,100*i+'%','end');
 const pts=[];
 rows.forEach((r,i)=>{
  const x=74+i*91,label=String(r.radius);
  const tick=label.length<=10?label:'≈'+Number(r.radius.toPrecision(5));
  g+='<g><title>'+um(r.radius)+'</title>'+svgText(x,193,tick,'middle',tick.length>10?'font-size="12"':'')+'</g>';
  if(r.fraction!=null)pts.push({x,y:y(r.fraction),i});
 });
 if(pts.length)g+=`<polyline points="${pts.map(p=>[p.x,p.y]).join(' ')}" stroke="${TEAL}" fill="none" stroke-width="2.5"/>`+pts.map(({x,y,i})=>`<circle cx="${x}" cy="${y}" r="${i===1?6:4.5}" fill="${i===1?CLAY:TEAL}"><title>${um(rows[i].radius)} · ${pct(rows[i].fraction)}</title></circle>`).join('');
 else g+=svgText(205,107,'Pair unavailable');
 return svgWrap(392,230,g+svgText(210,219,'Neighborhood radius (µm)'),'Source contact fraction by radius');
}
function chartSvg(c){
 const {metric,a,b,paired}=S.plan,all=c.subjects.flatMap(s=>[s.a,s.b]).filter(v=>v!=null);
 if(!all.length)return '';
 const low=Math.min(...all),high=Math.max(...all),span=high-low||Math.max(1,Math.abs(high)*.1);
 let min=metric==='fraction'?0:low-span*.12, max=metric==='fraction'?1:high+span*.12;
 if(!Number.isFinite(max-min)||max-min<Math.max(1e-300,Math.abs(high)*1e-10)){
  const pad=Math.max(1e-12,Math.abs(high)*.01);min=low-pad;max=high+pad;
 }
 if(metric==='medianDistance')min=Math.max(0,min);
 function tick(v){
  if(metric==='fraction')return val(v,metric);
  const step=(max-min)/4,decimals=Math.max(1,1-Math.floor(Math.log10(step)));
  const value=decimals<=6&&Math.abs(v)<1e7?f(v,decimals):v.toExponential(Math.min(14,Math.max(2,Math.ceil(Math.log10(Math.abs(v)/step))+1)));
  return value+(metric==='medianDistance'?' µm':'')
 }
 const y=v=>282-(v-min)/(max-min)*210;
 let g=svgText(24,31,metrics[metric]+'   ·   '+c.cohort+(S.synthetic?'   /   Simulated':''),'start','font-size="20"');
 for(let i=0;i<5;i++){
  let v=min+i*(max-min)/4;
  g+=`<path d="M145 ${y(v)}H665" stroke="#e1dad0" stroke-dasharray="4 3"/>`+svgText(138,y(v)+5,tick(v),'end','font-size="12"')
 }
 const jitter=i=>((i*.61803399)%1-.5)*(paired?21:76);
 c.subjects.forEach((s,i)=>{
  const j=jitter(i),l=232+j,r=540+j;
  if(s.a!=null&&s.b!=null)g+=`<path d="M${l} ${y(s.a)}L${r} ${y(s.b)}" stroke="${s.delta>=0?TEAL:CLAY}" stroke-opacity="${Math.min(.56,20/all.length)}" stroke-width="1.4"/>`;
  for(const [x,v,col] of [[l,s.a,TEAL],[r,s.b,CLAY]])if(v!=null)g+=`<circle cx="${x}" cy="${y(v)}" r="4.6" fill="${col}" stroke="white" stroke-width=".7" opacity=".86"><title>${e(s.subject)} · ${e(val(v,metric))}</title></circle>`
 });
 function meanLabel(v){
  const regular=val(v,metric);
  if(v==null||c.meanA===c.meanB||val(c.meanA,metric)!==val(c.meanB,metric))return regular;
  const z=metric==='fraction'?100*v:v;
  return String(+z.toPrecision(15))+(metric==='fraction'?'%':metric==='medianDistance'?' µm':'')
 }
 for(const [x,v,label] of [[232,c.meanA,a],[540,c.meanB,b]]){
  if(v!=null)g+=`<path d="M${x-47} ${y(v)}h94" stroke="black" stroke-width="2.7"/>`;
  g+=fitText(x,314,label,266,15,'middle',true)+fitText(x,339,'Mean  '+meanLabel(v),265);
 }
 return svgWrap(690,360,g,'Subject-level estimates by comparison group')
}

