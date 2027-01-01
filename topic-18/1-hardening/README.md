# Topic 18 – Lab 1: Harden a container

Slides: https://devops-corse.pages.dev/docker/docker#163

Container security is made of layers. You try each layer alone, then run the same app
twice, with Docker's defaults and with every layer on, and compare.

| Layer | Option | What it limits |
|---|---|---|
| User | `USER`, `--user` | who the process is |
| Capabilities | `--cap-drop`, `--cap-add` | which pieces of root's power it has |
| seccomp | on by default | which system calls it can make |
| No new privileges | `--security-opt no-new-privileges` | setuid programs can't give more rights |
| Read-only filesystem | `--read-only`, `--tmpfs` | where it can write |
| cgroup limits | `--memory`, `--cpus`, `--pids-limit` | how much of the host it can use |

## Files

| File | What it is |
|---|---|
| `app/server.js` | a small Node.js app that reports what its own process may do |
| `app/Dockerfile`, `app/Dockerfile.hardened` | the app as root, and as the `node` user |
| `compose.yaml` | runs both: `default` on 18180, `hardened` on 18181 |
| `seccomp-no-mkdir.json` | a tiny custom seccomp profile |

## Before you start

Open the terminal in the `topic-18` folder, then go into the lab folder:

```bash
cd 1-hardening
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-18`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.

## 1. Capabilities

Linux splits root's power into about 40 **capabilities**. Docker starts a container as
root, but with only 14 of them:

```powershell
docker run --rm alpine:3.22 grep CapEff /proc/self/status                   # 00000000a80425fb (Docker's default)
docker run --rm --cap-drop ALL alpine:3.22 grep CapEff /proc/self/status    # 0000000000000000 (none)
docker run --rm --privileged alpine:3.22 grep CapEff /proc/self/status      # 000001ffffffffff (all: avoid)
```

Without the `CHOWN` capability, even root can't change a file's owner:

```powershell
docker run --rm alpine:3.22 sh -c 'chown nobody /tmp && echo works'                                 # works
docker run --rm --cap-drop ALL alpine:3.22 sh -c 'chown nobody /tmp && echo works'                  # Operation not permitted
docker run --rm --cap-drop ALL --cap-add CHOWN alpine:3.22 sh -c 'chown nobody /tmp && echo works'  # works
```

### Find what an image needs

Drop everything, then add back what the logs complain about. The course page gives
nginx only `NET_BIND_SERVICE`:

```powershell
docker run -d --name t18-nginx --cap-drop ALL --cap-add NET_BIND_SERVICE -p 127.0.0.1:18182:80 nginx:alpine
docker ps -a --filter name=t18-nginx      # Exited (1)
docker logs --tail 1 t18-nginx
docker rm -f t18-nginx
```

```
nginx: [emerg] chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)
```

The official nginx image starts as root, gives its cache folders to the `nginx` user
(`CHOWN`), then starts its workers as that user (`SETUID`, `SETGID`). Add those three:

```powershell
docker run -d --name t18-nginx --cap-drop ALL --cap-add NET_BIND_SERVICE --cap-add CHOWN --cap-add SETUID --cap-add SETGID -p 127.0.0.1:18182:80 nginx:alpine
curl.exe -I http://localhost:18182        # HTTP/1.1 200 OK      (Bash: curl)
docker rm -f t18-nginx
```

## 2. seccomp: a filter on system calls

Docker's default profile blocks system calls that normal apps don't need. `unshare -U`
creates a new user namespace, a common first step in kernel attacks:

```powershell
docker run --rm alpine:3.22 unshare -U echo allowed                                        # Operation not permitted
docker run --rm --security-opt seccomp=unconfined alpine:3.22 unshare -U echo allowed      # allowed
```

`unconfined` turns the filter off. Don't use it for real apps.

You can also write your own profile. This one makes `mkdir` fail:

```powershell
docker run --rm --security-opt seccomp=seccomp-no-mkdir.json alpine:3.22 mkdir /x    # Operation not permitted
```

> A custom profile **replaces** the default one. Ours allows everything except `mkdir`,
> so it is weaker than the default: it only shows how profiles work. For a real one,
> start from [Docker's default profile](https://docs.docker.com/engine/security/seccomp/).

AppArmor (Ubuntu, Debian) and SELinux (Red Hat) add one more check: which files and
actions a process may use. Docker Desktop doesn't use them, so
`docker inspect --format "{{.AppArmorProfile}}" <container>` prints an empty line here,
and `docker-default` on Ubuntu.

## 3. User, setuid programs, read-only files

```powershell
docker run --rm alpine:3.22 id -u                       # 0: root
docker run --rm --user 1000:1000 alpine:3.22 id -u      # 1000
```

A normal user can still become root through a **setuid** program, which runs as its
owner. Build a test image with one, then block it:

```powershell
'FROM alpine:3.22', 'RUN apk add --no-cache su-exec && chmod u+s /sbin/su-exec', 'USER 1000' | docker build -t t18-setuid -
```

Bash:

```bash
printf 'FROM alpine:3.22\nRUN apk add --no-cache su-exec && chmod u+s /sbin/su-exec\nUSER 1000\n' | docker build -t t18-setuid -
```

```powershell
docker run --rm t18-setuid su-exec root id -u                                        # 0: root again!
docker run --rm --security-opt no-new-privileges t18-setuid su-exec root id -u       # Operation not permitted
```

`--read-only` blocks writes to the container's filesystem. `--tmpfs` adds a writable
folder in memory:

```powershell
docker run --rm --read-only --tmpfs /tmp alpine:3.22 sh -c 'id -u; touch /tmp/a && echo tmp-ok; touch /x'
```

```
0
tmp-ok
touch: /x: Read-only file system
```

The user is still `0`: read-only does not replace `USER`. Use both.

## 4. Limit the processes

Without a limit, one container can start processes until the host stops responding:

```powershell
docker run --rm --pids-limit 20 alpine:3.22 sh -c 'for i in $(seq 1 30); do sleep 3 & done; wait'
```

```
sh: can't fork: Resource temporarily unavailable
```

## 5. All layers together

```powershell
docker compose up -d --build
curl.exe http://localhost:18180       # default      (Bash: curl)
curl.exe http://localhost:18181       # hardened
```

| Report | `default` | `hardened` | Setting in `compose.yaml` / Dockerfile |
|---|---|---|---|
| `user` | `uid=0 gid=0` | `uid=1000 gid=1000` | `USER node` |
| `capabilities` | `00000000a80425fb` | `0000000000000000` | `cap_drop: [ALL]` |
| `noNewPrivileges` | `off` | `on` | `no-new-privileges:true` |
| `seccomp` | `filter on` | `filter on` | on by default |
| `canChangeAppCode` | `yes` | `no (EROFS)` | `read_only: true` |
| `canWriteTmp` | `yes` | `yes` | `tmpfs: [/tmp]` |

Both apps work the same for a visitor. But an attacker who breaks into `default` is
root and can change the app's code. In `hardened` they can do neither.

The same thing with `docker run`:

```powershell
docker run -d --name t18-run --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp --memory 256m --cpus 0.5 --pids-limit 100 -p 127.0.0.1:18182:3000 t18-app:hardened
curl.exe http://localhost:18182
docker rm -f t18-run
```

`127.0.0.1:` in `-p` keeps the port private to this machine. Without it, Docker opens
the port on all network interfaces.

## 6. The host

- The Docker daemon runs as root. Anyone in the `docker` group, or with access to
  `/var/run/docker.sock`, is in practice root on the host.
- On a Linux server, **rootless mode** runs the daemon as a normal user, so an escape from
  a container lands in a normal account. Not needed on Docker Desktop, where the
  daemon runs inside a virtual machine. Setup on Ubuntu (not part of this lab):

  ```bash
  sudo apt install uidmap dbus-user-session
  dockerd-rootless-setuptool.sh install
  docker context use rootless
  docker info --format '{{.SecurityOptions}}'     # includes name=rootless
  ```

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `Operation not permitted` after `--cap-drop ALL` | read the logs, add back only the capability it needs (step 1) |
| `Read-only file system` (`EROFS`) | the app writes somewhere: add a `tmpfs` or a volume for that folder |
| `Permission denied` after adding `USER` | the files belong to root: use `COPY --chown=node:node` only for folders the app must write to |
| `opening seccomp profile ... failed` | run the command from the `1-hardening` folder |
| `port is already allocated` | another container uses 18180-18182: `docker ps` |

## 8. Cleanup

```powershell
docker compose down
docker rm -f t18-nginx t18-run                                     # "No such container" is fine
docker image rm t18-app:default t18-app:hardened t18-setuid
```

## Summary

- Start with `USER`, `cap_drop: ALL`, `no-new-privileges`, `read_only` and limits. Add back only what the app needs.
- Keep the default seccomp profile, and never use `--privileged` for an app.
- Each layer covers a different problem: no single one is enough.

References: [Docker Engine security](https://docs.docker.com/engine/security/),
[seccomp](https://docs.docker.com/engine/security/seccomp/),
[Rootless mode](https://docs.docker.com/engine/security/rootless/)

Next: [2-scanning](../2-scanning/README.md)
