# size_factor.py <receipts dir> <sizes.txt> <model.json>: adds how codebase size moves cost to model.json.
# An agent reads more before it writes in a big codebase, so the same change costs more tokens there. The curves are fitted
# on every repo that publishes records, most of them small; this measures, for small and for larger codebases, how the
# true total compares with what the curves predict, and estimate.ts multiplies by it.
# sizes.txt: "owner/name files" per line, files counted at HEAD with `git ls-tree -r HEAD | wc -l`.
import json,glob,math,sys,collections,random
src,sizes,mfile=sys.argv[1:4]
S={l.split()[0].lower():int(l.split()[1]) for l in open(sizes) if l.strip()}
M=json.load(open(mfile)); SPLIT=300
T=lambda r:r['inp']+r['cw']+r['cr']+r['out']; L=lambda r:r['add']+r['dele']
R=[json.loads(l) for f in glob.glob(src+'/*.jsonl') for l in open(f)]
R=[r for r in R if r.get('kind') and r['cr']>0 and L(r)>0 and r['calls']>0 and not r['repo'].startswith('entireio/entire') and r['agent']!='Pi']
def pred(r):
    if r['kind']=='pr': c=M['merge']; return math.exp(c['a']+c['b']*math.log(min(8000,max(1,r.get('gross',L(r)))))+c['c']*math.log(r['commits']))
    c=M['commit' if r['kind']=='commit' else 'squash']; return math.exp(c['a']+c['b']*math.log(min(8000,max(1,L(r)))))
g=collections.defaultdict(lambda:[0.,0.])
for r in R:
    if r['kind']=='pr' and r['commits']>50: continue
    k=r['repo'].lower()
    if S.get(k,-1)>0: g[k][0]+=T(r); g[k][1]+=pred(r)
out={'split':SPLIT}
random.seed(7)
for name,keep in(('small',lambda n:n<SPLIT),('large',lambda n:n>=SPLIT)):
    ks=[k for k in g if keep(S[k])]; f=lambda s:sum(g[k][0] for k in s)/sum(g[k][1] for k in s)
    boot=sorted(f([random.choice(ks) for _ in ks]) for _ in range(2000))
    out[name]=round(f(ks),3); out[name+'Range']=[round(boot[200],2),round(boot[1800],2)]; out[name+'Repos']=len(ks)
M['size']=out; json.dump(M,open(mfile,'w')); print(out)
