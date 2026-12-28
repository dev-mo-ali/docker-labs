#!/bin/sh
# Script started by CMD ["./start.sh"]
# Prints its arguments, then works until the container is stopped.

echo "=== start.sh ==="
echo "Hello, ${NAME:-World}"
echo "PID of this script : $$"
echo "Arguments          : ${*:-<none>}"

# docker stop sends SIGTERM to PID 1. Catch it and exit cleanly.
trap 'echo "SIGTERM received, bye"; exit 0' TERM INT

i=1
while true; do
  echo "working... $i"
  i=$((i + 1))
  sleep 2
done
