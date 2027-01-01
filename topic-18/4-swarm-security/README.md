# Topic 18 – Lab 4: What a Swarm secures for you

Slides: https://devops-corse.pages.dev/docker/docker

`docker swarm init` sets up a lot of security with no configuration. This lab looks at it
and tightens it. Secrets have their own lab: [topic-17/2-secrets](../../topic-17/2-secrets/README.md).

| Feature | What it protects |
|---|---|
| Node certificates and mutual TLS | nodes prove who they are, management traffic is encrypted |
| Join tokens | only a machine with the token can join |
| Encrypted store, autolock | the cluster's state and secrets on the managers' disks |
| Encrypted overlay networks | traffic between containers on different nodes (**not** on by default) |

The lab runs on two fake machines, `t18-manager` and `t18-worker`, each with its own
Docker Engine, as in [topic-17/1-swarm](../../topic-17/1-swarm/README.md). They don't touch the topic 17 cluster.

## Files

| File | What it is |
|---|---|
| `compose.yaml` | starts the two node containers, `t18-manager` and `t18-worker` |

## Before you start

Open the terminal in the `topic-18` folder, then go into the lab folder:

```bash
cd 4-swarm-security
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-18`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.
>
> Lab only: Docker-in-Docker needs `privileged` containers. Never do this on a shared machine.

## 1. Create the cluster

```powershell
docker compose up -d
docker exec t18-manager docker version --format "{{.Server.Version}}"     # repeat until it prints a version

docker exec t18-manager docker swarm init --advertise-addr eth0
$token = docker exec t18-manager docker swarm join-token -q worker        # Bash: token=$(docker exec ... worker)
docker exec t18-worker docker swarm join --token $token manager:2377
docker exec t18-manager docker node ls                                    # manager and worker: Ready
```

## 2. Node certificates

Every node got a certificate from the Swarm's own certificate authority (CA):

```powershell
docker exec t18-manager openssl x509 -in /var/lib/docker/swarm/certificates/swarm-node.crt -noout -subject -dates
docker exec t18-worker openssl x509 -in /var/lib/docker/swarm/certificates/swarm-node.crt -noout -subject -dates
```

```
subject=O=z1ifeva3oh80ht9t72kv98yp7, OU=swarm-manager, CN=wm02q7lc5qoyaeht8n5x1n50a
notBefore=Jan  1 08:33:00 2027 GMT
notAfter=Apr  1 09:33:00 2027 GMT
```

`O` = the Swarm's ID, `OU` = the node's role, `CN` = the node's ID. Certificates last
90 days and renew by themselves.

## 3. Rotate a leaked join token

The token from step 1 is a password for your cluster. If it leaks, replace it:

```powershell
docker exec t18-manager docker swarm join-token --rotate worker
```

Nodes already in the cluster stay. But the old token is now useless. Take the worker
out and try it:

```powershell
docker exec t18-worker docker swarm leave
docker exec t18-worker docker swarm join --token $token manager:2377
```

```
Error response from daemon: ... A valid join token is necessary to join this cluster
```

Join with the new one:

```powershell
$token = docker exec t18-manager docker swarm join-token -q worker        # Bash: token=$(docker exec ... worker)
docker exec t18-worker docker swarm join --token $token manager:2377
docker exec t18-manager docker node ls
```

The list also shows the worker's old entry as `Down`: it came back as a new node. Remove
the old entry (copy the ID of the `Down` line), or step 4 will wait for it forever:

```powershell
docker exec t18-manager docker node rm <ID of the Down worker>
```

## 4. Shorter certificates, new CA

```powershell
docker exec t18-manager docker swarm update --cert-expiry 720h      # 30 days
docker exec t18-manager docker swarm ca --rotate                    # new CA, new certificates for all nodes
```

Run the `openssl` command from step 2 again: `notAfter` is now 30 days away. Rotating
the CA also changes the join tokens.

## 5. Encrypt traffic between containers

Management traffic is always encrypted. Your apps' traffic on an overlay network is
**not**, unless you ask for it:

```powershell
docker exec t18-manager docker network create -d overlay -o encrypted secure-net
docker exec t18-manager docker network inspect secure-net --format "{{json .Options}}"
```

```
{"com.docker.network.driver.overlay.vxlanid_list":"4097","encrypted":""}
```

`encrypted` in the options means it is on. It costs some speed, so use it where nodes
talk over a network you don't trust. In a stack file: `driver_opts: { encrypted: "" }`.

## 6. Lock the managers

The store is encrypted, but its key is on the same disk. With **autolock**, someone who
steals the disk or a backup can't read it: a restarted manager needs a key from you.

```powershell
docker exec t18-manager docker swarm update --autolock=true         # prints SWMKEY-1-...: copy it
docker restart t18-manager
docker exec t18-manager docker node ls                              # wait about 30 seconds first
```

```
Error response from daemon: Swarm is encrypted and needs to be unlocked before it can be used.
```

Unlock it (paste the key when asked):

```powershell
docker exec -it t18-manager docker swarm unlock
docker exec t18-manager docker node ls                              # works again
```

Keep the key in a password manager: without it, a locked manager can't be restarted.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `failed to connect to the docker API` | the inner engine is still starting: wait up to 30 seconds |
| `remote CA does not match fingerprint` | the CA was rotated after you read the token: read it again |
| `docker swarm ca --rotate` never ends | a `Down` node is still listed. Press `Ctrl+C`, remove it with `docker node rm <ID>`, and the rotation finishes |
| `This node is already part of a swarm` | run `docker swarm leave` on that node first |
| You lost the unlock key | on a manager that is still unlocked: `docker swarm unlock-key`. Otherwise start the lab again |

## 8. Cleanup

```powershell
docker compose down -v
```

## Summary

- A Swarm gives you node identities, mutual TLS and an encrypted store for free.
- Join tokens are passwords: rotate them when they may have leaked.
- Two things are off by default: encrypted overlay networks and autolock.

References: [Swarm security (PKI)](https://docs.docker.com/engine/swarm/how-swarm-mode-works/pki/),
[Lock your swarm](https://docs.docker.com/engine/swarm/swarm_manager_locking/),
[Overlay network encryption](https://docs.docker.com/engine/network/drivers/overlay/)
