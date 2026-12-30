"""Optional larger Tatoeba corpus with CC-BY 2.0 FR attribution per sentence.
Do not use attribution-free export; keep IDs, authors, links and license metadata."""
import argparse, bz2, collections, hashlib, heapq, json, pathlib, urllib.request, unicodedata, re
from corpus import LANGS, BASE, download, lines, sha
def build(cache,out,cap):
    records={};archives={}
    for code,lang in LANGS.items():
        n=code+"_sentences_detailed.tsv.bz2";p=cache/n
        if not p.exists():
            cache.mkdir(exist_ok=True,parents=True)
            with urllib.request.urlopen(BASE+"per_language/"+code+"/"+n,timeout=90) as r,p.with_suffix(".part").open("wb") as f:
                while chunk:=r.read(1024*1024):f.write(chunk)
            p.with_suffix(".part").rename(p)
        archives[n]={"sha256":sha(p),"bytes":p.stat().st_size}
        with bz2.open(p,"rt",encoding="utf8",errors="replace") as f:
            for line in f:
                bits=line.rstrip("\r\n").split("\t")
                if len(bits)!=6 or bits[1]!=code:continue
                sid,_,txt,author,*_=bits
                txt=unicodedata.normalize("NFC",txt.strip())
                if author not in ("","\\N") and 12<=len(txt)<=200 and "�" not in txt and not re.search(r"https?://|\b\S+@\S+\.\S+\b",txt):
                    records[int(sid)]=(lang,txt,author)
        print(code,"loaded",len(records),flush=True)
    path=download(cache,"links.tar.bz2");archives[path.name]={"sha256":sha(path),"bytes":path.stat().st_size}
    heaps=collections.defaultdict(list);available=collections.Counter()
    for line in lines(path,"links.csv"):
        parts=line.split("\t")
        if len(parts)!=2:continue
        a,b=map(int,parts)
        if a>=b or a not in records or b not in records:continue
        x,y=records[a],records[b]
        if x[0]==y[0]:continue
        key="-".join(sorted([x[0],y[0]]));available[key]+=1
        score=int.from_bytes(hashlib.blake2b(f"{a}:{b}".encode(),digest_size=8).digest(),"big")
        heap=heaps[key];item=(-score,a,b)
        if len(heap)<cap:heapq.heappush(heap,item)
        elif item>heap[0]:heapq.heapreplace(heap,item)
    # Group sampled linked sentences before split; exact text duplicates grouped too.
    parent={}
    def root(a):
        parent.setdefault(a,a)
        while parent[a]!=a:parent[a]=parent[parent[a]];a=parent[a]
        return a
    def union(a,b):
        a,b=root(a),root(b)
        if a!=b:parent[max(a,b)]=min(a,b)
    chosen=[(a,b) for h in heaps.values() for _,a,b in h];text_ids={}
    for a,b in chosen:
        union(a,b)
        for i in [a,b]:
            key=records[i][:2]
            if key in text_ids:union(i,text_ids[key])
            else:text_ids[key]=i
    out.mkdir(parents=True,exist_ok=True);counts=collections.Counter();splits=collections.Counter();seen=set();starter=collections.Counter()
    with (out/"train.jsonl").open("w",encoding="utf8") as tr,(out/"heldout.jsonl").open("w",encoding="utf8") as te,(out/"starter.jsonl").open("w",encoding="utf8") as st:
        for a,b in sorted(chosen):
            group=root(a);held=int(hashlib.sha256(str(group).encode()).hexdigest()[:8],16)%10==0
            for i,j in [(a,b),(b,a)]:
                src,x,author=records[i];tgt,y,author2=records[j];key=(src,tgt,x,y)
                if key in seen:continue
                seen.add(key);direction=src+"-"+tgt
                row={"source":src,"target":tgt,"input":x,"output":y,"source_id":i,"target_id":j,"source_author":author,"target_author":author2,"source_url":f"https://tatoeba.org/en/sentences/show/{i}","target_url":f"https://tatoeba.org/en/sentences/show/{j}","license":"CC-BY-2.0-FR","license_url":"https://creativecommons.org/licenses/by/2.0/fr/","dataset":"Tatoeba attributed","group":group}
                encoded=json.dumps(row,ensure_ascii=False)+"\n";(te if held else tr).write(encoded)
                counts[direction]+=1;splits["heldout" if held else "train"]+=1
                if not held and starter[direction]<10:st.write(encoded);starter[direction]+=1
    manifest={"license":"CC-BY-2.0-FR","terms":"https://tatoeba.org/en/terms_of_use","total":sum(counts.values()),"directions":dict(sorted(counts.items())),"splits":dict(splits),"starter":sum(starter.values()),"available_undirected_links":dict(available),"archives":archives,"description":"Attributed Tatoeba sentence links sampled deterministically per language pair. Each row retains both contributor names, original sentence URLs and license. No human verification by LinguaCore."}
    (out/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n");print(json.dumps(manifest,indent=2),flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--cache",default=".data");p.add_argument("--out",default="training-attributed");p.add_argument("--cap",type=int,default=1000);a=p.parse_args();build(pathlib.Path(a.cache),pathlib.Path(a.out),a.cap)
