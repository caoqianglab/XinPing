"""Recompute the browser test's synthetic spatial outputs independently with all pairs."""
import sys, csv, io, math, collections, itertools, json, statistics
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree
def check(folder):
    study=json.loads((folder/'teaching.study.json').read_text(encoding='utf8'))
    assert study['synthetic'] and study['locked']
    groups=collections.defaultdict(list)
    for c in study['cells']:
        groups[c['section']].append(c)
    assert len(groups)==88
    def read(z,key):
        return list(csv.DictReader(io.StringIO(z.read(key+'.csv').decode('utf-8-sig'))))
    with ZipFile(folder/'discovery.zip') as d:
        assert d.testzip() is None
        early=read(d,'sections')
        assert len(early)==48 and all(s['cohort']=='Discovery' for s in early)
        assert 'validation.svg' not in d.namelist()
        assert len(read(d,'region_vertices'))>=3 and int(read(d,'region')[0]['n'])>0
    with ZipFile(folder/'results.zip') as z:
        assert z.testzip() is None
        for k in z.namelist():
            if k.endswith('.svg'):ElementTree.fromstring(z.read(k))
        rows=read(z,'sections')
        assert len(rows)==88 and early==[s for s in rows if s['cohort']=='Discovery']
        results=read(z,'contrasts')
        parallels=read(z,'parallels')
    def near(v,x):assert math.isclose(v,float(x),abs_tol=1e-11,rel_tol=1e-11),(v,x)
    all_edges=0
    for row in rows:
        group=groups[row['section']]
        n=len(group)
        src=[p for p in group if p['type']==row['source']]
        dst=[p for p in group if p['type']==row['target']]
        D=float(row['radius'])
        ds=[[math.hypot(p['x']-q['x'],p['y']-q['y']) for q in dst] for p in src]
        near(statistics.median(map(min,ds)),row['medianDistance'])
        contact=sum(min(a)<=D+1e-10 for a in ds)
        hits=sum(v<=D+1e-10 for a in ds for v in a)
        pts=[(round(c['x']*10),round(c['y']*10)) for c in group]
        cutoff=round(10*D)**2
        total=2*sum((a-c)**2+(b-d)**2<=cutoff for (a,b),(c,d) in itertools.combinations(pts,2))
        all_edges+=total
        expected=total*len(src)*len(dst)/(n*(n-1))
        for k,v in [('n',n),('nSource',len(src)),('nTarget',len(dst)),('contacted',contact),('fraction',contact/len(src)),('edges',hits),('totalEdges',total),('expected',expected),('log2',math.log2((hits+.5)/(expected+.5)))]:
            near(v,row[k])
    print(folder.name,'|',len(rows),'sections,',len(study['cells']),'cells,',all_edges,'directed geometric edges agree')
    for group in results:
        strata=collections.defaultdict(dict)
        for r in rows:
            if r['cohort']==group['cohort'] and r['organ']=='Brain' and r['context']=='Tumor':
                strata[r['subject']][r['time']]=float(r['fraction'])
        diffs=[s['After']-s['Before'] for s in strata.values()]
        near(statistics.mean(diffs),group['delta'])
        extreme=sum(abs(sum(a*b for a,b in zip(signs,diffs)))>=abs(sum(diffs))-1e-13
                    for signs in itertools.product([-1,1],repeat=len(diffs)))
        near(extreme/(2**len(diffs)),group['p'])
        print(group['cohort'],len(diffs),'paired simulated subjects. Difference',round(statistics.mean(diffs)*100,3),'pp, exact p',group['p'])
    for r in parallels:
        average=lambda k:statistics.mean(float(v['fraction']) for v in early if v['organ']==r['organ'] and v['time']=='Before' and v['context']==k)
        near(average('Tumor')-average('Reference'),r['tumorShift'])
        near(average('Inflammation')-average('Reference'),r['inflammationShift'])
    assert len(parallels)==2
    print('Both organs, all three contexts, identical early and post-reveal discovery measurements. ZIP and SVG checks passed.')
if __name__=='__main__':
    for p in sys.argv[1:]:check(Path(p))

