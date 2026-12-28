# Winter: rain and snow

Two static web pages, each served by nginx in its own Docker container and run together with Docker Compose.

| App | Folder | Image | Host port | URL |
| --- | --- | --- | --- | --- |
| Rain | [rain/](rain/README.md) | `devmoali/rain:1.0` | 8181 | `http://<server-ip>:8181` |
| Snow | [snow/](snow/README.md) | `devmoali/snow:1.0` | 9191 | `http://<server-ip>:9191` |

> `devmoali` is the author's Docker ID. Replace it with **yours** in `docker-compose.yml`
> before you build and push, or `docker compose push` is refused.

Both containers listen on port 80 inside; [`docker-compose.yml`](docker-compose.yml) maps them to the host ports above and restarts them unless stopped.

## Run locally (build from source)

```bash
docker compose up -d --build
```

Open http://localhost:8181 (rain) and http://localhost:9191 (snow).

## Build and push both images

```bash
docker login
docker compose build
docker compose push
```

## Run on a server (pull from Docker Hub)

Copy `docker-compose.yml` to the server, then from that folder:

```bash
docker compose pull
docker compose up -d
```

Open ports 8181 and 9191 in the server's firewall / cloud security group if the pages don't load.

## Useful commands

```bash
docker compose ps             # status of both services
docker compose logs -f        # follow logs of both services
docker compose up -d rain     # start a single service
docker compose stop snow      # stop a single service
docker compose down           # stop and remove both containers and the network
```

See each app's README for the step-by-step task, single-container `docker run` commands and a Dockerfile instruction reference.
