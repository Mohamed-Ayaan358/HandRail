import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,sys,time,math
torch.manual_seed(0);torch.set_num_threads(2);np.random.seed(0)
Z=np.load('icons_r.npz');x=torch.from_numpy(Z['x']);y=torch.from_numpy(Z['y']).long();lib=Z['lib'];CL=list(Z['cl']);n=len(CL)
hold=np.isin(lib,['remixicon','ionicons','carbon_icons','jam-icons']);full=len(sys.argv)>1 and sys.argv[1]=='all'
tr=np.arange(len(y)) if full else np.nonzero(~hold)[0];va=np.nonzero(hold)[0]
class Net(nn.Module):
    def __init__(s):
        super().__init__();b=lambda i,o,d=1,g=1:nn.Sequential(nn.Conv2d(i,o,3,d,1,groups=g,bias=False),nn.BatchNorm2d(o),nn.ReLU())
        s.f=nn.Sequential(b(1,24,2),b(24,48),nn.MaxPool2d(2),b(48,96),b(96,96),nn.MaxPool2d(2),b(96,160),nn.AdaptiveAvgPool2d(3),nn.Flatten(),nn.Dropout(.3),nn.Linear(1440,192),nn.ReLU(),nn.Dropout(.3),nn.Linear(192,n))
    def forward(s,x):return s.f(x)
def aug(b):
    k=len(b);sx=1+torch.rand(k)*.35-.05;sy=sx*(1+(torch.rand(k)-.5)*.2);a=(torch.rand(k)-.5)*.2
    t=torch.stack([torch.stack([sx*torch.cos(a),-torch.sin(a),(torch.rand(k)-.5)*.16],1),torch.stack([torch.sin(a),sy*torch.cos(a),(torch.rand(k)-.5)*.16],1)],1)
    b=F.grid_sample(b,F.affine_grid(t,b.shape,align_corners=False),align_corners=False)
    q=torch.rand(1)
    if q<.2:b=F.max_pool2d(b,3,1,1)
    elif q<.5:
        m=int(torch.randint(14,30,(1,)));b=F.interpolate(F.interpolate(b,(m,m),mode='area'),(48,48),mode='bilinear')
    if torch.rand(1)<.3:b=(b*2-.5).clamp(0,1)
    return b
if __name__=='__main__':
    net=Net();cnt=torch.bincount(y[tr],minlength=n).float();w=1/cnt.clamp(min=1).sqrt();ps=w[y[tr]].numpy().astype(float);ps/=ps.sum()
    E=8;st=30000//128;opt=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=.02);sch=torch.optim.lr_scheduler.OneCycleLR(opt,4e-3,E*st);t0=time.time()
    for e in range(E):
        net.train();ix=np.random.choice(tr,(st,128),p=ps)
        for j in ix:
            j=torch.from_numpy(j);l=F.cross_entropy(net(aug(x[j].float()/255)),y[j],label_smoothing=.05);opt.zero_grad();l.backward();opt.step();sch.step()
        if not full and e in(E-1,):
            net.eval()
            with torch.no_grad():p=torch.cat([net(x[va[i:i+512]].float()/255).softmax(1) for i in range(0,len(va),512)])
            c,q=p.max(1);t=y[va];o=CL.index('other');kn=t!=o
            print(e,round(time.time()-t0),'known acc',round((q==t)[kn].float().mean().item(),3),[(th,'recall',round(((q==t)&kn&(c>th)).sum().item()/kn.sum().item(),3),'precision',round((((q==t)&(q!=o)&(c>th)).sum()/((q!=o)&(c>th)).sum()).item(),3)) for th in(.5,.7,.8,.85)],flush=True)
    torch.save(net.state_dict(),'full_r.pt' if full else 'val_r.pt')
    if not full:
        import collections
        bad=(q!=t)&(c>.7)&(q!=o);print(collections.Counter((CL[a],CL[b]) for a,b in zip(t[bad].tolist(),q[bad].tolist())).most_common(25))
