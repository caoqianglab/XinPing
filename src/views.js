function topbar(){
 const active=S.R.active,q=S.query,lock=S.locked?'disabled':'';
 const list=S.R.sections,at=list.findIndex(r=>r.section===active.section);
 const tabItems=[['map','Tissue map','map'],['pairs','Neighborhoods','grid'],['parallels','Parallels','link'],['contrasts','Contrasts','stat'],['replication','Replication','cohort']];
 const el=`<header>${brand()}<span class="divider"></span>${btn('study',e(S.name),'open','plain name','title="'+e(S.name)+'"')}${S.synthetic?tag('Simulated','sim'):''}
 <div class="grow"></div>${btn('guide','Guide','book','plain compact')}${btn('exports','Save & export','download','primary')}</header>
 <nav>${tabItems.map(([k,t,ic])=>btn(k,t,ic,S.tab===k?'current':'','aria-current="'+(S.tab===k?'page':'false')+'"')).join('')}<span class="grow"></span>${S.locked?btn('unlock','Plan fixed','lock','plain'):btn('study',n(S.discovery.length)+' discovery section'+(S.discovery.length===1?'':'s'),'open','plain total')}</nav>
 <div class="settings">
 <div class="slide"><label>Tissue section<select id="section" title="${e(q.section)}">${opts(list.map(s=>[s.section,s.section+' · '+s.organ+' / '+s.context+' / '+s.time+(S.locked?' / '+s.cohort:'')]),active.section)}</select></label>
 ${tool('prev','Previous section','left','',at===0?'disabled':'')}${tool('next','Next section','right','',at===list.length-1?'disabled':'')}</div>
 <div class="pair">${select('source',S.spots?'Source spot':'Source cell',S.types,q.source,lock)}${tool('swap','Reverse pair','swap','',lock)}${select('target','Neighbor',S.types,q.target,lock)}</div>
 <div class="parameters">${numberField('radius','Radius (µm)',q.radius,.001,1e7,'any',lock)}${select('perms','Permutations',[[0,'Off'],99,499,999],q.permutations,lock)}${btn('apply','Apply','check','tint',lock)}</div></div>`;
 let warnings=[...S.R.warnings];
 if(visibleCoincidence())warnings.push(n(visibleCoincidence())+' additional observations share a centroid. Check for duplicate measurements.');
 return el+'<div id="pending" hidden class="warning row wraps">Results still use the applied settings.'+btn('discard','Discard edits','close','plain')+'</div>'+(warnings.length?'<div class="warning">'+warnings.map(e).join('<br>')+'</div>':'');
}
function contextLabel(a){
 return `<div class="context">${tag(e(a.organ),'organ')}<b>${e(a.context)}</b><span>·</span>${e(a.time)}<span>·</span>${e(a.section)}${S.locked?tag(a.cohort):''}</div>`
}
function stats(r){
 return `<div class="stats">${stat('Contact fraction',pct(r.fraction),n(r.contacted)+' of '+n(r.nSource)+' source '+unitLabel())}${stat('Nearest target',r.medianDistance==null?'—':f(r.medianDistance,1)+' µm','Median distance')}${stat('Enrichment',r.log2==null?'—':(r.log2>0?'+':'')+f(r.log2),'log₂ observed / expected')}${stat(r===S.R.roi?'Permutation p':'Adjusted q',pv(r===S.R.roi?r.p:r.q),r.permutations?n(r.permutations)+' shuffles':'No permutation result')}</div>`;
}
function mapView(){
 const {active:r,roi,linksTruncated}=S.R;
 const counts=new Map();for(let c of activeCells())counts.set(c.type,(counts.get(c.type)||0)+1);
 const outsidePair=name=>pairOnly&&name!==S.query.source&&name!==S.query.target;
 const leg=[...counts].sort((a,b)=>b[1]-a[1]).map(([name,count])=>`<button data-action="type" data-i="${S.types.indexOf(name)}" class="typeRow ${hiddenTypes.has(name)||outsidePair(name)?'muted':''}" aria-pressed="${!hiddenTypes.has(name)&&!outsidePair(name)}" ${outsidePair(name)?'disabled':''}>${dot(name)}<span>${e(name)}</span><i class="bar"><i style="width:${100*count/r.n}%"></i></i>${n(count)}</button>`).join('');
 return `<section class="layout tissue">
 <div class="panel field"><div class="maphead row between wraps">${contextLabel(r)}<div class="row tools">${tool('lasso','Draw a freehand region','lasso',lasso?'on':'','aria-pressed="'+lasso+'"')}${tool('zoomout','Zoom out','minus')}<span id="zoomValue">1×</span>${tool('zoomin','Zoom in','add')}${tool('fit','Fit section to view','fit')}${tool('mapfile','Export full tissue SVG','download')}</div></div>
 <div class="canvas"><canvas id="tissue" aria-label="Tissue map in micrometers. Drag to pan and scroll to zoom."></canvas></div>
 <div class="row wraps mapfoot">${checkField('links','Show contacts'+(linksTruncated?' · first 2,000':''),drawLinks)}${checkField('pairOnly','Selected types only',pairOnly)}
 <span class="grow"></span>${lasso?'<b>Drag to trace a region</b>':'<small>Drag to pan · Scroll to zoom</small>'}</div>
 ${stats(r)}</div>
 <aside class="panel cellList">${titleBar(S.spots?'Spot labels':'Cell populations',tag(n(r.n)+' '+unitLabel()))}
 <div class="types">${leg}</div>
 <div class="row between">${btn('visible','Show all','','plain')}${btn('pairs','View matrix','arrow','plain after')}</div>
 ${r.fraction==null?'<p class="warning">The selected pair is unavailable in this section. Choose two local populations or a type with at least two observations.</p>':''}
 <div class="region">${titleBar('Region',roi?btn('clearRegion','Clear','close','plain'):btn('lasso',lasso?'Cancel':'Draw','lasso','plain'))}
 ${roi?`<p>${n(roi.n)} ${unitLabel()} inside the outline · ${n(roi.contacted)} of ${n(roi.nSource)} source ${unitLabel()} in contact</p><div class="minorstats">${stat('Region',pct(roi.fraction))}${stat('Whole section',pct(r.fraction))}${stat('Difference',val(roi.fraction==null||r.fraction==null?null:roi.fraction-r.fraction,'fraction',true))}</div><small>Both centroids must lie inside. The outline is excluded from cohort comparisons.</small>`:''}
 <div id="inspection"></div></div>
 </aside></section>`
}
function heat(v){
 if(v==null)return '#eeeeec';
 const a=Math.min(.68,Math.abs(v)/3);
 return 'rgb('+[250,248,243].map((b,i)=>Math.round(b+(v>0?[ -87,-182,-203]:[-207,-118,-128])[i]*a)).join(',')+')'
}
function neighborhoodView(){
 const {types,matrix,active:r,curve,zones}=S.R,q=S.query;
 const rows=matrix.map((row,i)=>`<tr><th>${dot(types[i])}${e(types[i])}</th>${row.map((t,j)=>`<td><button data-action="matrix" data-i="${i}" data-j="${j}" ${S.locked?'disabled':''} style="background:${heat(t.log2)}" class="${q.source===t.source&&q.target===t.target?'selected':''}" title="${e(t.source)} → ${e(t.target)} · ${n(t.edges)} observed / ${f(t.expected)} expected">${t.log2==null?'—':f(t.log2,2)}</button></td>`).join('')}</tr>`).join('');
 return `<div class="row between wraps pageTitle">${contextLabel(r)}${btn('bundle','Export interactions','download')}</div><section class="layout">
 <div class="panel pad">${titleBar('Neighborhood enrichment',tag('log₂'))}
 <p class="hint">Source types run down the rows. Columns are neighbors. ${S.locked?'The pair is fixed.':'Select a tile to analyze the pair across sections.'}</p>
 <div class="scroll matrix"><table><thead><tr><th>Source ↓</th>${types.map((t,i)=>`<th title="${e(t)}">${i+1}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
 <div class="matrixkey">${types.map((t,i)=>'<span>'+dot(t)+(i+1)+'. '+e(t)+'</span>').join('')}</div>
 <div class="row wraps"><small>Fewer contacts</small><i class="scale"></i><small>More contacts</small><small class="push">0 = expected count</small></div>
 <hr>${titleBar('Tissue compartments')}<p class="hint">Sources are assigned to their compartment. Targets can lie across its boundary.</p>
 ${table(['Compartment',S.spots?'Spots':'Cells','Sources','With contact','Fraction','Nearest'],zones.map(t=>[e(t.zone),n(t.n),n(t.nSource),n(t.contacted),pct(t.fraction),t.medianDistance==null?'—':um(t.medianDistance,5)]))}</div>
 <aside class="panel pad"><h2>Contact by distance</h2><p>${dot(q.source)}${e(q.source)} → ${dot(q.target)}${e(q.target)}</p>
 <div class="plot">${curveSvg(curve)}</div><p class="hint">The selected radius is ${um(q.radius)}. The vertical axis gives the fraction of source ${unitLabel()} with at least one neighbor.</p>
 ${table(['Pair statistic','Value'],[['Directed contacts',n(r.edges)],['Expected contacts',f(r.expected)],['Permutation p',pv(r.p)],['Adjusted q',pv(r.q)]])}
 <small>Label permutations keep positions and population counts fixed. Benjamini–Hochberg adjustment covers testable sections within this cohort.</small>
 ${btn('contrasts','Compare groups','arrow','tint after')}</aside></section>`
}
const keys=Object.keys(axes);
function levels(k,p=S.plan){
 const rows=S.discovery.filter(s=>keys.every(j=>j===k||j===p.axis||s[j]===p[j]));
 return unique(rows.map(r=>r[k]));
}
function fixPlan(p,changed){
 let rows=S.discovery;
 const fixed=keys.filter(k=>k!==p.axis).sort((a,b)=>a===changed?-1:b===changed?1:0);
 for(const key of fixed){
  if(!rows.some(r=>r[key]===p[key]))p[key]=rows[0][key];
  rows=rows.filter(r=>r[key]===p[key]);
 }
 const lv=unique(rows.map(r=>r[p.axis]));
 if(!lv.includes(p.a))p.a=lv[0];
 if(!lv.includes(p.b)||p.b===p.a){
  if(changed==='b')p.a=lv.find(t=>t!==p.b)||lv[0];
  else p.b=lv.find(t=>t!==p.a)||'';
 }
 if(!p.b&&lv.length>1)p.b=lv.find(t=>t!==p.a);
 return p;
}
function comparison(plan=S.plan){
 const rows=S.R.sections.map(r=>({...r,value:r[plan.metric]}));
 return NWContrast.compare(rows,plan)
}
function filters(){
 const p=S.plan,disabled=S.locked?'disabled':'',lv=levels(p.axis);
 return `<div class="plan">${select('axis','Compare by',Object.entries(axes),p.axis,disabled)}
 ${keys.filter(k=>k!==p.axis).map(k=>select(k,axes[k],unique(S.discovery.map(r=>r[k])),p[k],disabled)).join('')}
 ${select('a','Group A',lv,p.a,disabled)}
 ${select('b','Group B',lv.length<2?[['','No second level']]:lv,p.b,disabled)}
 ${select('metric','Outcome',Object.entries(metrics),p.metric,disabled)}
 ${select('design','Subjects',[['paired','Paired'],['independent','Independent']],p.paired?'paired':'independent',disabled)}</div>`
}
const interval=(r,metric)=>r?val(r[0],metric,true)+' to '+val(r[1],metric,true):'—';
function sizeLabel(c){return S.plan.paired?n(c.nPairs)+' pairs':n(c.nA)+' A · '+n(c.nB)+' B'}
function exclusion(c){
 const x=c.excluded;
 return e(c.usedSections)+' of '+n(c.sections)+' sections included. '+n(x.missing)+' missing measurements. '+(c.excludedShared?n(c.excludedShared)+' shared IDs removed. ':'')+(c.excludedUnusable?n(c.excludedUnusable)+' subjects without a usable measurement. ':'')+(S.plan.paired?n(x.onlyA)+' A-only and '+n(x.onlyB)+' B-only subjects excluded.':n(x.overlap)+' subjects present in both groups excluded.');
}
function sectionTable(){
 return `<details class="panel pad"><summary>Section ledger · ${n(S.R.sections.length)} section${S.R.sections.length===1?'':'s'}</summary><div class="row end">${btn('sections','Section CSV','download','plain')}</div>${table(['Section','Organ','Context','Time','Subject','Cohort','Contact','Distance (µm)','log₂','q'],S.R.sections.map((r,i)=>[btn('goto',e(r.section),'','plain','data-i="'+i+'"'),e(r.organ),e(r.context),e(r.time),S.inferred?'—':e(r.subject),r.cohort,pct(r.fraction),f(r.medianDistance),f(r.log2),pv(r.q)]),'ledger')}</details>`
}
function subjectDetail(c){
 if(!c.eligibility?.length)return '';
 const key=S.plan.metric,used=new Map(c.subjects.map(v=>[v.subject,v]));
 const lines=c.eligibility.map(r=>{
  const v=used.get(r.subject);
  return [e(r.subject),e(r.status),r.nA+' / '+r.totalA,r.nB+' / '+r.totalB,val(v?.a,key),val(v?.b,key),val(v?.delta,key,true)];
 });
 return `<details class="panel pad"><summary>${e(c.cohort)} subjects · ${n(used.size)} of ${n(lines.length)} included</summary><p>Section counts show usable / available for each level. Each included subject carries equal weight.</p>${table(['Subject','Eligibility','Sections A','Sections B','A','B','Change'],lines,'ledger')}</details>`
}
function contrastView(){
 const p=S.plan;
 if(S.inferred)return `<div class="panel pad blank"><h2>Section-level measurements</h2><p>Map a subject ID column to compare groups. This study has section IDs only.</p>${btn('import','Import with subject IDs','upload')}</div>${sectionTable()}`;
 const c=comparison().discovery;
 const plot=c.delta==null?'':chartSvg(c);
 const alternative=p.axis!=='organ'&&p.b?unique(S.discovery.filter(r=>r[p.axis==='time'?'context':'time']===p[p.axis==='time'?'context':'time']).map(s=>s.organ)).slice(0,12):[];
 const atlas=alternative.map(o=>{const a=comparison({...p,organ:o}).discovery;return [e(o),sizeLabel(a),val(a.delta,p.metric,true),interval(a.ci,p.metric)]});
 return `<div class="panel pad choose">${titleBar('Discovery contrast',tag('B − A'))}${filters()}</div>
 <div class="layout"><div class="panel pad">${titleBar(metrics[p.metric],tag(sizeLabel(c)))}
 ${plot?`<div class="plot">${plot}</div><small>One dot per subject and group. ${p.paired?'Lines join the same subject. ':''}Black bars show means. Replicate sections receive equal weight within each subject.</small>`:`<div class="blank">${ico('stat',38)}<h3>${!p.b?'A second level is needed':'No eligible comparison'}</h3><p>${!p.b?'Choose another axis or add sections with a second time point, tissue context or organ.':'Check the selected types and the subject design. Paired groups must share IDs. Independent groups use distinct IDs.'}</p>${!S.synthetic?btn('append','Add sections','add'):''}</div>`}</div>
 <aside class="panel pad">${kicker('Estimated difference') }<div class="effect">${val(c.delta,p.metric,true)}</div>
 <p>${e(p.b||'B')} minus ${e(p.a)}</p>
 ${table(['Subject analysis','Estimate'],[['95% interval',interval(c.ci,p.metric)],['Two-sided p',pv(c.p)],['Leave-one-out range',interval(c.loo,p.metric)]])}
 <small>${exclusion(c)}</small><small>${c.draws?n(c.draws)+' '+(c.method==='exact'?'exact':'sampled')+' allocations. ':''}Bootstrap intervals require five pairs or five subjects per group.</small>
 ${btn('replication','Check replication','arrow','after tint')}</aside></div>
 ${atlas.length>1?`<div class="panel pad below">${titleBar(p.axis==='context'?'Inflammatory parallels across organs':'Remodeling across organs')}<p class="hint">The same contrast is estimated separately within each organ. These are exploratory comparisons for up to twelve organs.</p>${table(['Organ','Subjects','B − A','95% interval'],atlas)}</div>`:''}
 ${subjectDetail(c)}${sectionTable()}`;
}
function replicationView(){
 if(S.inferred)return `<div class="panel pad blank"><h2>Section-level measurements</h2><p>Replication requires subject IDs in both cohorts. Import a study with subject IDs to compare independent cohorts.</p>${btn('import','Import with subject IDs','upload')}${S.synthetic?'':btn('append','Add discovery sections','add')}</div>${sectionTable()}`;
 const p=S.plan,q=S.query,cv=comparison(),a=cv.discovery,b=cv.validation,held=S.meta.sections.filter(r=>r.cohort==='Validation');
 const independent=!S.meta.overlap.length;
 const allowed=!S.inferred&&a.delta!=null;
 const planRows=[[S.spots?'Spot pair':'Cell pair',e(q.source)+' → '+e(q.target)],['Search radius',um(q.radius)],['Outcome',metrics[p.metric]],['Contrast',e(axes[p.axis])+' · '+e(p.b||'B')+' − '+e(p.a)],...keys.filter(k=>k!==p.axis).map(k=>[axes[k],e(p[k])]),['Design',p.paired?'Paired':'Independent'],['Random seed',q.seed]];
 let result=`<h2>${n(held.length)} validation sections</h2><p>${!held.length&&S.locked?'Plan fixed. Add an independently sampled cohort to evaluate it.':!held.length?'Add a separate cohort to apply the same analysis. You can fix the plan before importing validation measurements.':'Fix the selected pair, radius and subject comparison to view the held-out results. The same settings will be used in both cohorts.'}</p>`;
 if(S.locked&&held.length){
  const dir=a.delta==null||b.delta==null?'Insufficient matched data':!a.delta||!b.delta?'Zero difference in one or both cohorts':Math.sign(a.delta)===Math.sign(b.delta)?'Same direction':'Opposite directions';
  result=`<h2>${S.meta.matches?.length?'Check matching tissue maps':independent?dir:'Shared IDs removed · '+dir}</h2>${table(['Cohort','Subjects','B − A','95% interval','p'],[a,b].map(c=>[e(c.cohort),sizeLabel(c),val(c.delta,p.metric,true),interval(c.ci,p.metric),pv(c.p)]))}${b.delta==null?'<p>Check that validation labels, populations and levels match the fixed settings.</p>':'<div class="plot">'+chartSvg(b)+'</div>'}<small>Validation · ${exclusion(b)}</small>`;
 }
 return `<div class="layout validation"><div class="panel pad">${kicker('Cohort comparison')}${result}
 ${S.inferred?'<p class="warning">Subject IDs are required.</p>':!allowed?'<p class="warning">Choose an estimable discovery contrast before fixing the plan.</p>':''}
 ${!independent?'<p class="warning">'+n(S.meta.overlap.length)+' subject IDs occur in both cohorts. Their validation measurements are excluded from subject comparisons. Verify enrollment records before interpreting the remaining groups.</p>':''}
 ${S.synthetic?'<p class="warning">Simulated study. These data illustrate the software workflow.</p>':''}
 ${S.seen?'<p class="warning">Validation results were viewed before this plan was fixed. Treat this comparison as exploratory.</p>':''}
 <div class="row wraps">${S.locked?btn('unlock','Edit plan','swap'):btn('seal',held.length?'Fix plan & reveal':'Fix plan','lock','primary',allowed?'':'disabled')}${S.synthetic?'':btn('append','Add validation data','add')}${btn('contrasts','Review contrast','stat','plain')}</div>
 </div><aside class="panel pad">${titleBar('Analysis plan',tag(S.locked?'Fixed':'Editable'))}${table(['Setting','Value'],planRows)}${S.locked?'<small>Fixed '+e(S.lockedAt)+'</small>':''}
 <h3>Provenance</h3><small class="pre">${e(NWReport.visibleHistory(S.provenance,S.locked))}</small>
 <small>Distinct identifiers alone cannot establish independence. Confirm cohort origin, subject overlap, annotation and measurement protocol.</small></aside></div>${S.locked?subjectDetail(a)+subjectDetail(b):''}${sectionTable()}`
}

