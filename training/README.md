# Local LoRA training
Export reviewed translation pairs from Learning Lab. These contain source and target text and should be handled privately. Never upload private datasets to GitHub. Training only uses explicit verified pairs; model outputs are not automatically training data. Long-document pairs need human alignment before training.

```sh
python training/train.py linguacore-approved.jsonl --prepare-only
python -m pip install -r training/requirements.txt
python training/train.py linguacore-approved.jsonl --out training-output
```

The first command validates the data and splits distinct source groups into training and held-out evaluation, without model training. The second installs dependencies. The third downloads the MIT-licensed M2M100 base model, scores the held-out data, trains actual LoRA adapter weights using PyTorch, and scores again. It saves the adapter and raw benchmark. GPU or substantial CPU time and disk space are needed. No hosted training or API fees are required; hardware/electricity remain your responsibility.

At least 20 verified pairs and 10 unique source texts are required as a smoke floor, not a recommendation for sufficient data. Use larger high-quality parallel data, check licensing, avoid leak and duplication, and evaluate independently for tone and meaning. Do not treat a higher overlap score as proof of improved quality. New checkpoints are not deployed automatically; review, merge and export to ONNX and benchmark browser performance before release. Both prepare-only and actual CPU training stages were executed on a small licensed dataset. See the raw smoke result below.

## Build a licensed corpus automatically
```sh
python training/corpus.py
python training/attributed_corpus.py --cap 1000
```
The CC0 script downloads the Tatoeba CC0 sentence archive plus translation links, includes only pairs whose two sentences are in the CC0 archive, removes duplicates, and splits linked groups. The attributed script samples up to 1000 undirected links per pair using per-language detailed archives; it retains both source and target contributor names, original sentence URLs, and CC-BY-2.0-FR license metadata. Keep the attribution with any dataset redistribution and review applicable terms. Neither script guarantees linguistic correctness; check coverage and sample quality before training. The second script can be configured with a higher cap subject to storage and compute. Do not train on the held-out file.

```sh
python training/train.py training-corpus/train.jsonl --heldout training-corpus/heldout.jsonl --prepare-only
python training/train.py training-corpus/train.jsonl --heldout training-corpus/heldout.jsonl --ep 2
```
For a local model checkpoint, use `--base path/to/model`. The training command will use the explicit held-out evaluation file and reject source or linked-group overlap. Training on huge datasets requires sufficient hardware and time. Do not upload private data or automatically deploy an unevaluated adapter.


Actual smoke test: 24 CC0 training pairs, six held-out examples, one epoch on CPU using pinned M2M100 revision 55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636. Character F2 decreased from 58.255 to 57.575. The unpromising adapter was not deployed. Reproduce using cc0-smoke-train.jsonl, cc0-smoke-heldout.jsonl, --ep 1 --cpu. See ../public/training-smoke-evaluation.json. The 30,000-pair attributed dataset was prepared, not trained in full.
