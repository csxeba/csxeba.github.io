import unittest

from site_helpers import SITE, page, redirect_target, require_site, soup


class TestNavigation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()

    def test_about_moved(self):
        self.assertIn("hero-title", page("/about/"))

    def test_nav_links(self):
        for url in ["/cv/", "/about/", "/lab/"]:
            doc = soup(url)
            menu = doc.find("ul", id="site-menu")
            self.assertIsNotNone(menu)
            links = menu.find_all("a")
            self.assertEqual(
                [a.attrs["href"] for a in links],
                ["/", "/lab/", "/cv/"],
            )
            self.assertEqual(
                [a.text.strip() for a in links],
                ["Workshop", "Lab", "CV"],
            )

    def test_projects_redirects_to_lab(self):
        target = redirect_target("/projects/")
        self.assertTrue(target is not None and target.endswith("/lab/"))

    def test_project_pages_redirect_to_github(self):
        brainforge_target = redirect_target("/projects/brainforge/")
        self.assertTrue(
            brainforge_target is not None and brainforge_target.endswith("/lab/brainforge/"),
            brainforge_target,
        )
        for n in ["evolute", "trickster"]:
            self.assertEqual(
                redirect_target(f"/projects/{n}/"),
                f"https://github.com/csxeba/{n}",
            )

    def test_footer_about_link(self):
        footer = soup("/cv/").find("footer")
        self.assertIsNotNone(footer)
        hrefs = [a.attrs.get("href") for a in footer.find_all("a")]
        self.assertIn("/about/", hrefs)

    def test_no_empty_linkedin_link(self):
        for path in SITE.rglob("*.html"):
            if "magus" in path.relative_to(SITE).parts:
                continue
            self.assertNotIn('href=""', path.read_text(encoding="utf-8"), str(path))

    def test_cv_links_about(self):
        contact = soup("/cv/").find("div", class_="cv-contact")
        self.assertIsNotNone(contact)
        hrefs = [a.attrs.get("href") for a in contact.find_all("a")]
        self.assertIn("/about/", hrefs)
