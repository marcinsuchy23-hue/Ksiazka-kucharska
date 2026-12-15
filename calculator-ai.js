(() => {
  const example = {
    version: 1,
    id: 'scale-dessert',
    name: 'Skalowanie składników deseru',
    description: 'Przelicza masy składników na wybraną liczbę porcji.',
    icon: '🍰',
    category: 'custom',
    fields: [
      {id:'original',label:'Liczba porcji w przepisie',type:'number',min:1,step:1,default:4,required:true},
      {id:'target',label:'Oczekiwana liczba porcji',type:'number',min:1,step:1,default:10,required:true},
      {id:'ingredients',label:'Składniki',type:'ingredients',columns:[
        {id:'item',label:'Składnik',type:'text',required:true},
        {id:'mass',label:'Masa',type:'number',unit:'g',min:0,required:true}
      ],default:[{item:'Śmietanka',mass:200},{item:'Czekolada',mass:120}]}
    ],
    results: [
      {id:'factor',label:'Mnożnik',formula:'target / original',precision:3},
      {id:'total',label:'Łączna masa',formula:'sum(ingredients, "mass") * factor',unit:'g',precision:1}
    ],
    tables: [{label:'Masy do nowej liczby porcji',list:'ingredients',columns:[
      {label:'Składnik',formula:'item'},
      {label:'Nowa masa',formula:'mass * factor',unit:'g',precision:1}
    ]}]
  };

  globalThis.calculatorChatGPTPrompt = `Moja kuchnia — generator kalkulatorów w schemacie JSON wersji 1

Utwórz konfigurację kalkulatora na podstawie mojego opisu. Jeśli brakuje informacji o równaniu, jednostkach, źródłach lub warunkach stosowania, dopytaj. Po uzgodnieniu zwróć jeden kompletny obiekt jako poprawny JSON do skopiowania. Użyj podwójnych cudzysłowów, kropki dziesiętnej w liczbach JSON i null dla nieznanych danych. Pomiń komentarze, pliki, linki do pobrania i dodatkowy tekst wokół obiektu. Nie proś o klucze API ani dane konta.

Obiekt ma pola version (liczba 1), id, name, category, fields i results. Opcjonalne pola to description, icon, tables, warnings i sources. Jako category wpisz "custom". Nadaj kalkulatorowi identyfikator podobny do "scale-dessert". Identyfikatory parametrów i kolumn zaczynaj małą literą i używaj liter ASCII, cyfr i podkreślenia. Użyj do 60 znaków w identyfikatorze. Identyfikatory pól i wyników muszą być unikalne, a identyfikatory kolumn unikalne w obrębie listy. Zdefiniuj przynajmniej jeden wynik lub tabelę. Gdy kalkulator ma tylko wyniki tabelaryczne, wpisz results: [].

Pole ma id, label i type. Typy to number, text, select, boolean, range, date, time, datetime, ingredients i flours. Odpowiednie dla pola ustawienia to default, unit, min, max, step, required, formula, visibleWhen, help, hidden, options i columns. default musi odpowiadać typowi i zakresowi. options to lista {"value":"id","label":"Etykieta"} dla select. Daty wpisuj jako YYYY-MM-DD, godziny jako HH:mm, wartość datetime jako YYYY-MM-DDTHH:mm. ingredients i flours definiuj przez columns, z domyślną listą obiektów mapujących identyfikatory kolumn na wartości. Formuły można nadać poszczególnym kolumnom. W kolumnach możesz dodatkowo użyć typu flour lub product, wybierającego rekord z lokalnej bazy. Opcjonalne fromProfile określa pobierany parametr, np. protein lub density. Pole ukryte warunkiem wciąż może być używane we wzorze. Uwzględnij wybrany tryb w formule, jeśli ukryta wartość powinna zostać pominięta.

Każdy wynik ma id, label i formula. Dopuszczalne dodatkowe właściwości to unit, precision, estimated i help. precision określa liczbę miejsc po przecinku w prezentacji (od 0 do 10). Jednostki wejść i wyników wpisuj w unit. Używaj jednostek takich jak g, kg, ml, l, min, h, cm, °C, %, szt., porcje, g/ml, zł i kcal. Jeśli potrzebnej jednostki nie ma w schemacie, podaj ją w etykiecie. Użyj tables z elementami {label,list,columns} do prezentacji wierszy listy. list to id pola listowego, a kolumny wynikowe mają label, formula i opcjonalnie unit, precision oraz estimated. Formuła wiersza może używać identyfikatorów kolumn tego wiersza i parametrów całego kalkulatora.

W formułach używaj nazw parametrów, liczb, cudzysłowów dla tekstu, null, true, false, nawiasów i operatorów + - * / % **, == != === !== < <= > >=, && || !. Operator % jest resztą z dzielenia. Dozwolone funkcje to if(warunek, tak, nie), coalesce(...), sum(lista,"kolumna"), weighted(lista,"waga","wartość"), len(x), min(...), max(...), abs(x), round(x[,miejsca]), floor(x), ceil(x), sqrt(x), pow(a,b), convert(liczba,"z","na"[,gęstość]), addHours(dataZGodziną,godziny) i hoursBetween(początek,koniec). Gęstość w g/ml jest konieczna w konwersjach masy na objętość i odwrotnie. Zapisuj konwersje jawnie. Pole unit opisuje jednostkę. Nie używaj kodu JavaScript, eval, właściwości obiektów, zmiennych globalnych, zasobów z internetu ani zależności cyklicznych.

Opisz założenia w help oraz description. warnings to lista {when,text,blocking?}, gdzie when jest wyrażeniem warunkowym, a blocking:true oznacza błąd blokujący wynik. Zabezpiecz zerowe mianowniki i brakujące parametry. Brak lub błąd ma pozostać widoczny jako brak wartości albo komunikat, nigdy jako zmyślone zero. Nie obliczaj optymalnej hydracji tylko na podstawie zawartości białka. Nie traktuj W, P/L ani stabilności mieszanki jako zwykłej średniej ważonej.

Oznacz szacunki przez estimated:true i podaj ograniczenia w help. Gdy odwołujesz się do zweryfikowanego modelu, dołącz sources jako listę {label,url} z pełnym adresem HTTPS. Dla procesów wpływających na bezpieczeństwo żywności najpierw ustal właściwe źródło, warunki stosowania i ograniczenia. Pomijaj zalecenia czasu, temperatury lub dawki bez wiarygodnej podstawy. Reguła z obliczeń masy lub proporcji nie potwierdza bezpieczeństwa procesu.

Przykład konfiguracji z listą składników i wynikami tabelarycznymi

${JSON.stringify(example,null,2)}`;
})();
