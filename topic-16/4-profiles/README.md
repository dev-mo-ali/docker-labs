# Topic 16 – Lab 4: Compose profiles

Slides: https://devops-corse.pages.dev/docker/docker

More uses of `profiles`. You can use the same idea in a Laravel project
to run optional tools only when you need them.

| Service      | Profile       | Starts when                     |
|--------------|---------------|---------------------------------|
| `web`        | none          | always                          |
| `mysql`      | none          | always                          |
| `phpmyadmin` | `debug`       | `--profile debug`               |
| `mailpit`    | `development` | `--profile development`         |

## Files

| File | What it is |
|---|---|
| `compose.yaml` | `web`, `mysql`, and the optional `phpmyadmin` and `mailpit` |

## Before you start

Open the terminal in the `topic-16` folder, then go into the lab folder:

```bash
cd 4-profiles
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-16`.

## 1. Start the services

```
docker compose up -d                          # web + mysql only
docker compose --profile debug up -d          # + phpmyadmin  → http://localhost:16481
docker compose --profile development up -d    # + mailpit     → http://localhost:16482
```

## 2. Run more than one profile

```
docker compose --profile debug --profile development up -d
```

## 3. Set the profiles in `COMPOSE_PROFILES`

Set the profiles once in the `COMPOSE_PROFILES` variable:

```powershell
# PowerShell (stays set for this terminal; remove it with: Remove-Item Env:COMPOSE_PROFILES)
$env:COMPOSE_PROFILES = "debug,development"
docker compose up -d
```

```bash
# Bash (only for this one command)
COMPOSE_PROFILES=debug,development docker compose up -d
```

## 4. See which services a profile starts

This starts nothing:

```
docker compose config --services
docker compose --profile debug --profile development config --services
```

## 5. Cleanup

Name the profiles again, or their containers are left running:

```
docker compose --profile debug --profile development down
```
