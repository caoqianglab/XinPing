'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=v=>v==null?'—':Number(v).toLocaleString('en-US',{maximumFractionDigits:0});
const f=(v,d=2)=>{
 if(v==null||!Number.isFinite(Number(v)))return '—';
 const num=Number(v),s=num.toFixed(d);
 return num!==0&&Math.abs(Number(s)-num)>.01*Math.abs(num)?String(+num.toPrecision(3)):s;
};
const pct=x=>x==null?'—':f(100*x,1)+'%';
const pv=x=>x==null?'—':x<.001?'&lt;0.001':f(x,4);
const unique=arr=>[...new Set(arr)];
const version='1.0.3';
function unitLabel(one=false,study=S){return study?.spots?(one?'spot':'spots'):(one?'cell':'cells')}
function visibleCoincidence(){return S.locked?S.meta.coincident:S.meta.discoveryCoincident}
const mark=`<svg viewBox="0 0 48 48" fill="none" stroke="#472f24" stroke-width="1.45" width="42" height="42" aria-hidden="true">
<path fill="#e7d8c3" d="M4 20C5 5 24 3 32 12C41 20 34 40 19 41C8 41 3 31 4 20Z"/><path fill="#a0c1b9" fill-opacity=".76" d="M15 23C16 12 20 3 32 5C46 8 47 27 37 36C29 44 13 37 15 23Z"/><path d="M8 17C22 9 36 16 37 31M11 32C12 20 24 12 39 14M22 7C16 19 24 35 39 35M8 24C18 27 26 38 25 42"/><ellipse transform="rotate(34 25 24)" cx="25" cy="24" rx="6" ry="8" fill="#f7f7f5"/><circle cx="25" cy="24" r="2.6" fill="#ac613e"/><circle cx="11" cy="17" r="2.6" fill="#f7f7f5"/><circle cx="37" cy="32" r="2.8" fill="#f7f7f5"/></svg>`;
const symbols={
 upload:'M12 16V3m-5 5 5-5 5 5 M4 14v6h16v-6',arrow:'M3 12h17m-6-6 6 6-6 6',
 open:'M2 19V5h8l3 3h8v3M2 19l4-8h16l-4 9H2z',
 book:'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',save:'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6',
 close:'M5 5l14 14M19 5 5 19', add:'M5 12h14M12 5v14',minus:'M5 12h14',
 download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
 pan:'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3m-10 6 3 3 3-3',
 lasso:'M5 15C-5 5 14 0 20 8c6 9-11 13-15 7m3-3a3 3 0 1 0 .1 0M9 17q-1 6 5 4',
 fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
 check:'M3 12l6 6L21 5', left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
 swap:'M3 8h18l-4-4M21 16H3l4 4',stat:'M4 3v17h17M9 16v-5M14 16V7M19 16V4',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 map:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M9 4q-5 7 4 9t2 8M5 16q8-3 15-9',
 cohort:'M12 21a9 9 0 1 1 9-9M14 17l3 3 5-7M12 7v6l2 1',
 print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6z',
 info:'M12 22a10 10 0 1 1 .1 0M12 10v7M12 6v1',
 link:'M5 15a3 3 0 1 0 .1 0M18 4a3 3 0 1 0 .1 0M8 16l8-7'
};
function ico(key,size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="${symbols[key]||''}"/></svg>`}
function btn(action,label,ic='',cls='',attr=''){return `<button type="button" class="${cls}" data-action="${action}" ${attr}>${ic?ico(ic):''}${label}</button>`}
function tool(action,title,ic,cls='',attr=''){return btn(action,'',ic,'tool '+cls,'title="'+e(title)+'" aria-label="'+e(title)+'" '+attr)}
function opts(list,selected){return list.map(v=>{const [id,text]=Array.isArray(v)?v:[v,v];return `<option value="${e(id)}" ${String(id)===String(selected)?'selected':''}>${e(text)}</option>`}).join('')}
function select(id,label,values,chosen,extra=''){return `<label>${e(label)}<select id="${id}" ${extra} title="${e(chosen)}">${opts(values,chosen)}</select></label>`}
function numberField(id,label,value,min,max,step='any',extra=''){return `<label>${e(label)}<input type="number" id="${id}" value="${e(value)}" min="${min}" max="${max}" step="${step}" ${extra}></label>`}
function checkField(id,label,checked){return `<label class="check"><input type="checkbox" id="${id}" ${checked?'checked':''}>${label}</label>`}
function stat(label,value,note){return `<div class="stat"><span>${label}</span><strong>${value}</strong>${note?'<small>'+note+'</small>':''}</div>`}
function table(labels,rows,cls=''){return `<div class="scroll ${cls}"><table><thead><tr>${labels.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`}
function kicker(t){return '<div class="kicker">'+t+'</div>'}
function tag(t,cl=''){return '<span class="tag '+cl+'">'+t+'</span>'}
const axes={time:'Time point',context:'Tissue context',organ:'Organ'};
const metrics={fraction:'Contact fraction',medianDistance:'Nearest target distance',log2:'Contact enrichment'};
function val(v,key,delta=false){
 if(v==null)return '—';
 const sign=delta&&v>0?'+':'';
 return sign+(key==='fraction'?f(v*100,1)+(delta?' pp':'%'):key==='medianDistance'?f(v,1)+' µm':f(v));
}
const swatches=['#256e70','#b05236','#d39639','#796395','#4382a6','#6c8145','#be7584','#8b6145','#237f93','#585663','#907a22','#b54b69'];
function color(type){
 const i=S.types.indexOf(type);
 return swatches[i]||'hsl('+Math.round(137.508*(i+1)%360)+',43%,41%)';
}
const dot=type=>`<i class="dot" style="background:${color(type)}"></i>`;
const titleBar=(t,extra='')=>`<div class="row between"><h2>${t}</h2>${extra}</div>`;
const brand=()=>`<button class="brand" data-action="home" title="Start page">${mark}XinPing</button>`;
function home(){
 return `<div class="home"><header>${brand()}<div class="wordmark">Spatial immunology</div><div class="grow"></div>${S?btn('resume','Resume study','arrow','primary'):btn('restore','Open study','open','plain')}${btn('guide','Field guide','book','plain')}</header>
 <main class="landing"><div class="intro">${kicker('Tissue analysis &nbsp; / &nbsp; Local workspace')}
 <h1>Immune niches<br><em>in tissue</em></h1>
 <p>Map the cells around an immune population. Follow how their neighborhoods change across organs, inflammation and treatment.</p>
 <div class="row wraps big">${btn('import','Import data','upload','primary')}${btn('demo','Explore example','arrow','after')}</div>
 <div class="format">CSV or TSV &nbsp; · &nbsp; Cell or spot coordinates<br>The example uses simulated tissue.</div>
 </div><div class="plate" role="img" aria-label="Anatomical illustration of brain and lung with an enlarged cellular neighborhood">${$('#plate').innerHTML}</div></main>
 <div class="strip">${[['map','Tissue map','Inspect cells and draw regions.'],['grid','Neighborhoods','Measure proximity by cell type.'],['stat','Contrasts','Compare subjects across settings.'],['cohort','Replication','Apply a fixed plan to a second cohort.']].map(([ic,k,t])=>`<div>${ico(ic,25)}<div><strong>${k}</strong><small>${t}</small></div></div>`).join('')}</div>
 <footer>${ico('lock',15)} Files stay on this device.<span class="grow"></span> XinPing &nbsp; ${version}</footer></div>`;
}
function guide(){
 dialog('Field guide',`<article class="guide">
 <h3>Read an annotated section</h3><p>Import UTF-8 CSV or TSV. Map both coordinates and one label per row. Empty optional columns are skipped. Verify nanometers, micrometers, millimeters or the measured pixel scale. Local coordinates need a unique section for each field of view. Select Spatial capture spots when a measurement represents a multicellular site. Keep these measurements separate from single-cell coordinates. Select a common spatial scale. Y increases downward as in an image. Each section has a separate coordinate system and needs a unique name.</p>
 ${btn('template','Download CSV header','download')}<p>Assign pseudonymous subject IDs, organ, context, time point, cohort and compartment where available. The optional <i>zone</i> column may vary by cell. Use consistent cell labels and units across groups. Omit identifying information.</p>
 <h3>Explore the map</h3><p>Drag to pan, scroll to zoom or click a cell to see its neighbors. Select the lasso, draw around an area and release to calculate a regional summary. Both endpoints must lie in the drawing. Hiding a color affects only the display.</p>
 <h3>Choose a directed pair</h3><p>Contact is the fraction of source cells with at least one distinct target within the chosen radius. Proximity describes a spatial pattern. Biological signaling requires separate evidence. Nearest distance is the median over sources, with no radius cutoff. Missing populations produce an unavailable result (—).</p>
 <p>Enrichment compares directed edges with random label assignment at the same positions, using log₂[(observed + 0.5)/(expected + 0.5)]. The two-sided permutation p value has a plus-one adjustment. The q value corrects across eligible sections within each cohort. Matrix colors and radius profiles are descriptive. A density gradient or tissue boundary can also shape enrichment.</p>
 <h3>Compare tissue contexts</h3><p>In Parallels, select three contexts at a common time point. Each organ has its own reference. View tumor and inflammatory shifts together. Matching uses complete triples. Independent groups omit shared subject IDs within each organ.</p><h3>Estimate a contrast</h3><p>Change one axis at a time. Compare visits within subjects, contexts in the same organ, or organs at a common time point. Other axes are held fixed. Sections are averaged within each subject and level. The contrast is B minus A. Paired mode uses complete subjects. Independent mode omits IDs shared by A and B. Changes in contact fraction use percentage points (pp).</p>
 <h3>Check replication</h3><p>Use Discovery and Validation as cohort labels. Fix the comparison to display the second cohort. The same pair, distance, metric and grouping rules apply to both sets. Use the same identifier for a person across files. Subjects recorded anywhere in Discovery are excluded from Validation contrasts. Review the subject table for each inclusion decision. The investigator documents cohort provenance. A simulated or public comparison cannot establish independent clinical validation.</p>
 <p>Save a study file to resume later. It includes all mapped points and working choices. There is no autosave or network service.</p></article>`);
}

