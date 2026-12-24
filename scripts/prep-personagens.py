"""Prepara as marionetas: recorte do verde, rosto sem feições, pesos do esqueleto.

    pip install opencv-python-headless numpy scipy
    python scripts/prep-personagens.py [pasta-de-saida]

Lê docs/arte/fonte/<nome>.webp e escreve <nome>.webp e <nome>-rig.png. Sem argumento, a saída vai para
docs/arte/gerado, para não apagar a pele da Star, que foi afinada à mão em src/games/guerra/art/star.webp.
"""
import cv2, numpy as np, os, sys
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.ndimage import distance_transform_edt
S=1024
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT=sys.argv[1] if len(sys.argv)>1 else f'{ROOT}/docs/arte/gerado'
os.makedirs(OUT,exist_ok=True)
def key(img):
    b,g,r=[c.astype(np.float32) for c in cv2.split(img)]
    spill=g-np.maximum(r,b)
    a=1-np.clip((spill-40)/120,0,1)
    a=np.where(spill>40,a,1)
    lim=np.maximum(r,b)*1.0
    g2=np.where(spill>0,np.minimum(g,lim+4),g)
    # retira o verde misturado nas bordas
    out=[]
    for c,k in ((b,0),(g2,0),(r,0)):
        out.append(c)
    a8=(a*255)
    a8=cv2.erode(a8,np.ones((3,3)))*0.5+a8*0.5
    return cv2.merge([b,g2,r]),a8
def poly(pts,dil=0):
    m=np.zeros((S,S),np.uint8); cv2.fillPoly(m,[np.array(pts,np.int32)],255)
    return cv2.dilate(m,np.ones((3,3)),iterations=dil) if dil else m
def fill(img,mask,dark):
    """Preenche a máscara com a pele à volta (membrana), ignorando linhas escuras na fronteira."""
    lum=img.max(axis=2); ys,xs=np.where(mask>0); idx=-np.ones((S,S),int); idx[ys,xs]=np.arange(len(ys))
    R,C,V=[],[],[]; B=np.zeros((len(ys),3))
    for k,(y,x) in enumerate(zip(ys,xs)):
        n=0
        for dy,dx in ((0,1),(1,0),(0,-1),(-1,0)):
            yy,xx=y+dy,x+dx; j=idx[yy,xx]
            if j>=0: R.append(k);C.append(j);V.append(-1.0);n+=1
            elif lum[yy,xx]>dark: B[k]+=img[yy,xx];n+=1
        R.append(k);C.append(k);V.append(max(n,1e-6))
    A=coo_matrix((V,(R,C)),shape=(len(ys),len(ys))).tocsr(); out=img.copy()
    for c in range(3): out[ys,xs,c]=spsolve(A,B[:,c])
    n=np.random.default_rng(1).normal(0,1.6,(S,S)); out[ys,xs]+=n[ys,xs][:,None]
    return out.clip(0,255)
mir=lambda pts,ax:[(2*ax-x,y) for x,y in pts]
def smooth(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
Y,X=np.mgrid[0:S,0:S].astype(np.float32)
CH={
 'zuleika':dict(dark=70,
   erase=[[(422,241),(436,239),(455,246),(474,256),(488,270),(486,278),(462,279),(440,279),(426,276),(415,264),(420,258)],
          [(603,241),(590,239),(571,246),(552,256),(538,270),(539,278),(563,279),(585,279),(600,276),(610,264),(606,258)],
          [(414,216),(430,206),(442,206),(462,214),(484,224),(493,242),(480,243),(455,232),(436,223),(416,225)],
          [(597,216),(596,206),(584,206),(562,214),(541,224),(531,242),(545,243),(571,232),(588,223),(599,222)],
          [(464,341),(480,344),(500,336),(526,336),(548,342),(558,334),(568,337),(566,346),(552,360),(540,378),(512,382),(487,378),(474,360),(464,352)]],
   neck=(513,470),head=(513,240,150,190),hair=[[(330,140),(400,60),(420,250),(400,420),(385,620),(345,800),(300,800),(330,600),(205,620),(260,300)],[(690,140),(620,60),(600,250),(640,420),(660,620),(710,760),(740,740),(720,600),(830,600),(760,300)]],tips=(780,760),
   arms=[[(60,1024),(60,880),(200,850),(420,890),(560,880),(720,940),(720,1024)],[(960,1024),(960,880),(780,850),(620,880),(560,900),(560,1024)]]),
 'star':dict(dark=130,
   erase=[[(414,276),(424,262),(442,262),(462,274),(478,284),(488,299),(470,304),(440,308),(426,308),(414,298),(410,288)],
          [(614,276),(604,262),(586,262),(566,274),(550,284),(540,299),(558,304),(588,308),(602,308),(614,298),(618,288)],
          [(428,227),(440,228),(470,240),(484,250),(492,266),(478,266),(452,252),(428,239)],
          [(595,227),(586,228),(556,240),(543,250),(534,266),(548,266),(574,252),(597,239)],
          [(462,362),(474,364),(488,366),(508,361),(530,361),(548,364),(556,355),(570,357),(570,368),(552,384),(538,402),(514,407),(490,402),(476,384),(462,376)]],
   neck=(514,480),head=(514,250,165,200),hair=[[(380,200),(430,220),(420,400),(470,560),(400,570),(300,580),(160,570),(200,420),(280,240)],[(650,200),(598,220),(610,400),(560,560),(630,570),(730,580),(870,570),(830,420),(750,240)]],tips=(570,570),
   arms=[[(30,1024),(30,860),(120,830),(290,850),(290,1024)],[(1000,1024),(1000,860),(910,830),(740,850),(740,1024)]]),
 'hinami':dict(dark=110,
   erase=[[(424,281),(430,272),(447,271),(466,278),(480,287),(490,300),(478,306),(450,311),(432,309),(422,296)],
          [(607,281),(601,272),(584,271),(565,278),(551,287),(541,300),(553,306),(581,311),(599,309),(609,296)],
          [(449,245),(462,246),(477,250),(483,264),(478,263),(462,258),(446,255)],
          [(582,245),(569,246),(556,250),(549,264),(554,263),(569,258),(585,255)],
          [(486,380),(502,370),(514,368),(520,368),(530,370),(546,380),(546,389),(532,398),(526,405),(505,405),(499,398),(486,389)]],
   neck=(516,470),head=(516,250,150,200),hair=[[(400,200),(420,400),(400,480),(420,620),(330,790),(300,660),(290,520),(300,250)],[(632,200),(612,400),(632,480),(612,620),(700,740),(735,660),(740,520),(732,250)]],tips=(760,720),
   arms=[[(70,1024),(70,880),(240,870),(480,900),(560,940),(560,1024)],[(990,1024),(990,880),(800,870),(560,890),(330,950),(330,1024)]]),
}
for n,c in CH.items():
    img=cv2.imread(f'{ROOT}/docs/arte/fonte/{n}.webp'); rgb,a=key(img); rgb=rgb.astype(np.float32)
    m=np.zeros((S,S),np.uint8)
    for p in c['erase']: m|=poly(p,1)
    base=fill(rgb,m,c['dark'])
    if n=='star':  # sombra do corpo sobre a mesa, entre as mãos
        g=(1-smooth(905,990,Y))*smooth(225,300,X)*(1-smooth(735,810,X))*(Y>898)
        g=np.where((a<250)&(Y>898),g*255,0); k=np.maximum(a,g)[...,None]; base=np.where(a[...,None]>8,base*(a[...,None]/np.maximum(k,1))+np.array([22,9,15])*(1-a[...,None]/np.maximum(k,1)),np.array([22,9,15],np.float32)); a=k[...,0]
    cv2.imwrite(f'{OUT}/{n}.webp',np.dstack([base,a]).clip(0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,90])
    # pesos
    A=a/255
    nx,ny=c['neck']; hx,hy,hw,hh=c['head']
    head=1-smooth(ny-55,ny+35,Y); 
    hair=np.maximum(poly(c['hair'][0]),poly(c['hair'][1])).astype(np.float32)/255; hair=cv2.GaussianBlur(hair,(0,0),16)
    hl=cv2.GaussianBlur(poly(c['hair'][0]).astype(np.float32)/255,(0,0),18); hr=cv2.GaussianBlur(poly(c['hair'][1]).astype(np.float32)/255,(0,0),18)
    fall=1-smooth(ny-40,max(c['tips'])+40,Y)
    head=np.maximum(head,hair*fall)
    sway=hair*smooth(hy-20,max(c['tips']),Y)
    inf=np.clip(distance_transform_edt(A>.5)/170,0,1); inf=np.sqrt(1-(1-inf)**2)
    face=np.exp(-(((X-hx)/(hw*.72))**2+((Y-hy-40)/(hh*.8))**2))
    arm=np.maximum(poly(c['arms'][0]),poly(c['arms'][1])).astype(np.float32)/255; arm=cv2.GaussianBlur(arm,(0,0),22)
    aL=cv2.GaussianBlur(poly(c['arms'][0]).astype(np.float32)/255,(0,0),24); aR=cv2.GaussianBlur(poly(c['arms'][1]).astype(np.float32)/255,(0,0),24)
    chest=np.exp(-(((X-nx)/210)**2+((Y-690)/130)**2))
    depth=np.clip(.42*inf+.38*face+.3*arm+.16*chest-.12*hair,0,1); depth=cv2.GaussianBlur(depth,(0,0),14)
    breath=smooth(ny-20,ny+130,Y)*(1-smooth(800,900,Y))
    f=lambda ch:cv2.resize(ch.astype(np.float32),(96,96),interpolation=cv2.INTER_AREA)
    t1=np.dstack([f(head),f(sway),f(depth)]); t2=np.dstack([f(breath),f(aL),f(aR)])
    cv2.imwrite(f'{OUT}/{n}-rig.png',(np.hstack([t1,t2])*255).clip(0,255).astype(np.uint8))
