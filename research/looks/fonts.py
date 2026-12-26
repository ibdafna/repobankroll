import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
A='/data/workspace/costbasis/assets/'; W='/data/workspace/costbasis/public/fonts/'; S='/data/workspace/fontsrc/'
LAT=list(range(0x20,0x7f))+list(range(0xa0,0x100))+[0x2013,0x2014,0x2018,0x2019,0x201c,0x201d,0x2026]
def sub(f,chars,feats=('kern','liga','calt','ccmp','mark','tnum','locl')):
    o=subset.Options(); o.layout_features=list(feats); o.name_IDs=['*']; o.notdef_outline=True; o.hinting=False
    s=subset.Subsetter(o); s.populate(unicodes=chars); s.subset(f); return f
def name(f,fam):
    n=f['name']
    for i in (16,17,21,22,25): n.removeNames(nameID=i)
    for i,v in ((1,fam),(2,'Regular'),(4,fam),(6,fam.replace(' ',''))): n.setName(v,i,3,1,0x409); n.setName(v,i,1,0,0)
    return f
def inst(src,fam,out,chars=LAT,**ax):
    f=TTFont(S+src); 
    if ax: f=instancer.instantiateVariableFont(f,ax)
    f['OS/2'].usWeightClass=400; f['OS/2'].usWidthClass=5; sub(f,chars); name(f,fam); f.save(A+out); print(out,len(open(A+out,'rb').read()))
inst('LibreFranklin.ttf','FranklinCheck','franklin-500.ttf',wght=500)
inst('GrenzeGotisch.ttf','GrenzeCheck','grenze-700.ttf',wght=700)
inst('LeagueGothic.ttf','LeagueCheck','league.ttf',wdth=100)
inst('CourierPrime-Bold.ttf','CourierCheck','courier-700.ttf')
inst('Anton.ttf','AntonNews','anton.ttf')
inst('Newsreader.ttf','NewsSix','newsreader-600.ttf',opsz=28,wght=600)
def web(src,out,chars,lim):
    f=TTFont(S+src); f=instancer.instantiateVariableFont(f,lim) if lim else f; sub(f,chars); f.flavor='woff2'; f.save(W+out); print(out,len(open(W+out,'rb').read()))
web('LibreFranklin.ttf','franklin.woff2',LAT,{'wght':(400,700)})
web('GrenzeGotisch.ttf','grenze.woff2',list(range(0x20,0x7f)),{'wght':700})
web('LeagueGothic.ttf','league.woff2',list(range(0x20,0x7f)),{'wdth':100})
web('CourierPrime-Bold.ttf','courier.woff2',LAT,None)
