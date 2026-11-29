const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const math = require('../camera-math.js');
const astronomy = {Date};
vm.createContext(astronomy);
vm.runInContext(fs.readFileSync(path.join(__dirname,'../vendor/astronomy.js'),'utf8'),astronomy);
const A = astronomy.Astronomy;
const close = (a,b,limit=1e-8) => assert.ok(Math.abs(a-b) < limit,`${a} differs from ${b} by at least ${limit}`);

test('portrait and landscape bases map a north-facing rear camera', () => {
  const portrait = math.orientation(0,90,0,0);
  const landscape = math.orientation(0,90,0,90);
  const target = math.direction(0,0);
  const view = math.viewport(400,600,720,1280);
  for (const basis of [portrait,landscape]) {
    const point = math.project(basis,target,view);
    assert.equal(point.visible,true);
    close(point.x,200); close(point.y,300);
  }
  const east = math.project(portrait,math.direction(20,0),view);
  assert.ok(east.x > 200);
  assert.equal(math.project(portrait,math.direction(140,0),view).visible,false);
});

test('manual tap establishes a ray, then rotation updates its projection', () => {
  const initial = math.orientation(25,90,0,0);
  const view = math.viewport(400,600,720,1280);
  const target = math.direction(0,10);
  const clicked = math.ray(initial,220,255,view);
  const calibrated = math.alignment(target,clicked)(target);
  calibrated.forEach((value,i) => close(value,clicked[i]));
  const point = math.project(initial,calibrated,view);
  close(point.x,220); close(point.y,255);
  const turned = math.project(math.orientation(35,90,0,0),calibrated,view);
  assert.ok(turned.x > point.x);
});

for (const fixture of require('./horizons.json')) {
  test(`Horizons Moon ${fixture.utc} ${fixture.lat},${fixture.lon}`,() => {
    const date = new Date(fixture.utc);
    const observer = new A.Observer(fixture.lat,fixture.lon,0);
    const eq = A.Equator(A.Body.Moon,date,observer,true,true);
    const horizon = A.Horizon(date,observer,eq.ra,eq.dec);
    const azError = Math.abs((horizon.azimuth-fixture.az+540)%360-180);
    console.log('azimuth error (degrees)',azError.toFixed(5),'altitude error',Math.abs(horizon.altitude-fixture.alt).toFixed(5));
    close(azError,0,.03);
    close(horizon.altitude,fixture.alt,.03);
  });
}

test('Site noon boundaries span UK clock changes and Sydney uses its own date',()=>{
  const {night}=require('../planning.js');
  for(const [day,hours] of [['2026-03-28',23],['2026-10-24',25]]){
    const [a,b]=night(day,'Europe/London');assert.equal((b-a)/3600000,hours);
  }
  assert.equal(night('2026-12-01','Australia/Sydney')[0].toISOString(),'2026-12-01T01:00:00.000Z');
  assert.equal(night('2026-06-21','Arctic/Longyearbyen').length,2);
});
test('Andromeda common name, partial query, typo and catalogue aliases',()=>{
  const {search}=require('../planning.js'),items=require('../data/messier.json');
  for(const q of ['Andromeda','M31','NGC 224','NGC0224','Andromeda Galaxi']) assert.equal(search(items,q)[0].id,'M 31');
});
