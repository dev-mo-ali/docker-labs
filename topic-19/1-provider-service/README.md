# Topic 19 – Lab 1: a chatbot on your own machine (the `provider` service)

Slides: https://devops-corse.pages.dev/docker/docker#docker-ai

**Docker Model Runner** (DMR) pulls language models from Docker Hub like images and
serves them through an API that looks like OpenAI's. In this lab you run a model, call
it from the terminal, and then start a small chat app that uses it. No cloud account,
no API key, and your questions never leave your machine.

The Compose file declares the model the **older way**, as the course slides do: a
service with `provider: type: model`. [Lab 2](../2-models-element/README.md) runs the
same app the newer way, with the top-level `models:` element.

```
 containers                                                    outside the containers
┌──────────────────────────────────────────────┐              ┌─────────────────────────┐
│ browser ─► localhost:19180 ─► frontend:80    │              │ Docker Model Runner     │
│                               (nginx)        │              │ (llama.cpp, GPU or CPU) │
│                                 │ /api/      │              │                         │
│                               backend:8000 ──┼─────────────►│ ai/gemma3:1B-Q4_K_M     │
│                               (Flask)        │ model-runner │                         │
└──────────────────────────────────────────────┘ .docker      └─────────────────────────┘
                                                 .internal
```

The model is **not** in a container: it needs direct access to the GPU, and containers
can only use NVIDIA GPUs, with extra setup.

**The model:** the slides use `ai/gemma3:4B-Q4_K_M`. This lab uses its little brother
`ai/gemma3:1B-Q4_K_M`, which is a third of the download and answers in seconds on a
CPU. It makes more mistakes: don't trust its facts.

## Files

| File | What it is |
|---|---|
| `request.json` | a question for the API (step 4) |
| `compose.yaml` | `frontend`, `backend` and the model as a `provider` service |
| `.env` | the model name |
| `backend/`, `frontend/` | the Flask API and the chat page |

## Before you start

**Needs:** a recent Docker Desktop (4.41 or newer), about 1 GB of disk for the model,
and an internet connection for the first download. A GPU is optional.

Open the terminal in the `topic-19` folder, then go into the lab folder:

```bash
cd 1-provider-service
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-19`.

## 1. Turn on Model Runner

Docker Desktop → **Settings** → **AI**: tick **Enable Docker Model Runner** and
**Enable host-side TCP support** (port `12434`), then apply.

```powershell
docker model status      # Docker Model Runner is running
```

> The API has no password. Anyone who can reach port 12434 can use your models.

## 2. Pull a model and chat

```powershell
docker model pull ai/gemma3:1B-Q4_K_M      # about 0.8 GB
docker model ls
docker model run ai/gemma3:1B-Q4_K_M "How long is a day on Mars? One sentence."
```

```
MODEL NAME        PARAMETERS  QUANTIZATION    ARCHITECTURE  MODEL ID      ...  SIZE
gemma3:1B-Q4_K_M  999.89 M    IQ2_XXS/Q4_K_M  gemma3        dbe29fa01698  ...  762.49 MiB

A day on Mars is approximately 24 hours and 39 minutes long.
```

How to read the name: `ai` is Docker's namespace for models, `gemma3` is the family,
`1B` means 1 billion parameters, `Q4_K_M` means the numbers are compressed to about 4
bits (**quantization**: smaller, a little less accurate).

Without a question, `docker model run ai/gemma3:1B-Q4_K_M` opens a chat. Type `/bye` to leave.

The model is loaded into memory on first use and unloaded after a few idle minutes:

```powershell
docker model ps          # the loaded model, and when it will be unloaded
docker ps                # no container for it
```

## 3. A model is an artifact in a registry, like an image

```powershell
docker manifest inspect ai/gemma3:1B-Q4_K_M
```

It has a config and layers, as an image does, but with other types of content:

| `mediaType` | What it is |
|---|---|
| `application/vnd.docker.ai.model.config.v0.1+json` | format, quantization, parameters |
| `application/vnd.docker.ai.gguf.v3` | the weights (806 MB) |
| `application/vnd.docker.ai.license` | the license |

So models use the same registry, logins and pipeline as your images.

## 4. Call the API

From your machine the address is `http://localhost:12434/engines/v1`.

PowerShell:

```powershell
curl.exe -s localhost:12434/engines/v1/models

$r = curl.exe -s localhost:12434/engines/v1/chat/completions -H "Content-Type: application/json" -d "@request.json" | ConvertFrom-Json
$r.choices[0].message.content
$r.usage
```

Bash:

```bash
curl -s localhost:12434/engines/v1/models
curl -s localhost:12434/engines/v1/chat/completions -H "Content-Type: application/json" -d @request.json
```

```
A day on Mars is approximately 24.6 hours.
```

Open `request.json` and change it, then send it again:

| Field | Meaning |
|---|---|
| `messages` | `system` sets the behaviour, `user` is the question |
| `temperature` | 0 = predictable, 1 = more creative |
| `max_tokens` | the longest answer allowed (a token is a piece of a word) |

From **inside a container**, `localhost` is the container itself. Use
`model-runner.docker.internal` (no port):

```powershell
docker run --rm curlimages/curl -s http://model-runner.docker.internal/engines/v1/models
```

## 5. Start the chat app

```powershell
docker compose up --detach --build
docker compose ps
```

```
NAME                            IMAGE                         SERVICE    STATUS         PORTS
1-provider-service-backend-1    1-provider-service-backend    backend    Up 5 seconds   8000/tcp
1-provider-service-frontend-1   1-provider-service-frontend   frontend   Up 5 seconds   0.0.0.0:19180->80/tcp
```

Two containers for three services. The third one is the model.

Open http://localhost:19180 and ask something. The words appear one by one: the
backend **streams** the answer. The grey line under the title shows the model and the
address the backend uses.

The backend uses the normal OpenAI library. One line makes it local (`backend/app.py`):

```python
client = OpenAI(base_url=MODEL_HOST, api_key="not-needed")
```

## 6. The model in `compose.yaml`: a `provider` service

```yaml
  backend:
    build: ./backend
    environment:
      MODEL_HOST: http://model-runner.docker.internal/engines/v1
      LLM_MODEL_NAME: ${LLM_MODEL}
    depends_on:
      - dmr                       # the model is pulled before the backend starts

  dmr:
    provider:
      type: model                 # Docker Model Runner, not a container
      options:
        model: ${LLM_MODEL}       # pulled automatically if missing
```

- `dmr` sits under `services:`, but it has no `image` and no `build`. `provider` tells
  Compose that something else runs it: here, Model Runner.
- `depends_on: dmr` makes Compose pull the model before it starts `backend`.
- **You** write the address of the API, in `MODEL_HOST`.

Compose also gives the backend two variables named after the service, `DMR_URL` and
`DMR_MODEL`. This app does not read them:

```powershell
docker compose exec backend env      # find the four variables
```

```
DMR_MODEL=ai/gemma3:1B-Q4_K_M
DMR_URL=http://model-runner.docker.internal/engines/v1/
LLM_MODEL_NAME=ai/gemma3:1B-Q4_K_M
MODEL_HOST=http://model-runner.docker.internal/engines/v1
```

## 7. Who remembers the conversation?

In the page, write `My name is Sam.`, then `What is my name?`. It knows. Reload the page
and ask again: it has forgotten.

The model keeps nothing between requests. The page sends the **whole conversation**
with every question, and a reload empties it.

## 8. Change the model (optional)

With about 8 GB of memory for Docker, or a GPU, try the model from the slides. It is a
download of about 3.3 GB. In `.env`:

```
LLM_MODEL=ai/gemma3:4B-Q4_K_M
```

```powershell
docker compose down
docker compose up --detach      # pulls the new model first
```

Ask both models the same hard question and compare. The code did not change.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| `docker: 'model' is not a docker command` | update Docker Desktop, then do step 1 |
| `localhost:12434` refuses the connection | turn on **host-side TCP support** (step 1). The chat app does not need it |
| The first answer is slow | the model is being loaded into memory. The next ones are faster |
| `Model Runner error: ...` in the chat | the model is missing or does not fit in memory. Check `docker model ls` and `docker model logs`, or use a smaller model |
| `502 Bad Gateway` | the backend is not ready, or was recreated: `docker compose logs backend`, then `docker compose restart frontend` |
| `port is already allocated` | something else uses 19180. Change `"19180:80"` in `compose.yaml` |
| The answer is wrong | normal for a small model. Try a bigger one (step 8) |

## 10. Cleanup

Keep the model if you do Lab 2 next: it uses the same one.

```powershell
docker compose down --rmi all              # the containers, the network and the images
docker image rm curlimages/curl
git restore .env request.json              # undo your edits
docker model ls                            # the model is still there
docker model rm ai/gemma3:1B-Q4_K_M        # remove it too (frees 0.8 GB). Not if you do Lab 2
```

## Summary

- `docker model pull / ls / run / rm` work on models as the image commands do on images.
- The model runs outside the containers, to reach the GPU. Containers call it at `model-runner.docker.internal`.
- The API is OpenAI-compatible: change the base URL and existing code works.
- In Compose, the older way to declare a model is a service with `provider: type: model`. You write the API address yourself.
- The model has no memory: the app sends the history each time.

References: [Docker Model Runner](https://docs.docker.com/ai/model-runner/),
[Provider services in Compose](https://docs.docker.com/compose/how-tos/provider-services/),
[Models on Docker Hub](https://hub.docker.com/u/ai),
[course slides](https://devops-corse.pages.dev/docker/docker#docker-ai)
