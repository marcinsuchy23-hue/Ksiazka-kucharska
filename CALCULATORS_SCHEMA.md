# Schemat kalkulatorów Mojej kuchni

Konfiguracja `version: 1` jest pojedynczym obiektem JSON opisującym formularz, obliczenia, wyniki i wartości domyślne. Aplikacja sprawdza konfigurację przed zapisaniem. Karty mąk i produktów oraz historia obliczeń są przechowywane oddzielnie.

## Obiekt kalkulatora

| Klucz | Znaczenie |
| --- | --- |
| `version` | Liczba `1`. |
| `id` | Identyfikator o długości do 60 znaków, np. `scale-dessert`. Zaczyna się literą ASCII lub cyfrą. Może zawierać litery ASCII, cyfry, myślnik i podkreślenie. |
| `name` | Nazwa wyświetlana na liście, do 100 znaków. |
| `category` | Identyfikator kategorii o długości do 70 znaków, np. `custom`, `bread`, `pizza`, `cooking`, `pastry` lub `gastronomy`. |
| `fields` | Lista pól w kolejności ich wyświetlania. |
| `results` | Lista wyników. Każdy ma `id`, `label` i `formula`. Może być pusta, jeżeli kalkulator pokazuje wynik w tabeli. |
| `description`, `icon` | Opcjonalny opis (do 500 znaków) i ikona (do 30 znaków). |
| `tables` | Opcjonalne tabele wyników powiązane z polami listowymi. |
| `warnings` | Opcjonalne reguły wyświetlania komunikatów. |
| `sources` | Opcjonalna lista źródeł. Każda pozycja ma `label` i pełny adres HTTP lub HTTPS w `url`, bez danych logowania. |

Identyfikatory pól, wyników i kolumn mogą mieć do 60 znaków. Zaczynają się literą ASCII lub podkreśleniem i zawierają wyłącznie litery ASCII, cyfry i podkreślenie. `true`, `false`, `null` i nazwy związane z prototypem obiektu są zastrzeżone. Pola i wyniki mają wspólną przestrzeń nazw. Identyfikatory kolumn są unikalne w obrębie listy. W tabeli nazwa kolumny wiersza ma pierwszeństwo przed taką samą nazwą pola całego kalkulatora.

## Pola i jednostki

Każde pole ma `id`, `label` i `type`. Wartość początkową opisuje `default`, tekst wyjaśniający `help`, a jednostkę `unit`. Etykieta może mieć do 100 znaków, a pomoc do 400 znaków. Dla liczb można ustawić `min`, `max` i `step`. Minimum i maksimum obowiązują dla wartości domyślnych i wpisywanych. `step` jest dodatnią liczbą lub tekstem `"any"`. Liczba wymaga, aby wartość zmieniała się co wskazany krok względem `min` lub zera. Suwak bez podanego zakresu i kroku używa zakresu 0–100 i kroku 1. Ustaw `required: true` dla wartości niezbędnych do obliczenia. Brak danych oznacza `null`. Zero pozostaje wartością liczbową. Formularz przyjmuje przecinek lub kropkę dziesiętną, a w samym JSON liczby mają zapis z kropką.

| Typ | Wartość |
| --- | --- |
| `number` | Liczba. |
| `range` | Liczba wybierana suwakiem. |
| `text` | Tekst. |
| `select` | Wartość wybrana z listy `options` z wpisami `{ "value": "id", "label": "Nazwa" }`. Wartość może być niepustym tekstem, skończoną liczbą lub `true` albo `false`. Wartości po zamianie na tekst muszą być unikalne. |
| `boolean` | `true` lub `false`. |
| `date` | Tekst w formacie `YYYY-MM-DD`. |
| `time` | Tekst w formacie `HH:mm` z opcjonalnymi sekundami. |
| `datetime` | Tekst w formacie `YYYY-MM-DDTHH:mm` z opcjonalnymi sekundami. |
| `ingredients`, `flours` | Lista edytowalnych wierszy z kolumnami zdefiniowanymi w `columns`. |

Kolumny listy to pola proste. W kolumnie można dodatkowo wybrać mąkę (`flour`) albo produkt (`product`) z bazy użytkownika. Wiersze wartości domyślnej to obiekty o kluczach odpowiadających `id` kolumn. Listy nie zagnieżdżają się. Pole listowe może opisywać np. masy składników i odpowiadające im dane z etykiet.

Opcjonalny `fromProfile` w kolumnie określa parametr, który formularz może podstawić po wybraniu mąki lub produktu. Przykładowe klucze to `protein`, `absorption`, `breadHydration`, `pizzaHydration`, `kcal`, `carbs`, `fat`, `fiber`, `price` oraz `density`. Brakująca wartość z karty pozostaje `null` i może zostać uzupełniona dla danego obliczenia. Źródła i wartości zapisane w bazie opisuje osobna karta użytkownika.

`formula` w polu prostym lub kolumnie opisuje wartość obliczaną. `visibleWhen` jest warunkiem widoczności. `hidden: true` pozwala zachować parametr poza formularzem. Pole ukryte może być używane we wzorach. Wymagalność i błędy wejścia są sprawdzane dla widocznych pól. Jeżeli wartość dotyczy tylko jednego trybu pracy kalkulatora, uzależnij samą formułę od trybu. Zależności wynikają z użytych nazw parametrów. Silnik sprawdza poprawność odwołań i odrzuca cykle obliczeń. Pole `unit` opisuje wartość. Konwersję wykonuje formuła.

`convert` rozpoznaje jednostki masy (`mg`, `g`, `dag`, `dkg`, `kg`, `oz`, `lb`), objętości (`ml`, `cl`, `dl`, `l`), czasu (`s`, `min`, `h`, `d`), długości (`mm`, `cm`, `m`, `in`) oraz temperatury (`°C`, `°F`, `K`). Jednostki powinny należeć do tej samej grupy. Masę i objętość można łączyć przez podanie dodatniej gęstości w g/ml. Na przykład `convert(1.25, "kg", "g")` zwraca `1250`, a `convert(100, "ml", "g", 0.9)` zwraca `90`.

W `unit` można użyć jednostek z `convert` oraz poniższych jednostek prezentacyjnych. Jeżeli potrzebnej jednostki nie ma na liście, użyj jej w etykiecie.

- Ilość i proporcja `szt.`, `szt`, `os.`, `porcje`, `porcja`, `%`, `p.p.`, `x`, `×`, `ppm`.
- Koszt `zł`, `PLN`, `zł/kg`, `zł/l`, `zł/szt.`, `zł/porcję`.
- Skład i gęstość `g/ml`, `kg/l`, `g/l`, `l/kg`, `ml/g`, `g/kg`, `g/100 g`, `ml/100 g`, `kcal`, `kcal/100 g`, `Bloom`, `pkt/kg`, `pH`, `°Bx`.
- Powierzchnia, czas i pozostałe `cm²`, `cm³`, `m²`, `m³`, `mm²`, `godz.`, `dni`, `minuty`, `sekundy`, `°`, `°C/h`, `kW`, `kWh`.

## Wyniki, tabele i ostrzeżenia

- Wynik ma `id`, `label`, `formula` i może mieć `unit`, `precision`, `estimated` oraz `help`. `precision` ustala wyświetlaną liczbę miejsc po przecinku od 0 do 10. `estimated: true` oznacza oszacowanie, którego założenia warto wyjaśnić w `help`.
- Tabela ma `label`, `list` i `columns`. `list` wskazuje `id` pola listowego. Kolumny wynikowe mają `label`, `formula` i opcjonalnie `unit`, `precision` oraz `estimated`. Każda formuła tabeli oblicza wartość dla jednego wiersza. Można w niej użyć nazw kolumn tego wiersza i parametrów całego kalkulatora.
- Ostrzeżenie ma warunek `when` i treść `text`. Ustaw `blocking: true`, jeżeli dany stan powinien zgłosić błąd blokujący wynik.
- Źródła mają `label` i `url`. Przy szacunkach opisz zakres i założenia modelu. Przy parametrach bezpieczeństwa żywności podaj wiarygodne źródło i warunki jego stosowania.

## Język formuł

Wyrażenie korzysta z identyfikatorów, nawiasów i literałów liczbowych lub tekstowych oraz `true`, `false` i `null`. Dostępne są działania `+`, `-`, `*`, `/`, `%` (reszta z dzielenia), `**`, porównania `==`, `!=`, `===`, `!==`, `<`, `<=`, `>` i `>=` oraz operatory logiczne `&&`, `||` i `!`. Porównanie równości nie zamienia liczby na tekst ani odwrotnie.

| Funkcja | Znaczenie |
| --- | --- |
| `if(warunek, tak, nie)` | Oblicza tylko wybraną gałąź. |
| `coalesce(a,b,...)` | Pierwsza wartość różna od `null`. |
| `sum(lista,"kolumna")` | Suma znanych wartości liczbowych kolumny. |
| `weighted(lista,"waga","wartość")` | Średnia ważona. Brak wartości dla dodatniej wagi daje `null`. |
| `len(x)` | Długość tekstu lub liczba wierszy. |
| `min(...)`, `max(...)` | Najmniejsza albo największa wartość. |
| `abs(x)`, `round(x[,miejsca])`, `floor(x)`, `ceil(x)` | Wartość bezwzględna i zaokrąglenia. `round` przyjmuje od 0 do 10 miejsc po przecinku. |
| `sqrt(x)`, `pow(a,b)` | Pierwiastek i potęga. |
| `convert(x,"z","na"[,gęstość])` | Konwersja między jednostkami. Przy zmianie masy na objętość lub odwrotnie wymaga gęstości w g/ml. |
| `addHours(datetime,godziny)` | Dodaje godziny do daty z godziną w formacie formularza. |
| `hoursBetween(początek,koniec)` | Odstęp w godzinach między datami z godziną. Obliczenia kalendarzowe operują na wpisanych godzinach bez przesunięć strefy i zmian czasu. |

Dzielenie przez zero lub niedostępne dane w działaniu matematycznym zwracają `null`. Przykład jawnego zabezpieczenia daje `if(original > 0, target / original, null)`. Jeżeli suma jest obliczana wyłącznie z dostępnych wierszy, zaznacz to w opisie albo ostrzeżeniu. Silnik nie uruchamia JavaScriptu z formuł i nie pozwala sięgać po dowolne właściwości obiektów.

Limity konfiguracji obejmują 60 pól, 40 wyników, 12 tabel, 20 kolumn w pojedynczej liście lub tabeli, 40 ostrzeżeń i 20 źródeł. Formuła mieści do 800 znaków i 256 tokenów. Lista obliczeń ma do 200 wierszy.

## Przykład skalowania deseru

```json
{
  "version": 1,
  "id": "scale-dessert",
  "name": "Skalowanie składników deseru",
  "description": "Przelicza masy składników na wybraną liczbę porcji.",
  "icon": "🍰",
  "category": "custom",
  "fields": [
    {"id":"original","label":"Liczba porcji w przepisie","type":"number","min":1,"step":1,"default":4,"required":true},
    {"id":"target","label":"Oczekiwana liczba porcji","type":"number","min":1,"step":1,"default":10,"required":true},
    {"id":"ingredients","label":"Składniki","type":"ingredients","columns":[
      {"id":"item","label":"Składnik","type":"text","required":true},
      {"id":"mass","label":"Masa","type":"number","unit":"g","min":0,"required":true}
    ],"default":[{"item":"Śmietanka","mass":200},{"item":"Czekolada","mass":120}]}
  ],
  "results": [
    {"id":"factor","label":"Mnożnik","formula":"target / original","precision":3},
    {"id":"total","label":"Łączna masa","formula":"sum(ingredients, \"mass\") * factor","unit":"g","precision":1}
  ],
  "tables": [{"label":"Masy do nowej liczby porcji","list":"ingredients","columns":[
    {"label":"Składnik","formula":"item"},
    {"label":"Nowa masa","formula":"mass * factor","unit":"g","precision":1}
  ]}]
}
```

Dla 4 porcji pierwotnych i 10 docelowych mnożnik wynosi 2,5. Aplikacja podaje 500 g śmietanki, 300 g czekolady i 800 g łącznie.

## Tworzenie z ChatGPT i import

1. W Kalkulatorach wybierz **Utwórz kalkulator** i **Stwórz za pomocą AI**. Skopiuj instrukcję dla ChatGPT. Jej treść jest też dostępna w [calculator-ai.js](calculator-ai.js).
2. Wklej instrukcję do ChatGPT i dopisz opis zadania, jednostki, źródło wzoru oraz przypadek z oczekiwanym wynikiem. Poproś o jeden obiekt JSON w wersji 1.
3. Skopiuj zwrócony JSON. W aplikacji wybierz **Importuj JSON ze schowka**. Jeżeli przeglądarka prosi o zgodę na odczyt, potwierdź ją albo wklej JSON ręcznie w formularzu importu.
4. Sprawdź podgląd i przetestuj wartości typowe oraz graniczne. Zapisz konfigurację po sprawdzeniu wyników. Aplikacja oblicza wyniki lokalnie i do tego działania nie wymaga połączenia z ChatGPT.
