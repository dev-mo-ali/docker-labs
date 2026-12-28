# PHP 3-tier app with Docker Compose

A task list in three tiers: an Nginx frontend, a PHP API and a MySQL database. The
database settings come from the `.env` file, not from `compose.yaml`.

| Tier | Service | Image | Port | Networks |
|---|---|---|---|---|
| Presentation | `frontend` | built from `frontend/` (Nginx) | host `8080` → `80` | `frontend` |
| Application | `backend` | built from `backend/` (`php:8.4-apache` + `pdo_mysql`) | `80`, not published | `frontend`, `backend` |
| Data | `database` | `mysql:8.4` | `3306`, not published | `backend` (`internal: true`) |

```
 browser ──► localhost:8080 ──► frontend (Nginx)
                                   │  /api/tasks → backend:80/index.php     network "frontend"
                                   ▼
                                backend (PHP + Apache)
                                   │                                       network "backend" (internal)
                                   ▼
                                database (MySQL) ── mysql_data volume
```

- Only `frontend` publishes a port.
- The `backend` network is `internal: true`: no route to the internet, container to container only.
- `backend` waits until `database` is **healthy**: the health check logs in and runs `SELECT 1`.
- `database/init.sql` creates the `tasks` table and two sample tasks the first time MySQL
  starts with an **empty** `mysql_data` volume.

## Files

```
PHP 3-Tier Application/
├── .env            # MYSQL_ROOT_PASSWORD, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD
├── compose.yaml    # uses ${MYSQL_...} from .env
├── frontend/       # Dockerfile, nginx.conf, index.html
├── backend/        # Dockerfile, index.php (the JSON API)
└── database/
    └── init.sql
```

Run all commands from this folder.

## 1. Variables from `.env`

Compose reads `.env` from the project folder and fills in every `${...}` in `compose.yaml`.
See the result without starting anything:

```powershell
docker compose config      # MYSQL_DATABASE: taskdb, DB_USERNAME: taskuser, ...
```

The same values go to MySQL (`MYSQL_*`, to create the database and user) and to PHP
(`DB_*`, to connect), so they always match.

## 2. Start it

```powershell
docker compose up -d --build
docker compose ps          # database "healthy", backend and frontend running
```

Open http://localhost:8080: the two sample tasks. Add and delete tasks.

## 3. The API

Nginx sends `/api/tasks` to `backend:80/index.php`, and the PHP script answers by HTTP method:

| Method | URL | Body | Answer |
|---|---|---|---|
| `GET` | `/api/tasks` | | all tasks, newest first |
| `POST` | `/api/tasks` | `{"title": "..."}` | `201` + the new `id` (`400` if empty or over 255 bytes) |
| `DELETE` | `/api/tasks?id=<id>` | | `Delete completed` (`400` for a bad id) |

```powershell
curl.exe http://localhost:8080/api/tasks                  # Bash: curl
```

## 4. Checks

```powershell
# Only frontend has a host port
docker compose ps

# The tasks, straight from MySQL (the values from .env)
docker compose exec database mysql -utaskuser -plab_password taskdb -e "SELECT * FROM tasks;"

# The backend network is internal (no internet). The project name comes from the
# folder name: "PHP 3-Tier Application" -> php3-tierapplication (see docker network ls)
docker network inspect php3-tierapplication_backend -f "{{.Internal}}"    # true

# The PHP logs (errors are written here, the page only says "Server error")
docker compose logs backend
```

## 5. Data persistence

```powershell
docker compose down        # removes containers and networks, keeps mysql_data
docker compose up -d       # your tasks are still there

docker compose down -v     # also deletes mysql_data: next start runs init.sql again
```

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `port is already allocated` | another lab uses 8080. Stop it, or change `'8080:80'` in `compose.yaml` |
| `variable is not set. Defaulting to a blank string` | `.env` is missing, or you ran Compose from another folder |
| `{"error":"Server error"}` | PHP can't reach MySQL: `docker compose logs backend` shows the reason |
| `Access denied for user` after changing `.env` | MySQL reads `MYSQL_*` only on an empty volume: `docker compose down -v`, then `up -d` |
| `backend` waits a long time | `database` isn't healthy yet: `docker compose logs database` |
| Page edits don't appear | the page is baked into the image: `docker compose up -d --build frontend` |

## 7. Cleanup

```powershell
docker compose down -v --rmi local     # containers, networks, the volume and the built images
```

> The passwords in `.env` are for local training only. Keep real `.env` files out of Git.
