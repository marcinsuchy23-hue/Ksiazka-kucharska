# Kalkulatory PRO w Mojej kuchni

Gałąź `feature/calculators-pro` rozwija istniejącą aplikację, bazując na opublikowanym commicie `5a51036`. Moduł jest opcjonalny. Ustawienie widoczności i dane kalkulatorów są zapisane lokalnie razem z książką.

## Wdrożone etapy

| Etap | Funkcje |
| --- | --- |
| 1. Silnik i katalog | Sześć kategorii fabrycznych, własne kategorie, wyszukiwarka, ulubione, ostatnio używane i historia. Silnik JSON v1 obsługuje pola, listy, zależności, widoczność, jednostki, tabele, ostrzeżenia i oddzielne oznaczenia szacunków. Edytor podstawowy zmienia m.in. nazwy, kolejność i wartości domyślne. Edytor zaawansowany udostępnia pełną konfigurację, podgląd obliczeń i wersje. Import JSON ze schowka lub z pola tekstowego jest sprawdzany przed zapisem. |
| 2. Piekarstwo | 8 kalkulatorów chleba i zakwasu, 7 kalkulatorów pizzy oraz **Laboratorium ciasta chlebowego**. Tryby od składników i według masy docelowej obsługują skład mieszanki mąk, wiele zaczynów, wodę do namaczania, dodatki i plan fermentacji. Bazy mąk i produktów mają edycję, kopiowanie i porównanie. Karty mąki uwzględniają jednostki, źródła, własne parametry, zdjęcia oraz historię prób. Dane konkretnej marki wpisuje użytkownik. |
| 3. Receptury | W zapisanej recepturze można otworzyć skalowanie porcji i, przy zgodnych danych, zmianę hydracji. Wynik można skopiować, zapisać jako odrębną recepturę lub zastosować po potwierdzeniu. Poprzednia wersja trafia do historii zmian. Kalkulatory ciasta i skalowania mogą przygotować składniki nowej receptury. |
| 4. Gotowanie i koszty | 12 kalkulatorów gotowania, 8 cukiernictwa i 10 gastronomii. Peklowanie i sous-vide korzystają z parametrów wejściowych z zatwierdzonej procedury. Solanka rozróżnia procent względem wody i stężenie gotowego roztworu. |
| 5. Próby wypieków | Zapisywanie, edycja i porównywanie prób, powiązania z recepturami i mąkami, parametry procesu, zdjęcia wypieku i przekroju, oceny z osobnych kategorii, porównanie tabelaryczne i wykresy ocen. Najwyżej oceniane próby są oznaczone jako obserwacje użytkownika. |

## Korzystanie

1. Na stronie głównej wybierz **＋ Dodaj → Włącz dział Kalkulatory**. Dział znajdziesz potem na stronie głównej. Przycisk **Ukryj dział** zapamiętuje preferencję widoczności.
2. Otwórz kategorię lub wyszukaj kalkulator. Wyniki zmieniają się w trakcie wpisywania danych. Przycisk **Zapisz w historii** zapamiętuje dane i wyniki wybranej próby obliczenia.
3. Aby zmienić własny kalkulator albo przygotować własną wersję zwykłego szablonu, wybierz **Opcje → Edytuj**. Możesz także duplikować dostępne szablony. W edytorze **Sprawdź i pokaż podgląd** uruchamia konfigurację przed zapisem. **Poprzednia wersja** ładuje wcześniejsze ustawienia do edycji.
4. Zapisany przepis otwórz przez przycisk **Kalkulatory** przy recepturze. Po obliczeniu wybierz **Przenieś do receptury**. Dla aktualizacji aplikacja pokaże potwierdzenie. Z **Historii obliczeń → Zmiany receptur** można ponownie zapisać oryginał jako kopię.
5. W **Bazie mąk** i **Bazie produktów** dodaj posiadane etykiety, pomiary i własne obserwacje. W formularzu kalkulatora wybór profilu podstawia dostępne wartości, które można skorygować dla danego obliczenia.
6. W **Laboratorium piekarskim** zapisuj i porównuj próby. **Laboratorium ciasta chlebowego** w kategorii **Chleb i zakwas** służy do obliczeń receptury przed wypiekiem.

## Instrukcja dla ChatGPT

Wybierz **Utwórz kalkulator → Stwórz za pomocą AI → Kopiuj instrukcję dla ChatGPT**. Wyślij instrukcję z opisem własnego narzędzia, wzorem lub jego źródłem i przykładem oczekiwanego wyniku. Skopiuj odpowiedź i wybierz **Importuj JSON ze schowka → Sprawdź i pokaż podgląd**. Przed zapisem przetestuj typowe i graniczne wartości.

Gotowy tekst do skopiowania jest też w [calculator-ai.js](calculator-ai.js). [Schemat JSON v1](CALCULATORS_SCHEMA.md) opisuje rodzaje pól, język formuł, jednostki i pełny przykład. ChatGPT jest potrzebny wyłącznie do przygotowania tekstu konfiguracji podczas korzystania z opcji AI. Import i kalkulacje wykonują się lokalnie.

## Dane i kompatybilność

Książka dalej używa klucza `domowa-kuchnia-v1` w `localStorage`, dotychczasowej wersji kopii `1` oraz istniejącego zapisu zdjęć w IndexedDB. Opcjonalny obiekt `calculators` w wersji `1` zawiera ustawienia, szablony użytkownika, wersje, historię, profile i próby. Dotychczasowy format receptury pozostaje formatem danych receptury. Obliczenia i przełącznik widoczności nie modyfikują zapisanych przepisów. Przepis zmienia się po osobnym zapisie lub potwierdzeniu aktualizacji.

Starsze książki otwierają się z ukrytym modułem. Pełna kopia utworzona w wersji z modułem zawiera dane kalkulatorów i zdjęcia. Odtworzenie starszej kopii bez pola `calculators` zachowuje lokalne dane modułu. Bieżąca aplikacja korzysta z lokalnego zapisu i wymiany kopii zapasowych. Gałąź wykorzystuje tę samą mechanikę, bez wprowadzania osobnej synchronizacji sieciowej. Przed ewentualnym powrotem do kodu sprzed wdrożenia warto zachować pełną kopię z tego wydania. Do korzystania z dotychczasowej książki w tej wersji służy **Ukryj dział**.

## Granice obliczeń i dalsza weryfikacja

- Peklowanie przelicza wskazany preparat w ramach instrukcji. Sous-vide układa harmonogram z czasów podanych przez użytkownika dla zatwierdzonej procedury. Wyznaczanie własnych dawek i procedur bezpieczeństwa wymaga zweryfikowanych danych dla konkretnego produktu, metody i warunków. Gotowe kalkulatory z zabezpieczeniami mają chronioną konfigurację.
- Zmiana hydracji zapisanej receptury wymaga rozpoznanej mąki i ważonej wody. Przy zakwasie trzeba rozpisać udział mąki i wody albo jednoznacznie połączyć etapy. Niejednoznaczne powiązania, miary objętościowe i części użyte równolegle wymagają rozpisania w kalkulatorze ciasta.
- Sugestie fermentacji, dawkowania drożdży i hydracji wyjściowej korzystają z parametrów z własnych prób lub sprawdzonego wzorca. Średnia ważona białka jest dostępna przy kompletnych danych. Siła W, P/L i stabilność mieszanki wymagają pomiaru lub osobnego zweryfikowanego modelu.
- Testy przeglądarkowe wykonano w Chromium na komputerze i z profilami iPhone 13 oraz Pixel 7, także w zainstalowanej PWA. Pozostaje test systemowej klawiatury i schowka na fizycznym iPhonie oraz Androidzie. Import z linku sprawdzono na odpowiedzi testowej ze zdjęciami, więc działanie poszczególnych stron zewnętrznych wymaga osobnego sprawdzenia.

## Testy

`node --test tests/*.test.cjs` uruchamia 36 testów konfiguracji, obliczeń i walidacji. Obejmują m.in. hydrację z kilkoma zaczynami, bilans masy, średnią białka, brak danych, konwersje z jawną gęstością, dzielenie przez zero, cykle, niepoprawne wejście, solankę i temperatury wewnętrzne.

Testy przeglądarkowe sprawdziły wszystkie 46 widoków z katalogu, włączenie i ukrycie działu, tworzenie i edycję konfiguracji, import i eksport ze schowka, wersje, ulubione i historię po przeładowaniu, zmianę hydracji z zakwasem i kontynuacją etapu, zapis skali jako odrębnej receptury, odczyt oryginału, zapis ciasta z kalkulatora, bazy i próby ze zdjęciami, kopię i przywracanie danych oraz działanie offline. Regresje sprawdzono w dotychczasowej edycji przepisów, wyszukiwaniu, eksporcie PDF, marynatach, imporcie receptur z ChatGPT i OCR ze zdjęcia.

## Pliki

| Plik | Rola |
| --- | --- |
| `index.html`, `cookbook-storage.js`, `sw.js` | Nawigacja, istniejący zapis i kopie zapasowe, powiązanie receptur, zasoby offline. |
| `calculator-engine.js` | Walidator, parser i obliczenia. |
| `calculator-ui.js`, `calculator-ui.css` | Katalog, formularze i edytor. |
| `calculator-baking.js`, `calculator-kitchen.js` | Konfiguracje fabryczne i zaawansowany kalkulator ciasta. |
| `calculator-databases.js`, `calculator-lab.js` | Bazy i dokumentowanie prób. |
| `calculator-recipes.js` | Przeliczanie i zapis receptur. |
| `calculator-ai.js`, `CALCULATORS_SCHEMA.md`, `CALCULATORS_IMPLEMENTATION.md`, `README.md` | Instrukcja dla ChatGPT, format JSON i dokumentacja modułu. |
| `tests/calculator-engine.test.cjs`, `tests/calculator-baking.test.cjs`, `tests/calculator-kitchen.test.cjs` | Testy obliczeń, konfiguracji i bezpieczeństwa parsera. |
