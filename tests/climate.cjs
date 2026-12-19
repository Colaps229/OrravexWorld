// Run: node tests/climate.cjs, then open http://127.0.0.1:8876 in a test browser profile.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
http.createServer((req,res)=>{
  if(req.url==='/result'&&req.method==='POST'){
    let data='';req.on('data',chunk=>data+=chunk);req.on('end',()=>{console.log(data);res.end('ok')});return;
  }
  const relative=req.url.split('?')[0];
  const file=relative==='/harness.js'?path.join(__dirname,'climate.browser.js'):path.resolve(root,'.'+(relative==='/'?'/index.html':relative));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  try{
    let data=fs.readFileSync(file);
    if(file.endsWith('index.html'))data=data.toString().replace('</body>','<script src="/harness.js"></script></body>');
    res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(data);
  }catch{res.writeHead(404);res.end();}
}).listen(8876,'127.0.0.1',()=>console.log('Climate regression check: http://127.0.0.1:8876'));
