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
            [
                "hero",
                "shift",
                "instructor",
                "format",
                "outcomes",
                "audience",
                "proof",
                "faq",
                "contact",
            ],
        )

    def test_hero_cta_targets_contact_form(self):
        hero = self.doc.find("section", id="hero")
        ctas = hero.find_all("a", class_="ws-cta")
        self.assertTrue(ctas)
        self.assertEqual(ctas[0].attrs.get("href"), "#contact")

    def test_contact_form_and_email_fallback(self):
        contact = self.doc.find("section", id="contact")
        forms = [
            f for f in contact.find_all("form") if f.attrs.get("id") == "ws-contact-form"
        ]
        self.assertTrue(forms)
        mailto_links = [
            a.attrs.get("href", "")
            for a in contact.find_all("a")
            if a.attrs.get("href", "").startswith("mailto:csabagor@gmail.com")
        ]
        self.assertTrue(mailto_links)

    def test_shift_rows(self):
        shift = self.doc.find("section", id="shift")
        tbody = shift.find_all("tbody")[0]
        rows = tbody.find_all("tr")
        self.assertEqual(len(rows), 4)
        cells = [td.text.strip() for td in rows[0].find_all("td")]
        self.assertEqual(
            cells,
            [
                "Copy-pasting snippets back and forth",
                "Giving agents direct context, tools, and boundaries",
            ],
        )

    def test_faq_collapsible_answers(self):
        faq = self.doc.find("section", id="faq")
        items = faq.find_all("details")
        self.assertEqual(len(items), 6)
        self.assertEqual(len(faq.find_all("summary")), 6)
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

    def test_cv_link_in_instructor(self):
        instructor = self.doc.find("section", id="instructor")
        links = instructor.find_all("a")
        self.assertIn("/cv/", [a.attrs.get("href") for a in links])


if __name__ == "__main__":
    unittest.main()
