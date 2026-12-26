onmessage=function(event){
  try {
    const {cells,options}=event?.data||{};
    if(!Array.isArray(cells)||!cells.length||cells.length>150000)
      throw new Error('Load between 1 and 150,000 annotated cells.');
    const groups=new Map([['Discovery',[]],['Validation',[]]]), owners=new Map();
    for(const cell of cells){
      if(!groups.has(cell?.cohort)) throw new Error('Every cell must belong to Discovery or Validation.');
      if(owners.has(cell.section)&&owners.get(cell.section)!==cell.cohort)
        throw new Error('A section ID appears in both cohorts. Assign unique section IDs.');
      groups.get(cell.cohort).push(cell);
      owners.set(cell.section,cell.cohort);
    }
    if(owners.size>5000) throw new Error('Analyze up to 5,000 sections per study.');
    if(!options || !owners.has(options.section)) throw new Error('Select a section in the visible cohort.');
    // Keep the user-facing discovery-first order. The engine isolates the
    // two cohorts and computes display data for the selected section alone.
    const ordered=groups.get('Discovery').concat(groups.get('Validation'));
    postMessage({result:NWEngine.analyze(ordered,options)});
  }catch(err){postMessage({error:String(err.message||err)})}
};
