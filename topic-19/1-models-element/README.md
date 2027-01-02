# Topic 19: a chatbot on your own machine (the `models:` element)

Slides: https://devops-corse.pages.dev/docker/docker#docker-ai

**Docker Model Runner** (DMR) pulls language models from Docker Hub like images and
serves them through an API that looks like OpenAI's. In this lab you run a model, call
it from the terminal, and then start a small chat app that uses it. No cloud account,
no API key, and your questions never leave your machine.

The Compose file declares the model with the top-level **`models:`** element, next to
`services:`, `networks:` and `volumes:`. This is the way the Docker docs recommend.

> The course slides use an older way: a service with `provider: type: model`. The
> [Docker docs](https://docs.docker.com/compose/how-tos/provider-services/) now say to
> use `models:` for AI models instead.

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
| `compose.yaml` | `frontend`, `backend`, and the model in the top-level `models:` element |
| `.env` | the model name |
| `backend/`, `frontend/` | the Flask API and the chat page |

## Before you start

**Needs:** Docker Desktop 4.43 or newer (Compose 2.38 or newer), about 1 GB of disk for
the model, and an internet connection for the first download. A GPU is optional.

Open the terminal in the `topic-19` folder, then go into the lab folder:

```bash
cd 1-models-element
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
NAME                          IMAGE                       SERVICE    STATUS         PORTS
1-models-element-backend-1    1-models-element-backend    backend    Up 5 seconds   8000/tcp
1-models-element-frontend-1   1-models-element-frontend   frontend   Up 5 seconds   0.0.0.0:19180->80/tcp
```

Two services, two containers. The model is not a service, so it is not in the list.

Open http://localhost:19180 and ask something. The words appear one by one: the
backend **streams** the answer. The grey line under the title shows the model and the
address the backend uses.

The backend uses the normal OpenAI library. One line makes it local (`backend/app.py`):

```python
client = OpenAI(base_url=MODEL_HOST, api_key="not-needed")
```

## 6. The model in `compose.yaml`: the `models:` element

```yaml
services:
  backend:
    build: ./backend
    models:
      llm:
        endpoint_var: MODEL_HOST      # Compose puts the API address in this variable
        model_var: LLM_MODEL_NAME     # ... and the model name in this one

models:
  llm:
    model: ${LLM_MODEL}
    context_size: 4096                # max tokens (question + history + answer)
```

- `llm` is a name you choose. Services refer to the model by it.
- There is no `environment:` and no address. `endpoint_var` and `model_var` name the
  variables that Compose fills in. The app reads `MODEL_HOST` and
  `LLM_MODEL_NAME`.
- Compose pulls the model if it is missing.

See what Compose gave the backend:

```powershell
docker compose exec backend env      # find MODEL_HOST and LLM_MODEL_NAME
```

```
LLM_MODEL_NAME=ai/gemma3:1B-Q4_K_M
MODEL_HOST=http://model-runner.docker.internal/v1/
```

Nobody wrote that address in `compose.yaml`. The page shows it too, in the grey line
under the title. It ends in `/v1/`, where step 4 has `/engines/v1`: Model Runner answers
on both.

## 7. Model settings

```yaml
models:
  llm:
    model: ${LLM_MODEL}
    context_size: 4096
```

`context_size` is the number of tokens the model can read at once: the question, the
whole history and the answer together. A bigger value lets the conversation go on for
longer and uses more memory.

The final file, with `${LLM_MODEL}` filled in from `.env`:

```powershell
docker compose config
```

## 8. The short form (optional)

If you don't name the variables, Compose makes them from the model's name. `llm` gives
`LLM_URL` and `LLM_MODEL`:

```yaml
services:
  backend:
    build: ./backend
    models:
      - llm

models:
  llm:
    model: ${LLM_MODEL}
```

```
LLM_MODEL=ai/gemma3:1B-Q4_K_M
LLM_URL=http://model-runner.docker.internal/v1/
```

The app in this lab reads `MODEL_HOST` and `LLM_MODEL_NAME`, so with the short form
you would have to change `backend/app.py` to read the new names.

## 9. Who remembers the conversation?

In the page, write `My name is Sam.`, then `What is my name?`. It knows. Reload the page
and ask again: it has forgotten.

The model keeps nothing between requests. The page sends the **whole conversation**
with every question, and a reload empties it.

## 10. Change the model (optional)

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

## 11. Troubleshooting

| Symptom | Fix |
|---|---|
| `docker: 'model' is not a docker command` | update Docker Desktop, then do step 1 |
| `services.backend Additional property models is not allowed` | Compose is too old for `models:`. Update Docker Desktop |
| `localhost:12434` refuses the connection | turn on **host-side TCP support** (step 1). The chat app does not need it |
| The first answer is slow | the model is being loaded into memory. The next ones are faster |
| `Model Runner error: ...` in the chat | the model is missing or does not fit in memory. Check `docker model ls` and `docker model logs`, or use a smaller model |
| `502 Bad Gateway` | the backend is not ready, or was recreated: `docker compose logs backend`, then `docker compose restart frontend` |
| `port is already allocated` | something else uses 19180. Change `"19180:80"` in `compose.yaml` |
| The answer is wrong | normal for a small model. Try a bigger one (step 10) |

## 12. Cleanup

```powershell
docker compose down --rmi all              # the containers, the network and the images
docker image rm curlimages/curl
git restore .env compose.yaml request.json # undo your edits
docker model rm ai/gemma3:1B-Q4_K_M        # the model (frees 0.8 GB)
```

## Summary

- `docker model pull / ls / run / rm` work on models as the image commands do on images.
- The model runs outside the containers, to reach the GPU. Containers call it at `model-runner.docker.internal`.
- The API is OpenAI-compatible: change the base URL and existing code works.
- `models:` is a top-level element of the Compose file, like `services:` and `volumes:`.
- A service lists the models it uses. Compose pulls them and gives the service the API address and the model name in variables.
- Long form: you choose the variable names (`endpoint_var`, `model_var`). Short form: Compose names them `<NAME>_URL` and `<NAME>_MODEL`.
- Settings such as `context_size` go with the model.
- The model has no memory: the app sends the history each time.

References: [Models in Compose](https://docs.docker.com/ai/compose/models-and-compose/),
[`models` in the Compose file reference](https://docs.docker.com/reference/compose-file/models/),
[Docker Model Runner](https://docs.docker.com/ai/model-runner/),
[Models on Docker Hub](https://hub.docker.com/u/ai),
[course slides](https://devops-corse.pages.dev/docker/docker#docker-ai)
