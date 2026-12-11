const {test,expect}=require('@playwright/test');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
let server,url,release,workerRequests,workerRequested;
test.beforeEach(async()=>{
 release=1;
 workerRequests=0;
 workerRequested=()=>{};
 server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
  const full=path.join(root,name);
  if(!fs.existsSync(full)||!fs.statSync(full).isFile()){res.writeHead(404).end();return}
  res.setHeader('Cache-Control','no-cache');
  const type={'.html':'text/html','.js':'application/javascript','.json':'application/json','.png':'image/png'}[path.extname(full)];
  if(type)res.setHeader('Content-Type',type);
  if(name==='sw.js'){
   workerRequests++;workerRequested();
   return res.end(fs.readFileSync(full,'utf8').replaceAll('v122','v122-test'+release));
  }
  if(name==='index.html')return res.end(fs.readFileSync(full,'utf8').replaceAll('v1.2.2','v1.2.'+(release+21)));
  return res.end(fs.readFileSync(full));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 url='http://127.0.0.1:'+server.address().port+'/';
});
test.afterEach(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))});
async function start(page){
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{
  const base=setInterval;
  window.runDailyCheck=null;
  window.setInterval=(fn,delay,...args)=>delay===86400000?(window.runDailyCheck=fn,0):base(fn,delay,...args);
 });
 await page.goto(url);
 await page.waitForFunction(()=>navigator.serviceWorker.controller&&window.runDailyCheck);
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.22')).toBeVisible();
}
const waitForCheck=async (page,trigger)=>{
 let timer;
 const requested=new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(new Error('Service worker script was not requested')),5000);
  workerRequested=resolve;
 });
 try{await Promise.all([page.evaluate(trigger),requested])}finally{clearTimeout(timer);workerRequested=()=>{}}
};
test('checks within a day on foreground and applies an idle update without losing data',async({page,context})=>{
 await start(page);
 await page.evaluate(()=>{
  data.goal=6;save();
  localStorage.setItem('stronger-update-test',String(Date.now()));
 });
 release=2;
 await waitForCheck(page,()=>document.dispatchEvent(new Event('visibilitychange')));
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.23')).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-v1')).goal)).toBe(6);
 await context.setOffline(true);
 await page.reload();
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.23')).toBeVisible();
});
test('daily fallback does not interrupt a workout; manual check and apply preserve history',async({page})=>{
 await start(page);
 await page.getByRole('button',{name:'Start workout',exact:true}).click();
 await expect(page.locator('.session-controls')).toBeVisible();
 release=2;
 await waitForCheck(page,()=>window.runDailyCheck());
 await expect.poll(async()=>await page.evaluate(async()=>(await caches.keys()).some(key=>key.endsWith('test2')))).toBe(true);
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.22')).toBeVisible();
 await expect(page.locator('.session-controls')).toBeVisible();
 // End through the application's own workflow, then check and apply from Settings.
 await page.evaluate(()=>finish());
 await page.locator('#nav').getByRole('button',{name:'Settings',exact:true}).click();
 const panel=page.locator('details.compact-panel').filter({hasText:'App updates'});
 if(await panel.count()&&!(await panel.evaluate(e=>e.open)))await panel.locator(':scope > summary').click();
 await expect(page.getByRole('button',{name:'Apply update'})).toBeEnabled();
 const before=await page.evaluate(()=>localStorage.getItem('stronger-v1'));
 await page.getByRole('button',{name:'Check for updates'}).click();
 await page.getByRole('button',{name:'Apply update'}).click();
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.23')).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('stronger-v1'))).toBe(before);
});
test('a waiting update does not reload or clear an unsaved outside workout',async({page})=>{
 await start(page);
 await page.locator('#nav').getByRole('button',{name:'Workouts',exact:true}).click();
 await page.locator('#outsideText').evaluate(e=>e.closest('details').open=true);
 await page.locator('#outsideText').fill('Evening walk');
 release=2;
 await waitForCheck(page,()=>window.dispatchEvent(new Event('pageshow')));
 await expect.poll(async()=>await page.evaluate(async()=>(await caches.keys()).some(key=>key.endsWith('test2')))).toBe(true);
 await expect(page.locator('#outsideText')).toHaveValue('Evening walk');
 await expect(page.getByText('STRONGER EVERY DAY · v1.2.22')).toBeVisible();
});
