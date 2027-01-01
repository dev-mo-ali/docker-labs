# Topic 18 – Lab 2: Scan images for vulnerabilities

Slides: https://devops-corse.pages.dev/docker/docker

An image is a pile of packages, and each one can have known security problems. A scanner
lists the packages (the **SBOM**, software bill of materials) and looks each one up in
a database of known vulnerabilities (**CVEs**, for example `CVE-2024-5535`).

You scan an old image, fix it, and scan it again.

## Files

| File | What it is |
|---|---|
| `Dockerfile.old` | Node.js 18 on Alpine 3.18 (no longer supported) and `lodash` 4.17.15 |
| `Dockerfile.new` | the same app with a current base, patched packages, current `lodash`, and no npm |

## Before you start

Open the terminal in the `topic-18` folder, then go into the lab folder:

```bash
cd 2-scanning
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-18`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.

## 1. Build both images

```powershell
docker build -t t18-scan:old -f Dockerfile.old .
docker build -t t18-scan:new -f Dockerfile.new .

docker run --rm t18-scan:old      # 4.17.15
docker run --rm t18-scan:new      # a newer 4.x
```

Both apps work. Nothing tells you that the first one has security problems.

## 2. Scan with Trivy (free, no login)

Trivy runs as a container, so there is nothing to install. The first run downloads its
database into the `t18-trivy-cache` volume (a few minutes, and about 2 GB on disk).

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v t18-trivy-cache:/root/.cache aquasec/trivy:0.77.0 image --severity HIGH,CRITICAL --table-mode detailed t18-scan:old
```

For each problem you get the package, the CVE, the severity, the installed version and
the **fixed version**. There are two kinds: system packages (`alpine`), which come from
the base image, and `node-pkg`, which are npm packages such as `lodash`.

> The socket lets Trivy read your local images, but it also gives the container full
> control of Docker. Only do this with tools you trust, and pin their version
> (`0.77.0`, not `latest`).

## 3. Scan the fixed image

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v t18-trivy-cache:/root/.cache aquasec/trivy:0.77.0 image --severity HIGH,CRITICAL t18-scan:new
```

Every line should show `0`. New CVEs are published every day, so you may see a few:
rebuild with `docker build --pull --no-cache` and scan again.

What changed in `Dockerfile.new`:

| Change | What it removes |
|---|---|
| `FROM node:22-alpine` instead of `node:18-alpine3.18` | problems in the old base image |
| `RUN apk upgrade --no-cache` | problems fixed since the base image was built |
| `lodash@4` instead of `lodash@4.17.15` | problems in the app's own library |
| npm removed from the final image | problems in npm's own packages: the app doesn't need npm to run |

## 4. Fail a pipeline

In CI, the scan must stop the build. `--exit-code 1` returns an error when something is found:

```powershell
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v t18-trivy-cache:/root/.cache aquasec/trivy:0.77.0 image -q --severity HIGH,CRITICAL --exit-code 1 t18-scan:old
$LASTEXITCODE       # 1      (Bash: echo $?)
```

Run it again with `t18-scan:new`: `0`. Add `--ignore-unfixed` to skip problems that
have no fix yet.

## 5. Docker Scout (Docker Desktop, logged in)

```powershell
docker login
docker scout quickview t18-scan:old                           # totals, and those from the base image
docker scout cves --only-severity critical t18-scan:old       # each CVE with its fixed version
docker scout recommendations t18-scan:old                     # better base images
docker scout quickview t18-scan:new
```

Example, January 2027 (your numbers will differ):

```
 Target             │  t18-scan:old        │    4C    43H    33M     7L
 Base image         │  node:18-alpine3.18  │    4C    40H    31M     7L
```

`C`, `H`, `M`, `L` = critical, high, medium, low. Almost everything comes from the base
image, so changing the `FROM` line is the biggest fix. Scout and Trivy use different
databases and severity ratings, so their totals don't match.

## 6. What a scan can't tell you

- It only knows **published** problems. `0` does not mean "safe".
- It checks the image, not how you run it: see [1-hardening](../1-hardening/README.md).
- It doesn't say who built the image: see [3-signing](../3-signing/README.md).
- An image that is clean today may not be next month. Scan and rebuild regularly.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| The first scan seems stuck on `Downloading artifact...` | the database is large: wait. Later scans are fast |
| `unable to find the specified image` | the image name is wrong, or the socket is not mounted |
| `cache may be in use by another process` | another Trivy is running with the same volume: wait for it |
| Git Bash: `C:/Program Files/Git/var/run/docker.sock` in the error | run `export MSYS_NO_PATHCONV=1` |
| Scout asks you to log in | `docker login` |

## 8. Cleanup

```powershell
docker image rm t18-scan:old t18-scan:new aquasec/trivy:0.77.0
docker volume rm t18-trivy-cache            # frees about 2 GB
```

## Summary

- Scan every image, and fail the build on high and critical problems.
- Most problems come from the base image: keep it small, current and rebuilt often.
- Leave build tools such as npm out of the final image.

References: [Trivy](https://trivy.dev/), [Docker Scout](https://docs.docker.com/scout/)

Next: [3-signing](../3-signing/README.md)
