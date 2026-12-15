(() => {
  'use strict';

  const sources = {
    producer:'Producent',lab:'Laboratorium',estimate:'Szacunek',observation:'Własna obserwacja'
  };

  function metric(key,label,unit,group,min=0,max) {
    return {key,label,unit,group,min,max};
  }

  const nutrition = [
    metric('kcal','Energia','kcal / 100 g','nutrition'),
    metric('protein','Białko','g / 100 g','nutrition',0,100),
    metric('carbs','Węglowodany','g / 100 g','nutrition',0,100),
    metric('fat','Tłuszcz','g / 100 g','nutrition',0,100),
    metric('fiber','Błonnik','g / 100 g','nutrition',0,100)
  ];
  const price = metric('price','Cena','zł/kg','general');
  const flourParams = [
    price,...nutrition,
    metric('w','Siła mąki W','× 10⁻⁴ J','technology'),
    metric('pl','P/L','','technology'),
    metric('absorption','Wodochłonność farinograficzna','%','technology'),
    metric('wetGluten','Gluten mokry','%','technology',0,100),
    metric('glutenIndex','Indeks glutenu','%','technology',0,100),
    metric('fallingNumber','Liczba opadania','s','technology'),
    metric('moisture','Wilgotność','%','technology',0,100),
    metric('ash','Popiół','%','technology',0,100),
    metric('stability','Stabilność ciasta','min','technology'),
    metric('development','Czas rozwoju ciasta','min','technology'),
    metric('softening','Rozmiękczenie ciasta','FU','technology'),
    metric('starchDamage','Uszkodzenie skrobi','%','technology',0,100),
    metric('granulation','Granulacja','µm','technology'),
    metric('starch','Zawartość skrobi','%','technology',0,100),
    metric('breadHydration','Wypróbowana hydracja chleba','%','practice'),
    metric('pizzaHydration','Wypróbowana hydracja pizzy','%','practice'),
    metric('mixingTime','Czas mieszania','min','practice'),
    metric('doughTemp','Temperatura ciasta','°C','practice',-273.15),
    metric('fermentationTime','Czas fermentacji','h','practice'),
    metric('rating','Ocena','1–5','practice',1,5)
  ];
  const productParams = [
    price,metric('density','Gęstość','g/ml','general',Number.MIN_VALUE),...nutrition,
    metric('pac','PAC (sacharoza = 100)','','iceCream'),
    metric('pod','POD (sacharoza = 100)','','iceCream'),
    metric('solids','Sucha masa','%','iceCream',0,100)
  ];
  const groupLabels = {
    nutrition:'Wartości odżywcze na 100 g',technology:'Parametry technologiczne',
    practice:'Własne doświadczenia',iceCream:'Parametry do lodów'
  };
  const configs = {
    flours:{
      title:'Baza mąk',entry:'mąkę',
      info:[['manufacturer','Producent'],['cereal','Zboże'],['type','Typ mąki'],['use','Zastosowanie']],
      metrics:flourParams,
      brief:['protein','w','absorption','breadHydration','pizzaHydration','price']
    },
    products:{
      title:'Baza produktów',entry:'produkt',
      info:[['manufacturer','Producent'],['category','Kategoria'],['use','Zastosowanie']],
      metrics:productParams,brief:['density','kcal','protein','price','solids']
    }
  };

  const numberFormat = new Intl.NumberFormat('pl-PL',{maximumFractionDigits:4});
  const collator = new Intl.Collator('pl',{numeric:true});
  const own = (value,key)=>Object.hasOwn(value||{},key);
  const object = value=>value!==null && typeof value==='object' && !Array.isArray(value);
  const fold = value=>String(value??'').toLocaleLowerCase('pl').normalize('NFD')
    .replace(/\p{M}/gu,'').replace(/ł/g,'l');
  const text = value=>typeof value==='string' ? value.trim() : '';

  function numeral(value,parameter) {
    if (value==null || (typeof value==='string' && !value.trim())) return null;
    let source = typeof value==='string' ? value.trim().replace(',','.') : value;
    if (typeof source==='string' && /^[+-]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:\.\d+)?$/u.test(source)) {
      source = source.replace(/[ \u00a0\u202f]/gu,'');
    }
    const parsed = typeof source==='number' ? source :
      typeof source==='string' && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(source) ? Number(source) : NaN;
    if (!Number.isFinite(parsed) || parsed<parameter.min ||
        (parameter.max!==undefined && parsed>parameter.max)) {
      throw new Error(`Sprawdź wartość pola „${parameter.label}”.`);
    }
    return parsed;
  }

  function sourceFields(source) {
    const name = text(source?.source);
    const type = text(source?.type);
    return {...(name?{source:name}:{}),...(own(sources,type)?{type}:{})};
  }

  function acceptedPhoto(value) {
    return typeof value==='string' && /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value);
  }

  function readCard(kind,raw) {
    const config = configs[kind];
    if (!object(raw) || !text(raw.name)) throw new Error('Każda karta musi mieć nazwę.');
    const card = {name:text(raw.name)};
    for (const [key] of config.info) card[key]=text(raw[key]);
    card.notes = text(raw.notes);
    card.parameterMeta = {};
    for (const parameter of config.metrics) {
      card[parameter.key] = numeral(raw[parameter.key],parameter);
      const meta = sourceFields(raw.parameterMeta?.[parameter.key]);
      if (Object.keys(meta).length) card.parameterMeta[parameter.key] = meta;
    }
    if (kind==='flours') {
      if (raw.customParameters!=null && !Array.isArray(raw.customParameters)) {
        throw new Error('Własne parametry muszą być listą.');
      }
      card.customParameters = (raw.customParameters||[]).map(parameter=>{
        if (!object(parameter) || !text(parameter.name)) throw new Error('Wpisz nazwę własnego parametru.');
        return {
          name:text(parameter.name),value:typeof parameter.value==='number' ? String(parameter.value) : text(parameter.value),
          unit:text(parameter.unit),...sourceFields(parameter)
        };
      });
    }
    if (raw.photo) {
      if (!acceptedPhoto(raw.photo)) throw new Error('Zdjęcie karty ma nieobsługiwany format.');
      card.photo = raw.photo;
    }
    return card;
  }

  function readFlourCards(contents) {
    let source;
    try {
      source = JSON.parse(contents);
    } catch {
      throw new Error('Wklej prawidłowy plik JSON z kartą mąki.');
    }
    if (source?.format!=null && (source.format!=='moja-kuchnia-flours' || source.version!==1)) {
      throw new Error('To nie jest obsługiwana kopia karty mąki.');
    }
    const cards = Array.isArray(source?.flours) ? source.flours : Array.isArray(source) ? source : [source];
    if (!cards.length) throw new Error('Kopia nie zawiera kart mąki.');
    return cards.map(card=>readCard('flours',card));
  }

  function recordsFor(kind,data) {
    return (Array.isArray(data) ? data : data?.[kind]) || [];
  }

  function profiles(kind,data) {
    const config = configs[kind];
    if (!config) return [];
    return recordsFor(kind,data).map(record=>({
      id:record.id,name:record.name,
      ...Object.fromEntries(config.metrics.map(({key})=>[key,Number.isFinite(record[key]) ? record[key] : null]))
    }));
  }

  function printable(record,parameter,format) {
    return Number.isFinite(record[parameter.key])
      ? [format(record[parameter.key]),parameter.unit].filter(Boolean).join(' ')
      : '—';
  }

  function render(kind,ctx) {
    const config = configs[kind];
    if (!config) return;
    const {main,esc,showForm,closeForm,toast} = ctx;
    const format = ctx.formatNumber || (number=>numberFormat.format(number));
    const records = ()=>recordsFor(kind,ctx.data());
    const byName = (a,b)=>collator.compare(a.name,b.name);
    const entryMarkup = record=>`<section class="recipe-section" style="min-width:0;overflow-wrap:anywhere">
      ${acceptedPhoto(record.photo)?`<img class="recipe-photo-preview" src="${esc(record.photo)}" alt="" loading="lazy">`:''}
      <h2>${esc(record.name)}</h2>
      ${[record.manufacturer,record.cereal,record.type,record.category,record.use].some(value=>text(value))
        ? `<p class="scan-help">${[record.manufacturer,record.cereal,record.type,record.category,record.use].filter(value=>text(value)).map(esc).join(' · ')}</p>` : ''}
      ${config.metrics.some(p=>config.brief.includes(p.key) && Number.isFinite(record[p.key]))
        ? `<dl>${config.metrics.filter(p=>config.brief.includes(p.key) && Number.isFinite(record[p.key])).map(p=>
          `<div><dt class="label">${esc(p.label)}</dt><dd>${esc(printable(record,p,format))}</dd></div>`).join('')}</dl>` : ''}
      <div class="form-actions" style="flex-wrap:wrap;justify-content:flex-start">
        <button type="button" class="quiet-button" data-db-action="edit" data-id="${esc(record.id)}">Otwórz kartę</button>
        <button type="button" class="quiet-button" data-db-action="copy" data-id="${esc(record.id)}">Duplikuj</button>
        ${kind==='flours'?`<button type="button" class="text-button" data-db-action="export" data-id="${esc(record.id)}">Eksportuj kartę</button>`:''}
        <button type="button" class="text-button" data-db-action="delete" data-id="${esc(record.id)}">Usuń</button>
      </div>
    </section>`;

    main.innerHTML = `<nav class="crumbs" aria-label="Ścieżka">
      <button type="button" class="crumb" data-db-action="home">Moja kuchnia</button>
      <span aria-hidden="true">›</span><button type="button" class="crumb" data-db-action="hub">Kalkulatory</button>
      <span aria-hidden="true">›</span><span class="crumb current">${esc(config.title)}</span>
    </nav>
    <div class="page-head"><h1 class="heading">${esc(config.title)}</h1>
      <div class="top-actions">
        <button type="button" class="quiet-button" data-db-action="compare">Porównaj</button>
        ${kind==='flours'?'<button type="button" class="quiet-button" data-db-action="import">Importuj kartę JSON</button>':''}
        <button type="button" class="primary-button" data-db-action="add">＋ Dodaj ${esc(config.entry)}</button>
      </div>
    </div>
    <div class="toolbar"><input type="search" class="search" data-db-search aria-label="Szukaj w bazie"
      placeholder="Szukaj w bazie"></div>
    <div data-db-results></div>`;
    const search = main.querySelector('[data-db-search]');
    const results = main.querySelector('[data-db-results]');

    function refresh() {
      if (!results.isConnected) return;
      const all = records();
      const query = fold(search.value.trim());
      const shown = all.filter(record=>!query || fold([
        record.name,...config.info.map(([key])=>record[key])
      ].join(' ')).includes(query)).sort(byName);
      main.querySelector('[data-db-action="compare"]').disabled = all.length<2;
      search.hidden = !all.length;
      results.innerHTML = shown.length ? `<div class="grid">${shown.map(entryMarkup).join('')}</div>` :
        `<div class="empty"><h2>${all.length?'Brak wyników':'Baza jest pusta'}</h2></div>`;
    }

    async function persist(next) {
      return (await ctx.update({...ctx.data(),[kind]:next}))===true;
    }

    function provenance(prefix,value={},label) {
      return `<div class="field-row">
        <label class="field">Źródło <input name="${prefix}-source" type="text" maxlength="160" value="${esc(value.source||'')}"
          aria-label="Źródło: ${esc(label)}"></label>
        <label class="field">Rodzaj danych <select name="${prefix}-type" aria-label="Rodzaj danych: ${esc(label)}">
          <option value="">Wybierz rodzaj</option>
          ${Object.entries(sources).map(([key,title])=>
            `<option value="${key}"${key===value.type?' selected':''}>${title}</option>`).join('')}
        </select></label>
      </div>`;
    }

    function metricMarkup(parameter,record) {
      const {key,label,unit} = parameter;
      const meta = record.parameterMeta?.[key];
      const title = unit ? `${label} (${unit})` : label;
      return `<div class="field">
        <label class="field">${esc(title)} <input name="number-${key}" inputmode="decimal"
          value="${Number.isFinite(record[key])?esc(String(record[key]).replace('.',',')):''}"></label>
        <details${meta?.source||meta?.type?' open':''}>
          <summary aria-label="Źródło i rodzaj danych: ${esc(label)}">Źródło i rodzaj danych</summary>
          ${provenance('meta-'+key,meta,label)}
        </details>
      </div>`;
    }

    function customMarkup(parameter={},index) {
      const prefix = 'custom-'+index;
      return `<fieldset class="field" data-db-custom="${index}">
        <legend>Własny parametr</legend>
        <label class="field">Nazwa <input name="${prefix}-name" maxlength="120" value="${esc(parameter.name||'')}"></label>
        <div class="field-row">
          <label class="field">Wartość <input name="${prefix}-value" maxlength="120" value="${esc(parameter.value||'')}"></label>
          <label class="field">Jednostka <input name="${prefix}-unit" maxlength="40" value="${esc(parameter.unit||'')}"></label>
        </div>
        ${provenance(prefix,parameter,parameter.name||'własny parametr')}
        <div><button type="button" class="text-button" data-db-remove-custom>Usuń parametr</button></div>
      </fieldset>`;
    }

    function trialHistory(record) {
      const matches = (ctx.data()?.trials||[]).filter(trial=>trial.flourIds?.includes(record.id))
        .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
      if (!record.id) return '';
      return `<details class="section-editor">
        <summary>Historia prób (${matches.length})</summary>
        ${matches.length?`<ul>${matches.map(trial=>`<li><button type="button" class="text-button"
          data-db-trial="${esc(trial.id)}">${esc(trial.name)}${trial.date?` · ${esc(trial.date)}`:''}</button></li>`).join('')}</ul>`
          :'<p class="scan-help">Przypisz mąkę do próby w Laboratorium wypieków.</p>'}
      </details>`;
    }

    function editor(record={},duplicate=false) {
      const editing = Boolean(record.id) && !duplicate;
      let nextCustom = record.customParameters?.length || 0;
      const group = name=>config.metrics.filter(item=>item.group===name).map(item=>metricMarkup(item,record)).join('');
      const name = duplicate ? `${record.name.slice(0,151)} (kopia)` : record.name||'';
      showForm(editing ? `Karta: ${name}` : `Dodaj ${config.entry}`,`<form id="edit-form" class="form">
        <label class="field">Nazwa <input name="name" required maxlength="160" value="${esc(name)}"></label>
        <div class="field-row">${config.info.map(([key,label])=>`<label class="field">${esc(label)}
          <input name="${key}" maxlength="160" value="${esc(record[key]||'')}"></label>`).join('')}</div>
        ${group('general')}
        <label class="field">Zdjęcie <input name="photo" type="file" accept="image/*"></label>
        ${acceptedPhoto(record.photo)?`<img class="recipe-photo-preview" src="${esc(record.photo)}" alt="Zdjęcie karty">
          <label><input type="checkbox" name="removePhoto"> Usuń zdjęcie</label>`:''}
        ${Object.entries(groupLabels).filter(([key])=>config.metrics.some(p=>p.group===key)).map(([key,label])=>
          `<details class="section-editor"><summary>${label}</summary><div class="form">${group(key)}</div></details>`).join('')}
        <label class="field">Uwagi <textarea name="notes" rows="4" maxlength="8000">${esc(record.notes||'')}</textarea></label>
        ${kind==='flours'?`<details class="section-editor"${nextCustom?' open':''}><summary>Własne parametry</summary>
          <div class="form" data-db-custom-list>${(record.customParameters||[]).map(customMarkup).join('')}</div>
          <button type="button" class="text-button" data-db-add-custom>＋ Dodaj parametr</button></details>
          ${editing?trialHistory(record):''}`:''}
        <p class="scan-help" data-db-message role="status" hidden></p>
        <div class="form-actions">
          <button type="button" class="quiet-button" data-close>Anuluj</button>
          <button type="submit" class="primary-button">Zapisz kartę</button>
        </div>
      </form>`,async(data,form)=>{
        const submit = form.querySelector('[type=submit]');
        if (submit.disabled) return;
        submit.disabled = true;
        const message = form.querySelector('[data-db-message]');
        message.hidden = true;
        try {
          const raw = Object.fromEntries(data);
          raw.parameterMeta = {};
          for (const {key} of config.metrics) {
            raw[key] = data.get('number-'+key);
            raw.parameterMeta[key] = {source:data.get(`meta-${key}-source`),type:data.get(`meta-${key}-type`)};
          }
          if (kind==='flours') raw.customParameters = [...form.querySelectorAll('[data-db-custom]')].map(field=>{
            const prefix = 'custom-'+field.dataset.dbCustom;
            return Object.fromEntries(['name','value','unit','source','type'].map(key=>[key,data.get(`${prefix}-${key}`)]));
          }).filter(parameter=>Object.values(parameter).some(value=>text(value)));
          const file = form.querySelector('input[type=file]').files[0];
          raw.photo = file ? await ctx.readPhoto(file) : data.has('removePhoto') ? '' : record.photo;
          const saved = {...readCard(kind,raw),id:editing?record.id:ctx.id()};
          if (!form.isConnected) return;
          const current = records();
          if (editing && !current.some(item=>item.id===record.id)) throw new Error('Tę kartę już usunięto.');
          const updated = editing ? current.map(item=>item.id===record.id?saved:item) : [...current,saved];
          if (!await persist(updated)) throw new Error('Nie udało się zapisać karty.');
          if (form.isConnected) closeForm();
          refresh();
          toast('Karta zapisana');
        } catch (error) {
          if (message.isConnected) {
            message.textContent = error.message || 'Nie udało się zapisać karty.';
            message.hidden = false;
          }
        } finally {
          submit.disabled = false;
        }
      });
      const form = document.querySelector('#overlay-root #edit-form');
      form?.addEventListener('click',event=>{
        if (event.target.closest('[data-db-add-custom]')) {
          const list = form.querySelector('[data-db-custom-list]');
          list.insertAdjacentHTML('beforeend',customMarkup({},nextCustom++));
          list.lastElementChild.querySelector('input').focus();
        }
        event.target.closest('[data-db-remove-custom]')?.closest('fieldset')?.remove();
        const trial = event.target.closest('[data-db-trial]');
        if (trial) {
          closeForm();
          ctx.navigate(`calculator-lab:${trial.dataset.dbTrial}`);
        }
      });
    }

    function compareTable(selected) {
      function customKey(parameter) {
        return JSON.stringify([fold(parameter.name),fold(parameter.unit)]);
      }
      const customByCard = selected.map(record=>{
        const values = new Map();
        for (const parameter of record.customParameters||[]) {
          const key = customKey(parameter);
          const value = [parameter.value,parameter.unit].filter(Boolean).join(' ');
          if (value) values.set(key,[...(values.get(key)||[]),value]);
        }
        return values;
      });
      const customParameters = new Map(selected.flatMap(record=>
        (record.customParameters||[]).map(parameter=>[customKey(parameter),parameter.name])));
      function row(label,values) {
        return `<tr><th scope="row">${esc(label)}</th>${values.map(value=>`<td>${esc(value||'—')}</td>`).join('')}</tr>`;
      }
      showForm(`Porównanie · ${config.title}`,`<div class="prep-table-scroll prep-list" tabindex="0" role="region" aria-label="Porównanie kart">
        <table class="custom-table"><thead><tr><th scope="col">Parametr</th>
          ${selected.map(record=>`<th scope="col">${esc(record.name)}</th>`).join('')}</tr></thead><tbody>
          ${config.info.filter(([key])=>selected.some(record=>record[key])).map(([key,label])=>
            row(label,selected.map(record=>record[key]))).join('')}
          ${config.metrics.map(p=>row(p.label,selected.map(record=>printable(record,p,format)))).join('')}
          ${[...customParameters].map(([key,label])=>row(label,customByCard.map(values=>values.get(key)?.join(' · ')))).join('')}
        </tbody></table>
      </div><div class="form-actions"><button type="button" class="quiet-button" data-db-compare-again>Zmień wybór</button>
        <button type="button" class="primary-button" data-close>Zamknij</button></div>`,undefined,'');
      document.querySelector('[data-db-compare-again]')?.addEventListener('click',()=>compare(selected.map(record=>record.id)));
    }

    function compare(previous=[]) {
      const sorted = [...records()].sort(byName);
      if (sorted.length<2) return toast('Dodaj co najmniej dwie karty do porównania.');
      showForm('Wybierz karty do porównania',`<form id="edit-form" class="form">
        <div class="backup-recipe-list" role="group" aria-label="Karty do porównania">
          ${sorted.map(record=>`<label class="backup-recipe backup-recipe-label">
            <input type="checkbox" name="cards" value="${esc(record.id)}"${previous.includes(record.id)?' checked':''}>
            <span><strong>${esc(record.name)}</strong>${record.manufacturer?`<small>${esc(record.manufacturer)}</small>`:''}</span>
          </label>`).join('')}
        </div>
        <p class="scan-help" data-db-message role="status" hidden></p>
        <div class="form-actions">
          <button type="button" class="quiet-button" data-close>Anuluj</button>
          <button type="submit" class="primary-button">Porównaj</button>
        </div>
      </form>`,(data,form)=>{
        const chosen = new Set(data.getAll('cards'));
        const selected = sorted.filter(record=>chosen.has(record.id));
        if (selected.length<2) {
          const message = form.querySelector('[data-db-message]');
          message.textContent = 'Zaznacz co najmniej dwie karty.';
          message.hidden = false;
          return;
        }
        compareTable(selected);
      },'');
    }

    function exportFlour(record) {
      const {id,...card} = record;
      const value = JSON.stringify({format:'moja-kuchnia-flours',version:1,flours:[card]},null,2);
      showForm(`Eksport karty: ${record.name}`,`<div class="form">
        <label class="field">Karta JSON <textarea data-db-json readonly rows="9">${esc(value)}</textarea></label>
        <p class="scan-help" data-db-message role="status" hidden></p>
        <div class="form-actions">
          <button type="button" class="quiet-button" data-close>Zamknij</button>
          <button type="button" class="primary-button" data-db-copy>Skopiuj JSON</button>
        </div>
      </div>`,undefined,'');
      document.querySelector('[data-db-copy]')?.addEventListener('click',async event=>{
        const dialog = event.currentTarget.closest('.dialog');
        const field = dialog.querySelector('[data-db-json]');
        const message = dialog.querySelector('[data-db-message]');
        try {
          await navigator.clipboard.writeText(value);
          message.textContent = 'Skopiowano kartę mąki.';
        } catch {
          field.focus();
          field.select();
          message.textContent = 'Skopiuj zaznaczony tekst ręcznie.';
        }
        message.hidden = false;
      });
    }

    function importFlour() {
      showForm('Import karty mąki',`<form id="edit-form" class="form">
        <label class="field">Wklej kartę JSON <textarea name="json" rows="9" required></textarea></label>
        <p class="scan-help" data-db-message role="status" hidden></p>
        <div class="form-actions">
          <button type="button" class="quiet-button" data-close>Anuluj</button>
          <button type="submit" class="primary-button">Importuj</button>
        </div>
      </form>`,async(data,form)=>{
        const button = form.querySelector('[type=submit]');
        if (button.disabled) return;
        button.disabled = true;
        try {
          const cards = readFlourCards(String(data.get('json'))).map(record=>({...record,id:ctx.id()}));
          if (!await persist([...records(),...cards])) throw new Error('Nie udało się zapisać kart.');
          if (form.isConnected) closeForm();
          refresh();
          toast(cards.length===1?'Zaimportowano kartę':`Zaimportowano karty: ${cards.length}`);
        } catch (error) {
          const message = form.querySelector('[data-db-message]');
          message.textContent = error.message;
          message.hidden = false;
        } finally {
          button.disabled = false;
        }
      },'');
    }

    async function remove(record,button) {
      const trials = kind==='flours' ? (ctx.data()?.trials||[]).filter(trial=>trial.flourIds?.includes(record.id)).length : 0;
      if (!confirm(`Usunąć kartę „${record.name}”?${trials?` Powiązane próby: ${trials}.`:''}`)) return;
      button.disabled = true;
      try {
        if (!await persist(records().filter(item=>item.id!==record.id))) throw new Error();
        refresh();
        toast('Usunięto kartę');
      } catch {
        toast('Nie udało się usunąć karty.');
      } finally {
        button.disabled = false;
      }
    }

    search.addEventListener('input',refresh);
    // Keep the listener with this render so previous database screens leave no handlers.
    main.querySelector('.crumbs').addEventListener('click',event=>{
      const action = event.target.closest('[data-db-action]')?.dataset.dbAction;
      if (action==='hub') ctx.navigate('calculators');
      if (action==='home') ctx.navigate('home');
    });
    main.querySelector('.page-head').addEventListener('click',event=>{
      const action = event.target.closest('[data-db-action]')?.dataset.dbAction;
      if (action==='add') editor();
      if (action==='compare') compare();
      if (action==='import') importFlour();
    });
    results.addEventListener('click',event=>{
      const button = event.target.closest('button[data-db-action]');
      const record = records().find(item=>item.id===button?.dataset.id);
      if (!record) return;
      const {dbAction:action} = button.dataset;
      if (action==='edit') editor(record);
      if (action==='copy') editor(record,true);
      if (action==='export') exportFlour(record);
      if (action==='delete') remove(record,button);
    });
    refresh();
  }

  globalThis.calculatorDatabases = {render,profiles,flourParams,productParams,readFlourCards};
})();
