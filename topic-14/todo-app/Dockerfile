FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /usr/src/app

# dependencies first: this layer stays cached while only server.js changes
COPY package.json ./
RUN npm install --omit=dev

COPY server.js ./

# don't run as root
USER node
EXPOSE 3000
CMD ["node", "server.js"]
