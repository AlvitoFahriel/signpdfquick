from flask import Flask, render_template, jsonify
import json
import os
import threading

app = Flask(__name__)

STATS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stats.json")
_lock = threading.Lock()

DEFAULTS = {"users": 215784, "pdfs": 48523, "signatures": 93471}


def _read_stats():
    if os.path.exists(STATS_FILE):
        with open(STATS_FILE, "r") as f:
            return json.load(f)
    _write_stats(DEFAULTS)
    return dict(DEFAULTS)


def _write_stats(data):
    with open(STATS_FILE, "w") as f:
        json.dump(data, f)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/stats", methods=["GET"])
def get_stats():
    with _lock:
        return jsonify(_read_stats())


@app.route("/stats/user", methods=["POST"])
def inc_user():
    with _lock:
        s = _read_stats()
        s["users"] = s.get("users", 0) + 1
        _write_stats(s)
        return jsonify(s)


@app.route("/stats/pdf", methods=["POST"])
def inc_pdf():
    with _lock:
        s = _read_stats()
        s["pdfs"] = s.get("pdfs", 0) + 1
        _write_stats(s)
        return jsonify(s)


@app.route("/stats/signature", methods=["POST"])
def inc_sig():
    with _lock:
        s = _read_stats()
        s["signatures"] = s.get("signatures", 0) + 1
        _write_stats(s)
        return jsonify(s)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
