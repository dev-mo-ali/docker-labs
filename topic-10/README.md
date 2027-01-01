# Topic 10 – Bind Mount Demo with Nginx

Slides: https://devops-corse.pages.dev/docker/docker#93

A bind mount maps a **host folder** into the container. The container serves
the host's files directly, so edits on the host show up on refresh with no
rebuild and no restart.

## Files

| File | What it is |
|---|---|
| `html/index.html` | the page being served |

## Before you start

Open the terminal in the `topic-10` folder and run all commands from there.

## 1. Run Nginx with a bind mount

PowerShell:

```powershell
docker run -d --name nginx-bind -p 10080:80 -v "${PWD}/html:/usr/share/nginx/html:ro" nginx
```

Bash / Git Bash:

```bash
docker run -d --name nginx-bind -p 10080:80 -v "$(pwd)/html:/usr/share/nginx/html:ro" nginx
```

- `-v host_path:container_path` = bind mount
- `:ro` = read-only inside the container (the host stays the source of truth)

Open http://localhost:10080 – you see **Version 1**.

## 2. Prove immediate updates

1. Edit `html/index.html` on the host: change the `<h1>` to `Version 2: Updated live!`
2. Save the file.
3. Refresh the browser (F5) – the change appears instantly. The container was not touched.

Or change it from the terminal:

```powershell
(Get-Content html/index.html) -replace 'Version 1','Version 2' | Set-Content html/index.html
```

```bash
sed -i 's/Version 1/Version 2/' html/index.html
```

## 3. Verify the container sees the same file

```bash
docker exec nginx-bind cat /usr/share/nginx/html/index.html
docker inspect nginx-bind --format "{{json .Mounts}}"
```

The `Type` is `bind` and `Source` is your host folder.

## 4. Contrast: no bind mount (baked-in default page)

```bash
docker run -d --name nginx-nobind -p 10081:80 nginx
```

Open http://localhost:10081 – the default "Welcome to nginx!" page. Your host
edits have no effect here. To change it you would have to `docker cp` or
rebuild an image.

## 5. Cleanup

```bash
docker rm -f nginx-bind nginx-nobind
git checkout -- html/index.html    # put back "Version 1" for the next run
```
