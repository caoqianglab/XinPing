/* Three tissue contexts, a shared reference, and a fixed observation time. */
(function(G){
 'use strict';
 function residualTolerance(values){
  let smallest=Infinity;
  for(const v of values)if(v)smallest=Math.min(smallest,Math.abs(v));
  return Number.isFinite(smallest)?4*Number.EPSILON*smallest:0;
 }
 function mean(values){
  if(!values.length)return null;
  if(values.every(v=>v===values[0]))return values[0];
  let max=0;
  for(const v of values)max=Math.max(max,Math.abs(v));
  const scale=max>1e150||max<1e-150?2**Math.max(-1022,Math.min(1023,Math.floor(Math.log2(max)))):1;
  let s=0,err=0;
  for(const v of values){
   const x=v/scale,t=s+x;
   err+=Math.abs(s)>=Math.abs(x)?(s-t)+x:(x-t)+s;
   s=t;
  }
  const value=(s+err)/values.length*scale;
  if(!Number.isFinite(value))throw new RangeError('The context mean exceeds the numeric range.');
  return Math.abs(value)<=residualTolerance(values)?0:value;
 }
 function change(level,reference){
  if(level==null||reference==null)return null;
  const d=level-reference;
  if(!Number.isFinite(d))throw new RangeError('The context difference exceeds the numeric range.');
  // Resolve floating-point ties relative to the two means, independently of the unit.
  return Math.abs(d)<=4*Number.EPSILON*Math.max(Math.abs(level),Math.abs(reference))?0:d;
 }
 function evaluate(rows,p){
  const names=[p.reference,p.tumor,p.inflammation];
  if(new Set(names).size<3||names.some(v=>typeof v!=='string'||!v.trim()))return [];
  if(!['fraction','medianDistance','log2'].includes(p.metric))throw new TypeError('Select a spatial outcome.');
  if(typeof p.paired!=='boolean')throw new TypeError('Choose matched triples or independent groups.');
  const data=new Map(),sections=new Set();
  for(const r of rows){
   const i=names.indexOf(r.context);
   if(r.cohort!=='Discovery'||r.time!==p.time||i===-1)continue;
   if(typeof r.subject!=='string'||!r.subject.trim()||r.subject.trim()!==r.subject)throw new TypeError('Supply valid subject IDs to compare contexts.');
   if(typeof r.section!=='string'||!r.section.trim()||r.section.trim()!==r.section||sections.has(r.section))
    throw new TypeError('Use one measurement per section ID.');
   sections.add(r.section);
   if(!data.has(r.organ))data.set(r.organ,new Map());
   const groups=data.get(r.organ);
   if(!groups.has(r.subject))groups.set(r.subject,[null,null,null]);
   const v=groups.get(r.subject);
   if(!v[i])v[i]=[];
   if(Number.isFinite(r[p.metric]))v[i].push(r[p.metric])
  }
  const result=[];
  for(const organ of Array.from(data.keys()).sort()){
   const subjects=data.get(organ);
   const by=[[],[],[]];let omitted=0,unusable=0,incomplete=0,shared=0;
   for(const id of Array.from(subjects.keys()).sort()){
    const s=subjects.get(id);
    if(!s.some(v=>v?.length)){omitted++;unusable++;continue}
    if(p.paired&&!s.every(v=>v?.length)){omitted++;incomplete++;continue}
    if(!p.paired&&s.filter(Boolean).length!==1){omitted++;shared++;continue}
    s.forEach((a,i)=>{if(a?.length)by[i].push(mean(a.sort((v,w)=>v-w)))});
   }
   const [base,tumor,inflammation]=by.map(mean);
   function shift(level,i){
    const delta=change(level,base);
    if(!p.paired||delta!==0)return delta;
    // A shared large value can round both context means to the same
    // number. Check matched differences before reporting zero.
    const values=by[0].concat(by[i]);
    const scale=values.some(v=>Math.abs(v)>Number.MAX_VALUE/2)?2:1;
    const paired=mean(by[i].map((v,j)=>change(v/scale,by[0][j]/scale)))*scale;
    return Math.abs(paired)<=residualTolerance(values)?0:paired;
   }
   const dt=shift(tumor,1),di=shift(inflammation,2);
   const pattern=dt==null||di==null?'Incomplete':!dt||!di?'Zero shift':Math.sign(dt)!==Math.sign(di)?'Opposite':dt>0?'Both higher':'Both lower';
   result.push({...p,organ,nReference:by[0].length,nTumor:by[1].length,nInflammation:by[2].length,omitted,meanReference:base,meanTumor:tumor,meanInflammation:inflammation,tumorShift:dt,inflammationShift:di,pattern,unusable,incomplete,shared})
  }
  return result;
 }
 G.NWParallels={evaluate};
 if(typeof module!=='undefined'&&module.exports)module.exports=G.NWParallels;
})(globalThis);
function parallelConfig(study,source={}){
 const rows=study.discovery,lists=unique(rows.map(r=>r.time)),time=lists.includes(source.time)?source.time:lists[0];
 const levels=unique(rows.filter(s=>s.time===time).map(s=>s.context));
 const assigned=['reference','tumor','inflammation'].map(k=>source[k]);
 const pick=(k,regex)=>{
  // A user may intentionally clear a role or pause with duplicate selections.
  // Neither action should silently change the comparison on save and restore.
  if(Object.hasOwn(source,k))return levels.includes(source[k])?source[k]:'';
  const matches=levels.filter(label=>!assigned.includes(label)&&regex.test(label));
  return matches.length===1?matches[0]:''
 };
 const p={time,metric:Object.hasOwn(metrics,source.metric)?source.metric:'fraction',paired:source.paired===true};
 p.reference=pick('reference',/^(healthy|control|normal|baseline|reference)$/i);
 p.tumor=pick('tumor',/^(tumou?r|cancer|carcinoma|glioma|glioblastoma)$/i);
 p.inflammation=pick('inflammation',/^(inflammation|chronic inflammation|inflammatory|neurodegeneration|COPD|fibrosis)$/i);
 // Do not silently assign roles to unfamiliar user labels.
 return p;
}
function parallelData(){
 if(S.inferred)return [];
 const unit={fraction:'proportion',medianDistance:'µm',log2:'log2 enrichment'}[S.parallel.metric];
 return NWParallels.evaluate(S.R.sections,S.parallel).map(row=>({...row,cohort:'Discovery',source:S.query.source,
  target:S.query.target,radius_um:S.query.radius,simulated:S.synthetic,unit}));
}
function parallelLabel(text,width,font=16){
 const chars=Array.from(String(text));let used=0;
 for(let i=0;i<chars.length;i++){
  const ch=chars[i];
  used+=font*(/[iIl.,'| ]/.test(ch)?.38:/[a-z0-9]/.test(ch)&&!/[mw]/.test(ch)?.60:1.05);
  if(used>width-font)return chars.slice(0,i).join('')+'…';
 }
 return chars.join('');
}
function parallelPlot(rows){
 const p=S.parallel,metric=p.metric;
 if(!rows.length)return '';
 const both=rows.slice(0,16).flatMap(r=>[r.tumorShift,r.inflammationShift]).filter(v=>v!=null);
 const limit=Math.min(Number.MAX_VALUE,(Math.max(...both.map(x=>Math.abs(x)),0)||.1)*1.12);
 let g=svgText(22,27,metrics[metric]+(S.synthetic?' · Simulated':''),'start','font-size="19" font-weight="bold"');
 g+=svgText(22,50,'Relative to '+parallelLabel(p.reference,365)+'   /   '+parallelLabel(p.time,310),'start');
 const mid=468,width=250,sz=Math.min(16,rows.length),yy=108;
 for(const x of [-1,-.5,0,.5,1]){
  const xx=mid+width*x;
  g+=`<path d="M${xx} 92V${sz*74+95}" stroke="${x?'#dfd8cd':'#593921'}" stroke-width="${x?1:1.4}" />`+svgText(xx,83,val(x*limit,metric,true));
 }
 for(const [i,r] of rows.slice(0,sz).entries()){
  let y=yy+i*74;
  g+=svgText(22,y+12,parallelLabel(r.organ,183,17),'start','font-size="17" font-weight="bold"')+svgText(22,y+34,r.pattern,'start');
  for(const [j,v] of [r.tumorShift,r.inflammationShift].entries()){
   let x=mid+(v||0)/limit*width,Y=y+24*j+5,col=j?TEAL:CLAY;
   if(v!=null)g+=`<path d="M${mid} ${Y}H${x}" stroke="${col}" stroke-width="3"/>`+(j?`<circle cx="${x}" cy="${Y}" r="6" fill="${col}"/>`:`<rect x="${x-5.5}" y="${Y-5.5}" width="11" height="11" fill="${col}"/>`);
   g+=svgText(848,Y+5,val(v,metric,true),'end')
  }
  g+=`<path d="M22 ${y+48}h826" stroke="#e4dcd2"/>`
 }
 const end=sz*74+120;
 g+=`<rect x="28" y="${end-10}" width="11" height="11" fill="${CLAY}"/><circle cx="470" cy="${end-5}" r="6" fill="${TEAL}"/>`+svgText(50,end,parallelLabel(p.tumor,390),'start')+svgText(485,end,parallelLabel(p.inflammation,360),'start');
 return svgWrap(868,end+22,g,'Tumor and inflammatory shifts by organ')
}
function parallelView(){
 if(S.inferred)return `<div class="panel pad blank"><h2>Section-level measurements</h2><p>Comparing tissue contexts requires subject IDs. Import a study with these IDs to calculate organ-specific shifts.</p>${btn('import','Import with subject IDs','upload')}</div>`;
 const p=S.parallel,rows=parallelData();
 const lv=unique(S.discovery.filter(r=>r.time===p.time).map(r=>r.context)),values=[['','Choose label'],...lv];
 const chart=parallelPlot(rows);
 return `<div class="panel pad choose">${titleBar('Inflammatory parallels',tag('Discovery · descriptive'))}
 <div class="plan threeway">${select('par_time','Time point',unique(S.discovery.map(r=>r.time)),p.time)}
 ${select('par_reference','Reference context',values,p.reference)}
 ${select('par_tumor','Tumor context',values,p.tumor)}
 ${select('par_inflammation','Inflammatory context',values,p.inflammation)}
 ${select('par_metric','Outcome',Object.entries(metrics),p.metric)}
 ${select('par_paired','Subjects',[['paired','Matched triples'],['independent','Independent']],p.paired?'paired':'independent')}</div></div>
 <div class="layout"><section class="panel pad">${titleBar('Change from a shared reference',rows.length?btn('parallelcsv','CSV','download'):'')}
 ${chart?`<div class="plot">${chart}</div><small>Each row uses a separate organ reference. Positive shifts are to the right. ${rows.length>16?'The plot shows the first 16 organs. The table includes every organ.':''}</small>`:`<div class="blank"><h3>Choose three distinct contexts</h3><p>Use three tissue contexts at one time point, with consistent type labels. Assign each context to the appropriate role above.</p>${!S.synthetic&&!S.locked?btn('append','Add sections','add'):''}</div>`}</section>
 <aside class="panel pad">${kicker('Interpretation')}<h2>${e(S.query.source)} → ${e(S.query.target)}</h2>
 <p>For each organ, subtract the reference mean from the tumor and inflammatory means. The sign of each shift describes the direction of spatial change.</p>
 <p>${p.paired?'Include subjects with usable measurements in all three contexts.':'Within an organ, omit subjects represented in more than one of the three contexts.'} Each subject contributes a single mean per context.</p>
 <small>Shared direction is descriptive. It cannot by itself establish a shared mechanism. The fixed replication plan applies to the two-level contrast.</small>${btn('contrasts','Two-group analysis','arrow','after tint')}</aside></div>
 ${rows.length?`<div class="panel pad below">${titleBar('Context means by organ')}<small>Subject counts follow reference, tumor and inflammation order. Shifts in contact fraction are in percentage points.</small>
 ${table(['Organ','Subjects','Excluded','Reference','Tumor','Inflammation','Tumor shift','Inflammatory shift','Direction'],rows.map(r=>[e(r.organ),[r.nReference,r.nTumor,r.nInflammation].join(' / '),n(r.omitted),val(r.meanReference,p.metric),val(r.meanTumor,p.metric),val(r.meanInflammation,p.metric),val(r.tumorShift,p.metric,true),val(r.inflammationShift,p.metric,true),r.pattern]))}</div>`:''}`
}

