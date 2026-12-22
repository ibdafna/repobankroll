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
inst('Archivo.ttf','ArchivoWide','archivo-wide-900.ttf',wdth=125,wght=900)
inst('Archivo.ttf','ArchivoMid','archivo-mid-900.ttf',wdth=112,wght=900)
inst('Archivo.ttf','ArchivoSix','archivo-600.ttf',wdth=100,wght=600)
inst('Archivo.ttf','ArchivoNine','archivo-900.ttf',wdth=100,wght=900)
inst('Anton.ttf','AntonNews','anton.ttf')
inst('Newsreader.ttf','NewsSix','newsreader-600.ttf',opsz=28,wght=600)
def web(src,out,chars,lim):
    f=TTFont(S+src); f=instancer.instantiateVariableFont(f,lim) if lim else f; sub(f,chars); f.flavor='woff2'; f.save(W+out); print(out,len(open(W+out,'rb').read()))
web('Archivo.ttf','archivo.woff2',LAT,{'wdth':(100,125),'wght':(400,900)})
# doto.woff2 and sometype.woff2 come from Google Fonts as they are (Doto with ROND 100, wght 900 and only the characters of a price).
