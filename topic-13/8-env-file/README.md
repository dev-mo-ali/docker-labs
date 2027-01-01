# Topic 13 – Lab 8: .env files and multiple environments (Nginx)

Slides: https://devops-corse.pages.dev/docker/docker

One image, three environments: `development`, `staging`, `production`.
Each environment has its own env file; the image never contains them.
Nginx fills `index.html` from the container's environment variables at start.

## Files

```
8-env-file/
├── Dockerfile
├── index.html.template   # page with ${APP_ENV}, ${APP_NAME}, ...
├── .dockerignore         # excludes .env* from the build context
├── .env.development
├── .env.staging
└── .env.production
```

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 8-env-file
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build the image once

```bash
docker build -t envdemo:1 .
```

## 2. Run one container per environment

```bash
docker run -d --name env-dev     --env-file .env.development -p 13880:80 envdemo:1
docker run -d --name env-staging --env-file .env.staging     -p 13881:80 envdemo:1
docker run -d --name env-prod    --env-file .env.production  -p 13882:80 envdemo:1
```

- http://localhost:13880 -> development
- http://localhost:13881 -> staging
- http://localhost:13882 -> production

Same image, different page.

```bash
curl http://localhost:13880
curl http://localhost:13882
```

## 3. Run without an env file (Dockerfile defaults)

```bash
docker run -d --name env-default -p 13883:80 envdemo:1
```

http://localhost:13883 -> the defaults from the Dockerfile `ENV`: `development`, `EnvDemo`, `info`.

## 4. Priority: -e beats --env-file beats Dockerfile ENV

```bash
docker run -d --name env-override --env-file .env.production -e LOG_LEVEL=debug -p 13884:80 envdemo:1
```

http://localhost:13884 -> production, but `LOG_LEVEL` is `debug`.

## 5. The env files are not in the image

```bash
docker run --rm envdemo:1 ls -A /etc/nginx/templates
```

Only `index.html.template`. `.dockerignore` removes `.env*` from the build context, so secrets are not baked into the image.

## 6. Change the default at build time (ARG)

```bash
docker build --build-arg APP_ENV=staging -t envdemo:staging .
docker run -d --name env-build -p 13885:80 envdemo:staging
```

http://localhost:13885 -> `APP_ENV` is `staging` without any env file.

## 7. Inspect

```bash
docker exec env-prod env                       # values inside the container (includes DB_PASSWORD)
docker exec env-prod cat /usr/share/nginx/html/index.html
docker inspect env-prod --format "{{json .Config.Env}}"
```

`DB_PASSWORD` is never printed in the page, but anyone who can run `docker inspect` can read it:
do not treat env files as a vault for real secrets.

## 8. Cleanup

```bash
docker rm -f env-dev env-staging env-prod env-default env-override env-build
docker rmi envdemo:1 envdemo:staging
```
