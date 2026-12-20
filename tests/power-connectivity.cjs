const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('js/world.js','utf8');
const methods=src.slice(src.indexOf('    rebuildPower() {'),src.indexOf('\n  }',src.indexOf('    updatePower(dt, daylight) {')));
const ctx={D:{seasonOf:()=>0},RW:{G:{tick:0}},U:{clamp:(x,a,b)=>Math.max(a,Math.min(b,x))}};
const proto=vm.runInNewContext('(class {'+methods+'})',ctx).prototype;
const node=(x,y,def,charge=0,w=1,h=1)=>({x,y,w,h,def,charge});
const battery=node(0,0,{battery:800},800),lamp=node(1,0,{power:-30}),cooler=node(2,0,{power:-150,climate:true}),wire=node(3,0,{conduit:true}),remote=node(4,0,{power:-30});
const map=Object.assign(Object.create(proto),{w:8,h:4,inb:(x,y)=>x>=0&&x<8&&y>=0&&y<4,buildings:[battery,lamp,cooler,wire,remote],powerDirty:true});
map.updatePower(20,1);
for(const b of map.buildings){assert.strictEqual(b.net,battery.net);if(b.def.power<0)assert(b.on);}
assert.equal(battery.net.sat,1);assert(battery.charge<800&&battery.charge>0);
map.buildings.splice(3,1);map.powerDirty=true;map.updatePower(20,1);
assert.notStrictEqual(remote.net,battery.net);assert.equal(remote.on,false);assert.equal(remote.net.sat,0);
map.flare=true;const saved=battery.charge;map.updatePower(20,1);assert.equal(battery.charge,saved);assert.equal(lamp.on,false);
map.flare=false;map.updatePower(20,1);assert(lamp.on);assert(cooler.on);
console.log('PASS: adjacent battery and loads, cable bridge, disconnection, flare and recovery');