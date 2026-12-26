let S=null,worker=null,dirty=false,timer=null,area='home',taskN=0;
const modal=$('#modal');
function clearDialog(){
 if(modal.open||worker)return;
 staged=null;
 modal.replaceChildren();
}
modal.addEventListener('close',clearDialog);
function dialog(title,html){
 $('#status').hidden=true;
 modal.innerHTML=`<div class="modalHead">${titleBar(e(title),tool('close','Close','close'))}</div><div class="modalContent">${html}<p id="modalStatus" class="hint" role="status" hidden></p><p id="error" class="warning" role="alert" hidden></p></div>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
 if(!$('#dataFile')&&!$('#map_x'))staged=null;
}
function notify(t){
 const b=$(modal.open?'#modalStatus':'#status');b.textContent=t;b.hidden=false;clearTimeout(timer);timer=setTimeout(()=>b.hidden=true,4800);
}
function warn(t){
 if(modal.open){$('#error').textContent=t;$('#error').hidden=false;$('#error').scrollIntoView({block:'nearest'})}
 else notify(t);
}
function render(){
 observer?.disconnect();$('#tooltip').hidden=true;
 if(area==='home'){$('#app').innerHTML=home();return}
 const draw={map:mapView,pairs:neighborhoodView,parallels:parallelView,contrasts:contrastView,replication:replicationView}[S.tab];
 $('#app').innerHTML=`<div class="studio">${topbar()}<main>${draw()}</main><footer>${ico('lock',15)}${S.synthetic?'Simulated measurements':'Local study'}<span class="grow"></span>${e(S.query.source)} → ${e(S.query.target)} · ${um(S.query.radius)}</footer></div>`;
 if(S.tab==='map')bindMap();
}
function stop(){
 taskN++;worker?.terminate();worker=null;$('#busy').recover=null;$('#busy').hidden=true;$('#app').inert=false;$('#tooltip').hidden=true;
}
function startAnalysis(next,replace=false,reset=replace,restored=false){
 if(replace&&dirty&&S&&!confirm('Replace the current study? Unsaved work in this window will be lost.'))return;
 if(replace){
  if(!next.locked)fixPlanFor(next);
  next.parallel=parallelConfig(next,next.parallel);
  next.outlines=next.outlines||new Map();
  if(next.locked&&next.inferred)throw Error('A fixed comparison requires subject IDs.');
 }
 const importing=modal.open&&!!$('#map_x');
 $('#status').hidden=true;
 if(modal.open)modal.close();
 stop();
 const t=taskN;
 // A cancelled or failed analysis must leave the previous results and draft inputs intact.
 const recover=(message='')=>{
  stop();
  if(importing&&$('#map_x')&&!modal.open)modal.showModal();
  if(S&&$('#section'))$('#section').value=S.query.section;
  if(message)warn(message);
 };
 $('#busy').recover=recover;
 const show=next.locked?next.cells:next.cells.filter(c=>c.cohort==='Discovery');
 $('#progress').textContent='Mapping '+n(show.length)+' '+unitLabel(false,next)+'…';
 $('#busy').hidden=false;$('#app').inert=true;
 try{
  const u=URL.createObjectURL(new Blob([$('#worker').textContent],{type:'text/javascript'}));worker=new Worker(u);URL.revokeObjectURL(u);
  worker.onerror=ev=>{if(t===taskN){recover('Worker failed. Open the full HTML in Chrome or Edge. '+(ev.message||''))}};
  worker.onmessage=({data})=>{
   if(t!==taskN)return;
   if(data.error){recover(data.error);return}
   if(next.locked){
    const copies=next.meta.matches??(next.meta.matches=NWData.matchingMaps(next.cells));
    if(copies.length)data.result.warnings.push('Identical coordinates and labels across cohorts in '+copies.length+' field pair(s), including '+copies[0].join(' and ')+'. Check sample provenance before interpreting replication.');
   }
   if(replace&&next.locked){
    try{
     const check=NWContrast.compare(data.result.sections.map(r=>({...r,value:r[next.plan.metric]})),next.plan);
     if(check.discovery.delta==null)throw Error('This fixed study does not have an estimable discovery contrast. Check subject IDs, levels and the paired design.');
    }catch(err){recover(err.message);return}
   }
   stop();
   if(reset)resetMap();
   lasso=false;S={...next,R:data.result};area='work';dirty=!restored&&(!S.synthetic||S.locked||!replace);
   if(S.query.polygon?.length)S.outlines.set(S.query.section,S.query.polygon);
   else S.outlines.delete(S.query.section);
   const original=unique(S.cells.filter(c=>c.cohort==='Discovery').map(c=>c.type));
   S.types=S.locked?unique(original.concat(S.cells.filter(c=>c.cohort==='Validation').map(c=>c.type))):original;
   clearDialog();
   try{render()}catch(err){warn(err.message);console.error(err)}
  };
  worker.postMessage({cells:show,options:next.query});
 }catch(err){recover(err.message)}
}
function fixPlanFor(next){
 // Reconcile group choices using only discovery metadata.
 const orig=S;try{S=next;fixPlan(next.plan)}finally{S=orig}
}
function runQuery(patch){
 if(S.locked&&Object.keys(patch).some(k=>!['section','polygon'].includes(k)))throw Error('Edit the fixed plan to change this setting.');
 const q={...S.query,...patch};
 if(q.section!==S.query.section)q.polygon=S.outlines.get(q.section)||null;
 startAnalysis({...S,query:q},false,q.section!==S.query.section)
}
function unlock(){
 if(!confirm('Return to exploration? If validation results were visible, the next comparison will be labeled exploratory.'))return;
 const reset=S.R.active.cohort==='Validation';
 const query=reset?{...S.query,section:S.discovery[0].section,polygon:S.outlines.get(S.discovery[0].section)||null}:S.query;
 startAnalysis({...S,query,locked:false,seen:S.seen||S.meta.sections.some(x=>x.cohort==='Validation'),lockedAt:'',tab:'contrasts'},false,reset);
}
const viewKeys=['map','pairs','parallels','contrasts','replication'];
function pending(){
 if(!S||!$('#source')||modal.open||S.locked)return false;
 return $('#source').value!==S.query.source||$('#target').value!==S.query.target||Number($('#radius').value)!==S.query.radius||Number($('#perms').value)!==S.query.permutations;
}
function syncPending(){
 if(!$('#pending'))return;
 const edited=pending();
 $('#pending').hidden=!edited;
 $('[data-action="apply"]').classList.toggle('primary',edited);
}
function go(tab){
 if(modal.open)modal.close();
 area='work';S.tab=tab;render();window.scrollTo(0,0)
}
function eventClick(el){
 const k=el.dataset.action;
 if(k==='stop'){if(worker)$('#busy').recover();return}
 if(worker)return;
 if(k==='discard'){render();return}
 if(k!=='apply'&&k!=='swap'&&pending()){notify('Apply the new pair or discard the edits first.');return}
 if(k==='close'){fileRequest++;return modal.close()}
 if(k==='guide')return guide();
 if(k==='home'){fileRequest++;modal.close();area='home';render();return}
 if(k==='resume'){area='work';render();return}
 if(k==='demo')return loadNew(assemble(NWData.teaching(),demoName,labelOrigin,true));
 if(k==='template')return sampleHeader();
 if(k==='restore')return pickFile('restore');
 if(k==='import'||k==='append')return importDialog(k);
 if(k==='paste')return mapping(NWData.parse($('#paste').value),'Pasted study',staged.mode);
 if(k==='finish')return finishImport();
 if(!S)return;
 if(k==='study')return studyMenu();
 if(k==='exports')return exportsDialog();
 if(['bundle','report','save','sections','mapfile','annotated'].includes(k))return exportFile(k);
 if(viewKeys.includes(k))return go(k);
 if(k==='parallelcsv'){const a=parallelData();if(a.length)download('XinPing-parallels.csv',NWData.csv(a,Object.keys(a[0])),'text/csv');return}
 if(k==='apply'||k==='swap'){
  if(!$('#radius').reportValidity()||!$('#radius').value)throw Error('Enter a valid radius in µm.');
  const reverse=k==='swap';
  return runQuery({source:$(reverse?'#target':'#source').value,target:$(reverse?'#source':'#target').value,radius:Number($('#radius').value),permutations:Number($('#perms').value)});
 }
 if(k==='prev'||k==='next')return runQuery({section:S.R.sections[$('#section').selectedIndex+(k==='next'?1:-1)].section});
 if(k==='goto'){const section=S.R.sections[Number(el.dataset.i)].section;return startAnalysis({...S,tab:'map',query:{...S.query,section,polygon:S.outlines.get(section)||null}},false,true)}
 if(k==='matrix')return runQuery({source:S.R.types[+el.dataset.i],target:S.R.types[+el.dataset.j]});
 if(k==='seal'){
  if(S.inferred||comparison().discovery.delta==null)throw Error('Choose an estimable discovery contrast.');
  return startAnalysis({...S,locked:true,lockedAt:new Date().toISOString()})
 }
 if(k==='unlock')return unlock();
 if(k==='clearRegion')return runQuery({polygon:null});
 if(k==='deselect'){focusID=null;render();return}
 if(k==='lasso'){lasso=!lasso;render();return}
 if(k==='visible'){hiddenTypes.clear();pairOnly=false;render();return}
 if(k==='type'){
  const type=S.types[+el.dataset.i];if(hiddenTypes.has(type))hiddenTypes.delete(type);else hiddenTypes.add(type);
  if(focusID&&activeCells().find(c=>c.id===focusID)?.type===type)focusID=null;
  el.classList.toggle('muted',hiddenTypes.has(type));el.setAttribute('aria-pressed',String(!hiddenTypes.has(type)));$('#tissue').redraw();$('#inspection').innerHTML=inspect(activeCells().find(c=>c.id===focusID),activeCells());return
 }
 if(k==='zoomin'||k==='zoomout')return $('#tissue').zoom(k==='zoomin'?1.4:1/1.4);
 if(k==='fit'){canvasState=null;$('#tissue').redraw()}
}
document.addEventListener('click',ev=>{
 const el=ev.target.closest('[data-action]');if(!el||el.disabled)return;
 try{eventClick(el)}catch(err){warn(err.message)}
});
document.addEventListener('input',ev=>{if(['radius','source','target','perms'].includes(ev.target.id))syncPending()});
document.addEventListener('change',ev=>{
 const k=ev.target.id,v=ev.target.value;
 if(ev.target.tagName==='SELECT')ev.target.title=ev.target.selectedOptions[0]?.text||'';
 if(!S||modal.open||area!=='work'||worker)return;
 try{
  if(['source','target','perms','radius'].includes(k)){syncPending();return}
  if(pending()){
   if(k==='section')ev.target.value=S.query.section;
   else if(k==='design')ev.target.value=S.plan.paired?'paired':'independent';
   else if(k.startsWith('par_'))ev.target.value=k==='par_paired'?(S.parallel.paired?'paired':'independent'):S.parallel[k.slice(4)];
   else if(k in S.plan)ev.target.value=S.plan[k];
   else if(ev.target.type==='checkbox')ev.target.checked=!ev.target.checked;
   notify('Apply or discard edited settings first.');return
  }
  if(k.startsWith('par_')){
   const key=k.slice(4);
   S.parallel[key]=key==='paired'?v==='paired':v;
   if(key==='time')S.parallel=parallelConfig(S,S.parallel);
   dirty=true;render();return
  }
  if(k==='section')return runQuery({section:v});
  if(k==='links'){drawLinks=ev.target.checked;$('#tissue').redraw();return}
  if(k==='pairOnly'){pairOnly=ev.target.checked;focusID=null;render();return}
  if(['axis','a','b','design','metric',...keys].includes(k)&&!S.locked){
   let p={...S.plan};
   if(k==='design')p.paired=v==='paired';else p[k]=v;
   if(k==='a'&&v===S.plan.b)p.b=S.plan.a;
   if(k==='b'&&v===S.plan.a)p.a=S.plan.b;
   if(k==='axis'){
    // Keep the selected reference level when the old axis becomes a filter.
    p[S.plan.axis]=S.plan.a;
    p.paired=v==='time';p.a=p[v];p.b='';
   }
   S.plan=fixPlan(p,k);dirty=true;render()
  }
 }catch(err){warn(err.message)}
});
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&lasso&&!modal.open&&!worker&&!pending()){lasso=false;render()}
 if(ev.key==='Enter'&&ev.target.id==='radius')$('[data-action="apply"]').click()
 if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='s'){
  if(!S&&!worker&&!modal.open)return;
  ev.preventDefault();
  if(worker)return;
  if(modal.open&&staged){warn('Finish the import before saving the new study.');return}
  if(!S||area!=='work')return;
  if(pending())notify('Apply or discard edited settings before saving.');
  else try{exportFile('save')}catch(err){warn(err.message)}
 }
});
window.addEventListener('beforeunload',ev=>{if(dirty||pending()){ev.preventDefault();ev.returnValue=true}});
document.addEventListener('dragover',ev=>{if(ev.dataTransfer.types.includes('Files'))ev.preventDefault()});
document.addEventListener('drop',ev=>ev.preventDefault());
render();

