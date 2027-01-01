from flask import Flask
import redis

app = Flask(__name__)
cache = redis.Redis(host="redis", port=6379)      # "redis" is the name of the other service

@app.route("/")
def hello():
    count = cache.incr("hits")
    return f"Hello from Compose! This page has been seen {count} times.\n"

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8080)
