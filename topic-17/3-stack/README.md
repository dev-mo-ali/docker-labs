# Topic 17 – Lab 3: Deploy a whole app to the Swarm with a Docker stack

Slides: https://devops-corse.pages.dev/docker/docker

In [1-swarm](../1-swarm/README.md) you started services one by one with
`docker service create`. A **stack** does it from a file: you describe all the
services, networks, volumes, configs and secrets of an app in one YAML file
(the Compose format), and `docker stack deploy` creates them in the Swarm.

```
 browser ──► localhost:17380 ──► proxy (nginx, 2 replicas) ──► app (whoami, 3 replicas)
                                 frontend + backend           backend
                                                              redis (1 replica, on the manager, volume)
```

`traefik/whoami` is a tiny web server that answers with the name of the container
that served the request (`Hostname:`) and a name we choose (`Name:`). That makes load
balancing and updates easy to see.

## Files

| File | What it is |
|---|---|
| `stack.yaml` | the stack: `proxy` (nginx), `app` (`traefik/whoami`), `redis` |
| `nginx.conf` | the nginx config, given to `proxy` as a Swarm **config** |

## Before you start

**Needs:** the 3-node Swarm from [1-swarm](../1-swarm/README.md) must be
running (its steps 1 to 4), and its service list should be empty (remove the `web`
service of 1-swarm: `docker exec manager docker service rm web`). The manager maps port
17380 to your host for this lab. Check it:

```powershell
docker exec manager docker node ls          # manager, worker1, worker2: Ready
docker exec manager docker service ls       # empty
```

Open the terminal in the `topic-17` folder, then go into the lab folder:

```bash
cd 3-stack
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-17`.

Swarm commands run **inside** the manager: `docker exec manager docker ...`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.
> Without it, Git Bash turns `manager:/lab` into `manager:C:/Program Files/Git/lab`.

## 1. A stack file is a Compose file with `deploy:`

`docker stack deploy` reads the same format as `docker compose`, but runs it on a
Swarm. Some keys change meaning:

| Key | `docker compose up` (one machine) | `docker stack deploy` (Swarm) |
|---|---|---|
| `build:` | builds the image | **ignored**: the nodes pull the image, so it must be in a registry |
| `deploy:` (`replicas`, `placement`, `update_config`, ...) | mostly ignored | used |
| `restart:` | used | ignored: use `deploy.restart_policy` |
| `container_name:` | used | ignored: Swarm names the tasks `<stack>_<service>.<n>` |
| `depends_on:` | start order | ignored: every service must cope with the others not ready yet |
| `networks:` default driver | `bridge` (one machine) | `overlay` (spans all the nodes) |
| `configs:` / `secrets:` | bind-mounted files | stored in the Swarm, sent only to the tasks that use them |

Everything a stack creates gets the stack name as a prefix: the stack `shop` makes
`shop_proxy`, `shop_backend`, `shop_nginx_conf`, and so on.

Look at `stack.yaml` now. The parts that matter:

```yaml
services:
  proxy:
    image: nginx:alpine
    ports:
      - "17380:80"                # routing mesh: 17380 on every node
    configs:
      - source: nginx_conf
        target: /etc/nginx/conf.d/default.conf
    networks: [frontend, backend]
    deploy:
      replicas: 2

  app:
    image: traefik/whoami:v1.10
    environment:
      WHOAMI_NAME: v1
    networks: [backend]
    deploy:
      replicas: 3
      update_config:
        parallelism: 1            # one task at a time
        delay: 5s
        order: start-first        # new task up before the old one stops
        failure_action: rollback

  redis:
    image: redis:7-alpine
    volumes:
      - redis-data:/data
    deploy:
      placement:
        constraints:
          - node.role == manager  # the volume lives on one node: keep the task there
```

## 2. Deploy the stack

`docker stack deploy` runs inside the manager, and it reads the files there. Copy the
stack file and the nginx config into the manager, then deploy:

```powershell
docker exec manager mkdir -p /lab
docker cp stack.yaml manager:/lab/stack.yaml
docker cp nginx.conf manager:/lab/nginx.conf

docker exec manager docker stack deploy -c /lab/stack.yaml shop
```

```
Creating network shop_backend
Creating network shop_frontend
Creating config shop_nginx_conf
Creating service shop_proxy
Creating service shop_app
Creating service shop_redis
```

`stack deploy` only sends the wanted state to the Swarm and returns. The nodes then
pull the images and start the tasks: this takes a minute the first time.

## 3. Look at the stack

```powershell
docker exec manager docker stack ls                  # shop  3 services
docker exec manager docker stack services shop       # wait until all are 2/2, 3/3, 1/1
docker exec manager docker stack ps shop             # every task, and the node it runs on
```

```
ID             NAME         MODE         REPLICAS   IMAGE                  PORTS
xn8d400yi4xe   shop_app     replicated   3/3        traefik/whoami:v1.10
4bm0nafwx5rn   shop_proxy   replicated   2/2        nginx:alpine           *:17380->80/tcp
qj0eswgjxtrm   shop_redis   replicated   1/1        redis:7-alpine
```

The other objects the stack created:

```powershell
docker exec manager docker network ls --filter name=shop_    # shop_backend, shop_frontend: overlay, swarm scope
docker exec manager docker config ls                          # shop_nginx_conf
docker exec manager docker volume ls                          # shop_redis-data (on the manager only)
```

## 4. Load balancing and service discovery

Send a few requests. Each one goes: routing mesh → one `proxy` task → the `app`
service → one `app` task.

PowerShell:

```powershell
1..6 | ForEach-Object { curl.exe -s localhost:17380 | Select-String "Hostname" }
```

Bash / Git Bash:

```bash
for i in 1 2 3 4 5 6; do curl -s localhost:17380 | grep Hostname; done
```

```
Hostname: 3f1c2a9b7d10
Hostname: 8e04b6c5a2f1
Hostname: c71d9e0f4b33
Hostname: 3f1c2a9b7d10
...
```

Three different hostnames: the three `app` tasks take turns.

How does nginx find them? `nginx.conf` only says `proxy_pass http://app:80;`.
Inside a stack network, every **service name** is a DNS name:

```powershell
$p = docker exec manager docker ps -q -f name=shop_proxy      # Bash: p=$(docker exec manager docker ps -q -f name=shop_proxy)
docker exec manager docker exec $p nslookup app               # one address: the service's virtual IP (VIP)
docker exec manager docker exec $p nslookup tasks.app         # three addresses: one per task
```

(If no `proxy` task runs on the manager, `$p` is empty: use `docker stack ps shop` to
find its node and run the same commands with `docker exec <node> ...`.)

- `app` resolves to **one virtual IP**. Swarm spreads the connections to that IP over
  the healthy tasks, so nginx needs no list of servers.
- `tasks.app` resolves to the real IP of every task.
- `redis` is not on the `frontend` network. Only services that share a network can
  reach each other.

## 5. Configs

The nginx config is not in the image and not bind-mounted from a host folder: it is a
**config** object in the Swarm (like a secret, but not encrypted, for non-sensitive files).

```powershell
docker exec manager docker config inspect shop_nginx_conf --pretty    # shows the content
docker exec manager docker exec $p cat /etc/nginx/conf.d/default.conf # the same file in the task
```

A config can't be changed. To change it, give the new content a **new name**
and redeploy; Swarm swaps the file in the tasks. (The secrets lab uses the same idea
in its step 6.)

## 6. Scale: the file is the source of truth

Scale `app` by hand:

```powershell
docker exec manager docker service scale shop_app=5
docker exec manager docker stack services shop      # shop_app 5/5
```

Now deploy the same file again:

```powershell
docker exec manager docker stack deploy -c /lab/stack.yaml shop
docker exec manager docker stack services shop      # shop_app 3/3 again
```

`stack deploy` makes the Swarm match the file, so the manual change is gone. To scale
for good, change the file. In `stack.yaml`, set `replicas: 4` under `app`, then copy
and deploy it again:

```powershell
docker cp stack.yaml manager:/lab/stack.yaml
docker exec manager docker stack deploy -c /lab/stack.yaml shop
docker exec manager docker stack services shop      # shop_app 4/4
```

It prints `Updating service ...` for every service, but only the ones whose
definition changed get new tasks: the others keep running as they are.
You use these two commands (copy, deploy) after every change to the file below.

## 7. Rolling update

In `stack.yaml`, change the `app` variable to `WHOAMI_NAME: v2`. Copy and deploy
(the two commands of step 6), then watch right away:

```powershell
docker exec manager docker service ps shop_app      # run it a few times
```

```
NAME             IMAGE                  NODE      DESIRED STATE   CURRENT STATE
shop_app.1       traefik/whoami:v1.10   worker1   Running         Running 2 seconds ago
 \_ shop_app.1   traefik/whoami:v1.10   worker1   Shutdown        Shutdown 3 seconds ago
shop_app.2       traefik/whoami:v1.10   worker2   Running         Running 40 seconds ago
...
```

`update_config` controls the update:

- `parallelism: 1` + `delay: 5s`: one task is replaced, then 5 s pause, then the next.
- `order: start-first`: the new task starts **before** the old one stops, so the
  service never has fewer tasks than wanted.

During the update, send requests (the loop from step 4, with `"Name"` instead of
`"Hostname"`): you see `Name: v1` and `Name: v2` mixed, then only `v2`. The page never
stops answering: that is a zero-downtime rolling update.

```powershell
docker exec manager docker service inspect shop_app --pretty     # UpdateStatus: State: completed
```

## 8. Rollback

Deploy a broken version: in `stack.yaml`, change the `app` image to a tag that does
not exist, `traefik/whoami:v0.0-broken`. Copy and deploy. The deploy already warns:

```
image traefik/whoami:v0.0-broken could not be accessed on a registry to record
its digest. ...
```

Watch what happens (wait about 15 seconds):

```powershell
docker exec manager docker service ps shop_app --no-trunc
docker exec manager docker service inspect shop_app --format "{{json .UpdateStatus}}"
```

```
shop_app.1   traefik/whoami:v0.0-broken   Shutdown   Rejected 17 seconds ago   "failed to resolve reference "docker.io/traefik/whoami:v0.0-broken": ... not found"
...
{"State":"rollback_completed",...,"Message":"rollback completed"}
```

The new task can't start. Because of `failure_action: rollback`, Swarm stops the
update and puts the previous version back. Thanks to `parallelism: 1` and `start-first`, the old tasks
kept serving all the time. Check the page: still `Name: v2`.

You can also roll back the last update by hand, at any time:

```powershell
docker exec manager docker service rollback shop_app
```

Put `traefik/whoami:v1.10` back in `stack.yaml` before you go on (otherwise the next
deploy tries the broken tag again).

> A rollback only changes the service in the Swarm, not your file. The file and the
> Swarm now differ: fix the file, so the next `stack deploy` does not break it again.

## 9. Placement and a volume

`redis` has `node.role == manager`, so its task always runs on the manager:

```powershell
docker exec manager docker service ps shop_redis      # NODE: manager
```

Why: a named volume is **local to one node**. If the task moved to `worker1`, it would
get a new, empty `shop_redis-data` there. Store a value:

```powershell
$r = docker exec manager docker ps -q -f name=shop_redis     # Bash: r=$(docker exec manager docker ps -q -f name=shop_redis)
docker exec manager docker exec $r redis-cli incr visits      # 1
docker exec manager docker exec $r redis-cli incr visits      # 2
```

Remove the whole stack and deploy it again:

```powershell
docker exec manager docker stack rm shop
docker exec manager docker stack deploy -c /lab/stack.yaml shop

$r = docker exec manager docker ps -q -f name=shop_redis     # a new container: find it again
docker exec manager docker exec $r redis-cli incr visits      # 3
```

`stack rm` removes the services, networks and configs, but **not the volumes**: the
data survives, on the manager. (Wait a few seconds between `rm` and `deploy`, or the
networks are still being removed: see troubleshooting.)

## 10. Commands

| Command (run inside the manager) | What it does |
|---|---|
| `docker stack deploy -c <file> <stack>` | create or update a stack from a file |
| `docker stack ls` | list the stacks |
| `docker stack services <stack>` | the services of a stack and their replicas |
| `docker stack ps <stack>` | the tasks of a stack and their nodes |
| `docker stack rm <stack>` | remove a stack (volumes and `external` objects stay) |
| `docker service ps <stack>_<svc> --no-trunc` | task history, with the full error |
| `docker service rollback <stack>_<svc>` | go back to the previous version of a service |
| `docker config ls` / `docker config inspect <name> --pretty` | list configs / show one |

## 11. Troubleshooting

| Symptom | Fix |
|---|---|
| `open /lab/stack.yaml: no such file or directory` | the file must be inside the manager. Run the `docker cp` commands of step 2 (Git Bash: `export MSYS_NO_PATHCONV=1` first) |
| `open /lab/nginx.conf: no such file or directory` | the config `file:` is read next to the stack file, in the manager: `docker cp nginx.conf manager:/lab/nginx.conf` |
| `this node is not a swarm manager` | run `stack deploy` in `manager`, and finish 1-swarm steps 1 to 4 first |
| `port '17380' is already in use by service '...'` | another service publishes 17380: find it with `docker exec manager docker service ls` and remove it |
| A service stays `0/n`, tasks `Preparing` | the node is still pulling the image. Wait. `docker service ps <name> --no-trunc` shows pull errors |
| `network shop_backend ... has active endpoints` / `not found` on deploy right after `stack rm` | the old stack is still being removed. Wait a few seconds and deploy again |
| `curl` gets `502 Bad Gateway` | the `app` tasks are not running yet (`docker stack services shop`) |
| Tasks go `Shutdown` with no error and start again on another node | the machine is short on memory or CPU (three engines in one VM). Close other containers or give Docker Desktop more memory |
| `config ... is in use` / can't change the config | configs can't be changed: use a new name (step 5) |
| Your manual `service scale` / `service update` was undone | `stack deploy` resets every service to the file (step 6). Put the change in the file |

## 12. Cleanup

```powershell
docker exec manager docker stack rm shop
docker exec manager docker volume rm shop_redis-data     # wait a few seconds after stack rm
docker exec manager rm -rf /lab
git restore stack.yaml                                    # undo your edits of steps 6 to 8
```

To stop the whole cluster, follow the cleanup of [1-swarm](../1-swarm/README.md#9-cleanup).

## Summary

- A stack is a whole app in one Compose-format file, deployed to the Swarm with `docker stack deploy`.
- `deploy:` (replicas, placement, update and rollback rules, limits) is used; `build:`, `container_name:` and `depends_on:` are not. Images must come from a registry.
- Stack networks are overlays across the nodes. Service names are DNS names that lead to a virtual IP, which balances over the tasks.
- `stack deploy` is declarative: run it again after every change to the file. Manual changes are reset.
- `update_config` gives rolling updates with no downtime, and `failure_action: rollback` undoes a bad one.
- `stack rm` keeps volumes. Volumes are local to a node, so pin stateful services with `placement`.

References: [Deploy a stack to a swarm](https://docs.docker.com/engine/swarm/stack-deploy/),
[docker stack deploy](https://docs.docker.com/reference/cli/docker/stack/deploy/),
[Compose Deploy Specification](https://docs.docker.com/reference/compose-file/deploy/)
