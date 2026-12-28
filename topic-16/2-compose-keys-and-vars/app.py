import os
from flask import Flask
import redis

app = Flask(__name__)
cache = redis.Redis(host="redis", port=6379)

@app.route("/")
def hello():
    count = cache.incr("hits")
    return (f"Hello from Compose! Seen {count} times. "
            f"version={os.getenv('APP_VERSION')} mode={os.getenv('APP_MODE')} log={os.getenv('LOG_LEVEL')}\n")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
