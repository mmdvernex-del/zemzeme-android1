import numpy as np, wave, os
from PIL import Image, ImageFilter
T='assets/textures'
# Cavity ambient-occlusion maps derived from albedo detail
for b in ['concrete_abyss','floor_tile','metal_rust','tunnel_wet','wall_hospital']:
    g=Image.open(f'{T}/{b}_albedo.png').convert('L')
    a=np.asarray(g,np.float32); blur=np.asarray(g.filter(ImageFilter.GaussianBlur(9)),np.float32)
    ao=np.clip(1.0+np.minimum(a-blur,0)/70.0,0.35,1.0)
    Image.fromarray((ao*255).astype(np.uint8)).save(f'{T}/{b}_ao.data.png',optimize=True)
SR=44100; rng=np.random.default_rng(7)
def save(n,x):
    x=x/np.max(np.abs(x))*0.95
    w=wave.open(f'assets/audio/{n}.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR)
    w.writeframes((x*32767).astype('<i2').tobytes());w.close()
def t(d): return np.arange(int(SR*d))/SR
def smooth(x,k): return np.convolve(x,np.ones(k)/k,'same')
def scream(d,base,seed):
    r=np.random.default_rng(seed); x=t(d)
    jit=smooth(r.standard_normal(len(x)),600)*9
    f=base*(1+0.55*np.minimum(x/0.12,1)-0.28*x/d)+55*np.sin(2*np.pi*31*x)+jit*40
    ph=2*np.pi*np.cumsum(f)/SR
    v=sum(np.sin(ph*h*(1+0.004*h))/h**0.7 for h in range(1,9))
    v+=1.4*np.sin(ph*1.414+3*np.sin(ph*0.5))          # inharmonic second voice
    n=r.standard_normal(len(x)); n=n-smooth(n,8)
    v=v*(0.6+0.4*np.sign(np.sin(2*np.pi*73*x)))+2.2*n
    v=np.tanh(v*1.8)
    env=np.minimum(x/0.015,1)*np.clip((d-x)/0.5,0,1)
    return v*env
save('jinn_scream',scream(1.7,620,3))
save('jinn_shriek',scream(1.1,900,11))
x=t(2.6); g=np.sin(2*np.pi*np.cumsum(58+14*np.sin(2*np.pi*3.3*x))/SR)
saw=((x*47)%1)*2-1
save('jinn_growl',np.tanh((g+0.7*saw+0.5*smooth(rng.standard_normal(len(x)),25)*4)*(0.6+0.4*np.sin(2*np.pi*23*x))*2)*np.minimum(x/0.3,1)*np.clip((2.6-x)/0.7,0,1))
x=t(1.6); sting=sum(np.sin(2*np.pi*f*x) for f in [55,58.3,311,330,466,494])+2*rng.standard_normal(len(x))*np.exp(-x*9)
save('sting',sting*np.exp(-x*2.2))
x=t(5.0); dr=sum(np.sin(2*np.pi*f*x+i) for i,f in enumerate([41,43.5,61.7,92]))+smooth(rng.standard_normal(len(x)),90)*5*np.sin(np.pi*x/5)
save('cine_drone',dr*np.sin(np.pi*x/5)**0.5)
