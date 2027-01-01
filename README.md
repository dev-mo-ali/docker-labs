# Docker labs

Hands-on labs for the Docker course: https://devops-corse.pages.dev/docker/docker

Each folder has a `README.md`, and every lab README has the same structure:

1. Title, a link to the slides, and what the lab shows
2. **How it works** (only in some labs)
3. **Files**: what is in the lab folder
4. **Before you start**: what you need and where to open the terminal
5. Numbered steps. The last ones are **Commands** and **Troubleshooting** (in some labs) and **Cleanup** (always)
6. **Summary** (only in some labs)

Always open the terminal in the topic folder (for example `topic-13`). If the lab has its
own folder, **Before you start** gives the `cd` into it. Most labs show PowerShell
commands, with the Bash versions where they differ.

**Needs:** Docker Desktop (or Docker Engine with the Compose plugin) and Git.

## Topics

| Topic | Lab | What you practise |
|---|---|---|
| 10 | [Bind mount with Nginx](topic-10/README.md) | serve host files live with `-v host:container` |
| 11 | [To-do app v1 (Docker CLI only)](topic-11/README.md) | network, named volume, two containers, DNS by name |
| 12 | [An image from a container](topic-12/README.md) | `docker diff`, `docker commit`, `docker history` |
| 13 | [Class site](topic-13/1-class-site/README.md) | a first Dockerfile, a page baked into the image |
| 13 | [Build site](topic-13/2-build-site/README.md) | `COPY` paths are relative to the build context |
| 13 | [Dockerfile names](topic-13/3-dockerfile-names/README.md) | `-f Dockerfile.dev` / `Dockerfile.prod` |
| 13 | [Every instruction](topic-13/4-all-instructions/README.md) | `ARG`, `ENV`, `ADD`, `USER`, `HEALTHCHECK`, `ENTRYPOINT` + `CMD`, ... |
| 13 | [Build context](topic-13/5-build-context/README.md) | `.dockerignore`, context size, `--build-context` |
| 13 | [Build cache](topic-13/6-build-cache/README.md) | instruction order and cached layers (Node.js) |
| 13 | [Build cache 2](topic-13/6-build-cache-2/README.md) | slow steps first, changing files last |
| 13 | [Multi-stage build](topic-13/7-multi-stage/README.md) | build Vue with Node.js, ship only Nginx + `dist/` |
| 13 | [.env files](topic-13/8-env-file/README.md) | one image, three environments, `--env-file` |
| 13 | [Script in CMD](topic-13/9-cmd-script/README.md) | shebang, `chmod +x`, LF endings, PID 1 and signals |
| 14 | [Push to Docker Hub](topic-14/README.md) | image names, `docker login`, `docker push`, digests |
| 15 | [To-do app v2](topic-15/README.md) | your own image, a local registry, version tags |
| 16 | [Compose with ready-made images](topic-16/1-images-only/README.md) | `image` with no `Dockerfile`: WordPress + MySQL |
| 16 | [Compose: counter app](topic-16/2-counter-app/README.md) | `compose.yaml`, services, networks, volumes |
| 16 | [Compose keys and variables](topic-16/3-compose-keys-and-vars/README.md) | `healthcheck`, `depends_on`, limits, `.env`, `env_file` |
| 16 | [Compose profiles](topic-16/4-profiles/README.md) | optional services with `--profile` |
| 16 | [Compose replicas](topic-16/5-replicas/README.md) | `--scale`, `deploy.replicas`, port ranges, `--index` |
| 17 | [Docker Swarm](topic-17/1-swarm/README.md) | a 3-node cluster with Docker-in-Docker, services, failover |
| 17 | [Swarm secrets](topic-17/2-secrets/README.md) | `docker secret`, `/run/secrets`, `_FILE` variables, rotation, stack vs Compose secrets |
| 17 | [Docker stack](topic-17/3-stack/README.md) | `docker stack deploy`, overlay networks, configs, service DNS, rolling updates, rollback, placement |
| 18 | [Harden a container](topic-18/1-hardening/README.md) | capabilities, seccomp, non-root, `no-new-privileges`, read-only, limits |
| 18 | [Scan images](topic-18/2-scanning/README.md) | CVEs, Trivy, Docker Scout, fixing an old image, failing a pipeline |
| 18 | [Sign images](topic-18/3-signing/README.md) | Cosign keys, sign and verify, digests, a replaced tag |
| 18 | [Swarm security](topic-18/4-swarm-security/README.md) | node certificates, join tokens, encrypted networks, autolock |
| 19 | [Docker and AI: a local chatbot](topic-19/1-provider-service/README.md) | Docker Model Runner, a local language model, its API, a chatbot with a Compose `provider` service |
| 19 | [Docker and AI: the `models:` element](topic-19/2-models-element/README.md) | the same chatbot with the newer top-level `models:` element, `endpoint_var`, `context_size` |
| 20 | [Docker and WebAssembly](topic-20/README.md) | a Rust app compiled to Wasm, a `scratch` image for `wasi/wasm`, the Spin runtime |

## Extra projects (`other/`)

| Project | What it is |
|---|---|
| [Task Management App](other/Task-Management-Application/README.md) | 3-tier Compose app: Nginx + Flask + MySQL, phpMyAdmin |
| [Task Management App v2](other/Task-Management-Application-v2/README.md) | the same app with Redis, health checks, internal networks, profiles |
| [PHP 3-tier app](other/PHP%203-Tier%20Application/README.md) | Nginx + PHP (Apache) + MySQL with Compose and a `.env` file |
| [Docker stack demo](other/docker-stack-demo/README.md) | a Swarm stack: Nginx + PHP-FPM + MySQL with configs and overlay networks |
| [Winter (rain and snow)](other/winter/README.md) | two static sites: build, push to Docker Hub, run on a server |

## Before you start a lab

- Topics 10 to 20 each use their own host ports, so their labs can run at the same
  time. The rule: the first two digits are the topic, the third is the lab.

  | Topic | Host ports |
  |---|---|
  | 10 | 10080, 10081 |
  | 11 | 11080 |
  | 12 | 12005, 12006 |
  | 13 | 13180 (lab 1), 13280 (2), 13380-13381 (3), 13480-13481 (4), 13580 (5), 13680 (6), 13780-13781 (7), 13880-13885 (8) |
  | 14 | 14080 |
  | 15 | 15080 (app), 15000 (local registry) |
  | 16 | 16180 (lab 1), 16280 (2), 16380 (3), 16480-16483 (4) |
  | 17 | 17180 (1-swarm), 17380 (3-stack) |
  | 18 | 18180-18182 (1-hardening), 18380 (3-signing) |
  | 19 | 19180 (1-provider-service), 19280 (2-models-element) |
  | 20 | 20080 (Spin in a container), 20081 (Wasm container) |

  The to-do labs of topics 11, 14 and 15 also name their containers, network and
  volume per topic (`t11-todo-web`, `t14-todo-db`, `t15-todo-net`, ...), so they
  don't clash either.
- In PowerShell use `curl.exe`, not `curl` (that is an alias for `Invoke-WebRequest`).
- The passwords in these labs are for local training only.
