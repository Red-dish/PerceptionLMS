"""MAI600 course assistant model: stock Qwen/Qwen3.5-4B on one Modal GPU (L4, else A10 or L40S).

The LMS API (AWS Lambda) builds the prompt from approved unit documents and POSTs it here.
This service only generates text; it never sees student records.

One-time setup (from this folder, with the Modal CLI signed in):
    modal run serve.py::download          # copy the weights into the Modal Volume once
    modal deploy serve.py                 # deploy; prints the endpoint URL
Create a proxy auth token in the Modal dashboard (Settings > Proxy Auth Tokens) and give its
key and secret to the API as MODAL_KEY and MODAL_SECRET, with the URL as MODAL_CHAT_URL.

Before a rehearsal or the demo, wake it up (the first start loads the model, about 1-3 min):
    modal run serve.py::warm      (wakes the deployed app)

Cost: the container scales to zero after SCALEDOWN_SECONDS idle; an L4 is about $0.80/hour
while running. Set a workspace spending limit in the Modal dashboard as a backstop.
"""

import modal

MODEL_ID = "Qwen/Qwen3.5-4B"
MODEL_DIR = "/models/Qwen3.5-4B"
SCALEDOWN_SECONDS = 5 * 60
MAX_MODEL_LEN = 16_384

app = modal.App("mai600-assistant")
weights = modal.Volume.from_name("mai600-qwen", create_if_missing=True)

download_image = modal.Image.debian_slim(python_version="3.12").uv_pip_install("huggingface_hub[hf_xet]>=0.34")
serve_image = modal.Image.debian_slim(python_version="3.12").uv_pip_install("vllm>=0.17", "fastapi[standard]")


@app.function(image=download_image, volumes={"/models": weights}, timeout=60 * 60)
def download():
    """Copy the stock model weights from Hugging Face into the Volume, once."""
    from huggingface_hub import snapshot_download

    snapshot_download(MODEL_ID, local_dir=MODEL_DIR, ignore_patterns=["*.pt", "*.bin"])
    weights.commit()
    print(f"Saved {MODEL_ID} to the mai600-qwen volume at {MODEL_DIR}")


@app.cls(
    image=serve_image,
    # L4 first (cheapest, ~$0.80/h); if Modal has none free, fall back to A10 (~$1.10/h) then L40S.
    gpu=["L4", "A10", "L40S"],
    volumes={"/models": weights},
    scaledown_window=SCALEDOWN_SECONDS,
    min_containers=0,
    timeout=10 * 60,
)
class Assistant:
    @modal.enter()
    def load(self):
        """Load the model once per container, from the Volume (no download at start-up)."""
        from vllm import LLM

        self.llm = LLM(
            model=MODEL_DIR,
            max_model_len=MAX_MODEL_LEN,
            gpu_memory_utilization=0.90,
            limit_mm_per_prompt={"image": 0, "video": 0},  # text only
        )

    def _generate(self, messages: list[dict], max_tokens: int) -> str:
        from vllm import SamplingParams

        params = SamplingParams(temperature=0.0, max_tokens=min(max_tokens, 800))
        output = self.llm.chat(
            messages,
            params,
            chat_template_kwargs={"enable_thinking": False},  # answer directly, no long reasoning
        )
        return output[0].outputs[0].text

    @modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
    def chat(self, body: dict) -> dict:
        """{"messages": [{"role": ..., "content": ...}], "max_tokens": 400} -> {"text": ...}"""
        messages = body.get("messages") or []
        if not messages:
            return {"text": ""}
        return {"text": self._generate(messages, int(body.get("max_tokens", 400))), "model": MODEL_ID}

    @modal.method()
    def ping(self) -> str:
        return self._generate([{"role": "user", "content": "Reply with the single word: ready"}], 5)


@app.local_entrypoint()
def warm():
    """Wake the DEPLOYED assistant (not a temporary copy), so the demo's first question is fast."""
    deployed = modal.Cls.from_name("mai600-assistant", "Assistant")
    print("Waking the deployed assistant (first start loads the model)...")
    print("Model says:", deployed().ping.remote())
