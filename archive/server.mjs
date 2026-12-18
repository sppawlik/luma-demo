import http from 'node:http'
import {readFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
import {chromium} from 'playwright'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const port=Number(process.env.PORT||4178), base='http://127.0.0.1:'+port
const token=()=>randomBytes(18).toString('hex')
const words=['Runoff','Precipitation','Evaporation','Condensation'], key=[2,3,1,0]
const rooms=new Map()
const files={'/':'public/index.html','/app.js':'public/app.js','/style.css':'public/style.css','/water.svg':'public/water.svg','/icons.js':'node_modules/lucide/dist/umd/lucide.min.js'}
for(const f of ['dm-sans','fraunces'])files['/'+f+'.woff2']='node_modules/@fontsource-variable/'+f+'/files/'+f+'-latin-wght-normal.woff2'
function state(r,teacher){
 return {words,answers:r.answers,checked:r.checked,teacher,online:[...r.clients.values()].some(t=>!t),correct:r.checked?r.answers.map((v,i)=>v===key[i]):null,...(teacher?{key}:{})}
}
function broadcast(r){for(const [res,t] of r.clients)res.write('data: '+JSON.stringify(state(r,t))+'\n\n')}
setInterval(()=>{for(const [id,r] of rooms)if(!r.clients.size&&Date.now()-r.last>86400000)rooms.delete(id)},600000).unref()
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')
 function end(data,status=200,type='application/json'){res.writeHead(status,{'Content-Type':type});res.end(type==='application/json'?JSON.stringify(data):data)}
 try{
 const path=new URL(req.url,base).pathname
 if(Object.hasOwn(files,path))return end(await readFile(files[path]),200,({js:'text/javascript',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2'})[path.split('.').pop()]||'text/html; charset=utf-8')
 if(req.method!=='POST' || req.headers['content-type']!=='application/json')return end({},404)
 let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)return end({},413)}
 const {id,auth,slot,value,invite}=JSON.parse(body)
 if(path==='/new'){
 const id=token(),auth=token()
 rooms.set(id,{auth,last:Date.now(),answers:Array(4).fill(null),clients:new Map(),checked:false})
 return end({id,auth})
 }
 const r=rooms.get(id)
 if(!r)return end({},410)
 if(path==='/join'&&invite&&invite===r.invite){delete r.invite;r.student=token();return end({id,auth:r.student})}
 const teacher=auth===r.auth
 if(!teacher&&(!auth||auth!==r.student))return end({},403)
 r.last=Date.now()
 if(path==='/watch'){
 res.writeHead(200,{'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
 r.clients.set(res,teacher);res.on('close',()=>{r.clients.delete(res);broadcast(r)});broadcast(r);return
 }
 if(path==='/state')return end(state(r,teacher))
 if(path==='/move'&&Number.isInteger(slot)&&slot>=0&&slot<4&&(value===null||Number.isInteger(value)&&words[value])){
 const prev=r.answers.indexOf(value)
 if(prev>=0&&value!==null)r.answers[prev]=r.answers[slot]
 r.answers[slot]=value;r.checked=false
 }else if(!teacher)return end({},403)
 else if(path==='/invite'){r.invite=token();return end({invite:r.invite})}
 else if(path==='/check'&&!r.answers.includes(null))r.checked=!r.checked
 else if(path==='/reset'){r.answers.fill(null);r.checked=false}
 else if(path==='/pdf'){
 const snapshot=state(r,true)
 const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
 try{
 const page=await browser.newPage()
 await page.addInitScript(s=>window.printData=s,snapshot)
 await page.goto(base);await page.waitForSelector('.slot');await page.evaluate(()=>document.fonts.ready)
 const pdf=await page.pdf({format:'A4',landscape:true,printBackground:true})
 res.setHeader('Content-Disposition','attachment; filename="water-cycle.pdf"');return end(pdf,200,'application/pdf')
 }finally{await browser.close()}
 }else return end({},400)
 broadcast(r);end(state(r,teacher))
 }catch(err){console.error(err.message);if(!res.headersSent)end({},500)}
}).listen(port,'127.0.0.1',()=>console.log(base))
