import {
  ALLOWED_ASSET_EXTENSIONS,
  ASSET_LICENSES,
  MAX_ASSET_BYTES,
  MAX_ASSET_FILES_PER_CAMPAIGN,
  MAX_CAMPAIGN_PACK_BYTES,
  MAX_CAMPAIGN_PACKAGE_BYTES,
  formatBytes
} from './asset-rules.js';

const block = (id, title, text) => ({ id, title, text });

const FIELD_HINTS = {
  id: 'A kampány vagy küldetés egyedi azonosítója; kisbetű, szám és kötőjel lehet.',
  title: 'A megjelenő cím.',
  description: 'Rövid leírás, ami a kampányválasztóban és a csomagban is látszik.',
  cover: 'A borítókép útvonala, például a feltöltött saját kép helye.',
  cover_alt: 'A borítókép leírása azoknak, akik képernyőolvasót használnak.',
  order: 'A kampány sorrendje a listában.',
  start_level: 'A kampány kezdő szintje.',
  start_heroes: 'A választható kezdőhősök azonosítói.',
  default_roster: 'Azok a hősök, akik alapból a csapat tagjai.',
  playable: 'A kampányindításnál választható kasztok, fajok, vallások és kötött főhős.',
  map: 'A kampánytérkép témája és háttérképe.',
  locations: 'A térkép helyszínei: melyik küldetés tartozik hozzájuk, és mikor nyílnak meg.',
  final_mission: 'A záró küldetés azonosítója; ezzel ér véget a kampány.',
  endings: 'A lehetséges befejezések és a feltételeik.',
  exports: 'A következő kampánynak átadott világjelzők és leírásuk.',
  imports: 'Mit vesz át a kampány a korábbi kampányok krónikájából.',
  carry: 'Mi marad meg két küldetés között, például a felszerelés és az italok.',
  manifest: 'A csomag leíró fájlja: verzió, szerző, licenc és kompatibilitás.',
  formatVersion: 'A kampányformátum verziója; a jelenlegi 1.0.',
  version: 'A csomag verziója három számmal, például 1.0.0.',
  author: 'A csomag szerzője.',
  engineVersion: 'Az a játékverzió, amellyel a csomag készült.',
  engineMinVersion: 'A legkorábbi játékverzió, amelyen a csomag működik.',
  engineMaxVersion: 'A legkésőbbi játékverzió, amelyen a csomag működik, ha meg van adva.',
  packType: 'A csomag típusa: egy kampány vagy több kampányt összefogó kampánycsomag.',
  campaigns: 'A kampánycsomagban sorrendben szereplő kampányok azonosítói.',
  license: 'A csomag tartalmának licence.',
  assets_license: 'A feltöltött fájlok közös licence.',
  credits: 'A feltöltött képek és egyéb fájlok forrása, szerzője és licence.',
  category: 'A csomag kategóriája: hivatalos, teszt vagy közösségi.',
  schemaVersion: 'A küldetésformátum verziója.',
  subtitle: 'A küldetés alcíme.',
  teaser: 'Rövid kedvcsináló a küldetésválasztóba.',
  tone: 'A küldetés hangulata a saját szavaiddal.',
  setting: 'A helyszín, az időpont és a látótávolság beállításai.',
  party: 'A csapat mérete, választható hősei, alapcsapata és induló felszerelése.',
  resources: 'A küldetés fájljai: harcosok, fegyverek, tárgyak, párbeszédek és jelenetek.',
  initial_state: 'A küldetés kezdő jelzői, változói és tárgyai.',
  start_node: 'A küldetés kezdő csomópontja.',
  nodes: 'A küldetés csomópontjai és átmenetei.',
  debrief_modifiers: 'Feltételhez kötött kiegészítések a küldetés zárásához.',
  kind: 'A küldetés fajtája: rendes küldetés, vagy olyan helyszín, ahová a csapat vissza-visszatér.'
};

function typeLabel(spec) {
  if (!spec || typeof spec !== 'object') return '';
  if (spec.const !== undefined) return `értéke ${JSON.stringify(spec.const)}`;
  if (Array.isArray(spec.enum)) return `érték: ${spec.enum.join(', ')}`;
  if (typeof spec.type === 'string') return spec.type;
  if (Array.isArray(spec.type)) return spec.type.join(' vagy ');
  if (typeof spec.ref === 'string') return `hivatkozás: ${spec.ref}`;
  return '';
}

function hasHungarian(text) {
  return /[áéíóöőúüű]/i.test(text);
}

function fieldLine(name, spec) {
  const hint = FIELD_HINTS[name];
  if (hint) return `${name} – ${hint}`;
  const description = typeof spec?.description === 'string' ? spec.description.trim() : '';
  if (description && hasHungarian(description)) return `${name} – ${description}`;
  const type = typeLabel(spec);
  return type ? `${name} (${type})` : name;
}

function fieldBlocks(prefix, title, section) {
  const entries = Object.entries(section ?? {});
  if (!entries.length) return [];
  const lines = entries.map(([name, spec]) => fieldLine(name, spec));
  return [block(`${prefix}-mezok`, title, lines.join('\n'))];
}

export function buildManualChapters(reference = null) {
  const campaignFormat = reference?.campaign_format ?? {};
  const missionFormat = reference?.mission_format ?? {};
  const chapters = [
    {
      id: 'hasznalat',
      title: 'A szerkesztő használata',
      blocks: [
        block(
          'attekintes',
          'A szerkesztő felépítése',
          'Bal oldalt válthatsz a nézetek között. Felül választhatod ki, melyik kampányt vagy küldetést szerkeszted, és itt van a Projekt menü, a visszavonás, a hibák száma és a Súgó. A kijelölt elem adatai jobb oldalt jelennek meg.'
        ),
        block(
          'mentes',
          'Mentés és visszavonás',
          'Nem kell külön menteni: minden változtatás azonnal a böngésződbe, helyi szerkesztőnél a gépedre kerül. Felül látod, hogy a mentés sikerült-e. Ha nem, az „Újra” gombbal próbálhatod meg ismét. A böngészős projektjeid csak ebben a böngészőben vannak meg, ezért időnként exportáld őket biztonsági másolatnak.'
        ),
        block(
          'nezetek',
          'A fontosabb nézetek',
          'Kampány: a térkép és a kampány adatai. Gráf: a küldetés jelenetei, és hogy melyik után mi következik. Pályák: a szobák, az őrök, a tárgyak és a kijáratok. Párbeszédek: a beszélgetések és a válaszok. Karakterek: a hősök, az NPC-k és a harcosok. Hibák: amit ki kell javítani. Nyers JSON: a fájlok tartalma, ha közvetlenül szeretnéd szerkeszteni őket.'
        ),
        block(
          'billentyuparancsok',
          'Billentyűparancsok',
          'Ctrl+Z: visszavonás.\nCtrl+Shift+Z: újra.\nF8: hiba jelentése.\nEsc: a nyitott ablak bezárása, a pályán a megkezdett művelet megszakítása.\nNyilak a pályán: a kijelölt elem mozgatása.\nDelete a pályán: a kijelölt elem törlése.\nEgérgörgő a pályán: nagyítás. A középső gombbal húzva a térkép mozog.\nJobb gomb festés közben: padló.'
        ),
        block(
          'sugo',
          'Súgó és gyorstalpaló',
          'A Súgó menüből indítható a gyorstalpaló, amely hét lépésben végigvezet az első kampányodon. Bármikor abbahagyhatod, és később folytathatod. A mezők melletti kérdőjelek rövid magyarázatot és egy példát mutatnak.'
        ),
        block(
          'hibak',
          'Hibák és próbajáték',
          'A Hibák nézetben az „Ugrás” gomb a hibás részhez visz. Ha már nincs hiba, a Gráf nézetben jelölj ki egy jelenetet, és a „Próbajáték innen” gombbal próbáld ki. Ha a böngésző nem engedi megnyitni az új lapot, a megjelenő hivatkozásra kattints.'
        )
      ]
    },
    {
      id: 'formatum',
      title: 'Kampányformátum v1.0',
      blocks: [
        block(
          'szerkezet',
          'A kampány mappája',
          'A kampány a campaigns/<azonosító>/ mappában van. A manifest.json és a campaign.json írja le a kampányt, a characters mappa a saját hősöket és NPC-ket, az assets mappa a feltöltött fájlokat tartalmazza. Minden küldetésnek saját mappája van: a mission.json a jelenetek sorrendjét, a scenes mappa a pályákat, a dialogues.json a párbeszédeket, a fighters.json a harcosokat, a weapons.json a fegyvereket, a loot-and-items.json a tárgyakat tárolja.'
        ),
        block(
          'manifest',
          'manifest.json',
          'A csomag névjegye: cím, verzió, szerző, leírás, licenc, és hogy a játék melyik verziójával működik. Ha saját fájlokat is feltöltesz, a forrásuk és a szerzőjük is ide kerül.'
        ),
        ...fieldBlocks('campaign', 'manifest.json és campaign.json mezői', campaignFormat),
        ...fieldBlocks('mission', 'mission.json és a közös definíciók mezői', missionFormat),
        block(
          'feltetelek',
          'Feltételek és hatások',
          'A feltétel dönti el, hogy valami elérhető-e, a hatás pedig azt, hogy mi történik utána. Több feltételt „Mind teljesül” vagy „Bármelyik teljesül” csoportba foghatsz. A hatások felülről lefelé futnak le. A listák mindig azt mutatják, amit a játék ismer, és mindegyik fajtához van magyarázat a kérdőjel alatt.'
        ),
        block(
          'palyak',
          'Jelenetek és küldetésgráf',
          'A küldetés eligazításból, jelenetekből és lezárásból áll, amelyeket átmenetek kötnek össze. Átmenetet indíthat egy kijárat, egy tárgy használata, egy párbeszéd vége, vagy egy harc megnyerése és elvesztése. A pálya négyzethálós térkép, ezen helyezed el az ajtókat, az őröket, a csapdákat és a többi elemet.'
        )
      ]
    },
    {
      id: 'csomagok',
      title: 'Kampánycsomagok',
      blocks: [
        block(
          'mi-az',
          'Mi a kampánycsomag?',
          'A .maguspack fájlban egy vagy több kampány lehet. Ha több kampányod összetartozik, érdemes egy csomagba tenni őket: a játék együtt tölti be, a megadott sorrendben mutatja, és együtt is törli őket.'
        ),
        block(
          'keszites',
          'Csomag készítése és betöltése',
          'Exportáláskor kiválasztod a kampányokat, beállítod a sorrendjüket, és kitöltöd a csomag adatait. Ha betöltesz egy .maguspack fájlt a szerkesztőbe, új projekt lesz belőle, és látod, hogy a játék mostani verziójával működik-e.'
        ),
        block(
          'hatarok',
          'Méretkorlátok',
          `Egy kampányban legfeljebb ${MAX_ASSET_FILES_PER_CAMPAIGN} saját fájl lehet, fájlonként legfeljebb ${formatBytes(MAX_ASSET_BYTES)}. Egy kampány csomagja legfeljebb ${formatBytes(MAX_CAMPAIGN_PACKAGE_BYTES)}, több kampányé együtt legfeljebb ${formatBytes(MAX_CAMPAIGN_PACK_BYTES)}. A borítóképet és a térkép hátterét a vágó magától a jó méretre alakítja.`
        )
      ]
    },
    {
      id: 'kronika',
      title: 'Krónika',
      blocks: [
        block(
          'mi-a-kronika',
          'Mi a krónika?',
          'A befejezett kampány emléke: kik voltak a hősök, hogyan döntöttek, és hogyan ért véget a történet. A folytatás ebből tudja, mi történt korábban.'
        ),
        block(
          'export',
          'Mit ad tovább a kampány?',
          'A Kampány adatainál, az exportált jelzők között sorold fel, mely döntések számítanak a folytatásban. Írj melléjük rövid, érthető leírást is, hogy más szerzők is tudják, mit jelentenek. A befejezést a végkifejletek feltételei döntik el.'
        ),
        block(
          'import',
          'Korábbi krónika átvétele',
          'Az importnál megadod a korábbi kampányt, és hogy melyik jelzője milyen néven jöjjön át. Azt is beállíthatod, hogy a hősök is átjöjjenek-e, és kötelező-e a krónika. Kötelező import esetén a folytatás csak akkor indítható, ha a játékos befejezte az előzményt.'
        )
      ]
    },
    {
      id: 'kompatibilitas',
      title: 'Verziókompatibilitás',
      blocks: [
        block(
          'verziok',
          'Három verziószám',
          'A formatVersion a kampányformátum verziója, jelenleg 1.0. Az engineVersion azt mutatja, a játék melyik verziójával készült a csomag. Az engineMinVersion és az engineMaxVersion azt adja meg, melyik verziókkal működik; az utóbbi el is maradhat.'
        ),
        block(
          'allapotok',
          'Mit jelentenek a színek?',
          'Zöld: a csomag a játék mostani verziójával készült. Sárga: másik verzióval készült, de valószínűleg működik. Piros: a mostani verzióval nem használható, ezért a játék nem tölti be.'
        ),
        block(
          'beta',
          'Változások a béta alatt',
          'A játék még készül, ezért egy frissítés után előfordulhat, hogy egy régebbi csomagot frissíteni kell. Ilyenkor a játék megmondja, melyik verzióhoz készült a csomag. Nyisd meg a szerkesztőben, javítsd ki a hibákat, és exportáld újra.'
        )
      ]
    },
    {
      id: 'assetek',
      title: 'Saját fájlok és licencek',
      blocks: [
        block(
          'formatumok',
          'Mit tölthetsz fel?',
          `Ezeket a fájltípusokat töltheted fel: ${ALLOWED_ASSET_EXTENSIONS.join(', ')}. SVG-t és programkódot tartalmazó fájlt biztonsági okból nem. A szerkesztő a fájlok tartalmát is ellenőrzi, nem csak a nevüket.`
        ),
        block(
          'licencek',
          `Licencek: ${ASSET_LICENSES.join(' és ')}`,
          'Csak olyan fájlt tölts fel, amelyet jogosan terjeszthetsz. Mindegyikhez add meg a forrást, a szerzőt és a licencet. A CC0-1.0 szerint bárki szabadon használhatja. A CC-BY-SA-4.0 szerint a szerzőt fel kell tüntetni, és az átdolgozást is ugyanígy kell megosztani. Nyilatkozat nélkül nem exportálhatsz.'
        ),
        block(
          'kepek',
          'Borítókép és térképháttér',
          'A borító 1200 × 554, a térkép háttere 1280 × 720 képpontos. Nagyobb képet is feltölthetsz: a vágóval kiválasztod a részletet, a szerkesztő pedig kicsinyíti és tömöríti. Ha képgenerátort használsz, a „Prompt-sablon” doboz kész leírást ad hozzá. Felirat ne legyen a képen.'
        )
      ]
    },
    {
      id: 'megosztas',
      title: 'Megosztás',
      blocks: [
        block(
          'maguspack',
          'A .maguspack fájl',
          'A Projekt menüben válaszd az „Exportálás (.maguspack)” pontot, és küldd el a letöltött fájlt annak, akivel meg szeretnéd osztani. A játékban a közösségi kampányoknál, a szerkesztőben a Projekt menüből tölthető be.'
        ),
        block(
          'proba',
          'Próbajáték megosztás nélkül',
          'A próbajáték a te böngésződben marad, senki más nem látja. Mindig a kampány mostani állapotával indul, a saját képeiddel együtt.'
        ),
        block(
          'kozosseg',
          'Közösségi kampánytár',
          'Ha a kampánytár elérhető, exportálás után közzé is teheted a csomagot. Ehhez becenevet kell megadnod, és nyilatkoznod kell a jogokról. A csomag jóváhagyás után jelenik meg a többi játékosnál.'
        )
      ]
    },
    {
      id: 'ai-ugynok',
      title: 'AI-ügynök',
      blocks: [
        block(
          'agents',
          'Mi az AGENTS.md?',
          'Útmutató a saját AI-ügynöködnek (Claude Code, Gemini CLI vagy Codex CLI): leírja, hogyan telepítse a szerkesztő helyi változatát, és hogyan készítsen vele kampányt. A Súgó menü „AI asszisztens” pontjában töltheted le.'
        ),
        block(
          'munkafolyamat',
          'Hogyan dolgozz az ügynökkel?',
          'Mondd el neki, milyen kampányt szeretnél. Az ügynök ugyanazt a kampányt szerkeszti, amelyet te is látsz a helyi szerkesztőben, és a lépéseit visszavonhatod. Kérd meg, hogy a végén ellenőrizze a hibákat, futtassa le a verifikálót, játsszon végig minden küldetést, és csak utána exportálja a kampányt.'
        ),
        block(
          'mcp',
          'A két kapcsolat',
          'Az ügynök két MCP-szerverhez csatlakozik: a magus-editor a szerkesztő, a magus-play pedig a játék. Mindkettő a te gépeden fut. A böngészős szerkesztőhöz nem lehet ügynököt csatlakoztatni.'
        )
      ]
    }
  ];
  return chapters;
}

