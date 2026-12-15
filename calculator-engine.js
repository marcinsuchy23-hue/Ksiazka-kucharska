(() => {
  'use strict';

  const blockedNames = new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
  const listTypes = new Set(['ingredients','flours']);
  const fieldTypes = new Set(['number','text','select','boolean','range','date','time','datetime',...listTypes]);
  const columnTypes = new Set(['number','text','select','boolean','range','date','time','datetime','flour','product']);
  const fieldKeys = ['id','label','type','default','unit','min','max','step','required','formula','visibleWhen','help','hidden','options','columns'];
  const unitGroups = {
    mass:{mg:.001,g:1,dag:10,dkg:10,kg:1000,oz:28.349523125,lb:453.59237},
    volume:{ml:1,cl:10,dl:100,l:1000},
    duration:{s:1,min:60,h:3600,d:86400},
    length:{mm:.001,cm:.01,m:1,in:.0254},
    temperature:{'°C':1,'°F':1,K:1}
  };
  const displayUnits = new Set([
    ...Object.values(unitGroups).flatMap(Object.keys),
    '%','p.p.','szt.','szt','porcje','porcja','x','×','zł','PLN','zł/kg','zł/l','zł/szt.','zł/porcję',
    'g/ml','kg/l','g/l','l/kg','ml/g','g/kg','g/100 g','ml/100 g','ppm','kcal','kcal/100 g',
    'cm²','cm³','m²','m³','mm²','godz.','dni','minuty','sekundy','°','pH','°Bx','°C/h',
    'Bloom','pkt/kg','os.','kW','kWh'
  ]);
  const signatures = {
    if:[3,3],coalesce:[1,20],sum:[2,2],weighted:[3,3],len:[1,1],
    min:[1,20],max:[1,20],abs:[1,1],round:[1,2],floor:[1,1],ceil:[1,1],sqrt:[1,1],pow:[2,2],
    convert:[3,4],addHours:[2,2],hoursBetween:[2,2]
  };
  const precedence = {'||':1,'&&':2,'==':3,'!=':3,'===':3,'!==':3,'<':4,'<=':4,'>':4,'>=':4,
    '+':5,'-':5,'*':6,'/':6,'%':6,'**':7};

  const isNumber = value=>typeof value==='number' && Number.isFinite(value);
  const own = (value,key)=>value!==null && typeof value==='object' ? Object.getOwnPropertyDescriptor(value,key)?.value : undefined;
  const fail = message=>{throw new Error(message);};

  function record(value,allowed,label) {
    if (!value || typeof value!=='object' || Array.isArray(value) || Object.prototype.toString.call(value)!=='[object Object]') {
      fail(`${label} musi być obiektem.`);
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype!==null && (Object.getPrototypeOf(prototype)!==null || !Object.hasOwn(prototype,'hasOwnProperty'))) {
      fail(`${label} musi być zwykłym obiektem danych.`);
    }
    for (const [key,descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
      if (blockedNames.has(key) || !allowed.includes(key) || !Object.hasOwn(descriptor,'value')) {
        fail(`${label} zawiera niedozwolone pole „${key.slice(0,60)}”.`);
      }
    }
  }

  function text(value,label,max,{optional=false,empty=false}={}) {
    if (value===undefined && optional) return;
    if (typeof value!=='string' || value.length>max || (!empty && !value.trim())) {
      fail(`${label}: podaj tekst o długości do ${max} znaków.`);
    }
  }

  function list(value,label,max,min=0) {
    if (!Array.isArray(value) || value.length<min || value.length>max) {
      fail(`${label}: oczekiwano listy zawierającej od ${min} do ${max} pozycji.`);
    }
    return value;
  }

  function identifier(value,label) {
    if (typeof value!=='string' || !/^[A-Za-z_][A-Za-z0-9_]{0,59}$/u.test(value) ||
        blockedNames.has(value) || ['null','true','false'].includes(value)) {
      fail(`${label}: identyfikator może zawierać litery A–Z, cyfry i podkreślenie. Zacznij od litery lub podkreślenia.`);
    }
  }

  function flag(value,label) {
    if (value!==undefined && typeof value!=='boolean') fail(`${label} musi mieć wartość true lub false.`);
  }

  function unit(value,label) {
    if (value!==undefined && value!=='' && !displayUnits.has(value)) fail(`${label}: nieobsługiwana jednostka.`);
  }

  function precision(value,label) {
    if (value!==undefined && (!Number.isInteger(value) || value<0 || value>10)) fail(`${label}: precyzja musi wynosić od 0 do 10.`);
  }

  function tokens(source) {
    const pattern = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|("(?:[^"\\\r\n]|\\.)*"|'(?:[^'\\\r\n]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|(===|!==|==|!=|<=|>=|&&|\|\||\*\*|[()+*/%,!<>-]))/y;
    const result = [];
    while (pattern.lastIndex<source.length) {
      const match = pattern.exec(source);
      if (!match) fail('Niedozwolony znak w formule.');
      const [,number,string,name,operator] = match;
      if (number) {
        const value = Number(number);
        if (!isNumber(value)) fail('Liczba w formule jest za duża.');
        result.push({kind:'literal',value});
      } else if (string) {
        const value = string.slice(1,-1).replace(/\\(.)/gu,(_,escaped)=>{
          const simple = {n:'\n',r:'\r',t:'\t',"'":"'",'"':'"', '\\':'\\'};
          if (!Object.hasOwn(simple,escaped)) fail('Nieobsługiwana sekwencja w napisie formuły.');
          return simple[escaped];
        });
        result.push({kind:'literal',value});
      } else if (name==='null' || name==='true' || name==='false') {
        result.push({kind:'literal',value:name==='null' ? null : name==='true'});
      } else if (name) result.push({kind:'name',name});
      else result.push({kind:operator});
      if (result.length>256) fail('Formuła zawiera zbyt wiele elementów.');
    }
    return result;
  }

  function expression(source) {
    const input = tokens(source.trim());
    let cursor = 0;
    function consume(kind) {
      if (input[cursor]?.kind!==kind) fail(`Oczekiwano „${kind}” w formule.`);
      return input[cursor++];
    }
    function atom() {
      const token = input[cursor++];
      if (!token) fail('Niekompletna formuła.');
      if (token.kind==='literal') return token;
      if (token.kind==='(') {
        const content = parse(1);
        consume(')');
        return content;
      }
      if (['!','-','+'].includes(token.kind)) return {kind:'unary',operator:token.kind,value:parse(7)};
      if (token.kind==='name') {
        if (input[cursor]?.kind!=='(') return token;
        cursor++;
        const args = [];
        if (input[cursor]?.kind!==')') {
          args.push(parse(1));
          while (input[cursor]?.kind===',') {
            cursor++;
            args.push(parse(1));
          }
        }
        consume(')');
        return {kind:'call',name:token.name,args};
      }
      fail('Nieoczekiwany element w formule.');
    }
    function parse(minimum) {
      let left = atom();
      while (true) {
        const operator = input[cursor]?.kind;
        const priority = own(precedence,operator);
        if (!priority || priority<minimum) break;
        cursor++;
        const right = parse(priority+(operator==='**' ? 0 : 1));
        left = {kind:'binary',operator,left,right};
      }
      return left;
    }
    const tree = parse(1);
    if (cursor!==input.length) fail('Nieoczekiwana końcówka formuły.');
    return tree;
  }

  function dateValue(value) {
    if (typeof value!=='string') return null;
    const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?::(\d{2}))?)?$/u.exec(value);
    if (!match) return null;
    const iso = `${match[1]}T${match[2]||'00:00'}:${match[3]||'00'}`;
    const time = Date.parse(iso+'Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0,19)===iso ? time : null;
  }

  function parseNumber(value) {
    if (isNumber(value)) return value;
    if (typeof value!=='string') return null;
    const normalized = value.trim().replace(/(?<=\d)[ \u00a0\u202f](?=\d{3}(?:[ \u00a0\u202f.,]|$))/gu,'').replace(',','.');
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(normalized)) return null;
    const number = Number(normalized);
    return isNumber(number) ? number : null;
  }

  function simpleValue(value,field) {
    if (value===undefined || value===null) return null;
    switch (field.type) {
      case 'number':
      case 'range': {
        const number = parseNumber(value);
        const slider = field.type==='range';
        const minimum = field.min ?? (slider?0:-Infinity);
        const maximum = field.max ?? (slider?100:Infinity);
        if (number===null || number<minimum || number>maximum) return null;
        const step = field.step ?? (slider?1:'any');
        if (step==='any') return number;
        const steps = (number-(field.min??0))/step;
        const tolerance = Math.min(0.0001,Math.max(1e-9,Math.abs(steps)*Number.EPSILON*4));
        return Math.abs(steps-Math.round(steps))<=tolerance ? number : null;
      }
      case 'select':
      case 'flour':
      case 'product':
        return field.options ? field.options.find(choice=>choice.value===value ||
          (typeof value==='string' && String(choice.value)===value))?.value ?? null
          : typeof value==='string' && value.length<=1000 ? value : null;
      case 'boolean':
        if (typeof value==='boolean') return value;
        if (value==='true' || value==='1') return true;
        if (value==='false' || value==='0') return false;
        return null;
      case 'date':
        return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) && dateValue(value)!==null ? value : null;
      case 'datetime':
        return typeof value==='string' && value.includes('T') && dateValue(value)!==null ? value : null;
      case 'time':
        return typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/u.test(value) ? value : null;
      default:
        return typeof value==='string' && value.length<=1000 ? value : null;
    }
  }

  const empty = value=>value===undefined || value===null || (typeof value==='string' && !value.trim()) ||
    (Array.isArray(value) && !value.length);

  function metadata(field,label,isColumn=false) {
    record(field,isColumn ? [...fieldKeys.filter(key=>key!=='columns'),'fromProfile'] : fieldKeys,label);
    identifier(field.id,`${label}, id`);
    text(field.label,`${label}, etykieta`,100);
    if (!(isColumn ? columnTypes : fieldTypes).has(field.type)) fail(`${label}: nieobsługiwany typ pola.`);
    text(field.help,`${label}, pomoc`,400,{optional:true,empty:true});
    text(field.fromProfile,`${label}, nazwa właściwości profilu`,60,{optional:true});
    flag(field.required,`${label}, wymagane`);
    flag(field.hidden,`${label}, ukryte`);
    unit(field.unit,label);
    const numeric = field.type==='number' || field.type==='range';
    for (const bound of ['min','max','step']) {
      const value = field[bound];
      if (value!==undefined && (!numeric ||
          (bound==='step' ? value!=='any' && (!isNumber(value) || value<=0) : !isNumber(value)))) {
        fail(`${label}: nieprawidłowa wartość „${bound}”.`);
      }
    }
    if (field.min!==undefined && field.max!==undefined && field.min>field.max) fail(`${label}: minimum przekracza maksimum.`);
    if (field.type==='range' && (field.min??0)>(field.max??100)) fail(`${label}: minimum suwaka przekracza maksimum.`);
    if (field.options!==undefined && !['select','flour','product'].includes(field.type)) fail(`${label}: opcje pasują tylko do pola wyboru.`);
    if (field.type==='select' || field.options!==undefined) {
      const values = new Set();
      for (const option of list(field.options,`${label}, opcje`,100,1)) {
        record(option,['value','label'],`${label}, opcja`);
        text(option.label,`${label}, nazwa opcji`,100);
        if (!isNumber(option.value) && typeof option.value!=='boolean') text(option.value,`${label}, wartość opcji`,100);
        const key = String(option.value);
        if (values.has(key)) fail(`${label}: powtórzona wartość opcji „${key}”.`);
        values.add(key);
      }
    }
    if (listTypes.has(field.type)) {
      if (field.formula!==undefined) fail(`${label}: lista korzysta z danych wejściowych. Formuły można nadać jej kolumnom.`);
      const columns = list(field.columns,`${label}, kolumny`,20,1);
      columns.forEach((column,index)=>metadata(column,`${label}, kolumna ${index+1}`,true));
      uniqueIds(columns,`${label}, kolumny`);
      if (field.default!==undefined && field.default!==null) {
        for (const row of list(field.default,`${label}, wiersze`,200)) {
          record(row,columns.map(column=>column.id),`${label}, wiersz`);
          columns.forEach(column=>{
            const value = own(row,column.id);
            if (value!==undefined && value!==null && simpleValue(value,column)===null) {
              fail(`${label}: nieprawidłowa wartość domyślna w kolumnie „${column.label}”.`);
            }
          });
        }
      }
    } else {
      if (field.columns!==undefined) fail(`${label}: kolumny są dostępne w polach listowych.`);
      if (field.default!==undefined && field.default!==null && simpleValue(field.default,field)===null) {
        fail(`${label}: nieprawidłowa wartość domyślna.`);
      }
    }
  }

  function uniqueIds(items,label) {
    const ids = new Set();
    for (const item of items) {
      if (ids.has(item.id)) fail(`${label}: powtórzony identyfikator „${item.id}”.`);
      ids.add(item.id);
    }
  }

  function calculationOrder(entries,label) {
    const order = [], active = new Set(), done = new Set();
    function visit(id) {
      if (active.has(id)) fail(`${label}: zależność cykliczna przy „${id}”.`);
      if (done.has(id)) return;
      active.add(id);
      for (const dep of entries.get(id).dependencies) visit(dep);
      active.delete(id);
      done.add(id);
      order.push(id);
    }
    for (const id of entries.keys()) visit(id);
    return order;
  }

  function prepare(config) {
    record(config,['version','id','name','description','icon','category','fields','results','tables','warnings','sources'],'Kalkulator');
    if (config.version!==1) fail('Kalkulator wymaga wersji 1.');
    if (typeof config.id!=='string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,59}$/u.test(config.id) || blockedNames.has(config.id)) {
      fail('Kalkulator ma nieprawidłowy identyfikator.');
    }
    text(config.name,'Nazwa kalkulatora',100);
    text(config.category,'Kategoria kalkulatora',70);
    text(config.description,'Opis kalkulatora',500,{optional:true,empty:true});
    text(config.icon,'Ikona kalkulatora',30,{optional:true,empty:true});
    const fields = list(config.fields,'Pola kalkulatora',60);
    const results = list(config.results,'Wyniki kalkulatora',40);
    const tables = list(config.tables===undefined ? [] : config.tables,'Tabele kalkulatora',12);
    const warnings = list(config.warnings===undefined ? [] : config.warnings,'Komunikaty kalkulatora',40);
    const sources = list(config.sources===undefined ? [] : config.sources,'Źródła kalkulatora',20);
    fields.forEach((field,index)=>metadata(field,`Pole ${index+1}`));
    results.forEach((result,index)=>{
      const label = `Wynik ${index+1}`;
      record(result,['id','label','formula','unit','precision','estimated','help'],label);
      identifier(result.id,`${label}, id`);
      text(result.label,`${label}, etykieta`,100);
      text(result.formula,`${label}, formuła`,800);
      text(result.help,`${label}, pomoc`,400,{optional:true,empty:true});
      flag(result.estimated,`${label}, szacunkowy`);
      precision(result.precision,label);
      unit(result.unit,label);
    });
    uniqueIds([...fields,...results],'Kalkulator');
    const fieldMap = new Map(fields.map(field=>[field.id,field]));
    const globals = new Map([...fields,...results].map(spec=>[spec.id,{spec,dependencies:new Set()}]));

    function compile(source,label,locals=new Map()) {
      if (source===undefined) return null;
      text(source,`${label}, formuła`,800);
      try {
        const tree = expression(source);
        const globalDependencies = new Set(), rowDependencies = new Set();
        function inspect(node) {
          if (node.kind==='name') {
            if (locals.has(node.name)) rowDependencies.add(node.name);
            else if (globals.has(node.name)) globalDependencies.add(node.name);
            else fail(`Nieznana zmienna „${node.name}”.`);
          } else if (node.kind==='unary') inspect(node.value);
          else if (node.kind==='binary') {
            inspect(node.left);
            inspect(node.right);
          } else if (node.kind==='call') {
            const {name,args} = node;
            const signature = own(signatures,name);
            if (!signature) fail(`Niedozwolona funkcja „${name}”.`);
            if (args.length<signature[0] || args.length>signature[1]) fail(`Nieprawidłowa liczba argumentów funkcji „${name}”.`);
            if (name==='sum' || name==='weighted') {
              const sourceList = args[0].kind==='name' && !locals.has(args[0].name) && fieldMap.get(args[0].name);
              if (!sourceList || !listTypes.has(sourceList.type)) fail(`Pierwszym argumentem „${name}” musi być lista z kalkulatora.`);
              for (const column of args.slice(1)) {
                if (column.kind!=='literal' || !sourceList.columns.some(item=>item.id===column.value)) {
                  fail(`Nieznana kolumna listy „${sourceList.id}”.`);
                }
              }
            }
            if (name==='convert') {
              for (const argument of args.slice(1,3)) {
                if (argument.kind==='literal' && !conversionUnit(argument.value)) fail('Nieobsługiwana jednostka przeliczenia.');
              }
            }
            args.forEach(inspect);
          }
        }
        inspect(tree);
        return {tree,globalDependencies,rowDependencies};
      } catch (error) {
        fail(`${label}: ${error.message}`);
      }
    }

    for (const entry of globals.values()) {
      const {spec} = entry;
      entry.formula = compile(spec.formula,`„${spec.label}”`);
      entry.visibleWhen = compile(spec.visibleWhen,`Widoczność „${spec.label}”`);
      entry.formula?.globalDependencies.forEach(dep=>entry.dependencies.add(dep));
      if (!listTypes.has(spec.type)) continue;
      const locals = new Map(spec.columns.map(column=>[column.id,column]));
      entry.columns = new Map(spec.columns.map(column=>{
        const formula = compile(column.formula,`„${spec.label}”, kolumna „${column.label}”`,locals);
        const visibleWhen = compile(column.visibleWhen,`Widoczność kolumny „${column.label}”`,locals);
        formula?.globalDependencies.forEach(dep=>entry.dependencies.add(dep));
        return [column.id,{spec:column,formula,visibleWhen,dependencies:formula?.rowDependencies||new Set()}];
      }));
      entry.rowOrder = calculationOrder(entry.columns,`Kolumny „${spec.label}”`);
    }
    const order = calculationOrder(globals,'Kalkulator');

    const preparedTables = tables.map((table,index)=>{
      const label = `Tabela ${index+1}`;
      record(table,['label','list','columns'],label);
      text(table.label,`${label}, tytuł`,100);
      const field = fieldMap.get(table.list);
      if (!field || !listTypes.has(field.type)) fail(`${label}: wskaż poprawne pole listowe.`);
      const locals = new Map(field.columns.map(column=>[column.id,column]));
      const columns = list(table.columns,`${label}, kolumny`,20,1).map(column=>{
        record(column,['label','formula','unit','precision','estimated'],`${label}, kolumna`);
        text(column.label,`${label}, nazwa kolumny`,100);
        text(column.formula,`${label}, formuła kolumny`,800);
        unit(column.unit,label);
        precision(column.precision,label);
        flag(column.estimated,`${label}, szacunkowa`);
        return compile(column.formula,`${label}, „${column.label}”`,locals);
      });
      return {id:table.list,columns};
    });
    const preparedWarnings = warnings.map((warning,index)=>{
      const label = `Komunikat ${index+1}`;
      record(warning,['when','text','blocking'],label);
      text(warning.when,`${label}, warunek`,800);
      text(warning.text,`${label}, treść`,500);
      flag(warning.blocking,`${label}, blokujący`);
      return {...warning,condition:compile(warning.when,label)};
    });
    for (const source of sources) {
      record(source,['label','url'],'Źródło');
      text(source.label,'Nazwa źródła',160);
      text(source.url,'Adres źródła',2000);
      try {
        const url = new URL(source.url);
        if (!['http:','https:'].includes(url.protocol) || url.username || url.password) throw new Error();
      } catch {
        fail('Adres źródła musi być publicznym adresem HTTP lub HTTPS bez danych logowania.');
      }
    }
    return {globals,order,fields,results,tables:preparedTables,warnings:preparedWarnings};
  }

  function conversionUnit(unit) {
    for (const [group,units] of Object.entries(unitGroups)) {
      if (typeof unit==='string' && Object.hasOwn(units,unit)) return {group,factor:units[unit]};
    }
    return null;
  }

  function convert(value,from,to,density) {
    const source = conversionUnit(from), target = conversionUnit(to);
    if (!isNumber(value) || !source || !target) return null;
    if (source.group===target.group) {
      if (source.group!=='temperature') return value*source.factor/target.factor;
      const celsius = from==='°F' ? (value-32)*5/9 : from==='K' ? value-273.15 : value;
      return to==='°F' ? celsius*9/5+32 : to==='K' ? celsius+273.15 : celsius;
    }
    if (!isNumber(density) || density<=0) return null;
    if (source.group==='mass' && target.group==='volume') return value*source.factor/density/target.factor;
    if (source.group==='volume' && target.group==='mass') return value*source.factor*density/target.factor;
    return null;
  }

  function addHours(value,hours) {
    const time = dateValue(value);
    if (time===null || !isNumber(hours)) return null;
    const updated = new Date(time + hours*3600000);
    if (!Number.isFinite(updated.getTime()) || updated.getUTCFullYear()<1 || updated.getUTCFullYear()>9999) return null;
    return updated.toISOString().slice(0,updated.getUTCSeconds() ? 19 : 16);
  }

  function hoursBetween(start,end) {
    const first = dateValue(start), last = dateValue(end);
    return first===null || last===null ? null : (last-first)/3600000;
  }

  function sum(rows,column) {
    if (!Array.isArray(rows)) return null;
    let total = 0;
    for (const row of rows) {
      const value = own(row,column);
      if (isNumber(value)) total += value;
    }
    return total;
  }

  function weighted(rows,weightColumn,valueColumn) {
    if (!Array.isArray(rows)) return null;
    let weightSum = 0, valueSum = 0;
    for (const row of rows) {
      const weight = own(row,weightColumn);
      if (!isNumber(weight) || weight===0) continue;
      const value = own(row,valueColumn);
      if (weight<0 || !isNumber(value)) return null;
      weightSum += weight;
      valueSum += weight*value;
    }
    return weightSum>0 && isNumber(weightSum) ? valueSum/weightSum : null;
  }

  function compute(call,args) {
    if (call==='sum') return sum(...args);
    if (call==='weighted') return weighted(...args);
    if (call==='len') return Array.isArray(args[0]) || typeof args[0]==='string' ? args[0].length : null;
    if (call==='convert') return convert(...args);
    if (call==='addHours') return addHours(...args);
    if (call==='hoursBetween') return hoursBetween(...args);
    if (!args.every(isNumber)) return null;
    switch (call) {
      case 'min': return Math.min(...args);
      case 'max': return Math.max(...args);
      case 'abs': return Math.abs(args[0]);
      case 'floor': return Math.floor(args[0]);
      case 'ceil': return Math.ceil(args[0]);
      case 'sqrt': return Math.sqrt(args[0]);
      case 'pow': return args[0]**args[1];
      case 'round': {
        const digits = args[1]??0;
        if (!Number.isInteger(digits) || digits<0 || digits>10) return null;
        return Number(args[0].toFixed(digits));
      }
      default: return null;
    }
  }

  function finite(value) {
    return typeof value==='number' && !isNumber(value) ? null : value;
  }

  function applyOperator(operator,left,right) {
    if (operator==='===' || operator==='==') return left===right;
    if (operator==='!==' || operator==='!=') return left!==right;
    const numbers = isNumber(left) && isNumber(right);
    if (numbers || (typeof left==='string' && typeof right==='string')) {
      if (operator==='<') return left<right;
      if (operator==='<=') return left<=right;
      if (operator==='>') return left>right;
      if (operator==='>=') return left>=right;
    } else if (['<','<=','>','>='].includes(operator)) return false;
    if (!numbers) return null;
    switch (operator) {
      case '+': return left+right;
      case '-': return left-right;
      case '*': return left*right;
      case '/': return right===0 ? null : left/right;
      case '%': return right===0 ? null : left%right;
      case '**': return left**right;
      default: return null;
    }
  }

  function runFormula(formula,values,row) {
    function run(node) {
      if (node.kind==='literal') return node.value;
      if (node.kind==='name') return row && Object.hasOwn(row,node.name) ? row[node.name] : values[node.name]??null;
      if (node.kind==='unary') {
        const value = run(node.value);
        if (node.operator==='!') return !value;
        return isNumber(value) ? (node.operator==='-' ? -value : value) : null;
      }
      if (node.kind==='binary') {
        const left = run(node.left);
        if (node.operator==='&&') return Boolean(left) && Boolean(run(node.right));
        if (node.operator==='||') return Boolean(left) || Boolean(run(node.right));
        return finite(applyOperator(node.operator,left,run(node.right)));
      }
      if (node.name==='if') return run(run(node.args[0]) ? node.args[1] : node.args[2]);
      if (node.name==='coalesce') {
        for (const item of node.args) {
          const value = run(item);
          if (value!==null) return value;
        }
        return null;
      }
      return finite(compute(node.name,node.args.map(run)));
    }
    return run(formula.tree);
  }

  function validate(config) {
    prepare(config);
    return config;
  }

  function evaluate(config,inputs={}) {
    const program = prepare(config);
    const values = {}, visible = {}, rowVisible = {}, results = {}, warnings = [], errors = [];
    const validity = [];
    function readField(value,entry,label,target) {
      const normalized = simpleValue(value,entry.spec);
      validity.push({entry,label,target,value:normalized,invalid:!empty(value)&&normalized===null&&!entry.formula});
      return normalized;
    }
    const show = (entry,row)=>!entry.spec.hidden &&
      (!entry.visibleWhen || Boolean(runFormula(entry.visibleWhen,values,row)));

    for (const id of program.order) {
      const entry = program.globals.get(id);
      const {spec} = entry;
      if (!spec.type) {
        values[id] = runFormula(entry.formula,values);
        continue;
      }
      const input = own(inputs,id);
      const raw = entry.formula ? runFormula(entry.formula,values) : input===undefined ? spec.default : input;
      if (!entry.columns) {
        values[id] = readField(raw,entry,spec.label);
        continue;
      }
      if (!empty(raw) && (!Array.isArray(raw) || raw.length>200)) {
        validity.push({entry,label:spec.label,invalid:true,value:null});
      }
      const rawRows = Array.isArray(raw) ? raw.slice(0,200) : [];
      values[id] = rawRows.map((data,index)=>{
        const row = {};
        for (const columnId of entry.rowOrder) {
          const column = entry.columns.get(columnId);
          const inputValue = own(data,columnId);
          const rawValue = column.formula ? runFormula(column.formula,values,row)
            : inputValue===undefined ? column.spec.default : inputValue;
          row[columnId] = readField(rawValue,column,`${spec.label}, wiersz ${index+1}, ${column.spec.label}`,{id,index});
        }
        return row;
      });
      validity.push({entry,label:spec.label,value:values[id]});
    }

    for (const field of program.fields) {
      const entry = program.globals.get(field.id);
      visible[field.id] = show(entry);
      if (entry.columns) {
        rowVisible[field.id] = values[field.id].map(row=>Object.fromEntries([...entry.columns].map(([id,column])=>
          [id,visible[field.id] && show(column,row)])));
      }
    }
    for (const result of program.results) results[result.id] = values[result.id];
    for (const item of validity) {
      if (item.target ? !rowVisible[item.target.id][item.target.index][item.entry.spec.id] : !visible[item.entry.spec.id]) continue;
      if (item.invalid) errors.push(`Nieprawidłowa wartość pola „${item.label}”.`);
      else if (item.entry.spec.required && empty(item.value)) errors.push(`Uzupełnij pole „${item.label}”.`);
    }
    for (const warning of program.warnings) {
      if (runFormula(warning.condition,values)) (warning.blocking ? errors : warnings).push(warning.text);
    }
    const tables = program.tables.map(table=>values[table.id].map(row=>
      table.columns.map(formula=>runFormula(formula,values,row))));
    return {values,visible,rowVisible,results,tables,warnings,errors};
  }

  globalThis.calculatorEngine = {validate,evaluate};
})();
