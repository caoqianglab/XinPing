/* XinPing | Static HTML and portable study tables. Offline and dependency-free. */
(function (root) {
  'use strict';

  const metrics = { fraction: 'Contact fraction', log2: 'Contact enrichment', medianDistance: 'Median nearest-target distance' };
  const axes = { time: 'Time point', organ: 'Organ', context: 'Tissue context' };
  const encoder = new TextEncoder();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, x =>
    ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[x]);
  const finite = Number.isFinite;
  const fmt = (v, places = 2) => {
    if (!finite(v)) return '—';
    if (v === 0) return '0';
    if (Math.abs(v) < 10 ** -places || Math.abs(v) >= 1e13) return v.toExponential(3);
    if (Math.abs(Number(v.toFixed(places))-v)>0.01*Math.abs(v)) return String(+v.toPrecision(3));
    return v.toLocaleString('en-US', { maximumFractionDigits: places });
  };
  const spatial = v => finite(v) ? String(v) : '—';
  const metricUnit = key => ({fraction:'proportion', medianDistance:'µm', log2:'log2 enrichment'})[key];
  const compact = v => Math.abs(v) >= 1e4 ? v.toExponential(2) : fmt(v);
  const prob = v => finite(v) && v < 0.001 ? '<0.001' : fmt(v, 4);
  const unit = (key, contrast) => key === 'fraction' ? (contrast ? ' pp' : '%') : key === 'medianDistance' ? ' µm' : '';
  const scaled = (v, key) => key === 'fraction' ? v * 100 : v;
  function measure(v, key = 'fraction', contrast = false, chart = false) {
    if (!finite(v)) return '—';
    const x = scaled(v, key);
    return (contrast && v > 0 ? '+' : '') + (chart ? compact(x) : fmt(x, key === 'fraction' ? 1 : 2)) + unit(key, contrast);
  }
  function range(bounds, key) {
    return bounds ? bounds.map(v => measure(v, key, true)).join(' to ') : '—';
  }
  // Hide import counts for unseen cohorts, including a mixed input file.
  function visibleHistory(history,locked) {
    if (locked) return history;
    return history.split(/\r\n?|\n/).flatMap(line=>{
      const fields=line.split(' · ');
      if (fields[1] === 'Validation') return [];
      if (['Discovery + Validation','Validation + Discovery'].includes(fields[1])) {
        fields[1]='Discovery';
        fields[2]='subset of a joint import';
      }
      return [fields.join(' · ')];
    }).join('\n');
  }
  function snapshot(z) {
    const { query, plan, R } = z;
    const locked = !!z.locked;
    const sections = R.sections.filter(s => s.cohort === 'Discovery' || (locked && s.cohort === 'Validation'));
    const active = sections.find(r => r.section === query.section);
    const details = !!(active && active.section === R.active?.section && active.cohort === R.active.cohort);
    const roi = details && R.roi && R.roi.section === active.section && R.roi.cohort === active.cohort ? R.roi : null;
    const polygon = roi && Array.isArray(query.polygon) ? query.polygon : [];
    // Rebuild the ledger from exactly the visible section rows. Never export
    // cached subjects from an earlier cohort reveal or a different contrast.
    const comparison = z.inferred || !z.comparison ? null : root.NWContrast.compare(
      sections.map(r=>({...r,value:r[plan.metric] ?? null})),plan
    );
    const hasValidation = locked && sections.some(r=>r.cohort==='Validation');
    const complete = !!plan.a?.trim() && !!plan.b?.trim() && plan.a!==plan.b;
    const cohorts = comparison && complete ?
      [comparison.discovery, hasValidation && comparison.validation].filter(Boolean) : [];
    const pp = z.parallel;
    const parallel = pp ? {
      time:pp.time, metric:pp.metric, paired:!!pp.paired, reference:pp.reference,
      tumor:pp.tumor, inflammation:pp.inflammation, cohort:'Discovery', unit:metricUnit(pp.metric)
    } : null;
    const contexts = parallel && !z.inferred && root.NWParallels?.evaluate
      ? root.NWParallels.evaluate(sections,parallel) : [];
    const settings = {
      software: 'XinPing', version: z.version, name: z.name, synthetic: !!z.synthetic, inferred: !!z.inferred, spots:z.spots===true,
      locked, seen: !!z.seen, lockedAt: locked ? z.lockedAt || null : null, notes: z.notes || '',
      provenance: visibleHistory(z.provenance || '',locked),
      query: { section: active?.section ?? null, source: query.source, target: query.target, radius: query.radius,
        seed: query.seed, permutations: query.permutations, polygon },
      plan: { axis: plan.axis, a: plan.a, b: plan.b, organ: plan.organ, context: plan.context, time: plan.time,
        paired: plan.paired, seed: plan.seed, metric: plan.metric },
      parallel,
      units: { radius: 'µm', polygon: 'µm', fraction: '0 to 1', medianDistance: 'µm', log2: 'log2 enrichment',
        contrast:metricUnit(plan.metric), fractionDifference:'proportion in tables, percentage points in the report' },
      methods:{ multipleTesting:'Benjamini-Hochberg within cohort for tested whole sections of the selected pair',
        weighting:'Average available whole sections within subject and level, then weight subjects equally',
        membership:'Remove subjects previously recorded in discovery from second-cohort comparisons across all strata',
        smoothing:0.5, bootstrapReplicates:2000, bootstrapMinimum:5, exactLimit:32768, monteCarloDraws:4999 },
      comparisonScope: !locked ? 'Discovery view' : !hasValidation ? 'Awaiting second cohort' :
        z.seen ? 'Post-reveal exploration' : comparison?.overlap?.length ? 'Shared IDs removed' :
        comparison?.validation?.delta == null ? 'No eligible second contrast' : 'Separate subject IDs',
      visibleSections: sections.length, labelsSharedAcrossCohorts: hasValidation ? comparison?.overlap?.length ?? null : null,
      linksTruncated: !!(details && R.linksTruncated), warnings: (R.warnings || []).filter(w=>
        hasValidation || (!/validation|^Identical coordinates and labels across cohorts/i.test(w) &&
          (R.sections.length===sections.length || /^Discovery · /.test(w))))
    };
    return { active, roi, cohorts, sections, settings, contexts, hasValidation, complete, zones: details ? R.zones || [] : [],
      curve: details ? R.curve || [] : [], matrix: details ? R.matrix || [] : [], links: details ? R.links || [] : [], details };
  }

  const styles = `
  @page{size:A4;margin:16mm 15mm}
  *{box-sizing:border-box}
  body{margin:0 auto;max-width:920px;background:#fff;color:#000;font-family:"Times New Roman",Times,serif;font-size:16px;line-height:1.42;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
  main{padding:32px 44px}header,footer,.kicker,.metrics{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
  header{border-bottom:2px solid #704a31;padding-bottom:10px}
  header b{font-size:23px;letter-spacing:.01em}header span,.kicker,.cap{font-size:12px;letter-spacing:.11em;text-transform:uppercase}
  .kicker{margin:16px 0 2px}.cap{letter-spacing:.06em}h1,h2,h3,p{margin:0}
  h1{font-size:36px;font-weight:normal;line-height:1.12;margin:5px 0 12px}
  h2{font-size:21px;border-top:1px solid #947861;padding-top:8px;margin:24px 0 6px;line-height:1.2}
  h3{font-size:17px;margin:12px 0 4px}h1,h2,h3,.kicker{break-after:avoid}
  h2 i{font-weight:normal;padding-right:12px}p{margin:6px 0 9px;orphans:3;widows:3}
  .lead{font-size:19px;line-height:1.33}.notice{border-left:3px solid #947861;padding:4px 12px;margin:10px 0}
  .metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));margin:12px 0;gap:0;align-items:stretch}
  .metrics div{padding:0 12px;border-left:1px solid #b39a84;text-align:center}
  .metrics div:first-child{border-left:0}.metrics b{display:block;font-size:26px;font-weight:normal;line-height:1.2}
  .fine,footer{font-size:14px;line-height:1.35}.notes{white-space:pre-wrap}
  table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:14px;line-height:1.28;margin:9px 0 12px}
  thead{display:table-header-group}th,td{padding:5px 4px;text-align:right;vertical-align:top}
  th:first-child,td:first-child{text-align:left;width:21%}th{border-top:1px solid #704a31;border-bottom:1px solid #947861}
  td{border-bottom:1px solid #e4dacf}tr:last-child td{border-bottom:1px solid #704a31}
  .panel,figure,tr,.metrics,.notice{break-inside:avoid}
  figure{margin:8px 0 10px}svg{display:block;width:100%;height:auto}svg text{font-family:"Times New Roman",Times,serif;fill:#000}
  figcaption{font-size:14px;text-align:center}footer{margin-top:22px;padding-top:10px;border-top:1px solid #704a31}
  @media screen and (max-width:620px){main{padding:16px}h1{font-size:30px}.metrics b{font-size:19px}table{font-size:12px}.metrics div,th,td{padding:4px}.metrics div{font-size:13px}}
  @media print{body{max-width:none;font-size:11pt}main{padding:0}h1{font-size:24pt}h2{font-size:15pt;margin-top:14pt}p{margin:4pt 0 6pt}table,.fine,figcaption,footer{font-size:9.5pt}.lead{font-size:13pt}.metrics b{font-size:18pt}th,td{padding:3pt}figure svg{max-height:34mm}}
  `;

  function table(head, rows) {
    return '<table><thead><tr>' + head.map(h => '<th scope="col">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(v => '<td>' + esc(v) + '</td>').join('') +
      '</tr>').join('') + '</tbody></table>';
  }

  function intervalChart(cohorts, key) {
    const rows = cohorts.filter(r => finite(r.delta));
    if (!rows.length) return '';
    const limit = Math.max(...rows.flatMap(c => [c.delta, ...(c.ci || [])]).map(v => Math.abs(scaled(v, key)))) ||
      (key === 'fraction' ? 10 : 1);
    const x = v => 413 + scaled(v, key) / limit * 218;
    const h = rows.length * 39 + 45;
    const axis = h - 28;
    let marks = `<path d="M175 ${axis} H651" stroke="#947861"/><path d="M413 5 V${axis}" stroke="#947861" stroke-dasharray="4 3"/>`;
    for (const t of [-1, -.5, 0, .5, 1]) {
      const xx = 413 + 218 * t;
      marks += `<path d="M${xx} ${axis}v5" stroke="#947861"/><text x="${xx}" y="${axis + 21}" text-anchor="middle" font-size="14">${compact(limit*t)}</text>`;
    }
    rows.forEach((row, i) => {
      const y = 24 + i * 39, color = row.cohort === 'Discovery' ? '#246866' : '#904d33';
      marks += `<text x="2" y="${y+5}" font-size="16">${esc(row.cohort)}</text>`;
      if (row.ci) {
        const [l, r] = row.ci.map(x);
        marks += `<path d="M${l} ${y}H${r} M${l} ${y-6}v12 M${r} ${y-6}v12" fill="none" stroke="${color}" stroke-width="2"/>`;
      }
      marks += `<circle cx="${x(row.delta)}" cy="${y}" r="5" fill="${color}" stroke="white"/>
        <text x="764" y="${y+5}" text-anchor="end" font-size="15">${esc(measure(row.delta,key,true,true))}</text>`;
    });
    return `<figure><svg viewBox="0 0 768 ${h}" role="img" aria-label="Differences between B and A by cohort">${marks}</svg>
      <figcaption>Difference B − A${key === 'fraction' ? ' in percentage points (pp)' : key === 'medianDistance' ? ' in µm' : ' in log₂ enrichment'}. Bars show 95% subject bootstrap intervals where available.</figcaption></figure>`;
  }

  function render(s) {
    const { active: row, roi, settings: t, cohorts, sections, curve, zones } = s;
    const { query: q, plan } = t;
    const name = t.name || 'Untitled study';
    const warning = text => `<p class="notice">${esc(text)}</p>`;
    const value = v => measure(v, plan.metric);
    const observations = n => (t.spots?'spot':'cell') + (n===1?'':'s');
    const caveats = [];
    if (t.synthetic) caveats.push('Simulated tissue for exploration. These figures describe generated records.');
    if (t.spots) caveats.push('The unit of observation is a spatial capture spot. Each spot may contain several cells. Contact denotes proximity between spot centroids.');
    if (t.inferred) caveats.push('No subject IDs were supplied. Measurements are reported by section.');
    if (t.seen) caveats.push('The held-out set was viewed before the current plan. Interpret this comparison as exploratory.');
    if (t.labelsSharedAcrossCohorts > 0) caveats.push(`The cohorts share ${t.labelsSharedAcrossCohorts} subject ID(s) across the study. Subjects with these IDs are excluded from the validation contrast. All original section rows remain available. Review the cohort assignments before interpreting independence.`);
    caveats.push(...t.warnings);
    const parts = [`<!doctype html><html lang="en"><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none'">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)} · XinPing</title><style>${styles}</style></head>
      <body><main><header><b>XinPing</b><span>Spatial immunology &nbsp; / &nbsp; Study report</span></header>
      <div class="kicker"><span>${t.synthetic ? 'Simulated study' : 'Local study'}</span><span>${t.locked ? t.seen ? 'Exploratory comparison' : 'Fixed comparison' : 'Discovery view'} · ${fmt(sections.length)} ${sections.length===1?'section':'sections'}</span></div>
      <h1>${esc(name)}</h1><p class="lead">${esc(q.source)} &rarr; ${esc(q.target)} &nbsp; · &nbsp; ${spatial(q.radius)} µm radius</p>${caveats.map(warning).join('')}`];
    if (row) {
      const prose = finite(row.fraction)
        ? `${fmt(row.contacted)} of ${fmt(row.nSource)} source ${observations(row.nSource)} had a distinct target within ${spatial(q.radius)} µm. The section contained ${fmt(row.nTarget)} target ${observations(row.nTarget)}.`
        : 'This section has no eligible source–target pair. Distance and contact fraction are undefined.';
      parts.push(`<h2><i>01</i> Spatial neighborhood</h2>
        <p>${[row.section,row.organ,row.context,row.time,row.cohort].map(esc).join(' &nbsp;·&nbsp; ')} &nbsp;·&nbsp; ${fmt(row.n)} ${observations(row.n)}</p>
        <p>${prose}</p>
        <div class="metrics"><div><b>${measure(row.fraction)}</b>Contact fraction</div><div><b>${measure(row.medianDistance,'medianDistance')}</b>Median nearest target</div>
        <div><b>${measure(row.log2,'log2')}</b>Log₂ enrichment</div></div>
        <p class="fine">Directed edges observed ${fmt(row.edges)} · Expected ${fmt(row.expected)} · Permutation p ${esc(prob(row.p))} · Adjusted q ${esc(prob(row.q))} · ${fmt(row.permutations)} random labelings</p>`);
      if (curve.length) parts.push(`<div class="panel"><h3>Radius profile</h3>${table(
        ['Radius (µm)','Sources in contact','Contact','Observed edges','Expected edges','Log₂ enrichment'],
        curve.map(c => [spatial(c.radius),fmt(c.contacted),measure(c.fraction),fmt(c.edges),fmt(c.expected),fmt(c.log2)]))}</div>`);
      if (zones.length > 1) {
        const shown = [...zones].sort((a,b) => b.nSource - a.nSource).slice(0,8);
        parts.push(`<h3>Compartment profile</h3><p class="fine">The source determines the compartment. Targets may lie anywhere in the section.${zones.length > 8 ? ' The eight compartments with the most source '+observations()+' are shown.' : ''}</p>${table(
          ['Compartment',t.spots?'Spots':'Cells','Sources','Targets','Contact','Median distance'],
          shown.map(c => [c.zone,fmt(c.n),fmt(c.nSource),fmt(c.nTarget),measure(c.fraction),measure(c.medianDistance,'medianDistance')]))}`);
      }
      if (roi) parts.push(`<h3>Selected region</h3><p>Both centroids must lie inside the outline or on its boundary. The region contains ${fmt(roi.n)} ${observations(roi.n)}. Contact fraction ${measure(roi.fraction)}, median nearest target ${measure(roi.medianDistance,'medianDistance')}, log₂ enrichment ${fmt(roi.log2)} and regional p ${esc(prob(roi.p))}. Cohort comparisons use whole sections.</p>`);
    } else parts.push('<h2><i>01</i> Spatial neighborhood</h2><p>No active section in this view.</p>');

    const fixed = Object.keys(axes).filter(k => k !== plan.axis).map(k => axes[k] + ' · ' + esc(plan[k])).join(' &nbsp; / &nbsp; ');
    parts.push(`<h2><i>02</i> Subject comparison</h2>`);
    if (!t.inferred && s.complete) parts.push(`<p class="lead">${esc(metrics[plan.metric])} &nbsp;·&nbsp; ${plan.paired ? 'Paired subjects' : 'Independent groups'}</p>
      <p>${esc(axes[plan.axis])} &nbsp; A = ${esc(plan.a || '—')} &nbsp; / &nbsp; B = ${esc(plan.b || '—')}<br>${fixed}</p>`);
    if (cohorts.length) {
      parts.push(intervalChart(cohorts,plan.metric));
      parts.push(table(['Cohort','n A / B','Mean A','Mean B','B − A','p'],
        cohorts.map(c => [c.cohort, c.nA + ' / ' + c.nB, value(c.meanA), value(c.meanB), measure(c.delta,plan.metric,true),prob(c.p)])));
      for (const c of cohorts) {
        const counts = plan.paired ? `${c.nPairs} complete pairs. Unmatched subjects with usable data at A alone ${c.excluded.onlyA}, at B alone ${c.excluded.onlyB}.` :
          `Shared A/B subject IDs excluded ${c.excluded.overlap}.`;
        const test = c.method === 'exact' ? `Exact test with ${fmt(c.draws)} allocations.` :
          c.method === 'monte-carlo' ? `Monte Carlo test with ${fmt(c.draws)} draws plus the observed assignment.` : 'Insufficient support for a randomization test.';
        const exclusions = [
          c.excludedShared ? `${fmt(c.excludedShared)} selected subjects previously seen in discovery excluded.` : '',
          c.excludedUnusable ? `${fmt(c.excludedUnusable)} subjects had no usable outcome.` : '',
          c.sections===0 ? 'No sections match the fixed levels and strata.' : ''
        ].filter(Boolean).join(' ');
        parts.push(`<div class="panel"><h3>${esc(c.cohort)}</h3><p class="fine">${esc(counts)} ${fmt(c.usedSections)} of ${fmt(c.sections)} selected sections contributed. Missing values in ${fmt(c.excluded.missing)} sections. ${esc(exclusions)} ${test}</p>
          <p class="fine">95% interval &nbsp; ${esc(range(c.ci,plan.metric))}<br>Leave-one-subject-out range &nbsp; ${esc(range(c.loo,plan.metric))}</p></div>`);
      }
    } else parts.push(t.inferred ? '<p>Supply subject IDs to compare groups.</p>' : s.complete ? '<p>No subject-level estimate is available for this selection.</p>' :
      '<p>Two distinct levels are required for a subject comparison.</p>');
    if (t.locked && !s.hasValidation) parts.push('<p>The plan is fixed. No second cohort has been supplied.</p>');
    if (s.contexts.length) {
      const p=t.parallel;
      parts.push(`<h3>Inflammatory parallels · Discovery</h3>
        <p>${esc(metrics[p.metric])} at ${esc(p.time)} · ${p.paired?'Matched triples':'Independent groups'}<br>
        Reference = ${esc(p.reference)} · Tumor = ${esc(p.tumor)} · Inflammation = ${esc(p.inflammation)}</p>
        <p class="fine">Both differences use the same organ-specific reference. Subject counts follow reference, tumor and inflammation order.
        ${p.paired?'Each subject contributes to all three contexts.':'Subjects recorded in multiple selected contexts within the same organ are excluded.'}
        ${s.contexts.length>12?'The first 12 organs are shown.':''}</p>${table(
        ['Organ','Subjects','Excluded','Tumor shift','Inflammation shift','Direction'],
        s.contexts.slice(0,12).map(r=>[r.organ,[r.nReference,r.nTumor,r.nInflammation].join(' / '),r.omitted,
          measure(r.tumorShift,p.metric,true),measure(r.inflammationShift,p.metric,true),r.pattern]))}`);
    }
    if (t.provenance || t.notes || t.lockedAt) parts.push(`<h3>Study record</h3>${t.lockedAt ? '<p class="fine">Plan fixed ' + esc(t.lockedAt) + '</p>' : ''}${t.provenance ? '<p class="notes">' + esc(t.provenance) + '</p>' : ''}${t.notes ? '<p class="notes">' + esc(t.notes) + '</p>' : ''}`);

    parts.push(`<h2><i>03</i> Calculation and interpretation</h2>
      <p><b>Geometry.</b> Distances are Euclidean in µm. Each source counts once toward contact if any distinct target falls within the radius, including its boundary. The median uses nearest targets at any distance. Proximity describes spatial arrangement. Tissue boundaries and density gradients affect the observed pattern.</p>
      <p><b>Random labeling.</b> Observed directed edges are compared with the expectation under random labels at fixed locations and type counts. Enrichment is log₂[(observed + 0.5)/(expected + 0.5)] when the expectation is positive. Two-sided label tests compare absolute deviations from expectation, including ties, with a plus-one correction. Benjamini–Hochberg q values cover tested whole sections within each cohort for the selected pair. Regional tests are separate.</p>
      <p><b>Subjects.</b> Section values are averaged within subject and level. ${plan.paired ? 'The estimate averages within-subject changes B − A. The test reverses the sign of each change.' : 'The estimate subtracts the A mean from the B mean. The test reallocates subjects while retaining group sizes.'} Tests require exchangeability under the null and at least two ${plan.paired ? 'pairs' : 'subjects in each group'}. Up to 32,768 assignments are enumerated. Larger tests use 4,999 random assignments. Contrast p values are nominal.</p>
      <p><b>Precision.</b> At least five ${plan.paired ? 'pairs' : 'subjects per group'} are required for a 95% percentile interval from 2,000 subject bootstrap samples. The omission range reflects removal of each person in turn. A dash denotes an unavailable estimate. Subject identifiers and cohort provenance require investigator review.</p>
      <footer><span>XinPing ${esc(t.version)}</span><span>Spatial seed ${esc(q.seed)} · Requested labelings ${esc(q.permutations)} · Contrast seed ${esc(plan.seed)}</span></footer>
      </main></body></html>`);
    return parts.join('\n');
  }

  function files(s) {
    const { settings:t, sections, active, roi, matrix, zones, curve, links, cohorts } = s;
    const { query:q, plan } = t;
    const csv = root.NWData?.csv;
    if (typeof csv !== 'function') throw new Error('The local CSV writer is unavailable.');
    const pair = { source: q.source, target: q.target, radius: q.radius, radius_um:q.radius, simulated:t.synthetic };
    const id = { section:active?.section, ...pair };
    const columns = 'section subject cohort organ context time source target radius n nSource nTarget contacted fraction medianDistance edges totalEdges expected log2 permutations p q radius_um simulated'.split(' ');
    const summary = rows => csv(rows.map(r => ({...r, ...pair, subject:t.inferred?'':r.subject})),columns);
    const contrast = { axis: plan.axis, levelA: plan.a, levelB: plan.b, metric: plan.metric, paired: plan.paired,
      ...pair, unit:metricUnit(plan.metric), seed:plan.seed, fixedOrgan:plan.axis==='organ'?'':plan.organ,
      fixedTime:plan.axis==='time'?'':plan.time, fixedContext:plan.axis==='context'?'':plan.context };
    const contrastFields = ' unit source target radius_um fixedOrgan fixedContext fixedTime seed simulated fixedPlan priorReveal';
    contrast.fixedPlan = t.locked;
    contrast.priorReveal = t.seen;
    const donors = cohorts.flatMap(c => c.subjects.map(r => ({cohort:c.cohort, ...contrast, ...r})));
    const eligibility = cohorts.flatMap(c=>c.eligibility.map(r=>({cohort:c.cohort,...contrast,...r})));
    const groups = cohorts.map(c => ({
      ...contrast, ...c, ...c.excluded, ciLow:c.ci?.[0], ciHigh:c.ci?.[1], looLow:c.loo?.[0], looHigh:c.loo?.[1]
    }));
    const output = {
      'methods.html': render(s),
      'settings.json': JSON.stringify(t, null, 2) + '\n',
      'sections.csv': summary(sections),
      'matrix.csv': csv(matrix.flat().map(r => ({...id, ...r})),
        'section radius source target nSource nTarget edges expected log2 radius_um simulated'.split(' ')),
      'zones.csv': csv(zones.map(r => ({...id, ...r})), 'section source target radius zone n nSource nTarget contacted fraction medianDistance radius_um simulated'.split(' ')),
      'curve.csv': csv(curve.map(r => ({...id, ...r, radius_um:r.radius})), 'section source target radius contacted fraction edges totalEdges expected log2 radius_um simulated'.split(' ')),
      'links.csv': csv(links.map(([from,to]) => ({...id, from, to, truncated:t.linksTruncated})), 'section source target radius from to radius_um simulated truncated'.split(' ')),
      'region.csv': summary(roi ? [roi] : []),
      'region_vertices.csv': csv(q.polygon.map(([x,y],i) => ({section:q.section,vertex:i+1,x,y,unit:'µm',simulated:t.synthetic})), ['section','vertex','x','y','unit','simulated']),
      'contrasts.csv': csv(groups, ('cohort axis levelA levelB metric paired sections usedSections missing onlyA onlyB overlap nA nB nPairs meanA meanB delta ciLow ciHigh p method draws looLow looHigh'+contrastFields+' excludedShared excludedUnusable').split(' ')),
      'eligibility.csv': csv(eligibility, ('cohort axis levelA levelB metric paired subject status totalA totalB nA nB missing'+contrastFields).split(' ')),
      'donors.csv': csv(donors, ('cohort axis levelA levelB metric paired subject nA nB a b delta'+contrastFields).split(' '))
    };
    output['README.txt'] = `XinPing · Local analysis export
==================================

Open methods.html in a browser for the printable report.
settings.json records the selected pair, coordinates of the drawn region,
analysis parameters, status, provenance and investigator notes.
${t.synthetic ? 'This study contains simulated tissue.\n' : ''}${t.locked ? 'This export uses a fixed comparison plan.' : 'This export contains the discovery view.'}
${t.seen?'The held-out data were viewed previously. Interpret the comparison as exploratory.\n':''}${t.labelsSharedAcrossCohorts?'Shared IDs were removed from the second-cohort contrast. Verify the cohort provenance.\n':''}

Files and units
---------------
sections.csv           One row per visible whole section
matrix.csv             Active section, directed ${t.spots?'spot label':'cell type'} pairs
zones.csv              Source compartment, targets throughout the section
curve.csv              Active section at four radii
links.csv              Source and target ${t.spots?'spot':'cell'} IDs in the displayed edge layer
region.csv             Region summary with both endpoints inside the outline
region_vertices.csv    Ordered vertices in µm, last point connects to first
contrasts.csv          Cohort estimates, counts and exclusion summaries
donors.csv             Included subjects and the means at each level
eligibility.csv        Selected subjects, available sections and reasons for exclusion
${t.assets.includes('parallels.csv')?'parallels.csv          Discovery shifts from a shared reference by organ\n':''}${t.assets.includes('outlines.json')?'outlines.json          Drawn regions for included sections, in µm\n':''}

${t.linksTruncated ? 'The link layer is truncated. Use the edge counts in sections.csv for totals.' : 'Edge counts in sections.csv use all qualifying edges.'}
Distances, coordinates and radii use µm. Both radius and radius_um denote
the evaluated radius. The unit column applies to outcome values, means
and differences. Blank fixed fields denote the axis being compared.
Whole-section q values adjust within each cohort. Fractions in the CSV files are
proportions from 0 to 1. Multiply a fraction difference by 100 to obtain
percentage points. Values of log2 use base-two logarithms. Positive delta
means B exceeds A. In donors.csv nA and nB count usable sections per
subject. In contrasts.csv nA and nB count contributing subjects. Missing
counts refer to sections. The other exclusion counts refer to subjects.
In eligibility.csv totalA and totalB count all matching sections. nA and
nB count those with a usable measurement before eligibility decisions.
Excluded subjects do not appear in donors.csv. In contrasts.csv
excludedShared counts second-cohort IDs present anywhere in discovery,
and excludedUnusable counts the remaining IDs with no usable measurement.
priorReveal records whether the second cohort was viewed before this plan.
An empty field represents unavailable data. Header-only tables indicate
that the corresponding analysis has no rows in this view.

The CSV files use UTF-8. Text fields beginning with formula-like characters
carry an apostrophe for spreadsheet safety. Numeric fields retain their sign.
Subject and section labels can be sensitive. Review the package before sharing.
Save the separate study file to retain the original mapped ${t.spots?'spot':'cell'} coordinates.
`;
    return output;
  }

  // ZIP32, stored entries, UTF-8 filenames, fixed DOS date 1980-01-01.
  const crcTable = Uint32Array.from({length:256}, (_, i) => {
    let v = i;
    for (let j = 0; j < 8; j++) v = (v >>> 1) ^ ((v & 1) ? 0xEDB88320 : 0);
    return v >>> 0;
  });
  function crc32(bytes) {
    let v = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) v = crcTable[(v ^ bytes[i]) & 255] ^ (v >>> 8);
    return (v ^ 0xffffffff) >>> 0;
  }
  function archive(entries) {
    const seen = new Set(), folders = new Set();
    const records = [];
    let localSize = 0, directorySize = 0;
    if (entries.length >= 65535) throw new RangeError('Too many export files.');
    for (const [path, value] of entries) {
      const key = path.toLowerCase();
      const pieces=key.split('/');
      for (let i=1;i<pieces.length;i++) {
        const folder=pieces.slice(0,i).join('/');
        if (seen.has(folder)) throw new Error('Choose unique, portable export filenames.');
        folders.add(folder);
      }
      if (seen.has(key) || folders.has(key) || path.split('/').some(part =>
        !part || /[\\:*?"<>|\x00-\x1f]|[ .]$/.test(part) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(part))) {
        throw new Error('Choose unique, portable export filenames.');
      }
      seen.add(key);
      const name = encoder.encode(path);
      const data = typeof value === 'string' ? encoder.encode(value) : value;
      if (!(data instanceof Uint8Array)) throw new TypeError('A report asset must contain text or bytes.');
      if (name.length > 65535) throw new RangeError('An export filename is too long.');
      records.push({name, data, offset:localSize, crc:crc32(data)});
      localSize += 30 + name.length + data.length;
      directorySize += 46 + name.length;
    }
    const size = localSize + directorySize + 22;
    if (size >= 0xffffffff) throw new RangeError('The export exceeds the ZIP32 size limit.');
    const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
    let p = 0;
    const u16 = x => { view.setUint16(p,x,true); p += 2; };
    const u32 = x => { view.setUint32(p,x,true); p += 4; };
    const append = chunk => { bytes.set(chunk,p); p += chunk.length; };
    for (const directory of [false,true]) {
      for (const r of records) {
        u32(directory ? 0x02014b50 : 0x04034b50);
        if (directory) u16(20);
        u16(20); u16(0x800); u16(0); u16(0); u16(33);
        u32(r.crc); u32(r.data.length); u32(r.data.length);
        u16(r.name.length); u16(0);
        if (directory) { u16(0); u16(0); u16(0); u32(0); u32(r.offset); }
        append(r.name);
        if (!directory) append(r.data);
      }
    }
    u32(0x06054b50); u16(0); u16(0); u16(records.length); u16(records.length);
    u32(directorySize); u32(localSize); u16(0);
    return bytes;
  }

  function report(z) { return render(snapshot(z)); }
  function bundle(z, assets = {}) {
    const s = snapshot(z);
    const extra = s.details ? Object.entries(assets).filter(([k]) => s.hasValidation || !/validation/i.test(k)) : [];
    s.settings.assets = extra.map(([path])=>path);
    return archive([...Object.entries(files(s)), ...extra]);
  }
  const api = Object.freeze({ report, bundle, visibleHistory });
  root.NWReport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
