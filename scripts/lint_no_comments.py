from pathlib import Path
from typing import NamedTuple
import io
import re
import sys
import tokenize


class Violation(NamedTuple):
    path: Path
    line: int
    kind: str


EXCLUDED_DIRS = {
    "magus",
    "_site",
    "vendor",
    ".git",
    ".jekyll-cache",
    "node_modules",
    ".bundle",
}
EXCLUDED_FILES = {"Gemfile.lock"}
REGEX_PREV = set("(,=:[!&|?{};")


def _line_at(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def _scan_css(text: str, base: int = 0) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c in ("'", '"'):
            quote = c
            i += 1
            while i < n:
                if text[i] == "\\":
                    i += 2
                    continue
                if text[i] == quote:
                    i += 1
                    break
                i += 1
        elif text.startswith("/*", i):
            out.append((base + i, "css"))
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
        else:
            i += 1
    return out


def _scan_js(text: str, base: int = 0) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    i = 0
    n = len(text)
    prev: str | None = None
    line_start = True
    while i < n:
        c = text[i]
        if c.isspace():
            if c == "\n":
                line_start = True
            i += 1
            continue
        if c in ("'", '"', "`"):
            quote = c
            i += 1
            while i < n:
                if text[i] == "\\":
                    i += 2
                    continue
                if text[i] == quote:
                    i += 1
                    break
                i += 1
            prev = "v"
            line_start = False
            continue
        if c == "/":
            nxt = text[i + 1] if i + 1 < n else ""
            if nxt == "/":
                out.append((base + i, "js"))
                end = text.find("\n", i + 2)
                i = n if end == -1 else end
                continue
            if nxt == "*":
                out.append((base + i, "js"))
                end = text.find("*/", i + 2)
                if end == -1:
                    i = n
                else:
                    if "\n" in text[i:end]:
                        line_start = False
                    i = end + 2
                continue
            if prev is None or line_start or prev in REGEX_PREV:
                j = i + 1
                in_class = False
                closed = False
                while j < n:
                    ch = text[j]
                    if ch == "\\":
                        j += 2
                        continue
                    if ch == "\n":
                        break
                    if in_class:
                        if ch == "]":
                            in_class = False
                    elif ch == "[":
                        in_class = True
                    elif ch == "/":
                        j += 1
                        closed = True
                        break
                    j += 1
                if closed:
                    i = j
                    prev = "v"
                    line_start = False
                    continue
            prev = "/"
            line_start = False
            i += 1
            continue
        prev = c
        line_start = False
        i += 1
    return out


def _scan_hash(text: str, kind: str) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    for idx, line in enumerate(text.splitlines(), 1):
        if re.match(r"^\s*#", line):
            out.append((idx, kind))
            continue
        quote: str | None = None
        i = 0
        while i < len(line):
            ch = line[i]
            if quote:
                if quote == '"' and ch == "\\":
                    i += 2
                    continue
                if ch == quote:
                    quote = None
            else:
                if ch in ('"', "'"):
                    quote = ch
                elif ch == "#" and i > 0 and line[i - 1] in (" ", "\t"):
                    out.append((idx, kind))
                    break
            i += 1
    return out


def _scan_html(text: str) -> list[tuple[int, str]]:
    out: list[tuple[int, str]] = []
    lower = text.lower()
    i = 0
    n = len(text)
    while i < n:
        if text.startswith("<!--", i):
            out.append((i, "html"))
            end = text.find("-->", i + 4)
            i = n if end == -1 else end + 3
        elif text.startswith("{% comment %}", i):
            out.append((i, "liquid"))
            end = text.find("{% endcomment %}", i + len("{% comment %}"))
            i = n if end == -1 else end + len("{% endcomment %}")
        elif lower.startswith("<script", i) and (
            i + 7 >= n or text[i + 7] in " \t\n\r>"
        ):
            tag_end = text.find(">", i)
            if tag_end == -1:
                break
            close = lower.find("</script", tag_end + 1)
            content_end = n if close == -1 else close
            out.extend(_scan_js(text[tag_end + 1 : content_end], base=tag_end + 1))
            if close == -1:
                i = n
            else:
                cend = text.find(">", close)
                i = n if cend == -1 else cend + 1
        elif lower.startswith("<style", i) and (
            i + 6 >= n or text[i + 6] in " \t\n\r>"
        ):
            tag_end = text.find(">", i)
            if tag_end == -1:
                break
            close = lower.find("</style", tag_end + 1)
            content_end = n if close == -1 else close
            out.extend(_scan_css(text[tag_end + 1 : content_end], base=tag_end + 1))
            if close == -1:
                i = n
            else:
                cend = text.find(">", close)
                i = n if cend == -1 else cend + 1
        else:
            i += 1
    return out


def _scan_python(text: str) -> list[int]:
    out: list[int] = []
    try:
        for tok in tokenize.generate_tokens(io.StringIO(text).readline):
            if tok.type == tokenize.COMMENT:
                if tok.start[0] == 1 and tok.string.startswith("#!"):
                    continue
                out.append(tok.start[0])
    except (tokenize.TokenError, IndentationError):
        pass
    return out


def find_comments(path: Path, text: str) -> list[Violation]:
    suffix = path.suffix.lower()
    name = path.name
    if suffix in (".html", ".md"):
        pairs = _scan_html(text)
    elif suffix in (".css", ".scss"):
        pairs = _scan_css(text)
    elif suffix in (".js", ".mjs"):
        pairs = _scan_js(text)
    elif suffix in (".yml", ".yaml"):
        return [
            Violation(path, line, kind) for line, kind in _scan_hash(text, "yaml")
        ]
    elif suffix == ".py":
        return [Violation(path, line, "python") for line in _scan_python(text)]
    elif name == "Gemfile" or suffix == ".rb":
        return [
            Violation(path, line, kind) for line, kind in _scan_hash(text, "ruby")
        ]
    else:
        return []
    return [Violation(path, _line_at(text, off), kind) for off, kind in pairs]


def lint_tree(root: Path) -> list[Violation]:
    violations: list[Violation] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        if path.name in EXCLUDED_FILES:
            continue
        rel = path.relative_to(root)
        if any(part in EXCLUDED_DIRS for part in rel.parts[:-1]):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        violations.extend(find_comments(path, text))
    return violations


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    root = Path(args[0]) if args else Path(".")
    violations = lint_tree(root)
    for v in violations:
        try:
            rel = v.path.relative_to(root)
        except ValueError:
            rel = v.path
        print(f"{rel}:{v.line}: {v.kind} comment")
    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
