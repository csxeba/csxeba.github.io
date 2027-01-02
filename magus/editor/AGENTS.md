# M.A.G.U.S. Tactical – AI asszisztens bootstrap (AGENTS.md)

Ez a fájl egy AI ügynöknek szól (Claude Code, Gemini CLI vagy Codex CLI).
Hajtsd végre sorrendben az alábbi lépéseket, és közben tartsd be a megállási
szabályokat. A cél egy helyi szerkesztő és játék futtatása, a `magus-editor` és
a `magus-play` MCP-szerverek csatlakoztatása, majd egy kampány elkészítése,
ellenőrzése, végigjátszása és exportálása.

A kiadás adatai:

- Verzió: 0.10.0
- Archívum: magus-editor-0.10.0.tar.gz
- Letöltési cím: https://github.com/csxeba/magus-tactical/releases/download/editor-0.10.0/magus-editor-0.10.0.tar.gz
- SHA-256: 1fee7aa0216daf8b65eb31eac9e72ba69fe7b92303e70066ddf824d6d9630dcf

## 0. Kötelező megállási szabály

A letöltött `magus-editor-0.10.0.tar.gz` fájlt azonnal ellenőrizd. Ha a számított SHA-256
érték nem egyezik pontosan a fenti `1fee7aa0216daf8b65eb31eac9e72ba69fe7b92303e70066ddf824d6d9630dcf` értékkel, ÁLLJ LE, ne bontsd ki,
ne futtass semmilyen `uv` parancsot, ne regisztrálj MCP-szervert, és jelezd a
felhasználónak, hogy az archívum sérült vagy nem a várt kiadás.

## 1. Letöltés és ellenőrzés

### Linux és macOS

```sh
cd "$HOME"
curl -fL "https://github.com/csxeba/magus-tactical/releases/download/editor-0.10.0/magus-editor-0.10.0.tar.gz" -o "magus-editor-0.10.0.tar.gz"
echo "1fee7aa0216daf8b65eb31eac9e72ba69fe7b92303e70066ddf824d6d9630dcf  magus-editor-0.10.0.tar.gz" | sha256sum -c -
```

macOS-en a `sha256sum` helyett:

```sh
echo "1fee7aa0216daf8b65eb31eac9e72ba69fe7b92303e70066ddf824d6d9630dcf  magus-editor-0.10.0.tar.gz" | shasum -a 256 -c -
```

Csak sikeres ellenőrzés után bontsd ki:

```sh
tar -xzf "magus-editor-0.10.0.tar.gz"
cd "magus-editor-0.10.0"
```

### Windows (PowerShell)

```powershell
Set-Location $env:USERPROFILE
Invoke-WebRequest -Uri "https://github.com/csxeba/magus-tactical/releases/download/editor-0.10.0/magus-editor-0.10.0.tar.gz" -OutFile "magus-editor-0.10.0.tar.gz"
$expected = "1fee7aa0216daf8b65eb31eac9e72ba69fe7b92303e70066ddf824d6d9630dcf"
$actual = (Get-FileHash ".\magus-editor-0.10.0.tar.gz" -Algorithm SHA256).Hash.ToLower()
if ($actual -ne $expected.ToLower()) { Write-Error "SHA-256 eltérés, leállok."; exit 1 }
tar -xzf ".\magus-editor-0.10.0.tar.gz"
Set-Location ".\magus-editor-0.10.0"
```

A kicsomagolt mappa neve `magus-editor-0.10.0`. A további parancsokat ebből
a mappából futtasd.

## 2. Python és uv ellenőrzése, függőségek telepítése

Python 3.12 vagy újabb kell. Ellenőrzés:

### Linux és macOS

```sh
python3 --version
if ! command -v uv >/dev/null 2>&1; then
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="$HOME/.local/bin:$PATH"
fi
uv --version
uv sync --frozen
```

### Windows (PowerShell)

```powershell
py -3 --version
if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
  powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
}
uv --version
uv sync --frozen
```

## 3. A szerkesztő és a játék indítása

A szerkesztő a `127.0.0.1:8766` címen, a játék a `http://127.0.0.1:8785/`
címen érhető el. A játék a helyi hálózatról is látszik, ezért nyilvános
hálózaton csak tűzfal mögött futtasd. Indítsd el mindkettőt a csomag mappájából, külön
parancssorban vagy háttérfolyamatként. Az első indítás létrehozza a titkos
tokenfájlokat.

### Linux és macOS

```sh
uv run magus-editor > /tmp/magus-editor.log 2>&1 &
uv run magus-serve > /tmp/magus-serve.log 2>&1 &
curl -fsS --retry 30 --retry-delay 1 --retry-connrefused http://127.0.0.1:8766/ >/dev/null
curl -fsS --retry 30 --retry-delay 1 --retry-connrefused \
  http://127.0.0.1:8785/api/missions >/dev/null
```

### Windows (PowerShell)

```powershell
$editor = "Set-Location '$PWD'; uv run magus-editor"
$server = "Set-Location '$PWD'; uv run magus-serve"
Start-Process powershell -ArgumentList "-NoExit", "-Command", $editor
Start-Process powershell -ArgumentList "-NoExit", "-Command", $server
foreach ($url in "http://127.0.0.1:8766/", "http://127.0.0.1:8785/api/missions") {
  $ready = $false
  foreach ($attempt in 1..30) {
    try { Invoke-WebRequest $url -UseBasicParsing | Out-Null; $ready = $true; break }
    catch { Start-Sleep -Seconds 1 }
  }
  if (-not $ready) { Write-Error "Nem indult el: $url" }
}
```

A tokenfájlok helye:

- Linux és macOS: `${XDG_STATE_HOME:-$HOME/.local/state}/magus-editor/mcp-token`
  és `${XDG_STATE_HOME:-$HOME/.local/state}/magus-play/mcp-token`
- Windows: `%XDG_STATE_HOME%\magus-editor\mcp-token` és
  `%XDG_STATE_HOME%\magus-play\mcp-token`, ha az `XDG_STATE_HOME` be van
  állítva; egyébként `%USERPROFILE%\.local\state\magus-editor\mcp-token` és
  `%USERPROFILE%\.local\state\magus-play\mcp-token`

A tokeneket csak változóba olvasd, ne írd ki a terminálba és ne commitold.

## 4. Az MCP-szerverek regisztrálása

Mindkét MCP-végpont `Authorization: Bearer <token>` fejlécet vár. A
`magus-editor` a `http://127.0.0.1:8766/mcp`, a `magus-play` a
`http://127.0.0.1:8785/mcp` címen érhető el.

### Claude Code

Linux és macOS:

```sh
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}"
MAGUS_EDITOR_TOKEN="$(cat "$STATE_DIR/magus-editor/mcp-token")"
MAGUS_PLAY_TOKEN="$(cat "$STATE_DIR/magus-play/mcp-token")"
claude mcp add --transport http magus-editor   http://127.0.0.1:8766/mcp   --header "Authorization: Bearer $MAGUS_EDITOR_TOKEN"
claude mcp add --transport http magus-play   http://127.0.0.1:8785/mcp   --header "Authorization: Bearer $MAGUS_PLAY_TOKEN"
```

Windows (PowerShell):

```powershell
if ($env:XDG_STATE_HOME) { $state = $env:XDG_STATE_HOME } else {
  $state = Join-Path $env:USERPROFILE ".local\state"
}
$env:MAGUS_EDITOR_TOKEN = (Get-Content (Join-Path $state "magus-editor\mcp-token") -Raw).Trim()
$env:MAGUS_PLAY_TOKEN = (Get-Content (Join-Path $state "magus-play\mcp-token") -Raw).Trim()
claude mcp add --transport http magus-editor `
  http://127.0.0.1:8766/mcp `
  --header "Authorization: Bearer $env:MAGUS_EDITOR_TOKEN"
claude mcp add --transport http magus-play `
  http://127.0.0.1:8785/mcp `
  --header "Authorization: Bearer $env:MAGUS_PLAY_TOKEN"
```

### Gemini CLI

A Gemini CLI a `~/.gemini/settings.json` fájl `mcpServers` objektumát olvassa
(Windows: `%USERPROFILE%\.gemini\settings.json`). Az alábbi Python 3 parancs
Linuxon, macOS-en és Windowson is beírja mindkét szervert a tényleges
tokenekkel:

```sh
python3 - <<'PY'
import json
import os
from pathlib import Path

state = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local" / "state")
settings = Path.home() / ".gemini" / "settings.json"
settings.parent.mkdir(parents=True, exist_ok=True)
data = json.loads(settings.read_text(encoding="utf-8")) if settings.is_file() else {}
servers = data.setdefault("mcpServers", {})
for name, port, folder in (
    ("magus-editor", 8766, "magus-editor"),
    ("magus-play", 8785, "magus-play"),
):
    token = (state / folder / "mcp-token").read_text(encoding="utf-8").strip()
    servers[name] = {
        "httpUrl": f"http://127.0.0.1:{port}/mcp",
        "headers": {"Authorization": f"Bearer {token}"},
    }
settings.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
PY
```

Windowson mentsd a fenti Python blokkot `gemini-mcp.py` fájlba, majd futtasd:
`py -3 gemini-mcp.py`. Az eredmény a következő bejegyzéseket tartalmazza:

```json
{
  "mcpServers": {
    "magus-editor": {
      "httpUrl": "http://127.0.0.1:8766/mcp",
      "headers": {"Authorization": "Bearer <magus-editor token>"}
    },
    "magus-play": {
      "httpUrl": "http://127.0.0.1:8785/mcp",
      "headers": {"Authorization": "Bearer <magus-play token>"}
    }
  }
}
```

### Codex CLI

A Codex CLI a `--bearer-token-env-var` által megadott környezeti változó
értékét küldi `Authorization: Bearer` fejlécként. Indítsd a Codexet ugyanabban
a shellben, ahol a változó be van állítva.

Linux és macOS:

```sh
export STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}"
export MAGUS_EDITOR_TOKEN="$(cat "$STATE_DIR/magus-editor/mcp-token")"
export MAGUS_PLAY_TOKEN="$(cat "$STATE_DIR/magus-play/mcp-token")"
codex mcp add magus-editor --url http://127.0.0.1:8766/mcp --bearer-token-env-var MAGUS_EDITOR_TOKEN
codex mcp add magus-play --url http://127.0.0.1:8785/mcp --bearer-token-env-var MAGUS_PLAY_TOKEN
```

Windows (PowerShell):

```powershell
if ($env:XDG_STATE_HOME) { $state = $env:XDG_STATE_HOME } else {
  $state = Join-Path $env:USERPROFILE ".local\state"
}
$env:MAGUS_EDITOR_TOKEN = (Get-Content (Join-Path $state "magus-editor\mcp-token") -Raw).Trim()
$env:MAGUS_PLAY_TOKEN = (Get-Content (Join-Path $state "magus-play\mcp-token") -Raw).Trim()
codex mcp add magus-editor --url http://127.0.0.1:8766/mcp `
  --bearer-token-env-var MAGUS_EDITOR_TOKEN
codex mcp add magus-play --url http://127.0.0.1:8785/mcp `
  --bearer-token-env-var MAGUS_PLAY_TOKEN
```

## 5. Asztali indítóikon

### Linux

```sh
mkdir -p "$HOME/.local/share/applications"
cat > "$HOME/.local/share/applications/magus-editor.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=M.A.G.U.S. Szerkesztő
Exec=sh -c "cd '$HOME/magus-editor-0.10.0' && exec '$(command -v uv)' run magus-editor"
Terminal=true
Icon=applications-games
Categories=Game;Development;
EOF
chmod +x "$HOME/.local/share/applications/magus-editor.desktop"
```

### macOS

```sh
cat > "$HOME/Desktop/MAGUS-Szerkeszto.command" <<'EOF'
#!/bin/sh
cd "$HOME/magus-editor-0.10.0"
exec uv run magus-editor
EOF
chmod +x "$HOME/Desktop/MAGUS-Szerkeszto.command"
```

### Windows (PowerShell)

```powershell
$folder = Join-Path $env:USERPROFILE "magus-editor-0.10.0"
$bat = Join-Path $folder "Magus-Szerkeszto.bat"
@'
@echo off
cd /d "%~dp0"
uv run magus-editor
pause
'@ | Set-Content -Encoding ascii $bat
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut((Join-Path $folder "Magus-Szerkeszto.lnk"))
$shortcut.TargetPath = $bat
$shortcut.WorkingDirectory = $folder
$shortcut.Save()
```

## 6. Kampányépítési munkafolyamat

1. Ellenőrizd, hogy a `magus-editor` és a `magus-play` MCP-szerver elérhető, és
   indítsd a munkát a `magus-editor` eszközeivel: `list_workspace`,
   `get_context`, `read_document`, `get_reference`.
2. A kampányt és a küldetéseket kizárólag a `magus-editor` MCP-n keresztül
   szerkeszd (`apply_edits`, `create_campaign`, `create_mission`,
   `create_character` stb.). Ne írd kézzel a szerkesztő munkaterületének fájljait.
3. Minden módosítás után futtasd a `validate` eszközt minden érintett
   hatókörre (küldetés, kampány, karakterek), és javítsd a hibákat, amíg 0 hiba
   nem marad. A `get_flow` és a `find_references` segít a jelzők és hivatkozások
   ellenőrzésében.
4. Minden kampányküldetésre futtasd a `run_verifier` eszközt (ez a
   `verify_mission` ellenőrzőt indítja) `fuzz`, majd `e2e` módban, és a
   `verifier_status` eszközzel `wait_s` megadásával várd meg az eredményt.
   Mindkettő legyen sikeres; hiba esetén javíts és ismételd meg.
5. Játssz végig legalább egy teljes küldetést vagy kampányt a `magus-play`
   MCP-n keresztül a `magus-serve` által futtatott játékban, és ellenőrizd a
   naplót, a jelzőket és a lezárást. A játék MCP-eszközeinek leírását a szerver
   csatlakozáskor küldi el; használd azokat, ne másold be őket.
6. A kész kampányt exportáld `.maguspack` csomagként a szerkesztő kampány
   nézetének „Exportálás (.maguspack)” gombjával (a `magus-editor` felületén).
   Több kampány esetén állítsd be a sorrendet és a kampánycsomag adatait is.
   Ellenőrizd, hogy a letöltött csomag importálható és a `validate` továbbra is
   0 hibát ad.
7. A munka végén zárd le a háttérben indított `magus-editor` és `magus-serve`
   folyamatokat, és ne hagyj nyitva MCP-munkamenetet.
