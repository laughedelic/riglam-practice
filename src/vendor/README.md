# Code from elsewhere

Copied here because neither project is published as a package. Not linted; change as little as possible, and list each change below.

| Folder | From | License |
|---|---|---|
| `mesm-tts/` | [mesmertech/mesm-tts](https://huggingface.co/mesmertech/mesm-tts) at `ddaed5ab` (`web/pv/engine`, `web/pv/flow.mjs`, `web/v2/frontend`) | Apache-2.0 (`LICENSE`, `NOTICE`) |
| `kale-tts/` | [KaleComputer/kale-tts-1-tiny](https://huggingface.co/KaleComputer/kale-tts-1-tiny) at `ceb60829` (`js/`, `frontend/`) | Apache-2.0 (`LICENSE`, `THIRD_PARTY_NOTICES.md`); `frontend/dizione` Apache-2.0 (its own `LICENSE`) |

Changes:

- both: the branches for Node are removed (reading files, `onnxruntime-node`).
- `mesm-tts/misaki_lite.mjs`: a word outside the lexicon goes to `unknown.mjs` (ours) in place of eSpeak NG, which is not included.
- `kale-tts/js/kale-tts.mjs`: the caller passes `ort`, and the full addresses of the model and of the front end; the British front end is a static import.
