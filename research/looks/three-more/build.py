import sys
r=lambda p:open('/data/workspace/new2/'+p).read()
for a,b in [('src/try.html','try.html')]+([('src/page.html','page.html')] if len(sys.argv)>1 else []):
    t=r(a).replace('/*CSS*/',r('src/looks.css')).replace('/*DATA*/',r('data.json')).replace('/*JS*/',r('src/looks.js'))
    if a.endswith('page.html'):
        import base64,re
        t=re.sub(r'\{\{img:([^}]+)\}\}',lambda m:'data:image/webp;base64,'+base64.b64encode(open('/data/workspace/new2/shots/'+m[1],'rb').read()).decode(),t)
    open('/data/workspace/new2/'+b,'w').write(t)
