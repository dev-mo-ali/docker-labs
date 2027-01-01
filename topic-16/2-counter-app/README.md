# Topic 16 – Lab 1: a hit counter with Docker Compose

A Flask web app counts page hits in Redis. Instead of several `docker run`
commands, **one file** (`compose.yaml`) describes both containers, their network and
their volume, and **one command** starts them.

| Piece | Name in `compose.yaml` | Details |
|---|---|---|
| Web app | service `web` | built from the `Dockerfile` here (Python 3.13 + Flask), listens on `8080` |
| Cache | service `redis` | `redis:alpine` image, saves its data to disk (`--appendonly yes`) |
| Network | `counter-net` | both services join it, so `web` reaches Redis by the name `redis` |
| Volume | `counter-vol` | mounted at `/data` in `redis`, keeps the hit count |
| Host port | `16180` | http://localhost:16180 → `web:8080` |

```
 browser ──► localhost:16180 ──► web:8080 ──(counter-net, DNS "redis")──► redis:6379
                                                                            │
                                                                     counter-vol volume
```

Files: `app.py`, `requirements.txt`, `Dockerfile`, `compose.yaml`.

Run all commands from the `1-counter-app` folder.

## 1. What the compose file says

```yaml
services:
  web:
    build: .                 # build the image from the Dockerfile in this folder
    ports:
      - "16180:8080"          # host 16180 -> container 8080
    networks: [counter-net]
    depends_on: [redis]      # start redis first (it does not wait until redis is ready)
    restart: unless-stopped

  redis:
    image: redis:alpine
    command: redis-server --appendonly yes
    networks: [counter-net]
    volumes:
      - counter-vol:/data

networks:
  counter-net:

volumes:
  counter-vol:
```

`app.py` connects with `redis.Redis(host="redis", ...)`: the **service name** is the
host name.

## 2. Start it

```powershell
docker compose up --detach      # build web, pull redis, create network + volume, start both
docker compose ps               # web and redis: running
```

Compose prefixes everything with the project name (the folder name): the containers are
`1-counter-app-web-1` and `1-counter-app-redis-1`, the network is `1-counter-app_counter-net`.

## 3. Use it

```powershell
curl.exe http://localhost:16180      # Bash: curl
curl.exe http://localhost:16180
```

```
Hello from Compose! This page has been seen 1 times.
Hello from Compose! This page has been seen 2 times.
```

Read the counter straight from Redis:

```powershell
docker compose exec redis redis-cli get hits     # "2"
```

Other useful commands:

```powershell
docker compose logs -f web      # follow the web logs (Ctrl+C to exit)
docker compose top              # the processes in each service
docker network ls               # 1-counter-app_counter-net
docker volume ls                # 1-counter-app_counter-vol
```

## 4. The count survives `down`, but not `down --volumes`

```powershell
docker compose down             # removes the containers and the network, keeps the volume
docker compose up --detach
curl.exe http://localhost:16180  # seen 3 times: the count is still there

docker compose down --volumes   # also removes counter-vol
docker compose up --detach
curl.exe http://localhost:16180  # seen 1 times: a new, empty volume
```

## 5. Change the code

The code is baked into the image, so a change needs a rebuild:

1. In `app.py` change the text `Hello from Compose!`.
2. Rebuild and restart only what changed:

```powershell
docker compose up --detach --build
curl.exe http://localhost:16180  # new text, the count goes on
```

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `port is already allocated` | something else uses 16180. Change `"16180:8080"` to another host port, e.g. `"16181:8080"` |
| `redis.exceptions.ConnectionError` in `docker compose logs web` | Redis was not ready yet. `restart: unless-stopped` restarts `web`; or run `docker compose restart web` |
| `Error -2 connecting to redis:6379. Name does not resolve` | `web` and `redis` are not on the same network. Check the `networks` lines |
| Old text after editing `app.py` | you forgot `--build` |
| `curl` prints an object or asks for parameters | in PowerShell use `curl.exe` |

## 7. Cleanup

```powershell
docker compose down --volumes --rmi all    # containers, network, volume and the images
```
