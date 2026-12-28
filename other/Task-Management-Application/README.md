# Task Management App – a 3-tier app with Docker Compose

A to-do app in three tiers, each in its own container, plus phpMyAdmin to look into
the database. One `compose.yaml` starts all of them.

| Tier | Service | Image | Port | Networks |
|---|---|---|---|---|
| Presentation | `frontend` | built from `frontend/` (Nginx) | host `8080` → `80` | `frontend-network` |
| Application | `backend` | built from `backend/` (Python 3.12 + Flask) | `5000`, not published | `frontend-network`, `backend-network` |
| Data | `database` | `mysql:8.4` | `3306`, not published | `backend-network` |
| Admin tool | `phpmyadmin` | `phpmyadmin:latest` | host `127.0.0.1:8081` → `80` | `backend-network` |

```
 browser ──► localhost:8080 ──► frontend (Nginx)
                                   │  /api/...   frontend-network
                                   ▼
                                backend (Flask :5000)
                                   │             backend-network
                                   ▼
                                database (MySQL :3306) ── mysql-data volume
                                   ▲
 browser ──► 127.0.0.1:8081 ──► phpmyadmin
```

- Only `frontend` and `phpmyadmin` publish a port. The backend and the database are
  reachable only from other containers.
- `backend` is on both networks, so it is the only way from the frontend to the
  database. The frontend **cannot** reach the database.
- `backend` waits for `database` to be **healthy** (`mysqladmin ping`), not only started.
- `database/init.sql` creates the `tasks` table and three sample tasks the first time
  MySQL starts with an **empty** `mysql-data` volume.

See [frontend/README.md](frontend/README.md) for how Nginx serves the page and proxies `/api/`.

## Files

```
Task-Management-Application/
├── compose.yaml
├── frontend/      # Dockerfile, nginx.conf, index.html
├── backend/       # Dockerfile, app.py, requirements.txt
└── database/
    └── init.sql   # table + sample tasks
```

Run all commands from this folder.

## 1. Start it

```powershell
docker compose up -d --build
docker compose ps          # database "healthy", then backend, frontend and phpmyadmin running
```

The first start takes a while: MySQL initializes its data folder before it is healthy.

## 2. Use it

- http://localhost:8080: the to-do list with the three sample tasks. Add and delete tasks.
- http://127.0.0.1:8081: phpMyAdmin. Log in as `appuser` / `apppassword`, open `tododb` → `tasks`.

The API, through the frontend:

```powershell
curl.exe http://localhost:8080/api/tasks                  # Bash: curl
```

| Method | Path | Body |
|---|---|---|
| `GET` | `/api/tasks` | |
| `POST` | `/api/tasks` | `{"title": "..."}` |
| `DELETE` | `/api/tasks/<id>` | |

## 3. Checks

```powershell
# Only frontend and phpmyadmin have a host port
docker compose ps

# The database, straight from the MySQL container
docker compose exec database mysql -uappuser -papppassword tododb -e "SELECT * FROM tasks;"

# Service discovery: the frontend reaches the backend by name ...
docker compose exec frontend wget -qO- http://backend:5000/api/tasks

# ... but not the database (different network)
docker compose exec frontend ping -c 1 database    # bad address 'database'

# Which containers are on which network
docker network inspect task-management-application_backend-network -f "{{range .Containers}}{{.Name}} {{end}}"
```

## 4. Data persistence

```powershell
docker compose down            # removes the containers and networks, keeps mysql-data
docker compose up -d
```

Your tasks are still there. With `docker compose down -v` the volume is deleted, and the
next start runs `init.sql` again: only the three sample tasks.

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| `port is already allocated` | another lab uses 8080 or 8081. Stop it, or change the host port in `compose.yaml` |
| `backend` doesn't start for a minute | it waits for `database` to be healthy. Check `docker compose logs database` |
| `502 Bad Gateway` on `/api/...` | the backend is down: `docker compose logs backend` |
| `frontend` exits with `host not found in upstream "backend"` | the backend container doesn't exist yet. Run `docker compose up -d` again |
| Changes to `init.sql` have no effect | it runs only on an empty volume: `docker compose down -v`, then `up -d` |
| Page edits don't appear | the page is baked into the image: `docker compose up -d --build frontend` |

## 6. Cleanup

```powershell
docker compose down -v --rmi local     # containers, networks, the volume and the built images
```

> The passwords in `compose.yaml` are for local training only.
