# Topic 13 – Lab 6b: Build cache 2 (slow steps first, changing files last)

Slides: https://devops-corse.pages.dev/docker/docker#120

The Dockerfile installs `curl` (slow) first and copies `index.html` (changes often) last.
Because of this order, editing `index.html` only rebuilds the last layer.

## Files

| File | What it is |
|---|---|
| `Dockerfile` | installs `curl` first, copies `index.html` last |
| `index.html` | the page, the file that changes often |
| `.dockerignore` | files left out of the build context |

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 6-build-cache-2
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. First build (nothing cached)

```bash
docker build --progress=plain -t cache2:1 .
```

Note how long `RUN apt-get update && apt-get install -y curl` takes.

## 2. Build again without changes

```bash
docker build --progress=plain -t cache2:1 .
```

Every step shows `CACHED`.

## 3. Change the page and rebuild

```bash
sed -i 's/version v1/version v2/' index.html
# PowerShell: (Get-Content index.html) -replace 'version v1','version v2' | Set-Content index.html
docker build --progress=plain -t cache2:1 .
```

Steps 1-4 (`apt-get`, `mkdir`, `WORKDIR`) are `CACHED`. Only `COPY index.html .` runs again: the build takes about a second.

## 4. Change an early line

Edit the first `RUN` line in the Dockerfile, for example `install -y curl wget`, and rebuild:

```bash
docker build --progress=plain -t cache2:1 .
```

Now `apt-get` runs again, and **every step after it** is rebuilt too. Undo the edit afterwards.

## 5. Inspect the layers

```bash
docker history cache2:1
```

## 6. Check the result

```bash
docker run --rm cache2:1 cat /app/index.html
docker run --rm cache2:1 curl --version
```

## 7. Force a full rebuild

```bash
docker build --no-cache --progress=plain -t cache2:1 .
```

## 8. Cleanup

```bash
docker rmi cache2:1
git checkout -- index.html Dockerfile    # put back "version v1" and the original RUN line
```
