# Topic 17 – Lab 2: Docker Swarm secrets

Slides: https://devops-corse.pages.dev/docker/docker

A **secret** is a piece of sensitive data that a service needs but should not have
in its image, its `compose.yaml` or its environment variables, for example:

- database passwords
- API keys and access tokens
- private keys and TLS certificates

You store it once in the Swarm, then grant it to the services that need it. Only those
services can read it, and only as a file.

## Files

| File | What it is |
|---|---|
| `stack.yaml` | a Swarm stack: `db` (Postgres) and `api` get secrets, `web` (nginx) gets none |
| `compose.yaml` | the same idea with plain Docker Compose on your machine, to compare |
| `.gitignore` | keeps the secret files (`*.txt`) you create in this lab out of Git |

## Before you start

**Needs:** the 3-node Swarm from [1-swarm](../1-swarm/README.md) must be
running (its steps 1 to 4: nodes started, Swarm created, workers joined).
Check it:

```powershell
docker exec manager docker node ls          # manager, worker1, worker2: Ready
```

Open the terminal in the `topic-17` folder, then go into the lab folder:

```bash
cd 2-secrets
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-17`.

As in 1-swarm, Swarm commands run **inside** the manager: `docker exec manager docker ...`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.
> Without it, Git Bash turns `/run/secrets/db_password` into
> `C:/Program Files/Git/run/secrets/db_password` and Postgres fails to start.

## 1. The problem: a password in an environment variable

The usual way to pass a password:

```yaml
environment:
  POSTGRES_PASSWORD: mypassword
```

Try it as a service, then look at what anyone with access to the manager can read:

```powershell
docker exec manager docker service create -d --name db-plain -e POSTGRES_PASSWORD=mypassword postgres:16-alpine
docker exec manager docker service inspect db-plain --format "{{json .Spec.TaskTemplate.ContainerSpec.Env}}"
```

```
["POSTGRES_PASSWORD=mypassword"]
```

The password is in plain text in the service definition. It is also shown by
`docker inspect` on the container, by `env` inside it, and in the logs of any tool
that prints its environment. Remove this service:

```powershell
docker exec manager docker service rm db-plain
```

## 2. How secrets work

```
 docker secret create db_password -
            │
            ▼
   ┌──────────────────┐
   │  Swarm manager   │  the secret is kept in the managers' Raft store, encrypted
   └────────┬─────────┘
            │  sent over the mutual-TLS connection,
            │  only to the nodes that run a task of a service that was granted it
     ┌──────┴────────────────────────┐
     ▼                               ▼
  db (Postgres)                   web (nginx)
  --secret db_password            no --secret
  /run/secrets/db_password        /run/secrets does not exist
  (a file in memory: tmpfs)
```

- In a Linux container the secret is a **file** in `/run/secrets/<name>`, kept in
  memory (`tmpfs`), never on the node's disk. It is **not** an environment variable.
- When the task stops, the file is removed from the node.
- A secret can't be changed once created (you replace it, see step 6), and you can't
  read its value back with `docker secret inspect`.
- Many official images read secrets through a `_FILE` variable: Postgres reads its
  password from the file named in `POSTGRES_PASSWORD_FILE`.

## 3. Create a secret

From standard input (`-` means "read the value from stdin"):

```powershell
docker exec manager sh -c "printf '%s' 'S3cr3t-Pa55' | docker secret create db_password -"
```

The pipe runs inside the manager with `printf '%s'`, so the value has no newline at
the end. (Piping from PowerShell would add `\r\n`, and those characters would become
part of the password.)

From a file works the same way: `docker secret create db_password ./password.txt`.
The file must be on the machine where the `docker` command runs (here: inside the manager).

List and inspect it:

```powershell
docker exec manager docker secret ls
docker exec manager docker secret inspect db_password --pretty
```

```
ID                          NAME          DRIVER    CREATED          UPDATED
uuh82pvdzg1nnp70bjqerp6ln   db_password             10 seconds ago   10 seconds ago
```

`inspect` shows the ID, name and dates, but **not the value**. There is no command
to read a secret back.

## 4. Grant the secret to a Postgres service

```powershell
docker exec manager docker service create -d --name db --secret db_password -e POSTGRES_PASSWORD_FILE=/run/secrets/db_password postgres:16-alpine

docker exec manager docker service ls        # db  1/1 (the node pulls the image first: wait a bit)
```

- `--secret db_password` grants the secret: it shows up as `/run/secrets/db_password`.
- `POSTGRES_PASSWORD_FILE` tells Postgres to read its password from that file.

The task can run on any node. Find the node, then the container on that node:

PowerShell:

```powershell
$node = docker exec manager docker service ps db --filter desired-state=running --format "{{.Node}}"
$cid  = docker exec $node docker ps -q -f name=db.1
"$node $cid"
```

Bash / Git Bash:

```bash
node=$(docker exec manager docker service ps db --filter desired-state=running --format "{{.Node}}")
cid=$(docker exec $node docker ps -q -f name=db.1)
echo "$node $cid"
```

Now look inside the container (the commands are the same in both shells):

```powershell
docker exec $node docker exec $cid ls -l /run/secrets
docker exec $node docker exec $cid cat /run/secrets/db_password
docker exec $node docker exec $cid sh -c "grep secrets /proc/mounts"
docker exec $node docker exec $cid sh -c "env | grep -i pass"
```

```
-r--r--r--    1 root     root            11 Dec 28 17:42 db_password
S3cr3t-Pa55
tmpfs /run/secrets/db_password tmpfs ro,relatime 0 0
POSTGRES_PASSWORD_FILE=/run/secrets/db_password
```

- The secret is a read-only file on a `tmpfs` (memory) mount.
- The environment only holds the **path** to the file, not the password.

Check that Postgres really uses it. Connect over TCP to the container's own name
(`-h $(hostname)`): Postgres trusts `127.0.0.1` without a password, so that address
proves nothing.

```powershell
docker exec $node docker exec -e PGPASSWORD=wrong $cid sh -c 'psql -h $(hostname) -U postgres -tc "select 1"'
docker exec $node docker exec -e PGPASSWORD=S3cr3t-Pa55 $cid sh -c 'psql -h $(hostname) -U postgres -tc "select 1"'
```

The first one fails with `password authentication failed for user "postgres"`, the
second one prints `1`.

## 5. A service without the secret can't see it

```powershell
docker exec manager docker service create -d --name web --constraint node.role==manager nginx:alpine
docker exec manager docker service ls                       # web 1/1

$w = docker exec manager docker ps -q -f name=web.1         # Bash: w=$(docker exec manager docker ps -q -f name=web.1)
docker exec manager docker exec $w ls /run/secrets
```

```
ls: /run/secrets: No such file or directory
```

`--constraint node.role==manager` only keeps the task on the manager so it is easy
to find. Access is granted **per service**, not per node: even on the same node as
`db`, `web` has no `/run/secrets`.

## 6. Rotate a secret

A secret that a service uses can't be removed:

```powershell
docker exec manager docker secret rm db_password
```

```
Error response from daemon: ... secret 'db_password' is in use by the following service: db
```

And a secret can't be changed. To change the password, create a **new** secret and swap it
into the service. `target=db_password` keeps the same file name in the container, so
`POSTGRES_PASSWORD_FILE` does not change:

```powershell
docker exec manager sh -c "printf '%s' 'N3w-Pa55' | docker secret create db_password_v2 -"

docker exec manager docker service update --secret-rm db_password --secret-add source=db_password_v2,target=db_password db
```

The update replaces the task: a new container starts, maybe on another node. Find it
again (the commands from step 4) and check the new password:

```powershell
docker exec $node docker exec $cid cat /run/secrets/db_password                                    # N3w-Pa55
docker exec $node docker exec -e PGPASSWORD=N3w-Pa55 $cid sh -c 'psql -h $(hostname) -U postgres -tc "select 1"'   # 1
```

Now nothing uses the old secret, so it can go:

```powershell
docker exec manager docker secret rm db_password
docker exec manager docker secret ls          # only db_password_v2
```

> The new password works here because the new task gets an empty database and
> Postgres sets the password on its first start. With a real data volume, Postgres
> keeps the old password: change it in the database first
> (`ALTER USER postgres PASSWORD '...'`), then rotate the secret.

Remove the two services before the next step:

```powershell
docker exec manager docker service rm db web
```

## 7. Secrets in a stack file

`stack.yaml` uses both kinds of secret:

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password                 # short syntax: /run/secrets/db_password

  api:
    image: alpine:3.20
    secrets:
      - source: api_key             # long syntax: choose the file name and mode
        target: api-key             # -> /run/secrets/api-key
        mode: 0400

  web:
    image: nginx:alpine             # no secrets

secrets:
  db_password:
    external: true                  # already in the Swarm (step 6)
    name: db_password_v2            # its real name: to rotate, change only this line
  api_key:
    file: ./api_key.txt             # stack deploy creates it from this file
```

- `external: true`: the secret must exist before the deploy. Its value never
  appears in any file.
- `file:`: `docker stack deploy` reads the file and creates the secret
  `<stack>_api_key`. The file is read where the `docker` command runs.

`stack deploy` runs inside the manager, so copy the stack file there and create the
API key file there too:

```powershell
docker exec manager mkdir -p /lab
docker cp stack.yaml manager:/lab/stack.yaml
docker exec manager sh -c "printf '%s' 'key-1234567890' > /lab/api_key.txt"

docker exec manager docker stack deploy -c /lab/stack.yaml shop
```

```
Creating network shop_default
Creating secret shop_api_key
Creating service shop_db
Creating service shop_api
Creating service shop_web
```

Check it:

```powershell
docker exec manager docker stack services shop      # all 1/1 (after the image pulls)
docker exec manager docker secret ls                # db_password_v2 and shop_api_key
docker exec manager docker service logs shop_api    # api key length: 14
```

The `api` service only printed the **length** of its key: an app should never log
the value. To see the file and its `0400` mode, use the step 4 commands with
`shop_api` and `shop_api.1`:

```
-r--------    1 root     root            14 Dec 28 17:45 api-key
```

Also try `shop_web`: `ls /run/secrets` fails, like in step 5. Then remove the stack:

```powershell
docker exec manager docker stack rm shop          # also removes shop_api_key (the stack created it)
docker exec manager rm /lab/api_key.txt
```

`db_password_v2` stays: it is external, so the stack does not own it.

## 8. Compare: secrets with plain Docker Compose

`compose.yaml` uses the same keys, but runs on **your own machine** with plain
Docker Compose (no Swarm):

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password

secrets:
  db_password:
    file: ./password.txt
```

Create the password file (no newline at the end) and start it:

```powershell
Set-Content -NoNewline -Path password.txt -Value 'mypassword'     # Bash: printf '%s' 'mypassword' > password.txt
docker compose up -d
```

```powershell
docker compose exec db cat /run/secrets/db_password
docker compose exec db sh -c "grep secrets /proc/mounts"
docker inspect (docker compose ps -q db) --format "{{json .Mounts}}"     # Bash: $(docker compose ps -q db)
```

```
mypassword
host /run/secrets/db_password virtiofs ro,...
[{"Type":"bind","Source":"D:\\...\\2-secrets\\password.txt","Destination":"/run/secrets/db_password",...}]
```

The app sees the same file in the same place, so it works the same. But:

| | Swarm (`docker secret` / stack) | Plain Compose (`file:`) |
|---|---|---|
| Where the value is kept | encrypted in the managers' Raft store | in `password.txt` on the host, in plain text |
| How it reaches the container | over TLS, into a `tmpfs` (memory) file | a read-only **bind mount** of the host file |
| Who can read it | only the services granted it | anyone who can read the file on the host |
| Read the value back | not possible | `cat password.txt` |

Compose secrets are still better than `environment:`: the password is not in
`compose.yaml`, `docker inspect` or `env`. But the file must be protected, and
must never be committed (`.gitignore` here ignores `*.txt`).

Stop it:

```powershell
docker compose down -v
Remove-Item password.txt                    # Bash: rm password.txt
```

## 9. Commands

| Command (Swarm ones run inside the manager) | What it does |
|---|---|
| `docker secret create <name> <file>` | create a secret from a file |
| `printf '%s' 'value' \| docker secret create <name> -` | create a secret from stdin |
| `docker secret ls` | list the secrets |
| `docker secret inspect <name> --pretty` | show its details (never its value) |
| `docker secret rm <name>` | remove it (fails while a service uses it) |
| `docker service create --secret <name> ...` | grant a secret: `/run/secrets/<name>` |
| `--secret source=<s>,target=<file>,mode=0400` | choose the file name and mode in the container |
| `docker service update --secret-rm <old> --secret-add source=<new>,target=<file> <svc>` | rotate a secret |
| `docker stack deploy -c <file> <stack>` | deploy a stack, creating its `file:` secrets |

## 10. Troubleshooting

| Symptom | Fix |
|---|---|
| `C:/Program Files/Git/run/secrets/...: No such file or directory` in the service logs | Git Bash rewrote the path. Run `export MSYS_NO_PATHCONV=1`, remove the service and create it again |
| `This node is not a swarm manager` on `docker secret ...` | secrets only exist in Swarm mode, and only managers handle them. Run the command in `manager`, and finish 1-swarm steps 1 to 4 first |
| `secret ... already exists` | the name is taken, and secrets can't be changed. Remove it (`docker secret rm`) or use a new name |
| `secret ... is in use by the following service` | rotate it (step 6), or remove the service first |
| Login fails with the right password | the value has an extra newline or `\r` at the end. Create the secret again with `printf '%s'` inside the manager |
| Login works with a **wrong** password | you connected to `127.0.0.1`, which Postgres trusts. Use `-h $(hostname)` |
| `service db: secret not found: db_password_v2` on `stack deploy` | an `external` secret must exist first. Create it (step 6) |
| `open /lab/api_key.txt: no such file or directory` on `stack deploy` | the file must be inside the manager, next to the stack file: `/lab/api_key.txt` |
| A service stays `0/1` | `docker exec manager docker service ps <name> --no-trunc` shows the error (often the image pull) |

## 11. Cleanup

```powershell
docker exec manager docker service rm db web db-plain    # errors for services already removed are fine
docker exec manager docker stack rm shop
docker exec manager docker secret rm db_password db_password_v2
docker exec manager rm -rf /lab
docker compose down -v
```

To stop the whole cluster, follow the cleanup of [1-swarm](../1-swarm/README.md#9-cleanup).

## Summary

- Never put passwords and keys in images, `compose.yaml` or `environment:`: they show up in `inspect`, `env` and logs.
- `docker secret create` stores a secret encrypted in the Swarm. Only services granted it with `--secret` (or `secrets:`) get it.
- Inside the container it is a read-only file in memory: `/run/secrets/<name>`. Images read it through `_FILE` variables.
- Secrets can't be changed: create a new one and swap it in with `service update --secret-rm/--secret-add`.
- Plain Docker Compose uses the same syntax, but it only bind-mounts a file from the host: there is no encrypted store.

References: [Manage sensitive data with Docker secrets](https://docs.docker.com/engine/swarm/secrets/),
[docker secret create](https://docs.docker.com/reference/cli/docker/secret/create/),
[Compose secrets](https://docs.docker.com/compose/how-tos/use-secrets/)
