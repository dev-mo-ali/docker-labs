import socket

from flask import Flask
import redis

app = Flask(__name__)
cache = redis.Redis(host="redis", port=6379)      # "redis" is the name of the other service
replica = socket.gethostname()                    # the container ID: different in every replica

@app.route("/")
def hello():
    count = cache.incr("hits")
    return f"Hello from replica {replica}! This page has been seen {count} times.\n"

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
