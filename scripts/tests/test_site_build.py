import unittest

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


if __name__ == "__main__":
    unittest.main()
