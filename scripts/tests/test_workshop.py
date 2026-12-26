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
        self.assertEqual(h1.text.strip(), "Don't just ask AI. Hand it the work.")

    def test_section_order(self):
        ids = [s.attrs["id"] for s in self.doc.find_all("section") if "id" in s.attrs]
        self.assertEqual(
            ids,
            [
                "hero",
                "shift",
                "outcomes",
                "instructor",
                "format",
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
                "You paste in an email, then paste the reply back.",
                "It drafts the replies. You review and send them.",
            ],
        )

    def test_faq_collapsible_answers(self):
        faq = self.doc.find("section", id="faq")
        items = faq.find_all("details")
        self.assertEqual(len(items), 4)
        self.assertEqual(len(faq.find_all("summary")), 4)
        text = faq.text
        self.assertIn("The first 15-minute call is free.", text)
        self.assertIn("We work with your company's own accounts and rules.", text)

    def test_no_company_name_without_permission(self):
        for path in SITE.rglob("*.html"):
            if "magus" in path.relative_to(SITE).parts:
                continue
            content = path.read_text(encoding="utf-8")
            self.assertNotIn("yigsoft", content.lower(), str(path))
        instructor = self.doc.find("section", id="instructor")
        self.assertIn(
            "First workshop: game development studio, December 2026",
            instructor.text,
        )

    def test_no_placeholder_leaks(self):
        html = page("/")
        for token in ('href=""', ">null<", "TODO", "PLACEHOLDER"):
            self.assertNotIn(token, html)

    def test_no_video_when_unset(self):
        self.assertEqual(self.doc.find_all("video"), [])
        self.assertEqual(self.doc.find_all("iframe"), [])

    def test_format_links_to_syllabus(self):
        section = self.doc.find("section", id="format")
        hrefs = [a.attrs.get("href") for a in section.find_all("a")]
        self.assertIn("/lab/#syllabus", hrefs)

    def test_track_defaults_to_not_sure(self):
        radios = self.doc.find_all("input", type="radio")
        checked = [r.attrs.get("value") for r in radios if "checked" in r.attrs]
        self.assertEqual(checked, ["Not sure yet"])

    def test_cv_link_in_instructor(self):
        instructor = self.doc.find("section", id="instructor")
        links = instructor.find_all("a")
        self.assertIn("/cv/", [a.attrs.get("href") for a in links])


class TestHungarianPages(unittest.TestCase):
    JARGON = ("harness", "sandbox", "hook", "subagent", "agents.md", "prompt", "llm")

    @classmethod
    def setUpClass(cls):
        require_site()
        cls.company = soup("/hu/")
        cls.starter = soup("/hu/indulas/")

    def test_plain_language_and_length(self):
        for doc in (self.company, self.starter):
            text = doc.find("main").text
            self.assertLessEqual(len(text.split()), 540)
            for term in self.JARGON:
                self.assertNotIn(term, text.lower())

    def test_company_page_links_to_starter(self):
        section = self.company.find("section", id="format")
        hrefs = [a.attrs.get("href") for a in section.find_all("a")]
        self.assertIn("/hu/indulas/", hrefs)

    def test_starter_signup_needs_only_name_and_email(self):
        form = self.starter.find("form", id="ws-contact-form")
        required = [
            i.attrs.get("name") for i in form.find_all("input") if "required" in i.attrs
        ]
        self.assertEqual(required, ["name", "email"])
        self.assertEqual(form.find_all("textarea"), [])
        self.assertEqual(form.find_all("input", type="radio"), [])
        hidden = {
            i.attrs.get("name"): i.attrs.get("value")
            for i in form.find_all("input", type="hidden")
        }
        self.assertTrue(hidden["message"])
        self.assertTrue(hidden["track"])


if __name__ == "__main__":
    unittest.main()
