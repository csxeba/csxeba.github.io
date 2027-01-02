import { el } from './dom.js';

const entry = (title, explanation, example) => ({ title, explanation, example });

export const CONDITION_HELP = {
  always: entry(
    'Mindig',
    'Az „igaz” érték mindig teljesül, a „hamis” soha. Hamisra állítva ideiglenesen kikapcsolhatsz vele egy ágat.',
    'A félkész titkos járatot „hamis” értékkel zárod le, amíg meg nem írod a folytatását.'
  ),
  flag: entry(
    'Jelző beállítva',
    'Akkor teljesül, ha a megadott világjelző be van állítva. A jelzők a játékosok döntéseit és a történteket jegyzik meg.',
    'A rejtett átjáró csak akkor látszik, ha a „térkép megvan” jelző már be van állítva.'
  ),
  not_flag: entry(
    'Jelző nincs beállítva',
    'Akkor teljesül, ha a megadott világjelző nincs beállítva. Olyan dolgokhoz való, amelyek csak egy esemény előtt érhetők el.',
    'A kapuőrt addig lehet megvesztegetni, amíg a „riadó” jelző nincs beállítva.'
  ),
  var_eq: entry(
    'Változó egyenlő',
    'Akkor teljesül, ha a változó értéke pontosan a megadott érték.',
    'Ha az „útvonal” változó értéke „pince”, a kém a pincéről kezd beszélni.'
  ),
  var_gte: entry(
    'Változó legalább',
    'Akkor teljesül, ha a számváltozó eléri a megadott értéket. Számlálókhoz való.',
    'Ha a „bizalom” változó legalább 3, a kereskedő átadja a kulcsot.'
  ),
  has_item: entry(
    'Van ilyen tárgy',
    'Akkor teljesül, ha a csapatnál van a megadott tárgy.',
    'A hátsó kamra ládája csak a bronzkulccsal nyitható.'
  ),
  not_has_item: entry(
    'Nincs ilyen tárgy',
    'Akkor teljesül, ha a megadott tárgy nincs a csapatnál.',
    'Amíg nincs náluk a pecsét, a hivatalnok szóba sem áll velük.'
  ),
  party_has_race: entry(
    'Van a csapatban ilyen fajú hős',
    'Akkor teljesül, ha a csapat legalább egy cselekvőképes tagja a megadott fajhoz tartozik.',
    'Ha van a csapatban elf, az erdei őrszem leereszti az íját.'
  ),
  party_low_hp: entry(
    'Valaki súlyosan sebesült',
    'Az „igaz” érték akkor teljesül, ha a csapat valamelyik élő tagjának legfeljebb az életerőpontjai fele van meg. A „hamis” érték ennek az ellenkezője.',
    'A javasasszony csak akkor ajánlja fel a segítségét, ha valaki súlyosan sebesült.'
  ),
  party_at_least: entry(
    'Legalább ennyi hős',
    'Akkor teljesül, ha legalább ennyi eszméleténél lévő hős van a pályán. Az érték 1 és 6 között lehet.',
    'A kőlapot csak akkor lehet elmozdítani, ha legalább három hős ott van.'
  ),
  party_level_gte: entry(
    'A csapat szintje legalább',
    'Kampányban a főhős szintjét nézi, önálló küldetésben a csapat legmagasabb szintjét.',
    'A rendfőnök csak legalább 3. szintű főhősre bízza rá a küldetést.'
  ),
  not_in_combat: entry(
    'Nincs harc',
    'Az „igaz” érték akkor teljesül, ha éppen nem folyik harc.',
    'A könyvespolcot csak harcon kívül lehet átkutatni.'
  ),
  in_combat: entry(
    'Harc folyik',
    'Az „igaz” érték akkor teljesül, ha éppen harc folyik.',
    'A csillárt csak harc közben érdemes és lehet a támadókra ejteni.'
  ),
  guard_defeated: entry(
    'Őr legyőzve',
    'Akkor teljesül, ha a megadott őrt a csapat már ártalmatlanná tette: meghalt, harcképtelen, csapdába esett vagy megadta magát.',
    'A cella ajtaja kinyitható, ha a börtönőr már nem áll az útjukban.'
  ),
  not_guard_defeated: entry(
    'Őr még talpon',
    'Akkor teljesül, ha a megadott őrt még nem győzték le.',
    'Amíg a kapuőr talpon van, az inas nem mer beszélni.'
  ),
  guard_dead: entry(
    'Őr halott',
    'Akkor teljesül, ha a megadott őr meghalt. Ha csak harcképtelen vagy elfogták, nem teljesül.',
    'Ha a zsoldosvezér meghalt, az özvegye bosszút esküszik.'
  ),
  guard_trapped: entry(
    'Őr csapdában vagy fogságban',
    'Akkor teljesül, ha a megadott őr csapdába esett vagy megadta magát.',
    'A verembe zuhant őr kihallgatható, és elárulja, hol a kulcs.'
  ),
  sensed: entry(
    'Őr észlelve',
    'Akkor teljesül, ha a hősök észrevették vagy meghallották a megadott őrt. Azt nem nézi, hogy az őr észrevette-e őket.',
    'Ha meghallják az ajtó mögött járkáló őrt, választhatják a kerülőutat.'
  ),
  conscious: entry(
    'A hős magánál van',
    'Akkor teljesül, ha a megadott hős a pályán van és cselekvőképes.',
    'A pap csak akkor olvassa fel a feliratot, ha magánál van.'
  ),
  completed: entry(
    'Küldetés teljesítve',
    'Akkor teljesül, ha a kampányban már befejezték a megadott küldetést.',
    'A várkapu helyszíne az első küldetés után nyílik meg a térképen.'
  ),
  not_completed: entry(
    'Küldetés nincs teljesítve',
    'Akkor teljesül, ha a megadott küldetést még nem fejezték be.',
    'A fogadós csak a pincebeli kaland előtt panaszkodik a patkányokra.'
  ),
  completed_count: entry(
    'Legalább ennyi küldetés teljesítve',
    'Akkor teljesül, ha a felsorolt küldetések közül legalább ennyi kész van.',
    'Ha a három nyomozásból kettő kész, megnyílik a gyanúsított háza.'
  ),
  roster_has: entry(
    'A hős a csapathoz tartozik',
    'Akkor teljesül, ha a megadott hős a kampánybeli csapat tagja, akkor is, ha ebbe a küldetésbe nem jött el.',
    'Ha az íjászlányt korábban felvették, a testvére bízik bennük.'
  ),
  hero_class_in: entry(
    'A főhős kasztja',
    'Akkor teljesül, ha a főhős kasztja szerepel a felsoroltak között.',
    'A tűzvarázsló főhős felismeri a padlóba vésett mágikus kört.'
  ),
  all: entry(
    'Mind teljesül',
    'Akkor teljesül, ha a csoport minden feltétele igaz.',
    'A kapu akkor nyitható, ha náluk a kulcs, és a kapuőrt is legyőzték.'
  ),
  any: entry(
    'Bármelyik teljesül',
    'Akkor teljesül, ha a csoport legalább egy feltétele igaz.',
    'A kereskedő akkor segít, ha náluk a pecsétes levél, vagy ha korábban megmentették a fiát.'
  ),
  karma_gte: entry(
    'Jellem legalább',
    'Akkor teljesül, ha a jellem a választott tengelyen eléri a megadott értéket. A pozitív érték a Rend, illetve az Élet felé mutat.',
    'Ha a Rend–Káosz érték legalább 20, a templomőr kérdés nélkül beengedi őket.'
  ),
  karma_lte: entry(
    'Jellem legfeljebb',
    'Akkor teljesül, ha a jellem a választott tengelyen nem nagyobb a megadott értéknél. A negatív érték a Káosz, illetve a Halál felé mutat.',
    'Ha az Élet–Halál érték legfeljebb -10, a nekromanta maga közé valónak tartja a hőst.'
  ),
  alignment_first: entry(
    'A jellem első összetevője',
    'Akkor teljesül, ha a jellem erősebbik, első összetevője a megadott érték.',
    'Ha az első összetevő a Rend, a városőrség kapitánya megbízik a hősben.'
  ),
  alignment_has: entry(
    'A jellemben szerepel',
    'Akkor teljesül, ha a megadott összetevő szerepel a jellemben, akár az első, akár a második helyen.',
    'Ha a jellemben ott van az Élet, a gyógyító ingyen ellátja a hőst.'
  )
};

export const EFFECT_HELP = {
  set_flag: entry(
    'Jelző beállítása',
    'Beállít egy világjelzőt, amelyre a későbbi feltételek hivatkozhatnak. Hamis értékkel törölheted is.',
    'A hős elengedi a tolvajt, és beáll a „tolvaj szabad” jelző. A tolvaj a következő küldetésben viszonozza a szívességet.'
  ),
  clear_flag: entry(
    'Jelző törlése',
    'Törli a megadott világjelzőt. Akkor használd, ha egy állapot már nem érvényes.',
    'Ha a hősök lefújják a riasztást, törlődik a „riadó” jelző.'
  ),
  set_var: entry(
    'Változó beállítása',
    'A megadott értékre állít egy változót, amely szám, szöveg vagy igaz–hamis érték lehet.',
    'A hősök a pincén át indulnak, ezért az „útvonal” változó értéke „pince” lesz.'
  ),
  inc_var: entry(
    'Változó növelése',
    'A megadott mennyiséggel növeli a számváltozót. Ha nem adsz meg mennyiséget, eggyel nő.',
    'Minden meggyőző érv után eggyel nő a „bizalom” változó.'
  ),
  add_item: entry(
    'Tárgy adása',
    'A csapat megkapja a küldetés egyik tárgyát. Ugyanabból a tárgyból egyszerre csak egy lehet náluk.',
    'A ládából előkerül a bronzkulcs, amely a hátsó ajtót nyitja.'
  ),
  remove_item: entry(
    'Tárgy elvétele',
    'Elveszi a megadott tárgyat a csapattól.',
    'A hivatalnok elveszi a pecsétes levelet, és átadja a menlevelet.'
  ),
  add_potion: entry(
    'Ital adása a cselekvő hősnek',
    'Az a hős kapja az italt, aki a hatást kiváltotta. Megadhatod az ital fajtáját és a darabszámot.',
    'A gyógyító hálából egy kis gyógyitalt nyom a hős kezébe.'
  ),
  add_silver: entry(
    'Ezüst adása',
    'Ennyi ezüsttel nő a csapat pénze. Negatív értékkel el is vehetsz belőle.',
    'A láda alján húsz ezüst lapul.'
  ),
  add_gold: entry(
    'Arany adása',
    'Ennyi arannyal nő a csapat pénze. Negatív értékkel el is vehetsz belőle.',
    'A megbízó a munka végén két aranyat számol ki az asztalra.'
  ),
  heal_fp: entry(
    'Fp gyógyítása',
    'Visszaad a cselekvő hősnek a megadott mennyiségű fájdalomtűrés pontot (Fp), legfeljebb a maximumáig. Az életerőpontokat (Ép) nem gyógyítja.',
    'A forrás hideg vize felfrissíti a hőst: 10 Fp-t kap vissza.'
  ),
  damage_fp: entry(
    'Fp-sebzés',
    'Levon a cselekvő hőstől a megadott mennyiségű fájdalomtűrés pontot (Fp). Legalább 1 Fp mindig marad, ezért ettől senki sem ájul el.',
    'A rozsdás rugó a hős kezére csapódik: 5 Fp-t veszít.'
  ),
  apply_status: entry(
    'Állapot a cselekvő hősre',
    'Állapotot ad a cselekvő hősnek. Kétféle lehet: gyomorrontás vagy spicces.',
    'A harmadik kupa bor után a hős spicces lesz.'
  ),
  unlock_door: entry(
    'Ajtó zárjának nyitása',
    'Kinyitja az ajtó zárját. Maga az ajtó csukva marad, de már bárki kinyithatja.',
    'A hős meghúzza a falikart, és a szomszéd ajtóban kattan a zár.'
  ),
  lock_door: entry(
    'Ajtó bezárása',
    'Becsukja és újra zárttá teszi a megadott ajtót.',
    'Az utolsó hős mögött bevágódik a tölgyfa ajtó, és a zár is rákattan.'
  ),
  open_door: entry(
    'Ajtó kinyitása',
    'Kitárja a megadott ajtót, akkor is, ha zárva volt.',
    'A rejtett kapcsolótól hangtalanul kitárul a könyvtár ajtaja.'
  ),
  alert_guards: entry(
    'Őrök riasztása',
    'Riasztja a jelenet összes őrét. Ha helyet is megadsz, oda indulnak.',
    'Megszólal a vészharang, és a folyosó őrei a torony felé futnak.'
  ),
  open_secret_wall: entry(
    'Titkos fal megnyitása',
    'Megnyitja a megadott titkos falat, így a mögötte lévő rész is járható lesz.',
    'A hős kihúzza a vörös könyvet, és a kandalló mellett félrecsúszik a fal.'
  ),
  open_grates: entry(
    'Csapda kinyitása',
    'Megnyitja a padló rácsát a megadott csapdánál. Aki őrként rajta áll, csapdába esik. Ilyenkor jelzőt is beállíthat, és külön szöveget adhatsz arra, ha nem állt ott senki.',
    'A hős meghúzza a kart, a rács megnyílik, és az őr a verembe zuhan.'
  ),
  join_full_party: entry(
    'A teljes csapat csatlakozik',
    'A küldetésre kiválasztott, de eddig távol maradt hősök is a pályára lépnek. Az útitársakra nem vonatkozik.',
    'A felderítő jelt ad, és a kapun kívül várakozó társai is bejönnek.'
  ),
  join_companion: entry(
    'Útitárs csatlakozik',
    'A küldetés egyik útitársa megjelenik a pályán, a megadott mezőn. Azt is beállíthatod, hogy eszméletlen legyen.',
    'A kiszabadított kovácslegény a cella ajtajában csatlakozik a csapathoz.'
  ),
  spawn_encounter: entry(
    'Harc indítása (még nem működik)',
    'A motor ezt a hatást még nem támogatja, ezért ne használd. Harcot a jelenet harci eseményével indíthatsz.',
    'Ha a kapu kinyitása után harcot szeretnél, tégy harci eseményt a kapu mögötti mezőkre.'
  ),
  surrender_enemy: entry(
    'Ellenfél megadja magát',
    'A megadott ellenfél leteszi a fegyvert, és legyőzöttnek számít. A testtartását is beállíthatod, ekkor fogolyként a pályán marad.',
    'A hős meggyőzi a zsoldost, aki térdre ereszkedik, és az életéért könyörög.'
  ),
  hint: entry(
    'Tipp megjelenítése',
    'Címmel és szöveggel ellátott tippet mutat a játékosnak.',
    'Az első csapda előtt megjelenik egy tipp a padló figyeléséről.'
  ),
  bark: entry(
    'Rövid szöveg',
    'Rövid szöveget mutat párbeszédablak nélkül.',
    'A láda kinyitásakor ez jelenik meg: „Por, pókháló és egy bronzkulcs.”'
  ),
  shift_karma: entry(
    'Jellem eltolása',
    'A Rend–Káosz vagy az Élet–Halál tengelyen mozdítja el a jellemet. A pozitív szám a Rend és az Élet, a negatív a Káosz és a Halál felé visz. Csak kampányban használható.',
    'A hős megkegyelmez a fogolynak, ezért a jelleme 5 ponttal az Élet felé tolódik.'
  ),
  add_tp: entry(
    'Tapasztalati pont adása',
    'Tapasztalati pontot ad a csapatnak vagy egy megadott hősnek. Csak kampányban használható.',
    'A hősök vér nélkül szerzik vissza az ereklyét, ezért külön 30 Tp-t kapnak.'
  ),
  open_service: entry(
    'Szolgáltatás megnyitása',
    'Megnyitja egy NPC szolgáltatását, például a kereskedő boltját vagy a gyógyítást. Az NPC-nél előbb be kell állítanod a szolgáltatást.',
    'A beszélgetés végén a kereskedő megmutatja az áruit.'
  ),
  drain_pool: entry(
    'Erőforrás elapasztása',
    'Nullára csökkenti a cselekvő hős manáját, kegypontjait vagy pszi-pontjait, és a küldetés végéig nem is töltődnek vissza.',
    'A hős megérinti az átkozott oltárt, és elveszíti az összes manáját.'
  )
};

export const HELP_ENTRIES = {
  ...Object.fromEntries(Object.entries(CONDITION_HELP).map(([key, value]) => [`condition:${key}`, value])),
  ...Object.fromEntries(Object.entries(EFFECT_HELP).map(([key, value]) => [`effect:${key}`, value])),
  'campaign.exports': entry(
    'Exportált jelzők',
    'Azok a világjelzők, amelyeket a kampány a folytatásának átad. A végén a krónikába kerülnek.',
    'A „herceg él” jelzőt exportálod, így a folytatás tudja, hogy a hősök megmentették a herceget.'
  ),
  'campaign.imports': entry(
    'Előzmény krónikák importja',
    'Itt adhatod meg, melyik korábbi kampány krónikájából vesz át jelzőket és hősöket ez a kampány. Ha az import kötelező, a kampány csak a krónikával indítható.',
    'A folytatás átveszi az első kampányból a „herceg él” jelzőt és a hősöket.'
  ),
  when: entry(
    'Feltétel',
    'Ettől függ, hogy az elem megjelenik-e, illetve használható-e. Ha üresen hagyod, mindig érvényes.',
    'A láda csak akkor nyitható ki, ha a csapatnál van a bronzkulcs.'
  ),
  effects: entry(
    'Hatások',
    'Ezek történnek az esemény után, felülről lefelé sorban: például jelző áll be, vagy a csapat tárgyat kap.',
    'A hős elfogadja az alkut: megkapja a kulcsot, és beáll a „megegyeztek” jelző.'
  ),
  'goal-kinds': entry(
    'A cél fajtája',
    'Négyféle cél van: legyőzni minden ellenfelet, kitartani adott számú körig, elérni egy mezőt, vagy használni valamit, például egy kart. A használathoz több környi munkát is előírhatsz.',
    'A csapatnak öt körig kell tartania a hidat, amíg megjön az erősítés.'
  ),
  goals: entry(
    'Harci célok',
    'Ezekkel nyerhető meg a harc. Ha több célt adsz meg, bármelyik teljesítése elég. Cél nélkül minden ellenfelet le kell győzni.',
    'A hősök legyőzhetik az összes őrt, de az is elég, ha elérik a hátsó kaput.'
  ),
  waves: entry(
    'Hullámok',
    'A harc közben érkező szereplők. Megadhatod, melyik körben, melyik oldalon és hol lépnek be. A legkorábbi lehetőség a második kör.',
    'A harmadik körben két zsoldos ront be a hátsó ajtón.'
  ),
  intervener: entry(
    'Beavatkozó szereplő',
    'Olyan NPC, aki nem harcol, de a megadott körökben beavatkozik: kaput nyit, vagy egy hatalmi szóval egy egész területre hat.',
    'A főpap a harmadik körben kimond egy szót, és a közelében mindenki megtántorodik.'
  ),
  assets: entry(
    'Saját fájlok',
    'Képet (webp, png, jpg), hangot (ogg, mp3) és 3D modellt (glb) tölthetsz fel. Az SVG és a programkód tiltott. Egy fájl legfeljebb 2 MB, egy kampányban legfeljebb 50 fájl lehet. A túl nagy képet a vágó lekicsinyíti.',
    'Borítóképnek feltöltöd a várról készült rajzodat, és a vágóval beállítod, melyik része látsszon.'
  ),
  'asset-license': entry(
    'A saját fájlok licence',
    'Minden feltöltött fájlhoz meg kell adnod a forrást, a szerzőt és a licencet, és nyilatkoznod kell, hogy jogosan használod. CC0-1.0 vagy CC-BY-SA-4.0 licencet választhatsz.',
    'A borítót te rajzoltad: szerzőnek magadat írod be, forrásnak azt, hogy saját munka, licencnek pedig a CC-BY-SA-4.0-t.'
  ),
  preview: entry(
    'Próbajáték',
    'Új lapon megnyitja a játékot a kampány mostani állapotával. Semmit nem tesz közzé.',
    'A Gráfban kijelölöd a csata jelenetét, és a „Próbajáték innen” gombbal egyből ott kezdesz.'
  )
};

let activeHelp = null;
let helpSequence = 0;

function doc() {
  return globalThis.document;
}

function inside(node, target) {
  for (let at = target; at; at = at.parentElement) {
    if (at === node) return true;
  }
  return false;
}

export function closeHelp({ restoreFocus = true } = {}) {
  if (!activeHelp) return;
  const { popover, trigger, onKey, onPointer } = activeHelp;
  const documentNode = doc();
  documentNode?.removeEventListener?.('keydown', onKey);
  documentNode?.removeEventListener?.('mousedown', onPointer);
  popover.remove();
  trigger.setAttribute('aria-expanded', 'false');
  trigger.removeAttribute('aria-controls');
  trigger.removeAttribute('aria-describedby');
  activeHelp = null;
  if (restoreFocus) trigger.focus?.();
}

function place(popover, trigger) {
  const rect = trigger.getBoundingClientRect?.();
  if (!rect || !popover.style) return;
  const width = globalThis.window?.innerWidth ?? 1024;
  const height = globalThis.window?.innerHeight ?? 768;
  popover.style.left = `${Math.max(8, Math.min(rect.left, width - 372))}px`;
  popover.style.top = `${Math.max(8, Math.min(rect.bottom + 8, height - 220))}px`;
}

export function openHelp(trigger, key) {
  const content = HELP_ENTRIES[key];
  const documentNode = doc();
  if (!content || !documentNode) return;
  if (activeHelp?.trigger === trigger) {
    closeHelp();
    return;
  }
  closeHelp({ restoreFocus: false });
  helpSequence += 1;
  const id = `help-popover-${helpSequence}`;
  const popover = el('div', {
    className: 'help-popover',
    id,
    role: 'dialog',
    'aria-modal': 'false',
    'aria-labelledby': `${id}-title`,
    'aria-describedby': `${id}-text`,
    tabindex: '-1',
    'data-help-key': key
  });
  const close = el('button', { type: 'button', className: 'help-close', 'aria-label': 'Súgó bezárása' }, '✕');
  const head = el('div', { className: 'help-popover-head' });
  head.append(el('h3', { className: 'help-title', id: `${id}-title` }, content.title), close);
  popover.append(
    head,
    el('p', { className: 'help-text', id: `${id}-text` }, content.explanation),
    el('p', { className: 'help-example' }, `Példa: ${content.example}`)
  );
  documentNode.body.append(popover);
  trigger.setAttribute('aria-expanded', 'true');
  trigger.setAttribute('aria-controls', id);
  trigger.setAttribute('aria-describedby', id);
  const onKey = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault?.();
    closeHelp();
  };
  const onPointer = (event) => {
    if (inside(popover, event.target) || inside(trigger, event.target)) return;
    closeHelp({ restoreFocus: false });
  };
  documentNode.addEventListener('keydown', onKey);
  documentNode.addEventListener('mousedown', onPointer);
  close.addEventListener('click', () => closeHelp());
  activeHelp = { popover, trigger, onKey, onPointer };
  place(popover, trigger);
  close.focus?.();
}

export function helpButton(key, { label = null } = {}) {
  const content = HELP_ENTRIES[key];
  const trigger = el('button', {
    type: 'button',
    className: 'help-button',
    'aria-label': label ?? `Súgó: ${content?.title ?? key}`,
    'aria-haspopup': 'dialog',
    'aria-expanded': 'false',
    'data-help-key': key
  }, '?');
  trigger.addEventListener('click', (event) => {
    event.preventDefault?.();
    event.stopPropagation?.();
    openHelp(trigger, key);
  });
  return trigger;
}

export function helpEntry(key) {
  return HELP_ENTRIES[key] ?? null;
}
