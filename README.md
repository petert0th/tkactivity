# ACTIVITY!!! 🌲

## GitHub Pages telepítés

1. Töltsd fel a csomagban lévő `index.html` és `words.json` fájlt a GitHub-repód gyökerébe.
2. A repóban nyisd meg a **Settings → Pages** részt, és állítsd be a `main` branch / root mappát.
3. Nyisd meg a GitHub Pages URL-t. A játék automatikusan megpróbálja betölteni a `words.json` fájlt.

## Szólista megosztása több eszköz között

- A játék induláskor letölti a repóban lévő `words.json` fájlt, ha az adott böngészőben még nincs saját mentett szólista.
- A Szógyárban végzett módosítások automatikusan az adott böngészőben mentődnek.
- Ha a módosított listát minden eszközön közzé akarod tenni, válaszd a **Közös words.json export** gombot, majd töltsd fel az exportált fájlt a repóba a meglévő `words.json` helyére.
- Másik eszközön a **Közös szólista betöltése** gombbal kérheted le a legfrissebb közös verziót. Ha ott már van helyi mentés, ez a gomb szándékosan felülírja azt a közös listával.

A GitHub Pages statikus tárhely, ezért a böngészőből nem tudjuk közvetlenül felülírni a repóban lévő JSON-t. Ehhez nem kell Supabase, bejelentkezés vagy külön adatbázis.
