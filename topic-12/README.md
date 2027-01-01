# Topic 12 – An Image from a Container (`docker commit`)

Slides: https://devops-corse.pages.dev/docker/docker#104

When you remove a container, its writable layer is lost. `docker commit` saves
the container's current state as a **new image**:

```
 change a container ──► docker commit ──► new image ──► start a new container
```

| Piece | Name | Details |
|---|---|---|
| Base image | `nginx:alpine` | the original read-only layers |
| First container | `webserver` | port `12005` → `80`, we change its home page |
| Image v1 | `my-nginx:v1` | committed from `webserver` |
| Second container | `web2` | port `12006` → `80`, started from `my-nginx:v1` |
| Image v2 | `my-nginx:v2` | committed from `web2` with `--change` |

## How it works

```
 my-nginx:v1                          webserver (container)
 ┌──────────────────────────┐         ┌──────────────────────────┐
 │ NEW layer (from commit)  │ ◄────── │ writable layer (changes) │
 ├──────────────────────────┤         ├──────────────────────────┤
 │ nginx:alpine layers      │ shared  │ nginx:alpine layers      │
 └──────────────────────────┘         └──────────────────────────┘
```

- The commit freezes the writable layer as **one new read-only layer** on top of
  the original image layers. The image layers are **shared**, not copied.
- The container is **not changed** and keeps running.
- Docker **pauses** the container during the commit, so no file is saved half-written.
- It works on a **stopped** container too, as long as the container still exists.
- Always give the new image a **name and tag**. Without them it has only an ID.

| Saved | Not saved |
|---|---|
| files in the writable layer | data in mounted **volumes** |
| settings: start command (`CMD`), `ENV`, exposed ports | running **processes** and their **memory** |

## Files

None. This lab uses only `docker` commands.

## Before you start

Open the terminal in the `topic-12` folder and run all commands from there.

## 1. Run and change the container

```powershell
docker run -d --name webserver -p 12005:80 nginx:alpine

docker exec webserver sh -c "echo '<h1>Saved with docker commit</h1>' > /usr/share/nginx/html/index.html"

curl.exe localhost:12005          # <h1>Saved with docker commit</h1>

docker diff webserver            # the files in the writable layer
```

`docker diff` output (shortened):

```
C /etc/nginx/conf.d/default.conf
A /run/nginx.pid
C /usr/share/nginx/html/index.html
C /var/cache/nginx
```

`A` = added, `C` = changed, `D` = deleted. Nginx wrote some of these files
itself, and the commit saves them too.

> In PowerShell use `curl.exe`. Plain `curl` is an alias for `Invoke-WebRequest`.

## 2. Commit and inspect

```powershell
docker commit -a "Your Name" -m "new home page" webserver my-nginx:v1

docker image ls my-nginx

docker history my-nginx:v1       # the layers of the image, newest first
```

The newest line in `docker history` has the COMMENT `new home page`, and
CREATED BY shows `nginx -g daemon off;`. That is the container's start command.
CREATED BY **doesn't show your change**, so nobody can tell from the image what was done.

## 3. Remove the container and run from the image

```powershell
docker rm -f webserver

docker run -d --name web2 -p 12006:80 my-nginx:v1

curl.exe localhost:12006          # <h1>Saved with docker commit</h1>
```

Open http://localhost:12006 in a browser. The change survived the removal of `webserver`.
**Keep `web2` running** for the next exercise.

## 4. Options of `docker commit`

```
docker commit [OPTIONS] CONTAINER [REPOSITORY[:TAG]]
```

| Option | Meaning |
|---|---|
| `-m`, `--message` | commit message, shown in `docker history` |
| `-a`, `--author` | who made the image |
| `-c`, `--change` | apply a Dockerfile instruction: `CMD`, `ENTRYPOINT`, `ENV`, `EXPOSE`, `LABEL`, `ONBUILD`, `USER`, `VOLUME`, `WORKDIR` |
| `--no-pause` | don't pause the container during the commit (older Docker: `--pause=false`) |

`docker container commit` is the long form. Both do the same thing.

### Settings carry over

The image keeps the container's start command, environment variables and
exposed ports. For example:

```powershell
docker run -d --name commit-demo -e COLOR=blue alpine sleep 1d
docker commit commit-demo my-alpine:blue
docker run --rm my-alpine:blue env | Select-String COLOR   # COLOR=blue  (Bash: | grep COLOR)
docker inspect --format '{{.Config.Cmd}}' my-alpine:blue   # [sleep 1d]
docker rm -f commit-demo
docker image rm my-alpine:blue
```

Every container from `my-alpine:blue` has `COLOR=blue` and runs `sleep 1d`.

## 5. Exercise: change settings during the commit

```powershell
docker commit --change "ENV DEBUG=true" -c "EXPOSE 8080" web2 my-nginx:v2

docker inspect --format '{{.Config.Env}}' my-nginx:v2           # [... DEBUG=true]
docker inspect --format '{{.Config.ExposedPorts}}' my-nginx:v2  # map[80/tcp:{} 8080/tcp:{}]

docker history my-nginx:v2
```

`my-nginx:v2` has **one layer more** than `my-nginx:v1`, because `web2` has its
own writable layer.

## 6. Commit or Dockerfile?

| `docker commit` | Dockerfile |
|---|---|
| quick | each step is written down |
| steps aren't recorded, so you can't repeat them | anyone can read it and rebuild the image |
| may capture logs, caches, temp files or a **password** | you choose exactly what goes in |

Good uses of commit:

- keep a broken container's state for **debugging**
- **try an idea** before writing a Dockerfile
- **snapshot** before a risky change

Don't use commit for real images. Version 2 of the to-do app (Topic 15)
**doesn't accept** an image made with `docker commit`. Use a Dockerfile (Topic 13).

## 7. Commands

| Command | What it does |
|---|---|
| `docker diff <container>` | list the changes in the writable layer |
| `docker commit <container> <image>:<tag>` | save the container as an image |
| `docker commit -m "..." -a "..."` | add a message and an author |
| `docker commit --change "ENV ..."` | change settings while committing |
| `docker history <image>` | show the image's layers |

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `container name already in use` | `docker rm -f webserver` (or `web2`), then rerun |
| `port is already allocated` | something else uses 12005/12006. Use another host port, e.g. `-p 12007:80` |
| `curl` prints an HTML object or asks for parameters | in PowerShell use `curl.exe` |
| New image shows `<none>` in `docker image ls` | you forgot the `name:tag` at the end of `docker commit`. Run `docker tag <id> my-nginx:v1` |
| `No such container` when committing | the container was already removed. You can commit a stopped container, not a removed one |
| Volume data missing in the new image | expected: commit doesn't save mounted volumes |

## 9. Cleanup

```powershell
docker rm -f webserver web2
docker image rm my-nginx:v1 my-nginx:v2
```


## Summary

- Commit turns the container's writable layer into **one new read-only layer**
  on top of the same image layers.
- It saves **files and settings**. It doesn't save volumes, processes or memory.
- The container is paused briefly, then runs on, unchanged.
- For an image you keep or share, write a **Dockerfile** (Topic 13).

References: [docker container commit](https://docs.docker.com/reference/cli/docker/container/commit/),
[docker container diff](https://docs.docker.com/reference/cli/docker/container/diff/)
