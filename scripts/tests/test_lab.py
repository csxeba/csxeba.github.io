import unittest

from site_helpers import SITE, require_site, soup


class TestLab(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        require_site()
        cls.doc = soup("/lab/")

    def test_games_section(self):
        section = self.doc.find("section", id="games")
        self.assertIsNotNone(section)
        cards = section.find_all("article", class_="game-card")
        self.assertEqual(len(cards), 2)
        self.assertEqual([c.attrs.get("data-slug") for c in cards], ["magus", "ember-hop"])

    def test_game_cards_built_with_agents(self):
        section = self.doc.find("section", id="games")
        for card in section.find_all("article", class_="game-card"):
            self.assertIn("Built with agents", card.text)

    def test_magus_wip(self):
        cards = {
            c.attrs.get("data-slug"): c
            for c in self.doc.find_all("article", class_="game-card")
        }
        self.assertIn("WIP", cards["magus"].text)
        self.assertNotIn("WIP", cards["ember-hop"].text)

    def test_play_links(self):
        links = self.doc.find_all("a", class_="play")
        self.assertEqual(
            [a.attrs.get("href") for a in links],
            [
                "/magus/",
                "https://csxeba.github.io/ember-hop/",
                "/lab/model-blackbox/",
            ],
        )

    def test_game_images_have_alt(self):
        section = self.doc.find("section", id="games")
        images = section.find_all("img")
        self.assertTrue(images)
        for img in images:
            self.assertTrue(img.attrs.get("alt"))
            src = img.attrs.get("src", "")
            self.assertTrue(src.startswith("/assets/img/lab/"))
            self.assertTrue((SITE / src.lstrip("/")).is_file())

    def test_workshop_tech_sections(self):
        self.assertIn("HARNESS", self.doc.find("section", id="agent-anatomy").text)
        syllabus = self.doc.find("section", id="syllabus")
        self.assertEqual(len(syllabus.find_all("div", class_="ws-session-block")), 2)

    def test_projects_section(self):
        section = self.doc.find("section", id="ml-projects")
        self.assertIsNotNone(section)
        cards = section.find_all("article", class_="project-card")
        self.assertEqual(len(cards), 3)
        self.assertEqual(
            [c.attrs.get("data-slug") for c in cards],
            ["brainforge", "evolute", "trickster"],
        )
        hrefs = [a.attrs.get("href") for c in cards for a in c.find_all("a")]
        self.assertEqual(
            hrefs,
            [
                "/lab/brainforge/",
                "/lab/evolute/",
                "https://github.com/csxeba/trickster",
            ],
        )

    def test_stark_css_loaded(self):
        lab_links = self.doc.find_all("link", rel="stylesheet")
        lab_hrefs = [link.attrs.get("href") for link in lab_links]
        self.assertIn("/assets/css/stark.css", lab_hrefs)
        cv_doc = soup("/cv/")
        cv_hrefs = [link.attrs.get("href") for link in cv_doc.find_all("link", rel="stylesheet")]
        self.assertIn("/assets/css/stark.css", cv_hrefs)


if __name__ == "__main__":
    unittest.main()
