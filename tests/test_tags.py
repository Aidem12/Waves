import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from backend.tags import read_tags  # noqa: E402
import samples  # noqa: E402


class TagTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.folder = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, name, data):
        path = self.folder / name
        path.write_bytes(data)
        return path

    def test_mp3_id3v23_with_xing(self):
        tag = samples.id3v23([
            samples.id3_text("TIT2", "Bebé"), samples.id3_text("TPE1", "Kapo", encoding=1),
            samples.id3_text("TALB", "ILY"), samples.id3_text("TRCK", "3/12"), samples.id3_text("TYER", "2023"),
            samples.uslt("[00:01.00]Hola"), samples.apic(samples.PNG, kind=0), samples.apic(samples.PNG + b"!", kind=3),
        ])
        path = self.write("song.mp3", samples.mp3(tag, frames=3, xing_frames=1000))
        info = read_tags(path, picture=True)
        self.assertEqual((info["title"], info["artist"], info["album"], info["track"], info["year"]),
                         ("Bebé", "Kapo", "ILY", 3, "2023"))
        self.assertEqual(info["lyrics"], "[00:01.00]Hola")
        self.assertTrue(info["picture"])
        self.assertEqual(info["picture_data"], ("image/png", samples.PNG + b"!"))   # the front cover wins
        self.assertAlmostEqual(info["duration"], 1000 * 1152 / 44100, places=2)

    def test_mp3_constant_bitrate_and_id3v1(self):
        path = self.write("old.mp3", samples.mp3(frames=40, id3v1=("Old", "Someone", "Tape", "1999", 7)))
        info = read_tags(path)
        self.assertEqual((info["title"], info["artist"], info["album"], info["year"], info["track"]),
                         ("Old", "Someone", "Tape", "1999", 7))
        self.assertAlmostEqual(info["duration"], 40 * 417 * 8 / 128000, places=2)
        self.assertFalse(info["picture"])
        self.assertNotIn("picture_data", info)

    def test_flac(self):
        data = samples.flac([("TITLE", "Song"), ("ARTIST", "A"), ("ARTIST", "B"), ("ALBUM", "Disc"),
                             ("TRACKNUMBER", "02"), ("DISCNUMBER", "1/2"), ("DATE", "2021-05-01"),
                             ("ALBUMARTIST", "Band")], seconds=10, picture=samples.PNG)
        info = read_tags(self.write("song.flac", data), picture=True)
        self.assertEqual((info["title"], info["artist"], info["album"], info["albumartist"]),
                         ("Song", "A, B", "Disc", "Band"))
        self.assertEqual((info["track"], info["disc"], info["year"]), (2, 1, "2021"))
        self.assertAlmostEqual(info["duration"], 10)
        self.assertEqual(info["picture_data"], ("image/png", samples.PNG))

    def test_ogg_vorbis_and_opus(self):
        vorbis = read_tags(self.write("a.ogg", samples.ogg_vorbis(
            [("TITLE", "Wave"), ("METADATA_BLOCK_PICTURE", samples.picture_comment(samples.JPEG))])), picture=True)
        self.assertEqual(vorbis["title"], "Wave")
        self.assertAlmostEqual(vorbis["duration"], 2)
        self.assertEqual(vorbis["picture_data"], ("image/jpeg", samples.JPEG))
        opus = read_tags(self.write("b.opus", samples.ogg_opus([("TITLE", "Tide"), ("LYRICS", "la la")])))
        self.assertEqual((opus["title"], opus["lyrics"]), ("Tide", "la la"))
        self.assertAlmostEqual(opus["duration"], 3)

    def test_m4a(self):
        info = read_tags(self.write("c.m4a", samples.m4a("Track", "Artist", "Album", 4, cover=samples.PNG)),
                         picture=True)
        self.assertEqual((info["title"], info["artist"], info["album"], info["track"]), ("Track", "Artist", "Album", 4))
        self.assertAlmostEqual(info["duration"], 5)
        self.assertEqual(info["picture_data"], ("image/png", samples.PNG))

    def test_wav(self):
        info = read_tags(self.write("d.wav", samples.wav("Field")))
        self.assertEqual(info["title"], "Field")
        self.assertAlmostEqual(info["duration"], 2)

    def test_broken_and_unknown_files_never_raise(self):
        for name, data in [("x.mp3", b"ID3\x03\x00\x00\x00\x00\x10\x00TIT2"), ("x.flac", b"fLaC\x84\x00\x00\xff"),
                           ("x.ogg", b"OggS" + b"\x00" * 10), ("x.m4a", b"\x00\x00\x00\x01moov"),
                           ("x.wav", b"RIFF\x00\x00\x00\x00WAVEfmt "), ("x.webm", b"\x1aE\xdf\xa3")]:
            info = read_tags(self.write(name, data))
            self.assertIsNone(info["title"], name)
        # Not a picture (e.g. an HTML page stored as cover) is ignored.
        path = self.write("y.mp3", samples.mp3(samples.id3v23([samples.apic(b"<html>")])))
        self.assertFalse(read_tags(path)["picture"])


if __name__ == "__main__":
    unittest.main()
