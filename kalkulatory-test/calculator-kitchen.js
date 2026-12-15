(() => {
  'use strict';

  const field = (id,label,type,extra={})=>({id,label,type,...extra});
  const number = (id,label,unit,min,max,value,extra={})=>
    field(id,label,'number',{unit,min,max,default:value,required:true,...extra});
  const select = (id,label,value,options,extra={})=>
    field(id,label,'select',{default:value,required:true,options:options.map(([value,label])=>({value,label})),...extra});
  const result = (id,label,formula,unit,precision=2,extra={})=>({id,label,formula,unit,precision,...extra});
  const column = (label,formula,unit='',precision=2)=>({label,formula,unit,precision});
  const warning = (when,text,blocking=false)=>({when,text,blocking});
  const gram = (id,label,value,extra={})=>number(id,label,'g',0,10000000,value,extra);
  const liters = (id,label,value,extra={})=>number(id,label,'l',0,1000000,value,extra);
  const percent = (id,label,value,extra={})=>number(id,label,'%',0,100,value,extra);
  const count = (id,label,value,extra={})=>number(id,label,'szt.',1,1000000,value,{step:1,...extra});
  const cash = (id,label,value,extra={})=>number(id,label,'zł',0,100000000,value,extra);
  const massColumn = gram('mass','Masa',null,{min:0.01});
  const nameColumn = field('name','Składnik','text');
  const profileColumn = field('product','Produkt z bazy','product');
  const estimate = {estimated:true};
  const source = (label,url)=>({label,url});

  function kitchen(category,id,name,description,fields,results,extra={}) {
    return {version:1,id,name,description,category,fields,results,...extra};
  }

  const meatSource = source('USDA FSIS – bezpieczne temperatury wewnętrzne',
    'https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/safe-temperature-chart');

  const cooking = [
    kitchen('cooking','scaling-recipe','Skalowanie receptury',
      'Przelicza każdy składnik proporcjonalnie i zachowuje jego jednostkę.',
      [
        count('fromPortions','Porcje w przepisie',4),
        count('toPortions','Potrzebne porcje',8),
        field('ingredients','Składniki','ingredients',{
          columns:[nameColumn,number('amount','Ilość','',0,10000000,null),field('unit','Jednostka','text')]
        })
      ],[result('factor','Mnożnik receptury','toPortions / fromPortions','×',4)],
      {tables:[{label:'Przeliczone składniki',list:'ingredients',columns:[
        column('Składnik','name'),column('Ilość','amount * factor','',3),column('Jednostka','unit')
      ]}]}
    ),
    kitchen('cooking','brine','Solanka',
      'Dwa sposoby liczenia procentu soli spotykane w recepturach. Wybierz ten zapisany w swoim przepisie.',
      [
        gram('water','Masa wody',1000,{min:0.01}),
        percent('saltPercent','Procent soli',5,{max:25}),
        select('basis','Procent oznacza', 'water',[
          ['water','Masa soli ÷ masa wody'],['solution','Masa soli ÷ masa gotowej solanki']
        ])
      ],[
        result('salt','Sól','if(basis == "water", water * saltPercent / 100, water * saltPercent / (100 - saltPercent))','g'),
        result('total','Gotowa solanka','water + salt','g'),
        result('actual','Stężenie w gotowej solance','100 * salt / total','%')
      ],{warnings:[warning('true','Kalkulator solanki smakowej. Zasady peklowania i przechowywania określa osobna, sprawdzona procedura.')]}
    ),
    kitchen('cooking','curing-labelled','Peklowanie według instrukcji',
      'Przelicza proporcję zapisaną w instrukcji konkretnego produktu albo zatwierdzonej procedurze.',
      [
        field('verified','Mam instrukcję dla tego preparatu, produktu i metody','boolean',{default:false}),
        gram('baseMass','Masa produktu z instrukcji',null,{min:0.01}),
        gram('baseCure','Ilość preparatu dla masy z instrukcji',null,{min:0.001}),
        gram('targetMass','Masa przygotowywanego produktu',null,{min:0.01})
      ],[result('amount','Ilość tego samego preparatu','if(verified, baseCure * targetMass / baseMass, null)','g',3)],
      {
        warnings:[
          warning('!verified','Zaznacz potwierdzenie po sprawdzeniu instrukcji stosowanego preparatu.',true),
          warning('verified','Przestrzegaj wszystkich warunków instrukcji, w tym zakresu partii, czasu, temperatury i dokładności wagi. Zmiana preparatu wymaga ponownego sprawdzenia instrukcji.')
        ],
        sources:[source('USDA FSIS – obliczenia technologiczne przy peklowaniu',
          'https://www.fsis.usda.gov/policy/fsis-directives/7620.3')]
      }
    ),
    kitchen('cooking','vinegar-brine','Zalewa octowa',
      'Liczy proporcję zalewy smakowej dla octu, którego kwasowość jest podana w gramach kwasu na 100 ml. Odmierz ocet i dopełnij wodą do docelowej objętości.',
      [
        number('batch','Docelowa objętość zalewy','ml',0.01,10000000,1000),
        percent('vinegarStrength','Kwasowość octu w g na 100 ml',10,{min:0.01}),
        percent('targetStrength','Docelowa kwasowość w g na 100 ml',3)
      ],[
        result('vinegar','Ocet','if(targetStrength <= vinegarStrength, batch * targetStrength / vinegarStrength, null)','ml'),
        result('water','Orientacyjna ilość wody do dopełnienia','if(targetStrength <= vinegarStrength, batch - vinegar, null)','ml',2,estimate)
      ],{
        warnings:[
          warning('targetStrength > vinegarStrength','Wybierz stężenie docelowe nieprzekraczające stężenia octu.',true),
          warning('true','Do przetworów korzystaj z przebadanej receptury. Wynik obliczenia nie określa pH ani bezpieczeństwa przechowywania.')
        ],
        sources:[source('National Center for Home Food Preservation – ogólne zasady marynowania',
          'https://nchfp.uga.edu/how/pickle/general-information-pickling/')]
      }
    ),
    kitchen('cooking','dilution','Rozcieńczanie',
      'Wyznacza ilość wody do dodania do roztworu o znanym stężeniu masowym. Zakłada brak strat.',
      [
        gram('before','Masa roztworu przed dolaniem',500,{min:0.01}),
        percent('strength','Stężenie początkowe',10,{min:0.01}),
        percent('target','Stężenie docelowe',5,{min:0.01})
      ],[
        result('total','Masa po rozcieńczeniu','if(target <= strength, before * strength / target, null)','g'),
        result('water','Woda do dodania','if(target <= strength, total - before, null)','g')
      ],{warnings:[warning('target > strength','Dolanie wody może wyłącznie obniżyć stężenie.',true)]}
    ),
    kitchen('cooking','sauce-reduction','Redukcja sosu',
      'Liczy, ile masy powinno odparować oraz jak zmieni się stężenie składników, które pozostają w naczyniu.',
      [
        gram('before','Masa sosu przed redukcją',1000,{min:0.01}),
        gram('after','Docelowa masa sosu',600,{min:0.01})
      ],[
        result('evaporated','Do odparowania','if(after <= before, before - after, null)','g'),
        result('loss','Ubytek masy','if(after <= before, 100 * (before - after) / before, null)','%'),
        result('factor','Wzrost stężenia składników nieodparowujących','if(after <= before, before / after, null)','×',2,estimate)
      ],{warnings:[warning('after > before','Po redukcji masa nie może być większa od początkowej.',true)]}
    ),
    kitchen('cooking','sous-vide-plan','Plan czasu sous-vide',
      'Układa czas pracy z danych zatwierdzonej procedury dla konkretnej grubości, temperatury i rodzaju produktu.',
      [
        field('verified','Mam procedurę dla używanego produktu, grubości i temperatury','boolean',{default:false}),
        field('start','Włożenie produktu do przygotowanej kąpieli','datetime',{required:true}),
        number('reach','Czas dojścia środka do temperatury wg procedury','min',0,1440,null),
        number('hold','Czas utrzymania środka w temperaturze wg procedury','min',0,10080,null)
      ],[
        result('minutes','Łączny czas z procedury','if(verified, reach + hold, null)','min'),
        result('holdStart','Początek utrzymania temperatury','if(verified, addHours(start, reach / 60), null)',''),
        result('finish','Koniec etapu wg planu','if(verified, addHours(start, minutes / 60), null)','')
      ],{
        warnings:[
          warning('!verified','Użyj zatwierdzonej procedury obejmującej ten produkt, grubość i temperaturę.',true),
          warning('verified','Sprawdź warunki rozgrzania, schładzania i przechowywania w swojej procedurze. Sam czas na zegarze nie potwierdza osiągnięcia temperatury w środku produktu.')
        ],
        sources:[
          source('FDA Food Code 2022 – pakowanie ze zmniejszoną zawartością tlenu, § 3-502.12',
            'https://www.fda.gov/food/fda-food-code/food-code-2022'),
          source('USDA FSIS – Revised Appendix A, gotowanie mięsa i drobiu',
            'https://www.fsis.usda.gov/guidelines/2021-0014')
        ]
      }
    ),
    kitchen('cooking','meat-temperature','Temperatura w środku produktu',
      'Minimalne temperatury wewnętrzne z tabeli USDA dla typowego gotowania i pieczenia.',
      [
        select('food','Produkt','whole',[
          ['whole','Cały kawałek wołowiny, wieprzowiny, cielęciny lub jagnięciny'],
          ['ground','Mięso mielone wołowe, wieprzowe, cielęce lub jagnięce'],
          ['poultry','Drób, również mielony, podroby drobiowe i farsz'],
          ['fish','Ryby i owoce morza wg tabeli USDA'],
          ['eggs','Potrawy jajeczne'],
          ['leftovers','Odgrzewane resztki i zapiekanki']
        ]),
        number('measured','Zmierzona temperatura wewnętrzna','°C',0,150,null,{required:false,
          help:'Włóż termometr w najgrubszą część. Omijaj kość, tłuszcz i chrząstkę.'})
      ],[
        result('minimum','Minimalna temperatura wewnętrzna',
          'if(food == "whole" || food == "fish", 62.8, if(food == "ground" || food == "eggs", 71.1, 73.9))','°C',1),
        result('rest','Minimalny odpoczynek wymagany w tabeli USDA','if(food == "whole", 3, 0)','min',0,
          {help:'Całe wymienione kawałki po zdjęciu z ognia odpoczywają co najmniej 3 minuty przed krojeniem lub jedzeniem.'})
      ],{
        warnings:[
          warning('food == "whole"','Po osiągnięciu 62,8 °C i zdjęciu z ognia odczekaj co najmniej 3 minuty przed krojeniem lub jedzeniem.'),
          warning('measured != null && measured < minimum','Podana temperatura jest niższa od minimum dla wybranego produktu.')
        ],
        sources:[meatSource]
      }
    ),
    kitchen('cooking','rice-water','Ryż i woda',
      'Skaluje proporcję z opakowania lub sprawdzonego przepisu. Policz wodę dla używanego ryżu i metody gotowania.',
      [
        number('rice','Ilość suchego ryżu w miarce','ml',0.01,100000,250),
        number('ratio','Woda na jedną część ryżu objętościowo','×',0.01,30,null,
          {help:'Przy proporcji ryż:woda 1:1,5 wpisz 1,5. Użyj tej samej miarki.'})
      ],[result('water','Woda','rice * ratio','ml')]
    )
  ];

  const unitChoices = [
    ['g','g'], ['kg','kg'], ['ml','ml'], ['l','l'], ['tsp','łyżeczka miarowa (5 ml)'],
    ['tbsp','łyżka miarowa (15 ml)'], ['cup','szklanka miarowa (250 ml)']
  ];
  const unitFactor = name=>`if(${name} == "kg" || ${name} == "l", 1000, if(${name} == "tsp", 5, if(${name} == "tbsp", 15, if(${name} == "cup", 250, 1))))`;
  const isMass = name=>`${name} == "g" || ${name} == "kg"`;
  cooking.push(
    kitchen('cooking','kitchen-units','Jednostki kuchenne',
      'Zamienia jednostki masy i objętości. Do zamiany gramów na mililitry lub odwrotnie potrzebna jest gęstość.',
      [
        number('quantity','Ilość','',0,10000000,250),
        select('from','Jednostka wejściowa','g',unitChoices),
        select('to','Jednostka wyniku','kg',unitChoices),
        number('density','Gęstość produktu','g/ml',0.001,100,null,{required:false,
          help:'Użyj gęstości zmierzonej dla danego produktu i sposobu odmierzania.'}),
        field('inputIsMass','Masa wejściowa','boolean',{hidden:true,formula:isMass('from')}),
        field('outputIsMass','Masa wyniku','boolean',{hidden:true,formula:isMass('to')})
      ],[
        result('converted','Ilość w jednostce docelowej',
          `if(inputIsMass == outputIsMass, quantity * ${unitFactor('from')} / ${unitFactor('to')}, if(density != null, quantity * ${unitFactor('from')} / ${unitFactor('to')} * if(inputIsMass, 1 / density, density), null))`,'',4),
        result('convertedUnit','Jednostka','to','')
      ],{warnings:[warning('inputIsMass != outputIsMass && density == null','Podaj gęstość, aby przeliczyć masę na objętość.',true)]}
    ),
    kitchen('cooking','nutrition','Wartości odżywcze',
      'Szacuje wartości z mas składników i danych na 100 g z etykiet. Wprowadź porcje, aby zobaczyć wynik na porcję.',
      [
        count('portions','Porcje',4),
        field('ingredients','Składniki','ingredients',{columns:[
          nameColumn,profileColumn,massColumn,
          number('kcal','Energia / 100 g','kcal',0,1000,null,{required:false,fromProfile:'kcal'}),
          number('protein','Białko / 100 g','g',0,100,null,{required:false,fromProfile:'protein'}),
          number('carbs','Węglowodany / 100 g','g',0,100,null,{required:false,fromProfile:'carbs'}),
          number('fat','Tłuszcz / 100 g','g',0,100,null,{required:false,fromProfile:'fat'}),
          number('fiber','Błonnik / 100 g','g',0,100,null,{required:false,fromProfile:'fiber'})
        ]})
      ],[
        result('totalMass','Masa składników','sum(ingredients, "mass")','g'),
        result('kcal','Energia w całej recepturze','weighted(ingredients, "mass", "kcal") * totalMass / 100','kcal',1,estimate),
        result('kcalPortion','Energia na porcję','kcal / portions','kcal',1,estimate),
        ...[
          ['protein','Białko'], ['carbs','Węglowodany'], ['fat','Tłuszcz'], ['fiber','Błonnik']
        ].flatMap(([id,label])=>[
          result(id,label+' w całej recepturze',`weighted(ingredients, "mass", "${id}") * totalMass / 100`,'g',1,estimate),
          result(id+'Portion',label+' na porcję',`${id} / portions`,'g',1,estimate)
        ])
      ],{warnings:[warning('totalMass > 0 && (kcal == null || protein == null || carbs == null || fat == null || fiber == null)',
        'Niepełne wartości na 100 g pozostawiają odpowiadające im wyniki puste.')]}
    ),
    kitchen('cooking','ingredient-substitution','Zamienniki składników',
      'Skaluje proporcję zamiennika zapisaną na etykiecie lub w sprawdzonym przepisie.',
      [
        field('originalName','Składnik oryginalny','text'),
        field('replacementName','Zamiennik','text'),
        number('base','Ilość oryginału w proporcji','',0.001,1000000,1),
        number('replacement','Ilość zamiennika w tej proporcji','',0.001,1000000,1),
        number('wanted','Ilość oryginału w przepisie','',0,10000000,null),
        field('replacementUnit','Jednostka zamiennika','text',{default:'g'})
      ],[
        result('amount','Ilość zamiennika','wanted * replacement / base','',3),
        result('unitResult','Jednostka zamiennika','replacementUnit','')
      ],{warnings:[warning('true','Sprawdź, czy podana proporcja dotyczy tej samej wersji produktu. Smak, konsystencja i alergeny mogą się różnić.')]}
    )
  );

  const shapes = [['round','Okrągła'],['rect','Prostokątna']];
  function formDimensions(prefix,label,diameter,length,width,depth) {
    return [
      select(prefix+'Shape','Kształt '+label,'round',shapes),
      number(prefix+'Diameter','Średnica '+label,'cm',0.1,1000,diameter,{visibleWhen:`${prefix}Shape == "round"`}),
      number(prefix+'Length','Długość '+label,'cm',0.1,1000,length,{visibleWhen:`${prefix}Shape == "rect"`}),
      number(prefix+'Width','Szerokość '+label,'cm',0.1,1000,width,{visibleWhen:`${prefix}Shape == "rect"`}),
      number(prefix+'Depth','Wysokość warstwy '+label,'cm',0.1,1000,depth)
    ];
  }
  const formVolume = p=>`if(${p}Shape == "round", 3.141592653589793 * pow(${p}Diameter / 2, 2), ${p}Length * ${p}Width) * ${p}Depth`;

  const pastry = [
    kitchen('pastry','pan-size','Przeliczanie wielkości form',
      'Porównuje pojemności warstw. Zmierz wnętrze i wpisz planowaną wysokość ciasta, np. tę samą dla obu form.',
      [
        ...formDimensions('old','starej formy',20,24,20,4),
        ...formDimensions('new','nowej formy',24,30,22,4)
      ],[
        result('before','Objętość warstwy w starej formie',formVolume('old'),'ml',0),
        result('after','Objętość warstwy w nowej formie',formVolume('new'),'ml',0),
        result('factor','Mnożnik receptury','after / before','×',4)
      ],{warnings:[warning('true','Wynik zakłada równe ścianki i dno. Czas pieczenia sprawdź względem grubości warstwy i formy.')]}
    ),
    kitchen('pastry','gelatin-bloom','Żelatyna i Bloom',
      'Szacunkowa zamiana dwóch żelatyn o znanej sile Bloom według proporcji pierwiastkowej.',
      [
        gram('amount','Żelatyna w recepturze',10,{min:0.01}),
        number('oldBloom','Bloom żelatyny z receptury','Bloom',50,350,200),
        number('newBloom','Bloom używanej żelatyny','Bloom',50,350,250),
        gram('sheet','Masa jednego suchego listka',null,{min:0.01,required:false})
      ],[
        result('grams','Szacowana masa zamiennika','amount * sqrt(oldBloom / newBloom)','g',2,estimate),
        result('sheets','Szacunkowa liczba listków','if(sheet != null, grams / sheet, null)','szt.',2,estimate)
      ],{
        warnings:[warning('true','Zrób próbę przy zamianie. Kwasowość, cukier, czas i temperatura wpływają na żelowanie.')],
        sources:[source('ChefSteps – żelatyna i Bloom','https://www.chefsteps.com/ingredients/gelatin')]
      }
    ),
    kitchen('pastry','ganache','Ganache',
      'Rozdziela masę ganache zgodnie z proporcją czekolady do śmietanki z receptury.',
      [
        gram('batch','Łączna masa czekolady i śmietanki',450,{min:0.01}),
        number('chocolateParts','Części czekolady','',0.01,100,2),
        number('creamParts','Części śmietanki','',0.01,100,1)
      ],[
        result('chocolate','Czekolada','batch * chocolateParts / (chocolateParts + creamParts)','g'),
        result('cream','Śmietanka','batch - chocolate','g')
      ],{warnings:[warning('true','Dobierz proporcję do rodzaju czekolady i zastosowania. Wynik obejmuje czekoladę i śmietankę przed stratami w produkcji.')]}
    ),
    kitchen('pastry','sugar-syrup','Syrop cukrowy',
      'Bilans sacharozy i wody. Podajesz masę roztworu i procent masowy cukru.',
      [
        gram('batch','Masa syropu',500,{min:0.01}),
        percent('sugarPercent','Udział sacharozy',50,{max:70})
      ],[
        result('sugar','Sacharoza','batch * sugarPercent / 100','g'),
        result('water','Woda','batch - sugar','g'),
        result('brix','°Bx czystego roztworu sacharozy','sugarPercent','°Bx')
      ],{warnings:[warning('true','Wartość °Bx dotyczy sacharozy i wody. Po odparowaniu wody stężenie wzrośnie.')]}
    ),
    kitchen('pastry','egg-quantities','Jajka na gramy',
      'Przelicza ważoną masę jaj bez skorupki albo wybraną część. Wpisz średnią masę z własnych jaj.',
      [
        select('part','Ważona część','whole',[['whole','Całe jajko bez skorupki'],['white','Białko'],['yolk','Żółtko']]),
        gram('massPerEgg','Średnia masa tej części z jednego jajka',null,{min:0.01,max:1000}),
        gram('needed','Docelowa masa tej części',150,{min:0.01})
      ],[
        result('exact','Równowartość jajek','needed / massPerEgg','szt.',2,estimate),
        result('prepare','Jajka do przygotowania','ceil(round(exact, 9))','szt.',0,estimate),
        result('leftover','Szacunkowy nadmiar do odważenia','prepare * massPerEgg - needed','g',2,estimate)
      ],{warnings:[warning('true','Odważ potrzebną masę po rozbiciu jaj. Wynik w sztukach jest orientacyjny.')]}
    ),
    kitchen('pastry','ice-cream-balance','Bilans lodów i sorbetu',
      'Liczy PAC i POD na kilogram mieszanki, suchą masę i tłuszcz z danych składników.',
      [
        field('ingredients','Mieszanka','ingredients',{columns:[
          nameColumn,massColumn,
          number('pac','PAC względem sacharozy = 100','',0,1000,null,{required:false}),
          number('pod','POD względem sacharozy = 100','',0,1000,null,{required:false}),
          percent('solids','Sucha masa',null,{required:false}),
          percent('fat','Tłuszcz',null,{required:false})
        ]})
      ],[
        result('mass','Masa mieszanki','sum(ingredients, "mass")','g'),
        result('pac','PAC mieszanki','weighted(ingredients, "mass", "pac") * 10','pkt/kg',1,estimate),
        result('pod','POD mieszanki','weighted(ingredients, "mass", "pod") * 10','pkt/kg',1,estimate),
        result('solids','Sucha masa','weighted(ingredients, "mass", "solids")','%',2,estimate),
        result('fat','Tłuszcz','weighted(ingredients, "mass", "fat")','%',2,estimate)
      ],{warnings:[warning('true','Dla sacharozy wpisz PAC 100 i POD 100. Dla innych składników używaj wartości na wspólnej skali z tabeli technologicznej. Brak danych pozostawia odpowiadający mu wynik pusty.')]}
    ),
    kitchen('pastry','chocolate-tempering','Temperowanie czekolady',
      'Prowadzi po temperaturach podanych przez producenta konkretnej czekolady dla wybranej metody.',
      [
        number('melt','Temperatura topnienia z instrukcji','°C',20,75,null),
        number('cool','Temperatura schłodzenia z instrukcji','°C',10,55,null),
        number('work','Temperatura pracy z instrukcji','°C',15,60,null),
        select('stage','Obecny etap','melt',[['melt','Topnienie'],['cool','Schładzanie'],['work','Temperatura pracy']]),
        number('actual','Obecna temperatura czekolady','°C',0,100,null,{required:false})
      ],[
        result('target','Cel dla etapu','if(stage == "melt", melt, if(stage == "cool", cool, work))','°C',1),
        result('delta','Różnica do celu (plus = dogrzać)','if(actual != null, target - actual, null)','°C',1)
      ],{
        warnings:[warning('cool >= work || work >= melt','Dla tej metody temperatura schłodzenia jest niższa od roboczej, a robocza niższa od temperatury topnienia.',true)],
        sources:[source('Callebaut – technika temperowania czekolady','https://www.callebaut.com/en/chocolate-video/technique/tempering')]
      }
    ),
    kitchen('pastry','sour-milk','Zakwaszanie mleka do wypieków',
      'Przelicza zastępstwo maślanki w przepisie, korzystając z proporcji 1 łyżka soku cytrynowego lub octu na 1 szklankę gotowej mieszaniny.',
      [number('batch','Docelowa objętość mieszaniny','ml',1,100000,250)],
      [
        result('acid','Sok z cytryny lub ocet','batch / 16','ml',1),
        result('milk','Mleko dopełniające do objętości','batch - acid','ml',1)
      ],{
        warnings:[warning('true','Dodaj kwas do miarki, dopełnij mlekiem i odstaw na kilka minut przed użyciem w cieście.')],
        sources:[source('King Arthur Baking – zamienniki maślanki',
          'https://www.kingarthurbaking.com/blog/2015/01/28/make-substitute-buttermilk')]
      }
    )
  ];

  const gnSizes = [
    ['gn21','GN 2/1',650,530], ['gn11','GN 1/1',530,325], ['gn23','GN 2/3',354,325],
    ['gn12','GN 1/2',325,265], ['gn13','GN 1/3',325,176], ['gn14','GN 1/4',265,162],
    ['gn16','GN 1/6',176,162], ['gn19','GN 1/9',176,108]
  ];
  const gnDimension = offset=>gnSizes.reduceRight((fallback,[id,...rest])=>
    `if(size == "${id}", ${rest[offset]}, ${fallback})`,'null');

  const gastronomy = [
    kitchen('gastronomy','food-cost','Food Cost',
      'Podsumowuje koszt surowców i sprawdza jego udział w cenie sprzedaży netto.',
      [
        count('portions','Porcje z receptury',4),
        cash('sale','Cena sprzedaży netto za porcję',null,{required:false,min:0.01}),
        field('ingredients','Surowce','ingredients',{columns:[
          nameColumn,profileColumn,massColumn,
          number('price','Cena zakupu za kilogram','zł/kg',0,10000000,null,{required:false,fromProfile:'price'})
        ]})
      ],[
        result('recipeCost','Koszt surowców całej receptury',
          'weighted(ingredients, "mass", "price") * sum(ingredients, "mass") / 1000','zł'),
        result('portionCost','Koszt surowców porcji','recipeCost / portions','zł'),
        result('foodCost','Food Cost','if(sale != null, 100 * portionCost / sale, null)','%')
      ],{
        tables:[{label:'Koszt składników',list:'ingredients',columns:[
          column('Składnik','name'),column('Masa','mass','g'),column('Koszt','mass * price / 1000','zł')
        ]}],
        warnings:[warning('sum(ingredients, "mass") > 0 && recipeCost == null','Wpisz ceny wszystkich składników, żeby zsumować pełny koszt.')]
      }
    ),
    kitchen('gastronomy','selling-price','Cena sprzedaży',
      'Wyznacza cenę netto i brutto z kosztu porcji, docelowego Food Cost i podanej stawki VAT.',
      [
        cash('cost','Koszt surowców netto na porcję',12),
        percent('target','Docelowy Food Cost',30,{min:0.01}),
        percent('vat','Podana przez Ciebie stawka VAT',null)
      ],[
        result('net','Cena sprzedaży netto','cost * 100 / target','zł'),
        result('tax','VAT','net * vat / 100','zł'),
        result('gross','Cena brutto','net + tax','zł')
      ],{warnings:[warning('true','Uwzględnij podatki właściwe dla Twojej sprzedaży oraz wpływ pozostałych kosztów osobno.')]}
    ),
    kitchen('gastronomy','prep-loss','Straty podczas obróbki',
      'Porównuje masę zakupu z masą gotowego produktu, np. po obraniu lub oczyszczeniu.',
      [
        gram('gross','Masa przed obróbką',1000,{min:0.01}),
        gram('net','Masa po obróbce',800)
      ],[
        result('loss','Strata','if(net <= gross, gross - net, null)','g'),
        result('lossPercent','Procent straty','if(net <= gross, 100 * loss / gross, null)','%'),
        result('yieldPercent','Udział pozostałej masy','if(net <= gross, 100 * net / gross, null)','%')
      ],{warnings:[warning('net > gross','W kalkulatorze strat masa po obróbce nie może przewyższać masy przed obróbką. Do przyrostu masy użyj wydajności.',true)]}
    ),
    kitchen('gastronomy','recipe-yield','Wydajność receptury',
      'Zmierzone wejście i wyjście dają wydajność oraz ilość surowca potrzebną dla nowego celu. Nadaje się także do gotowania z przyrostem masy.',
      [
        gram('raw','Masa wejściowa w próbie',1000,{min:0.01}),
        gram('cooked','Masa gotowego produktu w próbie',800,{min:0.01}),
        gram('target','Docelowa masa gotowego produktu',2500,{min:0.01})
      ],[
        result('yieldPercent','Wydajność masowa','100 * cooked / raw','%'),
        result('requiredRaw','Szacowana masa wejściowa','target * raw / cooked','g',2,estimate)
      ],{warnings:[warning('true','Szacunek zakłada podobną wilgotność surowca i tę samą obróbkę jak w próbie.')]}
    ),
    kitchen('gastronomy','banquet','Plan porcji na bankiet',
      'Liczy porcje według frekwencji, wielkości porcji i zapasu. Zaokrągla liczbę porcji w górę.',
      [
        count('guests','Zaproszeni goście',40),
        percent('attendance','Przewidywana frekwencja',100),
        number('perGuest','Porcje na obecnego gościa','',0,50,1),
        percent('reserve','Zapas porcji',10),
        gram('portion','Masa jednej porcji',150,{min:0.01})
      ],[
        result('attendees','Przewidywani goście','guests * attendance / 100','os.',1,estimate),
        result('portions','Porcje do przygotowania','ceil(round(attendees * perGuest * (1 + reserve / 100), 9))','szt.',0,estimate),
        result('total','Łączna masa jedzenia','portions * portion / 1000','kg',2,estimate)
      ]
    ),
    kitchen('gastronomy','portioning','Porcjowanie',
      'Dzieli gotowy produkt na porcje o wskazanej masie i pokazuje resztę.',
      [
        gram('total','Masa gotowego produktu',2600),
        gram('portion','Masa jednej porcji',150,{min:0.01})
      ],[
        result('portions','Pełne porcje','floor(round(total / portion, 9))','szt.',0),
        result('leftover','Pozostała masa','max(0, total - portions * portion)','g')
      ]
    ),
    kitchen('gastronomy','gn-containers','Pojemniki GN',
      'Pokazuje nominalne wymiary wybranego GN oraz liczy pojemniki z użyciem pojemności podanej przez producenta.',
      [
        select('size','Format pojemnika','gn11',gnSizes.map(([id,label])=>[id,label])),
        liters('capacity','Pojemność jednego pojemnika wg producenta',null,{min:0.01}),
        percent('fill','Planowane wypełnienie pojemnika',85,{min:0.01}),
        liters('product','Objętość do rozłożenia',20)
      ],[
        result('length','Nominalny dłuższy bok',gnDimension(1),'mm',0),
        result('width','Nominalny krótszy bok',gnDimension(2),'mm',0),
        result('usable','Użyteczna objętość pojemnika','capacity * fill / 100','l'),
        result('count','Potrzebne pojemniki','ceil(round(product / usable, 9))','szt.',0)
      ],{warnings:[warning('true','Wymiary GN dotyczą obrysu pojemnika. Wewnętrzna objętość zależy od głębokości i kształtu danego modelu.')]}
    ),
    kitchen('gastronomy','energy-cost','Zużycie i koszt energii',
      'Szacuje energię z mocy, czasu i udziału pracy z pełną mocą.',
      [
        number('power','Moc urządzenia','kW',0,10000,2),
        number('hours','Czas pracy','h',0,100000,1),
        percent('duty','Średni udział mocy znamionowej',100),
        cash('rate','Cena za 1 kWh',null,{required:false})
      ],[
        result('energy','Szacowane zużycie','power * hours * duty / 100','kWh',3,estimate),
        result('cost','Szacowany koszt','if(rate != null, rate * energy, null)','zł',2,estimate)
      ]
    ),
    kitchen('gastronomy','production-plan','Plan produkcji partiami',
      'Planuje cykle równoległych stanowisk o tej samej wydajności i czasie pracy.',
      [
        count('target','Zamówione sztuki',80),
        count('batch','Sztuki na jedno stanowisko w cyklu',12),
        count('parallel','Stanowiska pracujące równolegle',2),
        number('setup','Przygotowanie wszystkich stanowisk','min',0,10080,20),
        number('cycle','Jeden cykl z obsługą i przerwą','min',0.01,10080,30),
        field('start','Planowany początek','datetime')
      ],[
        result('cycles','Cykle','ceil(target / (batch * parallel))','',0),
        result('batches','Partie poszczególnych stanowisk','ceil(target / batch)','',0),
        result('duration','Łączny czas planu','setup + cycles * cycle','min'),
        result('finish','Planowany koniec','if(start != null, addHours(start, duration / 60), null)','')
      ],{warnings:[warning('true','Czas zakłada brak przestojów poza tymi uwzględnionymi w cyklu i równe tempo stanowisk.')]}
    ),
    kitchen('gastronomy','profitability','Rentowność sprzedaży',
      'Liczy marżę jednostkową, wynik dla podanej sprzedaży i próg pokrycia kosztów stałych.',
      [
        cash('price','Cena sprzedaży netto za sztukę',30,{min:0.01}),
        cash('variable','Koszt zmienny netto za sztukę',12),
        cash('fixed','Koszty stałe netto w tym okresie',600),
        count('sold','Sprzedaż w tym okresie',50,{min:0})
      ],[
        result('contribution','Marża na pokrycie kosztów stałych na sztukę','price - variable','zł'),
        result('margin','Marża na pokrycie jako procent ceny','100 * contribution / price','%'),
        result('revenue','Przychód netto','price * sold','zł'),
        result('profit','Wynik dla wskazanej sprzedaży','contribution * sold - fixed','zł'),
        result('breakEven','Sprzedaż potrzebna do pokrycia kosztów stałych','if(contribution > 0, ceil(round(fixed / contribution, 9)), null)','szt.',0)
      ],{warnings:[warning('contribution <= 0','Przy tej cenie i koszcie dodatkowe sztuki nie pokryją kosztów stałych.')]}
    )
  ];

  const templates = [...cooking,...pastry,...gastronomy];
  const protectedIds = ['brine','curing-labelled','vinegar-brine','sous-vide-plan','meat-temperature'];
  globalThis.calculatorKitchen = {templates,protectedIds};
})();
