import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from publish import GAMES, create_draft


class DraftTest(unittest.TestCase):
    def test_prepare(self):
        def inspect(args, **kwargs):
            self.assertIn("--draft", args)
            self.assertEqual(args[3], "pulse-shift-v1.2.3")
            self.assertEqual(Path(args[4]).name, "PulseShift.exe")
            self.assertEqual(Path(args[5]).name, "PulseShift.zip")
            self.assertEqual(Path(args[-1]).read_text(encoding="utf-8"), "Новые уровни")
            return type("Result", (), {"returncode": 0})

        with tempfile.TemporaryDirectory() as folder, patch("publish.subprocess.run", side_effect=inspect) as gh:
            exe, archive = Path(folder, "build.exe"), Path(folder, "build.zip")
            exe.write_bytes(b"MZtest")
            with zipfile.ZipFile(archive, "w") as z:
                z.write(exe, "game.exe")
            with self.assertRaises(ValueError):
                create_draft(GAMES[0], "--help", "test", exe, archive)
            gh.assert_not_called()
            create_draft(GAMES[0], "1.2.3", "Новые уровни", exe, archive)
            gh.assert_called_once()
            self.assertTrue(exe.exists() and archive.exists())


if __name__ == "__main__":
    unittest.main()
