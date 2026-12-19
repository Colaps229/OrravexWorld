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

