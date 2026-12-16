import unittest

from site_helpers import SITE, page, require_site, soup


class TestWorkshop(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()
        cls.doc = soup("/")

    def test_root_is_workshop(self):
        h1 = self.doc.find("h1")
        self.assertIsNotNone(h1)
        self.assertEqual(h1.text.strip(), "From chat to agent-mode.")

    def test_section_order(self):
        ids = [s.attrs["id"] for s in self.doc.find_all("section") if "id" in s.attrs]
        self.assertEqual(
            ids,
            ["hero", "shift", "format", "outcomes", "audience", "proof", "faq", "contact"],
        )

    def test_cta_mailto(self):
        hero = self.doc.find("section", id="hero")
        ctas = hero.find_all("a", class_="ws-cta")
        self.assertTrue(ctas)
        cta = ctas[0]
        self.assertTrue(
            cta.attrs.get("href", "").startswith(
                "mailto:csabagor@gmail.com?subject=Agentic%20AI%20workshop"
            )
        )

    def test_shift_rows(self):
        shift = self.doc.find("section", id="shift")
        tbody = shift.find_all("tbody")[0]
        rows = tbody.find_all("tr")
        self.assertEqual(len(rows), 3)
        cells = [td.text.strip() for td in rows[0].find_all("td")]
        self.assertEqual(
            cells,
            [
                "Copy-pasting snippets back and forth",
                "Giving agents direct context, tools, and boundaries",
            ],
        )

    def test_faq_answers(self):
        faq = self.doc.find("section", id="faq")
        self.assertEqual(len(faq.find_all("dt")), 5)
        self.assertEqual(len(faq.find_all("dd")), 5)
        text = faq.text
        self.assertIn("Best with 4–12 people.", text)
        self.assertIn("On-site in Budapest, remote anywhere.", text)

    def test_no_company_name_without_permission(self):
        for path in SITE.rglob("*.html"):
            if "magus" in path.relative_to(SITE).parts:
                continue
            content = path.read_text(encoding="utf-8")
            self.assertNotIn("yigsoft", content.lower(), str(path))
        proof = self.doc.find("section", id="proof")
        self.assertIn(
            "First workshop delivered at a game development studio, December 2026.",
            proof.text,
        )

    def test_no_placeholder_leaks(self):
        html = page("/")
        for token in ('href=""', ">null<", "TODO", "PLACEHOLDER"):
            self.assertNotIn(token, html)

    def test_no_video_when_unset(self):
        self.assertEqual(self.doc.find_all("video"), [])
        self.assertEqual(self.doc.find_all("iframe"), [])

    def test_lab_strip(self):
        proof = self.doc.find("section", id="proof")
        cards = proof.find_all("article", class_="game-card")
        slugs = [c.attrs.get("data-slug") for c in cards]
        self.assertEqual(slugs, ["magus", "ember-hop", "model-blackbox", "lab"])
        links = proof.find_all("a")
        hrefs = [a.attrs.get("href") for a in links]
        self.assertIn("/lab/", hrefs)
        self.assertIn("/lab/model-blackbox/", hrefs)

    def test_cv_link(self):
        proof = self.doc.find("section", id="proof")
        links = proof.find_all("a")
        self.assertIn("/cv/", [a.attrs.get("href") for a in links])


if __name__ == "__main__":
    unittest.main()
