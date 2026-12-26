/* Local input contract. CSV fields are never evaluated as source code. */
(function(G){
'use strict';
const COLUMNS=['section','id','x','y','type','subject','organ','context','time','cohort','zone'];
const names={section:'Tissue section',id:'Cell ID',x:'X coordinate',y:'Y coordinate',type:'Cell type',subject:'Subject ID',organ:'Organ',context:'Tissue context',time:'Time point',cohort:'Cohort',zone:'Compartment'};
const aliases={section:'section sectionid image imageid slide slideid sample sampleid fov fovid fieldofview fieldid regionid tissueid roi',id:'id cell cellid objectid barcode objectnumber segmentationid',x:'x xum xpos xcoord xcoordinate xcentroid centroidx xcentroidum centroidxum locationcenterx centerx xposition positionx xlocation xglobalpx',y:'y yum ypos ycoord ycoordinate ycentroid centroidy ycentroidum centroidyum locationcentery centery yposition positiony ylocation yglobalpx',type:'type celltype label annotation cellclass phenotype cellphenotype class classification celltypename cluster subclass',subject:'subject subjectid patient patientid donor donorid participant caseid',organ:'organ tissue site tissuesite anatomicalsite',context:'context disease state diagnosis tissuetype condition tissuecontext',time:'time timepoint phase stage visit treatmenttimepoint',cohort:'cohort split role datasetrole set',zone:'zone niche compartment tissuecompartment region compartmentname'};
const LIMIT=150000;
const fieldNames=['fov','fovid','fieldofview','fieldid'];
const parentNames=['slide','slideid','sample','sampleid','image','imageid'];
for(const a of ['x','y']){
 for(const root of [a,'center'+a,'centroid'+a,a+'center',a+'centroid',a+'position',a+'coordinate',a+'global',a+'local','center'+a+'global','center'+a+'local']){
  for(const unit of ['','nm','um','mm','px','microns','nanometers','micrometers','millimeters'])aliases[a]+=' '+root+unit;
 }
 aliases[a]+=' '+[a+'px',a+'pixel',a+'pixels',a+'mm',a+'centroidpx',a+'centroidmm','centroid'+a+'px','centroid'+a+'mm','center'+a+'globalpx','center'+a+'localpx',a+'positionpx','pixel'+a].join(' ');
}
function coordinateUnits(header){
 const h=norm(header||'');
 if(/px$|pixel/.test(h))return 'px';
 if(/nm$|nanomet/.test(h))return '0.001';
 if(/mm$|millimet/.test(h))return '1000';
 if(/um$|micromet|microns?$/.test(h))return '1';
 return '';
}
function suggestUnits(x,y){
 const a=coordinateUnits(x),b=coordinateUnits(y);
 return a&&b&&a!==b?'mixed':a||b||'1';
}
function frame(h){
 const name=norm(h||'');
 return name.includes('local')?'local':name.includes('global')?'global':'';
}
// Accept the original project metadata on import without changing raw headings.
const flagName=h=>h.toLowerCase().replace(/^nicheweave_/,'xinping_');
function flagIndex(tab,key){const k=flagName(key);return tab.headers.findIndex(h=>flagName(h)===k)}
function readFlag(tab,key,missing=false){
 const i=flagIndex(tab,key);
 if(i<0)return missing;
 const values=new Set(tab.rows.map(r=>r[i].toLowerCase()));
 if(values.size!==1||!['true','false'].includes([...values][0]))fail('The column '+key+' must contain a single true or false value across the table.');
 return values.has('true')
}
function originFlag(tab){
 const index=flagIndex(tab,'xinping_simulated');
 if(index<0)return false;
 const values=new Set(tab.rows.map(row=>row[index].toLowerCase()));
 if(values.size!==1||!['true','false'].includes([...values][0]))fail('Keep simulated cells separate from measured tissue. Check the xinping_simulated field.');
 return values.has('true');
}
function mappedCsv(rows,inferred,synthetic,spots=false,seen=false){
 const fields=COLUMNS.filter(k=>!inferred||k!=='subject');
 const extra={xinping_escaped:true,xinping_spots:!!spots,xinping_validation_seen:!!seen};
 if(synthetic)extra.xinping_simulated=true;
 return csv(rows.map(r=>({...r,...extra})),fields.concat(Object.keys(extra)),true);
}
function placeholder(v){return /^(?:n\.?a\.?|n\/a|null|nan|none|unknown|not[ _-](?:available|reported|applicable)|missing|unspecified|<na>|-+|\?+)$/i.test(v)}
function fail(message){throw new Error(message)}
function norm(s){return s.trim().toLowerCase().replace(/[µμ]/g,'u').replace(/[^a-z0-9]/g,'')}
function parse(text){
 if(typeof text!=='string'||text.length>60*1024*1024)fail('Select a UTF-8 text file up to 60 MB.');
 text=text.replace(/^\uFEFF/,'').replace(/^(?:[ \t]*[\r\n])+/,'');
 if(/[\0\ufffd]/.test(text))fail('Save the table as UTF-8 CSV or tab-separated text.');
 let line=text.split(/[\r\n]/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
 const sep=['\t',',',';'].sort((a,b)=>line.split(b).length-line.split(a).length)[0];
 let rows=[],row=[],field='',inside=false,closed=false;
 function push(){row.push(field.trim());field='';closed=false;if(row.length>512)fail('The table exceeds 512 columns. Select the coordinate and annotation columns.')}
 for(let i=0;i<=text.length;i++){
  let c=text[i]??'\n';
  if(inside){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{inside=false;closed=true}}else field+=c;continue}
  if(c===sep){push();continue}
  if(c==='\r'||c==='\n'){
   if(c==='\r'&&text[i+1]==='\n')i++;
   push();if(row.some(x=>x!=='')){if(rows.length&&row.length!==rows[0].length)fail('Record '+(rows.length+1)+' has '+row.length+' fields. The header has '+rows[0].length+'.');rows.push(row)}
   row=[];if(rows.length>LIMIT+1)fail('Import up to 150,000 cells.');continue
  }
  if(closed){if(!/\s/.test(c))fail('Unexpected text after a closing quote in record '+(rows.length+1)+'.');continue}
  if(c==='"'&&!field.trim()){inside=true;field='';continue}field+=c;
 }
 if(inside)fail('A quoted field is incomplete.');
 if(rows.length<2||rows[0].length<3)fail('Add a header and at least one data row with X, Y and a cell type.');
 const headers=rows.shift(),map={};
 if(new Set(headers).size!==headers.length||headers.includes(''))fail('Use a unique, nonempty heading for every column.');
 const names=headers.map(norm),reserved=headers.map(flagName).filter(h=>h.startsWith('xinping_'));
 if(new Set(reserved).size!==reserved.length)fail('Use each XinPing metadata heading once, regardless of case.');
 // Blank optional columns in a downloaded template carry no data. A partially
 // populated column remains mapped so that missing identifiers are reported.
 const found=new Map();
 for(let i=0;i<names.length;i++)if(!found.has(names[i])&&rows.some(r=>r[i]!==''))found.set(names[i],i);
 for(const k of COLUMNS){
  const opts=aliases[k].split(' ');
  map[k]=opts.map(q=>found.get(q)).find(i=>i!==undefined)??-1;
  if(map[k]<0&&['x','y','type'].includes(k))map[k]=opts.map(q=>names.indexOf(q)).find(i=>i>=0)??-1;
 }
 if([map.x,map.y].some(i=>frame(headers[i])==='local')&&parentNames.includes(names[map.section])){
  map.section=fieldNames.map(q=>found.get(q)).find(i=>i!==undefined)??map.section;
 }
 const tab={headers,rows,map};
 // Mapped exports protect leading formula characters and literal apostrophes separately.
 if(readFlag(tab,'xinping_escaped')){
  for(const r of rows)for(let i=0;i<r.length;i++)if(/^'['=+@-]/.test(r[i]))r[i]=r[i].slice(1);
 }
 return tab;
}
function matchingMaps(cells){
 // Compare entire observed maps. A regular coordinate grid alone is not identifying.
 const fields=new Map(),discovery=new Map(),matches=[];
 for(const c of cells){
  if(!fields.has(c.section))fields.set(c.section,{cohort:c.cohort,points:[]});
  fields.get(c.section).points.push(c.x+'|'+c.y+'|'+c.type);
 }
 for(const [id,s] of fields)if(s.cohort==='Discovery'&&s.points.length>=20)discovery.set(s.points.sort().join('\n'),id);
 for(const [id,s] of fields)if(s.cohort==='Validation'&&s.points.length>=20){
  const ref=discovery.get(s.points.sort().join('\n'));
  if(ref)matches.push([ref,id])
 }
 return matches
}
function check(cells){
 if(!Array.isArray(cells)||!cells.length||cells.length>LIMIT)fail('Provide between 1 and 150,000 annotated cells.');
 const sections=new Map(),types=new Set(),positions=new Set(),ids=new Set(),subjects=new Map(),zones=new Set();
 let coincident=0,discoveryCoincident=0;
 for(let i=0;i<cells.length;i++){
  const c=cells[i],at='Record '+(i+2)+'. ';
  if(!c||typeof c!=='object')fail(at+'Missing cell record.');
  for(const k of COLUMNS){
   if(k==='x'||k==='y'){if(!Number.isFinite(c[k])||Math.abs(c[k])>1e9)fail(at+'Invalid '+names[k]+' in µm.');continue}
   if(typeof c[k]!=='string'||!c[k].trim()||c[k]!==c[k].trim()||c[k].length>150||/[\x00-\x1f\x7f]/.test(c[k]))fail(at+names[k]+' must be a label of 1–150 characters without line breaks.');
  }
  if(!['Discovery','Validation'].includes(c.cohort))fail(at+'Cohort must be Discovery or Validation.');
  const key=c.section+'\0'+c.id;
  if(ids.has(key))fail(at+'Repeated cell ID “'+c.id+'” in section “'+c.section+'”.');ids.add(key);
  const pos=c.section+'\0'+c.x+'\0'+c.y;if(positions.has(pos)){coincident++;if(c.cohort==='Discovery')discoveryCoincident++}positions.add(pos);
  const s=sections.get(c.section);
  if(s){for(const k of ['subject','organ','context','time','cohort'])if(s[k]!==c[k])fail(at+names[k]+' changes within section “'+c.section+'”. Use a unique section ID for each image.');s.n++}
  else sections.set(c.section,{section:c.section,subject:c.subject,organ:c.organ,context:c.context,time:c.time,cohort:c.cohort,n:1});
  types.add(c.type);zones.add(c.zone);
  if(!subjects.has(c.subject))subjects.set(c.subject,new Set());subjects.get(c.subject).add(c.cohort);
 }
 if(sections.size>5000||types.size>128||zones.size>1000)fail('Use up to 5,000 sections, 128 cell types and 1,000 compartment labels. Check column assignment.');
 return {sections:[...sections.values()],types:[...types],overlap:[...subjects].filter(s=>s[1].size>1).map(s=>s[0]),coincident,discoveryCoincident};
}
function convert(tab,map,factor=1,def={}){
 if(!Number.isFinite(factor)||factor<=0)fail('Enter a positive scale in µm per coordinate unit.');
 for(const k of ['x','y','type'])if(!(map[k]>=0))fail('Map both coordinates and the cell type.');
 for(const k of COLUMNS)if(map[k]!==undefined&&(!Number.isInteger(map[k])||map[k]>=tab.headers.length||map[k]<(k==='cohort'?-2:-1)))fail('Choose a valid column for '+names[k]+'.');
 const used=COLUMNS.map(k=>map[k]).filter(n=>n>=0);
 if(new Set(used).size!==used.length)fail('A source column is assigned more than once.');
 const hx=tab.headers[map.x],hy=tab.headers[map.y];
 if(suggestUnits(hx,hy)==='mixed')fail('The X and Y headings use different units. Map both axes in the same units.');
 const fx=frame(hx),fy=frame(hy);
 if(fx&&fy&&fx!==fy)fail('Use the same coordinate frame for X and Y. Local and global positions cannot be combined.');
 const local=fx==='local'||fy==='local',fields=local?tab.headers.map((h,i)=>fieldNames.includes(norm(h))?i:-1).filter(i=>i>=0&&tab.rows.some(r=>r[i]!=='')):[];
 const parents=fields.length?tab.headers.map((h,i)=>parentNames.includes(norm(h))?i:-1).filter(i=>i>=0):[];
 const frames=new Map();
 const calibrated=(G.NWCalibration||require('./calibration.js')).converter(factor);
 const cells=tab.rows.map((row,i)=>{
  const get=(k,f)=>map[k]>=0?row[map[k]]:(def[k]||f);
  const coord=k=>{const v=get(k,'');const invalid=()=>fail('Record '+(i+2)+'. Enter a finite number for '+names[k]+' using a decimal point.');if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v))invalid();const value=calibrated(v);if(value===0&&/[1-9]/.test(v.split(/[eE]/)[0]))invalid();return value};
  const section=get('section','Section 1'),role=get('cohort','Discovery');
  if(fields.length){
   const origin=JSON.stringify([...parents,...fields].map(j=>row[j]));
   if(fields.some(j=>!row[j])||(frames.has(section)&&frames.get(section)!==origin))fail('Record '+(i+2)+'. Local coordinates require a unique section ID for each field of view. Check the slide and field IDs.');
   frames.set(section,origin);
  }
  return {section,id:get('id','Cell '+(i+1)),x:coord('x'),y:coord('y'),type:get('type',''),subject:get('subject',section),organ:get('organ','Unspecified'),context:get('context','Unspecified'),time:get('time','Unspecified'),cohort:({discovery:'Discovery',validation:'Validation',holdout:'Validation',replication:'Validation'})[role.toLowerCase()]||role,zone:get('zone','Whole section')};
 });
 check(cells);return cells;
}
function csv(rows,fields,escapeQuotes=true){
 const line=a=>a.map(v=>{
  let s=v==null?'':String(v);
  if(typeof v==='string'&&(/^[\s]*[=+@\-\t\r]/.test(s)||(escapeQuotes&&s.startsWith("'"))))s="'"+s;
  return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 }).join(',');
 return '\ufeff'+[line(fields),...rows.map(r=>line(fields.map(k=>r[k])))].join('\r\n')+'\r\n'
}
// Long, repeated annotations across several imports can push a plain project
// beyond the JSON reader's size limit. Keep the default schema for ordinary
// studies. Only oversized projects store repeated labels by dictionary index.
const STUDY_BYTES=150*1024*1024;
function encodeStudy(project,limit=STUDY_BYTES){
 const fits=s=>s.length<=limit/3||(s.length<=limit&&new Blob([s]).size<=limit);
 let json=JSON.stringify(project);
 if(fits(json))return json;
 json=null;
 const {cells,...meta}=project,labels=[],index=new Map();
 const ref=v=>{if(!index.has(v)){index.set(v,labels.length);labels.push(v)}return index.get(v)};
 const records=cells.map(c=>COLUMNS.map(k=>['id','x','y'].includes(k)?c[k]:ref(c[k])));
 const compact=JSON.stringify({...meta,cellTable:{labels,records}});
 if(!fits(compact))fail('This study exceeds the 150 MB project limit even with shared labels. Shorten identifiers or simplify the saved outlines before saving.');
 return compact;
}
function unpackStudy(o){
 if(!Object.hasOwn(o,'cellTable'))return o.cells;
 const {labels,records}=o.cellTable||{};
 const invalid=()=>fail('Invalid project label table. Open an intact study file.');
 if(Object.hasOwn(o,'cells')||!Array.isArray(labels)||labels.length>LIMIT*8||labels.some(s=>typeof s!=='string'||s.length>150)||
    !Array.isArray(records)||records.length>LIMIT)invalid();
 return records.map(r=>{
  if(!Array.isArray(r)||r.length!==COLUMNS.length)invalid();
  const c={};
  for(let i=0;i<COLUMNS.length;i++){
   const k=COLUMNS[i],v=r[i];
   if(['id','x','y'].includes(k))c[k]=v;
   else{
    if(!Number.isInteger(v)||v<0||v>=labels.length)invalid();
    c[k]=labels[v];
   }
  }
  return c;
 });
}
function teaching(){
 let seed=78391;
 const u=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const z=()=>Math.sqrt(-2*Math.log(1-u()))*Math.cos(6.283185*u());
 const cells=[];
 for(const cohort of ['Discovery','Validation'])for(const organ of ['Brain','Lung']){
  const resident=organ==='Brain'?'Microglia':'Alveolar macrophage',normal=organ==='Brain'?'Glial cell':'Epithelial cell';
  for(let d=1;d<=(cohort==='Discovery'?6:5);d++){
   const family=cohort[0]+organ[0]+'0'+d;
   const adj=u()*.22-.11;
   for(const [context,time] of [['Tumor','Before'],['Tumor','After'],['Inflammation','Before'],['Reference','Before']]){
    const tumor=context==='Tumor',after=time==='After',subject=family+'-'+context[0],section=subject+'-'+time[0];
    const phi=u()*Math.PI*2, clouds=Array.from({length:14},(_,i)=>{let a=i*2.39996+phi,r=.2+.61*Math.sqrt(i/14);return [r*Math.cos(a),r*Math.sin(a)]});
    const n=430+Math.floor(u()*95);
    const disc=(x,y)=>Math.hypot(x-.05,y+.03)+.075*Math.cos(5*Math.atan2(y,x)+phi)+.07*Math.sin(8*x+4*y);
    function sample(){
     for(;;){const a=2*Math.PI*u(),r=Math.sqrt(u())*(.96+.048*Math.cos(5*a+phi)+.04*Math.sin(3*a));const x=Math.cos(a)*r,y=Math.sin(a)*r;
      if(organ==='Lung'&&clouds.slice(0,5).some(([a,b])=>Math.hypot(x-a,y-b)<.115))continue;return [x,y]}
    }
    const anchors=[];
    for(let i=0;i<n;i++){
     let [x,y]=sample(),m=disc(x,y),type;
     if(i<n*.107){type='Myeloid';const c=clouds[i%clouds.length];x=c[0]+.066*z();y=c[1]+.072*z();anchors.push([x,y])}
     else if(i<n*.266){
      type='CD8 T cell';
      const p=(tumor?(after?(organ==='Brain'?.74:.45):.15):(context==='Inflammation'?.5:.1))+adj;
      if(u()<p){let a=anchors[Math.floor(u()*anchors.length)];x=a[0]+z()*.061;y=a[1]+z()*.085}
     }else{
      const q=u();type=q<.16?resident:q<.24?'B cell':q<.32?'Endothelial':q<.47?'Stromal':tumor&&m<.68?'Malignant':normal;
     }
     m=disc(x,y);let zone=tumor?(m<.48?'Core':m<.71?'Margin':'Adjacent'):(m<.59?'Central':'Peripheral');
     cells.push({section,subject,organ,context,time,cohort,zone,id:'C'+String(i+1).padStart(4,'0'),x:Math.round((x*548+600)*10)/10,y:Math.round((y*349+395)*10)/10,type});
    }
   }
  }
 }
 return cells;
}
G.NWData={COLUMNS,STUDY_BYTES,encodeStudy,unpackStudy,names,check,parse,convert,csv,teaching,suggestUnits,originFlag,mappedCsv,flagIndex,readFlag,placeholder,matchingMaps};
if(typeof module==='object'&&module.exports)module.exports=G.NWData;
})(globalThis);

