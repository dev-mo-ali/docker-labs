import os

from flask import Flask, Response, jsonify, request
from openai import OpenAI, OpenAIError

MODEL_HOST = os.environ["MODEL_HOST"]
MODEL = os.environ["LLM_MODEL_NAME"]
SYSTEM = {"role": "system", "content": "You are a helpful assistant. Keep your answers short."}

# The normal OpenAI library. Only the base URL changes: it points to Docker Model Runner.
# The library insists on a key, but Model Runner does not check it.
client = OpenAI(base_url=MODEL_HOST, api_key="not-needed")
app = Flask(__name__)


@app.get("/api/info")
def info():
    return jsonify(model=MODEL, host=MODEL_HOST)


@app.post("/api/chat")
def chat():
    # The model remembers nothing: the browser sends the whole conversation every time.
    messages = [SYSTEM] + request.get_json()["messages"]
    try:
        stream = client.chat.completions.create(
            model=MODEL, messages=messages, temperature=0.7, max_tokens=400, stream=True
        )
    except OpenAIError as error:
        return Response(f"Model Runner error: {error}", status=502, mimetype="text/plain")

    def words():
        for chunk in stream:
            if chunk.choices and chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    return Response(words(), mimetype="text/plain")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
