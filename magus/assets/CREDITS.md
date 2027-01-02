# Készítők és licencek

Ez a lista a `client-web/assets/credits.json` fájlból készül; kézzel ne szerkeszd.

## 3D modellek

- **KayKit Dungeon Pack 1.1**
  - Szerző: Kay Lousberg (kaylousberg.com)
  - Licenc: CC0-1.0
  - Forrás: https://kaylousberg.itch.io/kaykit-dungeon-remastered
  - Megjegyzés: A kazamaták és kellékek modelljei.
  - Fájlok: `assets/3d/dungeon/**`

- **KayKit Adventurers 2.0**
  - Szerző: Kay Lousberg (kaylousberg.com)
  - Licenc: CC0-1.0
  - Forrás: https://kaylousberg.itch.io/kaykit-adventurers
  - Megjegyzés: Kalandorok és tárgyaik alapmodelljei.
  - Fájlok: `assets/3d/models/adventurers/**`

- **KayKit Fantasy Weapons Bits 1.0**
  - Szerző: Kay Lousberg (kaylousberg.com)
  - Licenc: CC0-1.0
  - Forrás: https://kaylousberg.itch.io/fantasy-weapons-bits
  - Megjegyzés: A kalapácsok, a kard és a fegyvertextúra alapmodelljei.
  - Fájlok: `assets/3d/models/weapons/hammer_*.gltf`, `assets/3d/models/weapons/hammer_*.bin`, `assets/3d/models/weapons/sword_D.gltf`, `assets/3d/models/weapons/sword_D.bin`, `assets/3d/models/weapons/weapons_bits_texture.png`

- **Vár- és ostromelemek**
  - Szerző: A projekt saját munkája
  - Licenc: CC0-1.0
  - Megjegyzés: Kódból előállítva (`client-web/tools/build-castle.mjs`, `client-web/tools/castle/`). A zászlók jelei saját tervek, valódi címert nem ábrázolnak.
  - Fájlok: `assets/3d/castle/**`

- **Fegyverek és pajzsok**
  - Szerző: A projekt saját munkája
  - Licenc: CC0-1.0
  - Megjegyzés: Kódból előállítva (`client-web/tools/build-weapons.mjs`, `client-web/tools/weapons/`). Saját tervek, más játék vagy film fegyverét nem másolják.
  - Fájlok: `assets/3d/models/weapons/*.glb`, `assets/3d/models/shields/**`

## Figurák

- **Quaternius: Modular Character Outfits – Fantasy, Universal Base Characters, Universal Animation Library 1 és 2**
  - Szerző: Quaternius (quaternius.com)
  - Licenc: CC0-1.0
  - Forrás: https://quaternius.itch.io
  - Megjegyzés: Összeállított és átszínezett karakterek, egyszerűsített háló, újraidőzített és kiegészített animációk (`client-web/tools/figures/quaternius/`).
  - Fájlok: `assets/figures/quaternius/**`

- **Aquir**
  - Szerző: A projekt saját munkája
  - Licenc: CC0-1.0
  - Megjegyzés: Kódból előállítva (`client-web/tools/build-aquir.mjs`, `client-web/tools/aquir/`) a Quaternius-készlet közös csontvázára. Saját terv, más játék vagy film alakját nem másolja.
  - Fájlok: `assets/figures/quaternius/characters/aquir.glb`

## Vértek

- **Vértek**
  - Szerző: A projekt saját munkája (Quaternius-alapokon)
  - Licenc: CC0-1.0
  - Megjegyzés: A lemezek, gyűrűk, szíjak és nitek a projekt saját munkája (`client-web/tools/build-armors.mjs`, `client-web/tools/armor/`); az alattuk lévő bélés és ruha a Quaternius-készlet hálóiból készült. A Quaternius-alapok is CC0-1.0.
  - Fájlok: `assets/armors/**`

## Képek és ikonok

- **Borító-, kampány- és küldetésillusztrációk, térképek**
  - Szerző: A projekt saját munkája (AI-segített illusztrációk)
  - Licenc: CC-BY-SA-4.0
  - Megjegyzés: A borító, a kampányok és küldetések illusztrációi, valamint a kampánytérképek.
  - Fájlok: `assets/cover.jpg`, `assets/campaigns/**`, `assets/missions/**`

- **Képesség-, képzettség-, térkép-, jellem- és díszítőikonok**
  - Szerző: A projekt saját munkája
  - Licenc: CC0-1.0
  - Megjegyzés: A felhasználói felület, valamint a képességek, képzettségek, térképek, jellemek és díszítések ikonjai.
  - Fájlok: `assets/icons/**`

## Zene és hang

- **Magyar hangbemondások**
  - Szerző: A projekt saját munkája (Gemini TTS)
  - Licenc: CC0-1.0
  - Megjegyzés: A küldetések hangbemondott szövegei és a közös hangfájlok.
  - Fájlok: `assets/voice/**`

- **Crusade (menüzene)**
  - Szerző: Kevin MacLeod (incompetech.com)
  - Licenc: CC-BY-4.0
  - Forrás: https://incompetech.com
  - Megjegyzés: A főmenü zenéje (`assets/music/menu-theme.mp3`).
  - Fájlok: `assets/music/menu-theme.mp3`

## Betűtípusok

- **Almendra**
  - Szerző: Ana Sanfelippo (Google Fonts)
  - Licenc: OFL-1.1
  - Forrás: https://fonts.google.com/specimen/Almendra
  - Megjegyzés: Címsor- és díszítőbetűtípus.
  - Fájlok: `assets/fonts/Almendra-*.woff2`

- **Spectral**
  - Szerző: Production Type (Google Fonts)
  - Licenc: OFL-1.1
  - Forrás: https://fonts.google.com/specimen/Spectral
  - Megjegyzés: Szövegtörzs-betűtípus.
  - Fájlok: `assets/fonts/Spectral-*.woff2`

## Könyvtárak

- **three.js 0.187.0**
  - Szerző: Three.js Authors
  - Licenc: MIT
  - Forrás: https://github.com/mrdoob/three.js
  - Megjegyzés: WebGL 3D motor a `client-web/vendor/three/` mappában.
  - Fájlok: `vendor/three/**`

- **Pyodide**
  - Szerző: Pyodide Contributors
  - Licenc: MPL-2.0
  - Forrás: https://pyodide.org
  - Megjegyzés: A böngészőben futó Python motor; az npm csomagból a kiadásba másolva.
  - Tárolás: külső könyvtár (nem része a repónak)
