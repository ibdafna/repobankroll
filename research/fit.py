# Fits expected tokens for a landed change from its size, on published session records.
# One curve for single commits, one for pull requests seen as one change (squashed), and one for pull requests whose
# commits are visible, which also uses how many there are. Every repo gets similar weight.
import json,glob,math,sys,collections,random
import numpy as np
src,out=sys.argv[1:3]
R=[json.loads(l) for f in glob.glob(src+'/*.jsonl') for l in open(f)]
T=lambda r:r['inp']+r['cw']+r['cr']+r['out']; L=lambda r:r['add']+r['dele']
R=[r for r in R if r.get('kind') and r['cr']>0 and L(r)>0 and r['calls']>0 and not r['repo'].startswith('entireio/entire')]
# Pi copies a session's whole history into every fork, so one history is recorded again and again as new spend. It cannot be told apart.
R=[r for r in R if r['agent']!='Pi']
CAP=60
# A merged pull request counts its lines the way src/git.ts does, commit by commit, and is capped where src/estimate.ts caps it.
ML=lambda r:min(8000,max(1,r.get('gross',L(r))))
def xs(r,merge): return [1.,math.log(ML(r)),math.log(r['commits'])] if merge else [1.,math.log(L(r))]
def fit(rows,merge=False):
    n=collections.Counter(r['repo'] for r in rows)
    w=np.array([min(1,CAP/n[r['repo']]) for r in rows]); y=np.array([T(r) for r in rows],float)
    X=np.array([xs(r,merge) for r in rows]); b=np.zeros(X.shape[1]); b[0]=math.log(np.average(y,weights=w))
    for _ in range(100):                       # Poisson regression, so the sum over many commits is right on average
        mu=np.exp(X@b); W=w*mu; b2=np.linalg.solve((X*W[:,None]).T@X,(X*W[:,None]).T@(X@b+(y-mu)/mu))
        if abs(b2-b).max()<1e-9: break
        b=b2
    return b
def pred(b,r): return math.exp(float(np.dot(b,xs(r,len(b)==3))))
com=[r for r in R if r['kind']=='commit']; big=[r for r in R if r['kind'] in('squash','pr')]; mer=[r for r in R if r['kind']=='pr' and r['commits']<=50]
res={}
for name,rows in(('commit',com),('squash',big),('merge',mer)):
    M=name=='merge'; b=fit(rows,M); g=collections.defaultdict(list)
    for r in rows: g[r['repo']].append(r)
    # Hold out each repo, fit on the rest, compare its true total with the predicted total.
    ratio=[]
    for k,v in g.items():
        if len(v)<(8 if name=='commit' else 4): continue
        bb=fit([r for r in rows if r['repo']!=k],M) if len(g)>1 else b
        ratio.append((sum(map(T,v))/sum(pred(bb,r) for r in v),len(v),k))
    lr=np.log([x[0] for x in ratio]); sd=float(lr.std(ddof=1)) if len(lr)>1 else None
    qs=np.quantile(lr,[.1,.9]) if len(lr)>4 else [-1.1,1.1]
    res[name]=dict(lo=float(math.exp(qs[0])),hi=float(math.exp(qs[1])),within2xOf=len(lr),a=float(b[0]),b=float(b[1]),**(dict(c=float(b[2])) if M else {}),rows=len(rows),repos=len(g),heldout=len(ratio),within2x=int((abs(lr)<=math.log(2)).sum()),sd=sd)
    print(name,res[name])
    for x in sorted(ratio): print('   %.2f n=%d %s'%x)
def share(rows):
    n=collections.Counter(r['repo'] for r in rows); s=np.zeros(4)
    for r in rows:
        t=T(r); s+=min(1,CAP/n[r['repo']])*np.array([r['inp'],r['cw'],r['cr'],r['out']])
    return (s/s.sum()).round(5).tolist()
new=[r for r in com if r['date']>='2026-03']
fam={'claude':[r for r in new if 'Claude' in r['agent']],'codex':[r for r in new if r['agent']=='Codex' or r['model'].startswith('gpt')]}
res['mix']={k:share(v) for k,v in fam.items()}; res['mixRows']={k:len(v) for k,v in fam.items()}; print(res['mix'],res['mixRows'])
print('by month', {m:round(np.mean([T(r)/pred([res['commit']['a'],res['commit']['b']],r) for r in com if r['date'][:7]==m]),2) for m in sorted({r['date'][:7] for r in com})})
random.seed(4); pts=[r for r in com+big]; n=collections.Counter(r['repo'] for r in pts); pts=[r for r in pts if random.random()<min(1,45/n[r['repo']])]; random.shuffle(pts)
res['points']=[[L(r),T(r),0 if r['kind']=='commit' else 1] for r in pts[:700]]
res['records']=sum(r['ncp'] for r in com)+sum(r['ncp'] for r in R if r['kind']=='squash'); res['sources']=len({r['repo'] for r in R}); res['dates']=[min(r['date'] for r in R),max(r['date'] for r in R)]
json.dump(res,open(out,'w'))
print(res['records'],res['sources'],res['dates'],len(res['points']))
