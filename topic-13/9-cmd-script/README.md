# Topic 13 – Lab 9: Run a script file with CMD

Slides: https://devops-corse.pages.dev/docker/docker

Start a container with your own shell script instead of a single command,
and learn the 4 rules that make it work.

## How it works

A script in `CMD` works when it follows 4 rules:

| # | Rule | In this lab |
|---|------|-------------|
| 1 | The first line is a **shebang** that names an interpreter that exists in the image | `#!/bin/sh` (alpine has no `bash`) |
| 2 | The file is **executable** | `RUN chmod +x start.sh` |
| 3 | The file has **LF** line endings, not Windows CRLF | `.gitattributes` + `sed -i 's/\r$//'` |
| 4 | Use the **exec form** with a path to the file | `CMD ["./start.sh"]` (relative to `WORKDIR`) |

## Files

```
9-cmd-script/
├── Dockerfile              # CMD ["./start.sh"]
├── Dockerfile.entrypoint   # ENTRYPOINT ["./entrypoint.sh"] + CMD [...]
├── start.sh                # the main script (loops until stopped)
├── entrypoint.sh           # setup script, then exec "$@"
├── .gitattributes          # keep LF line endings in *.sh
└── .dockerignore
```

## Before you start

Open the terminal in the `topic-13` folder, then go into the lab folder:

```bash
cd 9-cmd-script
```

Run all commands from there. When you finish the lab, `cd ..` takes you back to `topic-13`.

## 1. Build and run

```bash
docker build -t cmdscript:1 .
docker run -d --name script1 cmdscript:1
docker logs -f script1          # Ctrl+C to stop following
```

Output:

```
=== start.sh ===
Hello, Docker
PID of this script : 1
Arguments          : <none>
working... 1
working... 2
```

`PID 1`: with the exec form, the script **is** the main process of the container.

## 2. Stop it: the script receives SIGTERM

```bash
docker stop script1
docker logs script1 | tail -n 2
```

```
working... 5
SIGTERM received, bye
```

The container stops in about 2 seconds, because `start.sh` has a `trap` for `TERM`.
A script that does not catch `TERM` while running as PID 1 ignores it, and Docker
kills it after 10 seconds.

## 3. Pass arguments and env variables

Arguments after the image name **replace** the whole `CMD`, so repeat the script:

```bash
docker run --rm -e NAME=Ali cmdscript:1 ./start.sh one two
```

```
Hello, Ali
Arguments          : one two
```

Stop it with `Ctrl+C` (the `trap` also catches `INT`). Add `-it` if `Ctrl+C` does not reach it.

## 4. Override CMD completely

```bash
docker run --rm cmdscript:1 cat start.sh     # print the script
docker run --rm cmdscript:1 ls -l            # -rwxr-xr-x ... start.sh
docker run --rm -it cmdscript:1 sh           # open a shell instead
```

`CMD` is only the **default** command.

## 5. Script as ENTRYPOINT + CMD as its arguments

`entrypoint.sh` does the setup, then runs whatever `CMD` contains:

```sh
#!/bin/sh
set -e
echo "=== entrypoint.sh: setup ==="
echo "Command to run: $*"
exec "$@"          # replace this script with the CMD -> CMD becomes PID 1
```

`Dockerfile.entrypoint` sets the script as `ENTRYPOINT` and `./start.sh from-cmd` as `CMD`,
so Docker runs `./entrypoint.sh ./start.sh from-cmd`.

```bash
docker build -f Dockerfile.entrypoint -t cmdscript:entry .
docker run --rm cmdscript:entry ./start.sh hi       # setup, then start.sh hi   (Ctrl+C to stop)
docker run --rm cmdscript:entry echo "only echo"    # setup, then echo
```

Now the run arguments replace only `CMD`; the setup in `ENTRYPOINT` always runs.
To skip it: `docker run --rm --entrypoint sh cmdscript:entry -c "echo no setup"`.

| Dockerfile | `docker run IMAGE x y` runs |
|------------|-----------------------------|
| `CMD ["./start.sh"]` | `x y` |
| `ENTRYPOINT ["./entrypoint.sh"]` + `CMD ["./start.sh"]` | `./entrypoint.sh x y` |

## 6. Common errors (try them)

**a. Not executable** – remove `chmod +x` from the Dockerfile, rebuild, run:

```
exec: "./start.sh": permission denied
```

Fix: `RUN chmod +x start.sh`, or `COPY --chmod=755 start.sh .`,
or call the interpreter yourself: `CMD ["sh", "./start.sh"]`.

> On **Windows**, Docker gives every file in the build context `-rwxr-xr-x`, so this error
> does not show up there. It appears on Linux/macOS, or in CI. Keep the `chmod` anyway.

**b. CRLF line endings** – save `start.sh` with CRLF (Windows editor), remove the `sed`, rebuild, run:

```
exec ./start.sh: no such file or directory
```

The file exists: the kernel looks for an interpreter named `/bin/sh\r`.
Fix: save as LF (VS Code: bottom right `CRLF` -> `LF`), keep `.gitattributes`, or keep the `sed`.

**c. Wrong shebang** – change line 1 to `#!/bin/bash` on alpine:

```
exec ./start.sh: no such file or directory
```

Fix: use `#!/bin/sh`, or install bash: `RUN apk add --no-cache bash`.

**d. Missing `./`** – `CMD ["start.sh"]`:

```
exec: "start.sh": executable file not found in $PATH
```

Fix: `./start.sh` or the full path `/app/start.sh`.

## 7. Exec form vs shell form

```dockerfile
CMD ["./start.sh"]     # exec form : script is PID 1, gets SIGTERM      (use this)
CMD ./start.sh         # shell form: runs /bin/sh -c "./start.sh"
```

With the shell form, `/bin/sh` may stay as PID 1 and not forward `SIGTERM`
to your script: `docker stop` then waits 10 seconds and kills it.
Check what the image will run:

```bash
docker inspect cmdscript:1     --format "{{json .Config.Entrypoint}} {{json .Config.Cmd}}"
docker inspect cmdscript:entry --format "{{json .Config.Entrypoint}} {{json .Config.Cmd}}"
```

## 8. Cleanup

```bash
docker rm -f script1
docker rmi cmdscript:1 cmdscript:entry
```
