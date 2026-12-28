https://devops-corse.pages.dev/docker/docker#135

# Topic 15 – To-do List App, Version 2 (your own image + registry)

The same two-container app as [version 1](../topic-11/README.md), but the web
container now runs **an image you build yourself**. You push it to a repository
and run it from there. Still plain `docker run`, no Compose.

| Piece | Name | Details |
|---|---|---|
| Build folder | `todo-app/` | `package.json`, `server.js`, `Dockerfile`, `.dockerignore` |
| Image | `<repo>/todo-web:2.0` → `2.1` | a version tag, **never `latest`** |
| Network | `todo-net` | user-defined bridge |
| Volume | `todo-data` | mounted at `/var/lib/postgresql/data` |
| Database | `todo-db` | `postgres:17-alpine`, **no published port** |
| Web app | `todo-web` | our image, listens on **3000** |
| Host port | `8080` | http://localhost:8080 → `todo-web:3000` |

`<repo>` is either `yourname/todo-web` (Docker Hub, after `docker login`) or
`localhost:5000/todo-web` (a local `registry:2` container).

```
 browser ──► localhost:8080 ──► todo-web:3000 ──(todo-net, DNS "todo-db")──► todo-db:5432
             (image pulled from <repo>:2.0)                                    │
                                                                      todo-data volume
```

Files:

- `todo-app/`: the app and its Dockerfile

## 1. The app

`server.js` uses only Node's `http` module and `pg`. It reads `DB_HOST`, `DB_USER`,
`DB_PASSWORD` and `DB_NAME` from the environment (and `PORT`, default 3000). It creates
the `todos` table itself (`CREATE TABLE IF NOT EXISTS`). Routes: `GET /`, `POST /add`,
`POST /toggle` and `POST /delete`. The page shows the title, the task count and the
**container hostname**, so you can see which container served it.

## 2. The Dockerfile

```dockerfile
# official, versioned base
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /usr/src/app
# dependencies first → cached layer
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force
# source last
COPY server.js ./
# non-root
USER node
EXPOSE 3000
# exec form
CMD ["node", "server.js"]
```

There is no password in the Dockerfile, the image or the source. The DB settings are passed with `-e` at run time.
`.dockerignore` keeps `node_modules`, `.git` and `.env` out of the build context.

## 3. Build, push, run (in this order)

```powershell
# Local registry (skip if you use Docker Hub: docker login instead)
docker run -d --name registry -p 5000:5000 registry:2

docker build -t localhost:5000/todo-web:2.0 todo-app
docker push localhost:5000/todo-web:2.0

docker network create todo-net
docker volume create todo-data

docker run -d --name todo-db --network todo-net -v todo-data:/var/lib/postgresql/data -e POSTGRES_DB=todo -e POSTGRES_USER=todo -e POSTGRES_PASSWORD=todo123 postgres:17-alpine

docker run -d --name todo-web --network todo-net -p 8080:3000 -e DB_HOST=todo-db -e DB_USER=todo -e DB_PASSWORD=todo123 -e DB_NAME=todo localhost:5000/todo-web:2.0
```


Open http://localhost:8080 and add **three tasks**.

## 4. Acceptance test

```powershell
# 1. The image has a version tag (2.0), not latest
docker image ls localhost:5000/todo-web

# 2. Not root → prints "node"
docker run --rm localhost:5000/todo-web:2.0 whoami

# 3. No secrets in the image → no DB_PASSWORD in the list
docker image inspect -f "{{json .Config.Env}}" localhost:5000/todo-web:2.0

# 4. The tag is in the registry → {"name":"todo-web","tags":["2.0"]}
curl.exe http://localhost:5000/v2/todo-web/tags/list     # Bash: curl. Docker Hub: the repository's Tags page

# 5. Runs from the registry: delete the local copy, run again → "Pulling from todo-web"
docker rm -f todo-web
docker image rm localhost:5000/todo-web:2.0
docker run -d --name todo-web --network todo-net -p 8080:3000 -e DB_HOST=todo-db -e DB_USER=todo -e DB_PASSWORD=todo123 -e DB_NAME=todo localhost:5000/todo-web:2.0
```

## 5. Version 2.1 keeps the tasks

1. In `todo-app/server.js`, change `const TITLE = "My to-do list";` (for example to `"My to-do list v2.1"`).
2. Build, push and replace only the web container:

```powershell
docker build -t localhost:5000/todo-web:2.1 todo-app     # npm install layer: CACHED
docker push localhost:5000/todo-web:2.1
docker rm -f todo-web
docker run -d --name todo-web --network todo-net -p 8080:3000 -e DB_HOST=todo-db -e DB_USER=todo -e DB_PASSWORD=todo123 -e DB_NAME=todo localhost:5000/todo-web:2.1
```

Reload the page. You should see the **new title**, the **same three tasks** and a **new container hostname**.
The v1 test still passes: `docker rm -f todo-db`, run it again with the same volume, and the tasks are still there.

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `denied: requested access to the resource is denied` | not logged in, or the repo isn't under your Docker Hub name: `docker login`, tag as `yourname/todo-web` |
| `connection refused` on push to `localhost:5000` | the `registry` container isn't running |
| Page says `Database error: getaddrinfo ENOTFOUND` | `DB_HOST` is wrong or `todo-web` isn't on `todo-net` |
| `password authentication failed` | `DB_*` values don't match the `POSTGRES_*` ones (they are read only on the volume's first start) |
| Browser can't connect | wrong port mapping: it's `-p 8080:3000`, not `8080:80` |
| Old title after 2.1 | you ran `:2.0` again, or forgot to rebuild after editing |
| `npm install` runs on every build | `COPY . .` before `npm install`: copy `package.json` first |
| Tasks gone after 2.1 | you removed the volume, or ran `todo-db` without `-v todo-data:...` |

## 7. Cleanup (deletes the tasks)

```powershell
docker rm -f todo-web todo-db registry
docker volume rm todo-data
docker network rm todo-net
docker image rm localhost:5000/todo-web:2.0 localhost:5000/todo-web:2.1
```
