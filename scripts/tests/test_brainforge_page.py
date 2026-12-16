import unittest

from site_helpers import SITE, require_site, soup


class TestBrainforgePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()
        cls.doc = soup("/lab/brainforge/")

    def test_built_assets_exist(self):
        base = SITE / "lab" / "brainforge"
        for name in (
            "index.html",
            "brainforge.zip",
            "trainer.py",
            "worker.js",
            "app.js",
            "showcase.css",
        ):
            self.assertTrue((base / name).is_file(), f"Missing {base / name}")

    def test_loads_stark_css(self):
        hrefs = [
            link.attrs.get("href")
            for link in self.doc.find_all("link", rel="stylesheet")
        ]
        self.assertIn("/assets/css/stark.css", hrefs)

    def test_links_lab_and_github(self):
        hrefs = [a.attrs.get("href") for a in self.doc.find_all("a")]
        self.assertIn("/lab/", hrefs)
        self.assertIn("https://github.com/csxeba/brainforge", hrefs)


if __name__ == "__main__":
    unittest.main()
