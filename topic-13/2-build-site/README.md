https://devops-corse.pages.dev/docker/docker#112

# Topic 13 – Example: Nginx and one HTML page (build context)

Point: `COPY` paths are relative to the **build context** (the last argument of
`docker build`), not to the Dockerfile's folder.

```
2-build-site/
├── docker/
│   └── Dockerfile      # COPY index.html ...
└── html/
    └── index.html
```

Dockerfile:

```dockerfile
FROM nginx:alpine
COPY index.html /usr/share/nginx/html/index.html
```

Run all commands from the `2-build-site` folder.

## 1. Wrong context -> error

```bash
# context "." has no index.html at its root
docker build -f docker/Dockerfile -t build-site:1 .

# context "docker" only has the Dockerfile
docker build -t build-site:1 docker
```

Both fail with `"/index.html": not found`.

## 2. Right context -> works

```bash
docker build -f docker/Dockerfile -t build-site:1 ./html
```

- `-f docker/Dockerfile` = where the Dockerfile is
- `-t build-site:1` = image name and tag
- `./html` = the context, so `COPY index.html` finds `html/index.html`

## 3. Run and check

```bash
docker run -d --name build-site -p 13280:80 build-site:1
```

Open http://localhost:13280 (or `curl http://localhost:13280`).

## 4. Cleanup

```bash
docker rm -f build-site
docker rmi build-site:1
```
