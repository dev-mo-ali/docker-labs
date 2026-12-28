# To-do list app v2: our own web image
# 1. Official base image WITH a version tag (never "latest")
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /usr/src/app

# 2. Dependencies BEFORE the source: this layer stays cached when only server.js changes
#    (npm install, not npm ci: there is no package-lock.json)
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force

# 3. Now the source
COPY server.js ./

# 4. Non-root user (the "node" user ships with the official image)
USER node

EXPOSE 3000

# 5. Exec form: node is PID 1 and receives SIGTERM from docker stop
CMD ["node", "server.js"]

# NOTE: no DB_PASSWORD here. DB settings are passed at run time with -e.
