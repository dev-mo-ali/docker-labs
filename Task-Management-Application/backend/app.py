from flask import Flask, jsonify, request
import mysql.connector
import os

app = Flask(__name__)


def get_db():
    return mysql.connector.connect(
        host=os.environ["DB_HOST"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_NAME"]
    )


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
    title = (request.json or {}).get("title", "").strip()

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


app.run(host="0.0.0.0", port=5000)