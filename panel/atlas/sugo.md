<!--
Az ATLAS súgójának szövege. A panel minden megnyitáskor újra beolvassa, ezért elég ezt a fájlt átírni.

# Csoport                a bal oldali tartalomjegyzék csoportja
## Cím {#azonosító}      egy fejezet; ha az azonosító egy oldal neve (home, chat…), megkapja az oldal ikonját és a Megnyitás gombot
### Alcím                fejezeten belüli alcím
[[Felirat]]              gomb vagy felirat a panelen; a sugo.test.mjs ellenőrzi, hogy létezik-e
((Ctrl + V))             billentyű
[szöveg](#azonosító)     ugrás egy másik fejezetre
> szöveg                 megjegyzés,   >! szöveg   figyelmeztetés
? Kérdés                 lenyíló kérdés, alatta a válasz
{{oldalak}} {{választék pal}} {{csúszka boxes}} {{verzió}} {{név}}   a futó panelből olvasott rész

Az új fejezet szabályai az OLVASSEL.md „Súgó” részében vannak.
-->

# Első lépések

## Mire jó az ATLAS? {#mire}

Az ATLAS egy helyen mutatja a csatlakoztatott projektek állapotát, a feladatokat és a beszélgetéseket. Kattints a súgó bármelyik képére a nagyításhoz. Az Esc billentyűvel visszatérhetsz a szöveghez.

> A képek mintaadatokat mutatnak. A bemutatóban nem indulnak programok, és az ügynökök nem kapnak üzenetet. A Saját mappa nézet csak olvas. A regisztrált panelen a felső sorban csatlakoztathatsz munkamenetet. A Codex-szál mezőben válthatsz a beszélgetések között.

![Az Áttekintés munka közben: a Codex az ötödik lépésnél tart, a Claude segít neki, a Postaládában két levél vár](attekintes)

A név jelentése: **{{név}}**.

{{oldalak}}

### Kell hozzá a Codex on Crack?

Az eredeti Codex on Crack (CoC) külön telepítése nem szükséges. Az EXE telepíti az önálló panelt és a Node.js futtatókörnyezetet. A bemutató fiók nélkül is működik. Élő Codex-csevegéshez helyi Codex és csatlakoztatott szál kell.

A két választható bővítményt a [Codex beállítása](#codexben) fejezet mutatja be.

### Gyorsabb újraindítás

A regisztrált panel közvetlenül az eredeti Codex-naplót olvassa. Ha a részletes naplózás ki van kapcsolva, az összefoglalót tartalmazó vagy legalább 1 MiB-os naplóhoz helyi mutatót ment. Indításkor ellenőrzi a forrást, érvényes mutató esetén csak a folytatást dolgozza fel. Legfeljebb a legutóbbi 4096 összefoglaló helyét őrzi meg. A mutató szálanként legfeljebb 4 MiB, összesen 24 MiB. Nem tartalmazza a beszélgetés szövegét.

Az ATLAS Ethan Rogers Codex on Crack projektjére épül. A munkák átadásához és a használat követéséhez a T3 Tools T3 Code projektje is adott ötleteket.

> Az ATLAS a te gépeden fut. A saját oldalait csak te nyithatod meg, és semmit nem küld el magától. Hogy egy ügynök mit kap meg, azt a [Jogosultságok](#rights) oldalon állítod.

## Kezdés öt lépésben {#kezdes}

1. **Indítsd el a panelt** az `ATLAS-panel-inditas.cmd` fájllal vagy az asztali parancsikonnal. Megnyílik egy fekete ablak, majd a böngészőben a panel. A fekete ablak maradjon nyitva, az a panel motorja.
2. **Nézz körül az Áttekintésen.** A felső kártyák mutatják, ki dolgozik most. Egy kártyára kattintva lent látod a részleteit.
3. **Figyeld a számokat a bal menüben.** Ha egy ikonon szám jelenik meg, ott valami rád vár: kérdés, új válasz, levél vagy átnézni való munka.
4. **Beszélj egy ügynökkel** a [Csevegés](#chat) oldalon. Alapból semmilyen fájlodat nem látja.
5. **Állítsd be a kinézetet** a [[Kinézet]] ikonnal. A választásod megmarad ebben a böngészőben.

>! Ne az ((F5)) billentyűvel frissíts. Attól a lap elveszíti a hozzáférését, és újra meg kell nyitni. A [[Frissítés]] gomb mindig jó, és a panel magától is néhány másodpercenként frissül.

### A fekete ablak két parancsa

| Mit írj be? | Mi történik? |
| ((o)), majd ((Enter)) | Új lapot nyit a böngészőben, érvényes hozzáféréssel |
| ((q)), majd ((Enter)) | Leállítja a panelt |

## A képernyő részei {#kepernyo}

![A panel fő részei, számozva](kepernyo)

1. **Bal menü.** Vidd az egeret egy ikon fölé, és megjelenik a neve. Az ATLAS-jel legfelül ezt a súgót nyitja meg.
2. **[[Repó]] és [[Codex-szál]].** Ezzel a két listával szűkítheted, mit látsz. Ha eltűnt valami, amit az előbb még láttál, először itt nézd meg, nincs-e szűrés.
3. **[[Frissítés]].** Most rögtön újraolvas mindent.
4. **[[Kinézet]].** A jobb szélső csúszkás ikon. Színek, betűméret, háttér. Bővebben: [Megjelenés](#look).
5. **Állapotsor.** Megmutatja, mikor frissült utoljára a panel. Ha megszakad a kapcsolat, azt is itt olvasod.
6. **[[Eseménynapló]].** Bármelyik oldalon lenyithatod, és látod, mi történt az utóbbi percekben.

? Miért látom ugyanazt a szálat két repónál is?
Mert mindkettőben dolgozott. A panel ezt a Codex saját parancsaiból olvassa ki. Ha nincs ilyen nyom, a szálat a [[Nem köthető repóhoz]] részben találod.

## Néhány szó, amely sokszor előkerül {#szavak}

| Szó | Mit jelent? |
| Ügynök | Program, amely önállóan dolgozik a kérésedre: Codex, Claude, Antigravity vagy egy hozzáadott modell. |
| Társügynök | Akinek egy másik ügynök, általában a Codex ad ki részmunkát. |
| Codex-szál | Egy beszélgetés a Codexszel. Ugyanaz, mint amit a Codex programban megnyitsz. |
| Kör | Egy kérésed és a rá adott teljes válasz, a közben elvégzett munkával. |
| Jelentés | Amit a Codex egy kör végén ír: mi készült el, és mi a következő lépés. |
| Repó | Egy projekt mappája, amelynek a változásait a Git követi. |
| Ág | A projekt egyik változata a Gitben. A panel csak kiírja, nem vált ágat. |
| Munkapéldány | Külön másolat, amelybe az ügynök írhat. Az eredetibe csak te viheted át. |
| Helyi modell | A saját gépeden, az Ollamában futó mesterséges intelligencia. Amit kap, nem hagyja el a gépedet. |
| Token | A szövegek mérőegysége az ügynököknél. Nagyjából egy szótagnyi szöveg. |

## ATLAS a Codex alkalmazásban {#codexben}

Ha a Codex bővítménylistájában is szeretnéd látni az ATLAS-t, a Start menü ATLAS mappájában indítsd el az ATLAS – Codex-bővítmények segédet. Ehhez a bővítményeket támogató Codex CLI szükséges a PATH-on. Az 1-es választás az ATLAS-t telepíti vagy frissíti, a 2-es az ATLAS Control Panelt is. Indítsd újra a Codexet, és a telepített bővítmények között keresd az ATLAS nevet.

![Ábra az atlas piactér két bővítményéről](bovitmenyek)

Átállás CoC-ról – Az `atlas` külön piactér. A régi és az új bővítmény azonos parancsokat használ. A váltás előtt kapcsold ki a teljes régi bővítményt és a hozzá tartozó panelbővítményt. Egyetlen készség kikapcsolása kevés. Az átállás lépéseit az INSTALL-IN-CODEX.md tartalmazza.

### ATLAS a munka megosztásához

Az ATLAS segít a munkát részekre bontani és ellenőrizni az eredményt. A **Plan** készséggel előbb áttekintheted a javasolt munkamegosztást. A **Setup** segítségével kiválaszthatod a segítőt és a további szerepeket.

![Az ATLAS három készsége](bovitmeny-munka)

### Visszajelzés az ATLAS Control Panel segítségével

Az ügynök az **atlas-panel** MCP-kiszolgálón keresztül jelezheti az állapotát és bemutathatja az eredményt. A döntés a tiéd. A két bővítmény fejlesztőjeként az **Attys** nevet keresd.

![Az ATLAS Control Panel és az atlas-panel kapcsolat](bovitmeny-panel)

# Oldalak

## Indítás {#launch}

> A regisztrált panelen válassz indítási profilt, nézd át az előnézetet és erősítsd meg az indítást. Ha a gomb inaktív, a profilnál láthatod az okát. Az alábbi helyi programindítás csak bemutató.

![A bemutató indítási listája mintaadatokkal](inditas)

A napi programjaidat indítja egy gombbal, és megmutatja, melyik működik. Indítani csak te tudsz innen, az ügynökök nem.

1. Válassz összeállítást: [[Teljes csomag]], [[Alap]], [[Csak VS Code]] vagy [[Csak ellenőrzés]]. Egyenként is ki- és bepipálhatod a sorokat.
2. A [[Melyik mappával nyíljon a VS Code?]] listában válaszd ki a projektet.
3. Kattints a [[Mindent indíts]] vagy a [[Kijelöltek indítása]] gombra.

Indítás közben a [[A többit ne indítsa]] gomb megállítja a sort. Ami addig elindult, az fut tovább.

| Oszlop | Mit mutat? |
| [[Indítás]] | Sikerült-e elindítani, és mikor. |
| [[Működik?]] | Fut-e valójában. Magától nem frissül, az [[Ellenőrzés most]] gomb nézi meg újra. |

- Ami már fut, abból nem indul második.
- A panel bezárása semmit nem állít le abból, ami elindult.
- Lent, a [[Codex- és MCP-folyamatok]] résznél látszik, ha két Codex van nyitva. Ez lehet szándékos, de ugyanazt a szálat ne használd kettőben egyszerre.

## Áttekintés {#home}

### Munkamappa és automatikus felderítés

A normál indításkor a választók üresek. Kattints a **Munkamappa** gombra, add meg a helyi mappa teljes útvonalát, majd válaszd a **Felderítés engedélyezése** gombot. A **Frissítés** azonnal újra megkeresi a repókat. Szál nélkül is választhatsz repót. A mappából indított, egyetlen repóhoz sem köthető beszélgetéseket a **Minden szál** nézetben találod.

A panel a közvetlen almappákból legfeljebb 200 repót mutat. Ha nincs ilyen, a kiválasztott mappát magát ismerheti fel repóként. Az ATLAS az utolsó 30 napban indult főszálak közül alapból a 168 órán (7 napon) belül frissült 24 legfrissebbet mutatja. A Codex-szál melletti Szűrő gombbal módosíthatod az időablakot (1–720 óra) és a főszálak számát (1–100). A Mentés azonnal frissíti a listát. A panel újraindítás után is megjegyzi az értékeket. A közös mappában indított szálakat a naplózott parancsok és fájlmódosítások alapján kapcsolja a repókhoz. A rejtett mappák, hivatkozások, archívumok és társügynöki szálak kimaradnak. A regisztrált profil külön nyitható meg.

A felderítés csak olvas. Az engedélyt a **Munkamappa** menüben vonhatod vissza, és a panel leállításakor is megszűnik. A **Regisztrált profil megnyitása** leállítja a felderítést. Ebben a profilban a korábban csatlakoztatott munkameneteket látod, és használhatod az Indítás és a Jóváhagyások menüpontot.

A kezdőlap. Egy pillantással látod, ki dolgozik, min, és mi vár rád.

A Részletekben a **11/4096** például azt jelenti, hogy a panel 11 előzmény-összefoglaló helyét tartja nyilván a 4096 férőhelyből. A zöld szám jelzi, hogy a beolvasás befejeződött. Ha a mutató betelik, a legrégebbi helyek maradnak ki. Az eredeti napló változatlan.

### Hogyan olvasd a munkatervet?

A zöld pipa kész, a kék jel a mostani lépés, az üres kör még hátravan.

![Széles ablakban a terv egyetlen sorban fut végig](terv)

Ha nem fér ki egy sorba, a vonal kanyarodik, mint egy kígyó: a második sort jobbról balra olvasd, a harmadikat megint balról jobbra. Ha elbizonytalanodsz, a számok segítenek.

![Ugyanaz a terv keskenyebb helyen, három sorban](tervkigyo)

### Kártyák

Minden ügynöknek van egy kártyája. Kattints rá, és alatta megjelennek a részletei: a feladat, a munkaterv lépései, a legutóbbi változás, a modell és a felhasznált tokenek. A hozzáadott ügynökök kártyájáról a [[Csevegés megnyitása]] gomb a beszélgetéshez visz.

| Felirat | Jelentése |
| [[Folyamatban]] | Most dolgozik. |
| [[Üresjárat]] | Az utolsó kör véget ért. Ettől a teljes feladat még nem biztos, hogy kész. |
| [[Döntésre vár]] | Rajtad múlik a folytatás. |
| [[Még tölt, nem ismert]] | A panel még olvassa a naplót. Várj pár másodpercet. |
| [[Elindítva, a vége nem ismert]] | Az indítás nyoma megvan, a befejezésé nincs. |

### További részek

- [[Jóváhagyások ehhez a szálhoz]]: a kiemelt beszélgetés kérdéseihez és jelentéséhez visz.
- [[Állapot másolása]]: rövid összefoglalót készít a szálról. Átírhatod, mielőtt kimásolod. A beszélgetések szövege nem kerül bele.
- [[Közös időrend]]: az összes ügynök legutóbbi lépései egymás alatt.
- [[Futások]]: a korábbi és a mostani munkák listája, kereshető és szűrhető.

>! A „lefutott” és a „befejezve” azt jelenti, hogy a program hiba nélkül leállt. Azt nem igazolja, hogy a munka jó is lett.

## Munkák {#work}

> Ezt az oldalt a bemutatóban, mintaadatokkal nézheted meg. A nyilvános kiadásban itt nem végezhetsz éles műveletet.

![Egy elkészült munka. A Codex két társügynököt is hívott, már csak a döntésed hiányzik](munkak)

Itt azok a munkák látszanak, amelyeket egy másik beszélgetésből, például a Dotból adtak át a Codexnek. Mindegyik kártyán végigkövetheted az utat: átadva, a Codex átvette, társügynök, eredmény, a te döntésed.

1. A [[A kérés]] sort lenyitva elolvashatod, mit kértek.
2. A [[A Codex válasza]] sor mutatja az eredményt.
3. Az [[Elfogadom]] vagy a [[Nem fogadom el]] gombbal megjelölöd a döntésedet. A [[Döntés visszavonása]] visszaállítja.

> Itt a döntés a saját jelölésed. Nem küld üzenetet, és nem indít munkát. Ha válaszolni szeretnél a Codexnek, azt a [Jóváhagyások](#decision) oldalon teheted meg.

## Postaláda {#posta}

> Ezt az oldalt a bemutatóban, mintaadatokkal nézheted meg. A nyilvános kiadásban itt nem végezhetsz éles műveletet.

![Egy elmentett levél, amelyről a Dot még nem tud](postalada)

Levelezés a Dottal és a Claude-dal, fájlokon keresztül. Akkor hasznos, ha a másik fél nem érhető el közvetlenül a panelről. A panel nem tud neki szólni, ezért az értesítést te viszed át.

1. [[Új levél]]: válassz címzettet, írd meg az üzenetet, majd [[Mentés a postaládába]]. Legfeljebb 1600 karakter lehet.
2. Másold ki az értesítőt. A [[Másolás: a munkát is jóváhagyom]] engedi, hogy el is végezze, amit kérsz. A [[Másolás: csak választ kérek]] csak választ enged.
3. Illeszd be a Dot vagy a Claude külön beszélgetésébe, és küldd el. A levél szövegét nem kell átmásolnod.
4. A panelen nyomd meg az [[Elküldtem]] gombot.
5. Később a [[Válasz ellenőrzése]] beolvassa a választ. Utána [[Válasz írása]] vagy [[Lezárás]].

A [[Claude és a Dot levelei]] résznél a két ügynök saját leveleit olvashatod el.

>! Jelszót és bizalmas adatot ne írj levélbe. A levelek olvasható fájlként maradnak a gépeden.

## Csevegés {#chat}

Az **ATLAS.cmd** indítóval a Csevegésben válaszd a **ChatGPT** vagy az **OpenAI API** kártyát. A bemutató és a csak olvasható saját mappa nem küld üzenetet.

### Codex

Az **ATLAS.cmd --codex-chat** indítás külön engedélyezi a Codex-kártyát. Csak az azonosított, részletesen csatlakoztatott szálak közül választhatsz. A csatlakoztatás parancsát a README tartalmazza. Legfeljebb az utolsó 60 üzenet látszik. A küldés új munkát indíthat a szál jogosultságaival. Ha sorba került, ne küldd el újra. A kérdésekre a Codexben válaszolj. Ellenőrizd a díjazást, mert egy másik ablak eltérő keretet használhat.

![Egy lezárt kör a Codexszel. Küldhetsz új üzenetet](codex)

### ChatGPT

Normál indítás után a **ChatGPT** kártyán válaszd a **Bejelentkezés előkészítése**, majd a **Folytatás a ChatGPT-vel** lehetőséget. Engedélyezd az előfizetés használatát a böngészőben. A **Keretek és kreditek kezelése** oldalon ellenőrizd a heti korlátot. Ha csak a csomagban foglalt keretet szeretnéd használni, tiltsd le az alkalmazások extra kreditfelhasználását. Az ATLAS ezt a beállítást nem látja. A külön API-kulcsra nem vált át.

A **Leállítás** gombbal megszakíthatod a válasz vagy az összefoglaló készítését. A piszkozat megmarad. Ha az összefoglalást állítod le, az ATLAS a kérdésedet sem küldi el utána. Mindkét kérésre külön 15 perc áll rendelkezésre. Ha 90 másodpercig nem érkezik adat, a kérés leáll. A megszakított kérés is fogyaszthatta a keretedet. Az ATLAS nem próbálkozik újra automatikusan.

A **Mentett beszélgetések** listában válassz egy szálat a folytatáshoz, vagy kattints az **Új beszélgetés** gombra. Az ATLAS a befejezett üzenetváltásokat ezen a gépen, a kiválasztott fiókhoz menti. A szálat az első kérdésről és az utolsó válasz időpontjáról ismered fel. Kijelentkezés vagy újraindítás után ugyanazzal a sorszámú fiókkal jelentkezz be. A **Korábbi üzenetek** gombbal visszaolvashatsz. A küldéshez térj vissza a legújabb üzenetekhez. A **Beszélgetés törlése** megerősítést kér, és csak a helyi példányt törli. A ChatGPT webes és asztali előzményei külön maradnak.

Az **Előzmények beállításai** alatt választhatsz, hogy 2, 4, 6, 8 vagy 12 friss kör maradjon meg teljes szöveggel. Alapból hat kör felett ajánljuk fel az első kivonatot, majd négy körönként a frissítést. Közben legfeljebb három további kört küldünk teljes szöveggel. A **Minden körben** beállítás pontosan a választott mennyiséget tartja meg, a **Kikapcsolva** mellett a régebbi körök kimaradnak. A választást küldéskor mentjük a beszélgetéshez.

A **Kérések áttekintése** gombbal jóváhagyás előtt ellenőrizheted a többletfogyasztást. A kivonathoz a kiválasztott ChatGPT-modell megkapja a felhasználható korábbi összefoglalót és legfeljebb hat régebbi kört. Hosszú előzménynél több lépésre lehet szükség, mindegyiket külön hagyod jóvá. Az **Összefoglalás és küldés** előbb kivonatot, majd választ kér. A kivonat külön fogyaszt a keretből, és engedélyezett extra krediteknél pénzbe kerülhet. Ha az összefoglalás sikertelen, az új üzenet küldése megáll. A **Mentett összefoglaló** alatt ellenőrizheted a kivonatot, mert előfordulhat benne tévedés. Helyben a teljes előzmény megmarad.

![Mentett beszélgetés a ChatGPT-vel](chatgpt)

### OpenAI API

Az **OpenAI API** kártyán díjmentes helyi próbát végezhetsz. A **Kérés előnézete** megmutatja a választott modellt, legfeljebb hat korábbi próbakört és az új szöveget. A **Próbakör** helyi mintaválaszt ad. Semmi sem jut el az OpenAI-hoz. A hetedik kör az elsőt váltja fel. A próba törlésével vagy a lap bezárásával az itteni előzmény elvész. A ChatGPT és a Codex beszélgetései külön maradnak.

Az éles használathoz a panel gazdájának külön kell beállítania a helyi keretet és az API-kulcsot. A **Váltás fizetős API-ra** új, külön beszélgetést nyit. A **Küldés áttekintése** megmutatja a kérés szövegét és a foglalást. Csak a **Jóváhagyom és elküldöm** után kerül az OpenAI-hoz. A helyi keret a többi program fogyasztását nem látja. A böngészőlap bezárása nem törli a költségeket. Bizonytalan eredménynél ellenőrizd az API-fiók fogyasztását, ne ismételd meg a küldést.

### A bemutató további beszélgetőtársai

A többi kártyán mintabeszélgetéseket látsz. A bemutató nem küld üzenetet az ügynököknek.

![Beszélgetés a Claude Code-dal](cseveges)

### Mit lát az ügynök?

Alapból csak azt, amit ide írsz. Többet így kaphat:

- **Munkarepó.** A [[Munkarepó]] listában kiválasztod, miről van szó. Ettől még nem olvashatja, ahhoz a [Jogosultságok](#rights) oldalon kell bekapcsolni.
- **Állapot.** Az [[Állapot csatolása]] egy Codex-szál rövid összefoglalóját teszi az üzenetbe.
- **Codex-szál.** A [[Codex-szál]] gombnál vagy pipával megengeded, hogy magától olvassa a szálat, vagy kijelölsz néhány üzenetet, és a [[Kijelöltek az üzenetbe]] gombbal átadod.
- **Egyetlen külső fájl.** Ha az ügynök kér egyet, megjelenik a teljes útvonal és az indoklása. [[Engedem]] vagy [[Nem]]. Három percig vár.

A válasz alatt a [[A napló szerint]] sor megmutatja, mit nyitott meg valójában.

### Ha módosítást javasol

Ha az írás be van kapcsolva, az ügynök a saját munkapéldányába ír. A változások a [[Javasolt módosítások]] résznél, soronként látszanak.

1. Nyisd ki a fájlokat, és nézd át a zöld és piros sorokat.
2. Az [[Átvezetem az eredetibe]] beírja őket a projektbe. Az [[Elvetés]] eldobja a javaslatot.
3. Ha meggondolod magad, a [[Visszavonás]] visszaállítja az eredetit, amíg senki nem dolgozott tovább a fájlokon.

### A beszélgetés kezelése

- [[Leállítás]] megszakítja a választ, [[Új beszélgetés]] tiszta lapot nyit.
- A régiek a [[Korábbi beszélgetések]] listában vannak. Innen folytathatod vagy törölheted őket.
- Másolni üzenetenként a kis ikonnal, az egészet az [[Egész másolása]], néhányat a [[Több kijelölése]] gombbal tudsz.
- Claude Code-nál a [[Megnyitás a Claude alkalmazásban]] átviszi a beszélgetést. Ott már a Claude alkalmazás saját jogosultságai érvényesek.

> Minden üzenet az adott ügynök előfizetésének keretéből fogy. A gépeden futó modellek nem fogyasztanak előfizetést.

## Helyi munka {#local}

> Ezt az oldalt a bemutatóban, mintaadatokkal nézheted meg. A nyilvános kiadásban itt nem végezhetsz éles műveletet.

![Átnézés mentés előtt. Balra a másolat, jobbra az, amit a modell kicserélt](helyi)

Fájlok feldolgozása a gépeden futó modellel. Itt a panel sem a Codexnek, sem más felhős ügynöknek nem adja oda a fájlt. Előbb kell egy helyi modell az [Ügynökök](#agents) oldalon.

| Mód | Mikor válaszd? |
| [[Mappa, kitalált adatokkal]] | Több Word-, Excel- és szöveges fájlból egyszerre készül másolat. A személyes adatok helyére hasonló, kitalált adat kerül, minden fájlban ugyanaz. A formázás megmarad. |
| [[Egy fájl, jelölésekkel]] | Egy fájlból szöveges másolat készül, az adatok helyén jelölésekkel. |
| [[Saját feladat]] | A saját szavaiddal leírt kérés, például összefoglaló. Ez nem anonimizál. |

1. Válaszd ki a mappát vagy a fájlt és a modellt, majd indítsd el a keresést.
2. Nézd át a találatokat. Kapcsold ki, amit nem kell cserélni, és írd be, ami kimaradt.
3. Olvasd végig a másolatot, pipáld be: [[Átolvastam, mehet]], és mentsd el.

>! A modell is hibázhat. A történetből név nélkül is kiderülhet, kiről szól, ezért az átolvasás nem hagyható ki.

>! A mappás munkánál készülő leltárból visszakereshetők az eredeti adatok. A leltárt ne add tovább a másolatokkal.

Feldolgozható: txt, md, csv, tsv, log, json, docx, xlsx. PDF és régi doc vagy xls nem. Munka közben másik oldalra válthatsz, de a panelt ne zárd be, mert a munka elvész.

## Jóváhagyások {#decision}

> A regisztrált panelen itt választhatsz a beküldött munkák közül. Nézd át az anyagot, írj visszajelzést, vagy nyisd le a Jóváhagyási műveleteket a módosítás kéréséhez vagy a változat jóváhagyásához. Az alábbi példa mintaadatokat mutat.

Itt válaszolsz a Codexnek anélkül, hogy megnyitnád a programját. Kétféle dolog jelenhet meg: kérdés munka közben, és jelentés egy kör végén.

Előbb nézd meg, melyik beszélgetésnek válaszolsz. A felső [[Codex-szál]] lista vagy az Áttekintés egyik kártyája jelöli ki. A [[Minden szál]] nézetben a [[Kérdések és jelentések]] listából választasz.

### Kérdés munka közben

1. Jelöld be a választ, vagy kattints a [[Saját válasz]] gombra, és írd le.
2. Kattints a [[Válasz elküldése]] gombra.
3. Várd meg a visszajelzést. A futó kör kapja meg a választ.

A beszélgetésben is válaszolhatsz a lehetőség mellett látható teljes kóddal, például: K4Q8-2. Egy helyen elég. Ha két eltérő válasz érkezik, az első marad érvényben. A panel legfeljebb tíz percig fogadja a választ, utána a Codexben válaszolj.

![A Codex megállt, és a döntésedre vár](kerdes)

### Jelentés a kör végén

| Gomb | Mi történik? |
| [[Elfogadom és folytassuk]] | Azonnal elküldi a kártyán látható rövid választ, és indul a következő kör. |
| [[ATLAS-sablon beillesztése]] | Hosszabb választ tesz a mezőbe. Még nem küldi el. |
| [[Módosítást kérek]] | A mezőbe ugrik, ahol leírhatod, mit szeretnél másképp. |
| [[Egyelőre álljunk meg]] | Lezárja a döntést, és nem indul munka. Futó feladatot nem állít le. |

Az üres mezőben a ((Tab)) átveszi a javasolt szöveget. ((Enter)) küld, ((Shift + Enter)) új sort kezd.

![A jelentés, alatta a válaszod helye](jelentes)

### Csatolmányok

A [[Fájlok csatolása]] gombbal összesen négy képet (PNG, JPEG, WebP) vagy UTF-8 szövegfájlt (.md, .txt) választhatsz, akár vegyesen is. A válaszmezőben a ((Ctrl + V)) új képet ad a már kiválasztottakhoz. Régebbi kérdésfogadónál csak egy kép csatolható.

Nézd át az előnézeteket és a címzettet. A képek PNG-ként és a szövegek együtt legfeljebb 6 MiB, ezen belül a szövegfájlok összesen 64 KiB méretűek lehetnek. Az [[Eltávolítás]] csak az adott fájlt törli. Ha hibát látsz, a küldés előtt javítsd, vagy hagyd ki a hibás fájlokat.

A képek és a szövegfájlok tartalma a válaszoddal együtt jut el a Codexhez. A fájlnevek csak az előnézetben látszanak. Szálváltáskor a csatolmányok törlődnek. Küldés előtt takard ki az érzékeny adatokat.

### Mit jelent a visszajelzés?

| Üzenet | Teendőd |
| A Codex átvette a választ | Nincs, az új kör elindult. |
| A Codex sorba állította | Nincs, de ha nem indul el, nézd meg a szálat a Codexben. |
| A kézbesítés bizonytalan | Nézd meg a szálat a Codexben. **Ne küldd el újra**, amíg nem láttad. |

> Fájlműveletek engedélykérését a panel nem hagyja jóvá. Azokat mindig magában a Codexben döntsd el.

## Fogyasztás {#gauge}

Megmutatja, mennyi tokent használtak a Codex-szálak.

![Két szál fogyasztása egymás alatt](fogyasztas)

| Sor | Mit jelent? |
| [[Közvetlen bemenet]] | Amit a Codex most olvasott be először. |
| [[Kimenet]] | Amit a Codex írt. |
| [[Gyorsítótár-olvasás]] | Már korábban beolvasott szöveg, amelyet nem kellett újra feldolgoznia. |

A „részleges mérés” azt jelenti, hogy a naplóból nem minden adat olvasható ki. Az [[Előfizetési keret]] azért [[Ismeretlen]], mert a szolgáltatóktól nincs hozzá hiteles adat. A panel ilyenkor nem találgat.

## Ügynökök {#agents}

> Ezt az oldalt a bemutatóban, mintaadatokkal nézheted meg. A nyilvános kiadásban itt nem végezhetsz éles műveletet.

![Két hozzáadott ügynök: egy helyi modell és a Copilot](ugynokok)

A csapatod. Felül a három fő ügynök, alul a [[Hozzáadott ügynökök]].

1. Kattints az [[Ügynök hozzáadása]] gombra. A panel megkeresi a gépeden a GitHub Copilotot és az Ollama modelljeit.
2. Nyomd meg a [[Hozzáadás]] gombot. Legfeljebb tizenkét ügynök adható hozzá.
3. A [[Beszélgetés]] gombbal rögtön írhatsz neki.

- Az új ügynöknek semmilyen joga nincs. A [Jogosultságok](#rights) oldalon adhatsz neki.
- [[A Codex adhat neki munkát]]: csak a gépeden futó modelleknél van. Bekapcsolva a Codex kisebb feladatokat adhat neki, és a modell csak azt látja, amit a Codex átad.
- [[Leválasztás]]: kikerül a panelből, és elveszti minden engedélyét. A program a gépeden marad, a beszélgetéseitek is megmaradnak.
- [[Felhős modell: amit kap, elhagyja a gépedet]]: így jelöli a panel azt az Ollama-modellt, amelyik nem nálad fut.

## Jogosultságok {#rights}

> Ezt az oldalt a bemutatóban, mintaadatokkal nézheted meg. A nyilvános kiadásban itt nem végezhetsz éles műveletet.

![A Claude Code olvashatja a projektet, és a saját munkapéldányába írhat. Parancsot nem futtathat](jogok)

Itt döntöd el, ki mit olvashat. Alapból minden ki van kapcsolva, és a kikapcsolás azonnal érvényes.

| Kapcsoló | Mit enged? |
| [[Munkarepó olvasása]] | A Csevegésben kiválasztott projekt fájljait olvashatja, keresni is tud bennük. |
| [[Fájl módosítása]] | A saját munkapéldányába írhat. Az eredetibe csak te vezetheted át. Csak bekapcsolt olvasás mellett működik. |
| [[Parancs futtatása]] | Mindenkinek tiltva van. |
| [[A panel állapotának olvasása]] | A Codex láthatja, melyik ügynök dolgozik, és hol tartanak a munkák. A beszélgetéseidet nem. |

- [[Mappa hozzáadása]]: egy további mappa, minden almappájával, csak olvasásra. Ügynökönként legfeljebb tíz.
- [[Engedély visszavonása]]: minden engedély mellett ott van. Amit az ügynök már elolvasott, azt nem lehet visszavenni.
- [[Mit olvastak, és mit állítottál?]]: a napló, időrendben.

Sosem olvasható: a ponttal kezdődő mappák és fájlok, a jelszóra vagy kulcsra utaló nevű fájlok, a rendszermappák és a hálózati mappák. A szövegben felismert kulcsokat a panel kitakarja.

>! Képen látszó jelszót a panel nem tud kitakarni. Csak olyan mappát adj hozzá, amelyben nincs ilyen kép.

> A Codex, a ChatGPT, a Dot és a Claude alkalmazás jogait a saját programjukban állíthatod. Ezeket az ATLAS csak kiírja.

## Eseménynapló {#log}

Minden, ami a panel szerint történt, időrendben: az ügynökök futásai, a csevegések és a saját beállításaid. Az üzenetek szövege nem kerül bele.

![A legutóbbi események, felül a keresővel](naplo)

- A [[Keresés a naplóban]] mezőbe írj egy szót, például egy feladat kódját.
- A szűrőben választhatsz egy ügynököt, a [[Társügynökök]] csoportot vagy a saját lépéseidet.
- Egyszerre a legutóbbi 400 sor látszik. A keresés a régebbiekben is néz.

# Beállítás és segítség

## Megjelenés {#look}

A [[Kinézet]] ikonnal nyílik. Minden változás azonnal látszik, és megmarad ebben a böngészőben. A kiemelt név mutatja, mi van most beállítva nálad.

![A Megjelenés ablak](megjelenes)

![Indigókék, Petrolzöld, Grafitszürke, PowerShell, CMD és egy világos téma](palettak)

{{választék}}

- **Ikonsor.** Az [[Automatikus]] beállításnál a színpaletta választ hozzá illőt.
- **Bal menü.** A [[Csak ikon]] nézetben a neveket szövegbuborék mutatja. Az [[Ikon és felirat]] mindig kiírja őket.
- **[[Intenzitás]]:** {{csúszka intensity}}. Milyen erősen látszik a háttér.
- **[[Dobozok áttetszősége]]:** {{csúszka boxes}}. Minél nagyobb, annál jobban átlátszik a háttér a kártyákon. Ha nehéz olvasni, vedd lejjebb.
- **[[Alapértékek visszaállítása]]:** mindent visszaállít az eredetire.

> Ez a súgó is a beállított színekkel, betűmérettel és ikonokkal jelenik meg.

## Mi a teendő, ha… {#gyik}

? A lap azt írja: „Nincs hozzáférés”.
A lapot valószínűleg újratöltötted, vagy a panel újraindult. A fekete ablakban írd be: ((o)), majd ((Enter)). A megnyíló új lapot használd, a régit zárd be.

![A lap elveszítette a hozzáférését](zarva)

? „A panel kiszolgálója nem érhető el.”
A fekete ablak bezárult vagy leállt. Indítsd el újra az `ATLAS-panel-inditas.cmd` fájllal.

? A panel nem indul el.
Valószínűleg már fut egy példány. Keresd meg a másik fekete ablakot, és abban írd be: ((o)), majd ((Enter)). Ha újra akarod indítani, ott előbb ((q)), majd ((Enter)).

? Nem látok egy Codex-szálat.
Nézd meg, hogy a felső két listában nincs-e szűkítés. A panel az utóbbi két nap szálait ismeri fel magától, legfeljebb tizenkettőt.

? Egy társügynök dolgozik, de nem látszik.
Körülbelül öt másodperc késéssel jelenik meg. Ha a panel oldala nem volt nyitva, csak akkor látszik utólag, ha a Codex naplójában van nyoma.

? Elküldtem egy választ, és nem történt semmi.
Olvasd el a visszajelzést a Jóváhagyások oldalon. Ha sorba állította vagy bizonytalan, előbb nézd meg a szálat a Codexben. Ne küldd el újra.

? Az ügynök azt mondja, nem látja a fájlt.
Nézd meg a Csevegésben, jó munkarepó van-e kiválasztva, majd a Jogosultságok oldalon, hogy be van-e kapcsolva az olvasás. A ponttal kezdődő mappákat akkor sem látja.

? Nehezen olvasható a szöveg a háttér miatt.
A Megjelenés ablakban vedd lejjebb a [[Dobozok áttetszősége]] vagy az [[Intenzitás]] csúszkát, vagy válaszd az [[Egyszínű]] hátteret.

? Új verzió után a régi felület látszik.
A fekete ablakban ((o)), majd ((Enter)). Ha az új lap is a régi, állítsd le a panelt, és indítsd újra.

## Billentyűk {#billentyuk}

| Billentyű | Hol? | Mit csinál? |
| ((F1)) | Bárhol a panelen | Megnyitja a súgót az éppen látott oldalnál |
| ((Esc)) | Ablakoknál | Bezárja a súgót vagy a megnyitott ablakot |
| ((Enter)) | Üzenet- és válaszmezőben | Küldés |
| ((Shift + Enter)) | Üzenet- és válaszmezőben | Új sor |
| ((Tab)) | Üres válaszmezőben, a Jóváhagyásoknál | Átveszi a javasolt szöveget |
| ((Ctrl + V)) | Válaszmezőben, a Jóváhagyásoknál | Képernyőkép beillesztése |

## Hol vannak az adataim? {#adatok}

- A panel csak a saját gépedről érhető el, más gépről nem nyitható meg.
- A ChatGPT-fiókok regisztrációját és a helyi beszélgetéseket a `~/.atlas-chatgpt` mappában találod. A mentett üzenetek és kivonatok kijelentkezés után is megmaradnak. Védd a saját mappádat és a biztonsági másolataidat. A belépési kulcsok a panel bezárásáig vagy a kijelentkezésig a memóriában maradnak.
- Az OpenAI megkapja a kérdést, a kiválasztott korábbi üzenetváltásokat és a kivonatot, ha van. A kivonat frissítéséhez az ATLAS külön elküldi az előző kivonatot és legfeljebb hat régebbi kört.
- A külön API-mód az `ATLAS_OPENAI_API_KEY` kulcsot használja. A költési keret nyilvántartása a `~/.atlas-openai` mappában van. A jóváhagyott szöveg az OpenAI-hoz kerül, és a használat pluszköltséggel járhat.
- A `--codex-chat` kapcsolóval engedélyezett küldés a regisztrált szál jogosultságaival és díjazásával indíthat munkát.
- A kinézet és a levelek jelölései a böngésződben tárolódnak. Másik böngészőben alapbeállítással indulsz.
- Amit egy felhős ügynök elolvas, eljut a szolgáltatójához: a Claude-nál az Anthropichoz, az Antigravitynél a Google-höz, a Codexnél az OpenAI-hoz, a Copilotnál a GitHubhoz.
- A gépeden futó modell a neki adott szöveget nem küldi el sehová.

## Újdonságok {#ujdonsagok}

A 2.2.13-ban a Szűrő gombbal módosíthatod a 168 órás időablakot és a 24 főszálas korlátot. Az oldalsáv jelzése a lap megnyitásakor eltűnik. Az Áttekintésen a színes szegély az ügy elintézéséig megmarad. A gombokhoz rövid magyarázatot kapsz, ha rájuk viszed az egeret vagy a Tab billentyűvel rájuk lépsz. A Munkamappa gombbal csak olvasásra engedélyezheted a felderítést. A regisztrált profil megnyitása külön választható.

A 2.2.12-ben az Indítás és a Jóváhagyások a panelen belül érhetők el. A kiválasztott repó és beszélgetés megmarad.

A 2.2.11-es biztonsági frissítésben az ikonok csak a panel saját rajzai közül választhatók. A súgó olvasásakor a megjegyzések két oldalán lévő szavak külön maradnak.

A 2.2.10-es kiadásban a munkaterv a rendelkezésére álló helyhez igazodik. A mentett beszélgetéseknél a cím került előre. A súgó képeit mindkét nyelven kinagyíthatod.

### 2026. december 27.

- Folytathatod a helyben mentett ChatGPT-beszélgetéseket, és beállíthatod, mennyi előzményt küldjön a panel. A hosszú válaszokat is visszaolvashatod.
- Külön üzenet jelzi a fiókkorlátozást és az átmeneti kiesést. A Codex-csevegést és a fizetős API-módot külön kell engedélyezned.
- Az API-mód az Astra esetén 2,21696, a Sol esetén 0,55424 dollárt foglal kérésenként. Az igazolt fogyasztás alapján számolja el a végleges összeget.

### 2026. december 26.

- Új név és jel: **ATLAS**, négy ikonsorral.
- Öt színpaletta, köztük PowerShell és CMD.
- Filmes hátterek és állítható áttetszőség.
- Több kép és szövegfájl előnézettel a Jóváhagyásoknál. Az ATLAS emblémával vagy az F1 billentyűvel megnyithatod a súgót.
- Ez a súgó.
