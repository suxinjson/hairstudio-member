// Render only the local edition catalogue. Requires Node.js 22 and Chrome.
import {spawn} from 'node:child_process';
import {mkdir,writeFile,mkdtemp} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
const dir=fileURLToPath(new URL('.',import.meta.url));
const profile=await mkdtemp(resolve(tmpdir(),'member-catalogue-'));
const browser=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
 ['--headless=new','--remote-debugging-pipe','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check','--disable-extensions','--hide-scrollbars','--user-data-dir='+profile,'about:blank'],
 {stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
let count=0,sessionId,buf='';
const calls=new Map();
browser.stdio[4].setEncoding('utf8').on('data',chunk=>{
 const items=(buf+chunk).split('\0');buf=items.pop();
 for(const line of items){const m=JSON.parse(line);if(calls.has(m.id)){calls.get(m.id)(m);calls.delete(m.id)}}
});
function send(method,params={}){
 return new Promise((ok,no)=>{const id=++count;const clock=setTimeout(()=>no(Error(method+' timed out')),90000);
 calls.set(id,m=>{clearTimeout(clock);if(m.error)no(Error(m.error.message));else ok(m.result)});
 browser.stdio[3].write(JSON.stringify({method,params,id,sessionId})+'\0')})
}
async function evaluate(expression){
 const v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(v.exceptionDetails)throw Error(v.exceptionDetails.exception?.description||v.exceptionDetails.text);return v.result.value;
}
const size=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
const snap=async(name)=>{const {data}=await send('Page.captureScreenshot',{format:'png',fromSurface:true});await writeFile(resolve(dir,name+'.png'),Buffer.from(data,'base64'))};
try{
 await mkdir(resolve(dir,'images'),{recursive:true});
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 sessionId=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
 await size(1400,2800);
 await send('Page.enable');
 await send('Page.navigate',{url:pathToFileURL(resolve(dir,'index.html')).href});
 for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,100));if(await evaluate('document.readyState==="complete" && !!document.querySelector("article")'))break}
 const measure='(async()=>{await Promise.all(Array.from(document.images,i=>i.decode()));await document.fonts.ready;await new Promise(requestAnimationFrame)})()';
 await evaluate(measure);
 const h=await evaluate('document.querySelector("main").getBoundingClientRect().bottom');
 await size(1400,Math.ceil(h)); await evaluate(measure); await snap('preview');
 const names=await evaluate('slides.map(s=>s.name)');
 await evaluate('document.querySelector(".intro").remove();main.className="";');
 for(const name of names){
 const [w,h]=await evaluate('main.innerHTML=slides.find(x=>x.name==='+JSON.stringify(name)+').html;[main.firstChild.offsetWidth,main.firstChild.offsetHeight]');
 await size(w,h);await evaluate(measure);
 const errors=await evaluate(`Array.from(main.querySelectorAll('*')).flatMap(e=>Array.from(e.childNodes).filter(n=>n.nodeType===3&&n.textContent.trim()).flatMap(n=>{const r=document.createRange();r.selectNodeContents(n);return Array.from(r.getClientRects()).filter(a=>a.left<0||a.top<0||a.right>innerWidth+1||a.bottom>innerHeight+1).map(()=>n.textContent)}))`);
 if(errors.length)throw Error(name+' clipped '+errors);
 await snap('images/'+name);console.log(name,w,h);
 }
 await size(1080,1500);
 await send('Page.navigate',{url:pathToFileURL(resolve(dir,'brand.html')).href});
 for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,100));if(await evaluate('document.readyState==="complete" && !!document.querySelector(".glyphs")'))break}
 await evaluate(measure);
 await size(1080,await evaluate('document.querySelector("main").offsetHeight'));
 await evaluate(measure);await snap('brand/overview');
 await send('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
 const icons=await evaluate("Array.from(document.querySelectorAll('.glyphs img'),img=>img.getAttribute('src').slice(0,-4))");
 await size(256,256);
 for(const id of icons){
   await evaluate("document.body.innerHTML='<img width=256 height=256 src="+id+".svg>';document.body.style.background='transparent'");
   await evaluate(measure);await snap(id);
 }
 await size(1024,1024);
 for(const mark of ['smile','smile-light']){
   await evaluate('document.body.innerHTML=\'<img width="1024" height="1024" src="brand/'+mark+'.svg">\';document.body.style.background="transparent"');
   await evaluate(measure);await snap('brand/'+mark);
 }
}finally{try{await send('Browser.close')}catch{}browser.kill()}
