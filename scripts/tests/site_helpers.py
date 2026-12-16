from __future__ import annotations

import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "_site"

VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
}


def page(url: str) -> str:
    rel = url.split("?", 1)[0].split("#", 1)[0].lstrip("/")
    if rel == "":
        path = SITE / "index.html"
    elif rel.endswith("/"):
        path = SITE / rel / "index.html"
    else:
        path = SITE / rel
    if not path.is_file():
        raise AssertionError(f"Missing built page for {url}: {path}")
    return path.read_text(encoding="utf-8")


class Element:
    def __init__(self, tag: str, attrs: dict[str, str]):
        self.tag = tag
        self.attrs = attrs
        self.children: list[Element] = []
        self._pieces: list[str | Element] = []

    @property
    def text(self) -> str:
        out = []
        for piece in self._pieces:
            if isinstance(piece, str):
                out.append(piece)
            else:
                out.append(piece.text)
        return "".join(out)

    def _matches(self, tag: str | None, attrs: dict[str, str]) -> bool:
        if tag is not None and self.tag != tag:
            return False
        for key, expected in attrs.items():
            if key == "class_":
                classes = self.attrs.get("class", "").split()
                for token in str(expected).split():
                    if token not in classes:
                        return False
            else:
                if self.attrs.get(key) != expected:
                    return False
        return True

    def find_all(self, tag: str | None = None, **attrs: str) -> list[Element]:
        found: list[Element] = []
        for child in self.children:
            if child._matches(tag, attrs):
                found.append(child)
            found.extend(child.find_all(tag, **attrs))
        return found


class Doc:
    def __init__(self, root: Element):
        self.root = root

    def find_all(self, tag: str | None = None, **attrs: str) -> list[Element]:
        return self.root.find_all(tag, **attrs)

    def find(self, tag: str | None = None, **attrs: str) -> Element | None:
        matches = self.find_all(tag, **attrs)
        return matches[0] if matches else None


class _TreeParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Element("#document", {})
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        clean = {}
        for key, value in attrs:
            clean[key.lower()] = "" if value is None else value
        element = Element(tag.lower(), clean)
        parent = self.stack[-1]
        parent.children.append(element)
        parent._pieces.append(element)
        if element.tag not in VOID_TAGS:
            self.stack.append(element)

    def handle_startendtag(self, tag, attrs):
        clean = {}
        for key, value in attrs:
            clean[key.lower()] = "" if value is None else value
        element = Element(tag.lower(), clean)
        parent = self.stack[-1]
        parent.children.append(element)
        parent._pieces.append(element)

    def handle_endtag(self, tag):
        tag = tag.lower()
        for idx in range(len(self.stack) - 1, 0, -1):
            if self.stack[idx].tag == tag:
                del self.stack[idx:]
                return

    def handle_data(self, data):
        self.stack[-1]._pieces.append(data)


def soup(url: str) -> Doc:
    parser = _TreeParser()
    parser.feed(page(url))
    parser.close()
    return Doc(parser.root)


REFRESH_RE = re.compile(
    r"^\s*\d+\s*;\s*url\s*=\s*(.+?)\s*$",
    re.IGNORECASE,
)


def redirect_target(url: str) -> str | None:
    doc = soup(url)
    for meta in doc.find_all("meta"):
        if meta.attrs.get("http-equiv", "").lower() != "refresh":
            continue
        content = meta.attrs.get("content", "")
        match = REFRESH_RE.match(content)
        if not match:
            continue
        target = match.group(1).strip().strip("'\"").strip()
        if target:
            return target
    return None


def require_site() -> None:
    if not SITE.exists():
        raise unittest.SkipTest("_site/ not built; run bundle exec jekyll build")
