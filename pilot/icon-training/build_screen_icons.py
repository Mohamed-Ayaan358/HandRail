"""Icons as they look on screen: original styles, one foreground mask."""
from build_icons import *
import io,cv2,cairosvg,cairocffi as cairo
def shown(f):
    s=open(f,errors='ignore').read();s=re.sub(r'<!DOCTYPE[^>]*>','',s).replace('currentColor','#000')
    su=cairo.ImageSurface.create_from_png(io.BytesIO(cairosvg.svg2png(s.encode(),output_width=96,output_height=96)))
    a=np.frombuffer(su.get_data(),np.uint8).reshape(96,-1,4)[:,:96,3].copy();return fit(a)
def fit(a,size=48):
    ys,xs=np.nonzero(a>60)
    if len(ys)<6:return None
    a=a[ys.min():ys.max()+1,xs.min():xs.max()+1];h,w=a.shape;n=max(h,w);o=np.zeros((n,n),np.uint8);o[(n-h)//2:(n-h)//2+h,(n-w)//2:(n-w)//2+w]=a
    return cv2.resize(o,(size,size),interpolation=cv2.INTER_AREA if n>size else cv2.INTER_LINEAR)
def one_r(a):
    try:im=shown(a[0])
    except Exception:im=None
    return im,a[1],a[2]
if __name__=='__main__':
    R=random.Random(0);J=[];oth=[]
    for d in sorted(os.listdir('pk')):
        lib=d.strip('_')
        for f in glob.glob(f'pk/{d}/**/*.svg',recursive=True):
            if re.search(r'sprite|/(cif|flags?)/',f):continue
            _,c=cname(f,lib)
            if c is not None:(oth if c=='other' else J).append((f,lib,c))
    R.shuffle(oth);J+=oth[:22000]
    with Pool(2) as p:X=[x for x in p.map(one_r,J,chunksize=100) if x[0] is not None]
    np.savez_compressed('icons_r.npz',x=np.stack([a for a,_,_ in X])[:,None],lib=np.array([b for _,b,_ in X]),y=np.array([CL.index(c) for _,_,c in X]),cl=np.array(CL));print(len(X))
