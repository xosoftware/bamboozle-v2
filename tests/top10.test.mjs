import fs from 'fs';
import {createRequire} from 'module';
import {fileURLToPath} from 'url';
import {dirname,join} from 'path';
const require=createRequire(import.meta.url);
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const T=require(join(root,'top10-engine.js'));
let pass=0,fail=0;const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL',n)}};

/* ---- ranking ---- */
ok(T.bayes(5,3)<T.bayes(4.8,5000),'5.0 from 3 reviews ranks below 4.8 from 5,000');
ok(T.bayes(4.9,15124)>T.bayes(4.9,1936),'same rating: more reviews ranks higher');
ok(T.bayes(null,100)===null&&T.bayes(0,10)===null,'no rating -> no score');
ok(Math.abs(T.bayes(4.2,0)-4.2)<1e-9,'rating without a review count gets the prior');
const mk=(id,name,rating,reviews)=>({v:{id,name,rating,reviews},why:['x'],score:T.bayes(rating,reviews)});
const sorted=[mk(1,'A',5,3),mk(2,'B',4.8,5000),mk(3,'C',null,null),mk(4,'D',4.9,100)].sort((a,b)=>{const as=a.score,bs=b.score;if(as==null&&bs==null)return 0;if(as==null)return 1;if(bs==null)return -1;return bs-as}).map(x=>x.v.name).join('');
ok(sorted==='BDAC','manual order check '+sorted);
ok(T.normBrand("Mint Indian Bistro - Henderson")===T.normBrand("Mint Indian Bistro - Near The Strip"),'brand key ignores the location suffix');
ok(T.normBrand("Applebee's")===T.normBrand("Applebee's (Henderson)"),'brand key ignores parentheses');

/* ---- data, with the live realDeal nulling ---- */
const src=fs.readFileSync(join(root,'app.js'),'utf8');
const s0=src.indexOf('var DEAL_RE='),e0=src.indexOf('\nvar META=');
const realDeal=new Function(src.slice(s0,e0)+';return realDeal;')();
const data=JSON.parse(fs.readFileSync(join(root,'data.json'),'utf8'));
data.forEach((v,i)=>{v.id=i;['hh','br','ln'].forEach(k=>{if(v[k]&&!realDeal(v,k)){v['nv_'+k]=v[k];v[k]=null}})});
const menus=JSON.parse(fs.readFileSync(join(root,'menus.json'),'utf8')).m;
const cats=JSON.parse(fs.readFileSync(join(root,'venue-cats.json'),'utf8'));
const B=T.build(data,menus,cats.v);
const by=id=>B.find(b=>b.cat.id===id);
const ids=id=>by(id).members.map(m=>m.v.id);

ok(data.length===873,'data has 873 venues after inKind sync 2026-12-14 (IDs unchanged, new spots appended as 869–872)');
ok([869,870,871,872].every(i=>data[i]&&data[i].ik&&data[i].ik.s==='Yes'&&!data[i].hh&&!data[i].br&&!data[i].ln),'new inKind spots 869–872 are inKind-only with no deals');
ok(Object.keys(cats.v).every(k=>+k>=0&&+k<data.length),'venue-cats ids are valid venue ids');
ok(['137','163','227','245','842'].every(k=>!cats.v[k]),'Google records that were a different business are dropped');
ok(Object.values(cats.v).every(x=>Array.isArray(x.c)&&x.c.length),'every venue-cats entry has labels');

/* ---- categories ---- */
const want=['chinese','indian','mediterranean','burgers','cocktails','mexican','japanese','italian','thai','steakhouse','pizza','vietnamese','korean','seafood','bbq','brunch','happyhour'];
ok(want.every(id=>by(id)),'all requested categories exist');
for(const id of ['chinese','indian','mediterranean','burgers','cocktails'])ok(T.brands(by(id).members)>=10,id+' has at least 10 spots ('+T.brands(by(id).members)+')');
ok(ids('indian').length===12&&[747,854,855,856,857,858,859,860,861,862,863,864].every(i=>ids('indian').includes(i)),'Indian = the 12 Indian/Pakistani venues');
ok(ids('indian').every(i=>/india|pakist|masala|mezban|lazeez|swaad|marigold|mint|chaska|nutmeg|taj|hashtag|everest/i.test(data[i].name)),'Indian members are Indian/Pakistani by name');
ok(!ids('chinese').includes(175),'Weera Thai is not counted as Chinese even though Google lists a Chinese label');
ok(ids('chinese').includes(388)&&ids('chinese').includes(348),'The X Pot and Mott 32 are Chinese');
ok(ids('burgers').includes(141)&&ids('burgers').includes(838)&&!ids('burgers').includes(716),'Burgers: The Parlour and Irv\'s in; Casa El Desayuno (breakfast cafe) out');
ok(ids('cocktails').includes(130)&&!ids('cocktails').includes(700),'Cocktails: Oak and Ivy in; AmeriBrunch Cafe out');
ok(ids('korean').includes(281),'Korean BBQ includes COTE');
ok(!ids('bbq').includes(281),'BBQ does not include Korean BBQ');
ok(ids('brunch').every(i=>!!data[i].br),'Brunch members all have a brunch deal that passed realDeal');
ok(ids('happyhour').every(i=>!!data[i].hh),'Happy Hour members all have a happy hour that passed realDeal');
ok(B.every(b=>b.members.every(m=>m.why.length)),'every member records why it is in the category');

/* ---- ranked lists ---- */
for(const b of B){
  const m=b.members;
  ok(m.every((x,i)=>i===0||(x.score==null||(m[i-1].score!=null&&m[i-1].score>=x.score-1e-12))),b.cat.label+': ranked by Bayesian venue score, unrated last');
  const t=T.top(m,10),keys=t.map(x=>T.normBrand(x.v.name));
  ok(new Set(keys).size===keys.length,b.cat.label+': one row per brand');
  ok(t.length===Math.min(10,T.brands(m)),b.cat.label+': shows min(10, brands) rows');
}
ok(T.top(by('indian').members,10).length===10&&T.top(by('vietnamese').members,10).length===3,'Indian shows 10; Vietnamese honestly shows 3');
const mint=T.top(by('indian').members,10).find(x=>/Mint/.test(x.v.name));
ok(mint&&mint.others.length===2,'Mint Indian Bistro shows once, with its 2 other locations counted');

console.log('top10 test:',pass,'passed,',fail,'failed');
console.log('\nCATEGORIES (spots = brands; locations in parentheses)');
for(const b of B)console.log(' ',b.cat.label.padEnd(18),String(T.brands(b.members)).padStart(3),'('+b.members.length+')');
for(const id of ['chinese','indian','mediterranean','burgers','cocktails','mexican','thai']){
  const b=by(id);console.log('\nTOP 3',b.cat.label);
  T.top(b.members,3).forEach((x,i)=>console.log(' ',i+1,x.v.name,'|',x.v.rating,'venue rating ·',x.v.reviews||'no count','|',x.why.join('; ')));
}
if(fail)process.exit(1);
