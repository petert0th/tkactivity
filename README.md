# rákrák pleplep!!! 🌲

Felnőtt emberek. Gyerekes feladatok. Kérdéses méltóság.

Statikus (sima HTML/CSS/JS) party játék, GitHub Pages-re és helyi megnyitásra is. Nincs build, nincs backend, nincs fiók.

## Fájlok

| Fájl | Mire jó |
|---|---|
| `index.html`, `game.js` | A játék: csapatok, kocka, erdei tábla, feladatok, időzítő |
| `wordmanager.js` | **Szógyár**: a játékoldal alján lenyitható panel a szólista kezelésére (`index.html#szogyar` közvetlenül kinyitja) |
| `words.html` | Csak átirányítás az `index.html#szogyar` címre (régi linkek miatt) |
| `store.js` | Közös szólistatár, a játék és a Szógyár is ezt használja |
| `style.css` | Közös kinézet |
| `words.json` | A közös szólista (ezt töltöd fel a repóba) |
| `defaults.js` | A `words.json` másolata, hogy fájlból megnyitva / offline is legyen szólista (generált) |
| `tools/sync-defaults.py` | `words.json` → `defaults.js` |

## GitHub Pages telepítés

1. Töltsd fel a mappa teljes tartalmát a GitHub-repód gyökerébe (a `tools/` mappa elhagyható).
2. **Settings → Pages**: `main` branch / root mappa.
3. Nyisd meg a GitHub Pages URL-t.

Helyben is megy: nyisd meg az `index.html`-t (vagy `python3 -m http.server`). Fájlból (`file://`) megnyitva a beépített `defaults.js` szólistát használja.

## Hogyan játsszátok

Egyetlen játékmód van: erdei ösvény.

1. Vegyetek fel legalább 2 csapatot (a ✕ gombbal törölhető), válasszatok köridőt és táblaméretet.
2. A soron lévő csapat **körönként egyszer** dob, ezután felfedheti a feladatot (rajzolás, mutogatás, körülírás, rímelés). A felület lépésenként tárul: dobás → szó felfedése → időzítő / Kitaláltuk / Passz. Egy szó egy játékban kategóriánként csak egyszer jön elő (két kategóriában ugyanaz a szó előfordulhat). A csapatnevek egyediek.
3. Siker esetén a csapat kövét a dobás értékével léptetjük előre. Passzra a kő marad, a következő csapat jön.
4. Aki először eléri a célmezőt, nyer.

A játékállapot (csapatok, kövek helye, aktuális kör, dobás, feladat, hátralévő idő) a böngészőben mentődik, így a Szógyár megnyitása vagy az újratöltés után ugyanott folytatódik, és nem lehet újradobni.

## Szólista és megosztás

- A Szógyár (lenyitható panel) és a játék **ugyanazt** a listát használja: localStorage kulcs `rakrak_custom_pool`, formátum `{ "kategória": ["szó", ...] }`, azonos a `words.json`-nal és a korábbi exportokkal.
- Friss böngészőben (nincs még helyi mentés) a repóban lévő `words.json` látszik, de **nem mentődik el** magától: a repó későbbi bővítései így eljutnak ide. Az első szerkesztéssel jön létre a saját helyi lista.
- A meglévő helyi listát semmi nem írja felül magától. Új alapszavakhoz a Szógyár **„Hiányzó szavak hozzáadása a közös listából”** gombját használd: ez csak pótol, nem töröl semmit.
- A **„Közös szólista betöltése”** és az **import** felülírja a helyi listát, ezért megerősítést kér.
- Megerősítést kér még: Új játék, csapat törlése, szó törlése, mentetlen szerkesztés elhagyása.

A GitHub Pages statikus tárhely, ezért a böngészőből nem lehet közvetlenül visszaírni a repóba. A közösítés menete:

1. Szógyár → **Közös words.json export**.
2. Cseréld le vele a repóban a `words.json` fájlt.
3. (Ajánlott) futtasd a `python3 tools/sync-defaults.py` parancsot, és töltsd fel a frissült `defaults.js`-t is.

Nem kell hozzá Supabase, bejelentkezés, token vagy külön adatbázis.

## Tudnivalók

- A játékállapot és a szólista böngészőnként / eszközönként külön mentődik (localStorage). Két eszköz között a `words.json` export a híd.
- Privát böngészőablakban a mentés nem biztos, hogy megmarad.
- Mozgáskorlátozás-barát: ha a rendszer „kevesebb mozgást” kér, a kövek animáció nélkül ugranak a helyükre.


## Felület

- Egyetlen oldal. A fejlécben az **rákrák pleplep!!!** felirat egyben az **Új játék** gomb (megerősítéssel; beállítás közben inaktív).
- Alul két lenyitható panel: **Mini szabálykönyv** és **Szógyár**.

## Párbaj mód (két játékos)

Pontosan két csapatnál a beállításnál bekapcsolható. Egy-egy fős csapatoknál a másik játékos a kitaláló, ezért:

- **Közös dobás körönként:** az első játékos dob, a második ugyanazt az értéket kapja (új szóval). A kocka szerencséje így nem dönt.
- Csak a magyarázó lép, ha a feladat sikerült.
- **Az utolsó kör mindig lejátszódik:** ha az első beér a célba, a második még egy kört kap.
- Ha mindketten beérnek, az nyer, akinek több idő maradt. Idő nélkül vagy egyenlő időnél **döntő kör** jön (új szó; az nyer, aki megoldja, miközben a másik nem; ha mindketten vagy egyik sem, újra).
- Állapot: `duel`, `fin`, `decider` kulcsok a `rakrak_game_state`-ben.

## Kitaláló csapat (3+ csapat)

Három vagy több csapatnál (párbajon kívül) a „Kitaláltuk!” után megkérdezi a játék, melyik csapat találta ki a szót (a Mégse visszalép). A magyarázó csapat a dobás értékével lép; ha másik csapat találta ki, az a dobás felével, felfelé kerekítve. Ha mindketten célba érnek ugyanabban a körben, a magyarázó csapat nyer. Két csapatnál vagy párbajban nincs kérdés.

## Logó és Szógyár zár

- A cím (logó) mindig az **Új játék** gomb. Játék közben megerősítés után a csapatok megmaradnak, kezdőképernyőn megerősítés után minden törlődik (csapatok, beállítások); a szólistát nem érinti. Üres kezdőképernyőn nem csinál semmit.
- A **Szógyár alapból csak olvasható**: lehet böngészni, keresni, szűrni, exportálni. Szerkesztéshez a „Szerkesztés feloldása” gomb kell; újratöltéskor újra zárol. Ez baleset elleni védelem.
- **A GitHubon lévő `words.json`-t a látogatók nem tudják felülírni**: a szerkesztések csak a saját böngészőjük `localStorage`-ában élnek. A közös lista egyetlen módja a változtatásra a repóba pusholt új `words.json`, ehhez a GitHub-jogosultság kell (érdemes a `main` ágat védetté tenni, és csak magadnak adni írási jogot).

## Hangok

`sound.js`: minden hang a böngészőben, Web Audio API-val szintetizálódik (nincs hangfájl, nincs letöltés, nincs jogdíj). Halk, tompa gombkattintás; kockadobás-koppanások; „boink” minden lépésnél (pentaton emelkedéssel); halk csipogás lejáró időnél; nagyon halk erdei háttér (szél, madár, susogás, tücsök, bagoly). Jobb felül **némítógomb**, a választás megmarad (`rakrak_muted`). A hang az első érintés/kattintás után indul (iOS ezt követeli meg), és a lap háttérbe kerülésekor leáll. iPhone-on a néma kapcsoló is elnémítja a weboldal hangjait.
