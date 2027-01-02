# M.A.G.U.S. Tactical – AI asszisztens bootstrap (AGENTS.md)

A kiadás még nem jelent meg, ezért ehhez a fájlhoz nem tartozik letölthető
szerkesztőcsomag és ellenőrzőösszeg. Ne találj ki letöltési címet vagy SHA-256
értéket, és ne töltsd le a szerkesztőcsomagot.

Állj le, és kérd meg a felhasználót, hogy adja meg a kiadott
`magus-editor-<verzió>.tar.gz` archívum elérési útját vagy a kiadás letöltési
címét és a hozzá tartozó SHA-256 értéket. Amíg ezek nincsenek meg, ne
regisztrálj MCP-szervert és ne módosíts kampányt.

Ha a felhasználó már kibontotta a helyi szerkesztőcsomagot, a mappájában
futtasd a `uv sync --frozen` parancsot, majd a `uv run magus-editor` és a
`uv run magus-serve` parancsokkal indítsd el a szerkesztőt (127.0.0.1:8766) és
a játékot (127.0.0.1:8785). A további teendőkért kérd el a kiadáshoz tartozó
`AGENTS.md` fájlt.
