import os, urllib.request, pathlib, concurrent.futures
models=[('Xenova/m2m100_418M','9c374f0b7aca709787cea97b047bfbbd1559d177',['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx']),('onnx-community/Qwen2.5-0.5B-Instruct','22942cb7d7ba4cc81bb4673549ca4d4614469b5e',['config.json','generation_config.json','tokenizer.json','tokenizer_config.json','onnx/model_quantized.onnx'])]
def download(t):
 m,rev,f=t; dest=pathlib.Path('.models')/m/f; dest.parent.mkdir(parents=True,exist_ok=True)
 try:
  if dest.exists(): return
  with urllib.request.urlopen(f'https://huggingface.co/{m}/resolve/{rev}/{f}',timeout=90) as r, open(str(dest)+'.part','wb') as o:
   while chunk:=r.read(1024*1024): o.write(chunk)
  os.replace(str(dest)+'.part',dest);print('OK',m,f,dest.stat().st_size,flush=True)
 except Exception as e: print('FAILED',m,f,str(e)[:220],flush=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex: list(ex.map(download,[(m,rev,f) for m,rev,files in models for f in files]))
