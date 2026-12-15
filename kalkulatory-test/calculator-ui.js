(() => {
  'use strict';

  const engine = globalThis.calculatorEngine;
  const categories = [
    {id:'bread',name:'Chleb i zakwas',icon:'🍞'}, {id:'pizza',name:'Pizza',icon:'🍕'},
    {id:'cooking',name:'Gotowanie',icon:'🍲'}, {id:'pastry',name:'Cukiernictwo',icon:'🍰'},
    {id:'gastronomy',name:'Gastronomia',icon:'🍽️'}, {id:'custom',name:'Własne kalkulatory',icon:'🧮'}
  ];
  const arrays = ['configs','categories','favorites','recent','history','flours','products','trials','recipeChanges'];
  const listTypes = ['ingredients','flours'];
  const recipeOnly = new Set(['recipe-hydration-adjust','recipe-portion-adjust']);
  const protectedIds = new Set([...(globalThis.calculatorKitchen?.protectedIds || []),...recipeOnly]);
  const factory = [
    ...(globalThis.calculatorBaking?.templates || []),
    ...(globalThis.calculatorBaking?.breadLab ? [globalThis.calculatorBaking.breadLab] : []),
    ...(globalThis.calculatorKitchen?.templates || []),
    ...(globalThis.calculatorRecipes?.templates || [])
  ];

  function data(raw) {
    const source = raw?.version===1 ? raw : {};
    const result = {...source,version:1,enabled:source.enabled===true};
    for (const key of arrays) result[key] = Array.isArray(source[key]) ? source[key] : [];
    result.configs = result.configs.filter(item=>item?.config && typeof item.config.id==='string');
    result.defaults = source.defaults && typeof source.defaults==='object' && !Array.isArray(source.defaults) ? source.defaults : {};
    return result;
  }

  function validConfig(config) {
    try { return engine.validate(config); }
    catch (error) { console.warn('Nieprawidłowa konfiguracja kalkulatora:',config?.id,error.message); return null; }
  }

  function allTemplates(ctx,includeRecipeOnly=false) {
    const own = ctx.data().configs.map(record=>record?.config).filter(config=>
      config && !factory.some(template=>template.id===config.id));
    return [...factory,...own].filter(config=>includeRecipeOnly || !recipeOnly.has(config.id)).map(validConfig).filter(Boolean);
  }

  function allCategories(ctx) {
    return [...categories,...ctx.data().categories.filter(item=>item&&typeof item.id==='string' &&
      /^[a-z][a-z0-9_-]*$/i.test(item.id) && typeof item.name==='string')];
  }

  const routeButton = (text,route,ctx)=>`<button type="button" class="quiet-button" data-route="${ctx.esc(route)}">${ctx.esc(text)}</button>`;
  const action = (text,key,ctx,className='quiet-button')=>`<button type="button" class="${className}" data-calculator-action="${ctx.esc(key)}">${ctx.esc(text)}</button>`;
  const navigation = ctx=>[{label:'Moja kuchnia',route:'home'},{label:'Kalkulatory',route:'calculators'}];
  const title = (name,description,actions,ctx)=>`<section class="page-head"><div><h1 class="heading">${ctx.esc(name)}</h1>
    ${description?`<p class="subheading">${ctx.esc(description)}</p>`:''}</div>${actions?`<div class="top-actions">${actions}</div>`:''}</section>`;
  const calcId = (prefix,ctx)=>`${prefix}_${ctx.id().replace(/[^a-z0-9]/gi,'')}`;
  const cardList = (templates,ctx)=>`<div class="calculator-list">${templates.map(config=>`<button type="button" class="calculator-item" data-route="calculator:${ctx.esc(config.id)}">
    <span aria-hidden="true">${ctx.esc(config.icon || '🧮')}</span><span><strong>${ctx.esc(config.name)}</strong>
    ${config.description?`<small>${ctx.esc(config.description)}</small>`:''}</span><span aria-hidden="true">›</span></button>`).join('')}</div>`;

  function render(route,ctx) {
    if (route.type==='calculator-flours') return calculatorDatabases.render('flours',ctx);
    if (route.type==='calculator-products') return calculatorDatabases.render('products',ctx);
    if (route.type==='calculator-lab') return calculatorLab.render(ctx,route.id);
    if (route.type==='calculator-history') return renderHistory(route.id,ctx);
    if (route.type==='calculator-category') return renderCategory(route.id,ctx);
    if (route.type==='calculator') return renderCalculator(route,ctx);
    renderHub(ctx);
  }

  function renderHub(ctx) {
    const templates = allTemplates(ctx);
    const settings = ctx.data();
    const categoryList = allCategories(ctx);
    const byId = new Map(templates.map(config=>[config.id,config]));
    const favorite = settings.favorites.map(id=>byId.get(id)).filter(Boolean);
    const recent = settings.recent.map(entry=>byId.get(entry?.id)).filter(Boolean).slice(0,6);
    ctx.main.innerHTML = `<div class="calculator-area">
      ${ctx.crumb([{label:'Moja kuchnia',route:'home'},{label:'Kalkulatory'}])}
      ${title('Kalkulatory','',action('＋ Utwórz kalkulator','create',ctx,'primary-button'),ctx)}
      <div class="calculator-links">${routeButton('Historia obliczeń','calculator-history',ctx)}
        ${routeButton('Baza mąk','calculator-flours',ctx)}${routeButton('Baza produktów','calculator-products',ctx)}
        ${routeButton('Laboratorium piekarskie','calculator-lab',ctx)}
      </div>
      <div class="field"><label for="calculator-search">Szukaj kalkulatora</label><input id="calculator-search" type="search" placeholder="Nazwa lub kategoria"></div>
      <div class="calculator-section" data-calc-search-results hidden></div>
      <div class="calculator-area" data-calc-categories>
        <section class="calculator-section"><h2>Kategorie</h2><div class="grid">${categoryList.map(category=>{
          const count = templates.filter(config=>config.category===category.id).length;
          return ctx.card(category.name,`${count} ${count===1?'kalkulator':count%10>=2&&count%10<=4&&(count%100<12||count%100>14)?'kalkulatory':'kalkulatorów'}`,
            ctx.esc(typeof category.icon==='string' && category.icon ? category.icon : '🗂️'),'#e7eee4','calculator-category:'+category.id);
        }).join('')}</div></section>
        ${favorite.length?`<section class="calculator-section"><h2>Ulubione</h2>${cardList(favorite,ctx)}</section>`:''}
        ${recent.length?`<section class="calculator-section"><h2>Ostatnio używane</h2>${cardList(recent,ctx)}</section>`:''}
      </div>
      <div class="calculator-links">${action('＋ Kategoria','add-category',ctx)}${action('Ukryj dział','hide',ctx)}</div>
    </div>`;
    const area = ctx.main.firstElementChild;
    for (const tile of area.querySelectorAll('[data-action^="calculator-category:"]')) {
      tile.dataset.route = tile.dataset.action;
      tile.removeAttribute('data-action');
    }
    area.querySelector('#calculator-search').addEventListener('input',event=>{
      const query = ctx.searchText(event.target.value);
      const normal = area.querySelector('[data-calc-categories]');
      const results = area.querySelector('[data-calc-search-results]');
      normal.hidden = Boolean(query);
      results.hidden = !query;
      if (!query) return;
      const matches = templates.filter(config=>ctx.searchText([config.name,config.description,
        categoryList.find(category=>category.id===config.category)?.name].join(' ')).includes(query));
      results.innerHTML = matches.length ? cardList(matches,ctx) : '<p class="empty">Brak wyników</p>';
    });
    area.addEventListener('click',async event=>{
      const command = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (command==='create') creationMenu(ctx);
      if (command==='add-category') categoryForm(ctx);
      if (command==='hide' && await ctx.update(current=>({...current,enabled:false}))) ctx.navigate('home');
    });
  }

  function renderCategory(id,ctx) {
    const category = allCategories(ctx).find(item=>item.id===id);
    if (!category) return renderHub(ctx);
    const templates = allTemplates(ctx).filter(config=>config.category===id);
    const custom = !categories.some(item=>item.id===id);
    ctx.main.innerHTML = `<div class="calculator-area">${ctx.crumb([...navigation(ctx),{label:category.name}])}
      ${title(category.name,'',custom?action('Edytuj kategorię','category',ctx):'',ctx)}
      ${templates.length?cardList(templates,ctx):'<div class="empty">W tej kategorii nie ma jeszcze kalkulatorów.</div>'}
      <div class="calculator-links">${action('＋ Utwórz kalkulator','create',ctx,'primary-button')}</div></div>`;
    ctx.main.firstElementChild.addEventListener('click',event=>{
      const command = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (command==='create') creationMenu(ctx,id);
      if (command==='category') categoryForm(ctx,category);
    });
  }

  function categoryForm(ctx,category) {
    ctx.showForm(category?'Edytuj kategorię':'Nowa kategoria',`<form class="form" id="edit-form">
      <div class="field"><label>Nazwa<input name="name" required maxlength="60" value="${ctx.esc(category?.name||'')}"></label></div>
      <div class="field"><label>Ikona<input name="icon" maxlength="12" value="${ctx.esc(category?.icon||'🗂️')}"></label></div>
      <div class="form-actions backup-import-actions">${category?action('Usuń kategorię','delete',ctx,'danger-button'):''}
        <button type="submit" class="primary-button">Zapisz kategorię</button></div></form>`,async(form,element)=>{
      const name = String(form.get('name')||'').trim();
      if (!name) return;
      const item = {id:category?.id || calcId('category',ctx),name,icon:String(form.get('icon')||'').trim()};
      const save = element.querySelector('[type=submit]');
      if (save.disabled) return;
      save.disabled = true;
      const ok = await ctx.update(current=>({...current,categories:category
        ? current.categories.map(old=>old.id===item.id?item:old):[...current.categories,item]}));
      if (!ok) { save.disabled=false; return; }
      if (element.isConnected) { ctx.closeForm(); ctx.navigate('calculator-category:'+item.id); }
    });
    document.querySelector('#edit-form [data-calculator-action="delete"]')?.addEventListener('click',async()=>{
      if (!confirm('Usunąć kategorię? Jej kalkulatory trafią do Własnych kalkulatorów.')) return;
      if (await ctx.update(current=>({...current,categories:current.categories.filter(item=>item.id!==category.id),
        configs:current.configs.map(item=>item.config.category===category.id?{...item,config:{...item.config,category:'custom'}}:item)}))) {
        ctx.closeForm(); ctx.navigate('calculators');
      }
    });
  }

  function option(value,label,selected,ctx) {
    return `<option value="${ctx.esc(value)}" ${String(value)===String(selected)?'selected':''}>${ctx.esc(label)}</option>`;
  }

  function inputMarkup(field,value,ctx) {
    const {esc} = ctx;
    const key = `data-calculator-input="${esc(field.id)}"`;
    const current = value===undefined ? field.default : value;
    const text = esc(current ?? '');
    if (field.type==='boolean') return `<input type="checkbox" ${key} ${current===true?'checked':''}>`;
    if (field.type==='select' || field.type==='flour' || field.type==='product') {
      const options = field.type==='select' ? field.options : calculatorDatabases.profiles(field.type==='flour'?'flours':'products',ctx.data())
        .map(item=>({value:item.id,label:item.name}));
      const selected = options.some(item=>String(item.value)===String(current));
      return `<select ${key}>${field.required&&selected?'':option('','Wybierz…',selected?current:'',ctx)}${options.map(item=>option(item.value,item.label,current,ctx)).join('')}</select>`;
    }
    if (field.type==='range') return `<input type="range" ${key} min="${field.min??0}" max="${field.max??100}" step="${field.step??1}" value="${text}">`;
    const type = field.type==='datetime' ? 'datetime-local' : ['date','time'].includes(field.type) ? field.type : 'text';
    return `<input type="${type}" ${key} ${field.type==='number'?'inputmode="decimal" class="calculator-input-number"':''}
      ${field.type==='time'||field.type==='datetime'?'step="1"':''} value="${text}" autocomplete="off">`;
  }

  function controlValue(field,control) {
    if (field.type==='boolean') return control.checked;
    if (field.type==='select') return field.options.find(item=>String(item.value)===control.value)?.value ?? null;
    return control.value;
  }

  function fieldLabel(field,ctx) {
    return `${ctx.esc(field.label)}${field.unit?` <small>(${ctx.esc(field.unit)})</small>`:''}`;
  }

  function rowMarkup(field,row,ctx) {
    return `<div class="calculator-row" data-calculator-row>${field.columns.map(column=>`<div class="field" data-calculator-column="${ctx.esc(column.id)}" ${column.hidden?'hidden':''}>
      ${column.formula?`<div>${fieldLabel(column,ctx)} <output data-calculator-computed></output></div>`:
        `<label>${fieldLabel(column,ctx)}${inputMarkup(column,row?.[column.id],ctx)}</label>`}</div>`).join('')}
      ${action('Usuń pozycję','remove-row',ctx,'text-button')}</div>`;
  }

  function fieldMarkup(field,values,ctx) {
    const value = values[field.id];
    const content = field.formula ? `<div><strong>${fieldLabel(field,ctx)}</strong> <output data-calculator-computed></output></div>`
      : listTypes.includes(field.type) ? `<div><strong>${fieldLabel(field,ctx)}</strong></div><div data-calculator-rows>
        ${(Array.isArray(value)?value:field.default||[]).map(row=>rowMarkup(field,row,ctx)).join('')}</div>
        ${action('＋ Dodaj pozycję','add-row',ctx,'text-button')}`
      : `<label>${fieldLabel(field,ctx)}${inputMarkup(field,value,ctx)}</label>`;
    return `<div class="field" data-calculator-field="${ctx.esc(field.id)}" ${field.hidden?'hidden':''}>${content}
      ${field.help?`<p class="scan-help">${ctx.esc(field.help)}</p>`:''}</div>`;
  }

  function shownValue(value,item,ctx) {
    if (value==null || value==='') return '—';
    if (typeof value==='number') return `${ctx.formatNumber(value,item.precision??3)}${item.unit?' '+item.unit:''}`;
    if (typeof value==='boolean') return value?'Tak':'Nie';
    return String(value);
  }

  function renderResults(config,calculated,ctx) {
    const {results,tables,warnings,errors} = calculated;
    const messages = (items,className)=>items.length?`<ul class="calculator-messages ${className}">${items.map(item=>`<li>${ctx.esc(item)}</li>`).join('')}</ul>`:'';
    return `${messages(errors,'calculator-error')}${messages(warnings,'')}
      ${config.results.length?`<dl class="calculator-results">${config.results.map(item=>`<div class="calculator-result"><dt>${ctx.esc(item.label)}
        ${item.estimated?'<span class="calculator-estimate"> · szacunek</span>':''}
        ${item.help?`<small class="calculator-estimate">${ctx.esc(item.help)}</small>`:''}</dt>
        <dd>${ctx.esc(shownValue(errors.length?null:results[item.id],item,ctx))}</dd></div>`).join('')}</dl>`:''}
      ${(config.tables||[]).map((table,index)=>{
        const rows = errors.length?[]:tables[index]||[];
        return rows.length?`<h3>${ctx.esc(table.label)}</h3><div class="calculator-table"><table><thead><tr>${table.columns.map(column=>
          `<th scope="col">${ctx.esc(column.label)}${column.estimated?' · szacunek':''}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>
          `<tr>${row.map((value,i)=>`<td>${ctx.esc(shownValue(value,table.columns[i],ctx))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'';
      }).join('')}
      ${config.sources?.length?`<div class="scan-help">Źródła<ul>${config.sources.map(source=>
        `<li><a href="${ctx.esc(source.url)}" target="_blank" rel="noopener noreferrer">${ctx.esc(source.label)}</a></li>`).join('')}</ul></div>`:''}`;
  }

  function mountCalculator(host,config,values,ctx,onCalculate=()=>{}) {
    host.innerHTML = `<div class="calculator-shell"><div class="calculator-panel" data-calculator-fields>${config.fields.map(field=>fieldMarkup(field,values,ctx)).join('')}</div>
      <div class="calculator-panel"><h2>Wyniki</h2><div class="calculator-area" data-calculator-results aria-live="polite"></div></div></div>`;
    const fields = new Map(config.fields.map(field=>[field.id,host.querySelector(`[data-calculator-field="${field.id}"]`)]));
    const resultPane = host.querySelector('[data-calculator-results]');
    let inputs, calculated;
    function readValues() {
      return Object.fromEntries(config.fields.filter(field=>!field.formula).map(field=>{
        const box = fields.get(field.id);
        const read = (scope,item)=>controlValue(item,scope.querySelector(`[data-calculator-input="${item.id}"]`));
        return [field.id,listTypes.includes(field.type)?[...box.querySelectorAll('[data-calculator-row]')].map(row=>
          Object.fromEntries(field.columns.filter(column=>!column.formula).map(column=>[column.id,read(row,column)]))):read(box,field)];
      }));
    }
    function refresh() {
      inputs = readValues();
      calculated = engine.evaluate(config,inputs);
      for (const field of config.fields) {
        const box = fields.get(field.id);
        box.hidden = field.hidden===true || calculated.visible[field.id]===false;
        if (field.formula) box.querySelector('output').textContent = shownValue(calculated.values[field.id],field,ctx);
        if (field.columns) [...box.querySelectorAll('[data-calculator-row]')].forEach((row,index)=>{
          for (const column of field.columns) {
            const cell = row.querySelector(`[data-calculator-column="${column.id}"]`);
            cell.hidden = column.hidden===true || calculated.rowVisible?.[field.id]?.[index]?.[column.id]===false;
            if (column.formula) cell.querySelector('output').textContent = shownValue(calculated.values[field.id]?.[index]?.[column.id],column,ctx);
          }
        });
      }
      resultPane.innerHTML = renderResults(config,calculated,ctx);
      onCalculate(calculated);
    }
    host.addEventListener('input',event=>{
      if (protectedIds.has(config.id) && event.target.dataset.calculatorInput!=='verified') {
        const verified = fields.get('verified')?.querySelector('input');
        if (verified) verified.checked = false;
      }
      refresh();
    });
    host.addEventListener('change',event=>{
      const target = event.target;
      const row = target.closest('[data-calculator-row]');
      const field = config.fields.find(item=>item.id===target.closest('[data-calculator-field]')?.dataset.calculatorField);
      const column = field?.columns?.find(item=>item.id===target.dataset.calculatorInput);
      if (!row || !['flour','product'].includes(column?.type)) return;
      const profile = calculatorDatabases.profiles(column.type==='flour'?'flours':'products',ctx.data()).find(item=>item.id===target.value);
      for (const item of field.columns) {
        if (!item.fromProfile || item.formula) continue;
        const input = row.querySelector(`[data-calculator-input="${item.id}"]`);
        input.value = profile && Object.hasOwn(profile,item.fromProfile) ? profile[item.fromProfile] ?? '' : '';
      }
      refresh();
    });
    host.addEventListener('click',event=>{
      const button = event.target.closest('[data-calculator-action]');
      const box = button?.closest('[data-calculator-field]');
      if (!box) return;
      const field = config.fields.find(item=>item.id===box.dataset.calculatorField);
      if (button.dataset.calculatorAction==='add-row') {
        const rows = box.querySelector('[data-calculator-rows]');
        if (rows.children.length>=200) return ctx.toast('Lista może zawierać do 200 pozycji.');
        rows.insertAdjacentHTML('beforeend',rowMarkup(field,{},ctx));
      } else if (button.dataset.calculatorAction==='remove-row') button.closest('[data-calculator-row]').remove();
      else return;
      refresh();
    });
    refresh();
    return {snapshot:()=>({inputs,calculated})};
  }

  const sessions = new Map();
  function openPreset(id,inputs,ctx,entry=null) {
    const token = calcId('session',ctx);
    sessions.set(token,{inputs,entry});
    if (sessions.size>64) sessions.delete(sessions.keys().next().value);
    ctx.navigate(`calculator:${id}:${token}`);
  }

  function hasResults(calculated) {
    return !calculated.errors.length && (Object.values(calculated.results).some(value=>value!=null) ||
      calculated.tables.some(rows=>rows.some(row=>row.some(value=>value!=null))));
  }

  function resultText(config,calculated,ctx) {
    const results = config.results.map(item=>`${item.label}${item.estimated?' (szacunek)':''}: ${shownValue(calculated.results[item.id],item,ctx)}`);
    const tables = (config.tables||[]).flatMap((table,i)=>calculated.tables[i]?.length ? [table.label,
      table.columns.map(column=>column.label).join('\t'),...calculated.tables[i].map(row=>
        row.map((value,index)=>shownValue(value,table.columns[index],ctx)).join('\t'))]:[]);
    return [config.name,...results,...tables,...calculated.warnings].join('\n');
  }

  async function copyText(text,titleText,ctx) {
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast('Skopiowano do schowka.');
    } catch {
      ctx.showForm(titleText,`<div class="field"><label>Tekst do skopiowania<textarea rows="12" readonly class="calculator-copy">${ctx.esc(text)}</textarea></label></div>`,undefined,'');
      document.querySelector('.calculator-copy').select();
    }
  }

  function renderCalculator(route,ctx) {
    const config = allTemplates(ctx,true).find(item=>item.id===route.id);
    if (!config) return renderHub(ctx);
    const settings = ctx.data();
    const session = sessions.get(route.session);
    const category = allCategories(ctx).find(item=>item.id===config.category);
    const initial = {...(Object.hasOwn(settings.defaults,config.id)?settings.defaults[config.id]:{}),...session?.inputs};
    if (protectedIds.has(config.id) && config.fields.some(field=>field.id==='verified')) initial.verified = false;
    ctx.main.innerHTML = `<div class="calculator-area">${ctx.crumb([...navigation(ctx),
      ...(category?[{label:category.name,route:'calculator-category:'+category.id}]:[]),{label:config.name}])}
      ${title(config.name,config.description,action('Opcje','menu',ctx),ctx)}
      ${session?.entry?`<p class="scan-help">Receptura ${ctx.esc(session.entry.recipe.name)}</p>`:''}
      <div data-calculator-view></div>
      <div class="calculator-links">
        ${action('Kopiuj wyniki','copy',ctx)}${action('Zapisz w historii','history',ctx)}
        ${calculatorRecipes.canExport(config,session)?action('Przenieś do receptury','recipe',ctx,'primary-button'):''}
      </div></div>`;
    const area = ctx.main.firstElementChild;
    const resultActions = [...area.querySelectorAll('.calculator-links button')];
    const controller = mountCalculator(area.querySelector('[data-calculator-view]'),config,initial,ctx,calculated=>{
      for (const button of resultActions) button.disabled = !hasResults(calculated) ||
        (button.dataset.calculatorAction==='recipe' && !calculatorRecipes.canExport(config,session,calculated));
    });
    const last = settings.recent[0];
    if (last?.id!==config.id) ctx.update(current=>({...current,recent:[{id:config.id,date:new Date().toISOString()},
      ...current.recent.filter(entry=>entry?.id!==config.id)].slice(0,30)}));
    area.addEventListener('click',async event=>{
      const button = event.target.closest('[data-calculator-action]');
      const command = button?.dataset.calculatorAction;
      if (command==='menu') return calculatorMenu(config,controller,ctx);
      if (!['copy','history','recipe'].includes(command) || button.disabled) return;
      const snapshot = controller.snapshot();
      if (!hasResults(snapshot.calculated)) return;
      if (command==='copy') return copyText(resultText(config,snapshot.calculated,ctx),'Kopiuj wyniki',ctx);
      if (command==='recipe') return calculatorRecipes.save(config,snapshot,session,ctx);
      button.disabled = true;
      const history = {id:ctx.id(),date:new Date().toISOString(),calculatorId:config.id,name:config.name,
        inputs:snapshot.inputs,output:resultText(config,snapshot.calculated,ctx)};
      if (await ctx.update(current=>({...current,history:[history,...current.history]}))) ctx.toast('Zapisano wynik w historii.');
      button.disabled = !hasResults(controller.snapshot().calculated);
    });
  }

  function displayDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('pl');
  }

  function renderHistory(id,ctx) {
    const config = allTemplates(ctx,true).find(item=>item.id===id);
    const history = ctx.data().history.filter(item=>item && (!id||item.calculatorId===id));
    const changes = id ? [] : ctx.data().recipeChanges.filter(item=>item?.before);
    ctx.main.innerHTML = `<div class="calculator-area">${ctx.crumb([...navigation(ctx),{label:'Historia'}])}
      ${title('Historia obliczeń',config?.name,'',ctx)}
      ${history.length?history.map((item,index)=>`<details class="calculator-panel"><summary>${ctx.esc(item.name)} · ${ctx.esc(displayDate(item.date))}</summary>
        <p class="instructions">${ctx.esc(item.output)}</p><div class="calculator-links">
        ${action('Wczytaj dane','history-open:'+index,ctx)}${action('Usuń wpis','history-remove:'+index,ctx,'text-button')}</div></details>`).join(''):'<p class="empty">Brak zapisanych wyników.</p>'}
      ${changes.length?`<section class="calculator-section"><h2>Zmiany receptur</h2>${changes.map((item,index)=>`<details class="calculator-panel">
        <summary>${ctx.esc(item.before.name)} · ${ctx.esc(displayDate(item.date))}</summary><p>${ctx.esc(item.calculatorName)}</p>
        ${action('Zapisz oryginał jako kopię','original:'+index,ctx)}</details>`).join('')}</section>`:''}</div>`;
    ctx.main.firstElementChild.addEventListener('click',async event=>{
      const key = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (!key) return;
      const [command,index] = key.split(':');
      if (command==='original') return calculatorRecipes.saveOriginal(changes[Number(index)],ctx);
      const item = history[Number(index)];
      if (!item) return;
      if (command==='history-open') {
        if (!allTemplates(ctx,true).some(template=>template.id===item.calculatorId)) return ctx.toast('Ten kalkulator nie jest już dostępny.');
        return openPreset(item.calculatorId,item.inputs,ctx);
      }
      if (command==='history-remove' && await ctx.update(current=>({...current,history:current.history.filter(old=>old.id!==item.id)}))) renderHistory(id,ctx);
    });
  }

  function calculatorMenu(config,controller,ctx) {
    const own = ctx.data().configs.find(item=>item.config?.id===config.id);
    const locked = protectedIds.has(config.id);
    const favorite = ctx.data().favorites.includes(config.id);
    ctx.showForm('Opcje kalkulatora',`<div class="form">
      ${locked?'<p class="scan-help">Parametry ochronne tego kalkulatora są częścią szablonu fabrycznego.</p>':`
        ${action('Edytuj','edit',ctx)}${action('Duplikuj','duplicate',ctx)}`}
      ${recipeOnly.has(config.id)?'':action('Zmień wartości domyślne','defaults',ctx)}
      ${action(favorite?'Usuń z ulubionych':'Dodaj do ulubionych','favorite',ctx)}
      ${routeButton('Historia obliczeń','calculator-history:'+config.id,ctx)}${action('Eksportuj JSON','export',ctx)}
      ${action(own?'Przywróć ustawienia początkowe':'Przywróć ustawienia fabryczne','reset',ctx)}
      ${own?action('Usuń własny kalkulator','delete',ctx,'danger-button'):''}</div>`,undefined,'');
    document.querySelector('.dialog [data-route]')?.addEventListener('click',ctx.closeForm);
    document.querySelector('.dialog').addEventListener('click',async event=>{
      const button = event.target.closest('[data-calculator-action]');
      const command = button?.dataset.calculatorAction;
      if (!command || button.disabled) return;
      if (command==='edit') return editor(config,ctx,{editing:Boolean(own),originId:own?.originId || config.id});
      if (command==='duplicate') return editor({...config,name:(config.name+' · kopia').slice(0,90)},ctx,{originId:own?.originId || config.id});
      if (command==='export') return copyText(JSON.stringify(config,null,2),'Eksport kalkulatora',ctx);
      if (command==='defaults') return defaultsForm(config,controller.snapshot().inputs,ctx);
      if (command==='delete' && !confirm('Usunąć ten własny kalkulator? Zapisane wyniki pozostaną w historii.')) return;
      if (command==='reset' && own && !confirm('Przywrócić początkową konfigurację kalkulatora?')) return;
      button.disabled = true;
      const ok = await ctx.update(current=>{
        if (command==='favorite') return {...current,favorites:favorite?current.favorites.filter(id=>id!==config.id):[...current.favorites,config.id]};
        const defaults = {...current.defaults};
        delete defaults[config.id];
        if (command==='delete') return {...current,defaults,configs:current.configs.filter(item=>item.config.id!==config.id),
          favorites:current.favorites.filter(id=>id!==config.id),recent:current.recent.filter(item=>item.id!==config.id)};
        return {...current,defaults,configs:own?current.configs.map(item=>item===own?versioned(item,item.original):item):current.configs};
      });
      if (!ok) { button.disabled=false; return; }
      if (!button.isConnected) return;
      ctx.closeForm();
      if (command==='delete') ctx.navigate('calculators');
      else if (command==='reset') ctx.navigate('calculator:'+config.id);
      else ctx.toast(favorite?'Usunięto z ulubionych.':'Dodano do ulubionych.');
    });
  }

  function defaultsForm(config,values,ctx) {
    ctx.showForm('Wartości domyślne',`<form class="form" id="edit-form">
      <p class="scan-help">Ustaw wartości wejściowe dla tego kalkulatora.</p><div data-defaults-preview></div>
      <div class="form-actions"><button class="primary-button" type="submit">Zapisz domyślne</button></div></form>`,async(data,form)=>{
      const {inputs,calculated} = controller.snapshot();
      if (calculated.errors.length) return ctx.toast('Popraw pola przed zapisem wartości domyślnych.');
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      button.disabled = true;
      if (protectedIds.has(config.id)) delete inputs.verified;
      const ok = await ctx.update(current=>({...current,defaults:{...current.defaults,[config.id]:inputs}}));
      if (!ok) { button.disabled=false; return; }
      if (form.isConnected) { ctx.closeForm(); ctx.toast('Zapisano wartości domyślne.'); }
    });
    const controller = mountCalculator(document.querySelector('[data-defaults-preview]'),config,values,ctx);
  }

  function initialConfig(category='custom') {
    return {version:1,id:'new-calculator',name:'Nowy kalkulator',category,description:'',icon:'🧮',
      fields:[{id:'mass',label:'Masa',type:'number',unit:'g',min:0,default:100,required:true}],
      results:[{id:'result',label:'Wynik',formula:'mass',unit:'g',precision:2}]};
  }

  function creationMenu(ctx,category) {
    ctx.showForm('Utwórz kalkulator',`<div class="form">${action('Utwórz od podstaw','blank',ctx)}
      ${action('Użyj istniejącego kalkulatora jako szablonu','template',ctx)}
      ${action('Stwórz za pomocą AI','ai',ctx)}${action('Importuj JSON ze schowka','import',ctx)}</div>`,undefined,'');
    document.querySelector('.dialog').addEventListener('click',event=>{
      const key = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (key==='blank') editor(initialConfig(category),ctx);
      if (key==='template') chooseTemplate(ctx);
      if (key==='ai') aiForm(ctx);
      if (key==='import') importClipboard(ctx);
    });
  }

  function chooseTemplate(ctx) {
    const templates = allTemplates(ctx).filter(config=>!protectedIds.has(config.id));
    ctx.showForm('Użyj szablonu',`<form class="form" id="edit-form"><div class="field"><label>Kalkulator
      <select name="template">${templates.map(config=>option(config.id,config.name,'',ctx)).join('')}</select></label></div>
      <div class="form-actions"><button type="submit" class="primary-button">Użyj szablonu</button></div></form>`,form=>{
      const config = templates.find(item=>item.id===form.get('template'));
      if (config) editor({...config,name:(config.name+' · kopia').slice(0,90)},ctx,{originId:config.id});
    });
  }

  function aiForm(ctx) {
    ctx.showForm('Kalkulator z ChatGPT',`<div class="form"><p class="scan-help">Wklej instrukcję w ChatGPT, opisz potrzebny kalkulator i skopiuj wygenerowany JSON.</p>
      ${action('Kopiuj instrukcję dla ChatGPT','prompt',ctx,'primary-button')}${action('Importuj JSON ze schowka','import',ctx)}</div>`,undefined,'');
    document.querySelector('.dialog').addEventListener('click',event=>{
      const key = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (key==='prompt') copyText(globalThis.calculatorChatGPTPrompt,'Instrukcja dla ChatGPT',ctx);
      if (key==='import') importClipboard(ctx);
    });
  }

  function parseConfiguration(text) {
    if (typeof text!=='string' || text.length>262144) throw new Error('Konfiguracja przekracza 256 KB.');
    const raw = text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i,'$1');
    let config;
    try { config = JSON.parse(raw); }
    catch { throw new Error('Wklej poprawną konfigurację JSON.'); }
    return engine.validate(config);
  }

  function previewImport(text,ctx) {
    const config = parseConfiguration(text);
    if (protectedIds.has(config.id)) throw new Error('Ten szablon ochronny jest dostępny w katalogu fabrycznym.');
    const category = allCategories(ctx).some(item=>item.id===config.category)?config.category:'custom';
    editor({...config,category},ctx,{advanced:true,preview:true});
  }

  async function importClipboard(ctx) {
    const opener = document.querySelector('.dialog');
    let text, message;
    try { text = await navigator.clipboard.readText(); }
    catch { message = 'Przeglądarka nie udostępniła schowka. Wklej JSON ręcznie.'; }
    if (opener && !opener.isConnected) return;
    if (text) {
      try { return previewImport(text,ctx); }
      catch (error) { message = error.message; }
    }
    ctx.showForm('Importuj kalkulator',`<form class="form" id="edit-form"><p class="scan-help" role="status">${ctx.esc(message||'Wklej konfigurację JSON.')}</p>
      <div class="field"><label>Konfiguracja JSON<textarea name="json" rows="9" spellcheck="false" required>${ctx.esc(text||'')}</textarea></label></div>
      <div class="form-actions"><button type="submit" class="primary-button">Sprawdź i pokaż podgląd</button></div></form>`,(form,element)=>{
      try { previewImport(form.get('json'),ctx); }
      catch (error) { element.querySelector('[role=status]').textContent = error.message; }
    },'');
  }

  function versioned(record,config) {
    return {...record,config,versions:[{date:new Date().toISOString(),config:record.config},...(record.versions||[])]};
  }

  function editor(start,ctx,{editing=false,originId,advanced=false,preview=false}={}) {
    const record = editing?ctx.data().configs.find(item=>item.config?.id===start.id):null;
    const currentId = start.id;
    let draft = structuredClone(start);
    let inAdvanced = advanced;
    let previewController;
    ctx.showForm(editing?'Edytuj kalkulator':'Nowy kalkulator',`<form id="edit-form" class="form calculator-editor">
      <div class="calculator-links">${action('Podstawowy','basic',ctx)}${action('Zaawansowany','advanced',ctx)}</div>
      ${record?.versions?.length?`<div class="field"><label>Poprzednia wersja<select data-calc-versions>
        <option value="">Wybierz wersję</option>${record.versions.map((item,index)=>option(index,displayDate(item.date),'',ctx)).join('')}</select></label>
        ${action('Wczytaj do edycji','restore-version',ctx)}</div>`:''}
      <div class="form" data-editor-basic></div>
      <div class="form" data-editor-advanced hidden><div class="field"><label>Konfiguracja JSON v1
        <textarea class="calculator-json" data-editor-json spellcheck="false" rows="12"></textarea></label></div>
        <div class="calculator-links">${action('＋ Pole','add-field',ctx)}${action('＋ Wynik','add-result',ctx)}</div></div>
      <p class="scan-help calculator-error" data-editor-error role="status" hidden></p>
      <div class="calculator-links">${action('Sprawdź i pokaż podgląd','preview',ctx)}</div>
      <div data-editor-preview></div>
      <div class="form-actions backup-import-actions"><button type="button" class="quiet-button" data-close>Anuluj</button>
        <button type="submit" class="primary-button">Zapisz kalkulator</button></div></form>`,async(data,form)=>{
      const button = form.querySelector('[type=submit]');
      if (button.disabled) return;
      try {
        const config = readDraft();
        config.id = editing?currentId:calcId('calc',ctx);
        if (!allCategories(ctx).some(category=>category.id===config.category)) config.category='custom';
        const saved = engine.validate(config);
        button.disabled = true;
        const ok = await ctx.update(current=>({...current,configs:record
          ? current.configs.map(item=>item.config.id===currentId?versioned(item,saved):item)
          : [...current.configs,{config:saved,original:structuredClone(saved),originId:originId||null,versions:[]}]}));
        if (!ok) { button.disabled=false; return; }
        if (form.isConnected) { ctx.closeForm(); ctx.navigate('calculator:'+saved.id); ctx.toast('Zapisano kalkulator.'); }
      } catch (error) { setError(error.message); button.disabled=false; }
    });
    const form = document.querySelector('#edit-form');
    const basics = form.querySelector('[data-editor-basic]');
    const advancedPanel = form.querySelector('[data-editor-advanced]');
    const json = form.querySelector('[data-editor-json]');
    const previewPane = form.querySelector('[data-editor-preview]');

    function setError(text='') {
      const status = form.querySelector('[data-editor-error]');
      status.hidden = !text;
      status.textContent = text;
    }

    function displayDraft() {
      basics.hidden = inAdvanced;
      advancedPanel.hidden = !inAdvanced;
      for (const mode of ['basic','advanced']) {
        const button = form.querySelector(`[data-calculator-action="${mode}"]`);
        button.setAttribute('aria-pressed',String((mode==='advanced')===inAdvanced));
      }
      if (inAdvanced) {
        basics.replaceChildren();
        json.value = JSON.stringify(draft,null,2);
        return;
      }
      const {esc} = ctx;
      basics.innerHTML = `<div class="field"><label>Nazwa<input data-edit-name value="${esc(draft.name)}" maxlength="100" required></label></div>
        <div class="field"><label>Opis<textarea data-edit-description rows="2" maxlength="500">${esc(draft.description||'')}</textarea></label></div>
        <div class="field"><label>Ikona<input maxlength="30" data-edit-icon value="${esc(draft.icon||'')}"></label></div>
        <div class="field"><label>Kategoria<select data-edit-category>${allCategories(ctx).map(category=>
          option(category.id,category.name,draft.category,ctx)).join('')}</select></label></div>
        ${draft.fields.map((field,index)=>`<div class="calculator-row" data-edit-field="${index}">
          <div class="field"><label>Etykieta<input data-edit-label value="${esc(field.label)}" required maxlength="100"></label></div>
          ${field.formula?'':`<div class="field"><label>Wartość domyślna${listTypes.includes(field.type)
            ? `<textarea data-edit-list rows="2">${esc(JSON.stringify(field.default||[]))}</textarea>`
            : inputMarkup(field,field.default,ctx)}</label></div>`}
          <label><input type="checkbox" data-edit-visible ${field.hidden?'':'checked'}> Widoczne pole</label>
          <div class="calculator-links">${index>0?action('↑ Wyżej','up:'+index,ctx):''}${index+1<draft.fields.length?action('↓ Niżej','down:'+index,ctx):''}</div></div>`).join('')}`;
    }

    function readDraft() {
      if (inAdvanced) return parseConfiguration(json.value);
      const raw = {...draft,name:basics.querySelector('[data-edit-name]').value.trim(),
        description:basics.querySelector('[data-edit-description]').value.trim(),icon:basics.querySelector('[data-edit-icon]').value.trim(),
        category:basics.querySelector('[data-edit-category]').value};
      raw.fields = draft.fields.map((field,index)=>{
        const row = basics.querySelector(`[data-edit-field="${index}"]`);
        const next = {...field,label:row.querySelector('[data-edit-label]').value.trim(),hidden:!row.querySelector('[data-edit-visible]').checked};
        if (field.formula) return next;
        if (listTypes.includes(field.type)) {
          try { next.default=JSON.parse(row.querySelector('[data-edit-list]').value); }
          catch { throw new Error(`Wartość domyślna „${field.label}” musi być listą JSON.`); }
        } else {
          const value = controlValue(field,row.querySelector('[data-calculator-input]'));
          next.default = ['number','range'].includes(field.type) && typeof value==='string'
            ? value.trim()?Number(value.trim().replace(',','.')):null : value;
        }
        return next;
      });
      return engine.validate(raw);
    }

    function showPreview() {
      draft = readDraft();
      const host = document.createElement('div');
      previewPane.replaceChildren(host);
      previewController = mountCalculator(host,draft,{},ctx);
      host.addEventListener('keydown',event=>{
        if (event.key==='Enter'&&event.target.matches('input')) event.preventDefault();
      });
      return previewController;
    }

    form.addEventListener('click',event=>{
      const key = event.target.closest('[data-calculator-action]')?.dataset.calculatorAction;
      if (!key || event.target.closest('[data-editor-preview]')) return;
      setError();
      try {
        if (key==='preview') { showPreview(); return; }
        if (key==='restore-version') {
          const value = form.querySelector('[data-calc-versions]').value;
          if (value==='') return;
          draft = structuredClone(record.versions[Number(value)].config);
          displayDraft(); showPreview(); return;
        }
        draft = structuredClone(readDraft());
        const [command,index] = key.split(':');
        if (command==='basic' || command==='advanced') inAdvanced = command==='advanced';
        if (command==='up' || command==='down') {
          const from = Number(index), to = command==='up'?from-1:from+1;
          [draft.fields[from],draft.fields[to]] = [draft.fields[to],draft.fields[from]];
        }
        if (command==='add-field' || command==='add-result') {
          const used = new Set([...draft.fields,...draft.results].map(item=>item.id));
          let number = 1;
          while (used.has('param'+number)) number++;
          if (command==='add-field') draft.fields.push({id:'param'+number,label:'Nowe pole',type:'number',default:0});
          else draft.results.push({id:'param'+number,label:'Nowy wynik',formula:'0',precision:2});
        }
        displayDraft();
        previewPane.replaceChildren();
      } catch (error) { setError(error.message); }
    });
    displayDraft();
    if (preview) showPreview();
  }

  globalThis.calculatorUI = {data,render,openPreset};
})();
