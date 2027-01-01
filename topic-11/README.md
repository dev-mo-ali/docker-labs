# Topic 11 – To-do List App, Version 1 (Docker CLI only)

Slides: https://devops-corse.pages.dev/docker/docker#98

A two-container to-do app built **only with `docker` commands**: no Dockerfile,
no build, no Compose.

| Piece | Name | Details |
|---|---|---|
| Network | `t11-todo-net` | user-defined bridge, both containers join it |
| Volume | `t11-todo-data` | mounted at `/var/lib/postgresql/data` in the DB |
| Database | `t11-todo-db` | `postgres:17-alpine`, **no published port** |
| Web app | `t11-todo-web` | `kanboard/kanboard:v1.2.59`, listens on 80 |
| Host port | `11080` | http://localhost:11080 → `t11-todo-web:80` |

```
 browser ──► localhost:11080 ──► t11-todo-web:80 ──(t11-todo-net, DNS "t11-todo-db")──► t11-todo-db:5432
                                                                                             │
                                                                                      t11-todo-data volume
```

## Files

None. This lab uses only `docker` commands and images from Docker Hub.

## Before you start

Open the terminal in the `topic-11` folder and run all commands from there.

## 1. Build it, in this order

```powershell
docker network create t11-todo-net
docker volume create t11-todo-data

docker run -d --name t11-todo-db --network t11-todo-net -v t11-todo-data:/var/lib/postgresql/data -e POSTGRES_DB=kanboard -e POSTGRES_USER=kanboard -e POSTGRES_PASSWORD=kanboard123 postgres:17-alpine

docker logs t11-todo-db        # wait for: "database system is ready to accept connections"

docker run -d --name t11-todo-web --network t11-todo-net -p 11080:80 -e DATABASE_URL=postgres://kanboard:kanboard123@t11-todo-db:5432/kanboard kanboard/kanboard:v1.2.59

docker logs t11-todo-web
```


Open http://localhost:11080 and log in as **admin / admin**.
Create a project, then add **three tasks**.

## 2. Checks

```powershell
# 1. t11-todo-web has a port arrow (0.0.0.0:11080->80/tcp), t11-todo-db only shows 5432/tcp
docker ps

# 2. The DB is not published: no output
docker port t11-todo-db

# 3. Both containers are on t11-todo-net
docker network inspect -f "{{range .Containers}}{{.Name}} {{end}}" t11-todo-net

# 4. The volume is at the right path: t11-todo-data /var/lib/postgresql/data
docker inspect -f "{{range .Mounts}}{{.Name}} {{.Destination}}{{end}}" t11-todo-db
```

Look at the tasks straight in the database:

```powershell
docker exec -it t11-todo-db psql -U kanboard -d kanboard -c "SELECT id, title FROM tasks;"
```

## 3. Acceptance test: recreate the DB and keep the tasks

```powershell
docker rm -f t11-todo-db            # reload the page → error (the name t11-todo-db no longer resolves)

docker run -d --name t11-todo-db --network t11-todo-net -v t11-todo-data:/var/lib/postgresql/data -e POSTGRES_DB=kanboard -e POSTGRES_USER=kanboard -e POSTGRES_PASSWORD=kanboard123 postgres:17-alpine
```

Reload the page: the **three tasks are still there**.

### Why it works

- **The page errors** while the DB is gone because the name `t11-todo-db` doesn't resolve.
- **t11-todo-web finds the new DB without a restart**: it asks Docker's embedded DNS
  for `t11-todo-db` on every new connection, so it gets the new container's IP.
- **The tasks survive** because they live in the named volume `t11-todo-data`, not
  in the container. Without `-v`, the data would sit in the container's writable
  layer (or an anonymous volume). The new container would start empty.

## 4. Troubleshooting

| Symptom | Fix |
|---|---|
| `container name already in use` | `docker rm -f t11-todo-db` (or `t11-todo-web`), then rerun |
| `t11-todo-db` exits right away | a required `-e` is missing (usually the password). Check `docker logs t11-todo-db` |
| `no such host` / name does not resolve | the containers are not on the same network, or the name is misspelt |
| `Connection refused` | the DB is not ready yet. Wait, then `docker restart t11-todo-web` |
| Authentication failed | the user/password in `DATABASE_URL` doesn't match the `POSTGRES_*` values |
| New password ignored | Postgres reads `POSTGRES_*` only on first start with an **empty** volume |
| `port is already allocated` | something else uses 11080. Stop it or use `-p 11081:80` |
| Tasks gone after recreate | the volume is mounted at the wrong path |

## 5. Cleanup

This deletes the tasks.

```powershell
docker rm -f t11-todo-web t11-todo-db
docker volume rm t11-todo-data
docker network rm t11-todo-net
```
