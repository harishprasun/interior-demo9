import sys, os, subprocess, concurrent.futures as cf, io
sys.path.insert(0, '/tmp/w/build')
from catalog import P
from PIL import Image
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
HERO = {"living-01","kitchen-03","bedroom-02","living-09","office-03","comm-02","living-05","kitchen-01"}
SIZES = [(1200,900),(960,960),(720,900),(1920,800)]
HSIZES = [(1920,1080),(1200,1600),(750,1334)]
def url(src, id, w, h):
    if src == 'u':
        q = f"w={w}&fit=crop&crop=entropy&q=80&fm=jpg" + (f"&h={h}" if h else "")
        return f"https://images.unsplash.com/photo-{id}?{q}"
    q = f"auto=compress&cs=tinysrgb&w={w}" + (f"&h={h}&fit=crop" if h else "")
    return f"https://images.pexels.com/photos/{id}/pexels-photo-{id}.jpeg?{q}"
def job(args):
    name, src, id, w, h = args
    fn = f"{OUT}/{name}-{w}x{h}.webp" if h else f"{OUT}/{name}-full.webp"
    if os.path.exists(fn): return None
    data = subprocess.run(["curl","-sfL","-m","60",url(src,id,w,h)],capture_output=True).stdout
    if not data: return f"FAIL {name} {w}x{h}"
    im = Image.open(io.BytesIO(data)).convert("RGB")
    if h and im.size != (w,h):
        # cover-crop to exact size
        r = max(w/im.width, h/im.height); im = im.resize((round(im.width*r), round(im.height*r)), Image.LANCZOS)
        l=(im.width-w)//2; t=(im.height-h)//2; im = im.crop((l,t,l+w,t+h))
    if not h and im.width > 1600:
        im = im.resize((1600, round(im.height*1600/im.width)), Image.LANCZOS)
    im.save(fn, "WEBP", quality=72, method=5)
    return None
jobs=[]
for name, src, id, alt, cats in P:
    for w,h in SIZES: jobs.append((name,src,id,w,h))
    jobs.append((name,src,id,1600,None))
    if name in HERO:
        for w,h in HSIZES: jobs.append((name,src,id,w,h))
with cf.ThreadPoolExecutor(12) as ex:
    for r in ex.map(job, jobs):
        if r: print(r)
print("done", len(jobs))
