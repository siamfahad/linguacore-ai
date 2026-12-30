# Local LoRA training
Export reviewed translation pairs from Learning Lab. These contain source and target text and should be handled privately. Never upload private datasets to GitHub. Training only uses explicit verified pairs; model outputs are not automatically training data. Long-document pairs need human alignment before training.

```sh
python training/train.py linguacore-approved.jsonl --prepare-only
python -m pip install -r training/requirements.txt
python training/train.py linguacore-approved.jsonl --out training-output
```

The first command validates the data and splits distinct source groups into training and held-out evaluation, without model training. The second installs dependencies. The third downloads the MIT-licensed M2M100 base model, scores the held-out data, trains actual LoRA adapter weights using PyTorch, and scores again. It saves the adapter and raw benchmark. GPU or substantial CPU time and disk space are needed. No hosted training or API fees are required; hardware/electricity remain your responsibility.

At least 20 verified pairs and 10 unique source texts are required as a smoke floor, not a recommendation for sufficient data. Use larger high-quality parallel data, check licensing, avoid leak and duplication, and evaluate independently for tone and meaning. Do not treat a higher overlap score as proof of improved quality. New checkpoints are not deployed automatically; review, merge and export to ONNX and benchmark browser performance before release. This script has been tested in prepare-only mode; the neural training stage has not been executed in the deployment environment.
