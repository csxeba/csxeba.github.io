import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from lint_no_comments import find_comments, lint_tree


class LintNoCommentsTest(unittest.TestCase):
    def test_html_comment_flagged(self):
        v = find_comments(Path("a.html"), "<p>a</p>\n<!-- x -->")
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].line, 2)
        self.assertEqual(v[0].kind, "html")

    def test_liquid_comment_flagged(self):
        v = find_comments(Path("a.html"), "{% comment %}x{% endcomment %}")
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].kind, "liquid")

    def test_css_block_flagged(self):
        v = find_comments(Path("a.css"), "a{}\n/* x */")
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].line, 2)
        self.assertEqual(v[0].kind, "css")

    def test_js_line_and_block_flagged(self):
        v = find_comments(Path("a.js"), "let a=1; // x\n/* y */")
        self.assertEqual(len(v), 2)
        self.assertTrue(all(x.kind == "js" for x in v))

    def test_js_url_in_string_not_flagged(self):
        self.assertEqual(
            find_comments(Path("a.js"), 'const u = "https://x.y/z";'), []
        )
        self.assertEqual(find_comments(Path("a.js"), "const t = `a//b`;"), [])

    def test_js_regex_with_slashes_not_flagged(self):
        self.assertEqual(find_comments(Path("a.js"), "const r = /a\\/b/;"), [])

    def test_yaml_comment_flagged_hex_not(self):
        v = find_comments(
            Path("a.yml"), '# x\ncolor: "#fff"\nurl: a#b'
        )
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].line, 1)
        self.assertEqual(v[0].kind, "yaml")

    def test_python_comment_flagged_string_not(self):
        v = find_comments(Path("a.py"), "x = '#'\ny = 1  # z")
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].line, 2)
        self.assertEqual(v[0].kind, "python")

    def test_python_shebang_not_flagged(self):
        self.assertEqual(
            find_comments(Path("a.py"), "#!/usr/bin/env python3\nx=1"), []
        )

    def test_ruby_comment_flagged(self):
        v = find_comments(Path("Gemfile"), '# x\ngem "a"')
        self.assertEqual(len(v), 1)
        self.assertEqual(v[0].line, 1)
        self.assertEqual(v[0].kind, "ruby")

    def test_magus_excluded(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "magus").mkdir()
            (root / "magus" / "a.js").write_text("// x\n")
            self.assertEqual(lint_tree(root), [])

    def test_cli_exit_codes(self):
        script = str(SCRIPT_DIR / "lint_no_comments.py")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "a.js").write_text("const x = 1;\n")
            clean = subprocess.run(
                [sys.executable, script, str(root)],
                capture_output=True,
                text=True,
            )
            self.assertEqual(clean.returncode, 0)
            (root / "a.js").write_text("// x\n")
            dirty = subprocess.run(
                [sys.executable, script, str(root)],
                capture_output=True,
                text=True,
            )
            self.assertEqual(dirty.returncode, 1)
            self.assertIn("a.js:1: js comment", dirty.stdout)


if __name__ == "__main__":
    unittest.main()
