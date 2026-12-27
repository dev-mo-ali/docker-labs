# ARG before FROM: can be used inside FROM
ARG NODE_TAG=22-alpine

# FROM: base image (Node.js on Alpine; it ships a non-root user called "node")
FROM node:${NODE_TAG}

# ARG after FROM: build-time variable, not present in the running container
ARG BUILT_BY="STUDENT"

# LABEL: image metadata
LABEL version="1.0"
LABEL maintainer="Mohammad"
LABEL description="Node.js Application"

# ENV: variables kept in the image and in the running container

# ENV 1: shown in the page and echoed in `docker logs`; override with `docker run -e APP_ENV=...`
ENV APP_ENV=demo

# ENV 1b: the application name; shown in the page title/heading and in `docker logs`
ENV APP_NAME=DemoName

# ENV 2: the port the Express app listens on (read by server.js)
ENV PORT=8080

# ENV 3: tells Node.js and npm to run in production mode
ENV NODE_ENV=production

# USER (1): root, to install packages and prepare folders
USER root

# RUN + ARG: echo the build argument; the output appears in the `docker build` log
RUN echo "Image built by: ${BUILT_BY} (build user: $(whoami))"

# WORKDIR: sets the directory for the following instructions
WORKDIR /usr/src/app

# COPY: copy files from the build context (package.json first, to use the build cache)
COPY package.json ./

# RUN: executes at BUILD time; installs the npm packages
RUN npm install --omit=dev

# COPY: the application code and the page
COPY server.js ./
COPY public/index.html ./public/index.html

# ADD: like COPY, but unpacks a local tar archive (adds style.css to public/)
ADD assets.tar.gz ./public/

# RUN + ARG: inject the build argument into the page at BUILD time.
# The value is baked into index.html; changing it needs a rebuild.
# (APP_ENV is different: server.js fills it at RUN time from the ENV variable.)
RUN sed -i "s/__BUILT_BY__/${BUILT_BY}/g" public/index.html

# VOLUME: mount point for persistent data
VOLUME ["/data"]

# EXPOSE: documents the port (does not publish it)
EXPOSE 8080

# USER (2): switch to the non-root "node" user for runtime
USER node

# HEALTHCHECK: how Docker tests the container is healthy
# If the check fails 3 times in a row (--retries=3), the status changes from
# "healthy" to "unhealthy" in `docker ps`. Docker does NOT restart or stop the
# container by itself: the app keeps running. Only an orchestrator (Swarm,
# Kubernetes) or a tool can act on "unhealthy", e.g. restart or replace it.
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget -qO- http://localhost:8080/ >/dev/null || exit 1

# ENTRYPOINT: the fixed part of the start command. It always runs, even if you
# pass your own command to `docker run`. Here it echoes the ENV variable and the
# user (shows in `docker logs`), then starts CMD.
#   - "--" fills $0, so the CMD words become "$@"
#   - `exec` replaces the shell with the app, so the app is PID 1 and receives
#     the stop signal (docker stop) directly
# Exec form (JSON list) is used, not shell form, for the same reason.
ENTRYPOINT ["/bin/sh", "-c", "echo \"$APP_NAME started with APP_ENV=$APP_ENV as user $(whoami)\" && exec \"$@\"", "--"]

# CMD: the default, replaceable part. It is passed to ENTRYPOINT as arguments.
#   docker run all-instructions:1                  -> node server.js      (default)
#   docker run all-instructions:1 node -v          -> node -v             (CMD replaced)
#   docker run --entrypoint sh all-instructions:1  -> ENTRYPOINT replaced (no echo)
# Rule of thumb: ENTRYPOINT = what the container IS, CMD = what it does by default.
CMD ["node", "server.js"]
