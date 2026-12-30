import numpy as np, sys, json, pickle
from modelo_ict import *
O=sys.argv[1]; W=sys.argv[2]; N=int(sys.argv[3])
z=np.load(O+'/ict.npz'); n=z['n'];ids=z['ids']; F=pickle.load(open(O+'/f.pkl','rb'))
part=np.zeros(len(n),np.float32) # 0 pele 1 esclera 2 cilio 3 cabeca
part[9409:11248]=3; part[21451:24591]=1; part[25351:26719]=2; part[11248:14062]=4
keep=lambda i: i<14062 and not (11248<=i<13294) or 21451<=i<22221 or 23021<=i<23791 or 25351<=i<26719
T=[]
for f in F:
    if all(keep(i) for i in f):
        for k in range(1,len(f)-1): T.append((f[0],f[k],f[k+1]))
T=np.array(T,np.uint16 if len(n)<65536 else np.uint32); T.tofile(W+'/tri.bin')
MP=[1225,1888,1052,367,1719,1722,2199,1447,966,3661,4390,3927,3924,2608,3272,4088,3443,268,493,1914,2044,1401,3615,4240,4114,2734,2509,978,4527,4942,4857,1140,2075,1147,4269,3360,1507,1542,1537,1528,1518,1511,3742,3751,3756,3721,3725,3732,5708,5695,2081,0,4275,6200,6213,6346,6461,5518,5957,5841]
def seg(P,A,B):
    d=B-A;t=np.clip(((P-A)@d)/(d@d),0,1);return np.linalg.norm(P-A-t[:,None]*d,axis=1)
brow=np.full(len(n),9.)
for s in (range(17,21),range(22,26)):
    for i in s: brow=np.minimum(brow,seg(n,n[MP[i]],n[MP[i+1]]))
lip=np.zeros(len(n))
import matplotlib.path as mp
pts=n[[MP[i] for i in range(48,60)]][:,:2]; lip=mp.Path(pts).contains_points(n[:,:2])&(n[:,2]>9)&(np.arange(len(n))<9409)
hair=((n[:,1]>8.6-0.0*n[:,2])|((n[:,2]<2.5)&(n[:,1]>-1)))
at=np.stack([part,np.clip(1.25-brow/0.42,0,1)*(part==0),lip*1.0,(hair&((part==0)|(part==3)))*1.0],1).astype(np.float32); at.tofile(W+'/attr.bin'); (n*10).astype(np.float32).tofile(W+'/rest.bin')
# Deslocamento (mm) que fecha as pálpebras; a página aplica uma fração dele.
((v('eyeBlink_L')+v('eyeBlink_R')-2*n)*10).astype(np.float32).tofile(W+'/pisca.bin')
def sph(P):
    A=np.c_[2*P,np.ones(len(P))]; x=np.linalg.lstsq(A,(P**2).sum(1),rcond=None)[0]; return x[:3]
rng=np.random.default_rng(7); T0=[]
for k in range(N):
    c=np.clip(rng.normal(size=100),-2.5,2.5) if k else np.zeros(100)
    P=(n+np.tensordot(c,ids,1))*10
    def eye(a,b):
        q=P[a:b]; s=sph(q); return [float(s[0]),float(s[1]),float(q[:,2].max()-13.5)]
    od=eye(23021,23791); oe=eye(21451,22221); b=P[MP[27]]
    u=np.subtract(oe,od); dp=np.linalg.norm(u); u/=dp; d=float((b-od)@u)
    P.astype(np.float32).tofile(f'{W}/people/{k}.bin')
    T0.append(dict(id=k,od=od,oe=oe,ponte=b.tolist(),dorso=[P[MP[i]].tolist() for i in (27,28,29,30)],dp=float(dp),dnpOD=d,dnpOE=float(dp-d)))
json.dump(T0,open(W+'/people.json','w'))
a=np.array([[t['dp'],t['dnpOD'],t['dnpOE'],t['ponte'][2]-(t['od'][2]+t['oe'][2])/2-10, t['od'][2]-t['oe'][2]] for t in T0]); print('media',a.mean(0),'dp',a.std(0))
