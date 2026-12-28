#!/bin/sh
# Script used as ENTRYPOINT: do the setup, then run the CMD.
set -e

echo "=== entrypoint.sh: setup ==="
echo "Preparing for ${NAME:-World}..."
echo "Command to run: $*"

# exec replaces this script with the CMD, so the CMD becomes PID 1
# and receives the signals from docker stop.
exec "$@"
