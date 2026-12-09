const {test,expect}=require('@playwright/test');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'index.html')).href;
test('measurement lifecycle and backup',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 const nav=n=>page.locator('#nav').getByRole('button',{name:n,exact:true}).click();
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-test-v1')));
 const date=n=>{let d=new Date();d.setDate(d.getDate()-n);return d.toISOString().slice(0,10)};
 const add=async(n,w,wa)=>{await page.locator('#bodyDate').fill(date(n));await page.locator('#body_weight').fill(String(w));if(wa)await page.locator('#body_waist').fill(String(wa));await page.getByRole('button',{name:'Save measurement',exact:true}).click()};
 await nav('Progress');await expect(page.getByRole('heading',{name:'Body measurements',exact:true})).toBeVisible();
 await add(0,173);expect((await state()).measurements[0]).toEqual({date:date(0),weight:173});
 await add(60,180,35);await add(400,185,36);
 await expect(page.getByText('Since first: -12 lb',{exact:false})).toBeVisible();
 for(const [label,count] of [['30 days',1],['90 days',2],['1 year',2],['All time',3]]){await page.getByRole('button',{name:label,exact:true}).click();await expect(page.getByText(count+' entries in selected range.',{exact:false})).toBeVisible()}
 await page.locator('select').filter({has:page.locator('option[value="waist"]')}).selectOption('waist');
 await expect(page.getByRole('img',{name:'Measurement trend chart'})).toBeVisible();
 await page.locator('#bodyGoal').fill('34');await page.getByRole('button',{name:'Save target'}).click();expect((await state()).measurementGoals.waist).toBe(34);
 await page.locator('#bodyGoal').fill('');await page.getByRole('button',{name:'Save target'}).click();expect((await state()).measurementGoals.waist).toBeUndefined();
 await page.getByRole('button',{name:'Edit',exact:true}).first().click();await page.locator('#body_weight').fill('172');await page.getByRole('button',{name:'Save measurement'}).click();expect((await state()).measurements[0].weight).toBe(172);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).first().click();expect((await state()).measurements).toHaveLength(2);
 await page.reload();await nav('Progress');expect((await state()).measurements).toHaveLength(2);
 await nav('Settings');const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const file=await (await download).path();
 const before=await state();await page.evaluate(()=>localStorage.removeItem('stronger-test-v1'));await page.reload();await nav('Settings');page.once('dialog',d=>d.accept());await page.locator('input[type=file]').setInputFiles(file);await expect.poll(async()=>{const s=await state();return s?{...s,readiness:s.readiness??null}:null}).toEqual({...before,readiness:before.readiness??null});
 await nav('Workouts');await nav('Library');await nav('History');await nav('Progress');expect(errors).toEqual([]);
});

test('offline coach recommendations and safety',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 await page.getByRole('button',{name:'Open coach',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your coach',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Weekly plan',exact:true}).click();
 await expect(page.locator('#coachAnswer')).toContainText('3 flexible movement days');
 await page.getByRole('button',{name:'Exercise substitutions',exact:true}).click();
 await expect(page.locator('#coachAnswer')).toContainText('wall push-ups');
 await page.locator('#coachInput').fill('I have chest pain');
 await page.getByRole('button',{name:'Ask coach',exact:true}).click();
 await expect(page.locator('#coachAnswer')).toContainText('urgent medical care');
 await page.getByRole('button',{name:'Update readiness',exact:true}).click();
 await page.getByRole('button',{name:'A little sore',exact:true}).click();
 await page.getByRole('button',{name:'Open coach',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Today’s recommendation'}).locator('..')).toContainText('Rest is a valid choice');
 await page.getByRole('button',{name:'Open suggested workout'}).click();
 await expect(page.getByText('Mobility & recovery',{exact:true}).first()).toBeVisible();
 expect(errors).toEqual([]);
});
