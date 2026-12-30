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
