# Topic 16 – Lab 6: Nginx proxy in front of replicas

Slides: https://devops-corse.pages.dev/docker/docker

In lab 5 each replica had its own host port, so the user had to choose between 16580,
16581 and 16582. In this lab an Nginx container stands in front of the replicas. The
user knows one address, and Nginx shares the requests between the copies. This is a
**reverse proxy** that works as a **load balancer**.

```
                                     ┌──► 6-nginx-proxy-web-1 ─┐
 localhost:16680 ──► proxy (Nginx) ──┼──► 6-nginx-proxy-web-2 ─┼──► redis
                                     └──► 6-nginx-proxy-web-3 ─┘
   one host port                          no host ports
```

## Files

| File | What it is |
|---|---|
| `compose.yaml` | `proxy` (the only service with a host port), `web` with three replicas, and `redis` |
| `nginx.conf` | the proxy settings, mounted into the `proxy` container |
| `app.py`, `Dockerfile`, `requirements.txt` | the counter app from lab 5, not changed |

## Before you start

Open the terminal in the `topic-16` folder, then go into the lab folder:

```bash
cd 6-nginx-proxy
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-16`.

## 1. What the files say

In `compose.yaml`, `web` has no `ports`. Only `proxy` has a host port:

```yaml
services:
  proxy:
    image: nginx:alpine
    ports:
      - "16680:80"                # the only host port in this file
    volumes:
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro

  web:
    build: .
    deploy:
      replicas: 3
```

In `nginx.conf`, the `upstream` block says where the requests go:

```nginx
resolver 127.0.0.11 valid=5s;        # Docker's DNS server; ask it again every 5 seconds

upstream counter {
    zone counter 64k;                # all Nginx worker processes share one list and take turns
    server web:8080 resolve;         # "web" is the Compose service: one name, all its replicas
}
```

- `web` is the service name. Docker's DNS answers with the address of every replica, so
  you don't list the replicas one by one.
- `8080` is the port inside the container. Containers on the same network don't need
  a host port to reach each other.
- `zone` gives the Nginx worker processes one shared list. Without it each worker counts
  alone, and many requests in a row can go to the same replica.
- `resolve` makes Nginx ask DNS again while it runs. Without it Nginx asks only once, when
  it starts, and does not see replicas that you add later. It needs `zone` and `resolver`.

## 2. Start it

```powershell
docker compose up --detach --build
docker compose ps
```

```
NAME                    SERVICE   PORTS
6-nginx-proxy-proxy-1   proxy     0.0.0.0:16680->80/tcp
6-nginx-proxy-redis-1   redis     6379/tcp
6-nginx-proxy-web-1     web       8080/tcp
6-nginx-proxy-web-2     web       8080/tcp
6-nginx-proxy-web-3     web       8080/tcp
```

`8080/tcp` with no arrow means that the port is open only inside the Docker network.

## 3. One address, three replicas

Send six requests to the same address:

```powershell
# PowerShell
1..6 | ForEach-Object { curl.exe -s http://localhost:16680 }
```

```bash
# Bash
for i in $(seq 6); do curl -s http://localhost:16680; done
```

```
Hello from replica 9789baac5766! This page has been seen 1 times.
Hello from replica d46a06215772! This page has been seen 2 times.
Hello from replica c3e409af229d! This page has been seen 3 times.
Hello from replica 9789baac5766! This page has been seen 4 times.
Hello from replica d46a06215772! This page has been seen 5 times.
Hello from replica c3e409af229d! This page has been seen 6 times.
```

The replicas take turns. This is called **round robin**, and it is the Nginx default.

You can also open http://localhost:16680 in the browser and refresh the page.

## 4. Scale without changing any port

In lab 5, `--scale web=4` failed because the range had only three ports. Here `web` has
no host port, so you can add replicas freely:

```powershell
docker compose up -d --scale web=5
```

Wait about 5 seconds, then send ten requests (change `6` to `10` in the loop from
step 3). Five different names appear. You did not edit `nginx.conf` or restart Nginx.

Go back to three:

```powershell
docker compose up -d --scale web=3
```

For the first 5 seconds Nginx can still try the removed replicas, so a request can be
slow or return `502`.

## 5. One replica stops, the site stays up

```powershell
docker stop 6-nginx-proxy-web-2
```

Run the loop from step 3 again. The two other replicas answer every request. If Nginx
still has the old address, one request takes about 2 seconds: that is
`proxy_connect_timeout 2s`, and then Nginx tries the next replica.

Start it again. After about 5 seconds it gets requests too:

```powershell
docker start 6-nginx-proxy-web-2
```

The proxy itself is still one container. If `proxy` stops, the site is down.

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `502 Bad Gateway` or `504 Gateway Time-out` | no replica answered. Check `docker compose ps` and `docker compose logs web`; just after a scale down, wait 5 seconds |
| `host not found in upstream "web:8080"` in the proxy logs | the service name in `nginx.conf` is wrong, or `web` is not running |
| you changed `nginx.conf` and nothing happened | `docker compose restart proxy` |
| is `nginx.conf` correct? | `docker compose exec proxy nginx -t` |
| `invalid parameter "resolve"` | the Nginx image is older than 1.27.3: `docker compose pull proxy` |
| `port is already allocated` | another program uses 16680 |

## 7. Cleanup

```powershell
docker compose down --rmi local    # containers, network and the image you built
```

## Summary

| | Lab 5: port range | Lab 6: proxy |
|---|---|---|
| Address for the user | one for each replica | one for all |
| Who chooses the replica | the user | Nginx |
| Maximum number of replicas | the size of the port range | not limited by ports |
| A replica stops | its address stops working | the others answer |
