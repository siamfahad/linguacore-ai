import urllib.request,json,pathlib,concurrent.futures,os
models=json.loads(pathlib.Path("src/opus-models.json").read_text())
def download(t):
 m,f=t;dest=pathlib.Path('.models')/m['id']/f;dest.parent.mkdir(parents=True,exist_ok=True)
 if dest.exists():return
 try:
  with urllib.request.urlopen(f"https://huggingface.co/{m['id']}/resolve/{m['revision']}/{f}",timeout=90) as r,open(str(dest)+'.part','wb') as o:
   while chunk:=r.read(1024*1024):o.write(chunk)
  os.replace(str(dest)+'.part',dest);print('OK',m['id'],f,dest.stat().st_size,flush=True)
 except Exception as e:print('FAIL',m['id'],f,str(e)[:100],flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as e:list(e.map(download,[(m,f) for m in models.values() for f in ['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']]))
