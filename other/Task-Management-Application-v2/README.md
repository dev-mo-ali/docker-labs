# Docker Compose Lab — 3-Tier Task Management Application

A simple **Todo List** application used to teach Docker Compose. You will see how several containers communicate and work together as one application.

## 1. Application architecture

| Tier         | Service    | Technology        | Responsibility              |
| ------------ | ---------- | ----------------- | --------------------------- |
| Presentation | `frontend` | Nginx + HTML + JS | User interface, API proxy   |
| Application  | `backend`  | Python Flask      | REST API                    |
| Data         | `database` | MySQL 8.4         | Store tasks                 |
| Cache        | `redis`    | Redis 7           | Page-view counter           |

Optional admin tools (started only with the `tools` profile):

| Service        | Image                       | Purpose                    |
| -------------- | --------------------------- | -------------------------- |
| `phpmyadmin`   | `phpmyadmin:latest`         | Browse and edit MySQL data |
| `redisinsight` | `redis/redisinsight:latest` | Browse Redis keys          |

Flask is used instead of a larger framework to keep the lab focused on Docker rather than application development.

### Networking

```
                    host :8080
                        │
 edge-network   ┌───────▼───────┐
 (internet)     │   frontend    │
                └───────┬───────┘
 frontend-network       │ /api/*  →  backend:5000
 (internal)     ┌───────▼───────┐
                │    backend    │
                └───┬───────┬───┘
 backend-network    │       │
 (internal)   ┌─────▼────┐ ┌▼───────┐
              │ database │ │ redis  │
              └──────────┘ └────────┘
```

| Network            | `internal` | Members                                         | Purpose                                 |
| ------------------ | ---------- | ----------------------------------------------- | --------------------------------------- |
| `edge-network`     | no         | `frontend`, `phpmyadmin`, `redisinsight`        | Lets published ports reach the host     |
| `frontend-network` | **yes**    | `frontend`, `backend`                           | Nginx → Flask API                       |
| `backend-network`  | **yes**    | `backend`, `database`, `redis`, admin tools     | API → MySQL and Redis                   |

- **`internal: true`** networks have no route to the outside world. `backend`, `database` and `redis` are only on internal networks, so they **cannot reach the internet**.
- Published ports need at least one non-internal network, so only the services that publish ports (the frontend and the admin tools) also join `edge-network`.
- The backend joins both internal networks, so it is the only bridge between the UI and the data tier. The frontend cannot reach MySQL or Redis at all.
- MySQL and Redis publish no ports.
- phpMyAdmin (`8081`) and RedisInsight (`5540`) are bound to `127.0.0.1`, so they are reachable only from the machine running Docker.
- Building images still has internet access (for `pip install`), because builds don't use these runtime networks.

## 2. Learning objectives

- Docker Compose services
- Building custom Docker images
- Container networking and service discovery
- Port mapping
- Environment variables
- Named volumes and data persistence
- Health checks and service dependencies
- Network isolation and internal (no-internet) networks
- Restart policies, resource limits and log rotation
- Compose profiles for optional services

## 3. Project structure

```
Task-Management-Application/
├── compose.yaml
├── README.md
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── html/
│       └── index.html
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app.py
└── database/
    └── init.sql
```

## 4. Docker Compose configuration

`compose.yaml`

```yaml
services:

  # ==============================
  # Frontend
  # ==============================
  frontend:
    build: ./frontend
    ports:
      - "8080:80"
    volumes:
      # Mount the whole html/ folder (not a single file) so edits show up on refresh,
      # even when editors save by replacing the file.
      - ./frontend/html:/usr/share/nginx/html:ro
    depends_on:
      backend:
        condition: service_healthy
    networks:
      - edge-network       # publishes port 8080 to the host
      - frontend-network   # talks to the backend
    restart: unless-stopped
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

  # ==============================
  # Backend
  # ==============================
  backend:
    build: ./backend
    environment:
      DB_HOST: database
      DB_USER: appuser
      DB_PASSWORD: apppassword
      DB_NAME: tododb
      REDIS_HOST: redis
      REDIS_PORT: "6379"
    depends_on:
      database:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - frontend-network
      - backend-network
    restart: unless-stopped

    cpus: 0.5
    mem_limit: 256m

    healthcheck:
      test:
        - CMD
        - python
        - -c
        - "import urllib.request; urllib.request.urlopen('http://localhost:5000/api/tasks')"
      interval: 10s
      timeout: 5s
      retries: 3
      start_period: 10s

    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

  # ==============================
  # MySQL Database
  # ==============================
  database:
    image: mysql:8.4
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: tododb
      MYSQL_USER: appuser
      MYSQL_PASSWORD: apppassword
    volumes:
      - mysql-data:/var/lib/mysql
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    healthcheck:
      test:
        - CMD-SHELL
        - 'mysql -h 127.0.0.1 -u$$MYSQL_USER -p$$MYSQL_PASSWORD $$MYSQL_DATABASE -e "SELECT 1 FROM tasks LIMIT 1"'
      interval: 5s
      timeout: 5s
      retries: 20
      start_period: 30s
    networks:
      - backend-network
    restart: unless-stopped

  # ==============================
  # phpMyAdmin
  # ==============================
  phpmyadmin:
    image: phpmyadmin:latest
    ports:
      - "127.0.0.1:8081:80"
    environment:
      PMA_HOST: database
      PMA_PORT: "3306"
    depends_on:
      database:
        condition: service_healthy
    networks:
      - edge-network       # publishes its port to the host
      - backend-network
    profiles:
      - tools

  # ==============================
  # Redis
  # ==============================
  redis:
    image: redis:7-alpine
    networks:
      - backend-network
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5

  # ==============================
  # Redis Insight
  # ==============================
  redisinsight:
    image: redis/redisinsight:latest
    ports:
      - "127.0.0.1:5540:5540"
    volumes:
      - redisinsight-data:/data
    depends_on:
      redis:
        condition: service_healthy
    networks:
      - edge-network       # publishes its port to the host
      - backend-network
    profiles:
      - tools

# ==============================
# Networks
# ==============================
networks:
  # Normal bridge network: only services that publish ports join it.
  # Published ports need at least one non-internal network to work.
  edge-network:
    driver: bridge

  # internal: true = no route to the internet, container-to-container only.
  frontend-network:
    driver: bridge
    internal: true

  backend-network:
    driver: bridge
    internal: true

# ==============================
# Volumes
# ==============================
volumes:
  mysql-data:
  redisinsight-data:
```

### Key settings explained

| Setting                                          | Explanation                                                                                               |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `depends_on` + `condition: service_healthy`      | A service starts only after its dependencies pass their health checks.                                    |
| Database health check `SELECT 1 FROM tasks`      | Passes only after `init.sql` has run, not merely when MySQL is accepting connections.                     |
| `-h 127.0.0.1` in the database health check      | Forces a TCP connection. During first-time init MySQL runs without networking, so the check waits for it. |
| `$$MYSQL_USER`                                   | `$$` escapes `$` so the variable is expanded inside the container, not by Compose.                        |
| Backend health check                             | Calls `/api/tasks` with Python, since the slim image has no `curl`.                                       |
| `restart: unless-stopped`                        | Restarts containers after a crash or Docker restart, unless you stopped them yourself.                    |
| `cpus: 0.5`, `mem_limit: 256m`                   | Limits the backend to half a CPU and 256 MB of RAM.                                                       |
| `logging` with `max-size` / `max-file`           | Rotates container logs so they cannot fill the disk.                                                      |
| `profiles: [tools]`                              | phpMyAdmin and RedisInsight start only when the `tools` profile is enabled.                               |
| Frontend `volumes: ./frontend/html:...:ro`       | Bind-mounts the html folder so edits appear on browser refresh, without rebuilding the image.             |

## 5. Database tier

`database/init.sql`

```sql
CREATE TABLE IF NOT EXISTS tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL
);

INSERT INTO tasks (title) VALUES
    ('Learn Docker'),
    ('Learn Docker Compose'),
    ('Learn Docker Networking');
```

Scripts in `/docker-entrypoint-initdb.d/` run **only the first time** the `mysql-data` volume is created. To re-run them, remove the volume with `docker compose down -v`.

## 6. Backend tier

`backend/requirements.txt`

```
flask
mysql-connector-python
redis
```

`backend/Dockerfile`

```dockerfile
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

EXPOSE 5000

CMD ["python", "app.py"]
```

`backend/app.py`

```python
from flask import Flask, jsonify, request
import mysql.connector
import redis
import os
import time

app = Flask(__name__)

cache = redis.Redis(
    host=os.environ.get("REDIS_HOST", "redis"),
    port=int(os.environ.get("REDIS_PORT", "6379")),
    decode_responses=True,
    socket_connect_timeout=2,
    socket_timeout=2,
)


def get_db():
    # MySQL can briefly become unavailable after the container reports healthy.
    # Retry connection establishment so a request can recover from that window.
    for attempt in range(5):
        try:
            return mysql.connector.connect(
                host=os.environ["DB_HOST"],
                user=os.environ["DB_USER"],
                password=os.environ["DB_PASSWORD"],
                database=os.environ["DB_NAME"]
            )
        except mysql.connector.Error:
            if attempt == 4:
                raise
            time.sleep(2)


@app.get("/api/tasks")
def get_tasks():
    db = get_db()
    cursor = db.cursor(dictionary=True)

    cursor.execute("SELECT * FROM tasks ORDER BY id")
    tasks = cursor.fetchall()

    cursor.close()
    db.close()

    return jsonify(tasks)


@app.post("/api/tasks")
def add_task():
    data = request.get_json(silent=True)
    title = data.get("title") if isinstance(data, dict) else None

    if not isinstance(title, str):
        return jsonify({"error": "Invalid title"}), 400

    title = title.strip()

    if not title or len(title) > 255:
        return jsonify({"error": "Invalid title"}), 400

    db = get_db()
    cursor = db.cursor()

    cursor.execute(
        "INSERT INTO tasks (title) VALUES (%s)",
        (title,)
    )

    db.commit()
    cursor.close()
    db.close()

    return jsonify({"message": "Task added"}), 201


@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    db = get_db()
    cursor = db.cursor()

    cursor.execute(
        "DELETE FROM tasks WHERE id = %s",
        (task_id,)
    )

    db.commit()
    cursor.close()
    db.close()

    return jsonify({"message": "Task deleted"})


@app.post("/api/visits")
def count_visit():
    # Each page load increments a counter stored in Redis.
    # If Redis is down, report it without breaking the task API.
    try:
        visits = cache.incr("visits")
    except redis.RedisError:
        return jsonify({"error": "Redis unavailable"}), 503

    return jsonify({"visits": visits})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
```

### API endpoints

| Method   | Path              | Description                                    |
| -------- | ----------------- | ---------------------------------------------- |
| `GET`    | `/api/tasks`      | List all tasks                                 |
| `POST`   | `/api/tasks`      | Add a task. Body: `{"title": "..."}` (1–255 characters) |
| `DELETE` | `/api/tasks/<id>` | Delete a task                                  |
| `POST`   | `/api/visits`     | Increment and return the Redis page-view counter |

If Redis is down, `/api/visits` returns `503` and the task endpoints keep working. The page then shows the counter as "unavailable".

## 7. Frontend tier

`frontend/Dockerfile`

```dockerfile
FROM nginx:alpine

COPY html/ /usr/share/nginx/html/

COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
```

`frontend/nginx.conf`

```nginx
server {
    listen 80;

    root /usr/share/nginx/html;
    index index.html;

    # Read files from disk on every request so bind-mounted edits are served immediately.
    sendfile off;

    location / {
        try_files $uri $uri/ =404;

        # Make the browser re-check the page on every load instead of using a cached copy.
        add_header Cache-Control "no-cache";
    }

    location /api/ {
        proxy_pass http://backend:5000;
    }
}
```

Nginx uses `backend:5000` instead of an IP address. Docker's internal DNS resolves the service name to the backend container.

### Live editing

`compose.yaml` bind-mounts `./frontend/html` over `/usr/share/nginx/html`, so edits to `frontend/html/index.html` show up as soon as you refresh the browser. You don't need to rebuild or restart anything.

- The whole **folder** is mounted, not the single file. Many editors save by writing a new file and renaming it over the old one. A single-file mount keeps pointing at the old file, but a folder mount always sees the current one.
- `sendfile off;` makes Nginx read the file from disk on each request, which avoids stale content on Docker Desktop shared folders.
- `Cache-Control: no-cache` makes the browser check with Nginx on every load instead of showing a cached copy.
- Only `html/` is mounted, so `Dockerfile` and `nginx.conf` are never served to visitors.
- The image still copies `html/` at build time, so it also works without the bind mount, for example on a server.

Changes to `nginx.conf` itself are not live. Apply them with `docker compose up -d --build frontend`.

`frontend/html/index.html` is a single page styled with Tailwind CSS (loaded from a CDN, so the browser needs internet access). On load it:

1. Calls `POST /api/visits` and shows the page-view counter in the header.
2. Calls `GET /api/tasks` and renders the task list.

Adding and deleting tasks call `POST /api/tasks` and `DELETE /api/tasks/<id>`, then reload the list.

## 8. Running the lab

| Step | Command                                  | Purpose                              |
| ---- | ---------------------------------------- | ------------------------------------ |
| 1    | `docker compose config`                  | Validate configuration               |
| 2    | `docker compose pull`                    | Pull service images                  |
| 3    | `docker compose build`                   | Build custom images                  |
| 4    | `docker compose up -d`                   | Start the application                |
| 5    | `docker compose --profile tools up -d`   | Also start phpMyAdmin and RedisInsight |
| 6    | `docker compose ps`                      | List services and health status      |
| 7    | `docker compose images`                  | List images                          |
| 8    | `docker compose logs -f`                 | Follow logs                          |
| 9    | `docker compose top`                     | Display processes                    |
| 10   | `docker compose stop`                    | Stop services                        |
| 11   | `docker compose start`                   | Start existing services              |
| 12   | `docker compose restart`                 | Restart services                     |
| 13   | `docker compose --profile tools down`    | Remove containers and networks       |

| Service      | URL                   | Host port | Internal port |
| ------------ | --------------------- | --------- | ------------- |
| Todo app     | http://localhost:8080 | 8080      | 80            |
| phpMyAdmin   | http://localhost:8081 | 8081      | 80            |
| RedisInsight | http://localhost:5540 | 5540      | 5540          |
| Backend      | —                     | —         | 5000          |
| MySQL        | —                     | —         | 3306          |
| Redis        | —                     | —         | 6379          |

If you deploy on an EC2 instance, open the app at `http://<EC2_PUBLIC_IP>:8080` and allow TCP port 8080 in the security group.

### Admin tools

**phpMyAdmin**: log in with server `database`, username `appuser`, password `apppassword`, then open the `tododb` database and its `tasks` table.

**RedisInsight**: add a database with host `redis` and port `6379`, then look at the `visits` key.

Both tools are bound to `127.0.0.1`. On EC2, reach them through SSH port forwarding instead of opening ports to the internet:

```
ssh -i key.pem -L 8081:127.0.0.1:8081 -L 5540:127.0.0.1:5540 ubuntu@EC2_PUBLIC_IP
```

Then open `http://localhost:8081` or `http://localhost:5540` on your laptop.

## 9. Lab checklist

- [ ] Create the project directory and files.
- [ ] Validate the Docker Compose configuration.
- [ ] Build and start the application.
- [ ] Open the application and add three tasks.
- [ ] Refresh the page and watch the Redis page-view counter increase.
- [ ] Inspect the backend container logs.
- [ ] Access the MySQL container and query the `tasks` table.
- [ ] Read the `visits` key with `redis-cli`.
- [ ] Inspect the three Docker networks and find which ones are `internal`.
- [ ] Confirm the backend cannot reach the internet.
- [ ] Test service discovery from the frontend container.
- [ ] Stop the backend and observe the application failure.
- [ ] Restart the backend and verify recovery.
- [ ] Stop Redis and observe that tasks still work.
- [ ] Remove and recreate containers and compare MySQL and Redis persistence.
- [ ] Start the `tools` profile and use phpMyAdmin and RedisInsight.
- [ ] Delete the lab resources, including volumes.

## 10. Practical experiments

### Experiment A — Service discovery

Enter the frontend container and call the backend by its service name:

```
docker compose exec frontend sh
wget -qO- http://backend:5000/api/tasks
```

Now confirm the backend tier is cut off from the internet while the frontend is not:

```
docker compose exec backend python -c "import urllib.request; urllib.request.urlopen('https://example.com', timeout=5)"
docker compose exec frontend wget -q -T 5 -O /dev/null https://example.com && echo reachable
```

The first command fails with a name-resolution error. The second prints `reachable`.

### Experiment B — Database access

```
docker compose exec database mysql -u appuser -p tododb
```

Password: `apppassword`

```sql
SELECT * FROM tasks;
```

### Experiment C — Redis access

```
docker compose exec redis redis-cli GET visits
docker compose exec redis redis-cli SET visits 1000
```

Refresh the browser. The counter continues from 1001.

### Experiment D — Service failure

```
docker compose stop backend
```

Refresh the browser. The task list and counter fail because the application tier is unavailable.

```
docker compose start backend
```

Now stop Redis instead:

```
docker compose stop redis
```

Refresh the browser. Tasks still load, but the counter shows "unavailable". The backend handles the Redis failure instead of crashing.

```
docker compose start redis
```

### Experiment E — Data persistence

Add some tasks and refresh the page a few times, then run:

```
docker compose down
docker compose up -d
```

- The **tasks are still there**, because MySQL stores its data in the named volume `mysql-data`.
- The **page-view counter starts again from 1**. Redis has no named volume in `compose.yaml`. Its `/data` directory lives in an anonymous volume tied to the old container, and the new container gets a fresh, empty one.

Challenge: add a named volume `redis-data` mounted at `/data` in the `redis` service, repeat the experiment and confirm the counter survives.

### Experiment F — Complete cleanup

```
docker compose --profile tools down -v --rmi local
```

**Warning:** `-v` permanently removes the volumes and all their data.

## 11. Evaluation questions

| Question                                                     | Concept                 |
| ------------------------------------------------------------ | ----------------------- |
| Why do we use `compose.yaml`?                                | Container orchestration |
| Why don't we publish ports 3306 and 6379?                    | Security                |
| How does Nginx find the backend?                             | Docker DNS              |
| Why does the backend join two networks?                      | Network isolation       |
| Why does the frontend need `edge-network`?                   | Internal networks       |
| What happens without a volume?                               | Data persistence        |
| Why did the tasks survive `down` but the counter did not?    | Named vs. no volume     |
| What is the difference between `stop` and `down`?            | Container lifecycle     |
| Why do we use health checks with `depends_on`?               | Service readiness       |
| What is the difference between `build` and `image`?          | Image management        |
| Why don't phpMyAdmin and RedisInsight start with `up -d`?    | Compose profiles        |

**Estimated lab duration:** 75–100 minutes.

> This is a beginner-friendly training project, not a production-ready application. It intentionally uses plain-text credentials, the Flask development server and unpinned dependencies.
