FROM python:3.13-alpine
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION
ENV APP_MODE=production LOG_LEVEL=info
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
EXPOSE 8080
CMD ["python", "app.py"]
