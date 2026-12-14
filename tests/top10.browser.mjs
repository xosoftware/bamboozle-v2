// Browser check for #/top10. Needs http://localhost:8799 serving this folder.
import pkg from '/node_modules/playwright-core/index.js';
const { chromium, devices } = pkg;
const b = await chromium.launch({executablePath:'/opt/google/chrome/chrome',args:['--no-sandbox']});
const ctx = await b.newContext({...devices['iPhone 13'],serviceWorkers:'block',geolocation:{latitude:36.1147,longitude:-115.1728},permissions:['geolocation']});
const pg = await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
let pass=0,fail=0;const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL',n)}};
const U='http://127.0.0.1:8799/';
await pg.goto(U+'#/search',{waitUntil:'domcontentloaded'});await pg.waitForSelector('a[href="#/top10"]');
ok(await pg.evaluate(()=>[...document.querySelectorAll('.itemlink b')].map(x=>x.textContent).join('|'))==='Menu items|Top 10','Search page has the Menu items card and a Top 10 card');
await pg.click('a[href="#/top10"]');await pg.waitForSelector('.t10row',{timeout:20000});await pg.waitForTimeout(400);
ok(await pg.evaluate(()=>location.hash)==='#/top10','Top 10 card opens #/top10');
ok(await pg.evaluate(()=>document.querySelector('#tabbar a.on')?.getAttribute('data-tab'))==='search','Search tab stays highlighted');
const chips=await pg.evaluate(()=>[...document.querySelectorAll('[data-tc]')].map(c=>c.getAttribute('data-tc')));
ok(chips.length===17&&['chinese','indian','mediterranean','burgers','cocktails'].every(c=>chips.includes(c)),'17 category chips including the five requested ('+chips.length+')');
const rows=async()=>pg.evaluate(()=>[...document.querySelectorAll('.t10row')].map(r=>({rank:+r.querySelector('.t10rk').textContent,name:r.querySelector('.t10n').textContent,href:r.getAttribute('href'),rt:r.querySelector('.t10rt').textContent})));
let r=await rows();
ok(r.length===10&&r[0].name==='The X Pot','Chinese opens by default with 10 rows, The X Pot first');
ok(r.every(x=>/venue rating|No venue rating yet/.test(x.rt)),'ratings are labeled as venue ratings');
for(const [c,first,n] of [['indian','Marigold Fine Indian Cuisine',10],['burgers','The Parlour',10],['cocktails','Oak and Ivy',10],['vietnamese',null,3],['korean',null,2]]){
  await pg.click('[data-tc="'+c+'"]');await pg.waitForTimeout(350);r=await rows();
  ok(r.length===n&&(!first||r[0].name===first),c+': '+r.length+' rows'+(first?', first '+r[0].name:''));
  ok(r.every((x,i)=>x.rank===i+1),'ranks are 1..'+r.length);
  if(n<10)ok(/Fewer than 10/.test(await pg.textContent('#t10res')),c+': says fewer than 10 spots are in the data');
}
await pg.goto(U+'#/top10?c=burgers',{waitUntil:'domcontentloaded'});await pg.reload({waitUntil:'domcontentloaded'});await pg.waitForSelector('.t10row');await pg.waitForTimeout(400);
ok((await rows())[0].name==='The Parlour','?c=burgers opens the Burgers category');
const href=(await rows())[0].href;await pg.click('.t10row');await pg.waitForTimeout(600);
ok(await pg.evaluate(()=>location.hash)===href&&/^#\/spot\/\d+$/.test(href),'a row opens the venue detail page ('+href+')');
ok(await pg.evaluate(()=>document.body.innerText.includes('Parlour')),'detail page shows the venue');
ok(!errs.length,'no JS errors '+JSON.stringify(errs));
console.log('top10 browser:',pass,'passed,',fail,'failed');await b.close();if(fail)process.exit(1);
