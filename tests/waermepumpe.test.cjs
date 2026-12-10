"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {calculateHeatPump:calc}=require("../assets/js/waermepumpe.js");
const base={"fuel":"gas","consumption":20000,"efficiency":90,"jaz":3,"electricityPrice":0.3,"fuelPrice":0.12,"oldFixed":300,"newFixed":200,"investment":30000,"subsidy":9000};
test("heat demand, electricity, cost and simple payback",()=>{
 const r=calc(base);
 assert.equal(r.usefulHeat,18000);
 assert.equal(r.electricity,6000);
 assert.equal(r.oldCost,2700);
 assert.equal(r.newCost,2000);
 assert.equal(r.saving,700);
 assert.equal(r.netInvestment,21000);
 assert.equal(r.payback,30);
});
test("gas and oil compare using the same kWh unit",()=>{
 assert.deepEqual(calc({...base,fuel:"oil"}),calc(base));
});
test("no savings means no payback; higher JAZ reduces consumption",()=>{
 assert.equal(calc({...base,electricityPrice:1}).payback,null);
 assert.ok(calc({...base,jaz:4}).electricity<calc(base).electricity);
});
test("invalid inputs rejected, German decimal accepted",()=>{
 for(const bad of [null,undefined,[],{}, {...base,jaz:0},{...base,subsidy:31000},{...base,consumption:"1e4"},{...base,fuel:"other"},{...base,electricityPrice:""},{...base,efficiency:101},{...base,oldFixed:Infinity}]){
  assert.ok(calc(bad).error);
 }
 assert.equal(calc({...base,electricityPrice:"0,30"}).newCost,2000);
});
test("calculator has no network submission or PV input dependency",()=>{
 const h=require("node:fs").readFileSync(require("node:path").join(__dirname,"../waermepumpe/index.html"),"utf8");
 assert.match(h,/id="hpCalculator"/);
 assert.match(h,/assets\/js\/waermepumpe.js/);
 assert.doesNotMatch(h,/id="pvCalculator"|formsubmit\.co/);
 assert.match(h,/<button[^>]*type="submit"[^>]*disabled/);
});
