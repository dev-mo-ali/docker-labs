# Topic 13 – Lab 1: Build the class site with a Dockerfile

Slides: https://devops-corse.pages.dev/docker/docker#109

Build an Nginx image with the class page inside it, run it, and see that the page
is baked into the image (unlike a bind mount).

## Files

| File | What it is |
|---|---|
| `Dockerfile` | copies `index.html` into an `nginx:alpine` image |
| `index.html` | the class page |

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 1-class-site
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build the image

```bash
docker build -t class-site:v1 .
```

## 2. Run it

```bash
docker run -d --name class-site -p 13180:80 class-site:v1
```

Open http://localhost:13180: it shows "Welcome to the Class Site v1".

## 3. Inspect the image and its layers

```bash
docker images class-site
docker history class-site:v1
```

## 4. Show that the page is baked in (unlike a bind mount)

Edit `index.html` (change `v1` to `v2`) and refresh: nothing changes.
Rebuild and replace the container to see the update:

```bash
docker build -t class-site:v2 .
docker rm -f class-site
docker run -d --name class-site -p 13180:80 class-site:v2
```

## 5. Cleanup

```bash
docker rm -f class-site
docker rmi class-site:v1 class-site:v2
```
