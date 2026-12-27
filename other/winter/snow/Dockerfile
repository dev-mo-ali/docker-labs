FROM nginx

ARG YEAR=2026

WORKDIR /usr/share/nginx/html/

COPY index.html .
COPY images/ ./images/

# OR can use exec form (JSON array) - one COPY per destination:
# COPY ["index.html", "/usr/share/nginx/html/"]
# COPY ["images/", "/usr/share/nginx/html/images/"]

EXPOSE 80

# Runtime variable, available inside the running container
ENV YEAR=${YEAR}

# Shell used by the shell form of RUN / CMD / ENTRYPOINT below
SHELL ["/bin/bash", "-c"]

USER root


LABEL maintainer="MOH" \
    app="snow" \
    version="1.0"

# Echo Build snow
RUN echo "Build snow ${YEAR}"
