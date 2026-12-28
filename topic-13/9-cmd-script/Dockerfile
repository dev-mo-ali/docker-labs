FROM alpine:3.20

WORKDIR /app
COPY start.sh .

# 1. Remove Windows line endings (CRLF) in case the file was saved on Windows
# 2. Make the script executable
RUN sed -i 's/\r$//' start.sh && chmod +x start.sh

ENV NAME=Docker

# Exec form: the script runs directly as PID 1 (no /bin/sh -c in front of it)
CMD ["./start.sh"]
