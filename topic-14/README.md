# Topic 14 – Push the To-do App to Docker Hub

Slides: https://devops-corse.pages.dev/docker/docker#125

Build the to-do app into an image, push it to **your Docker Hub account**, then
run it from Docker Hub as any other machine would.

| Piece | Name | Details |
|---|---|---|
| App source | `todo-app/` | Node.js 22 + `pg`, listens on `3000` |
| Image | `yourname/todo-web:1.0` | the name says where to push it |
| Network | `t14-todo-net` | both containers join it |
| Volume | `t14-todo-data` | the database files |
| Database | `t14-todo-db` | `postgres:17-alpine`, **no published port** |
| Web app | `t14-todo-web` | from Docker Hub, port `14080` → `3000` |

```
 todo-app/ ──docker build──► yourname/todo-web:1.0 ──docker push──► Docker Hub
                                                                         │
 browser ──► localhost:14080 ──► t14-todo-web:3000 ◄──docker run (pull)──┘
                                     │ (t14-todo-net, DNS "t14-todo-db")
                                  t14-todo-db:5432 ── t14-todo-data volume
```

## Files

| File | What it is |
|---|---|
| `todo-app/server.js`, `todo-app/package.json` | the to-do app |
| `todo-app/Dockerfile`, `todo-app/.dockerignore` | how the image is built |

## Before you start

**Needs:** a free account on https://hub.docker.com.
In every command, replace `yourname` with **your Docker ID**.

Open the terminal in the `topic-14` folder and run all commands from there.

## 1. The image name is the address

```
 docker.io / yourname / todo-web : 1.0
 registry    account    repository  tag
```

- Without an account (`todo-web:1.0`) Docker would push to the **official**
  top-level repository, which you may not write to. The push is refused.
- Give the full name in `docker build -t`, so no `docker tag` is needed.
- Use a version tag (`1.0`), not `latest`, and **never overwrite** a tag: each
  build gets its own.

## 2. Build

```powershell
docker build -t yourname/todo-web:1.0 ./todo-app
docker image ls yourname/todo-web
```

Already built it under a short name? `docker tag` just adds a second name to
the same image (same IMAGE ID, nothing is copied):

```powershell
docker tag todo-web:1.0 yourname/todo-web:1.0
```

## 3. Log in and push

```powershell
docker login                         # Docker ID + password, or a personal access token
docker push yourname/todo-web:1.0
```

The output (shortened):

```
The push refers to repository [docker.io/yourname/todo-web]
5f70bf18a086: Pushed
a1b2c3d4e5f6: Mounted from library/node
1.0: digest: sha256:3c9a... size: 1786
```

- Only the layers Docker Hub doesn't have are uploaded. The `node:22-alpine`
  layers are **mounted**, not uploaded again.
- The last line is the **digest**: the image's unique ID. `yourname/todo-web@sha256:...`
  always gives exactly this image, even if a tag is moved.

Open https://hub.docker.com/r/yourname/todo-web/tags: tag `1.0` is there.

> A new repository is **public** by default on a free account. Never put a
> password in the image: the DB settings come in with `-e` at `docker run`.

## 4. Test it like another machine would

Remove the local copy, so `docker run` has to **pull from Docker Hub**:

```powershell
docker rmi yourname/todo-web:1.0

docker network create t14-todo-net
docker volume create t14-todo-data

docker run -d --name t14-todo-db --network t14-todo-net -v t14-todo-data:/var/lib/postgresql/data -e POSTGRES_DB=todo -e POSTGRES_USER=todo -e POSTGRES_PASSWORD=todopass postgres:17-alpine

docker run -d --name t14-todo-web --network t14-todo-net -p 14080:3000 -e DB_HOST=t14-todo-db -e DB_USER=todo -e DB_PASSWORD=todopass -e DB_NAME=todo yourname/todo-web:1.0
```

The second `run` prints `Unable to find image ... locally`, then `Pulling from yourname/todo-web`.

Open http://localhost:14080 and add three tasks.

## 5. Checks

```powershell
docker image ls yourname/todo-web                       # pulled back from Docker Hub
docker run --rm yourname/todo-web:1.0 whoami             # node  (not root)
docker inspect -f "{{.Config.Env}}" yourname/todo-web:1.0   # no password in the image
docker image inspect -f "{{.RepoDigests}}" yourname/todo-web:1.0  # same digest as the push
docker port t14-todo-db                                      # no output: DB not published
```

## 6. Exercise: push version 1.1

1. In `todo-app/server.js` change `const TITLE = 'My to-do list';` to another text.
2. Build and push a **new tag**:

```powershell
docker build -t yourname/todo-web:1.1 ./todo-app
docker push yourname/todo-web:1.1       # only the server.js layer is pushed

docker rm -f t14-todo-web
docker run -d --name t14-todo-web --network t14-todo-net -p 14080:3000 -e DB_HOST=t14-todo-db -e DB_USER=todo -e DB_PASSWORD=todopass -e DB_NAME=todo yourname/todo-web:1.1
```

Reload the page: new title, **same tasks** (they live in `t14-todo-data`). Docker
Hub now shows tags `1.0` and `1.1`.

## 7. Commands

| Command | What it does |
|---|---|
| `docker login` | sign in to Docker Hub (stored for later pushes) |
| `docker build -t yourname/app:1.0 .` | build with the full Docker Hub name |
| `docker tag <src> yourname/app:1.0` | add a second name to an image |
| `docker push yourname/app:1.0` | upload the missing layers + the tag |
| `docker pull yourname/app:1.0` | download it (`docker run` does this by itself) |
| `docker logout` | forget the login |

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `denied: requested access to the resource is denied` | the name doesn't start with **your** Docker ID, or you aren't logged in: `docker login` |
| `An image does not exist locally with the tag` | build or `docker tag` with the exact name first |
| `unauthorized: incorrect username or password` | with 2FA on, log in with a **personal access token** (Account settings → Personal access tokens) |
| Page says `No answer from the database` | `t14-todo-db` isn't running or still starting: `docker logs t14-todo-db`, check the `DB_*` values |
| `port is already allocated` | something else uses 14080. Stop it or use `-p 14081:3000` |
| `run` didn't pull | the local copy is still there: `docker rmi yourname/todo-web:1.0` first |

## 9. Cleanup

```powershell
docker rm -f t14-todo-web t14-todo-db
docker volume rm t14-todo-data
docker network rm t14-todo-net
docker rmi yourname/todo-web:1.0 yourname/todo-web:1.1
```

The tags on Docker Hub stay. Delete the
repository in Docker Hub → Repositories → todo-web → Settings if you want.

## Summary

- The image name **is** the address: `yourname/repo:tag`.
- `docker login`, then `docker push`. Only missing layers are uploaded.
- Each build gets its own tag; the digest identifies the exact image.
- Removing the local copy and running again proves anyone can pull it.

References: [docker image push](https://docs.docker.com/reference/cli/docker/image/push/),
[docker login](https://docs.docker.com/reference/cli/docker/login/),
[Docker Hub repositories](https://docs.docker.com/docker-hub/repos/)
