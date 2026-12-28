# 3-profiles

Topic 16 lab: more uses of `profiles`. You can use the same idea in a Laravel project
to run optional tools only when you need them.

| Service      | Profile       | Starts when                     |
|--------------|---------------|---------------------------------|
| `web`        | none          | always                          |
| `mysql`      | none          | always                          |
| `phpmyadmin` | `debug`       | `--profile debug`               |
| `mailpit`    | `development` | `--profile development`         |

```
docker compose up -d                          # web + mysql only
docker compose --profile debug up -d          # + phpmyadmin  → http://localhost:8081
docker compose --profile development up -d    # + mailpit     → http://localhost:8025
```

Run more than one profile:

```
docker compose \
  --profile debug \
  --profile development \
  up -d
```

Or set the profiles once in a variable: `COMPOSE_PROFILES=debug,development docker compose up -d`.

See which services each choice starts, without starting anything:

```
docker compose config --services
docker compose --profile debug --profile development config --services
```

Clean up (name the profiles again, or their containers are left running):

```
docker compose --profile debug --profile development down
```
