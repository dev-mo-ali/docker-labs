https://devops-corse.pages.dev/docker/docker#109

# Topic 13 – Dockerfile: build the class site

Files: `Dockerfile` and `1-class-site/index.html`. Run commands from the `topic-13` folder.

## Dockerfile

```dockerfile
FROM nginx:alpine
COPY 1-class-site/ /usr/share/nginx/html/
EXPOSE 80
```

## Demo

```bash
# 1. Build the image
docker build -t class-site:v1 .

# 2. Run it
docker run -d --name class-site -p 8080:80 class-site:v1

# 3. Open http://localhost:8080  -> "Welcome to the Class Site v1"

# 4. Inspect the image and its layers
docker images class-site
docker history class-site:v1
```

## Show that the page is baked in (unlike a bind mount)

Edit `1-class-site/index.html` (change `v1` to `v2`) and refresh: nothing changes.
Rebuild and replace the container to see the update:

```bash
docker build -t class-site:v2 .
docker rm -f class-site
docker run -d --name class-site -p 8080:80 class-site:v2
```

## Cleanup

```bash
docker rm -f class-site
docker rmi class-site:v1 class-site:v2
```
