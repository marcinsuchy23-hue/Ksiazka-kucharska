(() => {
  'use strict';

  function number(id,label,unit,defaultValue,options={}) {
    return {id,label,type:'number',...(unit ? {unit} : {}),...(defaultValue===undefined ? {} : {default:defaultValue}),min:0,...options};
  }

  function derivedNumber(id,label,formula) {
    return {id,label,type:'number',formula,hidden:true};
  }

  function result(id,label,formula,unit='g',options={}) {
    return {id,label,formula,...(unit ? {unit} : {}),precision:2,...options};
  }

  function template(category,id,name,description,fields,results,options={}) {
    return {version:1,id,name,description,category,fields,results,...options};
  }

  const whenKnown = (ids,formula) => `if(${ids.map(id=>id+' != null').join(' && ')}, ${formula}, null)`;
  const ratio = (part,total) => `if(${total} > 0, 100*${part}/${total}, null)`;
  const hydrationNote = 'Przeliczenie obejmuje zważoną wodę i mąkę. Skład płynów, takich jak mleko, trzeba rozpisać osobno.';
  const referenceNote = 'Punkt startowy obliczony z własnych prób wpisanych do profili mąk.';
  const forecast = {estimated:true};
  const hydrationResult = result('hydration','Hydracja rzeczywista',ratio('totalWater','totalFlour'),'%',{help:hydrationNote});
  const massWarning = {when:'totalFlour != null && totalFlour <= 0',text:'Podaj dodatnią masę mąki.',blocking:true};

  function prefermentList(options={}) {
    return {id:'preferments',label:'Zaczyny i zakwasy',type:'ingredients',
      help:'Podaj masę i hydrację zaczynu. W bilansie masa zaczynu to suma mąki i wody.',...options,columns:[
      {id:'name',label:'Nazwa',type:'text'},
      number('mass','Masa','g',undefined,{required:true}),
      number('hydration','Hydracja','%',undefined,{required:true,max:250}),
      number('flourPart','Mąka w zaczynie','g',undefined,{formula:whenKnown(['mass','hydration'],'mass/(1+hydration/100)'),hidden:true}),
      number('waterPart','Woda w zaczynie','g',undefined,{formula:whenKnown(['mass','flourPart'],'mass-flourPart'),hidden:true}),
      ...(options.columns||[])
    ]};
  }

  const hydration = template('bread','bread-hydration','Hydracja rzeczywista ciasta',
    'Dodaj mąkę i wodę z zakwasów do mas użytych w cieście.',
    [number('freshFlour','Mąka poza zaczynami','g',500),number('freshWater','Woda poza zaczynami','g',325),
      number('soakWater','Woda z namaczania trafiająca do ciasta','g',0),prefermentList()],
    [
      result('prefermentFlour','Mąka w zaczynach',"sum(preferments,'flourPart')"),
      result('prefermentWater','Woda w zaczynach',"sum(preferments,'waterPart')"),
      result('totalFlour','Mąka łącznie','freshFlour+prefermentFlour'),
      result('totalWater','Woda łącznie','freshWater+soakWater+prefermentWater'),
      hydrationResult
    ],{warnings:[massWarning]});

  const seasoning = [
    {key:'salt',name:'Sól',defaultMass:10,defaultPercent:2},
    {key:'yeast',name:'Drożdże',defaultMass:0,defaultPercent:0},
    {key:'oil',name:'Olej lub oliwa',defaultMass:0,defaultPercent:0},
    {key:'sugar',name:'Cukier',defaultMass:0,defaultPercent:0}
  ];

  function percentages(category,id,name,water) {
    return template(category,id,name,
      'Masa całej mąki odpowiada 100%. Procent każdego składnika to jego masa podzielona przez masę mąki.',
      [number('flour','Mąka łącznie','g',500,{min:0.01}),number('water','Woda łącznie','g',water),
        ...seasoning.map(item=>number(item.key,item.name,'g',item.defaultMass))],
      [result('totalFlour','Mąka łącznie','flour'),result('totalWater','Woda łącznie','water'),hydrationResult,
        ...seasoning.flatMap(item=>[
          result(item.key+'Mass',item.name+' · masa',item.key),
          result(item.key+'Percent',item.name+' · procent piekarski',ratio(item.key,'flour'),'%')
        ]),
        result('totalDough','Masa ciasta','flour+water+salt+yeast+oil+sugar')
      ],{warnings:[massWarning]});
  }

  const feeding = template('bread','sourdough-feeding','Dokarmianie zakwasu',
    'Rozpisz proporcje zakwasu, mąki i wody oraz policz hydrację po dokarmieniu.',
    [{id:'mode',label:'Co masz ustalone?',type:'select',default:'starter',options:[
      {value:'starter',label:'Ilość zakwasu na start'},{value:'target',label:'Ilość zakwasu po dokarmieniu'}
    ]},
      number('starter','Zakwas na start','g',20,{visibleWhen:"mode == 'starter'",min:0.01}),
      number('target','Masa po dokarmieniu','g',150,{visibleWhen:"mode == 'target'",min:0.01}),
      number('starterParts','Części zakwasu','',1,{min:0.01}),
      number('flourParts','Części mąki','',2),
      number('waterParts','Części wody','',2),
      number('starterHydration','Hydracja zakwasu przed dokarmieniem','%',100,{max:250})
    ],[
      result('starterMass','Zakwas','if(mode == "target", target*starterParts/(starterParts+flourParts+waterParts), starter)'),
      result('addedFlour','Dodaj mąkę','starterMass*flourParts/starterParts'),
      result('addedWater','Dodaj wodę','starterMass*waterParts/starterParts'),
      result('totalFlour','Mąka w zakwasie','starterMass/(1+starterHydration/100)+addedFlour'),
      result('totalWater','Woda w zakwasie','starterMass-starterMass/(1+starterHydration/100)+addedWater'),
      result('totalDough','Zakwas po dokarmieniu','starterMass+addedFlour+addedWater'),
      hydrationResult
    ],{warnings:[{when:'flourParts == 0 && waterParts == 0',text:'Dodaj co najmniej jedną porcję mąki lub wody, aby dokarmić zakwas.'}]});

  function flourProperties() {
    return [
      {id:'flour',label:'Profil mąki',type:'flour'},
      {id:'flourName',label:'Nazwa mąki',type:'text',fromProfile:'name'},
      number('protein','Białko','%',undefined,{max:100,fromProfile:'protein'}),
      number('absorption','Deklarowana absorpcja','%',undefined,{max:250,fromProfile:'absorption'}),
      number('breadHydration','Sprawdzona hydracja do chleba','%',undefined,{max:250,fromProfile:'breadHydration'}),
      number('pizzaHydration','Sprawdzona hydracja do pizzy','%',undefined,{max:250,fromProfile:'pizzaHydration'})
    ];
  }

  function flourBlendList(includePizzaHydration=true) {
    const properties = flourProperties().filter(field=>includePizzaHydration || field.id!=='pizzaHydration');
    return {id:'flours',label:'Mąki w mieszance',type:'flours',columns:[...properties,
      number('weight','Masa','g',undefined,{required:true,min:0.01})]};
  }

  const flourBlend = template('bread','flour-blend','Mieszanie mąk',
    'Policz udział każdej mąki oraz średnie ważone danych z profili.',
    [flourBlendList()],
    [
      result('totalFlour','Masa mieszanki',"sum(flours,'weight')"),
      result('weightedProtein','Białko w mieszance',"weighted(flours,'weight','protein')",'%'),
      result('weightedAbsorption','Średnia deklarowana absorpcja',"weighted(flours,'weight','absorption')",'%',forecast),
      result('breadReferenceHydration','Sprawdzona hydracja do chleba',"weighted(flours,'weight','breadHydration')",'%',
        {...forecast,help:referenceNote}),
      result('pizzaReferenceHydration','Sprawdzona hydracja do pizzy',"weighted(flours,'weight','pizzaHydration')",'%',
        {...forecast,help:referenceNote})
    ],{
      tables:[{label:'Skład mieszanki',list:'flours',columns:[
        {label:'Mąka',formula:'coalesce(flourName, flour)'},{label:'Masa',formula:'weight',unit:'g',precision:2},
        {label:'Udział',formula:ratio('weight','totalFlour'),unit:'%',precision:2}
      ]}],
      warnings:[{when:'totalFlour > 0 && weightedProtein == null',text:'Uzupełnij białko dla każdej użytej mąki, aby obliczyć średnią.'}]
    });

  const hydrationEstimate = template('bread','bread-hydration-estimate','Hydracja na start według mąki',
    'Użyj hydracji zapisanej po własnych próbach z mąkami. Białko i deklarowana absorpcja są danymi pomocniczymi.',
    [flourBlendList(false),
      number('waterReserve','Część obliczonej wody do odłożenia','%',0,{max:100})],
    [
      result('totalFlour','Mąka łącznie',"sum(flours,'weight')"),
      result('weightedProtein','Białko w mieszance',"weighted(flours,'weight','protein')",'%'),
      result('weightedAbsorption','Średnia deklarowana absorpcja',"weighted(flours,'weight','absorption')",'%',forecast),
      result('referenceHydration','Hydracja na start',"weighted(flours,'weight','breadHydration')",'%',
        {...forecast,help:referenceNote}),
      result('totalWater','Woda według punktu startowego',whenKnown(['referenceHydration'],'totalFlour*referenceHydration/100'),'g',forecast),
      result('initialWater','Dodaj na początku',whenKnown(['totalWater'],'totalWater*(1-waterReserve/100)'),'g',forecast),
      result('reserveWater','Odłóż do regulacji',whenKnown(['totalWater'],'totalWater*waterReserve/100'),'g',forecast)
    ],{warnings:[{when:'totalFlour > 0 && referenceHydration == null',
      text:'Wpisz sprawdzoną hydrację dla każdej mąki. Samo białko lub absorpcja nie wystarczą do wyznaczenia hydracji ciasta.'}]});

  function temp(id,label,defaultValue,options={}) {
    return number(id,label,'°C',defaultValue,{min:-30,max:80,...options});
  }

  const temperature = template('bread','bread-water-temperature','Temperatura wody do ciasta',
    'Metoda docelowej temperatury ciasta uwzględnia temperaturę otoczenia, mąki i przyrost temperatury podczas mieszania.',
    [temp('target','Docelowa temperatura ciasta',24),temp('room','Temperatura otoczenia',22),
      temp('flour','Temperatura mąki',22),temp('friction','Przyrost temperatury przy mieszaniu',undefined,
        {min:0,help:'Podaj wartość zmierzoną dla swojego mieszania. Przyjmij 0, jeśli pomijasz przyrost.'}),
      {id:'usesPreferment',label:'Ciasto zawiera zaczyn',type:'boolean',default:false},
      temp('prefermentTemperature','Temperatura zaczynu',undefined,{visibleWhen:'usesPreferment'})
    ],[
      result('waterTemperature','Temperatura wody',
        whenKnown(['friction'],'if(usesPreferment, if(prefermentTemperature != null, 4*target-room-flour-prefermentTemperature-friction, null), 3*target-room-flour-friction)'),
        '°C',{...forecast,precision:1,help:'Użyj trzech czynników bez zaczynu lub czterech z zaczynem. Sprawdź temperaturę ciasta po mieszaniu.'})
    ],{warnings:[{when:'waterTemperature != null && (waterTemperature <= 0 || waterTemperature >= 100)',
      text:'Wynik wykracza poza zakres ciekłej wody w typowych warunkach. Zmień temperaturę innych składników lub cel.'}]});

  const fermentation = template('bread','bread-fermentation','Szacowany czas fermentacji chleba',
    'Porównaj próby tego samego ciasta do momentu osiągnięcia takiego samego stopnia fermentacji.',
    [temp('referenceTemperature','Temperatura pierwszej udanej próby'),
      number('referenceHours','Czas pierwszej udanej próby','h',undefined,{min:0.01}),
      temp('secondTemperature','Temperatura drugiej udanej próby'),
      number('secondHours','Czas drugiej udanej próby','h',undefined,{min:0.01}),
      temp('targetTemperature','Temperatura planowanej fermentacji'),
      {id:'start','label':'Początek fermentacji',type:'datetime'}],
    [
      result('rateFactor','Mnożnik tempa przy wzroście o 10°C',
        whenKnown(['referenceHours','secondHours','referenceTemperature','secondTemperature'],
          'if(secondTemperature != referenceTemperature && referenceHours/secondHours > 0, pow(referenceHours/secondHours, 10/(secondTemperature-referenceTemperature)), null)'),
        '',{...forecast,help:'Obliczony z dwóch prób dla tego samego ciasta.'}),
      result('fermentationHours','Szacowany czas fermentacji',
        whenKnown(['referenceHours','referenceTemperature','targetTemperature'],
          'if(targetTemperature == referenceTemperature, referenceHours, if(rateFactor > 0, referenceHours/pow(rateFactor,(targetTemperature-referenceTemperature)/10), null))'),
        'h',{...forecast,help:'Porównanie własnych prób według modelu stałej względnej zmiany tempa wraz z temperaturą.'}),
      result('finish','Szacowany koniec',whenKnown(['start','fermentationHours'],'addHours(start,fermentationHours)'),'',forecast)
    ],{warnings:[
      {when:'secondTemperature != null && secondTemperature == referenceTemperature',
        text:'Druga próba potrzebuje innej temperatury, aby obliczyć wpływ temperatury.'},
      {when:'rateFactor != null && rateFactor <= 1',
        text:'Z prób nie wynika przyspieszenie w cieple. Sprawdź, czy ciasto i stopień wyrośnięcia były porównywalne.'},
      {when:'rateFactor != null && targetTemperature != null && (targetTemperature < min(referenceTemperature,secondTemperature) || targetTemperature > max(referenceTemperature,secondTemperature))',
        text:'Temperatura docelowa jest poza zakresem prób. Kontroluj wyrośnięcie ciasta.'}
    ]});

  const glutenFree = template('bread','gluten-free-bread','Chleb bezglutenowy',
    'Przelicz mieszankę mąk i skrobi, wodę oraz dodatki na podstawie własnych procentów.',
    [number('blend','Mąki bezglutenowe i skrobia łącznie','g',500,{min:0.01}),
      number('starchPercent','Skrobia w mieszance','%',30,{max:100}),
      number('waterPercent','Woda względem mieszanki','%',undefined,{max:250,help:'Wpisz hydrację sprawdzoną dla swojej mieszanki.'}),
      number('soakWater','Woda użyta już do namaczania','g',0),
      number('binderPercent','Babka lub inne spoiwo','%',0,{max:100}),
      ...seasoning.map(item=>number(item.key,item.name+' względem mieszanki','%',item.defaultPercent,{max:100}))],
    [
      result('flourMass','Mąki bezglutenowe','blend*(1-starchPercent/100)'),
      result('starchMass','Skrobia','blend*starchPercent/100'),
      result('totalFlour','Mąki i skrobia łącznie','blend'),
      result('totalWater','Woda łącznie',whenKnown(['waterPercent'],'blend*waterPercent/100')),
      result('addedWater','Woda poza namaczaniem',whenKnown(['totalWater'],'if(totalWater >= soakWater, totalWater-soakWater, null)')),
      result('binderMass','Spoiwo','blend*binderPercent/100'),
      ...seasoning.map(item=>result(item.key+'Mass',item.name,'blend*'+item.key+'/100')),
      result('totalDough','Masa ciasta',whenKnown(['totalWater'],'blend+totalWater+binderMass+saltMass+yeastMass+oilMass+sugarMass')),
      hydrationResult
    ],{warnings:[{when:'totalWater != null && soakWater > totalWater',text:'Woda do namaczania przekracza docelową wodę.',blocking:true}]});

  function doughPercentInputs(defaultHydration,defaultYeast=0) {
    return [number('waterPercent','Hydracja','%',defaultHydration,{max:250}),
      ...seasoning.map(item=>number(item.key,item.name+' · procent piekarski','%',
        item.key==='yeast' ? defaultYeast : item.defaultPercent,{max:100}))];
  }

  const pizzaDough = template('pizza','pizza-dough','Liczba i gramatura kulek',
    'Zaplanuj masę ciasta albo podziel przygotowane już ciasto na kulki.',
    [{id:'mode',label:'Tryb',type:'select',default:'plan',options:[
      {value:'plan',label:'Zaplanuj składniki'},{value:'count',label:'Oblicz liczbę kulek'},{value:'weight',label:'Oblicz gramaturę kulki'}
    ]},number('balls','Planowana liczba kulek','',4,{min:1,step:1,visibleWhen:"mode != 'count'"}),
      number('ballWeight','Docelowa masa kulki','g',250,{min:0.01,visibleWhen:"mode != 'weight'"}),
      number('existingDough','Masa gotowego ciasta','g',1000,{visibleWhen:"mode != 'plan'"}),
      ...doughPercentInputs(65).map(field=>({...field,visibleWhen:"mode == 'plan'"}))
    ],[
      result('totalDough','Masa ciasta','if(mode == "plan", balls*ballWeight, existingDough)'),
      result('ballCount','Liczba pełnych kulek','if(mode == "count", floor(totalDough/ballWeight), balls)','',{precision:0}),
      result('ballMass','Masa jednej kulki','if(mode == "weight", totalDough/balls, ballWeight)'),
      result('leftover','Pozostałe ciasto','if(mode == "count", totalDough-ballCount*ballWeight, 0)'),
      result('totalFlour','Mąka','if(mode == "plan", totalDough/(1+(waterPercent+salt+yeast+oil+sugar)/100), null)'),
      result('totalWater','Woda',whenKnown(['totalFlour'],'totalFlour*waterPercent/100')),
      ...seasoning.map(item=>result(item.key+'Mass',item.name,whenKnown(['totalFlour'],'totalFlour*'+item.key+'/100'))),
      hydrationResult
    ]);

  const pizzaYeast = template('pizza','pizza-yeast-estimate','Szacowanie ilości drożdży do pizzy',
    'Punktem odniesienia jest udane ciasto o podobnym składzie, z tym samym rodzajem drożdży i zakresem temperatur.',
    [number('referenceFlour','Mąka w udanym cieście','g',undefined,{min:0.01}),
      number('referenceYeast','Drożdże w udanym cieście','g',undefined,{min:0.001,step:0.001}),
      number('referenceHours','Czas udanej fermentacji','h',undefined,{min:0.01}),
      temp('referenceTemperature','Temperatura udanej fermentacji'),
      number('flour','Mąka w planowanym cieście','g',undefined,{min:0.01}),
      number('hours','Planowany czas fermentacji','h',undefined,{min:0.01}),
      temp('temperature','Planowana temperatura'),
      number('rateFactor','Twój mnożnik tempa przy wzroście o 10°C','',undefined,{min:0.01,
        help:'Wpisz współczynnik z własnych prób. Przy tej samej temperaturze pole jest zbędne.'})
    ],[
      result('yeastMass','Drożdże tego samego rodzaju',
        whenKnown(['referenceFlour','referenceYeast','referenceHours','referenceTemperature','flour','hours','temperature'],
          'if(temperature == referenceTemperature, referenceYeast*flour/referenceFlour*referenceHours/hours, if(rateFactor > 0, referenceYeast*flour/referenceFlour*referenceHours/hours/pow(rateFactor,(temperature-referenceTemperature)/10), null))'),
        'g',{...forecast,precision:3,help:'Szacunek zakłada odwrotną proporcję dawki do czasu i mnożnik tempa ustalony we własnych próbach.'}),
      result('yeastPercent','Procent piekarski drożdży',whenKnown(['yeastMass'],ratio('yeastMass','flour')),'%',{...forecast,precision:3})
    ],{
      warnings:[{when:'temperature != null && referenceTemperature != null && temperature != referenceTemperature && rateFactor == null',
        text:'Dla innej temperatury wpisz współczynnik z własnych prób. Bez niego dawka pozostaje nieznana.'}]
    });

  function pizzaPreferment(id,name,defaultHydration) {
    return template('pizza',id,name,
      'Zaczyn stanowi część całej mąki i wody. Kalkulator odejmuje te ilości od składników ciasta właściwego.',
      [number('flour','Mąka w całym cieście','g',1000,{min:0.01}),
        number('prefermentShare','Mąka przeznaczona na zaczyn','%',30,{max:100}),
        number('prefermentHydration','Hydracja zaczynu','%',defaultHydration,{max:250}),
        number('prefermentYeastInput','Drożdże w zaczynie','g',0,{step:0.001}),
        ...doughPercentInputs(65,0).map(field=>field.id==='yeast' ? {...field,label:'Dodatkowe drożdże · procent całej mąki'} : field)
      ],[
        result('totalFlour','Mąka łącznie','flour'),
        result('totalWater','Woda łącznie','flour*waterPercent/100'),
        result('prefermentFlour','Mąka w zaczynie','flour*prefermentShare/100'),
        result('prefermentWater','Woda w zaczynie','prefermentFlour*prefermentHydration/100'),
        result('prefermentYeast','Drożdże w zaczynie','prefermentYeastInput','g',{precision:3}),
        result('prefermentMass','Masa zaczynu','prefermentFlour+prefermentWater+prefermentYeast'),
        result('addedFlour','Mąka do ciasta właściwego','flour-prefermentFlour'),
        result('waterBalance','Bilans wody poza zaczynem','totalWater-prefermentWater'),
        result('addedWater','Woda do ciasta właściwego','if(waterBalance >= 0, waterBalance, null)'),
        ...seasoning.map(item=>result(item.key+'Mass',item.key==='yeast' ? 'Drożdże do ciasta właściwego' : item.name,
          'flour*'+item.key+'/100','g',item.key==='yeast' ? {precision:3} : {})),
        result('totalDough','Masa ciasta','if(waterBalance >= 0, flour+totalWater+saltMass+yeastMass+oilMass+sugarMass+prefermentYeast, null)'),
        hydrationResult
      ],{warnings:[{when:'waterBalance < 0',text:'Zaczyn zawiera więcej wody niż całe planowane ciasto. Zmień jego udział lub hydrację.',blocking:true}]});
  }

  const pizzaDiameter = template('pizza','pizza-diameter','Średnica pizzy i gramatura kulki',
    'Przelicz gramaturę według powierzchni. Porównanie zakłada podobną grubość ciasta i rant.',
    [number('referenceDiameter','Średnica pizzy wzorcowej','cm',30,{min:1}),
      number('referenceBall','Masa kulki wzorcowej','g',250,{min:0.01}),
      number('diameter','Nowa średnica','cm',32,{min:1}),
      number('balls','Liczba kulek','',1,{min:1,step:1})],
    [
      result('areaPercent','Powierzchnia względem wzorca','100*pow(diameter/referenceDiameter,2)','%'),
      result('ballMass','Masa kulki','referenceBall*pow(diameter/referenceDiameter,2)'),
      result('totalDough','Potrzebne ciasto','balls*ballMass')
    ]);

  const pizzaSchedule = template('pizza','pizza-schedule','Harmonogram fermentacji pizzy',
    'Podaj czasy własnych etapów. Harmonogram oblicza godziny mieszania i fermentacji.',
    [{id:'direction',label:'Punkt odniesienia',type:'select',default:'start',options:[
      {value:'start',label:'Godzina rozpoczęcia'},{value:'finish',label:'Godzina wypieku'}
    ]},
      {id:'date',label:'Data i godzina',type:'datetime'},
      number('prefermentHours','Dojrzewanie zaczynu','h',0),
      number('bulkHours','Fermentacja po wymieszaniu','h',2),
      number('coldHours','Fermentacja w chłodzie','h',20),
      number('temperHours','Fermentacja przed wypiekiem','h',2)
    ],[
      result('elapsedHours','Łączny czas','prefermentHours+bulkHours+coldHours+temperHours','h'),
      result('startAt','Rozpoczęcie',whenKnown(['date'],'if(direction == "start", date, addHours(date,-elapsedHours))'),''),
      result('mixAt','Mieszanie ciasta',whenKnown(['startAt'],'addHours(startAt,prefermentHours)'),''),
      result('coldAt','Początek chłodzenia',whenKnown(['mixAt'],'addHours(mixAt,bulkHours)'),''),
      result('temperAt','Wyjęcie z chłodu',whenKnown(['coldAt'],'addHours(coldAt,coldHours)'),''),
      result('bakeAt','Wypiek',whenKnown(['temperAt'],'addHours(temperAt,temperHours)'),'')
    ]);

  function labSeasoning() {
    return seasoning.flatMap(item=>[
      number(item.key+'Grams',item.name,'g',0,{visibleWhen:"mode == 'ingredients'",step:0.01}),
      number(item.key+'Ratio',item.name+' · procent piekarski','%',item.defaultPercent,
        {visibleWhen:"mode == 'target'",max:100,step:0.01})
    ]);
  }

  function labAverage(key) {
    return `if(totalFlour > 0 && (freshFlour == 0 || ${key}FromMix != null) && (prefermentFlour == 0 || ${key}FromPreferments != null), (if(freshFlour > 0, freshFlour*${key}FromMix, 0)+if(prefermentFlour > 0, prefermentFlour*${key}FromPreferments, 0))/totalFlour, null)`;
  }

  const breadLab = template('bread','bread-lab','Laboratorium ciasta chlebowego',
    'Porównaj zważone składniki albo rozpisz ciasto na określoną liczbę bochenków i masę przed wypiekiem.',
    [
      {id:'mode',label:'Tryb',type:'select',default:'ingredients',options:[
        {value:'ingredients',label:'Policz ze składników'},{value:'target',label:'Policz według liczby i masy bochenków'}
      ]},
      number('loafCount','Liczba bochenków','',2,{min:1,step:1,visibleWhen:"mode == 'target'"}),
      number('loafMass','Masa ciasta na bochenek przed wypiekiem','g',800,{min:0.01,visibleWhen:"mode == 'target'"}),
      number('targetHydration','Docelowa hydracja','%',70,{max:250,visibleWhen:"mode == 'target'"}),
      {id:'flourMode',label:'Podaj skład mieszanki mąk dodawanych poza zaczynami',type:'select',default:'mass',options:[
        {value:'mass',label:'Według masy'},{value:'percent',label:'Według udziału procentowego'}
      ]},
      number('flourBase','Łączna masa mąk dodawanych poza zaczynami','g',500,
        {visibleWhen:"mode == 'ingredients' && flourMode == 'percent'"}),
      {id:'flours',label:'Mąki dodawane poza zaczynami',type:'flours',
        help:'W trybie planowania masy z przepisu wzorcowego wyznaczają proporcje. Udziały procentowe powinny sumować się do 100%.',
        columns:[...flourProperties().filter(field=>!['absorption','pizzaHydration'].includes(field.id)),
          number('flourGrams','Masa','g',undefined,{min:0.01,required:true,visibleWhen:"flourMode == 'mass'"}),
          number('flourShare','Udział w mieszance','%',undefined,{min:0.01,max:100,required:true,visibleWhen:"flourMode == 'percent'"}),
          number('blendWeight','Udział do obliczeń','',undefined,{formula:'if(flourMode == "mass", flourGrams, flourShare)',hidden:true})
        ]},
      prefermentList({help:'Podaj masę mąki i wody w zaczynie łącznie oraz jego hydrację. Dla średniej białka i hydracji startowej dodaj dane mąki z zaczynu.',
        columns:flourProperties().filter(field=>!['absorption','pizzaHydration'].includes(field.id))}),
      number('freshWaterInput','Woda dolewana do ciasta','g',0,{visibleWhen:"mode == 'ingredients'"}),
      number('soakWaterInput','Woda z namaczania trafiająca do ciasta','g',0),
      ...labSeasoning(),
      {id:'extras',label:'Dodatki poza mieszanką mąk',type:'ingredients',
        help:'Nasiona, babka, chia, siemię lub skrobia, której nie uwzględniasz w masie mąki. Podaj masę w trybie składników lub procent względem całej mąki w trybie planowania.',
        columns:[
          {id:'product',label:'Produkt',type:'product'},
          {id:'name',label:'Nazwa dodatku',type:'text',fromProfile:'name'},
          number('quantity','Masa w gramach albo procent piekarski','',undefined,{required:true})
        ]},
      temp('doughTemperatureInput','Docelowa temperatura ciasta'),
      temp('ambientTemperatureInput','Temperatura otoczenia podczas fermentacji'),
      {id:'fermentationStart',label:'Początek fermentacji',type:'datetime'},
      number('fermentationHours','Planowany czas fermentacji','h',undefined),
      derivedNumber('flourWeightBase','Podstawa proporcji mieszanki',"sum(flours,'blendWeight')"),
      derivedNumber('plannedFlour','Mąka wyliczona z masy docelowej',
        'if(mode == "target", targetDough/(1+(targetHydration+saltRatio+yeastRatio+oilRatio+sugarRatio+sum(extras,"quantity"))/100), null)'),
      derivedNumber('freshFlour','Mąka poza zaczynami',
        'if(mode == "ingredients", if(flourMode == "mass", flourWeightBase, flourBase), plannedFlour-prefermentFlour)'),
      derivedNumber('proteinFromMix','Białko w mące dodawanej',"weighted(flours,'blendWeight','protein')"),
      derivedNumber('proteinFromPreferments','Białko w mące z zaczynów',"weighted(preferments,'flourPart','protein')"),
      derivedNumber('referenceFromMix','Hydracja z prób dla mąki dodawanej',"weighted(flours,'blendWeight','breadHydration')"),
      derivedNumber('referenceFromPreferments','Hydracja z prób dla mąki z zaczynów',"weighted(preferments,'flourPart','breadHydration')")
    ],
    [
      result('targetDough','Docelowa masa ciasta','if(mode == "target", loafCount*loafMass, null)'),
      result('prefermentFlour','Mąka w zaczynach',"sum(preferments,'flourPart')"),
      result('prefermentWater','Woda w zaczynach',"sum(preferments,'waterPart')"),
      result('prefermentMass','Zaczyny łącznie',"sum(preferments,'mass')"),
      result('totalFlour','Mąka łącznie','if(mode == "target", plannedFlour, freshFlour+prefermentFlour)'),
      result('addedFlour','Mąka do dodania','if(freshFlour >= 0, freshFlour, null)'),
      result('soakWaterMass','Woda z namaczania','soakWaterInput'),
      result('totalWater','Woda łącznie','if(mode == "target", totalFlour*targetHydration/100, freshWaterInput+soakWaterMass+prefermentWater)'),
      result('waterBalance','Woda poza zaczynami i namaczaniem','totalWater-prefermentWater-soakWaterMass'),
      result('addedWater','Woda do dolania','if(waterBalance >= 0, waterBalance, null)'),
      ...seasoning.flatMap(item=>[
        result(item.key+'Mass',item.name,`if(mode == "target", totalFlour*${item.key}Ratio/100, ${item.key}Grams)`),
        result(item.key+'Percent',item.name+' · procent piekarski',ratio(item.key+'Mass','totalFlour'),'%')
      ]),
      result('extrasMass','Dodatki łącznie','if(mode == "target", totalFlour*sum(extras,"quantity")/100, sum(extras,"quantity"))'),
      result('extrasPercent','Dodatki · procent piekarski',ratio('extrasMass','totalFlour'),'%'),
      result('totalDough','Masa ciasta',
        'if(freshFlour >= 0 && waterBalance >= 0, totalFlour+totalWater+saltMass+yeastMass+oilMass+sugarMass+extrasMass, null)'),
      result('massBalance','Różnica względem planu',whenKnown(['targetDough','totalDough'],'totalDough-targetDough')),
      hydrationResult,
      result('weightedProtein','Białko w całej mące',labAverage('protein'),'%'),
      result('referenceHydration','Hydracja na start według własnych prób',labAverage('reference'),'%',{...forecast,help:referenceNote}),
      result('doughTemperature','Docelowa temperatura ciasta','doughTemperatureInput','°C',{precision:1}),
      result('ambientTemperature','Temperatura otoczenia','ambientTemperatureInput','°C',{precision:1}),
      result('fermentationDuration','Planowany czas fermentacji','fermentationHours','h'),
      result('fermentationEnd','Planowany koniec fermentacji',
        whenKnown(['fermentationStart','fermentationHours'],'addHours(fermentationStart,fermentationHours)'),'')
    ],
    {
      tables:[
        {label:'Mąki do dodania',list:'flours',columns:[
          {label:'Mąka',formula:'coalesce(flourName,flour)'},
          {label:'Udział',formula:ratio('blendWeight','flourWeightBase'),unit:'%',precision:2},
          {label:'Masa',formula:'if(flourWeightBase > 0 && addedFlour != null, addedFlour*blendWeight/flourWeightBase, null)',unit:'g',precision:2}
        ]},
        {label:'Zaczyny',list:'preferments',columns:[
          {label:'Nazwa',formula:'coalesce(name,"Zaczyn")'},
          {label:'Masa',formula:'mass',unit:'g',precision:2},
          {label:'Mąka',formula:'flourPart',unit:'g',precision:2},
          {label:'Woda',formula:'waterPart',unit:'g',precision:2}
        ]},
        {label:'Dodatki',list:'extras',columns:[
          {label:'Dodatek',formula:'coalesce(name,product)'},
          {label:'Masa',formula:'if(mode == "target", quantity*totalFlour/100, quantity)',unit:'g',precision:2},
          {label:'Procent piekarski',formula:'if(totalFlour > 0, if(mode == "target", quantity, 100*quantity/totalFlour), null)',unit:'%',precision:2}
        ]}
      ],
      warnings:[
        massWarning,
        {when:'freshFlour < 0',text:'Zaczyny zawierają więcej mąki niż docelowa masa mąki. Zmniejsz ich ilość.',blocking:true},
        {when:'waterBalance < 0',text:'Woda z zaczynów i namaczania przekracza docelową wodę. Zmień hydrację lub ilość zaczynów.',blocking:true},
        {when:'flourMode == "percent" && len(flours) > 0 && abs(flourWeightBase-100) > 0.01',
          text:'Udziały mąk powinny sumować się do 100%.',blocking:true},
        {when:'totalFlour > 0 && weightedProtein == null',text:'Brakuje zawartości białka dla co najmniej jednej użytej mąki.'},
        {when:'totalFlour > 0 && referenceHydration == null',
          text:'Do hydracji startowej potrzebne są wyniki własnych prób dla wszystkich mąk mających udział w cieście.'}
      ]
    });

  const templates = [
    hydration,percentages('bread','bread-percentages','Procenty piekarskie',350),feeding,flourBlend,hydrationEstimate,
    temperature,fermentation,glutenFree,pizzaDough,percentages('pizza','pizza-percentages','Hydracja i procenty do pizzy',325),
    pizzaYeast,pizzaPreferment('pizza-biga','Biga',45),pizzaPreferment('pizza-poolish','Poolish',100),pizzaDiameter,pizzaSchedule
  ];

  globalThis.calculatorBaking = {templates,breadLab};
})();
