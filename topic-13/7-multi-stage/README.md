# Topic 13 – Lab 7: Multi-stage build (Vue.js)

Slides: https://devops-corse.pages.dev/docker/docker#122

Build the Vue app in one stage (Node.js), ship only the built files in a second stage (Nginx).

## Files

| File | What it is |
|---|---|
| `Dockerfile.single` | one stage, the image keeps Node.js, `node_modules` and the source |
| `Dockerfile` | two stages: `build` (node) -> `prod` (nginx, only `dist/`) |
| `src/`, `index.html`, `package.json`, `vite.config.js` | the Vue app |
| `.dockerignore` | files left out of the build context |

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 7-multi-stage
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build both images

```bash
docker build -f Dockerfile.single -t multi:single .
docker build -t multi:prod .
```

## 2. Compare the sizes

```bash
docker images multi
```

## 3. Run both

```bash
docker run -d --name multi-prod   -p 13780:80   multi:prod
docker run -d --name multi-single -p 13781:8080 multi:single
```

- http://localhost:13780 (Nginx, small image)
- http://localhost:13781 (Node.js, big image)

Both show the same Vue page with a working counter button.

## 4. See what is inside

```bash
docker history multi:prod
docker run --rm --entrypoint sh multi:prod -c "ls /usr/share/nginx/html; which node"     # only built files, no node
docker run --rm --entrypoint sh multi:single -c "node -v; ls"                            # node, node_modules, src
```

## 5. Build only one stage with --target

```bash
docker build --target build -t multi:build .
docker images multi
```

`multi:build` stops after stage 1, so it is as large as the single-stage image.

## 6. Cleanup

```bash
docker rm -f multi-prod multi-single
docker rmi multi:single multi:prod multi:build
```
