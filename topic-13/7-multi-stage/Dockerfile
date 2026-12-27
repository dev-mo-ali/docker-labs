# Stage 1 (build): Node.js builds the Vue app into static files in /app/dist.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2 (prod): Nginx serves only the built files. No Node.js, no node_modules.
FROM nginx:alpine AS prod
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
