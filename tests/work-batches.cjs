const fs=require('fs'),vm=require('vm'),assert=require('assert');
const c={RW:{D:{recipes:{test:{ing:[{item:'meat',n:2},{item:'salt',n:1}],out:'food',n:3,skill:'cooking',work:1}},items:{}}},console};vm.createContext(c);vm.runInContext(fs.readFileSync('js/ai.js','utf8'),c);
for(const left of [1,3,10,12]){
 let output=0;const bill={recipe:'test',mode:'count',left},b={def:{},bills:[bill],buf:{meat:40,salt:20},x:0,y:0,w:1,h:1};
 const map={w:10,byDef:new Map(),adjTiles:()=>[[0,0]],regionOf:()=>1,path:()=>[],addItem:(d,n)=>output+=n,count:()=>output};c.RW.G={map,tick:1,stats:{crafted:0}};
 const p={id:1,tx:0,ty:0,x:.5,y:.5,workSpeed:()=>1,gainXp:()=>{},resList:[]},j={b,bill,stage:0};
 for(let t=0;t<100&&b.bills.length;t++) c.RW.AI.RUN.bill(p,j);
 assert.equal(output,left*3);assert.equal(b.buf.meat,40-left*2);assert.equal(bill.left,0);
}
console.log('PASS: 1, 3, 10, 12 cycles, exact output and ingredient consumption, completed orders removed');

// Exercise the actual scheduler with available bench orders and competing hauling.
vm.runInContext(fs.readFileSync('js/ai.js','utf8').replace('AI.GIVERS = GIVERS;', 'AI.GIVERS = GIVERS; AI.testFindWork = findWork;'),c);
c.RW.D.workTypes=['firefight','doctor','cook','craft','haul'].map(id=>({id}));
c.RW.D.recipes.cook={ing:[{item:'meat',n:2}],out:'food',n:1,skill:'cooking'};
c.RW.D.recipes.salvage={ing:[{item:'cloth',n:1}],out:'cloth',n:1,skill:'crafting'};
const cook={key:'salting_table',def:{bench:true},bills:[{recipe:'cook',mode:'count',left:3}],buf:{meat:6},x:1,y:0,w:1,h:1};
const salvage={key:'salvage_bench',def:{bench:true},bills:[{recipe:'salvage',mode:'count',left:3}],buf:{cloth:3},x:2,y:0,w:1,h:1};
const map={w:10,buildings:[cook,salvage],byDef:new Map(),adjTiles:()=>[[0,0]],regionOf:()=>1,desig:new Map()};
c.RW.G={map,tick:1000};const p={id:1,tx:0,ty:0,x:.5,y:.5,work:{cook:3,craft:3,haul:1,doctor:1,firefight:1},canDo:()=>true};
c.RW.AI.GIVERS.firefight=()=>null;c.RW.AI.GIVERS.doctor=()=>null;c.RW.AI.GIVERS.haul=()=>({type:'haul'});
assert.equal(c.RW.AI.testFindWork(p).b,cook);
cook.bills[0].paused=true;assert.equal(c.RW.AI.testFindWork(p).b,salvage);
p.work.craft=0;assert.equal(c.RW.AI.testFindWork(p).type,'haul');
p.work.craft=3;c.RW.AI.GIVERS.doctor=()=>({type:'tend'});assert.equal(c.RW.AI.testFindWork(p).type,'tend');
c.RW.AI.GIVERS.firefight=()=>({type:'firefight'});assert.equal(c.RW.AI.testFindWork(p).type,'firefight');
console.log('PASS: food and salvage precede hauling, paused/disabled work skipped, medical/fire emergencies first');
