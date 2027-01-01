# Topic 18 – Lab 3: Sign and verify images with Cosign

Slides: https://devops-corse.pages.dev/docker/docker

A tag is only a name: anyone who can push to the repository can put another image behind
`my-app:1.0`. A **signature** proves who published an image and that it has not changed.

You sign an image, play an attacker who replaces it, and see the check fail.

```
 publisher: cosign.key (private) ──sign──► registry: image + signature ──► user: cosign.pub (public) ──verify──► OK / error
```

The registry is a local container on port 18380, and the keys are kept in the `t18-keys`
volume, outside this Git repository.

## Files

| File | What it is |
|---|---|
| `Dockerfile` | builds a tiny image that prints a message |

## Before you start

Open the terminal in the `topic-18` folder, then go into the lab folder:

```bash
cd 3-signing
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-18`.

> Git Bash users: run `export MSYS_NO_PATHCONV=1` once in your terminal first.

## 1. Start a registry and push an image

```powershell
docker run -d --name t18-registry -e REGISTRY_HTTP_ADDR=:18380 -p 127.0.0.1:18380:18380 registry:2

docker build -t localhost:18380/my-app:1.0 .
docker push localhost:18380/my-app:1.0
```

Save the image's **digest**, its exact fingerprint. A tag can move, a digest can't:

```powershell
$image = docker image inspect localhost:18380/my-app:1.0 --format "{{index .RepoDigests 0}}"
$image            # localhost:18380/my-app@sha256:...
```

Bash:

```bash
image=$(docker image inspect localhost:18380/my-app:1.0 --format "{{index .RepoDigests 0}}")
echo $image
```

## 2. A `cosign` command

Cosign runs as a container too. Define a short command for this terminal.

PowerShell:

```powershell
function cosign { docker run --rm --user 0 --network container:t18-registry -e COSIGN_PASSWORD=lab-password -v t18-keys:/keys -w /keys ghcr.io/sigstore/cosign/cosign:v3.1.7 @args }
```

Bash:

```bash
cosign() { docker run --rm --user 0 --network container:t18-registry -e COSIGN_PASSWORD=lab-password -v t18-keys:/keys -w /keys ghcr.io/sigstore/cosign/cosign:v3.1.7 "$@"; }
```

- `--network container:t18-registry`: Cosign shares the registry's network, so
  `localhost:18380` is the same address for Cosign and for you.
- `COSIGN_PASSWORD` protects the private key. On a real machine, leave it out and
  type a strong password when Cosign asks.
- `--user 0`: a new volume belongs to root, and Cosign must write the keys there.

## 3. Create the keys

```powershell
cosign generate-key-pair
cosign signing-config create --out signing-config.json
```

- `cosign.key` (private) **signs**. Whoever has it can sign as you: never share or commit it.
- `cosign.pub` (public) **verifies**. Give it to everyone.
- `signing-config.json` is empty on purpose: by default Cosign records every signature in
  a **public** log (Rekor). This lab stays on your machine.

## 4. Verify, sign, verify

Not signed yet, so the check fails:

```powershell
cosign verify --key cosign.pub --rekor-threshold=0 $image      # Error: no signatures found
```

Sign it, and check again:

```powershell
cosign sign --key cosign.key --signing-config signing-config.json $image
cosign verify --key cosign.pub --rekor-threshold=0 $image
```

```
Verification for localhost:18380/my-app@sha256:... --
The following checks were performed on each of these signatures:
  - The cosign claims were validated
  ...
  - The signatures were verified against the specified public key
```

`--rekor-threshold=0` means "don't ask for an entry in the public log", so Cosign prints
a warning about it. That is expected here. For public images, use the log.

The signature is stored in the registry, next to the image:

```powershell
curl.exe http://localhost:18380/v2/my-app/tags/list      # 1.0 and sha256-...      (Bash: curl)
```

## 5. The attack: replace the image

Someone with push access puts another image behind the same tag:

```powershell
docker build -t localhost:18380/my-app:1.0 --build-arg MESSAGE="evil app" .
docker push localhost:18380/my-app:1.0
docker run --rm localhost:18380/my-app:1.0                     # evil app
```

The name is the same and `docker run` doesn't complain. Cosign does:

```powershell
cosign verify --key cosign.pub --rekor-threshold=0 localhost:18380/my-app:1.0      # Error: no signatures found
```

The digest still points to the image you signed:

```powershell
cosign verify --key cosign.pub --rekor-threshold=0 $image      # OK
docker run --rm $image                                         # the real app
```

So: **sign, verify and deploy by digest**, not by tag.

> Docker does not check Cosign signatures by itself. Run `cosign verify` in your deploy
> script, or use a Kubernetes policy tool, and stop when it fails.

## 6. Good to know

| Question | Tool |
|---|---|
| Does the image have known vulnerabilities? | a scanner: Trivy, Docker Scout ([2-scanning](../2-scanning/README.md)) |
| Did a trusted publisher make it, unchanged? | a signature: Cosign, Notation |

A signed image can still have vulnerabilities, so you need both.

Older guides use `docker trust` and `DOCKER_CONTENT_TRUST=1`. Docker has retired that
system: use Cosign.

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `cosign: command not found` / `not recognized` | the function only exists in the terminal where you defined it: repeat step 2 |
| `$image` is empty | push first, then run the step 1 command again in this terminal |
| `No such container: t18-registry` | start the registry (step 1) |
| `no signatures found` on a signed image | the tag now points to another image: that is the attack. Verify the digest |
| Verification fails with a signature present | it was made with another key: use the matching `cosign.pub` |

## 8. Cleanup

```powershell
docker rm -f -v t18-registry
docker volume rm t18-keys                              # deletes the signing keys
docker image rm localhost:18380/my-app:1.0
docker image rm $image                                 # "No such image" is fine
```

## Summary

- A tag says a name. A signature says who published the image and that it is unchanged.
- Private key signs, public key verifies. Protect the private key.
- Sign and deploy by digest, and make the deploy fail when `cosign verify` fails.

References: [Cosign: signing containers](https://docs.sigstore.dev/cosign/signing/signing_with_containers/),
[Retiring Docker Content Trust](https://www.docker.com/blog/retiring-docker-content-trust/)

Next: [4-swarm-security](../4-swarm-security/README.md)
