import fs from 'fs';
import {fileURLToPath} from 'url';
import {dirname,join} from 'path';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const src=fs.readFileSync(join(root,'app.js'),'utf8');
const m=src.match(/\/\* === SEARCH_ALIAS_START === \*\/([\s\S]*?)\/\* === SEARCH_ALIAS_END === \*\//);
if(!m) throw new Error('SEARCH_ALIAS block not found in app.js');
const reEsc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const fn=new Function('reEsc',m[1]+';return {SEARCH_ALIASES,aliasFor,aliasWordRe,aliasDishRe,aliasVenue};');
const A=fn(reEsc);
const data=JSON.parse(fs.readFileSync(join(root,'data.json'),'utf8'));
data.forEach((v,i)=>v.id=i);
const menus=JSON.parse(fs.readFileSync(join(root,'menus.json'),'utf8')).m;
let pass=0,fail=0;
const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL',n)}};

ok(!!A.aliasFor('neck'),'neck triggers alias');
ok(!!A.aliasFor('Neck'),'Neck case-insensitive');
ok(!!A.aliasFor('neck m'),'partial neck m');
ok(!!A.aliasFor('neck meat'),'neck meat');
ok(!!A.aliasFor('neckmeat'),'neckmeat');
ok(!A.aliasFor('nec'),'nec too short');
ok(!A.aliasFor('necklace'),'necklace is not an alias');
ok(!A.aliasFor('v-neck'),'v-neck is not an alias');
ok(!A.aliasFor('burger'),'burger stays a normal query');
ok(!A.aliasFor('indian'),'indian is not an alias key');
ok(!A.aliasFor('curry'),'curry is not an alias key');

const a=A.aliasFor('neck meat');
ok(!!a&&A.aliasVenue({name:'Chaska Indian Restaurant',cu:'Halal, Indian, Fusion'},a),'Chaska is a venue hit');
ok(A.aliasVenue({name:'Saffron Lounge'},a),'Saffron Lounge is a venue hit');
ok(A.aliasVenue({name:'Mint Indian Bistro'},a),'Mint Indian by name');
ok(A.aliasVenue({name:'Taste of India'},a),'Taste of India by name');
ok(A.aliasVenue({cu:'Pakistani, Grill'},a),'Pakistani cuisine field');
ok(!A.aliasVenue({name:'Indiana Cafe',cu:'American'},a),'Indiana is not India');
ok(!A.aliasVenue({name:'Tommy Bahama Marlin Bar'},a),'Tommy Bahama is not a venue hit');
ok(!A.aliasVenue({name:'Weera Thai',cu:'Thai'},a),'Thai restaurant is not a cuisine-name hit');
ok(!A.aliasVenue({name:'Lazy Dog'},a),'Lazy Dog is not a venue hit');
ok(!A.aliasVenue({name:'Gordon Ramsay Pub & Grill'},a),'Gordon Ramsay is not a venue hit');
ok(!A.aliasVenue({name:'Sparrow + Wolf'},a),'Sparrow + Wolf is not a venue hit');
ok(!A.aliasVenue({name:'90 Ninety Bar & Grill'},a),'90 Ninety is not a venue hit');
ok(!A.aliasVenue({name:"Nittaya's Secret Kitchen"},a),"Nittaya's is not a cuisine-name hit");
ok(!A.aliasVenue({name:'House of Dutch Pot'},a),'Dutch Pot is not a cuisine-name hit');
ok(!A.aliasVenue({name:'Zaytinya'},a),'Zaytinya is not a cuisine-name hit');
ok(!A.aliasVenue({name:'Azuza Hookah Lounge'},a),'Azuza is not a cuisine-name hit');

const dre=A.aliasDishRe(a);
ok(dre.test('Chicken Tikka Masala'),'tikka masala dish');
ok(dre.test('Tikka Masala Meatballs'),'tikka masala meatballs dish');
ok(dre.test('Naan Bread Bruschetta'),'naan dish');
ok(dre.test('Chicken Kebabs'),'kebab dish at an Indian/Pakistani venue');
ok(dre.test('Yellow Curry'),'curry dish at an Indian/Pakistani venue');
ok(dre.test('Butter Chicken'),'butter chicken dish');
ok(dre.test('Seekh Kebab'),'seekh kebab dish');
ok(!dre.test('Marina Del Mar V-Neck Sweatshirt'),'v-neck merch is not a dish');
ok(!dre.test('Funnel Neck Full-Zip Jacket'),'neck jacket is not a dish');
ok(!dre.test('Bateau-Neck Sweater'),'bateau-neck is not a dish');

function scan(q){
  const alias=A.aliasFor(q);if(!alias)return null;
  const dre=A.aliasDishRe(alias);
  const res=[];
  data.forEach(v=>{
    if(!A.aliasVenue(v,alias))return;
    let score=10,hits=[];
    (v.items||[]).forEach(i=>{if(i.q!=='meta'&&dre.test(i.name))hits.push(i.name)});
    const M=menus[v.id];
    if(M)['f','d'].forEach(t=>{(M[t]||[]).forEach(s=>{(s[1]||[]).forEach(it=>{if(dre.test(it[0]))hits.push(it[0])})})});
    if(hits.length)score+=5;
    res.push({v,score,hits});
  });
  return res;
}
const res=scan('neck meat');
const neck=scan('neck');
ok(res&&neck&&res.length===neck.length,'neck and neck meat return the same spots');
ok(res.length===2,'exactly two spots in current data');
ok(res.some(x=>x.v.name==='Chaska Indian Restaurant'),'results include Chaska');
ok(res.some(x=>x.v.name==='Saffron Lounge'),'results include Saffron Lounge');
ok(res.every(x=>A.aliasVenue(x.v,a)),'every result is an Indian/Pakistani venue');
ok(!res.some(x=>x.v.name==='Lazy Dog'),'Lazy Dog excluded');
ok(!res.some(x=>x.v.name==='Gordon Ramsay Pub & Grill'),'Gordon Ramsay excluded');
ok(!res.some(x=>x.v.name==='Sparrow + Wolf'),'Sparrow + Wolf excluded');
ok(!res.some(x=>x.v.name==='90 Ninety Bar & Grill'),'90 Ninety excluded');
ok(!res.some(x=>/weera thai/i.test(x.v.name)),'Weera Thai excluded');
ok(!res.some(x=>/nittaya/i.test(x.v.name)),"Nittaya's excluded");
ok(!res.some(x=>/dutch pot/i.test(x.v.name)),'Dutch Pot excluded');
ok(!res.some(x=>/zaytinya/i.test(x.v.name)),'Zaytinya excluded');
ok(!res.some(x=>/azuza/i.test(x.v.name)),'Azuza excluded');
ok(!res.some(x=>/tommy bahama/i.test(x.v.name)),'Tommy Bahama merch spot excluded');
ok(res.every(x=>!x.hits.some(n=>/neck/i.test(n)&&!dre.test(n))),'no leftover literal-neck item hits');

const burgerAlias=A.aliasFor('burger');
ok(!burgerAlias,'burger does not use the alias path');

ok(A.aliasVenue({name:'Mint Indian Bistro',items:[{q:'priced',name:'Chicken Curry'}]},a),'Mint Indian would be included if present');
const mintHits=['Chicken Curry','Garlic Naan'].filter(n=>dre.test(n));
ok(mintHits.length===2,'South Asian dishes at an Indian venue would be listed');

console.log('alias tests:',pass,'passed,',fail,'failed');
res.sort((a,b)=>b.score-a.score||a.v.id-b.v.id);
const withHits=res.filter(x=>x.hits.length);
const dedup=r=>{const s=new Set();let n=0;r.hits.forEach(h=>{const k=h.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(k&&!s.has(k)){s.add(k);n++}});return n};
console.log('spots',res.length,'with dishes',withHits.length,'unique listed items',withHits.reduce((n,x)=>n+dedup(x),0));
res.forEach(x=>{
  const seen=new Set();const uniq=[];
  x.hits.forEach(h=>{const k=h.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();if(k&&!seen.has(k)){seen.add(k);uniq.push(h)}});
  console.log(`#${x.v.id} ${x.v.name}`+(uniq.length?` (${uniq.length}): ${uniq.join('; ')}`:' (venue only)'));
});
if(fail)process.exit(1);
