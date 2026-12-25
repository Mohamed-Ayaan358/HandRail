"""Recognize inline SVG icons (search, close, menu, arrows, social logos and so on).

Each icon is drawn from its geometry only, once filled and once stroked, because collected pages
don't keep colours or styles. icons.onnx was trained on open-source icon libraries; see README.
Needs: pip install onnxruntime cairosvg opencv-python-headless
"""
import io
import json
from pathlib import Path
import re
import cairocffi as cairo, cairosvg
import cv2
import numpy as np
import onnxruntime
from html.parser import HTMLParser
SHAPES={'path','polyline','polygon','line','circle','rect','ellipse'}
GEO=('d','points','x','y','x1','y1','x2','y2','width','height','rx','ry','cx','cy','r')
SKIP={'defs','clippath','mask','symbol','filter','lineargradient'}
class P(HTMLParser):
    def __init__(s):super().__init__();s.out=[];s.cur=None;s.skip=0
    def handle_starttag(s,t,a):
        a=dict(a)
        if t=='svg':s.cur={'vb':a.get('viewbox'),'w':a.get('width'),'h':a.get('height'),'s':[]};s.out.append(s.cur)
        elif t in SKIP:s.skip+=1
        elif t in SHAPES and s.cur is not None and not s.skip:s.cur['s'].append((t,{k:a[k] for k in GEO if a.get(k)}))
    def handle_startendtag(s,t,a):
        if t in SKIP:return
        s.handle_starttag(t,a)
    def handle_endtag(s,t):
        if t in SKIP and s.skip:s.skip-=1
        if t=='svg':s.cur=None
num=lambda x,d:float(re.match(r'[\d.]+',x)[0]) if x and re.match(r'[\d.]+',x) else d
def svgs(html):
    p=P();p.feed(html);return [x for x in p.out if x['s']]
def draw(svg,size=48,sw=.08):
    vb=[float(x) for x in re.findall(r'-?[\d.]+(?:e-?\d+)?',svg['vb'] or '')]
    if len(vb)!=4 or vb[2]<=0 or vb[3]<=0:vb=[0,0,num(svg['w'],24),num(svg['h'],24)]
    x,y,w,h=vb;keep=[]
    for t,a in svg['s']:
        if t=='path' and re.fullmatch(r'\s*M\s*0[ ,]+0\s*[hH]\s*[\d.]+\s*[vV]\s*[\d.]+\s*[hH]\s*-?[\d.]+(\s*[vV]\s*-?[\d.]+)?\s*[zZ]?\s*',a.get('d','')):continue
        if t=='rect' and num(a.get('width'),0)>=.98*w and num(a.get('height'),0)>=.98*h:continue
        if '%' in ''.join(a.values()):continue
        keep.append(f"<{t} "+' '.join(f'{k}="{v}"' for k,v in a.items() if not re.search(r'[<&"]',v))+'/>')
    if not keep or sum(map(len,keep))>14000:return None
    m=.15*max(w,h);S=max(w,h)+2*m;box=f'{x-m-(max(w,h)-w)/2} {y-m-(max(w,h)-h)/2} {S} {S}';ims=[]
    for st in ('fill="#000"',f'fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="{sw*max(w,h)}"'):
        s=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" width="96" height="96"><g {st}>{"".join(keep)}</g></svg>'
        try:
            png=cairosvg.svg2png(s.encode());su=cairo.ImageSurface.create_from_png(io.BytesIO(png))
            ims.append(np.frombuffer(su.get_data(),np.uint8).reshape(96,-1,4)[:,:96,3].copy())
        except Exception:return None
    a=np.maximum(*ims);ys,xs=np.nonzero(a>40)
    if len(ys)<6:return None
    x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1;n=max(x1-x0,y1-y0);out=np.zeros((2,n,n),np.uint8)
    oy,ox=(n-(y1-y0))//2,(n-(x1-x0))//2
    for c in (0,1):out[c,oy:oy+y1-y0,ox:ox+x1-x0]=ims[c][y0:y1,x0:x1]
    return np.stack([cv2.resize(o,(size,size),interpolation=cv2.INTER_AREA if n>size else cv2.INTER_LINEAR) for o in out])


HERE = Path(__file__).parent
CLASSES = json.loads((HERE / 'icons.json').read_text())
_session = onnxruntime.InferenceSession(str(HERE / 'icons.onnx'), providers=['CPUExecutionProvider'])


def recognize(html):
    """Return [(name, confidence)] for each drawable inline SVG, in page order."""
    found = []
    for svg in svgs(html):
        picture = draw(svg)
        if picture is None:
            continue
        p = _session.run(None, {'x': (picture[None] / 255).astype(np.float32)})[0][0]
        found.append((CLASSES[int(p.argmax())], float(p.max())))
    return found
