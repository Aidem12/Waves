"""Song lyrics: an .lrc file next to the song (same name) or the lyrics stored in its tags.
Synced lyrics ([mm:ss.xx] lines) come with their times; plain text comes line by line."""
import re

MAX_LINES = 2000
TIME = re.compile(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]")
WORD_TIME = re.compile(r"<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>")
OFFSET = re.compile(r"^\[offset:\s*([+-]?\d+)\s*\]$", re.IGNORECASE)
META = re.compile(r"^\[[a-z#]+:.*\]$", re.IGNORECASE)


def parse(text):
    """{"synced": bool, "lines": [{"time": seconds | None, "text": str}]}."""
    offset = 0.0
    timed, plain = [], []
    for raw in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        line = raw.strip()
        match = OFFSET.match(line)
        if match:
            # A positive offset shows the lyrics earlier.
            offset = int(match.group(1)) / 1000
            continue
        stamps, position = [], 0
        while True:
            match = TIME.match(line, position)
            if not match:
                break
            fraction = match.group(3) or "0"
            stamps.append(int(match.group(1)) * 60 + int(match.group(2)) + int(fraction) / 10 ** len(fraction))
            position = match.end()
        if stamps:
            words = WORD_TIME.sub("", line[position:]).strip()
            timed.extend((stamp, words) for stamp in stamps)
        elif not META.match(line):
            plain.append(line)
    if timed:
        timed.sort(key=lambda item: item[0])
        lines = [{"time": round(max(0.0, stamp - offset), 2), "text": words} for stamp, words in timed]
        return {"synced": True, "lines": lines[:MAX_LINES]}
    while plain and not plain[0]:
        plain.pop(0)
    while plain and not plain[-1]:
        plain.pop()
    return {"synced": False, "lines": [{"time": None, "text": line} for line in plain[:MAX_LINES]]}


def decode(data):
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("latin-1")
