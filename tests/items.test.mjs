import fs from 'fs';
import {createRequire} from 'module';
import {fileURLToPath} from 'url';
import {dirname,join} from 'path';
const require=createRequire(import.meta.url);
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const B=require(join(root,'items-engine.js'));
const Chat=require(join(root,'chat-engine.js'));
let pass=0,fail=0;const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL',n)}};
const eq=(a,b,n)=>ok(JSON.stringify(a)===JSON.stringify(b),n+' got '+JSON.stringify(a)+' want '+JSON.stringify(b));

/* ---- price parsing ---- */
const P=B.parsePrice;
eq([P('$4').kind,P('$4').min,P('$4').max],['price',4,4],'$4');
eq([P({range:'$4-6'}).kind,P({range:'$4-6'}).min,P({range:'$4-6'}).max],['range',4,6],'$4-6');
eq([P({range:'$3 - $5',price:3}).min,P({range:'$3 - $5',price:3}).max],[3,5],'$3 - $5');
eq([P({range:'$4–$6'}).min,P({range:'$4–$6'}).max],[4,6],'en dash range');
eq(P('half off').kind,'off','half off is a discount, not a price');
eq(P({range:'1/2 off',off:'half'}).label,'½ off','1/2 off label');
eq(P({range:'$2 off'}).kind,'off','$2 off is a discount');
eq(P({range:'50% off'}).kind,'off','50% off is a discount');
eq(P({off:'bogo'}).label,'BOGO','bogo label');
eq([P({range:'$15 - 3',price:15}).kind,P({range:'$15 - 3',price:15}).min],['price',15],'$15 - 3 means 15 for 3 pieces');
eq([P({range:'$5 each',price:5}).kind,P({range:'$5 each',price:5}).min],['price',5],'$5 each');
eq([P(12.5).kind,P(12.5).label],['price','$12.50'],'number 12.5');
eq(P({price:null}).kind,'none','null price');
eq(P({price:0}).kind,'none','zero price is not a price');
eq(P(undefined).kind,'none','undefined');
ok(B.hasNumeric(P('$4'))&&B.hasNumeric(P({range:'$4-6'}))&&!B.hasNumeric(P('half off'))&&!B.hasNumeric(P({price:null})),'hasNumeric');

/* ---- unverified marking ---- */
ok(B.isUnverified({notes:'Unverified aggregator listing (lasvegashappyhour.net); not shown on the venue site'}),'unverified notes');
ok(B.isUnverified({conf:'UNVERIFIED (aggregator-only)'}),'unverified conf');
ok(!B.isUnverified({conf:'official',notes:'VERIFIED on venue/resort official page'}),'verified is not unverified');
ok(!B.isUnverified({conf:'PARTIALLY VERIFIED'}),'partially verified is not unverified');

/* ---- load data the way the app does (current realDeal, no BAM-10 filter) ---- */
const src=fs.readFileSync(join(root,'app.js'),'utf8');
const s0=src.indexOf('var DEAL_RE='),e0=src.indexOf('\nvar META=');
const realDeal=new Function(src.slice(s0,e0)+';return realDeal;')();
const data=JSON.parse(fs.readFileSync(join(root,'data.json'),'utf8'));
data.forEach((v,i)=>{v.id=i;['hh','br','ln'].forEach(k=>{if(v[k]&&!realDeal(v,k)){v['nv_'+k]=v[k];v[k]=null}})});
const menus=JSON.parse(fs.readFileSync(join(root,'menus.json'),'utf8')).m;
const sigf=JSON.parse(fs.readFileSync(join(root,'item-signals.json'),'utf8')).s;
const photos=JSON.parse(fs.readFileSync(join(root,'photos.json'),'utf8')).venues;
const idx=B.build(data,menus,{signals:sigf});
const STRIP=[36.1147,-115.1728];
const miles=v=>{if(v.lat==null)return null;const R=3958.8,p=Math.PI/180,a=STRIP,dLa=(v.lat-a[0])*p,dLo=(v.lng-a[1])*p,x=Math.sin(dLa/2)**2+Math.cos(a[0]*p)*Math.cos(v.lat*p)*Math.sin(dLo/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
const Q=(q,sort,vo=true,alias=null)=>B.query(idx,{q,data,sort,verifiedOnly:vo,dist:miles,alias});

/* ---- respects the live realDeal rules ---- */
ok(idx.filter(e=>e.src==='deal').every(e=>!!data[e.vid][e.k]),'every deal item belongs to a category that passed realDeal');
ok(idx.every(e=>!(e.src==='deal'&&data[e.vid][e.k]==null)),'no deal item from a nulled category');
const unvE=idx.find(e=>e.src==='deal'&&e.unv&&e.type==='drink'&&/beer/i.test(e.name));
ok(!!unvE,'there is an unverified deal beer to test with');
const unvName=data[unvE.vid].name;
ok(idx.filter(e=>e.vid===unvE.vid&&e.src==='deal'&&e.k===unvE.k).every(e=>e.unv),'every item of an unverified deal category is flagged unverified ('+unvName+')');
ok(!Q('beer','cheap',true).some(r=>r.e===unvE),'verified-only hides an unverified deal item ('+unvName+')');
ok(Q('beer','cheap',false).some(r=>r.e===unvE),'including unverified shows it, tagged');
ok(!idx.some(e=>e.vid===867),'Pinches #867 (HH only as a text line, unverified) contributes no structured item rows');
ok(Q('beer','cheap',true).every(r=>!r.e.unv),'verified-only never returns unverified deal items');
ok(Q('beer','cheap',false).length>Q('beer','cheap',true).length,'unverified toggle adds beer deals');
ok(!idx.some(e=>e.src==='menu'&&/happy\s*hour|\bhh\b/i.test(e.sec||'')),'menu sections named Happy Hour are not treated as menu prices');
ok(!idx.some(e=>/[$|]/.test(e.name)),'no scraped multi-item names');

/* ---- matching ---- */
const beer=Q('beer','cheap');
ok(beer.length>200,'beer has many results ('+beer.length+')');
ok(!beer.some(r=>/root beer|ginger beer|beer[- ]?batter|beer cheese|michelada/i.test(r.e.name)),'beer excludes root beer, ginger beer, beer-battered, beer cheese, michelada');
ok(beer.every(r=>r.e.type!=='food'),'beer results are drinks');
ok(Q('beers','cheap').length===beer.length&&Q('cheapest beer','cheap').length===beer.length&&Q('draft beer','cheap').length>0,'beer, beers and "cheapest beer" agree');
const burger=Q('burger','rated');
ok(burger.length>100&&burger.every(r=>/burger|smash|patty melt/i.test(r.e.name)),'burger results are burgers');
ok(!burger.some(r=>r.e.type==='drink'),'no drinks in burger results');
ok(Q('best burger','rated').length===burger.length,'"best burger" equals burger');
ok(Q('chicken wings','cheap').every(r=>/wing/i.test(r.e.name)&&/chicken/i.test(r.e.name)),'two-word query needs both words');
eq(Q('','cheap'),[],'empty query returns nothing');
eq(Q('cheapest','cheap'),[],'stop words alone return nothing');
ok(Q('margarita','cheap').every(r=>/marg/i.test(r.e.name)),'margarita');

/* ---- Cheapest ---- */
const ch=Q('beer','cheap');
let seenNone=false,okOrder=true,seenMulti=false,okMulti=true;
for(let i=0;i<ch.length;i++){const n=B.hasNumeric(ch[i].e.price);if(!n)seenNone=true;else if(seenNone)okOrder=false;}
ok(okOrder,'items without a numeric price are all after priced items');
ok(ch.some(r=>!B.hasNumeric(r.e.price)),'beer has some items with no numeric price (half off etc.)');
const numeric=ch.filter(r=>B.hasNumeric(r.e.price)),singles=numeric.filter(r=>!r.e.multi),multis=numeric.filter(r=>r.e.multi);
ok(singles.every((r,i)=>i===0||singles[i-1].e.price.min<=r.e.price.min),'cheapest singles are nondecreasing by lowest price');
ok(numeric.findIndex(r=>r.e.multi)===-1||numeric.findIndex(r=>r.e.multi)>=singles.length,'multi-serve items (buckets, pitchers, 6-packs) sort after single servings');
ok(ch[0].e.price.min<=ch[1].e.price.min&&ch[0].e.price.min<=3,'cheapest beer starts at or below $3 ('+ch[0].e.price.label+')');
const tt=B.query(idx,{q:'beer',data,sort:'cheap',verifiedOnly:true});
ok(tt.slice(0,3).every(r=>r.e.price.kind==='price'||r.e.price.kind==='range'),'top 3 cheapest beers have numeric prices');
// a range sorts by its low end: "$2–$5" before "$3"
const mk=(name,price,vid=0)=>({e:{name,vid,price:P(price),multi:false},v:{},d:null,rate:{tier:2,vscore:4}});
const mixed=[mk('A','$5'),mk('B',{range:'$3-6'}),mk('C','half off'),mk('D','$4'),mk('E',{price:null}),mk('F','$12'),mk('G',{range:'$4-5'})].sort(B.SORTS.cheap).map(r=>r.e.name).join('');
eq(mixed,'BDGAFCE'.replace('BDGAFCE','BDGAFCE'),'cheap sort: $3-6, $4, $4-5, $5, $12, then half off, then no price');

/* ---- Highest rated ---- */
let tierOk=true;for(let i=1;i<burger.length;i++)if(burger[i].rate.tier>burger[i-1].rate.tier)tierOk=false;
ok(tierOk,'highest rated: item-level signal tiers never increase down the list');
ok(burger[0].rate.sig&&burger[0].rate.sig.s==='pos','top burger has a real item-level signal ('+burger[0].e.name+' at '+burger[0].v.name+')');
const noSig=burger.filter(r=>!r.rate.sig&&r.rate.vscore!=null);
ok(noSig.every((r,i)=>i===0||noSig[i-1].rate.vscore>=r.rate.vscore-1e-9),'without a signal, burgers rank by venue score (rating weighted by review count)');
ok(burger.filter(r=>r.rate.sig).every(r=>r.rate.sig.s!=='neg'||r.rate.tier===1),'negative signals rank lowest');
ok(B.venueScore({rating:5,reviews:5})<B.venueScore({rating:4.9,reviews:15124}),'a 5.0 from 5 reviews does not beat a 4.9 from 15,124');
ok(B.venueScore({rating:null})===null,'no rating -> no score');

/* ---- Nearest ---- */
const nr=Q('beer','near');
let nearOk=true,nullSeen=false;for(const r of nr){if(r.d==null)nullSeen=true;else if(nullSeen)nearOk=false}
ok(nearOk,'nearest: items with no distance come last');
const withD=nr.filter(r=>r.d!=null);
ok(withD.every((r,i)=>i===0||withD[i-1].d<=r.d+1e-9),'nearest: distances are nondecreasing');
ok(withD.length>50,'nearest has located results');

/* ---- alias reuse: neck / curry go to Indian and Pakistani venues ---- */
const a0=src.match(/\/\* === SEARCH_ALIAS_START === \*\/([\s\S]*?)\/\* === SEARCH_ALIAS_END === \*\//);
const reEsc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const A=new Function('reEsc',a0[1]+';return {aliasFor,aliasVenue,aliasDishRe};')(reEsc);
const al=A.aliasFor('neck meat');
const aliasOpt={venueOk:v=>A.aliasVenue(v,al),dishRe:A.aliasDishRe(al)};
const neck=Q('neck meat','rated',true,aliasOpt);
ok(neck.length>5&&neck.every(r=>A.aliasVenue(r.v,al)),'neck meat items come only from Indian/Pakistani venues');
ok(neck.some(r=>/Lazeez/.test(r.v.name)&&/nihari/i.test(r.e.name)),'neck meat includes Lazeez nihari');
const ca=A.aliasFor('curry');
const curry=Q('curry','rated',true,{venueOk:v=>A.aliasVenue(v,ca),dishRe:A.aliasDishRe(ca)});
ok(curry.length>5&&curry.every(r=>A.aliasVenue(r.v,ca)),'curry items come only from Indian/Pakistani venues');
ok(!A.aliasFor('beer')&&!A.aliasFor('burger'),'beer and burger do not use the alias path');

/* ---- ratings are never invented ---- */
const sigEntries=idx.filter(e=>e.sig);
ok(sigEntries.length>=25,'item-level signals attached to '+sigEntries.length+' items');
ok(sigEntries.every(e=>['pos','mixed','neg'].includes(e.sig.s)&&e.sig.src&&e.sig.u&&(e.sig.q||e.sig.t)),'each signal has a sentiment, a source label, a URL and a quote or note');
let nsig=0;for(const [vid,list] of Object.entries(sigf))for(const s of list)for(const n of s.n){nsig++;ok(idx.some(e=>e.vid===+vid&&e.norm===n),'signal item exists in the index: '+vid+' '+n)}
const valPath=join(root,'research','hh-validation.json');
if(fs.existsSync(valPath)){const val=JSON.parse(fs.readFileSync(valPath,'utf8')).spots;let q=0;for(const [vid,list] of Object.entries(sigf))for(const s of list)if(s.q){q++;const rv=(val[+vid].google.hh_reviews||[]).find(r=>r.text.includes(s.q));ok(!!rv&&rv.date.startsWith(s.d),'quote is verbatim from the collected Google review: '+vid+' '+s.q.slice(0,40))}ok(q>=10,'verbatim Google quotes checked: '+q)}
ok(burger.every(r=>r.rate.rating==null||r.rate.rating===r.v.rating),'venue rating on a card is the venue rating from data.json');
ok(idx.filter(e=>!e.sig).every(e=>B.rateOf(e,data[e.vid]).sig===null),'items without a signal carry no item rating');

/* ---- photos: only where one really matches the item ---- */
const photoFor=(v,name)=>{const P=photos[v.id];if(!P||P.name!==v.name)return null;const a=P.items[Chat.norm(name)];return a&&a.length?a:null};
const withPhoto=idx.filter(e=>photoFor(data[e.vid],e.name));
ok(withPhoto.every(e=>e.vid===618),'photos exist only for Ocean Prime (the one venue with item photos)');
ok(withPhoto.length>=30,'Ocean Prime items with a real photo: '+withPhoto.length);

/* ---- price filter ---- */
const F=B.filter;
const bAll=Q('burger','cheap'),bP15=F(bAll,{maxPrice:15}),bP5=F(bAll,{maxPrice:5});
ok(bP15.length>0&&bP15.length<bAll.length,'price filter changes the result count ('+bAll.length+' -> '+bP15.length+')');
ok(bP15.every(r=>B.hasNumeric(r.e.price)&&r.e.price.min<=15),'every kept item has a numeric price <= the cap');
ok(bAll.filter(r=>B.hasNumeric(r.e.price)&&r.e.price.min<=15).length===bP15.length,'price filter keeps every item at or under the cap');
ok(bP5.length<bP15.length&&bP5.every(r=>r.e.price.min<=5),'a lower cap keeps fewer items');
ok(bP15.every((r,i)=>i===0||bP15[i-1].e.price.min<=r.e.price.min),'price filter keeps the Cheapest order');
ok(!F(Q('beer','cheap'),{maxPrice:20}).some(r=>!B.hasNumeric(r.e.price)),'a price cap drops half-off / no-price items');
const rngRow={e:{price:P({range:'$4-6'})},d:1},offRow={e:{price:P('half off')},d:1},exactRow={e:{price:P('$15')},d:1},overRow={e:{price:P('$15.01')},d:1};
eq(F([rngRow,offRow,exactRow,overRow],{maxPrice:15}).length,2,'cap is inclusive; $4-6 counts by its low end; "half off" dropped');
eq(F([rngRow],{maxPrice:3}).length,0,'$4-6 does not pass a $3 cap');
eq(F(bAll,{}).length,bAll.length,'no filter keeps everything');
eq(F(bAll,{maxPrice:null,maxDist:null}).length,bAll.length,'null caps keep everything');
/* ---- distance filter ---- */
const bD3=F(bAll,{maxDist:3}),bD1=F(bAll,{maxDist:1});
ok(bD3.length>0&&bD3.length<bAll.length,'distance filter changes the result count ('+bAll.length+' -> '+bD3.length+')');
ok(bD3.every(r=>r.d!=null&&r.d<=3),'every kept item is within the radius');
ok(bAll.filter(r=>r.d!=null&&r.d<=3).length===bD3.length,'distance filter keeps every item inside the radius');
ok(bD1.length<bD3.length,'a smaller radius keeps fewer items');
eq(F([{e:{price:P('$5')},d:null},{e:{price:P('$5')},d:2.9},{e:{price:P('$5')},d:3},{e:{price:P('$5')},d:3.01}],{maxDist:3}).length,2,'radius is inclusive; unknown distance dropped');
const both=F(bAll,{maxPrice:15,maxDist:3});
ok(both.length<=Math.min(bP15.length,bD3.length)&&both.length>0,'both filters combine ('+both.length+' <= '+bP15.length+' and '+bD3.length+')');
ok(both.every(r=>r.e.price.min<=15&&r.d<=3),'combined filter satisfies both caps');
eq(both.map(r=>r.e),F(bP15,{maxDist:3}).map(r=>r.e),'filters commute');
const nr3=F(Q('beer','near'),{maxDist:3});
ok(nr3.every((r,i)=>i===0||nr3[i-1].d<=r.d+1e-9),'distance filter keeps the Nearest order');
/* ---- histogram ---- */
const H=B.histogram(bAll,5,10);
eq(H.length,10,'histogram has the requested buckets');
eq(H.reduce((a,b)=>a+b,0),bAll.filter(r=>B.hasNumeric(r.e.price)).length,'histogram counts every numeric-priced item once');
eq(B.histogram([{e:{price:P('$4.99')}},{e:{price:P('$5')}},{e:{price:P('$99')}},{e:{price:P('half off')}}],5,10),[1,1,0,0,0,0,0,0,0,1],'histogram buckets: $4.99 -> 0, $5 -> 1, $99 -> last, half off skipped');

/* ---- coverage report ---- */
const numericAll=idx.filter(e=>B.hasNumeric(e.price)).length;
const verifiedIdx=idx.filter(e=>!e.unv);
const vNum=verifiedIdx.filter(e=>B.hasNumeric(e.price)).length;
const photoUniq=new Set(withPhoto.map(e=>e.vid+'|'+e.norm)).size;
const sigUniq=new Set(sigEntries.map(e=>e.vid+'|'+e.norm)).size;
console.log('items test:',pass,'passed,',fail,'failed');
console.log('\nCOVERAGE (items in the page index, current realDeal rules)');
console.log('  total items            ',idx.length,' (deal',idx.filter(e=>e.src==='deal').length,'/ menu',idx.filter(e=>e.src==='menu').length,')');
console.log('  unverified deal items  ',idx.filter(e=>e.unv).length,'(hidden by default)');
console.log('  shown by default       ',verifiedIdx.length);
console.log('  numeric price          ',numericAll,'of all;',vNum,'of the',verifiedIdx.length,'shown by default; discount-only/no price:',idx.length-numericAll);
console.log('  real item-level rating ',sigEntries.length,'items (',sigUniq,'unique venue+dish) at',new Set(sigEntries.map(e=>e.vid)).size,'venues; diner',sigEntries.filter(e=>e.sig.k==='diner').length,'/ critic',sigEntries.filter(e=>e.sig.k==='critic').length,'; mixed',sigEntries.filter(e=>e.sig.s==='mixed').length);
console.log('  photo of the item      ',withPhoto.length,'items (',photoUniq,'unique) at',new Set(withPhoto.map(e=>e.vid)).size,'venue');
console.log('  venue rating fallback  ',idx.filter(e=>!e.sig&&data[e.vid].rating).length,'items;  no rating at all:',idx.filter(e=>!e.sig&&!data[e.vid].rating).length);
for(const [q,s] of [['beer','cheap'],['burger','rated']]){
  console.log('\nTOP 3',q,s);
  Q(q,s).slice(0,3).forEach((r,i)=>console.log(' ',i+1,r.e.price.label.padEnd(7),r.e.name,'|',r.v.name,'|',r.e.src==='deal'?META(r.e):'menu price','|',r.rate.sig?r.rate.sig.s+' ('+r.rate.sig.src+')':'venue '+r.v.rating+' '+(r.v.src||'')));
}
function META(e){return {hh:'Happy Hour',br:'Brunch',ln:'Late Night'}[e.k]+(e.times?' '+e.times:'')}
if(fail)process.exit(1);
