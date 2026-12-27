from flask import Flask, jsonify, request
import mysql.connector
import redis
import os
import time

app = Flask(__name__)

cache = redis.Redis(
    host=os.environ.get("REDIS_HOST", "redis"),
    port=int(os.environ.get("REDIS_PORT", "6379")),
    decode_responses=True,
    socket_connect_timeout=2,
    socket_timeout=2,
)


def get_db():
    # MySQL can briefly become unavailable after the container reports healthy.
    # Retry connection establishment so a request can recover from that window.
    for attempt in range(5):
        try:
            return mysql.connector.connect(
                host=os.environ["DB_HOST"],
                user=os.environ["DB_USER"],
                password=os.environ["DB_PASSWORD"],
                database=os.environ["DB_NAME"]
            )
        except mysql.connector.Error:
            if attempt == 4:
                raise
            time.sleep(2)


@app.get("/api/tasks")
def get_tasks():
    db = get_db()
    cursor = db.cursor(dictionary=True)

    cursor.execute("SELECT * FROM tasks ORDER BY id")
    tasks = cursor.fetchall()

    cursor.close()
    db.close()

    return jsonify(tasks)


@app.post("/api/tasks")
def add_task():
    data = request.get_json(silent=True)
    title = data.get("title") if isinstance(data, dict) else None

    if not isinstance(title, str):
        return jsonify({"error": "Invalid title"}), 400

    title = title.strip()

    if not title or len(title) > 255:
        return jsonify({"error": "Invalid title"}), 400

    db = get_db()
    cursor = db.cursor()

    cursor.execute(
        "INSERT INTO tasks (title) VALUES (%s)",
        (title,)
    )

    db.commit()
    cursor.close()
    db.close()

    return jsonify({"message": "Task added"}), 201


@app.delete("/api/tasks/<int:task_id>")
def delete_task(task_id):
    db = get_db()
    cursor = db.cursor()

    cursor.execute(
        "DELETE FROM tasks WHERE id = %s",
        (task_id,)
    )

    db.commit()
    cursor.close()
    db.close()

    return jsonify({"message": "Task deleted"})


@app.post("/api/visits")
def count_visit():
    # Each page load increments a counter stored in Redis.
    # If Redis is down, report it without breaking the task API.
    try:
        visits = cache.incr("visits")
    except redis.RedisError:
        return jsonify({"error": "Redis unavailable"}), 503

    return jsonify({"visits": visits})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
