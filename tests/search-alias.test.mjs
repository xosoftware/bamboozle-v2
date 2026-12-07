import fs from 'fs';
import {fileURLToPath} from 'url';
import {dirname,join} from 'path';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');
const src=fs.readFileSync(join(root,'app.js'),'utf8');
const m=src.match(/\/\* === SEARCH_ALIAS_START === \*\/([\s\S]*?)\/\* === SEARCH_ALIAS_END === \*\//);
if(!m) throw new Error('SEARCH_ALIAS block not found in app.js');
const reEsc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const fn=new Function('reEsc',m[1]+';return {SEARCH_ALIASES,aliasFor,aliasWordRe,aliasDishRe,aliasVenue,aliasTagScore,aliasRank};');
const A=fn(reEsc);
const data=JSON.parse(fs.readFileSync(join(root,'data.json'),'utf8'));
data.forEach((v,i)=>v.id=i);
const menus=JSON.parse(fs.readFileSync(join(root,'menus.json'),'utf8')).m;
let pass=0,fail=0;
const ok=(c,n)=>{if(c)pass++;else{fail++;console.log('FAIL',n)}};

ok(!!A.aliasFor('neck'),'neck triggers alias');
ok(A.aliasFor('neck meat')?.rankTags?.[0]==='neck','neck meat is a neck query');
ok(A.aliasFor('best neck meat')?.rankTags?.[0]==='neck','best neck meat is a neck query');
ok(A.aliasFor('curry')?.rankTags?.[0]==='curry','curry is a curry query');
ok(A.aliasFor('authentic indian')?.rankTags?.[0]==='authentic','authentic indian query');
ok(!A.aliasFor('nec'),'nec too short');
ok(!A.aliasFor('necklace'),'necklace is not an alias');
ok(!A.aliasFor('v-neck'),'v-neck is not an alias');
ok(!A.aliasFor('burger'),'burger stays a normal query');

const a=A.aliasFor('neck meat');
ok(A.aliasVenue({name:'Chaska Indian Restaurant',cu:'Halal, Indian, Fusion'},a),'Chaska is a venue hit');
ok(A.aliasVenue({name:'Lazeez Pakistani Indian Mediterranean Grill',cu:'Pakistani, Indian, Mediterranean, Halal'},a),'Lazeez is a venue hit');
ok(A.aliasVenue({name:'Mint Indian Bistro - Henderson',cu:'Indian, Halal'},a),'Mint is a venue hit');
ok(!A.aliasVenue({name:'Saffron Lounge',cu:'Chef Collective, Asian, Cocktails'},a),'Saffron Lounge is not an Indian/Pakistani venue');
ok(!A.aliasVenue({name:'Indiana Cafe',cu:'American'},a),'Indiana is not India');
ok(!A.aliasVenue({name:'Weera Thai',cu:'Thai'},a),'Thai restaurant is not a venue hit');
ok(!A.aliasVenue({name:'Lazy Dog'},a),'Lazy Dog is not a venue hit');

function scan(q){
  const alias=A.aliasFor(q);if(!alias)return null;
  const dre=A.aliasDishRe(alias);
  const res=[];
  data.forEach(v=>{
    if(!A.aliasVenue(v,alias))return;
    let score=10,hits=[];
    (v.items||[]).forEach(i=>{if(i.q!=='meta'&&(i.category==='food'||dre.test(i.name)))hits.push(i.name)});
    const M=menus[v.id];
    if(M)['f','d'].forEach(t=>{(M[t]||[]).forEach(s=>{(s[1]||[]).forEach(it=>{if(dre.test(it[0]))hits.push(it[0])})})});
    if(hits.length)score+=5;
    res.push({v,score,hits});
  });
  res.sort((a,b)=>{
    const ta=A.aliasTagScore(a.v,alias.rankTags),tb=A.aliasTagScore(b.v,alias.rankTags);
    if(tb!==ta)return tb-ta;
    const ra=A.aliasRank(a.v),rb=A.aliasRank(b.v);
    if(rb!==ra)return rb-ra;
    return 0;
  });
  return res;
}

const neck=scan('neck meat');
const best=scan('best neck meat');
const curry=scan('curry');
const auth=scan('authentic indian');
ok(neck&&best&&neck.length===best.length,'neck meat and best neck meat return the same spots');
ok(neck.length>=10,'neck search includes the researched Indian/Pakistani set');
ok(neck[0].v.name.startsWith('Lazeez'),'Lazeez ranks first for neck meat (only neck tag)');
ok(neck.some(x=>x.v.name==='Chaska Indian Restaurant'),'Chaska is in neck results');
ok(neck.some(x=>x.v.name==='Mezban'),'Mezban is in the I/P set even without a neck tag');
ok(!neck.some(x=>x.v.name==='Saffron Lounge'),'Saffron Lounge excluded from neck search');
ok(!neck.some(x=>x.v.name==='Lazy Dog'||/weera|zaytinya|azuza|dutch pot|nittaya/i.test(x.v.name)),'non-South-Asian dish hits excluded');
ok(neck[0].hits.some(n=>/nihari/i.test(n)),'Lazeez card includes nihari');
ok(!!data[747].rsum&&!!data[806].rsum,'Chaska and Saffron Lounge have review summaries');
ok((data[747].rtags||[]).includes('curry')&&(data[747].rtags||[]).includes('authentic'),'Chaska has curry and authentic tags');
ok(!(data[806].rtags||[]).length,'Saffron Lounge has no Indian review tags');
ok(!data[747].hh&&!data[747].br,'Chaska has no unverified deals');
ok(data[806].hh&&data[806].hh.days==='Mon–Thu','Saffron Lounge keeps its verified happy hour');
ok(curry[0].v.name==='Marigold Fine Indian Cuisine','Marigold ranks first for curry (high rating and review count)');
ok(curry.every((x,i)=>i===0||A.aliasTagScore(x.v,['curry'])<=A.aliasTagScore(curry[i-1].v,['curry'])),'curry results stay in tag-strength order');
ok(auth.some(x=>x.v.name==='Chaska Indian Restaurant'),'authentic indian includes Chaska');
ok(auth[0] && (auth[0].v.rtags||[]).includes('authentic'),'top authentic result has the authentic tag');
ok(!A.aliasFor('burger'),'burger does not use the alias path');
ok(data.slice(854,865).every(v=>!v.hh&&!v.br&&!v.ln),'review-research Indian/Pakistani spots have no unverified hh/br/ln deals');
ok(!data[865].hh&&!data[866].hh&&data[865].ik&&data[866].ik,'Ari Sushi and Pho Saigon 8 are inKind-only with no deals');
ok(data[867].hh&&/unverified/i.test(data[867].hh.notes||''),'Pinches Gramercy HH is marked unverified');
ok(data[868].hh&&/pioneersaloonnv\.com/.test(data[868].hh.url||''),'Pioneer Saloon HH is from the venue site');

console.log('alias tests:',pass,'passed,',fail,'failed');
const summarize=res=>{
  res.forEach((x,i)=>{
    const dishes=[...new Set(x.hits)].slice(0,4).join('; ');
    console.log(`${i+1}. #${x.v.id} ${x.v.name}  ${x.v.rating||'—'} (${x.v.reviews||0}) tags=${(x.v.rtags||[]).join(',')||'—'}  ${dishes||'(no dishes)'}`);
  });
};
console.log('\n--- neck meat ('+neck.length+') ---'); summarize(neck);
console.log('\n--- curry top 5 ---'); summarize(curry.slice(0,5));
if(fail)process.exit(1);
