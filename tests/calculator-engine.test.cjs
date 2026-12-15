const assert = require('node:assert/strict');
const test = require('node:test');
require('../calculator-engine.js');

const engine = globalThis.calculatorEngine;
const number = (id,extra={})=>({id,label:id,type:'number',...extra});
const result = (id,formula)=>({id,label:id,formula});
const make = (fields,results,extra={})=>({version:1,id:'calc-test',name:'Test kalkulatora',category:'Test',fields,results,...extra});

test('evaluates dependencies, conditions and legitimate zero values',()=>{
  const config = make([
    number('base',{default:2,min:0,max:10}),
    number('factor',{default:4}),
    number('middle',{formula:'factor * base'}),
    number('onlyWhenLarge',{visibleWhen:'base > 4',required:true}),
    {id:'active',label:'Aktywny',type:'boolean',default:false}
  ],[
    result('computed','if(active || middle < 10, coalesce(last, 7), null)'),
    result('last','middle / factor'),
    result('safe','coalesce(1 / (factor - 4),0)'),
    result('negativePower','-2 ** 2 + 2 ** -2'),
    result('equality','3 == "3"')
  ]);
  assert.equal(engine.validate(config),config);
  assert.deepEqual(engine.evaluate(config).results,{computed:2,last:2,safe:0,negativePower:-3.75,equality:false});
  assert.equal(engine.evaluate(config,{base:0}).results.computed,0);
  assert.equal(engine.evaluate(config).visible.onlyWhenLarge,false);
  assert.equal(engine.evaluate(config,{base:'4,5'}).visible.onlyWhenLarge,true);
  assert.match(engine.evaluate(config,{base:5}).errors[0],/onlyWhenLarge/);
});

test('calculates list columns before totals and tables are evaluated',()=>{
  const config = make([
    number('extra',{default:50}),
    {id:'starter',label:'Zaczyn',type:'ingredients',columns:[
      number('flour',{formula:'mass / (1 + hydration / 100)',hidden:true}),
      number('mass',{min:0,required:true}),
      number('hydration',{min:0}),
      number('water',{formula:'mass - flour',hidden:true}),
      {id:'name',label:'Nazwa',type:'text'}
    ]}
  ],[
    result('massTotal','sum(starter, "mass")'),
    result('flourTotal','sum(starter, "flour") + extra'),
    result('waterTotal','sum(starter, "water")'),
    result('mean','weighted(starter, "mass", "hydration")'),
    result('count','len(starter)')
  ],{tables:[{label:'Szczegóły',list:'starter',columns:[
    {label:'Zaczyn',formula:'name'},{label:'Mąka w zaczynie',formula:'flour',unit:'g',precision:1},
    {label:'Udział w masie',formula:'100 * mass / massTotal',unit:'%'}
  ]}]});
  const inputs = {starter:[{name:'Orkisz',mass:100,hydration:100},{name:'Żyto',mass:200,hydration:100}]};
  const snapshot = JSON.stringify(inputs);
  const output = engine.evaluate(config,inputs);
  assert.deepEqual(output.results,{massTotal:300,flourTotal:200,waterTotal:150,mean:100,count:2});
  assert.deepEqual(output.tables,[[['Orkisz',50,100/3],['Żyto',100,200/3]]]);
  assert.equal(engine.evaluate(config,{starter:[{mass:100},{mass:0,hydration:400}]}).results.mean,null);
  assert.equal(engine.evaluate(config,{starter:[{mass:100,hydration:75},{mass:0}]}).results.mean,75);
  assert.equal(engine.evaluate(config).results.massTotal,0);
  assert.equal(JSON.stringify(inputs),snapshot);
});

test('converts only compatible units or via an explicit positive density',()=>{
  const config = make([],[
    result('mass','convert(2, "kg", "g")'),
    result('water','convert(1.25, "l", "g", 1)'),
    result('oil','convert(460, "g", "ml", 0.92)'),
    result('noDensity','convert(2, "kg", "l")'),
    result('temperature','convert(212, "°F", "°C")'),
    result('time','convert(1, "h", "min")'),
    result('power','pow(27, 1/3)')
  ]);
  assert.deepEqual(engine.evaluate(config).results,{mass:2000,water:1250,oil:500,noDensity:null,temperature:100,time:60,power:3});
});

test('schedules use validated local date strings and roll over midnight',()=>{
  const config = make([
    {id:'start',label:'Początek',type:'datetime',default:'2024-02-29T23:30'},
    {id:'day',label:'Dzień',type:'date'},
    {id:'clock',label:'Zegar',type:'time'}
  ],[
    result('end','addHours(start,2.25)'),
    result('duration','hoursBetween(start,end)')
  ]);
  assert.deepEqual(engine.evaluate(config).results,{end:'2024-03-01T01:45',duration:2.25});
  const invalid = engine.evaluate(config,{day:'2023-02-29',clock:'24:00',start:'2024-02-30T06:00'});
  assert.equal(invalid.results.end,null);
  assert.equal(invalid.errors.length,3);
});

test('checks bounds, visibility and blocking conditions',()=>{
  const config = make([
    number('size',{min:1,max:10}),
    {id:'method',label:'Metoda',type:'select',options:[{label:'Prosta',value:0},{label:'Pełna',value:1}],default:0},
    number('visibleValue',{visibleWhen:'method === 1',required:true})
  ],[result('count','size')],{warnings:[
    {when:'size < 3',text:'Mała porcja.'},
    {when:'size > 8',text:'Sprawdź pojemność.',blocking:true}
  ]});
  assert.deepEqual(engine.evaluate(config,{size:2}).warnings,['Mała porcja.']);
  assert.deepEqual(engine.evaluate(config,{size:9}).errors,['Sprawdź pojemność.']);
  assert.equal(engine.evaluate(config,{size:12}).results.count,null);
  assert.match(engine.evaluate(config,{method:'1'}).errors[0],/visibleValue/);
  assert.equal(engine.evaluate(config,{method:'0'}).errors.length,0);
});

test('enforces input steps for counts, decimals and sliders',()=>{
  const config = make([
    number('count',{min:1,step:1,default:4}),number('dose',{min:0.1,step:0.1,default:0.3}),
    {id:'slider',label:'Suwak',type:'range',default:20}
  ],[result('amount','count*dose'),result('percentage','slider')]);
  assert.deepEqual(engine.evaluate(config,{dose:'0,3'}).results,{amount:1.2,percentage:20});
  assert.equal(engine.evaluate(config,{count:'2,5',slider:120}).errors.length,2);
  assert.throws(()=>engine.validate({...config,fields:[number('count',{min:1,step:1,default:1.5}),...config.fields.slice(1)]}),/domyślna/);
});

test('rejects unknown references, cycles and arbitrary JavaScript',()=>{
  const safe = make([number('input')],[result('out','input')]);
  for (const formula of ['window.alert(1)','input.constructor','input[0]','input = 3','eval("1")','constructor(1)','__proto__','input; 0','Math.min(1,2)']) {
    assert.throws(()=>engine.validate({...safe,results:[result('out',formula)]}),/out/);
  }
  assert.throws(()=>engine.validate(make([number('x',{formula:'out'})],[result('out','x')])),/cykliczna/);
  assert.throws(()=>engine.validate(make([
    {id:'rows',label:'Lista',type:'flours',columns:[number('x',{formula:'y'}),number('y',{formula:'x'})]}
  ],[result('out','sum(rows, "x")')])),/cykliczna/);
  assert.throws(()=>engine.validate(make([
    {id:'rows',label:'Lista',type:'flours',columns:[number('x')]}
  ],[result('out','sum(rows, "missing")')])),/kolumna/);
  assert.throws(()=>engine.validate({...safe,fields:[number('input',{min:5,default:4})]}),/wartość domyślna/);
  assert.throws(()=>engine.validate({...safe,sources:[{label:'Zły adres',url:'javascript:alert(1)'}]}),/HTTP/);
  assert.throws(()=>engine.validate({...safe,fields:[number('__proto__')]}),/identyfikator/);
  assert.throws(()=>engine.validate({...safe,fields:[number('input'),number('input')]}),/powtórzony/);
  assert.throws(()=>engine.validate({...safe,fields:[{...number('input'),unit:'<test>'}]}),/jednostka/);
});

test('never reads inherited fields or accessors from inputs',()=>{
  const config = make([number('input',{default:5})],[result('out','input')]);
  const inputs = Object.create({input:10});
  assert.equal(engine.evaluate(config,inputs).results.out,5);
  Object.defineProperty(inputs,'input',{get(){throw new Error('not safe');}});
  assert.equal(engine.evaluate(config,inputs).results.out,5);
});

test('exposes row column visibility after evaluating each row and global fields',()=>{
  const config = make([
    number('threshold',{default:5}),
    {id:'rows',label:'Lista',type:'ingredients',columns:[
      number('amount'),
      number('descriptionLength',{visibleWhen:'amount > threshold',required:true}),
      number('internal',{formula:'amount * 2',hidden:true})
    ]}
  ],[result('count','len(rows)')]);
  const output = engine.evaluate(config,{rows:[{amount:2},{amount:7}]});
  assert.deepEqual(output.rowVisible.rows,[
    {amount:true,descriptionLength:false,internal:false},
    {amount:true,descriptionLength:true,internal:false}
  ]);
  assert.equal(output.errors.length,1);
  assert.match(output.errors[0],/wiersz 2/);
});
