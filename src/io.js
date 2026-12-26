const origins=['Local observational cohort','Independent clinical cohort','Experimental measurements','Public or secondary data','Other / unspecified'];
let staged=null,fileRequest=0;
const demoName='Brain & lung · teaching series';
const labelOrigin='Simulated tissue';
function download(filename,data,type){
 const a=document.createElement('a'),src=URL.createObjectURL(new Blob([data],{type}));
 a.href=src;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(src),60000)
}
function sampleHeader(){download('XinPing-template.csv',NWData.csv([],NWData.COLUMNS),'text/csv;charset=utf-8')}
function pickFile(mode){
 const inp=document.createElement('input');inp.type='file';inp.accept=mode==='restore'?'.json':'.txt,.csv,.tsv';
 inp.onchange=()=>{const file=inp.files?.[0];if(file)readFile(file,mode)};
 inp.click()
}
async function readFile(file,mode){
 const last=staged,context=S,ticket=++fileRequest,areaAtRead=area,dialogAtRead=modal.open?modal.firstElementChild:null;
 const current=()=>ticket===fileRequest&&context===S&&!worker&&last===staged&&areaAtRead===area&&(modal.open?modal.firstElementChild:null)===dialogAtRead;
 try{
 if(file.size>(mode==='restore'?NWData.STUDY_BYTES:60*1024*1024))throw Error(mode==='restore'?'The study exceeds the 150 MB import limit.':'The table exceeds the 60 MB import limit.');
 const text=await file.text();
 if(!current()||(mode!=='restore'&&(!modal.open||!$('#dataFile'))))return;
 if(mode==='restore')restore(JSON.parse(text.replace(/^\uFEFF/,'')));
 else mapping(NWData.parse(text),file.name.replace(/\.[^./]+$/,''),mode);
 }catch(err){if(current())warn(err instanceof SyntaxError?'Open a complete XinPing study JSON file.':err.message)}
}
function importDialog(mode){
 if(mode==='append'&&S.synthetic)throw Error('Start a study with your own measurements to add sections.');
 staged={mode};
 dialog(mode==='append'?'Add tissue sections':'Import spatial coordinates',`<p>One cell or capture spot per row, with X, Y and an annotation. Use pseudonymous identifiers. Selected files are processed in this browser.</p>
 <label class="drop" id="drop">${ico('upload',28)}<b>Choose or drop a CSV or TSV file</b><small>UTF-8 · up to 150,000 rows · 60 MB</small><input id="dataFile" type="file" accept=".csv,.tsv,.txt"></label>
 <div class="row between wraps">${btn('template','CSV header','download','plain')}${btn('guide','Input guide','book','plain')}</div>
 <details><summary>Paste a table</summary><textarea id="paste" rows="5" placeholder="Paste a header and the data rows from a spreadsheet"></textarea>${btn('paste','Map columns','arrow','after')}</details>`);
 $('#dataFile').onchange=ev=>{if(ev.target.files[0])readFile(ev.target.files[0],mode)};
 $('#drop').ondragover=ev=>ev.preventDefault();
 $('#drop').ondrop=ev=>{ev.preventDefault();if(ev.dataTransfer.files[0])readFile(ev.dataTransfer.files[0],mode)};
}
function mapping(tab,name,mode){
 const synthetic=NWData.originFlag(tab);
 const spots=NWData.readFlag(tab,'xinping_spots',mode==='append'&&S.spots);
 if(mode==='append'&&spots!==S.spots)throw Error('Keep single-cell and capture-spot data in separate studies.');
 if(mode==='append'&&synthetic)throw Error('Open simulated coordinates as a separate study.');
 NWData.readFlag(tab,'xinping_validation_seen');
 staged={mode,tab,name};
 const add=mode==='append',validation=add&&!S.inferred,defaults={id:'Generate IDs',section:'One section',subject:'Section only',zone:'Whole section',cohort:validation?'Validation':'Discovery'};
 const map=NWData.COLUMNS.map(k=>select('map_'+k,({id:'Observation ID',type:'Cell or spot label'}[k]||NWData.names[k])+(['x','y','type'].includes(k)?' *':''),[[-1,defaults[k]||(['x','y','type'].includes(k)?'Choose column':'Unspecified')],...(k==='cohort'&&validation&&!S.locked?[[-2,'Discovery']]:[]),...tab.headers.map((h,i)=>[i,h])],tab.map[k])).join('');
 const unit=NWData.suggestUnits(tab.headers[tab.map.x],tab.headers[tab.map.y]),inPixels=unit==='px';
 dialog('Map your columns',`<p><b>${n(tab.rows.length)} observations</b> · ${n(tab.headers.length)} columns. Check coordinate units and use one section ID per image.</p>
 <div class="fields two">${add?'':'<label>Study name<input id="name" maxlength="85" value="'+e(name.slice(0,85))+'"></label>'}${select('origin','Data provenance',synthetic?[labelOrigin]:origins,synthetic?labelOrigin:origins.at(-1))}
 ${select('units','Coordinate units',[['1','Micrometers'],['0.001','Nanometers'],['1000','Millimeters'],['px','Pixels · set scale']],unit)}${add?'':numberField('firstRadius','Initial radius (µm)',40,.001,1e7)}<label id="pxfield" ${inPixels?'':'hidden'}>Micrometers per pixel<input type="number" id="px" min="0.000001" step="any" required></label></div>
 <div class="row wraps">${add?tag(S.spots?'Capture spots':'Single cells'):checkField('spots','Spatial capture spots (e.g. Visium)',spots)}</div>
 <div class="fields three mapping">${map}</div>
 <p class="hint">Subject IDs are required for group comparisons. Without subject IDs use Discovery sections only. ${validation?'Omit the cohort column to add validation sections.':''}</p>
 <details><summary>Preview up to three discovery rows</summary><div id="preview"></div></details>
 <div class="row end">${btn('finish','Open tissue map','arrow','primary after')}</div>`);
 if(!add&&NWData.flagIndex(tab,'xinping_spots')>=0){
  $('#spots').disabled=true;
  $('#spots').parentElement.title='Observation unit supplied by this file.';
 }
 const preview=()=>{
  const cohort=+$('#map_cohort').value,rows=[];
  for(const row of tab.rows){
   if(cohort>=0?row[cohort].toLowerCase()==='discovery':!(cohort===-1&&validation))rows.push(row.map(e));
   if(rows.length===3)break;
  }
  $('#preview').innerHTML=rows.length?table(tab.headers.map(e),rows):'<p class="hint">No discovery rows to preview. Validation measurements stay hidden here.</p>';
 };
 $('#map_cohort').onchange=preview;
 preview();
 let explicit=false;
 const refresh=()=>{$('#pxfield').hidden=$('#units').value!=='px'};
 $('#units').onchange=()=>{explicit=true;refresh()};
 $('#map_x').onchange=$('#map_y').onchange=()=>{
  const u=NWData.suggestUnits(tab.headers[$('#map_x').value],tab.headers[$('#map_y').value]);
  if(!explicit&&u!=='mixed')$('#units').value=u;
  refresh()
 };
}
function finishImport(){
 const {mode,tab}=staged,add=mode==='append',map=Object.fromEntries(NWData.COLUMNS.map(k=>[k,+$('#map_'+k).value]));
 if(NWData.suggestUnits(tab.headers[map.x],tab.headers[map.y])==='mixed')throw Error('The X and Y headings use different units. Map both axes in the same units.');
 if($('#units').value==='px'&&!$('#px').reportValidity())throw Error('Enter a measured scale of at least 0.000001 µm per pixel.');
 const factor=$('#units').value==='px'?+$('#px').value:+$('#units').value;
 const used=new Set(add?S.meta.sections.map(s=>s.section):[]);
 let i=used.size+1;while(used.has('Section '+i))i++;
 const source=NWData.convert(tab,map,factor,{cohort:add&&!S.inferred&&map.cohort!==-2?'Validation':'Discovery',section:'Section '+i});
 const inf=map.subject<0,spots=add?S.spots:$('#spots').checked,seen=NWData.readFlag(tab,'xinping_validation_seen');
 if(!inf&&source.some(c=>NWData.placeholder(c.subject)))throw Error('A subject ID looks like a missing-value label. Supply unique, stable subject IDs or unmap Subject ID to work by section.');
 const desc=$('#origin').value+' · '+unique(source.map(c=>c.cohort)).join(' + ')+' · '+source.length+(spots?' spots · ':' cells · ')+factor+' µm/unit'+(inf?' · Section IDs only':'');
 if(add){
  if(S.inferred&&source.some(c=>c.cohort==='Validation'))throw Error('This study has no subject IDs. Choose Discovery to add visible sections, or start a new study with subject IDs for validation.');
  if(!inf&&S.inferred)throw Error('This study uses section IDs only. Unmap Subject ID for a section-only append, or import all sections together with subject IDs to compare subjects.');
  if(inf&&!S.inferred)throw Error('Map subject IDs to preserve subject-level comparisons for this study.');
  if(S.locked&&source.some(c=>c.cohort!=='Validation'))throw Error('A fixed plan accepts new validation sections only.');
  const names=new Set(S.meta.sections.map(s=>s.section));
  if(source.some(c=>names.has(c.section)))throw Error('Choose new section IDs. An imported section is already in this study.');
  const next=assemble(S.cells.concat(source),S.name,S.provenance+'\n'+desc,false,inf||S.inferred);
  const combined={...S,...next,spots,seen:seen||S.seen,tab:S.locked?'replication':'map',query:{...S.query},plan:{...S.plan},R:null};
  if(!S.locked)fixPlanFor(combined);
  combined.parallel=parallelConfig(combined,S.parallel);
  startAnalysis(combined,false);
 }else{
  const name=$('#name').value.trim();
  if(!name)throw Error('Enter a study name.');
  if(!$('#firstRadius').value||!$('#firstRadius').reportValidity())throw Error('Enter a positive initial radius in micrometers.');
  loadNew({...assemble(source,name,desc,NWData.originFlag(tab),inf),spots,seen},+$('#firstRadius').value);
 }
}
function assemble(cells,name,provenance,synthetic=false,inferred=false){
 const meta=NWData.check(cells),d=meta.sections.filter(s=>s.cohort==='Discovery');
 if(!d.length)throw Error('Start with at least one Discovery section. Add Validation as a separate cohort.');
 if(inferred&&meta.sections.length>d.length)throw Error('Validation requires subject IDs. Map subject IDs in every file, or import these sections as Discovery for section-level analysis.');
 if(!inferred&&meta.sections.some(c=>NWData.placeholder(c.subject)))throw Error('Replace missing subject labels with stable IDs or open the coordinates in section-only mode.');
 const types=unique(cells.filter(c=>c.cohort==='Discovery').map(c=>c.type));
 return {name,cells,provenance,synthetic,inferred,types,meta,discovery:d,spots:false}
}
function loadNew(info,radius=40){
 const {types,discovery}=info,first=discovery[0];
 const available=unique(info.cells.filter(c=>c.section===first.section).map(c=>c.type));
 const demo=info.synthetic&&available.includes('CD8 T cell')&&available.includes('Myeloid');
 const query={source:demo?'CD8 T cell':available[0],target:demo?'Myeloid':(available[1]||available[0]),section:first.section,radius,seed:4231,permutations:99,polygon:null};
 const plan={axis:'time',organ:first.organ,context:first.context,time:first.time,metric:'fraction',paired:true,seed:4231};
 // Favor a comparison with a second level at the actual starting stratum.
 const candidates=Object.keys(axes);
 plan.axis=candidates.find(k=>discovery.some(r=>r[k]!==first[k]&&candidates.every(j=>j===k||r[j]===first[j])))||
   candidates.find(k=>discovery.some(r=>r[k]!==first[k]))||'time';
 plan.paired=plan.axis==='time';
 plan.a=first[plan.axis];plan.b=unique(discovery.map(s=>s[plan.axis])).find(v=>v!==plan.a)||'';
 startAnalysis({...info,query,plan,locked:false,seen:!!info.seen,lockedAt:'',notes:'',tab:'map'},true);
}
function project(){
 const {name,cells,provenance,synthetic,inferred,query,plan,locked,seen,lockedAt,notes}=S;
 return {spots:!!S.spots,parallel:S.parallel,outlines:[...S.outlines.entries()],format:'XinPing',version,name,cells,provenance,synthetic,inferred,query,plan,locked,seen,lockedAt,notes}
}
function restore(o){
 const bad=()=>{throw Error('Invalid study file. Open an intact XinPing 1.0 study.')};
 if(!o||!['XinPing','NicheWeave'].includes(o.format)||!['1.0.0','1.0.1','1.0.2',version].includes(o.version)||(o.spots!==undefined&&typeof o.spots!=='boolean')||!o.query||!o.plan||typeof o.name!=='string'||!o.name.trim()||o.name.length>85||typeof o.provenance!=='string'||typeof o.notes!=='string'||o.notes.length>5000||typeof o.lockedAt!=='string'||![o.locked,o.seen,o.synthetic,o.inferred].every(v=>typeof v==='boolean'))bad();
 if(Object.hasOwn(o,'cellTable')){if(o.version!==version)bad();o.cells=NWData.unpackStudy(o)}
 if(!Array.isArray(o.cells)||o.cells.length>150000||o.cells.some(c=>!c||typeof c!=='object'))bad();
 if(o.version==='1.0.0'&&o.inferred&&o.cells.some(c=>c.cohort==='Validation')){
  if(!confirm('This older section-only study contains inaccessible validation sections. Open all sections as Discovery for descriptive analysis? The original file stays unchanged.'))return;
  o.cells.forEach(c=>c.cohort='Discovery');o.migrated=true;
  o.provenance+='\nImported 1.0.0 section-only study with validation sections reclassified as Discovery by request.';
 }
 if(o.parallel!==undefined){
  const p=o.parallel;
  if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['time','metric','paired','reference','tumor','inflammation'].includes(k))||
     ['time','reference','tumor','inflammation'].some(k=>Object.hasOwn(p,k)&&(typeof p[k]!=='string'||p[k].length>150))||
     (Object.hasOwn(p,'paired')&&typeof p.paired!=='boolean')||
     (Object.hasOwn(p,'metric')&&(typeof p.metric!=='string'||!Object.hasOwn(metrics,p.metric))))bad();
 }
 const base=assemble(o.cells.map(c=>Object.fromEntries(NWData.COLUMNS.map(k=>[k,c[k]]))),o.name,o.provenance,o.synthetic,o.inferred);
 const extract=(r,keys)=>Object.fromEntries(keys.map(k=>[k,r[k]]));
 const query=extract(o.query,['source','target','section','seed','radius','permutations','polygon']);
 const plan=extract(o.plan,['axis','organ','context','time','metric','a','b','paired','seed']);
 if(typeof plan.metric!=='string'||typeof plan.axis!=='string'||!Object.hasOwn(metrics,plan.metric)||!Object.hasOwn(axes,plan.axis)||typeof plan.paired!=='boolean'||!['a','b','time','context','organ'].every(k=>typeof plan[k]==='string'&&plan[k].length<=150)||plan.seed!==4231||query.seed!==4231||!base.types.includes(query.source)||!base.types.includes(query.target)||![0,99,499,999].includes(query.permutations))bad();
 if(!base.meta.sections.some(s=>s.section===query.section&&(o.locked||s.cohort==='Discovery')))bad();
 const outlines=new Map(),ids=new Set(base.meta.sections.map(r=>r.section));
 if(o.outlines!==undefined&&(!Array.isArray(o.outlines)||o.outlines.length>ids.size))bad();
 for(const entry of o.outlines||[]){
  if(!Array.isArray(entry)||entry.length!==2||!ids.has(entry[0])||!Array.isArray(entry[1])||entry[1].length>1000||!entry[1].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))bad();
  if(outlines.has(entry[0])||!NWEngine.validateOutline(entry[1]))bad();
  outlines.set(...entry);
 }
 if(query.polygon!==null&&!NWEngine.validateOutline(query.polygon))bad();
 if(JSON.stringify(outlines.get(query.section)??null)!==JSON.stringify(query.polygon))bad();
 if(o.locked&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(o.lockedAt)||!Number.isFinite(Date.parse(o.lockedAt))||new Date(o.lockedAt).toISOString()!==o.lockedAt||!plan.a||!plan.b||plan.a===plan.b||![plan.a,plan.b].every(level=>base.discovery.some(r=>r[plan.axis]===level&&keys.every(k=>k===plan.axis||r[k]===plan[k])))))bad();
 startAnalysis({...base,spots:!!o.spots,outlines,parallel:o.parallel||{},plan,query,locked:o.locked,seen:o.seen,lockedAt:o.lockedAt,notes:o.notes,tab:'map'},true,true,!o.migrated);
}
function studyMenu(){
 const visible=S.R.sections;
 dialog('Study',`<div class="studyHead"><b>${e(S.name)}</b>${S.synthetic?tag('Simulated'):''}</div><p>${n(visible.reduce((sum,r)=>sum+r.n,0))} ${unitLabel()} · ${n(visible.length)} visible sections · ${S.inferred?'Section-level analysis':n(unique(visible.map(c=>c.subject)).length)+' subjects'}</p>
 <div class="row wraps">${btn('save','Save study','save','primary')}${S.synthetic?'':btn('append','Add sections','add')}${btn('restore','Open study','open')}${btn('home','Start page','left')}</div>
 <p class="hint">The JSON file includes mapped coordinates, identifiers and analysis settings, including any held-out observations. Store it locally. No automatic saving.</p>
 <h3>Input history</h3><p class="hint pre">${e(NWReport.visibleHistory(S.provenance,S.locked))}</p>
 ${visibleCoincidence()?'<p>'+n(visibleCoincidence())+' additional observations share coordinates within their sections. Check segmentation and duplicates.</p>':''}
 <label>Study notes<textarea id="notes" maxlength="5000" rows="4" placeholder="Record the assay, annotation source, subject selection and tissue sampling method.">${e(S.notes)}</textarea></label>
 <div class="row between">${btn('guide','Field guide','book','plain')}${btn('close','Done','check')}</div>`);
 $('#notes').oninput=ev=>{S.notes=ev.target.value;dirty=true};
}
function exportsDialog(){
 dialog('Save & export',`<p>${e(S.name)} · ${e(S.query.section)} ${S.synthetic?tag('Simulated'):''}</p>
 <div class="choices">${[['save','Study file','Reopen the analysis, including all observations and plan settings.','JSON'],['bundle','Analysis package','Printable report, section tables, subject contrasts, settings and vector figures.','ZIP'],['report','Research report','Open offline and print or save as a PDF.','HTML'],['mapfile','Tissue map','Full active section with all labels, legend and region outline.','SVG'],['sections','Section results','Selected cell pair across visible sections.','CSV'],['annotated','Mapped coordinates','Visible coordinates in micrometers with section metadata.','CSV']].map(([act,t,desc,fmt])=>`<button data-action="${act}"><span>${ico('download')}</span><div><b>${t}</b><small>${desc}</small></div><span>${fmt}</span></button>`).join('')}</div>
 <p class="hint">The study file is the only export that includes unrevealed validation observations. Review pseudonymous identifiers before sharing.</p>`)
}
function exportFile(k){
 const name=S.name.replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,54)||'tissue';
 const out=(ext,data,mime)=>download('XinPing-'+name+ext,data,mime);
 if(k==='save'){out('.study.json',NWData.encodeStudy(project()),'application/json');dirty=false}
 if(k==='mapfile')out('-section.svg',mapSvg(),'image/svg+xml');
 if(k==='sections'){
  const data=S.R.sections.map(r=>({...r,subject:S.inferred?'':r.subject,source:S.query.source,target:S.query.target,radius_um:S.query.radius,simulated:S.synthetic,spots:!!S.spots}));
  out('-sections.csv',NWData.csv(data,Object.keys(data[0])),'text/csv')
 }
 if(k==='annotated')out('-coordinates.csv',NWData.mappedCsv(S.cells.filter(c=>S.locked||c.cohort==='Discovery'),S.inferred,S.synthetic,S.spots,S.seen||(S.locked&&S.meta.sections.some(r=>r.cohort==='Validation'))),'text/csv');
 if(k==='bundle'||k==='report'){
  const payload={...project(),version,R:S.R,comparison:S.inferred?null:comparison()};delete payload.cells;delete payload.outlines;
  if(k==='report')out('-report.html',NWReport.report(payload),'text/html;charset=UTF-8');
  else{
   const pictures={'tissue.svg':mapSvg(),'radius.svg':curveSvg(S.R.curve)};
   const pr=parallelData();
   if(pr.length){pictures['parallels.csv']=NWData.csv(pr,Object.keys(pr[0]));pictures['parallels.svg']=parallelPlot(pr)}
   const ids=new Set(S.R.sections.map(r=>r.section));
   const shapes=[...S.outlines].filter(([key])=>ids.has(key));
   if(shapes.length)pictures['outlines.json']=JSON.stringify({units:'µm',sections:shapes});
   if(payload.comparison)for(const key of S.locked?['discovery','validation']:['discovery']){
    const svg=chartSvg(payload.comparison[key]);if(svg)pictures[key+'.svg']=svg;
   }
   out('-results.zip',NWReport.bundle(payload,pictures),'application/zip');
  }
 }
 notify('Download prepared.')
}
