# LinguaCore AI

Local-first, open-weight neural translation for English, Russian, Ukrainian, Polish, Spanish and French (30 directions). No paid inference API, account, or token billing. The public website runs the model on the visitor's device; it is **not** an always-on cloud inference API.

## Run
Node.js 22+ and npm:
```sh
npm ci
npm run dev
npm test
npm run build
```
Open the local Vite URL. Choose a language pair, paste up to 1,400 characters and translate. Neural models are downloaded from Hugging Face at pinned revisions and cached by the browser when supported. The default route uses quantized Marian models (~107–113 MB per leg) where available; other routes use M2M100 (~632 MB). Non-English routes may pivot via English, with possible semantic loss. WebGPU is experimental; WASM is supported as a fallback. Longer tokenized paragraphs must be split. Optional Qwen editor (~512 MB) produces a separate, unverified suggestion, never a replacement. No model weights are bundled in Git.

## Design
React, TypeScript, Vite, Transformers.js, ONNX Runtime, Web Workers, WebGPU/WASM, Node.js HTTP, SQLite.
- Paragraph-level sequence-to-sequence inference; no sentence substitution or hosted LLM.
- Conservative source cleanup (English abbreviation expansion, Unicode and punctuation normalization).
- Emotion preservation is a goal, not a guarantee: model can misread gender, register, negation, affection or omit clauses. Check consequential results.
- Model cards and pinned licenses: [M2M100 MIT](https://huggingface.co/facebook/m2m100_418M), [Qwen2.5 Apache-2.0](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), [Marian OPUS](https://huggingface.co/Helsinki-NLP). See src/opus-models.json for exact converted revisions and upstream license labels, including attribution for ru-en CC-BY-4.0. Upstream weights retain their respective licenses.
- The original small multilingual reference set and editing guidance are released under CC0 (see resources/LICENSE.md); no copyrighted grammar books or personal messages ingested. No new model training or fine-tuning.

## Benchmark
`public/benchmark-baseline.json` contains actual CPU q8 multilingual model outputs; `public/benchmark.json` contains actual routed inference. Each direction uses one parallel two-sentence example. Character F2 is an approximate n-gram comparison, not a human quality grade. Latency includes loading where applicable, excludes network downloads (weights prepared locally). This is a smoke evaluation, not comprehensive or a guarantee of human-level quality. The original editor produced an incorrect output; the report preserves it. Rerun with locally downloaded models in .models/ using pinned manifest revisions (download scripts in scripts/), then `npm run benchmark`.

## Developer API (self-hosted)
```sh
export LINGUACORE_ADMIN_SECRET="$(openssl rand -hex 32)"
npm run server
```
Default bind: http://127.0.0.1:8787. Set PORT, HOST, LINGUACORE_DB, LOCAL_MODELS and CORS_ORIGINS as needed. For internet use, provision your own machine, HTTPS reverse proxy, persistence, firewall and monitoring. Never expose the admin secret in client source or Git. Only allow trusted origins. Node CPU downloads models on first use if LOCAL_MODELS is unset. The server is single-worker with max 5 requests/min/key; use a queue in production. No provider API tokens are consumed.

```sh
curl http://127.0.0.1:8787/v1/keys -X POST \
 -H "Authorization: Bearer $LINGUACORE_ADMIN_SECRET" \
 -H "Content-Type: application/json" -d '{"name":"My app"}'
```
Copy the returned key once; stored SHA-256 hash only.
```js
import {LinguaCoreAPI} from './src/sdk.mjs';
const api = new LinguaCoreAPI({baseUrl:'http://127.0.0.1:8787',apiKey:process.env.LINGUACORE_API_KEY});
console.log(await api.translate({text:'I miss you.',source:'en',target:'fr',correct:true}));
```
Browser SDK: import LinguaCoreClient from src/sdk.mjs using a Vite-compatible bundler, call translate with the same request, dispose when finished. No key required for local inference.

| Route | Authorization |
|---|---|
| GET /health, GET /v1/models | none |
| POST /v1/translate | independent API key |
| GET /v1/keys, POST /v1/keys, DELETE /v1/keys/:id | administrator secret |

## Zero-cost hosting research
- Vercel Hobby is appropriate for static frontend hosting subject to fair use. Serverless functions have memory, bundle, timeout and usage restrictions; do not assume these large weights can serve reliably for free. [Limits](https://vercel.com/docs/functions/limitations)
- Hugging Face Spaces free CPU hardware exists, but sleeps and current account eligibility/creation restrictions apply. [Overview](https://huggingface.co/docs/hub/spaces-overview)
- Cloudflare Workers AI offers daily free allocation, not unlimited inference; model coverage and cost vary. [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Self-host on existing hardware for independent REST inference; power/network cost and uptime are yours. No paid plan enabled; no paid inference endpoint connected. Public browser inference relies on visitor compute, internet, model host availability and cache; server availability is not guaranteed. No 24/7 zero-dollar cloud API is claimed.

## Verified smoke tests
- Actual production browser (WASM): English “I hope you are happy.” → Russian “Надеюсь, ты счастлива.”, 17.7 seconds including model load. The model assumed feminine gender, demonstrating the ambiguity limitation. WebGPU failed to acquire an adapter in this browser; WASM is the default.
- Local real CPU REST test: English “I hope you are happy.” → French “J'espère que vous êtes heureux.”; /health, unauthorized request rejection, key creation, authenticated inference and revocation passed. Run `node scripts/api-smoke.mjs` with prefetched weights.

Routed smoke benchmark: 30/30 directions returned model output without exceptions, mean character F2 60.6/100, median local CPU latency 5.78 s. Direct M2M100 baseline: 30/30, mean 61.9/100. The compact routed models reduce typical download size but did not improve mean score in this test; both produced omissions or meaning errors. These are real outputs and explicitly not production-grade quality validation.

The second Qwen editor test also failed semantic preservation (it answered with an unrelated question instead of editing). Its output is preserved in the raw benchmark; the feature is optional, labelled unreliable, and never replaces the actual translation. The user should not rely on it to correct grammar faithfully.

# Version 2 — conversations and adaptive memory
The primary UI is now a threaded translator: type a message (Enter to send, Shift+Enter to insert a newline), choose source/target direction, and receive real neural output incrementally as document sections finish. Prior messages remain visible but are not passed as model context. The new design uses an ivory/blue editorial brand with a dedicated logo/favicon. The original developer API remains self-hosted.

- Desktop: selected compact model(s) begin preparing automatically after the app loads; large fallback routes, mobile or data-saving connections defer until needed. Browsers may evict cached weights. Inference speed depends on hardware, downloads and model size.
- Upload UTF-8 text documents up to 400,000 characters. Segment into smaller blocks; document results are independently translated, so cross-section context is limited. A 50,000-word synthetic document passed segmentation tests (not an actual full-model 50k-word translation).
- Coverage retry: when a paragraph output has fewer sentences than its source, retry source sentences independently and keep the retry only if it improves sentence coverage. Numeric and sentence-count diagnostics are heuristic, not semantic proof. This may trade discourse context and latency for fewer missing sentences.
- Approve or correct a result explicitly to store it in private IndexedDB memory. Repeated input with the same language direction and tone uses that approved translation immediately; document chunks can reuse individually approved matches. No unreviewed messages are recorded in training data or shared with other users. Export and delete your data in Learning Lab. Memory is exact-match, not semantic similarity or neural weight training.
- Optional tone editing remains experimental, only for single sections and not automatically applied. The tone setting influences that suggestion and memory key, not the baseline neural translator.
- Run local LoRA fine-tuning via [training/README.md](training/README.md) with exported verified data. Data preparation was tested; actual new model training has not run here. The output adapter requires evaluation and ONNX conversion before web integration.

## V2 measured smoke test
The same 30-direction CPU reference set was rerun without simulated outputs. V1 character-F2 mean 60.6, V2 83.2; sentence coverage retry triggered on 28/30 routes. No inference failures in either. A broken-English emotional example retained the previously omitted final sentence; the optional editor attempt was rejected. This is a small, repeated benchmark and not an independent comprehensive quality study. Full outputs: public/benchmark-v2.json. Reproduce with `npm run benchmark` and prefetched weights. Tests include 50,000-word segmentation, memory key isolation and sentence/number diagnostics.

## V3 voice conversations and corpus preparation
Click the microphone to open voice preferences; enable auto-send to translate recognized text immediately, or review and edit the transcript first. Read completed replies aloud or use the Listen button. Speech uses the device's available native speech voices; local-only recognition is the default and local voice availability varies. Browser speech services (possibly remote audio/text processing) require explicit opt-in. No LinguaCore voice recordings are retained, and only explicitly approved text is added to private translation memory. The conversation remains a translator, not a general voice chatbot.

Learning Lab includes documented CC0 training data and a corpus construction pipeline; see training/README.md. Actual CC0 extraction: 336 pairs across 12 directed language pairs, 320 training and 16 held-out. The six original model languages remain supported, irrespective of corpus coverage; corpus availability does not mean models were retrained on that corpus. Additional CC-BY attributed data can be prepared using training/attributed_corpus.py. No private text or microphone data is included in these public datasets.

### Corpus expansion and actual training experiment
- Attributed Tatoeba: 30,000 sampled directed pairs (1,000 in each of all 30 language directions), 26,886 train and 3,114 group-held-out pairs. Each record retains contributor and sentence attribution, CC-BY-2.0-FR license and original URLs. The verified manifest is in public/corpus-attributed-manifest.json. The reproducible command is `python training/attributed_corpus.py --cap 1000`. No claim of human validation.
- Real CPU LoRA run: 24 CC0 training pairs, six separately held-out examples, one epoch. M2M100 base pinned revision 55c2e61bbf05dfb8d7abccdc3fae6fc8512fd636. Held-out character-F2 before 58.255, after 57.575. The adapter was NOT deployed because it did not improve this small test. The currently deployed browser engine remains unchanged. Reproduce using training/cc0-smoke-train.jsonl and training/cc0-smoke-heldout.jsonl, --ep 1 --cpu, and the pinned upstream model. Full raw outputs are in public/training-smoke-evaluation.json.
- Actual six-example CC0 browser-model routing evaluation character-F2 mean 76.27 (public/corpus-evaluation.json), not directly comparable to the M2M100-only adapter trial.

### V4: source detection and private microphone fallback

The conversation UI detects likely source-language mistakes from compact character and word frequency profiles, including common Russian/Ukrainian romanization. When the detected source equals the selected target, the direction reverses and the message states the detected language. Turn off automatic detection in Preferences to retain manual direction. Short, mixed-language, and ambiguous inputs can be misclassified. Romanization uses a limited lexicon, not a general transliteration model. The router rejects malformed/script-mismatched output and can retry with the multilingual model; this does not guarantee semantic correctness.

Profiles are derived from the attributed Tatoeba training split (CC BY 2.0 FR); original source/author metadata is retained in the reproducible attributed corpus from `training/attributed_corpus.py`. Build profiles with `python scripts/build-language-profiles.py`. See `public/corpus-attributed-manifest.json` for attribution and corpus details. No user conversations are used.

Private microphone mode now records up to 30 seconds locally, resamples to 16 kHz, and runs multilingual Xenova/whisper-tiny (Apache 2.0, pinned revision 5332fcc35e32a33b86612b9a57a89be7906102b1), approximately 44 MB of model files plus runtime. It does not send audio to a server. Browser microphone access and local memory are required; the first use downloads model weights. Browser-provider recognition remains an explicit opt-in. Voice playback still uses device voices. See `public/regression-v4.json` for actual CPU regression outputs.
