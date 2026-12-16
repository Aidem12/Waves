"""The few tags Waves shows (title, artist, album, track, disc, year, lyrics, cover) and the length,
read from MP3, AAC, FLAC, Ogg (Vorbis, Opus), MP4/M4A and WAV files with the standard library only.

Damaged or unusual files never raise: whatever could be read is returned."""
import base64
import os
import struct

MAX_TAG = 16 * 1024 * 1024
MAX_BOX = 64 * 1024 * 1024
MAX_TEXT = 300
MAX_LYRICS = 200_000

FIELDS = ("title", "artist", "albumartist", "album", "track", "disc", "year", "lyrics")


def empty():
    return {"title": None, "artist": None, "albumartist": None, "album": None, "track": None, "disc": None,
            "year": None, "lyrics": None, "picture": False, "duration": None}


def image_type(data):
    """MIME type of an image by its first bytes; None for anything that is not a picture."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    return None


def number(value):
    """'3', '3/12' or ' 03 ' -> 3."""
    if value is None:
        return None
    if isinstance(value, int):
        return value if 0 < value < 10000 else None
    head = str(value).strip().split("/")[0].strip()
    return int(head) if head.isdigit() and 0 < int(head) < 10000 else None


def year(value):
    text = str(value or "").strip()
    return text[:4] if len(text) >= 4 and text[:4].isdigit() else None


class Reader:
    def __init__(self, want_picture):
        self.info = empty()
        self.want_picture = want_picture
        self.picture = None          # (picture type, bytes)

    def set(self, field, value):
        if value is None or self.info.get(field) not in (None, ""):
            return
        if isinstance(value, str):
            value = value.replace("\x00", "").strip()
            limit = MAX_LYRICS if field == "lyrics" else MAX_TEXT
            value = value[:limit]
            if not value:
                return
        if field in ("track", "disc"):
            value = number(value)
        elif field == "year":
            value = year(value)
        if value is not None:
            self.info[field] = value

    def add_picture(self, kind, data):
        """Keep one picture, the front cover (type 3) when there is one."""
        if not data or image_type(data) is None:
            return
        self.info["picture"] = True
        if not self.want_picture:
            return
        if self.picture is None or (kind == 3 and self.picture[0] != 3):
            self.picture = (kind, bytes(data))

    def result(self):
        info = dict(self.info)
        if self.want_picture:
            data = self.picture[1] if self.picture else None
            info["picture_data"] = (image_type(data), data) if data else None
        return info


# ID3v2 (MP3, AAC, WAV "id3 " chunk) and ID3v1.

ID3_TEXT = {
    "TIT2": "title", "TT2": "title", "TPE1": "artist", "TP1": "artist", "TPE2": "albumartist", "TP2": "albumartist",
    "TALB": "album", "TAL": "album", "TRCK": "track", "TRK": "track", "TPOS": "disc", "TPA": "disc",
    "TDRC": "year", "TYER": "year", "TYE": "year", "TDOR": "year", "TORY": "year",
}


def syncsafe(data):
    return (data[0] & 0x7F) << 21 | (data[1] & 0x7F) << 14 | (data[2] & 0x7F) << 7 | (data[3] & 0x7F)


def unsync(data):
    return data.replace(b"\xff\x00", b"\xff")


def decode(encoding, data):
    if encoding == 0:
        text = data.decode("latin-1")
    elif encoding == 1:
        text = data.decode("utf-16", errors="replace") if len(data) >= 2 else ""
    elif encoding == 2:
        text = data.decode("utf-16-be", errors="replace")
    elif encoding == 3:
        text = data.decode("utf-8", errors="replace")
    else:
        return ""
    return text.replace("﻿", "")


def split_terminated(data, encoding):
    """Split at the end of a zero-terminated string in the given ID3 encoding."""
    if encoding in (1, 2):
        for index in range(0, len(data) - 1, 2):
            if data[index] == 0 and data[index + 1] == 0:
                return data[:index], data[index + 2:]
        return data, b""
    index = data.find(b"\x00")
    return (data, b"") if index < 0 else (data[:index], data[index + 1:])


def id3_frame(reader, frame, body):
    if not body:
        return
    if frame in ID3_TEXT:
        values = [part.strip() for part in decode(body[0], body[1:]).split("\x00") if part.strip()]
        if values:
            reader.set(ID3_TEXT[frame], ", ".join(values) if frame in ("TPE1", "TP1") else values[0])
    elif frame in ("USLT", "ULT"):
        encoding = body[0]
        _, text = split_terminated(body[4:], encoding)
        reader.set("lyrics", decode(encoding, text))
    elif frame == "APIC":
        encoding = body[0]
        _, rest = split_terminated(body[1:], 0)
        if rest:
            _, data = split_terminated(rest[1:], encoding)
            reader.add_picture(rest[0], data)
    elif frame == "PIC" and len(body) > 5:
        encoding = body[0]
        _, data = split_terminated(body[5:], encoding)
        reader.add_picture(body[4], data)


def parse_id3v2(reader, tag):
    """Parse a whole ID3v2 tag (header included)."""
    if len(tag) < 10 or tag[:3] != b"ID3":
        return
    major, flags = tag[3], tag[5]
    if major not in (2, 3, 4):
        return
    data = tag[10:10 + syncsafe(tag[6:10])]
    if major < 4 and flags & 0x80:
        data = unsync(data)
    position = 0
    if flags & 0x40 and major >= 3 and len(data) >= 4:
        position = struct.unpack(">I", data[:4])[0] + 4 if major == 3 else syncsafe(data[:4])
    while position < len(data):
        if major == 2:
            if position + 6 > len(data):
                break
            frame = data[position:position + 3]
            size = int.from_bytes(data[position + 3:position + 6], "big")
            frame_flags = 0
            position += 6
        else:
            if position + 10 > len(data):
                break
            frame = data[position:position + 4]
            raw = data[position + 4:position + 8]
            size = syncsafe(raw) if major == 4 else struct.unpack(">I", raw)[0]
            frame_flags = struct.unpack(">H", data[position + 8:position + 10])[0]
            position += 10
        if not frame or frame[0] == 0 or not frame.isalnum():
            break                                     # padding
        body = data[position:position + size]
        position += size
        if major == 4:
            if frame_flags & 0x0040:
                body = body[1:]                       # group id
            if frame_flags & 0x000C:
                continue                              # compressed or encrypted
            if frame_flags & 0x0002:
                body = unsync(body)
            if frame_flags & 0x0001:
                body = body[4:]                       # data length indicator
        elif major == 3:
            if frame_flags & 0x00C0:
                continue
            if frame_flags & 0x0020:
                body = body[1:]
        try:
            id3_frame(reader, frame.decode("latin-1"), body)
        except (IndexError, ValueError, struct.error):
            continue


def read_id3v2(reader, file):
    """Read an ID3v2 tag at the current position; return where the audio starts."""
    start = file.tell()
    header = file.read(10)
    if len(header) < 10 or header[:3] != b"ID3":
        file.seek(start)
        return start
    size = syncsafe(header[6:10])
    end = start + 10 + size + (10 if header[5] & 0x10 else 0)
    if size <= MAX_TAG:
        parse_id3v2(reader, header + file.read(size))
    file.seek(end)
    return end


def read_id3v1(reader, file, size):
    if size < 128:
        return 0
    file.seek(size - 128)
    data = file.read(128)
    if data[:3] != b"TAG":
        return 0

    def text(start, length):
        return data[start:start + length].split(b"\x00")[0].decode("latin-1").strip()

    reader.set("title", text(3, 30))
    reader.set("artist", text(33, 30))
    reader.set("album", text(63, 30))
    reader.set("year", text(93, 4))
    if data[125] == 0 and data[126]:
        reader.set("track", data[126])
    return 128


# MPEG audio length.

BITRATES = {
    (1, 1): (0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448),
    (1, 2): (0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384),
    (1, 3): (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320),
    (2, 1): (0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256),
    (2, 2): (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
    (2, 3): (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160),
}
RATES = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}


def mpeg_header(data, position):
    """(bitrate in kbps, sample rate, samples per frame, frame length, mono, MPEG-1) or None."""
    if position + 4 > len(data) or data[position] != 0xFF or data[position + 1] & 0xE0 != 0xE0:
        return None
    version = (data[position + 1] >> 3) & 3
    layer = 4 - ((data[position + 1] >> 1) & 3)
    bitrate_index = data[position + 2] >> 4
    rate_index = (data[position + 2] >> 2) & 3
    if version == 1 or layer == 4 or bitrate_index in (0, 15) or rate_index == 3:
        return None
    mpeg1 = version == 3
    bitrate = BITRATES[(1 if mpeg1 else 2, layer)][bitrate_index]
    rate = RATES[version][rate_index]
    padding = (data[position + 2] >> 1) & 1
    mono = (data[position + 3] >> 6) == 3
    if layer == 1:
        samples, length = 384, (12 * bitrate * 1000 // rate + padding) * 4
    else:
        samples = 1152 if (layer == 2 or mpeg1) else 576
        length = samples // 8 * bitrate * 1000 // rate + padding
    return bitrate, rate, samples, length, mono, mpeg1


def mp3_duration(file, start, size, tail):
    file.seek(start)
    data = file.read(64 * 1024)
    for position in range(0, max(0, len(data) - 4)):
        header = mpeg_header(data, position)
        if not header:
            continue
        bitrate, rate, samples, length, mono, mpeg1 = header
        following = position + length
        if following + 4 <= len(data) and not mpeg_header(data, following):
            continue                                   # a false sync inside other data
        side = (17 if mono else 32) if mpeg1 else (9 if mono else 17)
        xing = position + 4 + side
        if data[xing:xing + 4] in (b"Xing", b"Info"):
            flags = struct.unpack(">I", data[xing + 4:xing + 8])[0]
            if flags & 1:
                frames = struct.unpack(">I", data[xing + 8:xing + 12])[0]
                return frames * samples / rate if frames else None
        vbri = position + 36
        if data[vbri:vbri + 4] == b"VBRI":
            frames = struct.unpack(">I", data[vbri + 14:vbri + 18])[0]
            return frames * samples / rate if frames else None
        audio = size - (start + position) - tail
        return audio * 8 / (bitrate * 1000) if audio > 0 else None
    return None


def read_mp3(reader, file, size, mpeg=True):
    start = read_id3v2(reader, file)
    tail = read_id3v1(reader, file, size)
    if mpeg:
        reader.info["duration"] = mp3_duration(file, start, size, tail)


# FLAC and Vorbis comments (also used by Ogg).

VORBIS = {
    "TITLE": "title", "ARTIST": "artist", "ALBUMARTIST": "albumartist", "ALBUM ARTIST": "albumartist",
    "ALBUM": "album", "TRACKNUMBER": "track", "DISCNUMBER": "disc", "DATE": "year", "YEAR": "year",
    "LYRICS": "lyrics", "UNSYNCEDLYRICS": "lyrics",
}


def flac_picture(data):
    """(picture type, image bytes) from a FLAC PICTURE block."""
    kind, length = struct.unpack(">II", data[:8])
    position = 8 + length
    length = struct.unpack(">I", data[position:position + 4])[0]
    position += 4 + length + 16
    length = struct.unpack(">I", data[position:position + 4])[0]
    return kind, data[position + 4:position + 4 + length]


def vorbis_comments(reader, data):
    vendor = struct.unpack("<I", data[:4])[0]
    position = 4 + vendor
    count = struct.unpack("<I", data[position:position + 4])[0]
    position += 4
    artists = []
    for _ in range(min(count, 10_000)):
        if position + 4 > len(data):
            break
        length = struct.unpack("<I", data[position:position + 4])[0]
        entry = data[position + 4:position + 4 + length]
        position += 4 + length
        key, separator, value = entry.partition(b"=")
        if not separator:
            continue
        key = key.decode("ascii", errors="replace").upper()
        if key == "METADATA_BLOCK_PICTURE":
            try:
                reader.add_picture(*flac_picture(base64.b64decode(value, validate=False)))
            except (ValueError, struct.error):
                pass
        elif key == "COVERART":
            try:
                reader.add_picture(3, base64.b64decode(value, validate=False))
            except ValueError:
                pass
        elif key == "ARTIST":
            artists.append(value.decode("utf-8", errors="replace").strip())
        elif key in VORBIS:
            reader.set(VORBIS[key], value.decode("utf-8", errors="replace"))
    artists = [artist for artist in artists if artist]
    if artists:
        reader.set("artist", ", ".join(artists))


def read_flac(reader, file):
    read_id3v2(reader, file)
    if file.read(4) != b"fLaC":
        return
    while True:
        header = file.read(4)
        if len(header) < 4:
            return
        last, kind, length = header[0] & 0x80, header[0] & 0x7F, int.from_bytes(header[1:4], "big")
        if kind == 0 and length >= 18:
            data = file.read(length)
            value = int.from_bytes(data[10:18], "big")
            rate, total = value >> 44, value & ((1 << 36) - 1)
            if rate and total:
                reader.info["duration"] = total / rate
        elif kind == 4 and length <= MAX_TAG:
            vorbis_comments(reader, file.read(length))
        elif kind == 6 and length <= MAX_TAG and (reader.want_picture or not reader.info["picture"]):
            reader.add_picture(*flac_picture(file.read(length)))
        else:
            file.seek(length, os.SEEK_CUR)
        if last:
            return


def ogg_packets(file, wanted):
    """The first packets of the first logical stream (page CRCs are not checked)."""
    packets, current = [], bytearray()
    while len(packets) < wanted:
        header = file.read(27)
        if len(header) < 27 or header[:4] != b"OggS":
            break
        lacing = file.read(header[26])
        body = file.read(sum(lacing))
        position = 0
        for lace in lacing:
            current += body[position:position + lace]
            position += lace
            if len(current) > MAX_TAG:
                return packets
            if lace < 255:
                packets.append(bytes(current))
                current = bytearray()
                if len(packets) >= wanted:
                    break
    return packets


def last_granule(file, size):
    """Granule position of the last Ogg page."""
    span = min(size, 256 * 1024)
    file.seek(size - span)
    data = file.read(span)
    index = data.rfind(b"OggS")
    while index >= 0:
        if index + 14 <= len(data):
            granule = struct.unpack("<q", data[index + 6:index + 14])[0]
            if granule >= 0:
                return granule
        index = data.rfind(b"OggS", 0, index)
    return None


def read_ogg(reader, file, size):
    packets = ogg_packets(file, 2)
    if not packets:
        return
    first = packets[0]
    comments = packets[1] if len(packets) > 1 else b""
    if first[:7] == b"\x01vorbis" and len(first) >= 16:
        rate = struct.unpack("<I", first[12:16])[0]
        if comments[:7] == b"\x03vorbis":
            vorbis_comments(reader, comments[7:])
        granule = last_granule(file, size)
        if rate and granule:
            reader.info["duration"] = granule / rate
    elif first[:8] == b"OpusHead" and len(first) >= 12:
        skip = struct.unpack("<H", first[10:12])[0]
        if comments[:8] == b"OpusTags":
            vorbis_comments(reader, comments[8:])
        granule = last_granule(file, size)
        if granule and granule > skip:
            reader.info["duration"] = (granule - skip) / 48000


# MP4 / M4A.

MP4 = {
    b"\xa9nam": "title", b"\xa9ART": "artist", b"aART": "albumartist", b"\xa9alb": "album",
    b"\xa9day": "year", b"\xa9lyr": "lyrics",
}


def boxes(data, start, end):
    position = start
    while position + 8 <= end:
        size, kind = struct.unpack_from(">I4s", data, position)
        header = 8
        if size == 1:
            if position + 16 > end:
                return
            size = struct.unpack_from(">Q", data, position + 8)[0]
            header = 16
        elif size == 0:
            size = end - position
        if size < header or position + size > end:
            return
        yield kind, position + header, position + size
        position += size


def find_box(data, start, end, kind):
    for found, body, stop in boxes(data, start, end):
        if found == kind:
            return body, stop
    return None


def read_mp4_items(reader, data, start, end):
    for kind, body, stop in boxes(data, start, end):
        found = find_box(data, body, stop, b"data")
        if not found:
            continue
        payload = data[found[0] + 8:found[1]]
        if kind in MP4:
            reader.set(MP4[kind], payload.decode("utf-8", errors="replace"))
        elif kind in (b"trkn", b"disk") and len(payload) >= 4:
            reader.set("track" if kind == b"trkn" else "disc", struct.unpack(">H", payload[2:4])[0])
        elif kind == b"covr":
            reader.add_picture(3, payload)


def read_mp4(reader, file, size):
    position = 0
    while position + 8 <= size:
        file.seek(position)
        header = file.read(16)
        if len(header) < 8:
            return
        length, kind = struct.unpack(">I4s", header[:8])
        offset = 8
        if length == 1 and len(header) == 16:
            length, offset = struct.unpack(">Q", header[8:16])[0], 16
        elif length == 0:
            length = size - position
        if length < offset:
            return
        if kind == b"moov":
            if length > MAX_BOX:
                return
            file.seek(position)
            data = file.read(length)
            mvhd = find_box(data, offset, len(data), b"mvhd")
            if mvhd:
                body = mvhd[0]
                if data[body] == 1:
                    scale, duration = struct.unpack_from(">IQ", data, body + 20)
                else:
                    scale, duration = struct.unpack_from(">II", data, body + 12)
                if scale:
                    reader.info["duration"] = duration / scale
            udta = find_box(data, offset, len(data), b"udta")
            meta = udta and find_box(data, udta[0], udta[1], b"meta")
            if meta:
                # A full box: 4 bytes of version and flags, except in some QuickTime files.
                body = meta[0] if data[meta[0] + 4:meta[0] + 8] == b"hdlr" else meta[0] + 4
                items = find_box(data, body, meta[1], b"ilst")
                if items:
                    read_mp4_items(reader, data, *items)
            return
        position += length


# WAV.

WAV_INFO = {b"INAM": "title", b"IART": "artist", b"IPRD": "album", b"ICRD": "year", b"ITRK": "track"}


def read_wav(reader, file, size):
    header = file.read(12)
    if header[:4] != b"RIFF" or header[8:12] != b"WAVE":
        return
    byte_rate = 0
    position = 12
    while position + 8 <= size:
        file.seek(position)
        chunk = file.read(8)
        if len(chunk) < 8:
            return
        kind, length = chunk[:4], struct.unpack("<I", chunk[4:])[0]
        if kind == b"fmt " and length >= 12:
            byte_rate = struct.unpack("<I", file.read(12)[8:12])[0]
        elif kind == b"data":
            audio = min(length, size - position - 8)
            if byte_rate:
                reader.info["duration"] = audio / byte_rate
        elif kind == b"LIST" and length <= MAX_TAG:
            data = file.read(length)
            if data[:4] == b"INFO":
                inner = 4
                while inner + 8 <= len(data):
                    name, item = data[inner:inner + 4], struct.unpack("<I", data[inner + 4:inner + 8])[0]
                    if name in WAV_INFO:
                        reader.set(WAV_INFO[name], data[inner + 8:inner + 8 + item].decode("utf-8", errors="replace"))
                    inner += 8 + item + (item & 1)
        elif kind in (b"id3 ", b"ID3 ") and length <= MAX_TAG:
            parse_id3v2(reader, file.read(length))
        position += 8 + length + (length & 1)


READERS = {
    ".mp3": "mp3", ".aac": "aac", ".flac": "flac", ".ogg": "ogg", ".oga": "ogg", ".opus": "ogg",
    ".m4a": "mp4", ".m4b": "mp4", ".wav": "wav",
}


def read_tags(path, picture=False, file=None):
    """Tags and length of an audio file; picture=True also returns "picture_data": (mime, bytes) or None.
    A file object can be given (already opened without following links)."""
    reader = Reader(picture)
    kind = READERS.get(os.path.splitext(str(path))[1].lower())
    if kind is None:
        return reader.result()
    own = file is None
    if own:
        file = open(path, "rb")
    try:
        size = os.fstat(file.fileno()).st_size
        file.seek(0)
        if kind in ("mp3", "aac"):
            read_mp3(reader, file, size, mpeg=kind == "mp3")
        elif kind == "flac":
            read_flac(reader, file)
        elif kind == "ogg":
            read_ogg(reader, file, size)
        elif kind == "mp4":
            read_mp4(reader, file, size)
        elif kind == "wav":
            read_wav(reader, file, size)
    except (ValueError, IndexError, struct.error, EOFError):
        pass
    finally:
        if own:
            file.close()
    return reader.result()
