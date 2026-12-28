# Rain

A static "Rain" web page (`index.html` + `images/`) served by nginx in a Docker container on host port **8181**.

Part of the [winter](../README.md) lab, next to [snow](../snow/README.md). Both apps are started together by [`../docker-compose.yml`](../docker-compose.yml).

> `devmoali` is the author's Docker ID. In every command, and in `../docker-compose.yml`,
> replace it with **your** Docker ID, or `docker push` is refused.

## Task

1. You have the rain web page.
2. Make a GitHub repo.
3. Make a `Dockerfile`.
4. Push everything to GitHub.
5. Build the image and push it to Docker Hub.
6. On a server with Docker Engine installed, run the rain container exposed on port **8181**.
7. Browse to `http://<server-ip>:8181`.

## Project files

| File | Purpose |
| --- | --- |
| `index.html`, `images/` | The web page |
| `Dockerfile` | Builds an nginx image with the page copied into `/usr/share/nginx/html/` |
| `.dockerignore` | Keeps git, Docker and docs files out of the build context |
| `../docker-compose.yml` | The winter compose file; defines the `rain` service (and `snow`) |

> nginx listens on port **80** inside the container. Port **8181** is the host port, set by `-p 8181:80` (or `ports` in compose).

## 1. Push to GitHub

This folder is already inside the course repo, so don't run `git init` here: that would
make a repo inside a repo. Copy the `winter` folder somewhere outside the course repo
first, then run these from the copy:

```bash
git init
git add .
git commit -m "Rain and snow web pages with Dockerfiles and compose"
git branch -M main
git remote add origin https://github.com/<github-user>/winter.git
git push -u origin main
```

## 2. Build and push to Docker Hub

From the `rain/` folder:

```bash
docker image build -t devmoali/rain:1.0 .

docker login
docker push devmoali/rain:1.0
```

Or from the `winter` folder with compose (uses `build: ./rain` and `image: devmoali/rain:1.0`):

```bash
docker compose build rain
docker compose push rain
```

If you already built it as `rain:1.0`, tag it first:

```bash
docker tag rain:1.0 devmoali/rain:1.0
```

## 3. Run on the server

After installing Docker Engine on the server:

```bash
docker run -d --name rain -p 8181:80 devmoali/rain:1.0
```

Or with compose: copy `../docker-compose.yml` to the server and run it from that folder.

```bash
docker compose pull rain
docker compose up -d rain    # rain only
docker compose up -d         # rain and snow
```

> On the server compose pulls the image from Docker Hub. Locally, add `--build` to build from `./rain` instead.

Then open `http://<server-ip>:8181` in a browser. If it doesn't load, make sure port 8181 is open in the server's firewall / cloud security group.

## Useful commands

```bash
docker ps                    # check the container is running
docker logs rain             # nginx logs
docker rm -f rain            # stop and remove the container (docker run)
docker compose stop rain     # stop only rain (compose)
docker compose down          # stop and remove the whole stack (rain and snow)
```

## Dockerfile instructions

| Instruction | Purpose |
| --- | --- |
| `ADD` | Add local or remote files and directories. |
| `ARG` | Use build-time variables. |
| `CMD` | Specify default commands. |
| `COPY` | Copy files and directories. |
| `ENTRYPOINT` | Specify default executable. |
| `ENV` | Set environment variables. |
| `EXPOSE` | Describe which ports your application is listening on. |
| `FROM` | Create a new build stage from a base image. |
| `HEALTHCHECK` | Check a container's health on startup. |
| `LABEL` | Add metadata to an image. |
| `MAINTAINER` | Specify the author of an image (deprecated, use `LABEL maintainer=...`). |
| `ONBUILD` | Specify instructions for when the image is used in a build. |
| `RUN` | Execute build commands. |
| `SHELL` | Set the default shell of an image. |
| `STOPSIGNAL` | Specify the system call signal for exiting a container. |
| `USER` | Set user and group ID. |
| `VOLUME` | Create volume mounts. |
| `WORKDIR` | Change working directory. |
