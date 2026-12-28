https://devops-corse.pages.dev/docker/docker#120

# Topic 13 – Build cache 2: slow steps first, changing files last

The Dockerfile installs `curl` (slow) first and copies `index.html` (changes often) last.
Because of this order, editing `index.html` only rebuilds the last layer.

Run all commands from the `6-build-cache-2` folder.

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
