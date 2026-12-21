# extract_receipts.py <bare repo> <label> <out.jsonl>: true per-checkpoint token deltas joined to landed commits
import subprocess,sys,json,re,collections
repo,label,out=sys.argv[1:4]
def git(*a,inp=None): return subprocess.run(['git','-C',repo,*a],input=inp,capture_output=True).stdout
refs=[r for r in git('for-each-ref','--format=%(refname)').decode().split() if 'entire/' in r and 'v2/full/' not in r and 'trails' not in r and re.search(r'checkpoints|sessions',r)]
blobs={}
for r in refs:
    for l in git('ls-tree','-r',r).decode(errors='replace').splitlines():
        m,p=l.split('\t',1)
        if re.search(r'(^|/)\d+/metadata\.json$',p): blobs.setdefault(m.split()[2],p)
raw=git('cat-file','--batch',inp='\n'.join(blobs).encode()+b'\n') if blobs else b''
F=('input_tokens','cache_creation_tokens','cache_read_tokens','output_tokens','api_call_count')
def flat(t):
    v=[t.get(k) or 0 for k in F]
    s=t.get('subagent_tokens')
    return [a+b for a,b in zip(v,flat(s))] if s else v
S=collections.defaultdict(list); i=0
while i<len(raw):
    j=raw.index(b'\n',i); h=raw[i:j].split()
    if len(h)<3: i=j+1; continue
    n=int(h[2]); body=raw[j+1:j+1+n]; i=j+2+n
    try: d=json.loads(body)
    except Exception: continue
    if not d.get('token_usage') or not d.get('checkpoint_id') or not d.get('session_id'): continue
    S[(d.get('agent') or '',d['session_id'])].append((d.get('created_at',''),d.get('checkpoint_transcript_start') or 0,flat(d['token_usage']),d['checkpoint_id'],d.get('model') or ''))
cp=collections.defaultdict(lambda:[[0]*5,'','',0])
for (ag,s),v in S.items():
    v.sort(key=lambda x:x[0]); C=[0]*5; pstart=-1
    seen=set()
    # Some agents and versions log the session total every time, whatever the start marker says: then no counter ever falls.
    q=[x[2] for x in v]; grows=all(b[4]>=a[4] and b[2]>=a[2] for a,b in zip(q,q[1:]))
    total=grows and (len(v)>=4 or (len(v)>=2 and ag=='Pi'))
    for t,st,u,k,mo in v:
        if (k,st,tuple(u)) in seen: continue
        seen.add((k,st,tuple(u)))
        # start==0 or same start as before means a running total since that start; else a fresh delta
        if st==0 or total: dl=[max(0,a-b) for a,b in zip(u,C)]; C=[max(a,b) for a,b in zip(u,C)]; base=[0]*5
        elif st==pstart: dl=[max(0,a-b) for a,b in zip(u,last)]; C=[a+b for a,b in zip(C,dl)]
        else: dl=u[:]; C=[a+b for a,b in zip(C,dl)]
        pstart=st; last=u
        if re.search('codex|copilot',ag,re.I) or (ag=='OpenCode' and False): dl[0]=max(0,dl[0]-dl[2])
        e=cp[k]; e[0]=[a+b for a,b in zip(e[0],dl)]; e[1]=e[1] or ag; e[2]=mo or e[2]; e[3]+=1
log=git('log','--no-mailmap','HEAD','--no-merges','--numstat','--format=%x01%H%x02%ad%x02%B%x03','--date=short').decode(errors='replace')
# The same files src/git.ts leaves out, plus the folders where agent tools keep their own logs.
GEN=re.compile(r'(?:^|/)(?:(?:vendor|node_modules|dist|build|third_party|__snapshots__|\.yarn|\.entire|\.specstory)/.*|[^/]*lock|[^/]*lock\.json|[^/]*lock\.yaml|[^/]*\.lockb|go\.sum|[^/]*\.min\.[^/]*|[^/]*\.snap|[^/]*\.svg|[^/]*\.ipynb|[^/]*\.pb\.[^/]*|[^/]*\.map|[^/]*\.csv|[^/]*\.jsonl?|[^/]*_generated[^/]*|[^/]*\.generated\.[^/]*|[^/]*\.gen\.[^/]*)$',re.I|re.S)
def gen(p):
    # git prints a rename as "dir/{old => new}/file" or "old => new": judge it by its new path
    p=re.sub(r'\{(?:.*?) => (.*?)\}',r'\1',p).replace('//','/').split(' => ')[-1].strip('"')
    return GEN.search(p)
by=collections.defaultdict(list); multi=set(); sq=[]; info={}
for c in log.split('\x01')[1:]:
    head,_,stat=c.partition('\x03'); h,ad,body=(head.split('\x02',2)+['',''])[:3]
    ids=set(re.findall(r'Entire-Checkpoint:\s*(\w+)',body))
    a=d_=f=0
    for l in stat.strip().splitlines():
        x=l.split('\t')
        if len(x)==3 and x[0]!='-' and not gen(x[2]): a+=int(x[0]);d_+=int(x[1]);f+=1
    info[h]=(ids,ad,a,d_,f)
    if not ids: continue
    if len(ids)>1: multi|=ids; sq.append((h,ids,ad,a,d_,f)); continue
    m=re.search(r'Co-Authored-By:\s*(Claude [^<(]+)',body,re.I)
    by[next(iter(ids))].append((ad,a,d_,f,body.split('\n')[0],m[1].strip() if m else ''))
n=0; seen=set()
def row(kind,ids,date,a,d_,f,commits,mo='',gross=None):
    t=[0]*5; ag=''
    for k in ids:
        e=cp[k]; t=[x+y for x,y in zip(t,e[0])]; ag=ag or e[1]; mo=mo or e[2]
    return json.dumps(dict(kind=kind,repo=label,cp=sorted(ids)[0],commits=commits,gross=a+d_ if gross is None else gross,ncp=len(ids),date=date,add=a,dele=d_,files=f,agent=ag,model=mo,inp=t[0],cw=t[1],cr=t[2],out=t[3],calls=t[4]))+'\n'
with open(out,'w') as fo:
    for k,cs in by.items():
        if k not in cp or k in multi: continue
        u=list({(c[4],c[1],c[2]):c for c in cs}.values())
        fo.write(row('commit',[k],min(c[0] for c in u),sum(c[1] for c in u),sum(c[2] for c in u),sum(c[3] for c in u),len(u),cp[k][2] or next((c[5] for c in u if c[5]),''))); n+=1
    ns=0
    for h,ids,ad,a,d_,f in sq:
        if ids&seen or not all(k in cp for k in ids): continue
        seen|=ids; fo.write(row('squash',ids,ad,a,d_,f,1)); ns+=1
    np=0; used=set()
    for l in git('log','--first-parent','--merges','--format=%P','HEAD').decode().splitlines()[:4000]:
        p=l.split(); hs=git('rev-list','--no-merges',p[1],'^'+p[0]).decode().split()
        hs=[h for h in hs if h in info and h not in used]; used|=set(hs)
        ids=set().union(*[info[h][0] for h in hs]) if hs else set()
        if not ids or not all(k in cp for k in ids) or sum(1 for h in hs if info[h][0])<0.8*len(hs): continue
        st=git('diff','--numstat',p[0]+'...'+p[1]).decode(errors='replace'); a=d_=f=0
        for x in (y.split('\t') for y in st.splitlines()):
            if len(x)==3 and x[0]!='-' and not gen(x[2]): a+=int(x[0]);d_+=int(x[1]);f+=1
        fo.write(row('pr',ids,info[hs[0]][1],a,d_,f,len(hs),gross=sum(info[h][2]+info[h][3] for h in hs))); np+=1
print(label,'refs',len(refs),'cps',len(cp),'squash',ns,'pr',np,'joined',n)
