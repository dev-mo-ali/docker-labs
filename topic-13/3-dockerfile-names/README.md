# Topic 13 – Lab 3: Dockerfile names

Slides: https://devops-corse.pages.dev/docker/docker#112

The Dockerfile does not have to be called `Dockerfile`. Use `-f` to choose
which instruction file to build from.

```bash
docker build -f <Dockerfile-path> -t <image-name> <context-path>
```

| Argument      | Responsibility                                   |
| ------------- | ------------------------------------------------ |
| `-f`          | Where the build instructions are, and their name |
| `-t`          | Name of the resulting image                      |
| Last argument | Which files are available to `COPY`              |

## Files

```
3-dockerfile-names/
└── web-app/                    # build context
    ├── Dockerfile.dev
    ├── Dockerfile.prod
    ├── dev.html
    └── prod.html
```

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 3-dockerfile-names
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build with custom Dockerfile names

```bash
docker build -f web-app/Dockerfile.dev  -t names-app:dev  ./web-app
docker build -f web-app/Dockerfile.prod -t names-app:prod ./web-app
```

Same context (`./web-app`), different instruction file.

## 2. Run both

```bash
docker run -d --name names-dev  -p 13380:80 names-app:dev
docker run -d --name names-prod -p 13381:80 names-app:prod
```

- http://localhost:13380 -> blue "DEV image"
- http://localhost:13381 -> green "PROD image"

## 3. Cleanup

```bash
docker rm -f names-dev names-prod
docker rmi names-app:dev names-app:prod
```
