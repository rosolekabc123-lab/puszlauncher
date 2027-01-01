# PuszKoparka (Fabric 1.21.4, tylko klient)
Auto-kopanie wybranej rudy, auto-sprzedaż w sklepie serwera, auto-jedzenie, menu po polsku pod **prawym Shiftem**, HUD. Licencja: 16-znakowy kod ważny przez podany czas (generowany skryptem `koparka-licencja/gen-kod.py`, bez serwera).

## Wymagania
- Fabric Loader 0.16.10+ i Fabric API. **Baritone 1.13.1 jest wbudowany w mod** (jar-in-jar, LGPL-3.0, patrz `THIRD-PARTY-BARITONE-LGPL.txt`) - nie pobierasz go osobno. Jeśli masz już własny Baritone w `mods`, Fabric użyje nowszej wersji.
- Klawisze: prawy Shift – menu, **F7** – sprzedaj od razu, **F8** – awaryjny stop (zmienisz w ustawieniach sterowania).

## Sprzedaż
Mod wpisuje komendę sklepu (domyślnie `/sklepzakase`, zmienisz w `config/puszkoparka.json` → `shopCommand`), klika kompas → czerwoną wełnę → rudę (Shift + prawy przycisk) i wraca do kopania. Zdjęty przedmiot: jedzenie musi być w **9. slocie paska**. „Wyrzucaj śmieci" (domyślnie wyłączone) wyrzuca tylko bruk, ziemię, kamień itp. z głównego plecaka, nigdy sprzętu.

## Uwaga
Boty i automatyzacja mogą być zabronione regulaminem serwera – sprawdź go przed użyciem. Autor nie odpowiada za bany.
