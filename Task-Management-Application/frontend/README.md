# Frontend — Presentation Tier

The frontend is the part of the Todo application that users see in the browser. It is a single HTML page served by **Nginx**. The same Nginx also forwards API calls to the Flask backend.

## Files

| File         | Purpose                                                        |
| ------------ | -------------------------------------------------------------- |
| `Dockerfile` | Builds the frontend image from `nginx:alpine`                  |
| `nginx.conf` | Serves the page and proxies `/api/` requests to the backend    |
| `index.html` | The Todo page: HTML, CSS and JavaScript in one file            |

## How it works

```
Browser ──► http://localhost:8080
              │
              ▼
        ┌──────────────┐
        │ Nginx  :80   │
        │              │── /        → index.html (static file)
        │              │── /api/... → http://backend:5000/api/...
        └──────────────┘
                 │  frontend-network
                 ▼
        ┌──────────────┐
        │ Flask :5000  │
        └──────────────┘
```

1. The browser opens `http://localhost:8080`. Docker forwards host port `8080` to port `80` in the container.
2. Nginx returns `index.html`.
3. The page's JavaScript calls `/api/tasks` on the **same address**. The browser never talks to the backend directly.
4. Nginx matches `location /api/` and passes the request to `http://backend:5000`.
5. Docker's internal DNS resolves the name `backend` to the backend container's IP on `frontend-network`.

Because the page and the API share one address, there are no cross-origin (CORS) problems, and the backend does not need a published port.

## Dockerfile

```dockerfile
FROM nginx:alpine

COPY index.html /usr/share/nginx/html/index.html

COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
```

| Line                                 | Meaning                                                              |
| ------------------------------------ | -------------------------------------------------------------------- |
| `FROM nginx:alpine`                  | Small official Nginx image based on Alpine Linux                     |
| `COPY index.html ...`                | Puts the page in Nginx's default web root                            |
| `COPY nginx.conf ...`                | Replaces the default site configuration with ours                    |
| `EXPOSE 80`                          | Documents that the container listens on port 80 (it does not publish it) |

No `CMD` is needed. The base image already starts Nginx in the foreground.

## nginx.conf

```nginx
server {
    listen 80;

    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    location /api/ {
        proxy_pass http://backend:5000;
    }
}
```

| Directive                         | Meaning                                                                  |
| --------------------------------- | ------------------------------------------------------------------------ |
| `listen 80`                       | Accept HTTP on port 80 inside the container                              |
| `root` / `index`                  | Serve files from the web root; `/` returns `index.html`                  |
| `try_files $uri $uri/ =404`       | Return the file if it exists, otherwise 404                              |
| `location /api/`                  | Every URL starting with `/api/` goes to the backend                      |
| `proxy_pass http://backend:5000`  | No trailing path, so the full URI is kept: `/api/tasks` → `backend:5000/api/tasks` |

## index.html

The page calls three API endpoints with `fetch()`:

| Action          | Request                    | Body                    |
| --------------- | -------------------------- | ----------------------- |
| Load the list   | `GET /api/tasks`           | —                       |
| Add a task      | `POST /api/tasks`          | `{"title": "..."}` JSON |
| Delete a task   | `DELETE /api/tasks/<id>`   | —                       |

After each add or delete the page reloads the list. Task titles are inserted with `textContent`, not `innerHTML`, so a title containing HTML is shown as plain text instead of being run in the browser.

## In compose.yaml

```yaml
frontend:
  build: ./frontend
  ports:
    - "8080:80"
  depends_on:
    - backend
  networks:
    - frontend-network
```

- `build: ./frontend` builds the image from this folder's `Dockerfile`.
- `"8080:80"` publishes container port 80 on host port 8080. This is the only port the application publishes.
- `depends_on: - backend` only controls **start order**. It does not wait for the backend to be ready.
- The frontend is only on `frontend-network`, so it can reach the backend but **not** the database.

## Common tasks

Run these from the project root (the folder with `compose.yaml`).

| Task                                   | Command                                          |
| -------------------------------------- | ------------------------------------------------ |
| Build and start the frontend           | `docker compose up -d --build frontend`          |
| See the frontend logs                  | `docker compose logs -f frontend`                |
| Open a shell in the container          | `docker compose exec frontend sh`                |
| Check the Nginx configuration          | `docker compose exec frontend nginx -t`          |
| Call the backend from the frontend     | `docker compose exec frontend wget -qO- http://backend:5000/api/tasks` |
| Try to reach the database (should fail)| `docker compose exec frontend ping -c 1 database` |

### Changing the page

`index.html` is copied into the image at build time, so edits do **not** appear until you rebuild:

```
docker compose up -d --build frontend
```

Then refresh the browser. If the old page still shows, do a hard refresh (`Ctrl+F5`).

## Troubleshooting

| Symptom                                           | Likely cause and fix                                                                 |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `localhost:8080` does not open                    | Frontend not running, or port 8080 is in use. Check `docker compose ps`.             |
| Page loads but the list is empty and stays empty  | Backend is down or still starting. Check `docker compose logs backend`.             |
| `502 Bad Gateway` on `/api/...`                   | Nginx can't reach the backend. Make sure the backend is up, then retry.              |
| Frontend exits with `host not found in upstream "backend"` | Nginx starts before the backend container exists. Start the backend, then `docker compose up -d frontend`. |
| Page edits don't appear                           | The page is baked into the image. Rebuild with `--build`.                            |
| `ping database` fails from the frontend           | Expected. The database is only on `backend-network`.                                 |
