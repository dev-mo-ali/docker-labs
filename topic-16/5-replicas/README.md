# Topic 16 – Lab 5: Replicas

Slides: https://devops-corse.pages.dev/docker/docker#146

Compose starts one container for each service by default. A service can also have
several identical copies, called **replicas**. In this lab `compose.yaml` asks for three
copies of the counter app's `web` service. All three share one Redis.

```
 service web (one description in compose.yaml, replicas: 3)
        │  docker compose up -d
        ▼
 5-replicas-web-1 ── localhost:16580 ─┐
 5-replicas-web-2 ── localhost:16581 ─┼──► 5-replicas-redis-1 (still one container)
 5-replicas-web-3 ── localhost:16582 ─┘
```

The number at the end of the name is the replica index. It says which copy this is,
not how many copies exist.

## Files

| File | What it is |
|---|---|
| `compose.yaml` | `web` with three replicas and a range of host ports, and `redis` |
| `Dockerfile`, `requirements.txt` | the counter app from lab 2 |
| `app.py` | the counter app; it also prints the container's host name, so you see which replica answered |

## Before you start

Open the terminal in the `topic-16` folder, then go into the lab folder:

```bash
cd 5-replicas
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-16`.

## 1. What the compose file says

```yaml
services:
  web:
    build: .
    deploy:
      replicas: 3                 # docker compose up -d starts three web containers
    ports:
      - "16580-16582:8080"        # three host ports for three replicas
```

- `deploy.replicas` sets the number of copies.
- The port range gives each replica its own host port. A fixed port such as
  `"16580:8080"` fits only one replica; the others fail with
  `Bind for 0.0.0.0:16580 failed: port is already allocated`.

## 2. Start it

```powershell
docker compose up --detach --build
docker compose ps
```

```
NAME                 SERVICE   PORTS
5-replicas-redis-1   redis     6379/tcp
5-replicas-web-1     web       0.0.0.0:16580->8080/tcp
5-replicas-web-2     web       0.0.0.0:16581->8080/tcp
5-replicas-web-3     web       0.0.0.0:16582->8080/tcp
```

One service, three containers. Only the number at the end of the name changes.
Docker picks which replica gets which port of the range, so your order can differ.

## 3. Three replicas, one counter

```powershell
curl.exe http://localhost:16580      # Bash: curl
curl.exe http://localhost:16581
curl.exe http://localhost:16582
```

```
Hello from replica 370b91141532! This page has been seen 1 times.
Hello from replica 3a50dfe99e9c! This page has been seen 2 times.
Hello from replica ae0c2e33a3f1! This page has been seen 3 times.
```

The replica name changes, but the count keeps going up: every replica writes to the
same Redis.

The service name `web` resolves to all three containers:

```powershell
docker compose exec redis nslookup web     # three addresses
```

## 4. The same from the command line: `--scale`

You can also set the number on the command line. It wins over the number in the file:

```powershell
docker compose up -d --scale web=2     # removes one replica
docker compose up -d --scale web=3     # back to three
docker compose up -d                   # no --scale: uses replicas from the file
```

The port range has three ports, so `--scale web=4` fails with `all ports are allocated`.

## 5. Which replica does a command reach?

Some commands work on the whole service, some on one container:

| Command | Reaches |
|---|---|
| `docker compose exec web hostname` | one replica: `5-replicas-web-1` |
| `docker compose exec --index 2 web hostname` | one replica: `5-replicas-web-2` |
| `docker compose logs web` | all replicas, each line marked `web-1`, `web-2`, `web-3` |
| `docker compose logs --index 2 web` | one replica: only the lines from `web-2` |
| `docker compose restart web` | all replicas |
| `docker compose stop web` | all replicas |

`exec` has no option for "all replicas". To run one command in every replica, loop over
the container IDs:

```powershell
# PowerShell
docker compose ps -q web | ForEach-Object { docker exec $_ hostname }
```

```bash
# Bash
for id in $(docker compose ps -q web); do
    docker exec "$id" hostname
done
```

```
370b91141532
3a50dfe99e9c
ae0c2e33a3f1
```

## 6. Three rules to remember

| Rule | Why |
|---|---|
| No Swarm needed | Compose scales on a single host by itself. All replicas run on that one machine: more copies, not more servers |
| No fixed name | A service with `container_name` cannot be scaled. Two containers cannot share one name, and Compose refuses the file: `can't set container_name and deploy.replicas as container name must be unique` |
| One host port each | A fixed host port fits only one replica. Use a port range, or publish no host port and put a proxy in front |

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `all ports are allocated` | more replicas than ports in the range. Make the range bigger or scale down |
| `port is already allocated` | another program uses one of 16580–16582 |
| `can't set container_name and deploy.replicas` | remove `container_name` from the service |
| `curl` prints an object or asks for parameters | in PowerShell use `curl.exe` |

## 8. Cleanup

```powershell
docker compose down --rmi all    # containers, network and the image
```
