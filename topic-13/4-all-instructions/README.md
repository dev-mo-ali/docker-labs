# Topic 13 – Lab 4: One Dockerfile with every instruction (Node.js)

Slides: https://devops-corse.pages.dev/docker/docker#114

One Dockerfile that uses every common instruction (`ARG`, `ENV`, `ADD`, `USER`,
`HEALTHCHECK`, `ENTRYPOINT` + `CMD`, ...). Each instruction has a comment that explains it.

## Files

| File | What it is |
|---|---|
| `Dockerfile` | every instruction, each with a comment |
| `server.js`, `package.json` | the Node.js (Express) app |
| `public/index.html` | the page the app serves |
| `assets.tar.gz` | an archive with `style.css`, unpacked by `ADD` |

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 4-all-instructions
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build

```bash
docker build --build-arg BUILT_BY=Ali -t all-instructions:1 .
```

Show the `RUN echo` of the build argument in the build output:

```bash
docker build --progress=plain --no-cache --build-arg BUILT_BY=Ali -t all-instructions:1 .
```

## 2. Run

```bash
docker run -d --name demo -p 13480:8080 all-instructions:1
docker run -d --name demo-prod -e APP_ENV=production -e APP_NAME=ProdName -p 13481:8080 all-instructions:1
```

- http://localhost:13480 -> `DemoName`, `demo`, built by `Ali`
- http://localhost:13481 -> `ProdName`, `production`, built by `Ali`

## 3. Inspect

```bash
docker logs demo                  # ENTRYPOINT echo (ENV + user)
docker ps                         # (healthy) after ~10s: HEALTHCHECK
docker exec demo id               # USER: uid=1000(node)
docker exec demo env              # ENV values (BUILT_BY is absent: ARG is build-only)
docker exec demo ls public        # index.html + style.css (ADD)
docker exec demo ls node_modules  # npm packages (RUN npm install)
docker inspect demo --format "{{json .Config.Labels}}"   # LABEL
docker inspect demo --format "{{json .Mounts}}"          # VOLUME
docker history all-instructions:1                        # layers
```

## 4. Users

```bash
docker run --rm all-instructions:1 id                # uid=1000(node)
docker run --rm --user root all-instructions:1 id    # uid=0(root)
```

## 5. ENTRYPOINT vs CMD

```bash
docker inspect all-instructions:1 --format "{{json .Config.Entrypoint}} {{json .Config.Cmd}}"
docker run --rm all-instructions:1 node -v            # CMD replaced, ENTRYPOINT echo still runs
docker run --rm --entrypoint sh all-instructions:1 -c 'echo entrypoint replaced'
```

## 6. ARG is build-only

```bash
docker run --rm --entrypoint sh all-instructions:1 -c 'echo "[$BUILT_BY]"'   # prints []
```

## 7. Cleanup

```bash
docker rm -fv demo demo-prod
docker rmi all-instructions:1
```
