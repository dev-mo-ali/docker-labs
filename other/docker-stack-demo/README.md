# Docker stack demo – a 3-tier app on Docker Swarm

`stack.yml` describes a small PHP app for **Swarm**: Nginx in front, PHP-FPM in the
middle (2 replicas), MySQL at the back. `docker stack deploy` turns each service into
a Swarm service.

| Service | Image | Replicas | Networks | Notes |
|---|---|---|---|---|
| `frontend` | `nginx:alpine` | 1 | `frontend` | host `8080` → `80`; config `nginx_config` → `/etc/nginx/conf.d/default.conf` |
| `backend` | `stack-demo-php:v1` (built from `php/`) | 2 | `frontend`, `backend` | PHP-FPM on `9000`; limits: 0.5 CPU, 256 MB; rolling updates one at a time |
| `database` | `mysql:8.4` | 1 | `backend` | volume `mysql_data`; config `mysql_init` → `init.sql`; runs on the manager only |

```
 browser ──► localhost:8080 ──► frontend (Nginx) ──fastcgi──► backend:9000 (PHP-FPM ×2)
                                                    overlay "frontend"   │
                                                                         ▼  overlay "backend"
                                                                     database (MySQL) ── mysql_data
```

The page lists the users from `init.sql` and shows the **container hostname** of the PHP
replica that answered.

What is new compared with Compose:

- **`deploy:`** is used: `replicas`, `resources.limits`, `update_config`,
  `restart_policy`, `placement.constraints`.
- **`configs:`** puts a file into the container without building an image or a bind
  mount. Swarm stores it in the cluster.
- **`overlay` networks** span every node of the swarm.
- `build:` is **ignored** by `docker stack deploy`: you build the image first.

## Files

```
docker-stack-demo/
├── stack.yml
├── nginx/default.conf   # fastcgi_pass backend:9000
├── php/                 # Dockerfile (php:8.4-fpm + pdo_mysql), index.php
└── mysql/init.sql       # users table + 4 users
```

Run all commands from this folder, on a Swarm **manager**.

## 1. Make a swarm (once)

```powershell
docker swarm init          # skip if "docker info" already shows "Swarm: active"
```

Docker Desktop is then a one-node swarm (the node is a manager).

## 2. Build the PHP image

```powershell
docker build -t stack-demo-php:v1 ./php
```

> On a swarm with **several** nodes, each node must be able to pull the image. Push it
> to a registry (e.g. `yourname/stack-demo-php:v1`) and use that name in `stack.yml`.

## 3. Deploy the stack

```powershell
docker stack deploy -c stack.yml demo
```

Swarm prefixes everything with the stack name: services `demo_frontend`, `demo_backend`,
`demo_database`, network `demo_backend`, volume `demo_mysql_data`.

```powershell
docker stack services demo     # REPLICAS 1/1, 2/2, 1/1
docker stack ps demo           # every task and the node it runs on
docker config ls               # demo_nginx_config, demo_mysql_init
```

Open http://localhost:8080 (MySQL needs a few seconds the first time; until then the page
says `Database unavailable`). Refresh a few times: the `Container:` name changes between
the two PHP replicas.

## 4. Scale

```powershell
docker service scale demo_backend=4
docker service ps demo_backend
```

## 5. Rolling update

Change the `<h1>` in `php/index.php`, then build a new tag and update the service:

```powershell
docker build -t stack-demo-php:v2 ./php
docker service update --image stack-demo-php:v2 demo_backend
docker service ps demo_backend       # tasks replaced one at a time, 10 s apart
```

`update_config` (`parallelism: 1`, `delay: 10s`) keeps the other replicas serving while
one is replaced. To go back: `docker service rollback demo_backend`.

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `this node is not a swarm manager` | run `docker swarm init` first |
| `backend` stays `0/2`, `No such image: stack-demo-php:v1` | build the image (step 2) on every node, or push it to a registry |
| Page says `Database unavailable` | MySQL is still starting: `docker service logs demo_database` |
| `frontend` keeps restarting, `host not found in upstream "backend"` | the backend isn't up yet. Swarm restarts Nginx until it is |
| `port is already allocated` / page from another lab | another lab (e.g. topic-17) uses 8080. Stop it first |
| Edits to `nginx/default.conf` or `init.sql` have no effect | a config can't change. Remove the stack and deploy again (and for `init.sql`, remove the volume too) |

## 7. Cleanup

```powershell
docker stack rm demo
docker volume rm demo_mysql_data      # stack rm keeps volumes (wait a few seconds after stack rm)
docker image rm stack-demo-php:v1 stack-demo-php:v2
docker swarm leave --force            # only if you made the swarm for this lab
```

> The passwords in `stack.yml` are for local training only. For real ones use Swarm
> **secrets** (`docker secret create`), not environment variables.
