# Sáng tác và tổng hợp nhạc xuân (giai điệu gốc, ngũ cung). Chạy: python3 tools/nhac.py
import numpy as np, subprocess, wave
SR=32000
rng=np.random.default_rng(7)
def f(m): return 440*2**((m-69)/12)
def pluck(m,dur,vol=.5):            # đàn tranh (Karplus-Strong)
    n=int(SR*max(dur,.9)); p=int(SR/f(m)); buf=rng.uniform(-1,1,p); buf=(buf+np.roll(buf,1))/2
    out=np.empty(n)
    for i in range(0,n,p):
        out[i:i+p]=buf[:n-i]; buf=(buf+np.roll(buf,-1))*.4985
    out*=np.minimum(1,np.arange(n)/60)*np.linspace(1,0,n)**.6
    return out*vol
def flute(m,dur,vol=.22):           # sáo trúc
    n=int(SR*dur); t=np.arange(n)/SR
    vib=.006*np.sin(2*np.pi*5.5*t)*np.clip(t*4-.6,0,1)
    ph=2*np.pi*np.cumsum(f(m)*(1+vib))/SR
    s=np.sin(ph)+.25*np.sin(2*ph)+.08*np.sin(3*ph)+.03*rng.normal(size=n)
    env=np.minimum(1,t/.05)*np.minimum(1,(dur-t)/.08)
    return s*env*vol
def bass(m,dur,vol=.3):
    n=int(SR*dur); t=np.arange(n)/SR
    return (np.sin(2*np.pi*f(m)*t)+.3*np.sin(4*np.pi*f(m)*t))*np.exp(-t*5)*np.minimum(1,t/.004)*vol
def drum(vol=.45):
    n=int(SR*.25); t=np.arange(n)/SR
    return np.sin(2*np.pi*np.cumsum(110*np.exp(-t*12)+50)/SR)*np.exp(-t*14)*vol
def wood(vol=.18):                  # phách / mõ
    n=int(SR*.07); t=np.arange(n)/SR
    return (np.sin(2*np.pi*1250*t)+.5*np.sin(2*np.pi*1900*t))*np.exp(-t*70)*vol
def bell(vol=.05):
    n=int(SR*.35); t=np.arange(n)/SR
    return sum(np.sin(2*np.pi*k*t) for k in (3100,4200,5300))*np.exp(-t*14)*vol

def song(name,bpm,phrases,chords,order):
    beat=60/bpm; bars=[b for k in order for b in phrases[k]]
    harm=[c for k in order for c in chords[k]]
    total=int(SR*beat*4*len(bars)); mix=np.zeros(total)
    def add(x,at):                   # đuôi âm vòng về đầu để lặp liền mạch
        i=int(at*SR)%total
        idx=(np.arange(len(x))+i)%total; np.add.at(mix,idx,x)
    for bi,(bar,root) in enumerate(zip(bars,harm)):
        t=bi*beat*4; pos=0; second=bi>=len(bars)//2
        for note,ln in bar:
            if note:
                add(pluck(note,ln*beat+.5),t+pos*beat)
                if second: add(flute(note+12 if note<72 else note,ln*beat*.95),t+pos*beat)
                if ln>=2: add(pluck(note,.6,.22),t+(pos+.5)*beat)
            pos+=ln
        assert abs(pos-4)<1e-6,(name,bi,pos)
        for k in range(4):
            add(bass(root if k%2==0 else root+7,beat*.9),t+k*beat)
            add(pluck(root+16 if root in(36,41,43) else root+15,.5,.12),t+(k+.5)*beat)
            add(pluck(root+19,.5,.1),t+(k+.5)*beat+.02)
            add(drum() if k%2==0 else wood(),t+k*beat)
            add(wood(.09),t+(k+.5)*beat); add(bell(),t+(k+.5)*beat)
        if bi%8==7:
            for j in range(8): add(drum(.2+.04*j),t+2*beat+j*beat/4)
    for d,g in ((.19,.2),(.37,.1)): mix+=np.roll(mix,int(d*SR))*g
    mix=np.tanh(mix/np.percentile(np.abs(mix),99.5))*.85
    with wave.open('/tmp/m.wav','wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i','/tmp/m.wav','-b:a','56k',f'public/{name}.mp3'],check=True)
    print(name,round(total/SR,3),'giây')

C,D,E,G,A,c,d,e,g,a=60,62,64,67,69,72,74,76,79,81
def bar(*x): return list(x)
P1={
 'A':[bar((G,1),(A,.5),(c,.5),(d,1),(c,1)),bar((e,1.5),(d,.5),(c,1),(A,1)),bar((G,.5),(A,.5),(c,1),(A,.5),(G,.5),(E,1)),bar((G,3),(0,1)),
      bar((c,1),(d,.5),(e,.5),(g,1),(e,1)),bar((d,1.5),(e,.5),(d,.5),(c,.5),(A,1)),bar((G,.5),(A,.5),(c,.5),(d,.5),(e,1),(d,1)),bar((c,3),(0,1))],
 'B':[bar((e,.5),(e,.5),(g,1),(e,.5),(d,.5),(c,1)),bar((d,.5),(d,.5),(e,1),(d,.5),(c,.5),(A,1)),bar((c,1),(A,.5),(G,.5),(A,1),(c,1)),bar((d,3),(0,1)),
      bar((g,1),(a,.5),(g,.5),(e,1),(d,1)),bar((e,.5),(g,.5),(e,.5),(d,.5),(c,1),(A,1)),bar((G,1),(c,1),(d,.5),(e,.5),(d,1)),bar((c,2),(c,1),(0,1))]}
H1={'A':[36,45,41,43,36,41,43,36],'B':[36,41,45,43,36,45,43,36]}
song('nhac1',112,P1,H1,'AAB')
P2={
 'A':[bar((c,.5),(d,.5),(e,.5),(g,.5),(e,1),(c,1)),bar((d,.5),(e,.5),(d,.5),(c,.5),(A,2)),bar((A,.5),(c,.5),(d,.5),(e,.5),(d,1),(A,1)),bar((G,1),(G,.5),(A,.5),(G,2)),
      bar((e,.5),(g,.5),(a,1),(g,.5),(e,.5),(d,1)),bar((e,1),(d,.5),(c,.5),(d,1),(A,1)),bar((G,.5),(A,.5),(c,.5),(e,.5),(d,.5),(c,.5),(d,1)),bar((c,1),(G,1),(c,1),(0,1))]}
song('nhac2',126,P2,{'A':[36,45,41,43,36,45,43,36]},'AA')
