# Topic 17 – Lab 1: Docker Swarm on one machine (Docker-in-Docker)

Slides: https://devops-corse.pages.dev/docker/docker

A Swarm cluster needs several machines. This lab fakes them: `compose.yaml` starts
three `docker:dind` containers, and each one runs its **own Docker Engine**. One
becomes the **manager**, two become **workers**.

| Node | Container | Role | Notes |
|---|---|---|---|
| `manager` | `manager` | manager | publishes `127.0.0.1:17180` → `17180` and `127.0.0.1:17380` → `17380` (for [3-stack](../3-stack/README.md)) on the host |
| `worker1` | `worker1` | worker | |
| `worker2` | `worker2` | worker | |

All three are on the `swarm-lab` bridge network, so they reach each other by name.
Each node keeps its engine data (images, Swarm state) in its own volume
(`manager-data`, `worker1-data`, `worker2-data`).

```
 browser ──► localhost:17180 ──► manager:17180 ──(ingress routing mesh)──► web task on any node
                                   │
                    ┌──────────────┼──────────────┐
                 manager        worker1        worker2      (each runs its own dockerd)
```

You run Swarm commands **inside** the manager with `docker exec manager docker ...`.
The `docker` on your own machine only starts and stops the three node containers.

## Files

| File | What it is |
|---|---|
| `compose.yaml` | the three node containers, their network and their volumes |

## Before you start

Open the terminal in the `topic-17` folder, then go into the lab folder:

```bash
cd 1-swarm
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-17`.

> Lab only: the nodes run as `privileged` containers, which is what Docker-in-Docker needs.
> Don't use this setup on a shared or production machine.

## 1. Start the nodes

```powershell
docker compose up -d
docker compose ps                     # manager, worker1, worker2: running
```

Each inner engine needs a few seconds to start. Wait until this prints a version:

```powershell
docker exec manager docker version --format "{{.Server.Version}}"
```

## 2. Create the Swarm on the manager

```powershell
docker exec manager docker swarm init --advertise-addr eth0
```

`--advertise-addr eth0` = the address the other nodes use to reach the manager
(its IP on `swarm-lab`).

## 3. Join the workers

Get the worker join token from the manager, then join each worker to `manager:2377`.

PowerShell:

```powershell
$token = docker exec manager docker swarm join-token -q worker
docker exec worker1 docker swarm join --token $token manager:2377
docker exec worker2 docker swarm join --token $token manager:2377
```

Bash / Git Bash:

```bash
token=$(docker exec manager docker swarm join-token -q worker)
docker exec worker1 docker swarm join --token "$token" manager:2377
docker exec worker2 docker swarm join --token "$token" manager:2377
```

Each one prints `This node joined a swarm as a worker.`

## 4. Check the cluster

```powershell
docker exec manager docker node ls
```

```
ID                            HOSTNAME   STATUS    AVAILABILITY   MANAGER STATUS
abc123... *                   manager    Ready     Active         Leader
def456...                     worker1    Ready     Active
ghi789...                     worker2    Ready     Active
```

Node commands only work on a manager. `docker exec worker1 docker node ls` fails with
`This node is not a swarm manager`.

## 5. Deploy a service

```powershell
docker exec manager docker service create --name web --replicas 3 --publish 17180:80 nginx:alpine

docker exec manager docker service ls        # web  replicated  3/3
docker exec manager docker service ps web    # one task per node (usually)
```

Open http://localhost:17180: the nginx welcome page.

- A **service** is the wanted state ("3 nginx replicas"). Swarm starts one **task**
  (container) per replica and spreads them over the nodes.
- `--publish 17180:80` opens port 17180 on **every** node (the routing mesh). The
  host reaches it through the manager, and the mesh forwards the request to a task
  on any node.

Scale it up and down:

```powershell
docker exec manager docker service scale web=6
docker exec manager docker service ps web
docker exec manager docker service scale web=3
```

## 6. Simulate a node failure

Stop worker1 (its engine stops with it), then watch the manager:

```powershell
docker compose stop worker1

docker exec manager docker node ls           # worker1: Down (after a few seconds)
docker exec manager docker service ps web    # the task on worker1 is "Shutdown", a new one runs elsewhere
```

The service still shows `3/3`: Swarm keeps the wanted number of replicas by starting
the lost task on another node. The page at http://localhost:17180 keeps working.

Bring the node back:

```powershell
docker compose start worker1
docker exec manager docker node ls           # worker1: Ready again
```

Swarm **does not move tasks back** on its own. To spread them over all nodes again:

```powershell
docker exec manager docker service update --force web
docker exec manager docker service ps web
```

## 7. Commands

| Command (run inside the manager) | What it does |
|---|---|
| `docker swarm init --advertise-addr <ip/iface>` | make this engine a manager |
| `docker swarm join-token -q worker` | print the token a worker needs to join |
| `docker swarm join --token <t> <manager>:2377` | join a node to the swarm |
| `docker node ls` | list the nodes and their status |
| `docker service create --name x --replicas n ...` | start a service |
| `docker service ls` / `docker service ps x` | list services / the tasks of one service |
| `docker service scale x=n` | change the number of replicas |
| `docker service update --force x` | restart the tasks, spreading them again |
| `docker service rm x` | remove a service |
| `docker swarm leave --force` | leave the swarm (on a manager: delete it) |

## 8. Troubleshooting

| Symptom | Fix |
|---|---|
| `Cannot connect to the Docker daemon` in `docker exec manager docker ...` | the inner engine is still starting. Wait a few seconds and try again |
| `This node is already part of a swarm` | it already joined (the state is kept in the volume). Skip the step, or `docker exec <node> docker swarm leave --force` first |
| `join` hangs or times out | the manager isn't initialized yet, or you used the wrong token. Run step 2 again, then get a new token |
| `port is already allocated` on `docker compose up` | something else uses 17180 or 17380. Remove it, or change the `ports` line in `compose.yaml` |
| Page doesn't open, but `service ls` shows `3/3` | the published port must be `17180`, a port that `compose.yaml` maps on the manager |
| A service stays `0/3` | the nodes pull `nginx:alpine` themselves. Check their internet access: `docker exec manager docker service ps web --no-trunc` shows the error |

## 9. Cleanup

Remove the service:

```powershell
docker exec manager docker service rm web
```

Stop and remove the node containers, but keep their volumes (the Swarm and the
pulled images are still there the next time you run `docker compose up -d`):

```powershell
docker compose down
```

Remove everything, including the Swarm state and the images inside the nodes:

```powershell
docker compose down -v
```

## Summary

- Each `docker:dind` container is a separate Docker Engine, so one machine can play a cluster.
- `swarm init` makes a manager, `swarm join` with a token adds workers.
- A service describes the wanted state. Swarm keeps it: when a node goes down, its tasks start elsewhere.
- Published ports work on every node through the routing mesh.

References: [Swarm mode overview](https://docs.docker.com/engine/swarm/),
[docker service create](https://docs.docker.com/reference/cli/docker/service/create/)
