const {test,expect}=require('@playwright/test');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve(__dirname,'index.html')).href;
async function openPanel(page,name){const p=page.locator('details.compact-panel').filter({has:page.locator('summary > h2').getByText(name,{exact:true})}).first();if(await p.count()&&!(await p.evaluate(e=>e.open)))await p.locator(':scope > summary').click();}
async function reveal(locator){await locator.evaluate(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&!p.open)p.querySelector(':scope > summary').click()});}
test('measurement lifecycle and backup',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 const nav=n=>page.locator('#nav').getByRole('button',{name:n,exact:true}).click();
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-test-v1')));
 const date=n=>{let d=new Date();d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const add=async(n,w,wa)=>{await reveal(page.locator('#bodyDate'));await page.locator('#bodyDate').fill(date(n));await page.locator('#body_weight').fill(String(w));if(wa)await page.locator('#body_waist').fill(String(wa));await page.getByRole('button',{name:'Save measurement',exact:true}).click()};
 await nav('Progress');await expect(page.getByRole('heading',{name:'Body measurements',exact:true})).toBeVisible();
 await add(0,173);expect((await state()).measurements[0]).toEqual({date:date(0),weight:173});
 await add(60,180,35);await add(400,185,36);
 await reveal(page.getByText('Since first: -12 lb',{exact:false}));await expect(page.getByText('Since first: -12 lb',{exact:false})).toBeVisible();
 for(const [label,count] of [['30 days',1],['90 days',2],['1 year',2],['All time',3]]){await page.getByRole('button',{name:label,exact:true}).click();await expect(page.getByText(count+' entries in selected range.',{exact:false})).toBeVisible()}
 await page.locator('select').filter({has:page.locator('option[value="waist"]')}).selectOption('waist');
 await expect(page.getByRole('img',{name:'Measurement trend chart'})).toBeVisible();
 await page.locator('#bodyGoal').fill('34');await page.getByRole('button',{name:'Save target'}).click();expect((await state()).measurementGoals.waist).toBe(34);
 await page.locator('#bodyGoal').fill('');await page.getByRole('button',{name:'Save target'}).click();expect((await state()).measurementGoals.waist).toBeUndefined();
 await reveal(page.getByRole('button',{name:'Edit',exact:true,includeHidden:true}).first());await page.getByRole('button',{name:'Edit',exact:true}).first().click();await reveal(page.locator('#body_weight'));await page.locator('#body_weight').fill('172');await page.getByRole('button',{name:'Save measurement'}).click();expect((await state()).measurements[0].weight).toBe(172);
 await reveal(page.getByRole('button',{name:'Delete',exact:true,includeHidden:true}).first());page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Delete',exact:true}).first().click();expect((await state()).measurements).toHaveLength(2);
 await page.reload();await nav('Progress');expect((await state()).measurements).toHaveLength(2);
 await nav('Settings');await openPanel(page,'Your data');const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const file=await (await download).path();
 const before=await state();await page.evaluate(()=>localStorage.removeItem('stronger-test-v1'));await page.reload();await nav('Settings');await openPanel(page,'Your data');page.once('dialog',d=>d.accept());await page.locator('input[type=file]').setInputFiles(file);await expect.poll(async()=>{const s=await state();return s?{...s,readiness:s.readiness??null}:null}).toEqual({...before,readiness:before.readiness??null,food:before.food??{days:{},saved:[],waterGoal:8},weekPlans:before.weekPlans??{}});
 await nav('Workouts');await nav('Library');await nav('History');await nav('Progress');expect(errors).toEqual([]);
});

test('offline coach recommendations and safety',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 await openPanel(page,'Your personal coach');await page.getByRole('button',{name:'Open coach',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Your coach',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Ask the coach'})).toHaveCount(0);
 await expect(page.getByRole('progressbar',{name:'Coach weekly goal'})).toBeVisible();
 await reveal(page.getByRole('button',{name:'Update readiness',exact:true,includeHidden:true}));await page.getByRole('button',{name:'Update readiness',exact:true}).click();
 await page.getByRole('button',{name:'A little sore',exact:true}).click();
 await openPanel(page,'Your personal coach');await page.getByRole('button',{name:'Open coach',exact:true}).click();
 await openPanel(page,'Today’s recommendation');await expect(page.getByRole('heading',{name:'Today’s recommendation'}).locator('../..')).toContainText('Rest is a valid choice');
 await reveal(page.getByRole('button',{name:'Open suggested workout',includeHidden:true}));await page.getByRole('button',{name:'Open suggested workout'}).click();
 await reveal(page.getByText('Mobility & recovery',{exact:true}).first());await expect(page.getByText('Mobility & recovery',{exact:true}).first()).toBeVisible();
 expect(errors).toEqual([]);
});

test('mobile workout controls and history persistence',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);
 await page.getByRole('button',{name:'Start workout',exact:true}).click();
 const controls=page.locator('.session-controls');
 await expect(controls).toBeVisible();
 const before=await controls.boundingBox();
 await page.getByRole('button',{name:'Exercise complete / rest',exact:true}).click();
 await page.getByRole('button',{name:'Next exercise / skip rest',exact:true}).click();
 const after=await controls.boundingBox();
 expect(Math.abs(before.y-after.y)).toBeLessThanOrEqual(4);
 await page.locator('#effort').selectOption('Comfortable');
 await page.getByRole('button',{name:'Save and finish early',exact:true}).click();
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-test-v1')));
 await expect.poll(async()=> (await state()).history.length).toBe(1);
 expect((await state()).history[0].effort).toBe('Comfortable');
 expect((await state()).history[0].status).toBe('Partial');
 await page.reload();
 expect((await state()).history).toHaveLength(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});

test('expanded library respects equipment and difficulty',async({page})=>{
 await page.goto(url);
 const result=await page.evaluate(()=>{
 const checks=[];
 for(const level of ['Gentle','Beginner','Intermediate'])for(const eq of ['Either','Bodyweight','Home','Mat','Free weights','Gym']){
 diff=level;equipment=eq;
 for(const a of Object.keys(library))for(const e of pool(a)){
 checks.push(['Gentle','Beginner','Intermediate'].indexOf(exerciseLevel(e))<=['Gentle','Beginner','Intermediate'].indexOf(level));
 if(eq==='Bodyweight')checks.push(exerciseEquipment(e)==='Bodyweight');
 if(eq!=='Gym')checks.push(exerciseEquipment(e)!=='Gym equipment');
 }
 }
 diff='Beginner';equipment='Gym';
 return {valid:checks.every(Boolean),gym:pool('Gym').length,count:allExercises().length};
 });
 expect(result.valid).toBe(true);expect(result.gym).toBe(4);expect(result.count).toBeGreaterThan(35);
});

test('weekly planner persists edits and counts completed days',async({page})=>{
 await page.goto(url);
 await expect(page.getByRole('heading',{name:'Your week',exact:true})).toBeVisible();
 await reveal(page.getByLabel('Workout days per week'));await page.getByLabel('Workout days per week').selectOption('4');
 await reveal(page.getByLabel('Plan Monday'));await page.getByLabel('Plan Monday').selectOption('2');
 await page.reload();
 await expect(page.getByLabel('Plan Monday')).toHaveValue('2');
 await expect(page.getByLabel('Workout days per week')).toHaveValue('4');
 await page.evaluate(()=>{data.history.push({date:new Date().toISOString(),status:'Completed',name:'Test',mins:10},{date:new Date().toISOString(),status:'Completed',name:'Test 2',mins:10});save();render()});
 await openPanel(page,'Your week');await expect(page.getByText('1 of 4 active days',{exact:true})).toBeVisible();
});

test('food diary persists and restores with weekly plan',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:390,height:844});await page.goto(url);
 const nav=n=>page.locator('#nav').getByRole('button',{name:n,exact:true}).click();
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-test-v1')));
 await reveal(page.getByLabel('Plan Monday'));await page.getByLabel('Plan Monday').selectOption('2');
 await nav('Nutrition');
 await page.locator('#foodText').fill('Eggs and toast');
 await page.getByRole('button',{name:'Save entry',exact:true}).click();
 await reveal(page.getByRole('button',{name:'Save meal',exact:true,includeHidden:true}));await page.getByRole('button',{name:'Save meal',exact:true}).click();
 await reveal(page.getByRole('button',{name:'+ Glass',exact:true,includeHidden:true}));await page.getByRole('button',{name:'+ Glass',exact:true}).click();
 await reveal(page.locator('#foodNotes'));await page.locator('#foodNotes').fill('Felt energized');
 await page.getByRole('button',{name:'Save notes',exact:true}).click();
 await page.reload();await nav('Nutrition');
 await reveal(page.getByText('Eggs and toast',{exact:true}).first());await expect(page.getByText('Eggs and toast',{exact:true}).first()).toBeVisible();
 await expect(page.locator('#foodNotes')).toHaveValue('Felt energized');
 await reveal(page.getByRole('button',{name:'Log again',exact:true,includeHidden:true}));await page.getByRole('button',{name:'Log again',exact:true}).click();
 const before=await state();
 expect(Object.values(before.food.days)[0].meals).toHaveLength(2);
 expect(Object.values(before.food.days)[0].water).toBe(1);
 await nav('Settings');await openPanel(page,'Your data');const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const file=await (await download).path();
 await page.evaluate(()=>localStorage.removeItem('stronger-test-v1'));await page.reload();await nav('Settings');await openPanel(page,'Your data');page.once('dialog',d=>d.accept());await page.locator('input[type=file]').setInputFiles(file);
 await expect.poll(async()=> (await state())?.food).toEqual(before.food);
 expect((await state()).weekPlans).toEqual(before.weekPlans);
 await nav('Nutrition');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});

test('strength progression respects recovery and tracks bodyweight',async({page})=>{
 await page.goto(url);
 const result=await page.evaluate(()=>{
 const day=n=>new Date(Date.now()-n*86400000).toISOString();
 data.history=[{date:day(5),status:'Completed',effort:'Comfortable',performance:[{name:'Wall push-up',reps:5,weight:0}]},{date:day(3),status:'Completed',effort:'Easy',performance:[{name:'Wall push-up',reps:6,weight:0}]}];
 mood='good';data.readiness=null;
 const advice=strengthAdvice('Wall push-up'),html=strengthHTML();
 mood='sore';const recovery=strengthAdvice('Wall push-up');
 return {advice,html,recovery,previous:strengthPrevious('Wall push-up')};
 });
 expect(result.advice).toContain('one extra rep');
 expect(result.recovery).toContain('Recovery first');
 expect(result.html).toContain('All-time best');
 expect(result.html).toContain('6 reps');
 expect(result.previous).toContain('Bodyweight / no added weight');
});

test('milestones count distinct days and comparable strength improvements',async({page})=>{
 await page.goto(url);
 const result=await page.evaluate(()=>{
 const day=n=>new Date(Date.now()-n*86400000).toISOString();
 const entry=(n,reps,status='Completed')=>({date:day(n),status,mins:10,performance:[{name:'Wall push-up',reps,weight:0}]});
 data.history=[entry(10,5),entry(10,6),entry(2,7),entry(1,20,'Partial')];
 return milestoneStats();
 });
 expect(result.sessions).toBe(3);expect(result.days).toBe(2);expect(result.improved).toBe(1);
 await page.locator('#nav').getByRole('button',{name:'Progress',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Milestones',exact:true})).toBeVisible();
});

test('glute library and training programs produce valid editable circuits',async({page})=>{
 await page.goto(url);
 const result=await page.evaluate(()=>{
 mood='good';data.readiness=null;data.history=[];
 const recipes=programCatalog.map((p,i)=>programRecipe(i,p.weeks));
 return {glutes:library.Glutes.length,valid:recipes.every(validRecipe),rounds:recipes[0].rounds,first:programRecipe(0,1).rounds,perSide:recipes[0].overrides['Clamshells']};
 });
 expect(result.glutes).toBe(12);expect(result.valid).toBe(true);expect(result.rounds).toBe(2);expect(result.first).toBe(1);expect(result.perSide).toContain('per side');
 await page.locator('#nav').getByRole('button',{name:'Workouts',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Training programs',exact:true})).toBeVisible();
 await reveal(page.getByRole('button',{name:'Load workout',exact:true,includeHidden:true}).first());await page.getByRole('button',{name:'Load workout',exact:true}).first().click();
 await expect(page.locator('#routineName')).toHaveValue('Gentle glutes · Week 1');
});

test('workout panels collapse and preserve state',async({page})=>{await page.goto(url);await page.locator('#nav').getByRole('button',{name:'Workouts',exact:true}).click();const panels=page.locator('details.compact-panel');await expect(panels).toHaveCount(5);await expect(page.locator('details.compact-panel[open]')).toHaveCount(0);await openPanel(page,'Build a circuit');await expect(page.getByRole('button',{name:'Glutes',exact:true})).toBeVisible();await page.getByRole('button',{name:'Glutes',exact:true}).click();await expect(page.getByRole('button',{name:'Glutes',exact:true})).toBeVisible();});

test('activity dashboard counts completed days and filters logged minutes',async({page})=>{await page.setViewportSize({width:390,height:844});await page.goto(url);const stats=await page.evaluate(()=>{const d=n=>new Date(Date.now()-n*86400000).toISOString();data.history=[{date:d(0),status:'Completed',mins:10},{date:d(0),status:'Completed',mins:5},{date:d(1),status:'Partial',mins:3},{date:d(40),status:'Completed',mins:20}];return [activityStats(7),activityStats(0)].map(({rows,...x})=>x)});expect(stats).toEqual([{sessions:3,completed:2,days:1,minutes:18},{sessions:4,completed:3,days:2,minutes:38}]);await page.locator('#nav').getByRole('button',{name:'Progress',exact:true}).click();await expect(page.locator('.activity-grid')).toBeVisible();await page.getByRole('button',{name:'Activity All time',exact:true}).click();await expect(page.locator('.activity-grid')).toContainText('38');await openPanel(page,'Activity trend');await expect(page.getByRole('img',{name:'Workout minutes trend'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);});

test('enhanced coach prioritizes recovery and counts weekly active days',async({page})=>{await page.goto(url);const result=await page.evaluate(()=>{data.history=[];data.readiness=null;mood='good';const initial=coachPlan();data.history=[{date:new Date().toISOString(),status:'Completed',mins:10,routineIndex:0},{date:new Date().toISOString(),status:'Completed',mins:5,routineIndex:0}];const today=coachPlan();mood='sore';const recovery=coachPlan();return {initial,today,recovery}});expect(result.initial.i).toBe(0);expect(result.today.i).toBe(1);expect(result.today.days).toBe(1);expect(result.recovery.i).toBe(1);expect(result.recovery.reason).toContain('Rest is a valid choice');await page.evaluate(()=>go('Coach'));await expect(page.getByRole('heading',{name:'Today’s recommendation'})).toBeVisible();await expect(page.getByRole('progressbar',{name:'Coach weekly goal'})).toBeVisible();});

test('library groups every exercise by difficulty and sorts by equipment',async({page})=>{await page.goto(url);const valid=await page.evaluate(()=>Object.values(library).every(items=>{let levels=['Gentle','Beginner','Intermediate'],order=['Bodyweight','Mat','Free weights','Gym equipment'];let rank=e=>{let i=order.indexOf(exerciseEquipment(e));return i<0?order.length:i};let groups=levels.map(l=>librarySorted(items,l));return groups.flat().length===items.length&&groups.every(g=>g.every((e,i)=>!i||rank(g[i-1])<=rank(e)))}));expect(valid).toBe(true);await page.evaluate(()=>go('Library'));await openPanel(page,'Glutes');await expect(page.locator('section').filter({has:page.getByRole('heading',{name:'Glutes',exact:true})}).getByText(/^Gentle · /)).toBeVisible();});

test('appearance follows system and persists manual overrides',async({page})=>{await page.emulateMedia({colorScheme:'light'});await page.goto(url);const root=page.locator('html');await expect(root).toHaveAttribute('data-theme','light');await page.emulateMedia({colorScheme:'dark'});await expect(root).toHaveAttribute('data-theme','dark');await expect(root).toHaveCSS('color-scheme','dark');await page.evaluate(()=>go('Settings'));await openPanel(page,'Appearance');await page.locator('#appearance').selectOption('light');await expect(root).toHaveAttribute('data-theme','light');await page.reload();await expect(root).toHaveAttribute('data-theme','light');await page.evaluate(()=>go('Settings'));await openPanel(page,'Appearance');await page.locator('#appearance').selectOption('dark');await page.emulateMedia({colorScheme:'light'});await expect(root).toHaveAttribute('data-theme','dark');await page.reload();await expect(root).toHaveAttribute('data-theme','dark');await page.evaluate(()=>go('Settings'));await openPanel(page,'Appearance');await page.locator('#appearance').selectOption('system');await expect(root).toHaveAttribute('data-theme','light');await page.emulateMedia({colorScheme:'dark'});await expect(root).toHaveAttribute('data-theme','dark');});

 test('all exercise guides are complete and text only',async({page})=>{await page.goto(url);const result=await page.evaluate(()=>allExercises().map(e=>{const d=document.createElement('div');d.innerHTML=exerciseGuide(e[0]);return {name:e[0],complete:['Starting position:','How to perform','Breathing:','Form and common mistakes:','Muscles worked:','Easier option:','Safety:'].every(t=>d.textContent.includes(t))&&!!d.querySelector('details.guide ol li'),art:!!d.querySelector('img,svg,canvas,.poses')}}));expect(result.length).toBeGreaterThanOrEqual(52);expect(result.filter(x=>!x.complete||x.art)).toEqual([]);await page.evaluate(()=>go('Library'));await expect(page.locator('details.guide img,details.guide svg')).toHaveCount(0);});

test('narrow navigation and canceled backup restore',async({page})=>{await page.setViewportSize({width:320,height:640});await page.goto(url);const nav=page.getByRole('navigation',{name:'Main navigation'});await expect(nav.getByRole('button',{name:'Home',exact:true})).toHaveAttribute('aria-current','page');await nav.getByRole('button',{name:'Settings',exact:true}).click();await expect(nav.getByRole('button',{name:'Settings',exact:true})).toHaveAttribute('aria-current','page');expect(await nav.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.dismiss()});await page.evaluate(()=>restore(undefined));expect(dialogs).toBe(0);});

test('outside workout text is saved with regular history and milestones',async({page})=>{await page.goto(url);await page.evaluate(()=>go('Workouts'));await openPanel(page,'Log a workout');await page.locator('#outsideText').fill('Walked for 30 minutes');await page.getByRole('button',{name:'Save workout',exact:true}).click();await openPanel(page,'Outside workout');await expect(page.getByText('Walked for 30 minutes',{exact:true})).toBeVisible();let saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('stronger-test-v1')).history);expect(saved).toHaveLength(1);expect(saved[0]).toMatchObject({manual:true,notes:'Walked for 30 minutes',status:'Completed',mins:0});expect(await page.evaluate(()=>milestoneStats().sessions)).toBe(1);await page.reload();await page.evaluate(()=>go('History'));await openPanel(page,'Outside workout');await expect(page.getByText('Walked for 30 minutes',{exact:true})).toBeVisible();});

test('food diary preserves multiline meals and saved meals',async({page})=>{await page.goto(url);await page.evaluate(()=>go('Nutrition'));const meal='tacos\nsalsa\npizza';await page.locator('#foodText').fill(meal);await page.getByRole('button',{name:'Save entry',exact:true}).click();await reveal(page.locator('.meal-text').first());await expect(page.locator('.meal-text').first()).toHaveCSS('white-space','pre-wrap');expect(await page.locator('.meal-text').first().textContent()).toBe(meal);await page.getByRole('button',{name:'Save meal',exact:true}).click();await page.reload();await page.evaluate(()=>go('Nutrition'));await openPanel(page,'Saved meals');await expect(page.locator('.meal-text').last()).toHaveCSS('white-space','pre-wrap');expect(await page.locator('.meal-text').last().textContent()).toBe(meal);});

test('food diary export filters dates and preserves multiline text safely',async({page})=>{
 await page.goto(url);
 const result=await page.evaluate(()=>{
  foodStore().days={'2026-01-01':{meals:[{type:'Breakfast',text:'old',photo:''}],water:1,notes:''},'2026-02-01':{meals:[{type:'Lunch',text:'tacos\nsalsa\npizza',photo:''}],water:3,notes:'=1+1'},'2026-02-02':{meals:[],water:0,notes:''}};
  const rows=foodExportRows('custom','2026-02-01','2026-02-28');
  return {dates:rows.map(r=>r[0]),csv:foodExportCSVText(rows),report:foodExportReport(rows,false),all:foodExportRows('all').length};
 });
 expect(result.dates).toEqual(['2026-02-01']);expect(result.all).toBe(2);
 expect(result.csv).toContain('"tacos\nsalsa\npizza"');expect(result.csv).toContain('"\'=1+1"');
 expect(result.report).toContain('tacos\nsalsa\npizza');expect(result.report).not.toContain('2026-01-01');
 await page.evaluate(()=>go('Nutrition'));await openPanel(page,'Export food diary');
 await page.locator('#diaryRange').selectOption('custom');await expect(page.locator('#diaryFrom')).toBeVisible();
});
