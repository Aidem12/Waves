"""What was playing, kept between sessions: the queue (track ids), the position and the player options."""
import json
import os
import re
import tempfile
from pathlib import Path

MAX_QUEUE = 5000
REPEATS = ("off", "all", "one")
TRACK_ID = re.compile(r"^[0-9a-f]{16}$")


def default():
    return {"queue": [], "original": [], "index": -1, "position": 0.0, "shuffle": False, "repeat": "off",
            "volume": 1.0}


def ids(value):
    if not isinstance(value, list):
        return []
    return [item for item in value[:MAX_QUEUE] if isinstance(item, str) and TRACK_ID.match(item)]


def number(value, low, high, fallback):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value:
        return fallback
    return min(high, max(low, float(value)))


def clean(data):
    """A valid state from anything (unknown or wrong values fall back to the defaults)."""
    state = default()
    if not isinstance(data, dict):
        return state
    state["queue"] = ids(data.get("queue"))
    state["original"] = ids(data.get("original")) or list(state["queue"])
    index = data.get("index")
    if isinstance(index, int) and not isinstance(index, bool) and 0 <= index < len(state["queue"]):
        state["index"] = index
    elif state["queue"]:
        state["index"] = 0
    state["position"] = number(data.get("position"), 0, 24 * 3600, 0.0)
    state["shuffle"] = data.get("shuffle") is True
    state["repeat"] = data.get("repeat") if data.get("repeat") in REPEATS else "off"
    state["volume"] = number(data.get("volume"), 0, 1, 1.0)
    return state


def load(path):
    try:
        return clean(json.loads(Path(path).read_text(encoding="utf8")))
    except (OSError, ValueError):
        return default()


def save(path, state):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False, encoding="utf8") as file:
        json.dump(state, file)
        temporary = file.name
    try:
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


# Options: online lyrics on or off, and the lyrics timing correction of each song (seconds, + = later).
MAX_OFFSETS = 5000
MAX_OFFSET = 30.0


def default_options():
    return {"online_lyrics": True, "offsets": {}}


def clean_options(data):
    options = default_options()
    if not isinstance(data, dict):
        return options
    if isinstance(data.get("online_lyrics"), bool):
        options["online_lyrics"] = data["online_lyrics"]
    offsets = data.get("offsets")
    if isinstance(offsets, dict):
        for key, value in list(offsets.items())[-MAX_OFFSETS:]:
            if isinstance(key, str) and TRACK_ID.match(key) and number(value, -MAX_OFFSET, MAX_OFFSET, None):
                options["offsets"][key] = round(number(value, -MAX_OFFSET, MAX_OFFSET, 0.0), 2)
    return options


def load_options(path):
    try:
        return clean_options(json.loads(Path(path).read_text(encoding="utf8")))
    except (OSError, ValueError):
        return default_options()
