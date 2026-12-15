const assert = require('node:assert/strict');
const test = require('node:test');
require('../calculator-engine.js');
require('../calculator-kitchen.js');

const {templates,protectedIds} = globalThis.calculatorKitchen;
const {evaluate,validate} = globalThis.calculatorEngine;
const configs = new Map(templates.map(config=>[config.id,config]));

const run = (id,inputs={})=>evaluate(configs.get(id),inputs);
const output = (id,key,inputs={})=>run(id,inputs).results[key];
const nearly = (actual,expected)=>assert.ok(
  typeof actual === 'number' && Math.abs(actual - expected) < 1e-8,
  `Oczekiwano ${expected}, otrzymano ${actual}`
);

test('każda fabryczna konfiguracja jest poprawna, a ryzykowne procesy są chronione',()=>{
  assert.equal(templates.length,30);
  assert.equal(configs.size,30);
  assert.deepEqual(protectedIds,['brine','curing-labelled','vinegar-brine','sous-vide-plan','meat-temperature']);
  assert.ok(protectedIds.every(id=>configs.has(id)));
  for (const config of templates) {
    assert.doesNotThrow(()=>validate(config),config.id);
    assert.doesNotThrow(()=>evaluate(config,{}),config.id);
  }
});

test('skalowanie zachowuje jednostki i kolejność składników',()=>{
  const calculation = run('scaling-recipe',{fromPortions:4,toPortions:10,ingredients:[
    {name:'Mąka',amount:200,unit:'g'},
    {name:'Mleko',amount:100,unit:'ml'},
    {name:'Jajka',amount:2,unit:'szt.'}
  ]});
  assert.equal(calculation.results.factor,2.5);
  assert.deepEqual(calculation.tables[0],[['Mąka',500,'g'],['Mleko',250,'ml'],['Jajka',5,'szt.']]);
});

test('procent solanki liczy się względem wybranej masy',()=>{
  assert.equal(output('brine','salt',{basis:'water',saltPercent:10}),100);
  nearly(output('brine','salt',{basis:'solution',saltPercent:10}),1000 / 9);
  nearly(output('brine','actual',{basis:'solution',saltPercent:10}),10);
});

test('zalewa, rozcieńczanie i redukcja trzymają bilans oraz zakresy',()=>{
  assert.equal(output('vinegar-brine','vinegar'),300);
  assert.equal(output('vinegar-brine','water'),700);
  assert.equal(output('vinegar-brine','vinegar',{vinegarStrength:6,targetStrength:7}),null);
  assert.ok(run('vinegar-brine',{vinegarStrength:6,targetStrength:7}).errors.length);
  assert.equal(output('dilution','water',{before:1200,strength:15,target:10}),600);
  assert.equal(output('dilution','total',{strength:5,target:6}),null);
  assert.equal(output('sauce-reduction','evaporated',{before:1800,after:600}),1200);
  assert.equal(output('sauce-reduction','factor',{before:1800,after:600}),3);
  assert.equal(output('sauce-reduction','factor',{before:600,after:1800}),null);
});

test('peklowanie i sous-vide liczą wyłącznie na podstawie wpisanej procedury',()=>{
  const curing = {baseMass:1000,baseCure:20,targetMass:2750};
  assert.equal(output('curing-labelled','amount',curing),null);
  assert.ok(run('curing-labelled',curing).errors.length);
  assert.equal(output('curing-labelled','amount',{...curing,verified:true}),55);
  const process = {start:'2026-12-14T20:30',reach:55,hold:90};
  assert.equal(output('sous-vide-plan','finish',process),null);
  assert.deepEqual(run('sous-vide-plan',{...process,verified:true}).results,{
    minutes:145,holdStart:'2026-12-14T21:25',finish:'2026-12-14T22:55'
  });
});

test('tabela bezpiecznych temperatur rozróżnia całe mięso, mielone i drób',()=>{
  assert.deepEqual(run('meat-temperature',{food:'whole'}).results,{minimum:62.8,rest:3});
  assert.deepEqual(run('meat-temperature',{food:'ground'}).results,{minimum:71.1,rest:0});
  assert.deepEqual(run('meat-temperature',{food:'poultry'}).results,{minimum:73.9,rest:0});
  assert.ok(run('meat-temperature',{food:'poultry',measured:70}).warnings.length);
});

test('ryż, jednostki i zamienniki stosują zadane proporcje',()=>{
  assert.equal(output('rice-water','water',{rice:300,ratio:1.75}),525);
  assert.equal(output('kitchen-units','converted',{quantity:2,from:'tbsp',to:'ml'}),30);
  assert.equal(output('kitchen-units','converted',{quantity:3,from:'kg',to:'l',density:1.2}),2.5);
  assert.equal(output('kitchen-units','converted',{quantity:3,from:'kg',to:'l'}),null);
  assert.equal(output('ingredient-substitution','amount',{base:5,replacement:3,wanted:20}),12);
});

test('odżywianie i lody ważą udziały składników oraz sygnalizują brak danych',()=>{
  const ingredients = [
    {mass:200,kcal:150,protein:5,carbs:20,fat:2,fiber:0},
    {mass:100,kcal:400,protein:10,carbs:25,fiber:3}
  ];
  const nutrition = run('nutrition',{portions:2,ingredients});
  assert.equal(nutrition.results.kcal,700);
  assert.equal(nutrition.results.kcalPortion,350);
  assert.equal(nutrition.results.fat,null);
  assert.ok(nutrition.warnings.length);
  const mix = run('ice-cream-balance',{ingredients:[
    {name:'Cukier',mass:100,pac:100,pod:100,solids:100,fat:0},
    {name:'Woda',mass:900,pac:0,pod:0,solids:0,fat:0}
  ]});
  assert.deepEqual(mix.results,{mass:1000,pac:100,pod:100,solids:10,fat:0});
});

test('formy, ganache, Bloom i syrop stosują proporcje właściwe dla procesu',()=>{
  nearly(output('pan-size','factor'),1.44);
  assert.equal(output('pan-size','factor',{oldShape:'rect',newShape:'rect',oldLength:20,oldWidth:10,newLength:20,newWidth:20}),2);
  assert.equal(output('ganache','cream',{batch:600,chocolateParts:3,creamParts:1}),150);
  nearly(output('gelatin-bloom','grams',{amount:10,oldBloom:200,newBloom:250}),10 * Math.sqrt(0.8));
  assert.deepEqual(run('sugar-syrup',{batch:700,sugarPercent:60}).results,{sugar:420,water:280,brix:60});
});

test('jajka, czekolada i mleko mają spójne wyniki z jednostkami i kolejnością',()=>{
  assert.equal(output('egg-quantities','prepare',{massPerEgg:23,needed:150}),7);
  assert.equal(output('egg-quantities','leftover',{massPerEgg:23,needed:150}),11);
  const temperatures={melt:45,cool:27,work:32,stage:'work',actual:29};
  assert.deepEqual(run('chocolate-tempering',temperatures).results,{target:32,delta:3});
  assert.ok(run('chocolate-tempering',{...temperatures,cool:34}).errors.length);
  assert.deepEqual(run('sour-milk',{batch:240}).results,{acid:15,milk:225});
});

test('food cost, sprzedaż, straty i wydajność wykorzystują właściwe podstawy',()=>{
  const costing=run('food-cost',{portions:5,sale:20,ingredients:[{mass:1000,price:32},{mass:500,price:16}]});
  assert.deepEqual(costing.results,{recipeCost:40,portionCost:8,foodCost:40});
  assert.equal(output('food-cost','recipeCost',{ingredients:[{mass:100,price:10},{mass:50}]}),null);
  nearly(output('selling-price','gross',{cost:12,target:30,vat:8}),43.2);
  assert.equal(output('prep-loss','lossPercent',{gross:1000,net:720}),28);
  assert.equal(output('recipe-yield','requiredRaw',{raw:500,cooked:2000,target:4000}),1000);
});

test('porcje, GN i bankiety zaokrąglają poprawnie na granicy pełnej sztuki',()=>{
  assert.equal(output('portioning','portions',{total:0.3,portion:0.1}),3);
  nearly(output('portioning','leftover',{total:0.3,portion:0.1}),0);
  assert.equal(output('banquet','portions',{guests:100,attendance:100,reserve:10}),110);
  assert.deepEqual(run('gn-containers',{size:'gn12',capacity:8,fill:75,product:17}).results,{
    length:325,width:265,usable:6,count:3
  });
});

test('energia, produkcja i rentowność uwzględniają cykle, koszty oraz próg',()=>{
  assert.deepEqual(run('energy-cost',{power:2,hours:3,duty:50,rate:1.2}).results,
    {energy:3,cost:3.5999999999999996});
  assert.deepEqual(run('production-plan',{target:50,batch:10,parallel:2,setup:15,cycle:30,start:'2026-12-14T08:00'}).results,
    {cycles:3,batches:5,duration:105,finish:'2026-12-14T09:45'});
  assert.equal(output('profitability','breakEven',{price:10,variable:6,fixed:41}),11);
  assert.equal(output('profitability','breakEven',{price:6,variable:6,fixed:41}),null);
});
