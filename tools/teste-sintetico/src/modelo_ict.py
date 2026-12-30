import numpy as np, sys
from concurrent.futures import ProcessPoolExecutor
import os
D=os.path.join(os.environ['ICT_FACEKIT'],'FaceXModel','')
O=sys.argv[1]
def v(n):
    return np.array([l.split()[1:4] for l in open(D+n+'.obj') if l.startswith('v ')],float).astype(np.float32)
def faces():
    F=[]
    for l in open(D+'generic_neutral_mesh.obj'):
        if l.startswith('f '): F.append([int(p.split('/')[0])-1 for p in l.split()[1:]])
    return F
if __name__=='__main__':
    n=v('generic_neutral_mesh')
    with ProcessPoolExecutor(4) as ex: ids=np.stack(list(ex.map(v,[f'identity{i:03d}' for i in range(100)])))-n
    np.savez(O+'/ict.npz',n=n,ids=ids)
    F=faces(); print(n.shape,len(F),set(map(len,F)))
    import pickle; pickle.dump(F,open(O+'/f.pkl','wb'))
    print('bbox',n.min(0),n.max(0))
    def sph(P):
        A=np.c_[2*P,np.ones(len(P))]; x=np.linalg.lstsq(A,(P**2).sum(1),rcond=None)[0]; return x[:3],np.sqrt(x[3]+(x[:3]**2).sum())
    for nm,a,b in (('scleraL',21451,22221),('irisL',22221,23021),('scleraR',23021,23791),('irisR',23791,24591)):
        P=n[a:b]; c,r=sph(P); print(nm,'fit',c,r,'min',P.min(0),'max',P.max(0))
    M=[1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857]
    for i in (27,28,29,30): print('lm',i,n[M[i]])
    rng=np.random.default_rng(1); pd=[];rs=[]
    for k in range(300):
        P=n+np.tensordot(rng.normal(size=100),ids,1); l,rl=sph(P[21451:22221]); r,rr=sph(P[23021:23791]); pd.append(l[0]-r[0]); rs.append((rl,rr,np.ptp(P[22221:23021,0]),np.ptp(P[22221:23021,1])))
    print('PD',np.mean(pd),np.std(pd),np.min(pd),np.max(pd),np.mean(rs,0),np.std(rs,0))
