"""Build a reproducible CC0-only six-language training corpus from Tatoeba.
No raw audio, no user data, no mixed-license sentence archives."""
import argparse, collections, hashlib, json, pathlib, tarfile, urllib.request, re, random, unicodedata
LANGS={"eng":"en","rus":"ru","ukr":"uk","pol":"pl","spa":"es","fra":"fr"}
BASE="https://downloads.tatoeba.org/exports/"
NAMES=["sentences_CC0.tar.bz2","links.tar.bz2"]
def download(cache,name):
    p=cache/name
    if not p.exists():
        cache.mkdir(parents=True,exist_ok=True)
        tmp=p.with_suffix(p.suffix+".part")
        with urllib.request.urlopen(BASE+name,timeout=90) as r,tmp.open("wb") as f:
            while chunk:=r.read(1024*1024):f.write(chunk)
        tmp.rename(p)
    return p
def lines(path,expected):
    with tarfile.open(path,"r|bz2") as tar:
        for m in tar:
            if m.isfile() and pathlib.PurePosixPath(m.name).name==expected:
                for row in tar.extractfile(m):
                    yield row.decode("utf8",errors="replace").rstrip("\r\n")
                return
    raise ValueError("Expected archive member absent: "+expected)
def sha(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        while b:=f.read(1024*1024):h.update(b)
    return h.hexdigest()
def build(cache,out,starter=8):
    files=[download(cache,n) for n in NAMES]
    s={}
    for line in lines(files[0],"sentences_CC0.csv"):
        bits=line.split("\t")
        if len(bits)!=4 or bits[1] not in LANGS:continue
        sid,lang,txt,_=bits
        txt=unicodedata.normalize("NFC",txt.strip())
        if 4<=len(txt)<=500 and "�" not in txt and not re.search(r"https?://|\b\S+@\S+\.\S+\b",txt):s[int(sid)]=(LANGS[lang],txt)
    print("Eligible CC0 sentences:",len(s),flush=True)
    parent={}
    def root(x):
        parent.setdefault(x,x)
        while parent[x]!=x:
            parent[x]=parent[parent[x]];x=parent[x]
        return x
    def union(a,b):
        a,b=root(a),root(b)
        if a!=b:parent[max(a,b)]=min(a,b)
    pairs=set()
    for line in lines(files[1],"links.csv"):
        bits=line.split("\t")
        if len(bits)!=2:continue
        a,b=map(int,bits)
        if a not in s or b not in s or a==b:continue
        union(a,b)
        if s[a][0]!=s[b][0]:pairs.add(tuple(sorted((a,b))))
    print("Eligible undirected aligned pairs:",len(pairs),flush=True)
    out.mkdir(parents=True,exist_ok=True)
    train=out/"train.jsonl";test=out/"heldout.jsonl";starterfile=out/"corpus-starter.jsonl"
    counts=collections.Counter();splitcounts=collections.Counter();startercounts=collections.Counter();heldsamples={}
    seen=set()
    with train.open("w",encoding="utf8") as tr,test.open("w",encoding="utf8") as te,starterfile.open("w",encoding="utf8") as st:
        for a,b in sorted(pairs):
            group=root(a)
            held=int(hashlib.sha256(str(group).encode()).hexdigest()[:8],16)%10==0
            for i,j in [(a,b),(b,a)]:
                src,x=s[i];tgt,y=s[j]
                key=(src,tgt,x,y)
                if key in seen:continue
                seen.add(key)
                direction=src+"-"+tgt
                row={"source":src,"target":tgt,"input":x,"output":y,"license":"CC0-1.0","source_id":i,"target_id":j,"dataset":"Tatoeba CC0","group":group}
                encoded=json.dumps(row,ensure_ascii=False)+"\n";counts[direction]+=1;splitcounts["heldout" if held else "train"]+=1
                (te if held else tr).write(encoded)
                if held and direction not in heldsamples and 15<=len(x)<=150 and 12<=len(y)<=180:heldsamples[direction]=row
                if not held and startercounts[direction]<starter:
                    st.write(encoded);startercounts[direction]+=1
    manifest={"description":"Real aligned Tatoeba sentences where both texts are individually present in the CC0 archive. Filtered to the six supported languages; duplicate pairs removed and linked groups held out deterministically. Public training data is not automatically approved memory.","source":"https://tatoeba.org/en/downloads","license":"CC0-1.0","total":sum(counts.values()),"directions":dict(sorted(counts.items())),"splits":dict(splitcounts),"starter":sum(startercounts.values()),"starter_directions":dict(sorted(startercounts.items())),"archives":{f.name:{"sha256":sha(f),"bytes":f.stat().st_size} for f in files}}
    (out/"corpus-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    (out/"heldout-sample.json").write_text(json.dumps(list(heldsamples.values()),ensure_ascii=False,indent=2)+"\n")
    print(json.dumps(manifest,indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--cache",default=".data");p.add_argument("--out",default="training-corpus");p.add_argument("--starter-per-direction",type=int,default=8);args=p.parse_args();build(pathlib.Path(args.cache),pathlib.Path(args.out),args.starter_per_direction)
