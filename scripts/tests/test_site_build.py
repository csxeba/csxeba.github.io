import unittest

from bs4 import BeautifulSoup

from site_helpers import ROOT, SITE, page, require_site


class SiteBuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()

    def test_cv_page_built(self):
        self.assertIn("Csaba Gór", page("/cv/"))

    def test_magus_copied_verbatim(self):
        source = ROOT / "magus"
        self.assertTrue(source.is_dir())
        for path in source.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(source)
            self.assertEqual(
                (SITE / "magus" / rel).read_bytes(),
                path.read_bytes(),
                f"Mismatch for magus/{rel}",
            )

    def test_workshop_feedback_copied(self):
        self.assertEqual(
            (SITE / "workshop-feedback/index.html").read_bytes(),
            (ROOT / "workshop-feedback/index.html").read_bytes(),
        )

    def test_no_specification_in_site(self):
        self.assertFalse((SITE / "specification.md").exists())

    def test_internal_links_resolve(self):
        broken = []
        for html in sorted(SITE.rglob("*.html")):
            rel = html.relative_to(SITE)
            if rel.parts[0] == "magus":
                continue
            doc = BeautifulSoup(html.read_text(encoding="utf-8"), "html.parser")
            for a in doc.find_all("a", href=True):
                href = a.attrs["href"]
                if not href.startswith("/"):
                    continue
                path = href.split("#", 1)[0].split("?", 1)[0]
                target = SITE / path.lstrip("/")
                if target.is_file() or (target / "index.html").is_file():
                    continue
                broken.append(f"{rel}: {href}")
        self.assertEqual(broken, [])


if __name__ == "__main__":
    unittest.main()
