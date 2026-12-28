export const ATTRIBUTE_LORE = {
  strength: {
    title: "Erő",
    summary: "Fizikai erő és teherbírás.",
    mechanics:
      "Növeli a közelharci Támadóértéket és a fegyversebzést, emellett nehéz felszerelések forgatásához szükséges.",
  },
  endurance: {
    title: "Állóképesség",
    summary: "Testi szívósság és kimerüléssel szembeni ellenállás.",
    mechanics:
      "Meghatározza a Fájdalomtűrés-pontok alapját és a tartós megterhelés próbáit.",
  },
  speed: {
    title: "Gyorsaság",
    summary: "Mozgékonyság és reakcióidő.",
    mechanics:
      "Beleszámít a Kezdő-, Támadó- és Védőértékbe, valamint a harctéri mozgásba.",
  },
  dexterity: {
    title: "Ügyesség",
    summary: "Finommozgás, kéz–szem összhang és egyensúly.",
    mechanics:
      "Javítja a Támadó-, Védő- és Célzóértéket, valamint több alvilági és akrobatikus képzettséget.",
  },
  health: {
    title: "Egészség",
    summary: "A szervezet ellenállása sebekkel, mérgekkel és betegségekkel szemben.",
    mechanics: "Közvetlenül meghatározza a maximális Életerő-pontokat (Ép).",
  },
  willpower: {
    title: "Akaraterő",
    summary: "Lelki tartás, önfegyelem és kitartás.",
    mechanics:
      "Adja a Fájdalomtűrés-pontok másik alapját és a Mentális Mágiaellenállás alapértékét.",
  },
  perception: {
    title: "Érzékelés",
    summary: "Éberség, megfigyelőképesség és célérzék.",
    mechanics:
      "Növeli a Kezdő- és Célzóértéket, segíti a rejtett veszélyek felismerését.",
  },
  charisma: {
    title: "Karizma",
    summary: "Kisugárzás, fellépés és meggyőzőerő.",
    mechanics: "A társas helyzetekben, vezetésben és szociális képzettségeknél számít.",
  },
  intelligence: {
    title: "Intelligencia",
    summary: "Észjárás, tanulási képesség és műveltség.",
    mechanics: "Befolyásolja az induló képzettségpontokat és a pszi-erőforrás alapját.",
  },
  astral: {
    title: "Asztrál",
    summary: "Érzelmi egyensúly és lelki stabilitás.",
    mechanics:
      "Meghatározza az Asztrális Mágiaellenállás alapértékét, amely a tudatra és indulatokra ható mágiától véd.",
  },
};

export const COMBAT_VALUE_LORE = {
  ke: {
    title: "Kezdőérték",
    short: "KÉ",
    summary:
      "A harci kör cselekvési sorrendjét dönti el a kezdeményező dobással (k10) együtt.",
    formula: "Gyorsaság + Érzékelés + HM + fegyver és képzettség módosítók",
  },
  te: {
    title: "Támadóérték",
    short: "TÉ",
    summary:
      "A közelharci találat esélyét méri a k100-as támadódobáshoz adva az ellenfél Védőértékével szemben.",
    formula:
      "Erő + Gyorsaság + Ügyesség + HM + fegyver és képzettség módosítók",
  },
  ve: {
    title: "Védőérték",
    short: "VÉ",
    summary:
      "A kitérés és hárítás hatékonysága; ezt kell meghaladnia az ellenfél támadódobásának a találathoz.",
    formula:
      "60 + Gyorsaság + Ügyesség + HM + fegyver, pajzs és képzettség módosítók",
  },
  ce: {
    title: "Célzóérték",
    short: "CÉ",
    summary:
      "A távolsági és hajítófegyverek pontosságát fejezi ki célzó dobáskor.",
    formula: "Ügyesség + Érzékelés + HM + fegyver és képzettség módosítók",
  },
};

export const KAP_LORE = {
  title: "Karakteralkotó pontok (KAP)",
  summary:
    "Minden szinten egy alap KAP-keretből fejlesztheted a karakter harcértékeit, Fp-jét, képzettségeit és mágikus vagy pszi tartalékait. Az 1. szinten hátterekre elköltött pontok tartósan csökkentik a későbbi szinteken elosztható keretet.",
};

export const MAGIC_RESISTANCE_LORE = {
  title: "Mágiaellenállás (ME)",
  astral:
    "Az Asztrális ME (AME) az érzelmekre és indulatokra ható mágikus vagy pszi behatásokkal szembeni védelem; alapja az Asztrál tulajdonság, amelyet pajzsok és aktív hatások növelhetnek.",
  mental:
    "A Mentális ME (MME) a gondolatokat és akaratot befolyásoló hatások ellen véd; alapja az Akaraterő, amelyet pajzsok és fohászok erősíthetnek.",
};

export const SKILL_GRAPH_LORE = {
  title: "Képzettség – Tulajdonság függőségek",
  summary:
    "A képzettségek elsajátítását és fokát a hozzájuk rendelt fő tulajdonságok határozzák meg. Egy képzettség 4. fokának elérésekor a hozzá tartozó fő tulajdonságok egyike +1-gyel növelhető.",
};

export function attributeLore(id) {
  return ATTRIBUTE_LORE[id] ?? null;
}

export function combatValueLore(id) {
  return COMBAT_VALUE_LORE[id] ?? null;
}
