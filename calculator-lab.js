(() => {
  const PROCESS = [
    {key:'hydration',label:'Hydracja',unit:'%',min:0},
    {key:'doughTemp',label:'Temperatura ciasta',unit:'°C'},
    {key:'kneadingTime',label:'Czas wyrabiania',unit:'min',min:0},
    {key:'fermentationTime',label:'Czas fermentacji',unit:'min',min:0},
    {key:'fermentationTemp',label:'Temperatura fermentacji',unit:'°C'},
    {key:'bakingTemp',label:'Temperatura pieczenia',unit:'°C'},
    {key:'bakingTime',label:'Czas pieczenia',unit:'min',min:0},
    {key:'growth',label:'Wzrost objętości',unit:'%',min:-100}
  ];
  const RATINGS = [
    ['taste','Smak'],['airiness','Napowietrzenie'],['moisture','Wilgotność'],
    ['crumb','Miękisz'],['crust','Skórka']
  ];
  const PHOTO_LABELS = ['Zdjęcie wypieku','Zdjęcie miękiszu'];
  const styles = `<style>
    .lab-grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:14px}
    .lab-card,.lab-compare {background:var(--card);border:1px solid var(--line);border-radius:16px;padding:15px;min-width:0}
    .lab-card h2 {margin:0 0 6px;font-size:1.2rem;overflow-wrap:anywhere}
    .lab-card p,.lab-rank p {margin:6px 0}
    .lab-card summary,.lab-compare summary {cursor:pointer;font-weight:700;color:var(--green)}
    .lab-card-actions {display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .lab-card label,.lab-flour-options label {display:flex;align-items:center;gap:8px;min-height:36px}
    .lab-card label input,.lab-flour-options label input {width:18px;height:18px;margin:0;flex:none}
    .lab-results {display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:5px 12px;font-size:.94rem}
    .lab-results dt {color:var(--muted)}
    .lab-results dd {margin:0;overflow-wrap:anywhere}
    .lab-notes {white-space:pre-wrap;overflow-wrap:anywhere}
    .lab-photo-grid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:10px 0}
    .lab-photo-grid figure {margin:0}
    .lab-photo-grid img,.lab-form-photo {display:block;width:100%;max-height:210px;object-fit:contain;border-radius:8px}
    .lab-photo-grid figcaption {color:var(--muted);font-size:.86rem}
    .lab-compare {margin-top:16px}
    .lab-table-scroll {overflow:auto}
    .lab-table {width:100%;border-collapse:collapse;font-size:.9rem}
    .lab-table th,.lab-table td {padding:8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;min-width:105px;overflow-wrap:anywhere}
    .lab-table th[scope="row"] {color:var(--muted);font-weight:550}
    .lab-rank {list-style:none;padding:0;display:grid;gap:10px}
    .lab-rank li {min-width:0;overflow-wrap:anywhere}
    .lab-rank meter {display:block;width:100%;height:14px;accent-color:var(--green)}
    .lab-fields {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,143px),1fr));gap:10px}
    .lab-fieldset {border:1px solid var(--line);border-radius:10px;min-width:0}
    .lab-fieldset legend {font-weight:700}
    .lab-flour-options {max-height:220px;overflow:auto}
    .lab-flour-options input[type="checkbox"],.lab-photo-remove input[type="checkbox"] {width:18px}
  </style>`;

  const blank = '—';
  let selectedIds = new Set();
  let selectedByUser = false;

  function label(name,value) {
    return {name,value};
  }

  function flourName(flour) {
    return [flour.name,flour.manufacturer].filter(Boolean).join(' · ');
  }

  function references(ctx) {
    return {
      recipes:new Map(globalThis.cookbookStorage.recipeEntries(ctx.cookbook()).map(entry=>[entry.recipe.id,entry])),
      flours:new Map((ctx.data().flours || []).map(flour=>[flour.id,flour]))
    };
  }

  function recipeName(entry) {
    return [entry.recipe.name,entry.category.name,entry.book.name].join(' · ');
  }

  function flourNames(trial,refs) {
    return (trial.flourIds || []).map(id=>
      refs.flours.has(id) ? flourName(refs.flours.get(id)) : 'Mąka niedostępna');
  }

  function individualScore(trial,key) {
    const value = trial.ratings?.[key];
    return Number.isInteger(value) && value>=1 && value<=5 ? value : null;
  }

  function quality(trial) {
    const scores = RATINGS.map(([key])=>individualScore(trial,key)).filter(value=>value!==null);
    return scores.length ? {count:scores.length,mean:scores.reduce((a,b)=>a+b,0)/scores.length} : null;
  }

  function displayDate(value) {
    if (!value) return null;
    const date = new Date(value+'T12:00:00Z');
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('pl-PL',{timeZone:'UTC'});
  }

  function processRows(ctx) {
    return [
      ...PROCESS.map(spec=>label(spec.label,trial=>
        Number.isFinite(trial[spec.key]) ? `${ctx.formatNumber(trial[spec.key])} ${spec.unit}` : null)),
      label('Metoda wyrabiania',trial=>trial.kneadingMethod),
      label('Para podczas pieczenia',trial=>trial.steam===true?'Tak':trial.steam===false?'Nie':null),
      ...RATINGS.map(([key,name])=>label(name,trial=>{
        const score=individualScore(trial,key);
        return score===null ? null : `${score}/5`;
      }))
    ];
  }

  function trialPhotos(trial,esc) {
    const photos = PHOTO_LABELS.map((photoLabel,index)=>{
      const photo = trial.photos?.[index];
      return photo ? `<figure><img src="${esc(photo)}" alt="${esc(photoLabel)}" loading="lazy"
        decoding="async"><figcaption>${photoLabel}</figcaption></figure>` : '';
    }).join('');
    return photos ? `<div class="lab-photo-grid">${photos}</div>` : '';
  }

  function detailCard(trial,ctx,refs) {
    const esc = ctx.esc;
    const recipe = refs.recipes.get(trial.recipeId);
    const flours = flourNames(trial,refs);
    const rows = processRows(ctx).map(({name,value})=>{
      const result = value(trial);
      return result==null ? '' : `<dt>${esc(name)}</dt><dd>${esc(result)}</dd>`;
    }).join('');
    return `<article class="lab-card" id="calculator-trial-${esc(trial.id)}" tabindex="-1">
      <h2>${esc(trial.name)}</h2>
      ${trial.date?`<p class="scan-help"><time datetime="${esc(trial.date)}">${esc(displayDate(trial.date))}</time></p>`:''}
      ${recipe?`<p><button type="button" class="text-button"
        data-route="recipe:${esc(recipe.book.id)}:${esc(recipe.category.id)}:${esc(recipe.recipe.id)}">${esc(recipeName(recipe))}</button></p>`
        :trial.recipeId?'<p class="scan-help">Powiązany przepis niedostępny.</p>':''}
      ${flours.length?`<p class="scan-help">Mąki: ${flours.map(esc).join(', ')}</p>`:''}
      ${trialPhotos(trial,esc)}
      ${rows || trial.notes ? `<details><summary>Parametry i oceny</summary>
        ${rows?`<dl class="lab-results">${rows}</dl>`:''}
        ${trial.notes?`<p class="lab-notes">${esc(trial.notes)}</p>`:''}
      </details>`:''}
      <div class="lab-card-actions">
        <label><input type="checkbox" data-lab-compare value="${esc(trial.id)}"
          aria-label="Porównaj próbę ${esc(trial.name)}" ${selectedIds.has(trial.id)?'checked':''}> Porównaj</label>
        <button type="button" class="quiet-button" data-lab-edit="${esc(trial.id)}">Edytuj</button>
      </div>
    </article>`;
  }

  function comparison(ctx,trials,refs) {
    if (!trials.length) return '<p class="scan-help">Zaznacz próby do porównania.</p>';
    const esc = ctx.esc;
    const entries = [
      label('Data',trial=>displayDate(trial.date)),
      label('Przepis',trial=>refs.recipes.has(trial.recipeId) ? recipeName(refs.recipes.get(trial.recipeId))
        : trial.recipeId ? 'Przepis niedostępny' : null),
      label('Mąki',trial=>flourNames(trial,refs).join(', ')),
      ...processRows(ctx),
      label('Uwagi',trial=>trial.notes)
    ];
    const chart = trials.map(trial=>{
      const score = quality(trial);
      if (!score) return `<li><strong>${esc(trial.name)}</strong> · Brak ocen</li>`;
      const description = `${ctx.formatNumber(score.mean)}/5 · ${score.count}/5 ocen`;
      return `<li><strong>${esc(trial.name)}</strong> · ${esc(description)}
        <meter min="0" max="5" value="${score.mean}" aria-label="Średnia próby ${esc(trial.name)}"
          aria-valuetext="${esc(description)}">${esc(description)}</meter></li>`;
    }).join('');
    return `<h3>Średnie z zapisanych ocen</h3><ul class="lab-rank">${chart}</ul>
      <div class="lab-table-scroll" role="region" aria-label="Tabela porównania prób" tabindex="0">
        <table class="lab-table"><thead><tr><th scope="col">Parametr</th>
          ${trials.map(trial=>`<th scope="col">${esc(trial.name)}</th>`).join('')}</tr></thead>
          <tbody>${entries.map(({name,value})=>`<tr><th scope="row">${esc(name)}</th>
            ${trials.map(trial=>`<td class="lab-notes">${esc(value(trial)||blank)}</td>`).join('')}</tr>`).join('')}
          </tbody></table>
      </div>`;
  }

  function observations(ctx,trials) {
    const ranked = trials.map(trial=>({trial,score:quality(trial)})).filter(item=>item.score)
      .sort((a,b)=>b.score.mean-a.score.mean || b.score.count-a.score.count);
    if (!ranked.length) return '';
    const esc = ctx.esc;
    return `<section class="lab-compare">
      <h2>Najwyżej ocenione próby</h2>
      <ul class="lab-rank">${ranked.slice(0,3).map(({trial,score})=>`<li>
        <strong>${esc(trial.name)}</strong> · ${esc(ctx.formatNumber(score.mean))}/5 · ${score.count}/5 ocen</li>`).join('')}</ul>
      <p class="scan-help">Średnie pochodzą z Twoich ocen. Próby mogą różnić się liczbą ocen i warunkami wypieku.</p>
    </section>`;
  }

  function localDate() {
    const now = new Date();
    return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  }

  function decimal(value,spec) {
    const raw = String(value||'').trim();
    if (!raw) return null;
    const number = Number(raw.replace(',','.'));
    if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/u.test(raw) || !Number.isFinite(number) ||
        (spec.min!==undefined && number<spec.min)) {
      throw new Error(`${spec.label}: podaj poprawną liczbę${spec.min!==undefined?` (minimum ${spec.min})`:''}.`);
    }
    return number;
  }

  function editTrial(ctx,existing,seed={}) {
    const refs = references(ctx);
    const trial = existing || seed;
    const esc = ctx.esc;
    const processFields = PROCESS.map(({key,label,unit})=>`<div class="field"><label for="lab-${key}">${label} (${unit})</label>
      <input id="lab-${key}" name="${key}" inputmode="decimal" value="${esc(trial[key]??'')}"></div>`).join('');
    const recipeOptions = [...refs.recipes].map(([id,entry])=>`<option value="${esc(id)}"
      ${trial.recipeId===id?'selected':''}>${esc(recipeName(entry))}</option>`).join('');
    const staleRecipe = trial.recipeId && !refs.recipes.has(trial.recipeId);
    const chosenFlours = new Set(trial.flourIds || []);
    const flourIds = new Set([...refs.flours.keys(),...chosenFlours]);
    const flourOptions = [...flourIds].map(id=>`<label><input type="checkbox" name="flourIds" value="${esc(id)}"
      ${chosenFlours.has(id)?'checked':''}> ${esc(refs.flours.has(id)?flourName(refs.flours.get(id)):'Mąka niedostępna')}</label>`).join('');
    const ratingFields = RATINGS.map(([key,name])=>`<div class="field"><label for="lab-${key}">${name}</label>
      <select id="lab-${key}" name="${key}"><option value="">Brak oceny</option>${[1,2,3,4,5].map(value=>
        `<option value="${value}" ${individualScore(trial,key)===value?'selected':''}>${value}/5</option>`).join('')}</select>
    </div>`).join('');
    const photoFields = PHOTO_LABELS.map((photoLabel,index)=>`<div class="field">
      <label for="lab-photo-${index}">${photoLabel}</label><input type="file" id="lab-photo-${index}" name="photo${index}" accept="image/*">
      ${trial.photos?.[index]?`<img class="lab-form-photo" src="${esc(trial.photos[index])}" alt="${photoLabel}">
        <label class="lab-photo-remove"><input type="checkbox" name="removePhoto${index}"> Usuń zapisane zdjęcie</label>`:''}
    </div>`).join('');
    ctx.showForm(existing?'Edytuj próbę':'Dodaj próbę',`<form id="edit-form" class="form">
      <div class="lab-fields">
        <div class="field"><label for="lab-name">Nazwa próby</label><input id="lab-name" name="name" required
          maxlength="100" value="${esc(trial.name||'')}"></div>
        <div class="field"><label for="lab-date">Data</label><input id="lab-date" name="date" type="date" required
          value="${esc(trial.date||localDate())}"></div>
      </div>
      <div class="field"><label for="lab-recipe">Powiązany przepis</label>
        <select id="lab-recipe" name="recipeId"><option value="">Bez powiązania</option>
          ${staleRecipe?`<option value="${esc(trial.recipeId)}" selected>Przepis niedostępny</option>`:''}
          ${recipeOptions}</select></div>
      <fieldset class="lab-fieldset"><legend>Mąki</legend>
        ${flourOptions?`<div class="lab-flour-options">${flourOptions}</div>`
          :'<p class="scan-help">Brak zapisanych mąk. Możesz dodać je w bazie mąk.</p>'}
      </fieldset>
      <fieldset class="lab-fieldset"><legend>Parametry próby</legend><div class="lab-fields">
        ${processFields}
        <div class="field"><label for="lab-kneading-method">Metoda wyrabiania</label>
          <input id="lab-kneading-method" name="kneadingMethod" maxlength="120" value="${esc(trial.kneadingMethod||'')}"></div>
        <div class="field"><label for="lab-steam">Para podczas pieczenia</label><select id="lab-steam" name="steam">
          <option value="">Brak informacji</option><option value="yes" ${trial.steam===true?'selected':''}>Tak</option>
          <option value="no" ${trial.steam===false?'selected':''}>Nie</option></select></div>
      </div></fieldset>
      <fieldset class="lab-fieldset"><legend>Oceny</legend><div class="lab-fields">${ratingFields}</div></fieldset>
      <div class="lab-fields">${photoFields}</div>
      <div class="field"><label for="lab-notes">Uwagi</label><textarea id="lab-notes" name="notes" rows="3"
        maxlength="4000">${esc(trial.notes||'')}</textarea></div>
      <p class="scan-help" id="lab-form-status" role="status" hidden></p>
      <div class="form-actions">
        ${existing?'<button type="button" class="danger-button" id="lab-delete">Usuń próbę</button>':''}
        <button type="button" class="quiet-button" data-close>Anuluj</button>
        <button type="submit" class="primary-button">Zapisz próbę</button>
      </div>
    </form>`,async(data,form)=>{
      const submit = form.querySelector('[type=submit]');
      if (submit.disabled) return;
      const name = String(data.get('name')||'').trim();
      const date = String(data.get('date')||'');
      const status = form.querySelector('#lab-form-status');
      function report(message) {
        status.textContent = message;
        status.hidden = !message;
      }
      if (!name || !/^\d{4}-\d{2}-\d{2}$/u.test(date) || Number.isNaN(new Date(date).getTime())) {
        report('Podaj nazwę próby i poprawną datę.');
        return;
      }
      submit.disabled = true;
      report('');
      try {
        const process = Object.fromEntries(PROCESS.map(spec=>[spec.key,decimal(data.get(spec.key),spec)]));
        const ratings = Object.fromEntries(RATINGS.map(([key])=>[key,individualScore({ratings:{[key]:Number(data.get(key))}},key)]));
        const photos = [trial.photos?.[0]||null,trial.photos?.[1]||null];
        for (const [index,photoLabel] of PHOTO_LABELS.entries()) {
          const file = data.get(`photo${index}`);
          if (file instanceof File && file.size) {
            try {
              photos[index] = await ctx.readPhoto(file);
              if (!photos[index]) throw new Error();
            } catch {
              throw new Error(`Nie udało się wczytać zdjęcia. Pole: ${photoLabel}.`);
            }
          } else if (data.has(`removePhoto${index}`)) {
            photos[index] = null;
          }
        }
        if (!form.isConnected) return;
        const steam = data.get('steam');
        const record = {
          id:existing?.id || ctx.id(),name,date,...process,ratings,photos,
          recipeId:String(data.get('recipeId')||'')||null,
          flourIds:[...new Set(data.getAll('flourIds').map(String))],
          kneadingMethod:String(data.get('kneadingMethod')||'').trim()||null,
          steam:steam==='yes'?true:steam==='no'?false:null,
          notes:String(data.get('notes')||'').trim()||null
        };
        const current = ctx.data();
        const trials = current.trials || [];
        if (existing && !trials.some(item=>item.id===existing.id)) throw new Error('Tej próby już nie ma.');
        const next = existing ? trials.map(item=>item.id===existing.id?record:item) : [record,...trials];
        if (!await ctx.update({...current,trials:next})) return;
        if (!form.isConnected) return;
        ctx.closeForm();
        render(ctx,record.id);
        ctx.toast('Próba zapisana.');
      } catch (error) {
        if (form.isConnected) report(error.message || 'Nie udało się zapisać próby.');
      } finally {
        submit.disabled = false;
      }
    });
    if (existing) {
      const button = document.querySelector('#lab-delete');
      button.addEventListener('click',async()=>{
        const form = button.closest('form');
        const submit = form.querySelector('[type=submit]');
        if (submit.disabled || !window.confirm(`Usunąć próbę „${existing.name}”?`)) return;
        button.disabled = submit.disabled = true;
        const current = ctx.data();
        try {
          if (!await ctx.update({...current,trials:(current.trials || []).filter(item=>item.id!==existing.id)})) return;
          if (!form.isConnected) return;
          ctx.closeForm();
          render(ctx);
          ctx.toast('Próba usunięta.');
        } catch {
          ctx.toast('Nie udało się usunąć próby.');
        } finally {
          button.disabled = submit.disabled = false;
        }
      });
    }
  }

  function render(ctx,seed) {
    const refs = references(ctx);
    const trials = [...(ctx.data().trials || [])].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    const byId = new Map(trials.map(trial=>[trial.id,trial]));
    selectedIds = selectedByUser
      ? new Set([...selectedIds].filter(id=>byId.has(id)))
      : new Set(trials.slice(0,2).map(trial=>trial.id));
    ctx.main.innerHTML = `${styles}
      <nav class="crumbs" aria-label="Ścieżka"><button type="button" class="crumb" data-route="home">Moja kuchnia</button>
        <span aria-hidden="true">›</span><button type="button" class="crumb" data-route="calculators">Kalkulatory</button></nav>
      <header class="page-head"><div><h1 class="heading">Laboratorium wypieków</h1>
        <p class="subheading">Zapisuj próby i porównuj ich wyniki.</p></div>
        <div class="top-actions"><button type="button" class="quiet-button" data-route="calculator-flours">Baza mąk</button>
          <button type="button" class="primary-button" id="lab-new">＋ Dodaj próbę</button></div>
      </header>
      ${trials.length ? `<div class="lab-grid">${trials.map(trial=>detailCard(trial,ctx,refs)).join('')}</div>
        <details class="lab-compare" open><summary>Porównanie prób</summary><div id="lab-comparison"></div></details>
        ${observations(ctx,trials)}` : `<div class="empty"><h2>Brak zapisanych prób</h2>
          <p>Dodaj pierwszy wypiek i zapisz jego parametry oraz oceny.</p></div>`}`;
    function refreshComparison() {
      const comparisonRegion = ctx.main.querySelector('#lab-comparison');
      if (comparisonRegion) comparisonRegion.innerHTML = comparison(ctx,trials.filter(trial=>selectedIds.has(trial.id)),refs);
    }
    refreshComparison();
    ctx.main.querySelector('#lab-new').addEventListener('click',()=>editTrial(ctx));
    ctx.main.querySelectorAll('[data-lab-edit]').forEach(button=>button.addEventListener('click',()=>
      editTrial(ctx,byId.get(button.dataset.labEdit))));
    ctx.main.querySelectorAll('[data-lab-compare]').forEach(box=>box.addEventListener('change',()=>{
      selectedByUser = true;
      if (box.checked) selectedIds.add(box.value); else selectedIds.delete(box.value);
      refreshComparison();
    }));
    if (typeof seed==='string') {
      const card = document.getElementById('calculator-trial-'+seed);
      card?.focus({preventScroll:true});
      card?.scrollIntoView({block:'nearest'});
    } else if (seed) {
      editTrial(ctx,null,seed);
    }
  }

  globalThis.calculatorLab = {render};
})();
