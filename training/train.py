"""Train a real M2M100 LoRA adapter locally on explicitly approved translation pairs."""
import argparse, hashlib, json, random, re, pathlib
LANGS = {"en","ru","uk","pl","es","fr"}
BASE = "facebook/m2m100_418M"
def prepare(path, seed=42):
    rows = []
    seen = set()
    for n, line in enumerate(pathlib.Path(path).read_text(encoding="utf8").splitlines(), 1):
        if not line.strip(): continue
        r = json.loads(line)
        a,b,x,y = (r.get(k) for k in ("source","target","input","output"))
        if a not in LANGS or b not in LANGS or a == b or not isinstance(x,str) or not isinstance(y,str) or not x.strip() or not y.strip():
            raise ValueError(f"Invalid record at line {n}")
        x,y = x.strip(),y.strip()
        # Long document pairs must be manually aligned to smaller segments.
        if len(x)>1400 or len(y)>3000: raise ValueError(f"Line {n}: align long document pairs before training.")
        key = (a,b,x)
        if key in seen: continue
        seen.add(key)
        rows.append(dict(source=a,target=b,input=x,output=y,group=r.get("group")))
    groups = {}
    for r in rows:
        key=("linked",str(r["group"])) if r.get("group") is not None else (r["source"]," ".join(r["input"].casefold().split()))
        groups.setdefault(key,[]).append(r)
    if len(rows)<20 or len(groups)<10: raise ValueError("At least 20 verified pairs and 10 unique source texts required; more is strongly recommended.")
    keys = list(groups); random.Random(seed).shuffle(keys)
    holdout = set(keys[:max(2,round(len(keys)*.2))])
    train = [r for k in keys if k not in holdout for r in groups[k]]
    test = [r for k in keys if k in holdout for r in groups[k]]
    return train,test
def char_f(ref,hyp):
    from collections import Counter
    ref,hyp = re.sub(r"\s+","",ref.lower()),re.sub(r"\s+","",hyp.lower())
    scores=[]
    for n in range(1,7):
        a=Counter(ref[i:i+n] for i in range(len(ref)-n+1));b=Counter(hyp[i:i+n] for i in range(len(hyp)-n+1))
        if not a or not b:continue
        m=sum((a&b).values());p=m/sum(b.values());r=m/sum(a.values())
        scores.append(5*p*r/(4*p+r) if p+r else 0)
    return round(100*sum(scores)/len(scores),2) if scores else 0
def main():
    p=argparse.ArgumentParser()
    p.add_argument("dataset");p.add_argument("--out",default="training-output")
    p.add_argument("--prepare-only",action="store_true");p.add_argument("--ep",type=int,default=2)
    p.add_argument("--seed",type=int,default=42);p.add_argument("--cpu",action="store_true");p.add_argument("--base",default=BASE);p.add_argument("--heldout",help="Separate pre-split held-out JSONL. Never train on this file.")
    args=p.parse_args()
    train,test=prepare(args.dataset,args.seed)
    if args.heldout:
        train=train+test;test=[json.loads(line) for line in pathlib.Path(args.heldout).read_text(encoding="utf8").splitlines() if line.strip()]
        if not test:raise ValueError("Empty held-out set")
        group_ids={r.get("group") for r in train if r.get("group") is not None}
        if any(r.get("group") in group_ids for r in test):raise ValueError("Linked-group train/test leakage")
        keys={(r["source"],r["input"].strip().casefold()) for r in train}
        if any((r["source"],r["input"].strip().casefold()) in keys for r in test):raise ValueError("Source train/test leakage")
    print(json.dumps({"train_pairs":len(train),"held_out_pairs":len(test),"training_performed":False}))
    if args.prepare_only:return
    import torch
    from transformers import M2M100ForConditionalGeneration, M2M100Tokenizer
    from peft import LoraConfig, get_peft_model, TaskType
    torch.manual_seed(args.seed)
    rng=random.Random(args.seed)
    device="cpu" if args.cpu or not torch.cuda.is_available() else "cuda"
    tok=M2M100Tokenizer.from_pretrained(args.base)
    base=M2M100ForConditionalGeneration.from_pretrained(args.base).to(device)
    def tensors(r):
        tok.src_lang=r["source"];tok.tgt_lang=r["target"]
        x=tok(r["input"],return_tensors="pt")
        y=tok(text_target=r["output"],return_tensors="pt")
        if x["input_ids"].shape[-1]>480 or y["input_ids"].shape[-1]>480:raise ValueError("Token limit exceeded; align and shorten the pair.")
        return {k:v.to(device) for k,v in x.items()},y["input_ids"].to(device)
    def evaluate(model):
        model.eval();rows=[]
        with torch.no_grad():
            for r in test:
                x,_=tensors(r)
                ids=model.generate(**x,forced_bos_token_id=tok.get_lang_id(r["target"]),max_new_tokens=480,num_beams=3)
                hyp=tok.batch_decode(ids,skip_special_tokens=True)[0]
                rows.append({**r,"prediction":hyp,"chrF":char_f(r["output"],hyp)})
        return {"mean_chrF":sum(r["chrF"] for r in rows)/len(rows),"rows":rows}
    before=evaluate(base)
    model=get_peft_model(base,LoraConfig(task_type=TaskType.SEQ_2_SEQ_LM,r=8,lora_alpha=16,lora_dropout=.05,target_modules=["q_proj","v_proj"]))
    optimizer=torch.optim.AdamW((p for p in model.parameters() if p.requires_grad),lr=1e-4)
    losses=[]
    for epoch in range(args.ep):
        model.train();rng.shuffle(train)
        for r in train:
            x,labels=tensors(r);optimizer.zero_grad();loss=model(**x,labels=labels).loss
            loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.0);optimizer.step()
            losses.append(float(loss.detach().cpu()))
        print(json.dumps({"epoch":epoch+1,"last_loss":losses[-1]}))
    after=evaluate(model)
    out=pathlib.Path(args.out);out.mkdir(parents=True,exist_ok=True)
    model.save_pretrained(out/"adapter");tok.save_pretrained(out/"adapter")
    report={"base":BASE,"device":device,"train_pairs":len(train),"held_out_pairs":len(test),"losses":losses,"before":before,"after":after,"dataset_sha256":hashlib.sha256(pathlib.Path(args.dataset).read_bytes()).hexdigest(),"improved_smoke_metric":after["mean_chrF"]>before["mean_chrF"],"deployment":"not automatically released; validate with independent data and convert to ONNX"}
    (out/"evaluation.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
    print(json.dumps({"before":before["mean_chrF"],"after":after["mean_chrF"],"output":str(out)}))
if __name__=="__main__":main()
