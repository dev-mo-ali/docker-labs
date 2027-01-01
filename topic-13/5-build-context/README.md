# Topic 13 – Lab 5: Build context

Slides: https://devops-corse.pages.dev/docker/docker#116

The build context is the folder given as the **last argument** of `docker build`.
It is sent to the builder, and `COPY` can only use files inside it.

## Files

```
5-build-context/
├── shared.txt              # outside the context
├── dockerfiles/            # extra Dockerfiles for the demo
└── app/                    # the build context
    ├── Dockerfile
    ├── .dockerignore
    ├── index.html
    ├── .env                # fake secret
    ├── app.log
    └── node_modules/
```

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 5-build-context
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build with a local folder as the context

```bash
docker build -t ctx:1 ./app
docker run --rm ctx:1 ls -A /usr/share/nginx/html
```

`.env`, `app.log` and `node_modules` are not in the image: `.dockerignore` removed them from the context.

## 2. Run the site

```bash
docker run -d --name ctx-site -p 13580:80 ctx:1
```

Open http://localhost:13580

## 3. Without .dockerignore

```bash
mv app/.dockerignore app/.dockerignore.off          # PowerShell: Rename-Item app/.dockerignore .dockerignore.off
docker build -t ctx:leak ./app
docker run --rm ctx:leak ls -A /usr/share/nginx/html
mv app/.dockerignore.off app/.dockerignore          # PowerShell: Rename-Item app/.dockerignore.off .dockerignore
```

Now `.env` (the secret), `app.log` and `node_modules` are inside the image.

## 4. Context size

```bash
head -c 20000000 /dev/zero > app/node_modules/big.bin     # PowerShell: fsutil file createnew app/node_modules/big.bin 20000000
docker build --progress=plain --no-cache -t ctx:1 ./app 2>&1 | grep "transferring context"
```

Look at `transferring context`: only a few hundred bytes, because `node_modules` is ignored. Repeat after renaming `.dockerignore` (step 3) and the context becomes about 20 MB.

```bash
rm app/node_modules/big.bin
```

## 5. A file outside the context

```bash
docker build -f dockerfiles/Dockerfile.outside -t ctx:bad ./app
```

Fails: `"/shared.txt": not found`. `COPY ../shared.txt` cannot reach outside the context.

Fix 1: make the parent folder the context:

```bash
docker build -f dockerfiles/Dockerfile.parent -t ctx:parent .
```

Fix 2: add a second, named context:

```bash
docker build -f dockerfiles/Dockerfile.shared --build-context shared=. -t ctx:shared ./app
docker run --rm ctx:shared ls /usr/share/nginx/html
```

## 6. Other kinds of context

No context (Dockerfile from stdin). Nothing to `COPY`, so use only `RUN`:

```bash
docker build -t ctx:none - < dockerfiles/Dockerfile.nocontext
docker run --rm ctx:none cat /usr/share/nginx/html/index.html
```

A `COPY` with no context fails:

```bash
printf 'FROM nginx:alpine\nCOPY index.html /x\n' | docker build -t ctx:bad2 -
```

Tar archive from stdin (bash):

```bash
tar -cz -C app . | docker build -t ctx:tar -
```

## 7. Cleanup

```bash
docker rm -f ctx-site
docker rmi ctx:1 ctx:leak ctx:bad ctx:parent ctx:shared ctx:none ctx:tar
```
