https://devops-corse.pages.dev/docker/docker#98

# Topic 11 – To-do List App, Version 1 (Docker CLI only)

A two-container to-do app built **only with `docker` commands**: no Dockerfile,
no build, no Compose.

| Piece | Name | Details |
|---|---|---|
| Network | `todo-net` | user-defined bridge, both containers join it |
| Volume | `todo-data` | mounted at `/var/lib/postgresql/data` in the DB |
| Database | `todo-db` | `postgres:17-alpine`, **no published port** |
| Web app | `todo-web` | `kanboard/kanboard:v1.2.59`, listens on 80 |
| Host port | `8080` | http://localhost:8080 → `todo-web:80` |

```
 browser ──► localhost:8080 ──► todo-web:80 ──(todo-net, DNS "todo-db")──► todo-db:5432
                                                                              │
                                                                     todo-data volume
```

## 1. Build it, in this order

```powershell
docker network create todo-net
docker volume create todo-data

docker run -d --name todo-db --network todo-net -v todo-data:/var/lib/postgresql/data -e POSTGRES_DB=kanboard -e POSTGRES_USER=kanboard -e POSTGRES_PASSWORD=kanboard123 postgres:17-alpine

docker logs todo-db        # wait for: "database system is ready to accept connections"

docker run -d --name todo-web --network todo-net -p 8080:80 -e DATABASE_URL=postgres://kanboard:kanboard123@todo-db:5432/kanboard kanboard/kanboard:v1.2.59

docker logs todo-web
```


Open http://localhost:8080 and log in as **admin / admin**.
Create a project, then add **three tasks**.

## 2. Checks

```powershell
# 1. todo-web has a port arrow (0.0.0.0:8080->80/tcp), todo-db only shows 5432/tcp
docker ps

# 2. The DB is not published: no output
docker port todo-db

# 3. Both containers are on todo-net
docker network inspect -f "{{range .Containers}}{{.Name}} {{end}}" todo-net

# 4. The volume is at the right path: todo-data /var/lib/postgresql/data
docker inspect -f "{{range .Mounts}}{{.Name}} {{.Destination}}{{end}}" todo-db
```

Look at the tasks straight in the database:

```powershell
docker exec -it todo-db psql -U kanboard -d kanboard -c "SELECT id, title FROM tasks;"
```

## 3. Acceptance test: recreate the DB and keep the tasks

```powershell
docker rm -f todo-db            # reload the page → error (the name todo-db no longer resolves)

docker run -d --name todo-db --network todo-net -v todo-data:/var/lib/postgresql/data -e POSTGRES_DB=kanboard -e POSTGRES_USER=kanboard -e POSTGRES_PASSWORD=kanboard123 postgres:17-alpine
```

Reload the page: the **three tasks are still there**.

### Why it works

- **The page errors** while the DB is gone because the name `todo-db` doesn't resolve.
- **todo-web finds the new DB without a restart**: it asks Docker's embedded DNS
  for `todo-db` on every new connection, so it gets the new container's IP.
- **The tasks survive** because they live in the named volume `todo-data`, not
  in the container. Without `-v`, the data would sit in the container's writable
  layer (or an anonymous volume). The new container would start empty.

## 4. Troubleshooting

| Symptom | Fix |
|---|---|
| `container name already in use` | `docker rm -f todo-db` (or `todo-web`), then rerun |
| `todo-db` exits right away | a required `-e` is missing (usually the password). Check `docker logs todo-db` |
| `no such host` / name does not resolve | the containers are not on the same network, or the name is misspelt |
| `Connection refused` | the DB is not ready yet. Wait, then `docker restart todo-web` |
| Authentication failed | the user/password in `DATABASE_URL` doesn't match the `POSTGRES_*` values |
| New password ignored | Postgres reads `POSTGRES_*` only on first start with an **empty** volume |
| `port is already allocated` | something else uses 8080. Stop it or use `-p 8081:80` |
| Tasks gone after recreate | the volume is mounted at the wrong path |

## 5. Cleanup (deletes the tasks)

```powershell
docker rm -f todo-web todo-db
docker volume rm todo-data
docker network rm todo-net
```
