# Topic 13 – Lab 6: Build cache and instruction order

Slides: https://devops-corse.pages.dev/docker/docker#120

Docker caches each instruction as a layer. When one layer changes, **it and every layer after it** are rebuilt.
So: put rarely changing steps first, often changing steps last.

## Files

| File | What it is |
|---|---|
| `Dockerfile.bad` | `COPY . .` then `RUN npm install` |
| `Dockerfile.good` | `COPY package.json` then `RUN npm install` then `COPY server.js` |
| `server.js`, `package.json` | the Node.js app |
| `.dockerignore` | files left out of the build context |

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 6-build-cache
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. First build of both (nothing cached)

```bash
docker build --progress=plain -f Dockerfile.bad  -t cache:bad  .
docker build --progress=plain -f Dockerfile.good -t cache:good .
```

Note the time of `RUN npm install` in each build.

## 2. Build again without changes

```bash
docker build --progress=plain -f Dockerfile.bad  -t cache:bad  .
docker build --progress=plain -f Dockerfile.good -t cache:good .
```

Every step shows `CACHED`: the build is almost instant.

## 3. Change the source code

```bash
sed -i 's/version v1/version v2/' server.js
# PowerShell: (Get-Content server.js) -replace 'version v1','version v2' | Set-Content server.js
```

## 4. Rebuild and compare

```bash
docker build --progress=plain -f Dockerfile.bad  -t cache:bad  .
docker build --progress=plain -f Dockerfile.good -t cache:good .
```

| | `COPY` | `RUN npm install` |
| --- | --- | --- |
| bad  | rebuilt | **rebuilt** (runs `npm install` again) |
| good | `COPY package.json` `CACHED` | **`CACHED`**, only `COPY server.js` is rebuilt |

## 5. Change the dependencies

Add a package to the `package.json` `dependencies`, then rebuild the good one: now `RUN npm install` runs again, because its input changed.

```bash
docker build --progress=plain -f Dockerfile.good -t cache:good .
```

## 6. Force a full rebuild

```bash
docker build --no-cache --progress=plain -f Dockerfile.good -t cache:good .
```

## 7. Check the result

```bash
docker run -d --name cache-demo -p 13680:8080 cache:good
curl http://localhost:13680
```

Shows `version v2`.

## 8. Cleanup

```bash
docker rm -f cache-demo
docker rmi cache:bad cache:good
git checkout -- server.js package.json    # put back "version v1" and the original dependencies
```
