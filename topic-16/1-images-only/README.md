# Topic 16 – Lab 1: Compose with ready-made images (no Dockerfile)

Slides: https://devops-corse.pages.dev/docker/docker

A WordPress site with a MySQL database. There is **no `Dockerfile`** and no code in this
folder: both services run images from Docker Hub, and `compose.yaml` does all the setup.

| Piece | Name in `compose.yaml` | Details |
|---|---|---|
| Web app | service `wordpress` | `wordpress:6` image, listens on `80` |
| Database | service `db` | `mysql:8.4` image, has a health check |
| Volumes | `wp-data`, `db-data` | keep the site files and the database |
| Network | (default) | Compose creates one, so `wordpress` reaches MySQL by the name `db` |
| Host port | `16180` | http://localhost:16180 → `wordpress:80` |

```
 browser ──► localhost:16180 ──► wordpress:80 ──(default network, DNS "db")──► db:3306
                                      │                                          │
                                 wp-data volume                           db-data volume
```

## `build` or `image`

| Key | Compose does this | Used in |
|---|---|---|
| `build: .` | builds an image from the `Dockerfile` | labs 2 and 3 (`web`) |
| `image: name:tag` | pulls a ready image | this lab (all services) |

You do not write a `Dockerfile` to set up a ready image. You set it up from the compose file:

| Key | What it sets |
|---|---|
| `environment` | settings the image reads at start (database name, user, password) |
| `ports` | the host port |
| `volumes` | where the data is kept |
| `healthcheck` | how Compose knows the service is ready |
| `command` | replaces the default command of the image (lab 2: `redis`) |

The variables an image understands are listed on its Docker Hub page
([wordpress](https://hub.docker.com/_/wordpress), [mysql](https://hub.docker.com/_/mysql)).

## The default network

`compose.yaml` has no `networks` key, so Compose makes a network for you:

1. `docker compose up` creates a network named `<project>_default`. The project name is the
   folder name, so here it is `1-images-only_default`.
2. Compose attaches every service in the file to that network.
3. Docker runs a DNS server on that network. Each container is registered under its
   **service name**.

So when `wordpress` connects to the host `db` (from `WORDPRESS_DB_HOST: db`), Docker answers
with the IP address of the MySQL container. You never write an IP address in the file, and
that is good, because a container can get a new IP each time it is recreated.

| Fact | What it means |
|---|---|
| The name `db` works only inside the network | from your host, `db` is unknown. The host reaches a container only through a published port (`ports`) |
| Services do not need `ports` to talk to each other | `wordpress` reaches MySQL on `db:3306` over the network, so `db` has no `ports` key and is not open to the host |

See it while the lab is running (after step 2):

```powershell
docker network ls                                  # 1-images-only_default is in the list
docker compose exec wordpress getent hosts db      # the IP address of the db container
```

## Files

| File | What it is |
|---|---|
| `compose.yaml` | both services and their volumes. It is the only file you need |

## Before you start

Open the terminal in the `topic-16` folder, then go into the lab folder:

```bash
cd 1-images-only
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-16`.

## 1. What the compose file says

```yaml
services:
  wordpress:
    image: wordpress:6                # pull this image, nothing to build
    ports:
      - "16180:80"
    environment:                      # the image reads these to find its database
      WORDPRESS_DB_HOST: db           # the service name is the host name
      WORDPRESS_DB_NAME: wordpress
      WORDPRESS_DB_USER: wp
      WORDPRESS_DB_PASSWORD: secret
    volumes:
      - wp-data:/var/www/html
    depends_on:
      db:
        condition: service_healthy    # wait until MySQL accepts connections

  db:
    image: mysql:8.4
    environment:                      # on the first start the image creates this database and user
      MYSQL_DATABASE: wordpress
      MYSQL_USER: wp
      MYSQL_PASSWORD: secret
      MYSQL_ROOT_PASSWORD: rootsecret
    volumes:
      - db-data:/var/lib/mysql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-uwp", "-psecret"]

volumes:
  wp-data:
  db-data:
```

The database name, user and password are the same on both sides: `db` creates them,
`wordpress` logs in with them.

## 2. Start it

```powershell
docker compose up --detach      # pull both images, create network + volumes, start both
docker compose ps               # db: healthy, wordpress: running
docker compose images           # the two images, both pulled and none built
```

The output of `up` has no build step. `wordpress` starts only after `db` is `Healthy`
(about 20 seconds on the first start).

## 3. Use it

Open http://localhost:16180 and finish the WordPress install form (site title, user,
password). Then write a short post.

From the terminal:

```powershell
curl.exe -I http://localhost:16180      # Bash: curl. First time: 302 to /wp-admin/install.php
```

Look at what the `environment` keys did in `db`:

```powershell
docker compose exec db mysql -uwp -psecret -e "show databases;"               # wordpress
docker compose exec db mysql -uwp -psecret wordpress -e "show tables;"        # wp_posts, wp_users, ...
```

## 4. Change the setup without a rebuild

1. In `compose.yaml` change the port to `"16181:80"`.
2. Apply it:

```powershell
docker compose up --detach      # recreates only wordpress; db is "Running"
```

The site is now on http://localhost:16181. There was nothing to build: a change in
`compose.yaml` only needs `up` again. Put the port back to `"16180:80"` and run `up` once more.

> WordPress saves its address at install time. If you installed on `16180`, its links
> still point to `16180` while you test on `16181`.

## 5. The site survives `down`, but not `down --volumes`

```powershell
docker compose down             # removes the containers and the network, keeps the volumes
docker compose up --detach      # your site and your post are still there

docker compose down --volumes   # also removes wp-data and db-data
docker compose up --detach      # the install form again: a new, empty site
```

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `port is already allocated` | something else uses 16180. Change `"16180:80"` to another host port |
| `Error establishing a database connection` | the `WORDPRESS_DB_*` values do not match the `MYSQL_*` values |
| You changed a `MYSQL_*` value and nothing changed | the image reads them only on the first start, when `db-data` is empty. Run `docker compose down --volumes`, then `up` again |
| `db` stays `starting` for a long time | the first start creates the database. Follow it with `docker compose logs -f db` |
| `curl` prints an object or asks for parameters | in PowerShell use `curl.exe` |

## 7. Cleanup

```powershell
docker compose down --volumes            # containers, network and volumes
```

To also remove the images add `--rmi all`. Lab 4 uses `mysql:8.4` too, so it is pulled
again the next time you need it.
