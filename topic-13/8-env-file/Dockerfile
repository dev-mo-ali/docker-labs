FROM nginx:alpine

# Default values baked into the image (used when no env file is given)
ARG APP_ENV=development
ENV APP_ENV=$APP_ENV \
    APP_NAME=EnvDemo \
    LOG_LEVEL=info \
    API_URL=http://localhost:3000

# The official nginx image runs envsubst on every file in /etc/nginx/templates at
# container start. By default the result goes to /etc/nginx/conf.d; send it to the
# web root instead, so ${VARIABLES} in the template are replaced in index.html.
ENV NGINX_ENVSUBST_OUTPUT_DIR=/usr/share/nginx/html
COPY index.html.template /etc/nginx/templates/index.html.template

EXPOSE 80
