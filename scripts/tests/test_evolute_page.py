import unittest

from site_helpers import SITE, require_site, soup


class TestEvolutePage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()
        cls.doc = soup("/lab/evolute/")

    def test_built_assets_exist(self):
        base = SITE / "lab" / "evolute"
        for name in (
            "index.html",
            "evolute.zip",
            "evolver.py",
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
        self.assertIn("https://github.com/csxeba/evolute", hrefs)


if __name__ == "__main__":
    unittest.main()
