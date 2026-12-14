/* Top 10 categories engine (UMD). Real data only:
   - Google Maps category labels (venue-cats.json), the inKind cuisine list on the venue (v.cu),
     words in the venue name, menu/deal dishes, and the venue's deal categories (happy hour, brunch).
   - Rank: Bayesian venue score (n*r + 30*4.2)/(n+30) from the venue rating and review count. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.BBTop10=factory();})(typeof self!=='undefined'?self:this,function(){
'use strict';
var PRIOR_N=30,PRIOR_R=4.2;
function bayes(r,n){if(r==null||!(r>0))return null;n=n>0?n:0;return (n*r+PRIOR_N*PRIOR_R)/(n+PRIOR_N);}
function normBrand(name){return String(name||'').toLowerCase().replace(/\(.*?\)/g,' ').split(/\s+[-–]\s+/)[0].replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();}
function dishNames(v,menus){
  var out=[];(v.items||[]).forEach(function(x){if(x&&x.name)out.push({name:x.name,drink:x.type==='drink'})});
  var m=menus&&menus[v.id];
  if(m)['f','d'].forEach(function(k){(m[k]||[]).forEach(function(s){(s[1]||[]).forEach(function(it){if(it&&it[0])out.push({name:it[0],drink:k==='d',sec:s[0]})})})});
  return out;
}
var BURGER=/\b(burgers?|cheeseburgers?|hamburgers?|smashburgers?)\b/i;
var BURGER_NO=/egg ?rolls?|spring rolls?|sauce|\bwraps?\b|salad|pizza|bites|sliders? for/i;
function burgerDishes(v,menus){var seen={},out=[];dishNames(v,menus).forEach(function(x){if(BURGER.test(x.name)&&!BURGER_NO.test(x.name)){var k=x.name.toLowerCase().replace(/[^a-z0-9]/g,'');if(!seen[k]){seen[k]=1;out.push(x.name)}}});return out;}
var COCKTAIL_SEC=/cocktail|martini|margarita|mixology|signature drinks|craft drinks/i;
var COCKTAIL_NO=/flight|bucket|tower|pitcher|mocktail|zero|n\/a\b|non[- ]alcoholic|virgin/i;
function cocktailDishes(v,menus){var seen={},out=[];dishNames(v,menus).forEach(function(x){if(x.drink&&x.sec&&COCKTAIL_SEC.test(x.sec)&&!COCKTAIL_NO.test(x.name)){var k=x.name.toLowerCase().replace(/[^a-z0-9]/g,'');if(!seen[k]){seen[k]=1;out.push(x.name)}}});return out;}

/* Category rules. g: Google labels; cu: v.cu; nm: venue name. A venue joins when any rule matches. */
var CATS=[
 {id:'chinese',label:'Chinese',g:/chinese|dim sum/i,cu:/\bchinese\b/i,nm:/\bchina\b|\bchinese\b|dumpling|\bwok\b|szechu?an|sichuan/i,notG:/\bthai\b|vietnamese|japanese|korean/i},
 {id:'indian',label:'Indian',g:/indian|pakistani/i,cu:/\bindian\b|pakistani/i,nm:/\bindia|pakistani|masala|tandoor|biryani/i},
 {id:'mediterranean',label:'Mediterranean',g:/mediterranean|greek|middle eastern|lebanese|turkish/i,cu:/mediterranean|greek/i,nm:/greek|mediterr|shawarma|kebab|gyro/i},
 {id:'burgers',label:'Burgers',g:/hamburger/i,cu:/\bburgers?\b/i,nm:/\bburgers?\b/i}
,
 {id:'cocktails',label:'Cocktails',g:/cocktail bar/i,cu:/cocktail/i,nm:/cocktail|speakeasy/i}
,
 {id:'mexican',label:'Mexican',g:/mexican|taco|tex-mex|burrito/i,cu:/\bmexican\b|\btacos\b/i,nm:/mexican|tacos?\b|taqueria|cantina/i},
 {id:'japanese',label:'Japanese & Sushi',g:/japanese|sushi|izakaya|ramen|teppan/i,cu:/japanese|sushi/i,nm:/sushi|japanese|ramen|izakaya/i},
 {id:'italian',label:'Italian',g:/italian/i,cu:/\bitalian\b/i,nm:/italian|trattoria|ristorante|osteria|cucina/i},
 {id:'thai',label:'Thai',g:/\bthai\b/i,cu:/\bthai\b/i,nm:/\bthai\b/i},
 {id:'steakhouse',label:'Steakhouse',g:/steak house/i,cu:/steakhouse/i,nm:/steak ?house|chophouse/i},
 {id:'pizza',label:'Pizza',g:/pizza/i,cu:/\bpizza\b/i,nm:/pizza|pizzeria/i},
 {id:'vietnamese',label:'Vietnamese',g:/vietnamese/i,cu:/vietnamese|\bpho\b/i,nm:/\bpho\b|vietnam/i},
 {id:'korean',label:'Korean BBQ',g:/korean/i,cu:/korean/i,nm:/korean|kbbq|k-bbq/i},
 {id:'seafood',label:'Seafood',g:/seafood|oyster bar|crab house/i,cu:/\bseafood\b/i,nm:/seafood|oyster|lobster|crawfish/i},
 {id:'bbq',label:'BBQ',g:/barbecue/i,cu:/barbecue|\bbbq\b/i,nm:/\bbbq\b|barbecue|smokehouse/i,nmNo:/korean/i},
 {id:'brunch',label:'Brunch',deal:'br'},
 {id:'happyhour',label:'Happy Hour',deal:'hh'}
];
function why(cat,v,gcats,menus){
  var reasons=[];
  if(cat.deal){if(v[cat.deal])reasons.push(cat.deal==='br'?'Has a brunch deal':'Has a happy hour');return reasons;}
  var g=gcats||[],cu=v.cu||'',nm=v.name||'';
  var gl=g.filter(function(c){return cat.g&&cat.g.test(c)});
  if(gl.length&&cat.notG&&cat.notG.test(nm)&&!(cat.nm&&cat.nm.test(nm)))gl=[];
  if(gl.length)reasons.push('Google: '+gl[0]);
  if(cat.cu&&cat.cu.test(cu))reasons.push('Listed as '+cu.split(/,\s*/).filter(function(c){return cat.cu.test(c)}).join(', '));
  if(cat.nm&&cat.nm.test(nm)&&!(cat.nmNo&&cat.nmNo.test(nm)))reasons.push('Name');
  return reasons;
}
/* Build category membership. Returns [{cat, members:[{v, why, score}]}] with members ranked. */
function build(data,menus,cats){
  cats=cats||{};
  return CATS.map(function(cat){
    var mem=[];
    data.forEach(function(v){
      var gc=(cats[v.id]||{}).c||[];
      var w=why(cat,v,gc,menus);
      if(w.length)mem.push({v:v,why:w,score:bayes(v.rating,v.reviews)});
    });
    mem.sort(cmpRank);
    return {cat:cat,members:mem};
  });
}
function cmpRank(a,b){
  var as=a.score,bs=b.score;
  if(as==null&&bs==null)return a.v.id-b.v.id;
  if(as==null)return 1;if(bs==null)return -1;
  if(bs!==as)return bs-as;
  var ar=a.v.reviews||0,br=b.v.reviews||0;if(br!==ar)return br-ar;
  return a.v.id-b.v.id;
}
/* Top n, one row per brand (other locations of the same brand are counted, not listed twice). */
function top(members,n){
  var seen={},out=[];
  members.forEach(function(m){
    var k=normBrand(m.v.name);
    if(seen[k]!=null){out[seen[k]].others.push(m.v);return;}
    seen[k]=out.length;out.push({v:m.v,why:m.why,score:m.score,others:[]});
  });
  return out.slice(0,n||10);
}
function brands(members){var s={};members.forEach(function(m){s[normBrand(m.v.name)]=1});return Object.keys(s).length;}
return {CATS:CATS,bayes:bayes,build:build,top:top,brands:brands,normBrand:normBrand,burgerDishes:burgerDishes,cocktailDishes:cocktailDishes,PRIOR_N:PRIOR_N,PRIOR_R:PRIOR_R};
});
