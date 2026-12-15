(() => {
  'use strict';

  const PORTIONS = 'recipe-portion-adjust';
  const HYDRATION = 'recipe-hydration-adjust';
  const linkedIds = new Set([PORTIONS,HYDRATION]);
  const bakingIds = new Set([
    'bread-hydration','bread-percentages','sourdough-feeding','gluten-free-bread','bread-lab',
    'pizza-dough','pizza-percentages','pizza-biga','pizza-poolish'
  ]);
  const additions = [
    ['saltMass','Sól'],['yeastMass','Drożdże'],['oilMass','Olej lub oliwa'],['sugarMass','Cukier']
  ];
  const prefermentName = /^(?:zakwas\p{L}*|zaczyn\p{L}*|preferment\p{L}*|big[aięą]|poolish|levain)(?=$|[\s),.:;])/iu;
  const prefermentMention = /(?:^|[\s(])(?:zakwas\p{L}*|zaczyn\p{L}*|preferment\p{L}*|big[aięą]|poolish|levain)(?=$|[\s),.:;])/iu;
  const scaledNumber = new Intl.NumberFormat('pl',{useGrouping:false,maximumFractionDigits:6});

  function recipeTemplate(id,name,description,fields,results,warnings=[]) {
    return {version:1,id,name,description,category:id===PORTIONS?'cooking':'bread',fields,results,warnings};
  }

  const templates = [
    recipeTemplate(PORTIONS,'Skalowanie porcji w recepturze',
      'Ilości składników zmienią się w tej samej proporcji. Przeliczenie obejmuje także ilości zapisane jako zakres.',
      [
        {id:'sourceServings',label:'Porcje w przepisie',type:'number',min:1,max:100,hidden:true},
        {id:'targetServings',label:'Potrzebna liczba porcji',type:'number',min:1,max:100,required:true}
      ],
      [
        {id:'originalServings',label:'Porcje w przepisie',formula:'sourceServings',precision:0},
        {id:'servings',label:'Porcje po przeliczeniu',formula:'targetServings',precision:0},
        {id:'factor',label:'Mnożnik ilości',formula:'if(sourceServings > 0, targetServings/sourceServings, null)',unit:'×',precision:4}
      ],
      [{when:'sourceServings == null',text:'Otwórz kalkulator z receptury.',blocking:true},
        {when:'targetServings != null && targetServings != floor(targetServings)',text:'Podaj całkowitą liczbę porcji.',blocking:true}]
    ),
    recipeTemplate(HYDRATION,'Zmiana hydracji w recepturze',
      'Kalkulator zmienia ważoną wodę w cieście, uwzględniając mąkę i wodę rozpisanych zaczynów. Gdy etapy są połączone, zmienia wodę w ostatnim etapie, w którym dolano ją do ciasta. Lód i woda z zaczynów mają stałą masę.',
      [
        {id:'knownFlour',label:'Rozpoznana mąka',type:'number',min:0.01,hidden:true},
        {id:'knownWater',label:'Rozpoznana woda bez lodu',type:'number',min:0.01,hidden:true},
        {id:'fixedWater',label:'Woda o stałej masie',type:'number',min:0,hidden:true},
        {id:'targetHydration',label:'Docelowa hydracja',type:'number',unit:'%',min:0,max:250,required:true}
      ],
      [
        {id:'totalFlour',label:'Mąka w przepisie',formula:'knownFlour',unit:'g',precision:2},
        {id:'currentHydration',label:'Hydracja w przepisie',formula:'if(knownFlour > 0, 100*(knownWater+fixedWater)/knownFlour, null)',unit:'%',precision:2},
        {id:'totalWater',label:'Cała woda po zmianie',formula:'knownFlour*targetHydration/100',unit:'g',precision:2},
        {id:'liquidTarget',label:'Woda do dolania',formula:'if(totalWater >= fixedWater, totalWater-fixedWater, null)',unit:'g',precision:2},
        {id:'difference',label:'Zmiana masy wody',formula:'liquidTarget-knownWater',unit:'g',precision:2}
      ],
      [{when:'knownFlour == null || knownWater == null || fixedWater == null',text:'Otwórz kalkulator z receptury zawierającej mąkę i wodę.',blocking:true},
        {when:'totalWater != null && totalWater < fixedWater',text:'Docelowa masa wody jest mniejsza niż ilość związana w lodzie, zakwasie lub przenoszonych etapach.',blocking:true}]
    )
  ];

  function findEntry(cookbook,[bookId,categoryId,recipeId]) {
    const book = cookbook.books.find(item=>item.id===bookId);
    const category = book?.categories.find(item=>item.id===categoryId);
    const recipe = category?.recipes.find(item=>item.id===recipeId);
    return recipe ? {book,category,recipe} : null;
  }

  function recipeServings(recipe) {
    const servings = Number(recipe.servings);
    return Number.isInteger(servings) && servings>=1 && servings<=100 ? servings : 4;
  }

  function exactMass(item,ctx) {
    const quantity = ctx.readQuantity(item.amount);
    return quantity && !ctx.readQuantityRange(item.amount) && ctx.massUnit(quantity.tail)
      ? quantity.value*ctx.massUnit(quantity.tail) : null;
  }

  function hasKnownPreferment(stage,ctx) {
    const items = stage.ingredients || [];
    const rows = items.filter(item=>prefermentName.test((item.name||'').trim()));
    const parts = [stage.starterFlourGrams,stage.starterWaterGrams].map(value=>Number(value??0));
    if (parts.some(value=>!Number.isFinite(value)||value<0) || items.some(item=>
      !rows.includes(item) && prefermentMention.test(item.name||''))) return false;
    const total = parts[0]+parts[1];
    if (!rows.length) return total===0;
    if (rows.length!==1 || parts[0]<=0 || stage.starterWaterGrams==null) return false;
    const mass = exactMass(rows[0],ctx);
    return mass!==null && Math.abs(mass-total)<=0.01;
  }

  function hydrationPlan(recipe,ctx) {
    const sections = recipe.sections || [];
    const previousStages = sections.map((stage,index)=>ctx.continuedStageIndices(stage,index));
    const used = previousStages.flat();
    const upstream = new Set(used);
    if (upstream.size!==used.length) return {error:'Ten sam etap jest używany w kilku częściach. Rozpisz ciasto w osobnym kalkulatorze hydracji.'};
    if (sections.some((stage,index)=>stage.ingredients?.some(item=>item.recipeLink || item.tableLink) ||
      !hasKnownPreferment(stage,ctx) || (sections.length>1 && !upstream.has(index) && prefermentName.test((stage.name||'').trim())))) {
      return {error:'Podaj masę mąki i wody w użytym zakwasie. Jeśli zaczyn jest osobnym etapem, połącz go z ciastem przez kontynuację etapu. Przy powiązanych składnikach użyj osobnego kalkulatora hydracji.'};
    }

    let flour = 0, water = 0;
    const waterAdditions = [];
    const doughStages = [];
    for (const [sectionIndex,stage] of sections.entries()) {
      const ingredients = stage.ingredients || [];
      const own = ctx.readBakerAmounts(stage,ingredients.map(item=>item.amount),1);
      if (own.missing) return {error:'Podaj dokładne masy mąki, wody i lodu. Zakresy ilości i miary domowe wymagają wcześniejszego przeliczenia.'};
      doughStages[sectionIndex] = own.flour>0 || own.water>0 || previousStages[sectionIndex].some(index=>doughStages[index]);
      flour += own.flour;
      water += own.water;
      for (const [ingredientIndex,item] of ingredients.entries()) {
        const isWater = ctx.waterIngredient(item.name);
        if (!isWater && !/^(lód|lod|lodu)(?=\s|$)/iu.test((item.name||'').trim())) continue;
        const mass = exactMass(item,ctx);
        if (mass===null) return {error:'Wpisz dokładną masę wody i lodu w gramach lub kilogramach.'};
        if (isWater && mass>0 && !prefermentName.test((stage.name||'').trim())) {
          waterAdditions.push({sectionIndex,ingredientIndex,mass});
        }
      }
    }
    if (used.length && doughStages.filter((hasDough,index)=>hasDough && !upstream.has(index)).length!==1) {
      return {error:'Przepis zawiera kilka niezależnych części ciasta. Rozpisz każdą część w osobnym kalkulatorze hydracji.'};
    }
    const lastAddition = waterAdditions.at(-1)?.sectionIndex;
    const waterRows = used.length ? waterAdditions.filter(row=>row.sectionIndex===lastAddition) : waterAdditions;
    const liquid = waterRows.reduce((total,row)=>total+row.mass,0);
    if (!Number.isFinite(flour) || !Number.isFinite(water) || !Number.isFinite(liquid) || flour<=0 || liquid<=0 || water<liquid-1e-8) {
      return {error:'Zmiana hydracji wymaga rozpoznanej mąki i wody z dokładnie podaną ilością.'};
    }
    return {flour,water,liquid,waterRows,fixedWater:Math.max(0,water-liquid)};
  }

  function open(ids,ctx) {
    const entry = findEntry(ctx.cookbook(),ids);
    if (!entry) return ctx.toast('Otwórz aktualny przepis.');
    const hydration = hydrationPlan(entry.recipe,ctx);
    ctx.showForm('Przelicz recepturę',`<form id="edit-form" class="form">
      <div class="field"><label>Co chcesz przeliczyć?
        <select name="calculator">
          <option value="${PORTIONS}">Liczbę porcji</option>
          <option value="${HYDRATION}" ${hydration.error?'disabled':''}>Hydrację</option>
        </select></label></div>
      ${hydration.error?`<p class="scan-help">${ctx.esc(hydration.error)}</p>`:''}
      <div class="form-actions"><button type="button" class="quiet-button" data-close>Anuluj</button>
        <button type="submit" class="primary-button">Otwórz kalkulator</button></div></form>`,data=>{
      const choice = data.get('calculator');
      if (choice===HYDRATION && !hydration.error) {
        ctx.closeForm();
        return calculatorUI.openPreset(HYDRATION,{knownFlour:hydration.flour,knownWater:hydration.liquid,fixedWater:hydration.fixedWater,
          targetHydration:Math.min(250,hydration.water/hydration.flour*100)},ctx,{...entry,hydration});
      }
      if (choice!==PORTIONS) return;
      const servings = recipeServings(entry.recipe);
      ctx.closeForm();
      calculatorUI.openPreset(PORTIONS,{sourceServings:servings,targetServings:servings},ctx,entry);
    },entry.recipe.name);
  }

  function scaledRecipe(entry,servings,ctx) {
    const {recipe} = entry;
    const base = recipeServings(recipe);
    return {...recipe,servings,sections:recipe.sections.map(stage=>({
      ...stage,ingredients:(stage.ingredients||[]).map(item=>({...item,amount:ctx.scaleAmount(item.amount,servings,base)})),
      ...(Number.isFinite(stage.starterFlourGrams)?{starterFlourGrams:stage.starterFlourGrams*servings/base}:{}),
      ...(Number.isFinite(stage.starterWaterGrams)?{starterWaterGrams:stage.starterWaterGrams*servings/base}:{})
    }))};
  }

  function hydratedRecipe(entry,target,ctx) {
    const {recipe,hydration} = entry;
    const revised = structuredClone(recipe);
    for (const row of hydration.waterRows) {
      const ingredient = revised.sections[row.sectionIndex].ingredients[row.ingredientIndex];
      ingredient.amount = ctx.scaleAmount(ingredient.amount,target*row.mass/hydration.liquid,row.mass);
    }
    return revised;
  }

  function canExport(config,session,calculated) {
    const id = config.id;
    if (calculated?.errors.length) return false;
    const r = calculated?.results;
    if (id===PORTIONS) return Boolean(session?.entry && (!r || r.servings>=1 && r.servings<=100 && Number.isInteger(r.servings)));
    if (id===HYDRATION) return Boolean(session?.entry?.hydration && (!r || Number.isFinite(r.liquidTarget)));
    if (id==='scaling-recipe') return !calculated || calculated.tables[0]?.some(row=>row[0] && Number.isFinite(row[1]));
    if (!bakingIds.has(id)) return false;
    return !r || (r.totalFlour>0 && Number.isFinite(r.totalWater) && (id!=='bread-lab' || r.totalDough>0));
  }

  function ingredient(name,grams) {
    return Number.isFinite(grams) && grams>0 ? {name:String(name),amount:scaledNumber.format(grams)+' g'} : null;
  }

  function stage(name,ingredients,continuedStages=[],extra={}) {
    return {name:String(name).slice(0,60),ingredients:ingredients.filter(Boolean),instructions:'',
      ...(continuedStages.length?{continuedStages}:{}),...extra};
  }

  function distinctFlourName(name) {
    if (!name) return 'Mąka';
    return /^(mąka|mąki|maka|maki)(?=\s|$)/iu.test(name) ? name : 'Mąka · '+name;
  }

  function prefermentStage(name,flour,water,yeast) {
    return stage(name,[ingredient('Mąka',flour),ingredient('Woda',water),ingredient('Drożdże',yeast)]);
  }

  function bakingDraft(config,calculated) {
    const {id} = config;
    const {results:r,tables,values} = calculated;
    const seasoning = additions.map(([key,name])=>ingredient(name,r[key]));
    let sections = [];
    let servings = 1;
    let remarks = '';
    if (id==='bread-lab') {
      sections = (tables[1]||[]).filter(row=>row[1]>0).map(([name,,flour,water])=>prefermentStage(name,flour,water));
      const flours = (tables[0]||[]).map(([name,,grams])=>ingredient(distinctFlourName(name),grams)).filter(Boolean);
      sections.push(stage('Ciasto właściwe',[
        ...(flours.length?flours:[ingredient('Mąka',r.addedFlour)]),
        ingredient('Woda',r.addedWater),ingredient('Woda do namaczania',r.soakWaterMass),...seasoning,
        ...(tables[2]||[]).map(([name,grams])=>ingredient(name||'Dodatek',grams))
      ],sections.map((_,index)=>index)));
      if (values.mode==='target') servings = values.loafCount;
      remarks = [
        ['Docelowa temperatura ciasta',r.doughTemperature,'°C'],
        ['Temperatura otoczenia',r.ambientTemperature,'°C'],
        ['Planowany czas fermentacji',r.fermentationDuration,'h']
      ].filter(([,value])=>Number.isFinite(value)).map(([label,value,unit])=>`${label}: ${scaledNumber.format(value)} ${unit}`).join('\n');
    } else if (id==='pizza-biga' || id==='pizza-poolish') {
      if (r.prefermentMass>0) sections.push(prefermentStage(config.name,r.prefermentFlour,r.prefermentWater,r.prefermentYeast));
      sections.push(stage('Ciasto właściwe',[ingredient('Mąka',r.addedFlour),ingredient('Woda',r.addedWater),...seasoning],sections.map((_,index)=>index)));
    } else if (id==='bread-hydration') {
      sections = values.preferments.filter(row=>row.mass>0).map(row=>prefermentStage(row.name||'Zaczyn',row.flourPart,row.waterPart));
      sections.push(stage('Ciasto właściwe',[
        ingredient('Mąka',values.freshFlour),ingredient('Woda',values.freshWater),ingredient('Woda do namaczania',values.soakWater)
      ],sections.map((_,index)=>index)));
    } else if (id==='sourdough-feeding') {
      const seedFlour = r.starterMass/(1+values.starterHydration/100);
      sections = [stage('Dokarmianie zakwasu',[
        ingredient('Zakwas',r.starterMass),ingredient('Mąka',r.addedFlour),ingredient('Woda',r.addedWater)
      ],[],{starterFlourGrams:seedFlour,starterWaterGrams:r.starterMass-seedFlour})];
    } else if (id==='gluten-free-bread') {
      sections = [stage('Ciasto',[
        ingredient('Mąka bezglutenowa',r.flourMass),ingredient('Skrobia',r.starchMass),
        ingredient('Woda',r.addedWater),ingredient('Woda do namaczania',values.soakWater),ingredient('Spoiwo',r.binderMass),...seasoning
      ])];
    } else {
      sections = [stage('Ciasto',[ingredient('Mąka',r.totalFlour),ingredient('Woda',r.totalWater),...seasoning])];
      if (id==='pizza-dough') servings = r.ballCount;
    }
    if (servings>100) {
      remarks = [remarks,`Wyliczona partia obejmuje ${scaledNumber.format(servings)} ${id==='pizza-dough'?'kulek':'bochenków'}. W przepisie cała partia jest jedną porcją.`].filter(Boolean).join('\n');
      servings = 1;
    }
    return {name:config.name,servings:Number.isInteger(servings)&&servings>0?servings:1,
      bakerPercentages:id!=='gluten-free-bread',sections,...(remarks?{remarks}:{})};
  }

  function scaledDraft(config,{values,tables}) {
    const ingredients = tables[0].filter(([name,amount])=>name && Number.isFinite(amount)).map(([name,amount,unit])=>
      ({name,amount:scaledNumber.format(amount)+(unit?' '+unit:'')}));
    const servings = values.toPortions;
    return {name:config.name,servings:servings<=100?servings:1,sections:[stage('Składniki',ingredients)],
      ...(servings>100?{remarks:`Przeliczona partia obejmuje ${scaledNumber.format(servings)} porcji. W przepisie cała partia jest jedną porcją.`}:{})};
  }

  function destinations(ctx) {
    return ctx.cookbook().books.flatMap(book=>book.categories.map(category=>({book,category})));
  }

  function destinationOptions(options,entry,ctx) {
    return options.map(({book,category},index)=>
      `<option value="${index}" ${entry?.book.id===book.id && entry.category.id===category.id?'selected':''}>
        ${ctx.esc(book.name)} · ${ctx.esc(category.name)}</option>`).join('');
  }

  function currentDestination(destination,ctx) {
    if (!destination) return null;
    const book = ctx.cookbook().books.find(item=>item.id===destination.book.id);
    const category = book?.categories.find(item=>item.id===destination.category.id);
    return category ? {book,category} : null;
  }

  function confirmUpdate(entry,draft,config,ctx) {
    ctx.showForm('Zaktualizuj recepturę',`<form id="edit-form" class="form">
      <p>Zapisz przeliczone ilości w przepisie „${ctx.esc(entry.recipe.name)}”. Oryginał będzie dostępny w historii zmian.</p>
      <div class="form-actions"><button type="button" class="quiet-button" data-close>Anuluj</button>
        <button type="submit" class="primary-button">Zaktualizuj przepis</button></div></form>`,()=>{
      if (ctx.applyCalculatedRecipe(entry,draft,config.name)) ctx.closeForm();
    },'');
  }

  function chooseDestination(draft,ctx,entry=null,config=null,title='Przenieś do receptury') {
    const options = destinations(ctx);
    if (!options.length) return ctx.toast('Utwórz najpierw książkę z działem, w którym zapiszesz recepturę.');
    ctx.showForm(title,`<form id="edit-form" class="form">
      ${entry?`<div class="field"><label>Zapisz jako
        <select name="operation" data-recipe-save-operation><option value="new">Nowy przepis</option>
          <option value="update">Zmiana w „${ctx.esc(entry.recipe.name)}”</option></select></label></div>`:''}
      <div class="field" data-recipe-save-destination><label>Książka i dział
        <select name="destination" required>${destinationOptions(options,entry,ctx)}</select></label></div>
      <div class="form-actions"><button type="button" class="quiet-button" data-close>Anuluj</button>
        <button type="submit" class="primary-button">Dalej</button></div></form>`,data=>{
      if (entry && data.get('operation')==='update') return confirmUpdate(entry,draft,config,ctx);
      const destination = currentDestination(options[Number(data.get('destination'))],ctx);
      if (!destination) return ctx.toast('Wybierz aktualny dział.');
      const name = entry ? draft.name.slice(0,73)+' (po przeliczeniu)' : draft.name;
      ctx.recipeForm(destination.book,destination.category,{...draft,name},true);
    },'');
    const operation = document.querySelector('#overlay-root [data-recipe-save-operation]');
    operation?.addEventListener('change',()=>{
      const destination = operation.form.querySelector('[data-recipe-save-destination]');
      destination.hidden = operation.value==='update';
      destination.querySelector('select').disabled = destination.hidden;
    });
  }

  function save(config,{calculated},session,ctx) {
    if (!canExport(config,session,calculated)) return ctx.toast('Oblicz ilości składników przed zapisaniem receptury.');
    const entry = session?.entry;
    if (config.id===PORTIONS) return chooseDestination(scaledRecipe(entry,calculated.results.servings,ctx),ctx,entry,config);
    if (config.id===HYDRATION) return chooseDestination(hydratedRecipe(entry,calculated.results.liquidTarget,ctx),ctx,entry,config);
    const draft = config.id==='scaling-recipe' ? scaledDraft(config,calculated) : bakingDraft(config,calculated);
    chooseDestination(draft,ctx);
  }

  function saveOriginal(historyItem,ctx) {
    if (!historyItem?.before) return ctx.toast('Oryginał receptury jest niedostępny.');
    chooseDestination(structuredClone(historyItem.before),ctx,null,null,'Zapisz oryginał jako nowy przepis');
  }

  globalThis.calculatorRecipes = {templates,open,canExport,save,saveOriginal};
})();
