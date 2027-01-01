# Topic 19 – Lab 2: the same chatbot with the `models:` element

Slides: https://devops-corse.pages.dev/docker/docker#docker-ai

[Lab 1](../1-provider-service/README.md) declared the model as a service with
`provider: type: model`. Newer versions of Compose have a top-level **`models:`**
element, next to `services:`, `networks:` and `volumes:`. It is the one the Docker docs
now show.

This lab runs the same chat app with it. The `backend` and `frontend` folders are exact
copies of Lab 1: only `compose.yaml` changes.

| | Lab 1: `provider` service | Lab 2: `models:` element |
|---|---|---|
| Where the model is declared | under `services:` | under `models:` |
| How a service gets it | `depends_on` | `models:` in the service |
| The API address | you write it | Compose gives it to the service |
| Model settings | none | `context_size`, `runtime_flags` |

## Files

| File | What it is |
|---|---|
| `compose.yaml` | `frontend`, `backend`, and the model in the top-level `models:` element |
| `.env` | the model name |
| `backend/`, `frontend/` | the Flask API and the chat page, the same as in Lab 1 |

## Before you start

**Needs:** Docker Desktop 4.43 or newer (Compose 2.38 or newer), with Model Runner
turned on (Lab 1, step 1). The model is pulled automatically if you don't have it
(about 0.8 GB).

Open the terminal in the `topic-19` folder, then go into the lab folder:

```bash
cd 2-models-element
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-19`.

## 1. Compare the two files

```bash
git diff --no-index ../1-provider-service/compose.yaml compose.yaml
```

The `dmr` service is gone. The model has its own element, and the backend asks for it:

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
  variables that Compose fills in. The app reads `MODEL_HOST` and `LLM_MODEL_NAME`, as
  in Lab 1, so its code does not change.

## 2. Start it

```powershell
docker compose up --detach --build
docker compose ps
```

```
NAME                          IMAGE                       SERVICE    STATUS         PORTS
2-models-element-backend-1    2-models-element-backend    backend    Up 5 seconds   8000/tcp
2-models-element-frontend-1   2-models-element-frontend   frontend   Up 5 seconds   0.0.0.0:19280->80/tcp
```

Two services, two containers. The model is not a service any more.

Open http://localhost:19280 and ask something. It works as in Lab 1.

This lab uses port 19280 and Lab 1 uses 19180, so both can run at the same time. They
share the one model in Model Runner.

## 3. See what Compose gave the backend

```powershell
docker compose exec backend env      # find MODEL_HOST and LLM_MODEL_NAME
```

```
LLM_MODEL_NAME=ai/gemma3:1B-Q4_K_M
MODEL_HOST=http://model-runner.docker.internal/v1/
```

Nobody wrote that address in `compose.yaml`. The page shows it too, in the grey line
under the title. It ends in `/v1/`, where Lab 1 has `/engines/v1`: Model Runner answers
on both.

## 4. Model settings

```yaml
models:
  llm:
    model: ${LLM_MODEL}
    context_size: 4096
```

`context_size` is the number of tokens the model can read at once: the question, the
whole history and the answer together. A bigger value lets the conversation go on for
longer and uses more memory. The `provider` service of Lab 1 has no such setting.

The final file, with `${LLM_MODEL}` filled in from `.env`:

```powershell
docker compose config
```

## 5. The short form (optional)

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

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `services.backend Additional property models is not allowed` | Compose is too old for `models:`. Update Docker Desktop, or use Lab 1 |
| `Model Runner error: ...` in the chat | the model is missing or does not fit in memory. Check `docker model ls` and `docker model logs` |
| `502 Bad Gateway` | the backend is not ready, or was recreated: `docker compose logs backend`, then `docker compose restart frontend` |
| `port is already allocated` | something else uses 19280. Change `"19280:80"` in `compose.yaml` |

The other problems are in Lab 1, step 9.

## 7. Cleanup

```powershell
docker compose down --rmi all              # the containers, the network and the images
git restore .env compose.yaml              # undo your edits
docker model rm ai/gemma3:1B-Q4_K_M        # the model (frees 0.8 GB)
```

## Summary

- `models:` is a top-level element of the Compose file, like `services:` and `volumes:`.
- A service lists the models it uses. Compose pulls them and gives the service the API address and the model name in variables.
- Long form: you choose the variable names (`endpoint_var`, `model_var`). Short form: Compose names them `<NAME>_URL` and `<NAME>_MODEL`.
- Settings such as `context_size` go with the model.
- The app is the same in both labs: only `compose.yaml` changed.

References: [Models in Compose](https://docs.docker.com/ai/compose/models-and-compose/),
[`models` in the Compose file reference](https://docs.docker.com/reference/compose-file/models/),
[Docker Model Runner](https://docs.docker.com/ai/model-runner/),
[course slides](https://devops-corse.pages.dev/docker/docker#docker-ai)
