# Topic 13 – Lab 2: Nginx and one HTML page (build context)

Slides: https://devops-corse.pages.dev/docker/docker#112

`COPY` paths are relative to the **build context** (the last argument of
`docker build`), not to the Dockerfile's folder.

## Files

```
2-build-site/
├── docker/
│   └── Dockerfile      # COPY index.html ...
└── html/
    └── index.html
```

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 2-build-site
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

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
