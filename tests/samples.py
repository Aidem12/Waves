"""Tiny audio files built byte by byte for the tests (no real audio, only valid headers and tags)."""
import base64
import struct

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 24
JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 28


def syncsafe(value):
    return bytes(((value >> 21) & 0x7F, (value >> 14) & 0x7F, (value >> 7) & 0x7F, value & 0x7F))


def id3_frame(frame, body):
    return frame.encode() + struct.pack(">I", len(body)) + b"\x00\x00" + body


def id3_text(frame, text, encoding=3):
    data = text.encode("utf-8") if encoding == 3 else text.encode("utf-16")
    return id3_frame(frame, bytes([encoding]) + data)


def id3v23(frames, padding=16):
    body = b"".join(frames) + b"\x00" * padding
    return b"ID3\x03\x00\x00" + syncsafe(len(body)) + body


def apic(data, kind=3):
    return id3_frame("APIC", b"\x00image/png\x00" + bytes([kind]) + b"cover\x00" + data)


def uslt(text):
    return id3_frame("USLT", b"\x03eng\x00" + text.encode("utf-8"))


# MPEG-1 layer III, 128 kbps, 44.1 kHz, stereo: 417 bytes per frame.
FRAME_HEADER = b"\xff\xfb\x90\x00"
FRAME_LENGTH = 417


def mp3(tag=b"", frames=10, xing_frames=None, id3v1=None):
    audio = b""
    for index in range(frames):
        frame = FRAME_HEADER + b"\x00" * 32
        if index == 0 and xing_frames is not None:
            frame += b"Xing" + struct.pack(">II", 1, xing_frames)
        audio += frame + b"\x00" * (FRAME_LENGTH - len(frame))
    tail = b""
    if id3v1:
        title, artist, album, year, track = id3v1
        tail = (b"TAG" + title.encode().ljust(30, b"\x00") + artist.encode().ljust(30, b"\x00")
                + album.encode().ljust(30, b"\x00") + year.encode().ljust(4, b"\x00")
                + b"\x00" * 28 + b"\x00" + bytes([track]) + b"\x00")
    return tag + audio + tail


def vorbis_block(comments, vendor=b"test"):
    entries = [f"{key}={value}".encode() if isinstance(value, str) else key.encode() + b"=" + value
               for key, value in comments]
    return (struct.pack("<I", len(vendor)) + vendor + struct.pack("<I", len(entries))
            + b"".join(struct.pack("<I", len(entry)) + entry for entry in entries))


def flac_picture_block(data, kind=3, mime=b"image/png"):
    return (struct.pack(">II", kind, len(mime)) + mime + struct.pack(">I", 0) + struct.pack(">IIII", 1, 1, 24, 0)
            + struct.pack(">I", len(data)) + data)


def flac(comments, seconds=10, rate=44100, picture=None):
    total = seconds * rate
    value = (rate << 44) | (1 << 41) | (15 << 36) | total     # 2 channels, 16 bits
    info = b"\x10\x00\x10\x00" + b"\x00" * 6 + value.to_bytes(8, "big") + b"\x00" * 16
    blocks = [(0, info), (4, vorbis_block(comments))]
    if picture:
        blocks.append((6, flac_picture_block(picture)))
    data = b"fLaC"
    for index, (kind, body) in enumerate(blocks):
        last = 0x80 if index == len(blocks) - 1 else 0
        data += bytes([last | kind]) + len(body).to_bytes(3, "big") + body
    return data + b"\x00" * 64


def ogg_page(packets, granule, sequence, last_packet_ends=True):
    lacing, body = [], b""
    for packet in packets:
        size = len(packet)
        while size >= 255:
            lacing.append(255)
            size -= 255
        lacing.append(size)
        body += packet
    return (b"OggS\x00\x00" + struct.pack("<qII", granule, 1, sequence) + b"\x00\x00\x00\x00"
            + bytes([len(lacing)]) + bytes(lacing) + body)


def ogg_vorbis(comments, seconds=2, rate=44100):
    ident = b"\x01vorbis" + struct.pack("<IBIiii", 0, 2, rate, 0, 128000, 0) + b"\xb8\x01"
    comment = b"\x03vorbis" + vorbis_block(comments) + b"\x01"
    return (ogg_page([ident], 0, 0) + ogg_page([comment], 0, 1)
            + ogg_page([b"\x00" * 300], seconds * rate, 2))


def ogg_opus(comments, seconds=3, skip=312):
    head = b"OpusHead\x01\x02" + struct.pack("<HIhB", skip, 48000, 0, 0)
    tags = b"OpusTags" + vorbis_block(comments)
    return ogg_page([head], 0, 0) + ogg_page([tags], 0, 1) + ogg_page([b"\x00" * 50], seconds * 48000 + skip, 2)


def box(kind, body):
    return struct.pack(">I", 8 + len(body)) + kind + body


def mp4_item(kind, payload, flags):
    return box(kind, box(b"data", struct.pack(">II", flags, 0) + payload))


def m4a(title, artist, album, track, seconds=5, cover=None):
    items = [
        mp4_item(b"\xa9nam", title.encode(), 1), mp4_item(b"\xa9ART", artist.encode(), 1),
        mp4_item(b"\xa9alb", album.encode(), 1), mp4_item(b"trkn", struct.pack(">HHHH", 0, track, 9, 0), 0),
    ]
    if cover:
        items.append(mp4_item(b"covr", cover, 14))
    meta = box(b"meta", b"\x00\x00\x00\x00" + box(b"hdlr", b"\x00" * 25) + box(b"ilst", b"".join(items)))
    mvhd = box(b"mvhd", b"\x00\x00\x00\x00" + struct.pack(">IIII", 0, 0, 1000, seconds * 1000) + b"\x00" * 80)
    return box(b"ftyp", b"M4A \x00\x00\x00\x00") + box(b"mdat", b"\x00" * 100) + box(b"moov", mvhd + box(b"udta", meta))


def wav(title, seconds=2):
    fmt = struct.pack("<HHIIHH", 1, 2, 44100, 176400, 4, 16)
    info = b"INFO" + b"INAM" + struct.pack("<I", len(title) + 1) + title.encode() + b"\x00"
    if len(info) % 2:
        info += b"\x00"
    data = b"\x00" * (176400 * seconds)
    body = b"WAVE" + b"fmt " + struct.pack("<I", len(fmt)) + fmt + b"LIST" + struct.pack("<I", len(info)) + info
    body += b"data" + struct.pack("<I", len(data)) + data
    return b"RIFF" + struct.pack("<I", len(body)) + body


def picture_comment(data):
    return base64.b64encode(flac_picture_block(data, mime=b"image/jpeg"))
