const assert = require('node:assert/strict');
const test = require('node:test');
require('../calculator-engine.js');
require('../calculator-baking.js');

const engine = globalThis.calculatorEngine;
const {templates,breadLab} = globalThis.calculatorBaking;
const factory = id=>[...templates,breadLab].find(item=>item.id===id);
const calculate = (id,inputs)=>engine.evaluate(factory(id),inputs);
const nearly = (actual,expected)=>assert.ok(Number.isFinite(actual) && Math.abs(actual-expected)<1e-8,
  `expected ${expected}, received ${actual}`);

test('validates eight bread and seven pizza templates plus the lab',()=>{
  assert.equal(templates.filter(item=>item.category==='bread').length,8);
  assert.equal(templates.filter(item=>item.category==='pizza').length,7);
  for (const config of [...templates,breadLab]) {
    assert.equal(engine.validate(config).id,config.id);
    assert.ok(engine.evaluate(config,{}).results);
  }
});

test('counts starter flour and water in bread hydration and baker percentages',()=>{
  const hydration = calculate('bread-hydration',{soakWater:20,preferments:[{mass:200,hydration:100}]}).results;
  nearly(hydration.totalFlour,600);
  nearly(hydration.totalWater,445);
  nearly(hydration.hydration,445/600*100);
  const percentages = calculate('bread-percentages',{salt:12,yeast:2,oil:20,sugar:5}).results;
  nearly(percentages.hydration,70);
  nearly(percentages.saltPercent,2.4);
  nearly(percentages.totalDough,889);
  nearly(calculate('pizza-percentages',{}).results.hydration,65);
});

test('builds a target mass of starter at a chosen feeding ratio',()=>{
  const r = calculate('sourdough-feeding',{mode:'target',target:160,waterParts:1}).results;
  nearly(r.starterMass,40);
  nearly(r.addedFlour,80);
  nearly(r.addedWater,40);
  nearly(r.totalDough,160);
  nearly(r.hydration,60);
});

test('weighs flour metrics without treating missing profiles as zero',()=>{
  const flours = [
    {flourName:'A',weight:300,protein:13,breadHydration:75,absorption:62},
    {flourName:'B',weight:200,protein:10,breadHydration:65}
  ];
  const blend = calculate('flour-blend',{flours});
  nearly(blend.results.weightedProtein,11.8);
  nearly(blend.results.breadReferenceHydration,71);
  assert.equal(blend.results.weightedAbsorption,null);
  assert.deepEqual(blend.tables[0],[['A',300,60],['B',200,40]]);
  const estimate = calculate('bread-hydration-estimate',{flours,waterReserve:10}).results;
  nearly(estimate.totalWater,355);
  nearly(estimate.initialWater,319.5);
  nearly(estimate.reserveWater,35.5);
  assert.equal(calculate('bread-hydration-estimate',{flours:[{weight:500,protein:13}]}).results.referenceHydration,null);
});

test('water temperature includes the optional preferment factor',()=>{
  const input = {target:24,room:22,flour:21,friction:7};
  nearly(calculate('bread-water-temperature',input).results.waterTemperature,22);
  nearly(calculate('bread-water-temperature',{...input,usesPreferment:true,prefermentTemperature:20}).results.waterTemperature,26);
  assert.equal(calculate('bread-water-temperature',{}).results.waterTemperature,null);
});

test('fermentation is estimated from observations rather than temperature alone',()=>{
  const input = {referenceHours:8,referenceTemperature:20,secondHours:4,secondTemperature:30,targetTemperature:25};
  const estimate = calculate('bread-fermentation',input).results;
  nearly(estimate.rateFactor,2);
  nearly(estimate.fermentationHours,8/Math.sqrt(2));
  assert.equal(calculate('bread-fermentation',{targetTemperature:25}).results.fermentationHours,null);
});

test('gluten-free dough uses flour plus starch as the baker percentage base',()=>{
  const r = calculate('gluten-free-bread',{waterPercent:90,soakWater:50,binderPercent:2}).results;
  nearly(r.flourMass,350);
  nearly(r.starchMass,150);
  nearly(r.addedWater,400);
  nearly(r.binderMass,10);
  nearly(r.totalDough,970);
});

test('pizza balls can be planned or divided by count or weight',()=>{
  const plan = calculate('pizza-dough',{yeast:0.1}).results;
  nearly(plan.totalDough,1000);
  nearly(plan.totalFlour,1000/1.671);
  const count = calculate('pizza-dough',{mode:'count',existingDough:1255}).results;
  nearly(count.ballCount,5);
  nearly(count.leftover,5);
  assert.equal(count.totalFlour,null);
  nearly(calculate('pizza-dough',{mode:'weight',existingDough:800}).results.ballMass,200);
});

test('pizza yeast estimate uses an observed reference and requires a calibrated temperature adjustment',()=>{
  const input = {referenceFlour:500,referenceYeast:0.6,referenceHours:8,referenceTemperature:20,
    flour:1000,hours:4,temperature:20};
  nearly(calculate('pizza-yeast-estimate',input).results.yeastMass,2.4);
  assert.equal(calculate('pizza-yeast-estimate',{...input,temperature:30}).results.yeastMass,null);
  nearly(calculate('pizza-yeast-estimate',{...input,temperature:30,rateFactor:2}).results.yeastMass,1.2);
});

test('biga and poolish subtract preferment ingredients from the final dough',()=>{
  const biga = calculate('pizza-biga',{prefermentYeastInput:0.4}).results;
  nearly(biga.prefermentMass,435.4);
  nearly(biga.addedFlour,700);
  nearly(biga.addedWater,515);
  nearly(biga.totalDough,1670.4);
  nearly(calculate('pizza-poolish',{}).results.addedWater,350);
  const impossible = calculate('pizza-poolish',{prefermentShare:90});
  assert.equal(impossible.results.addedWater,null);
  assert.equal(impossible.results.totalDough,null);
  assert.ok(impossible.errors.some(error=>error.includes('więcej wody')));
});

test('scales a pizza ball by the square of the diameter and schedules from either end',()=>{
  nearly(calculate('pizza-diameter',{diameter:36}).results.ballMass,360);
  const forward = calculate('pizza-schedule',{date:'2026-12-14T20:00',prefermentHours:10}).results;
  nearly(forward.elapsedHours,34);
  assert.equal(forward.mixAt,'2026-12-15T06:00');
  assert.equal(forward.bakeAt,'2026-12-16T06:00');
  const reverse = calculate('pizza-schedule',{direction:'finish',date:forward.bakeAt,prefermentHours:10}).results;
  assert.equal(reverse.startAt,'2026-12-14T20:00');
});

test('the bread lab tracks two preferments and weights flour information by their flour mass',()=>{
  const r = calculate('bread-lab',{
    flours:[{flourGrams:300,protein:13,breadHydration:75},{flourGrams:200,protein:10,breadHydration:65}],
    preferments:[{name:'A',mass:200,hydration:100,protein:12,breadHydration:70},
      {name:'B',mass:100,hydration:25,protein:11,breadHydration:65}],
    freshWaterInput:400,soakWaterInput:20,saltGrams:10,yeastGrams:1,oilGrams:5,extras:[{name:'Nasiona',quantity:20}]
  });
  assert.deepEqual(r.errors,[]);
  nearly(r.results.totalFlour,680);
  nearly(r.results.totalWater,540);
  nearly(r.results.totalDough,1256);
  nearly(r.results.weightedProtein,7980/680);
  nearly(r.results.referenceHydration,47700/680);
  assert.deepEqual(r.tables[1],[['A',200,100,100],['B',100,80,20]]);
});

test('the bread lab reaches target mass while splitting added flour, water and extras',()=>{
  const r = calculate('bread-lab',{
    mode:'target',flourMode:'percent',flours:[{flourName:'A',flourShare:30},{flourName:'B',flourShare:70}],
    preferments:[{mass:200,hydration:100}],soakWaterInput:25,oilRatio:2,extras:[{name:'Nasiona',quantity:1}]
  });
  assert.deepEqual(r.errors,[]);
  nearly(r.results.totalDough,1600);
  nearly(r.results.totalFlour,1600/1.75);
  nearly(r.results.massBalance,0);
  nearly(r.results.addedWater,515);
  nearly(r.tables[0][0][2],r.results.addedFlour*0.3);
  assert.equal(r.results.weightedProtein,null);
  assert.equal(r.results.referenceHydration,null);
});

test('the bread lab flags impossible starter contributions and invalid blend shares',()=>{
  const r = calculate('bread-lab',{
    mode:'target',flourMode:'percent',flours:[{flourShare:50}],preferments:[{mass:2200,hydration:100}]
  });
  assert.equal(r.results.addedFlour,null);
  assert.equal(r.results.addedWater,null);
  assert.equal(r.results.totalDough,null);
  assert.ok(r.errors.length>=3);
});
