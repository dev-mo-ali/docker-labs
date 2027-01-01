# Topic 16 – Lab 3: Compose keys and variables

Slides: https://devops-corse.pages.dev/docker/docker

More Compose keys and variables, on the counter app.

- Keys: `healthcheck`, `depends_on` with `condition: service_healthy`, `deploy.resources.limits`, `profiles`
- Variables: build `args`, `environment`, `env_file` (`web.env`), and `${TAG}` filled in from `.env`

## Files

| File | What it is |
|---|---|
| `compose.yaml` | `web`, `redis` and the optional `monitor` service |
| `.env` | read by Compose, fills in `${TAG}` |
| `web.env` | variables for the `web` container (`env_file`) |
| `Dockerfile`, `app.py`, `requirements.txt` | the counter app |

## Before you start

Open the terminal in the `topic-16` folder, then go into the lab folder:

```bash
cd 3-compose-keys-and-vars
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-16`.

## 1. Start it

```
docker compose config          # the final file: image: counter-vars:2.1, LOG_LEVEL: debug
docker compose up --detach --build   # waits ~10s at "redis Waiting", then starts web
docker compose ps              # redis shows "healthy"
curl http://localhost:16380     # ... version=2.1 mode=development log=debug
```

## 2. Health check and `depends_on`

Redis sleeps 10 seconds before it starts (`command: sh -c "sleep 10 && redis-server"`),
so the health check fails at first and Compose holds `web` back until redis answers `PONG`.
To watch it, run `docker compose up -d` and then, in the first 10 seconds, `docker compose ps`:
redis shows `health: starting` and web is not running yet.

`start_period: 15s` gives redis 15 seconds to boot. A failed check in that time does not count
toward the 5 `retries`, so the 10-second sleep can never mark redis `unhealthy`.
As soon as one check passes, redis is `healthy`, even before the 15 seconds are over.

## 3. Resource limits: two ways to write them

`web` uses the long form, `redis` the short form. Both limit the container to half a CPU and 256 MB:

```yaml
web:                      # long form
  deploy:
    resources:
      limits:
        cpus: "0.50"
        memory: 256M

redis:                    # short form, like docker run --cpus / --memory
  cpus: 0.50
  mem_limit: 256m
```

Check them with `docker stats`:

```
docker stats                 # live view, refreshes every second (Ctrl+C to exit)
docker stats --no-stream     # print once and exit
```

Example output (some columns left out; your numbers will differ):

```
NAME                                CPU %   MEM USAGE / LIMIT   MEM %
2-compose-keys-and-vars-web-1       0.01%   24MiB / 256MiB      9.4%
2-compose-keys-and-vars-redis-1     0.30%   4MiB / 256MiB       1.6%
```

The MEM LIMIT is 256MiB for both, not the full memory of the host. CPU % cannot go above 50%.

## 4. Profiles: an optional debug service

The `monitor` service has `profiles: [debug]`, so a plain `docker compose up` skips it.
Start it only when you need it:

```
docker compose --profile debug up -d   # web, redis and monitor
docker compose logs -f monitor         # in another terminal: curl http://localhost:16380
                                       # each request shows up as "INCR" "hits"
```

## 5. Variables

`LOG_LEVEL` is set in both `environment` (debug) and `web.env` (warn); `environment` wins.

## 6. Cleanup

Name the profile again, or the `monitor` container is left running:

```
docker compose --profile debug down --rmi all
```
