/* BamBoozle v2 menu-items engine. Pure data in, data out (browser: window.BBItems, Node: module.exports).
   Builds one flat index of dishes/drinks from deal items (data.json) and full menus (menus.json), parses prices,
   matches queries (with synonyms and the Indian/Pakistani alias hook) and sorts by price, rating or distance.
   Ratings are never invented: an item gets a real item-level signal only from item-signals.json; otherwise the card
   falls back to the venue's own rating and says so. */
(function(root){
'use strict';
var CATK={hh:'hh',brunch:'br',late:'ln'};
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/&/g,' and ').replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()}
function reEsc(x){return String(x).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
function fmt$(n){return '$'+(Math.abs(n-Math.round(n))<1e-9?String(Math.round(n)):n.toFixed(2))}

/* ---- price parsing: '$4', '$4-6', '$12 - $15', '$5 each', '$15 - 3' (3 = pieces), 'half off', '1/2 off', '$2 off', '50% off', BOGO ---- */
var OFFRE=/half|1\s?\/\s?2|½|\d+\s?%|\boff\b|bogo|buy\s?\d|\bfree\b|2\s?(for|4)\s?1|two for one/i;
function parsePrice(it){
  var o,r,p;
  if(it==null)return {kind:'none',min:null,max:null,label:''};
  if(typeof it==='number')o={price:it};else if(typeof it==='string')o={range:it};else o=it;
  r=o.range!=null?String(o.range).trim():'';p=o.price;
  if(r){
    var hasDollar=/\$\s?\d/.test(r);
    if(OFFRE.test(r)&&!(hasDollar&&!/\boff\b|%/i.test(r)&&!/half|1\s?\/\s?2|½|bogo|buy\s?\d|\bfree\b/i.test(r))){
      var l=/half|1\s?\/\s?2|½|50\s?%/i.test(r)?'½ off':/bogo|buy\s?\d|2\s?(for|4)\s?1|two for one/i.test(r)?'BOGO':r.replace(/\s+/g,' ');
      return {kind:'off',min:null,max:null,label:l};
    }
    var m=r.match(/\$?\s?(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*\$?\s*(\d+(?:\.\d+)?)/);
    if(m&&/\$/.test(r)){var a=+m[1],b=+m[2];if(b>a&&a>=0.5&&b<=1000)return {kind:'range',min:a,max:b,label:fmt$(a)+'–'+fmt$(b)};if(a>=0.5&&a<=1000)return {kind:'price',min:a,max:a,label:fmt$(a)}}
    var s=r.match(/\$\s?(\d+(?:\.\d+)?)/);
    if(s){var n=+s[1];if(n>=0.5&&n<=1000)return {kind:'price',min:n,max:n,label:fmt$(n)}}
  }
  if(typeof p==='number'&&isFinite(p)&&p>=0.5&&p<=1000)return {kind:'price',min:p,max:p,label:fmt$(p)};
  if(o.off){var f=String(o.off);return {kind:'off',min:null,max:null,label:f==='half'?'½ off':f==='bogo'?'BOGO':/%$/.test(f)?f+' off':f}}
  return {kind:'none',min:null,max:null,label:''};
}
function hasNumeric(pr){return !!pr&&(pr.kind==='price'||pr.kind==='range')}

/* ---- unverified deal marking (same wording used in data.json notes and conf) ---- */
function isUnverified(c){if(!c)return false;return /\bunverified\b|\bnot verified\b/i.test([c.conf,c.notes].filter(Boolean).join(' '))}

var MULTI=/\b(buckets?|pitchers?|towers?|flights?|\d[- ]?packs?|six[- ]?pack|cases?|kegs?|growlers?|carafes?|bottle service)\b/i;
var HHSEC=/happy\s*hour|\bhh\b/i;
function badName(n){return !n||n.length<2||n.length>90||/[$|]/.test(n)}

/* ---- index ---- */
function build(data,menus,opt){
  opt=opt||{};var dealOk=opt.dealOk||function(v,k){return !!v[k]},sig=opt.signals||{},out=[],seen={};
  function push(e){
    var key=e.vid+'|'+e.norm+'|'+(e.k||'m')+'|'+(e.price.min==null?e.price.label:e.price.min)+'|'+e.src;
    if(seen[key])return;seen[key]=1;
    var list=sig[String(e.vid)],i,j,s,best=null;
    if(list)for(i=0;i<list.length;i++){s=list[i];for(j=0;j<s.n.length;j++)if(s.n[j]===e.norm){if(!best||sigTier(s)>sigTier(best))best=s}}
    if(best)e.sig=best;
    out.push(e);
  }
  data.forEach(function(v,vid){
    (v.items||[]).forEach(function(it){
      if(it.q==='meta')return;var nm=String(it.name||'').trim();if(badName(nm))return;
      var cat=it.category,k=CATK[cat],pr=parsePrice(it);
      if(cat==='food'){push({vid:vid,name:nm,norm:norm(nm),type:it.type||'food',src:'menu',k:null,price:pr,std:true,multi:MULTI.test(nm)});return}
      if(!k||!dealOk(v,k))return;
      var c=v[k];
      push({vid:vid,name:nm,norm:norm(nm),type:it.type||'other',src:'deal',k:k,days:c.days||'',times:c.times||'',price:pr,unv:isUnverified(c),multi:MULTI.test(nm)});
    });
    var M=menus&&menus[vid];if(!M)return;
    [['f','food'],['d','drink']].forEach(function(t){
      (M[t[0]]||[]).forEach(function(sec){
        if(HHSEC.test(sec[0]||''))return;
        (sec[1]||[]).forEach(function(it){
          var nm=String(it[0]||'').trim();if(badName(nm))return;
          var pr=parsePrice(typeof it[1]==='number'?it[1]:null);
          push({vid:vid,name:nm,norm:norm(nm),type:t[1],src:'menu',k:null,price:pr,sec:sec[0]||'',desc:it[2]||'',multi:MULTI.test(nm)});
        });
      });
    });
  });
  return out;
}

/* ---- ratings: item-level signal first, otherwise venue rating (labeled as the venue's) ---- */
function sigTier(s){if(!s)return 2;if(s.s==='pos')return s.k==='diner'?4:3;if(s.s==='mixed')return 2;return 1}
var PRIOR_MEAN=4.2,PRIOR_N=30;
function venueScore(v){if(!v||!v.rating)return null;var n=v.reviews||0;return (n*v.rating+PRIOR_N*PRIOR_MEAN)/(n+PRIOR_N)}
function rateOf(e,v){return {tier:sigTier(e.sig),sig:e.sig||null,vscore:venueScore(v),rating:v&&v.rating||null,reviews:v&&v.reviews||null,src:v&&v.src||''}}

/* ---- query matching ---- */
var STOP={cheapest:1,cheap:1,cheaper:1,best:1,top:1,rated:1,highest:1,good:1,great:1,the:1,a:1,an:1,of:1,near:1,me:1,nearby:1,closest:1,for:1,in:1,at:1,lowest:1,price:1,priced:1,menu:1,item:1,items:1,with:1,and:1};
var SYN=[
 {keys:['beer','beers','draft','drafts','brew','brews','lager','ipa'],re:/\b(beers?|drafts?|draughts?|lagers?|pilsners?|pils|ipas?|ales?|stouts?|porters?|hefeweizens?|bud ?light|budweiser|coors|miller|modelo|corona|michelob|heineken|stella|guinness|blue moon|pbr|pabst|dos equis|yuengling|busch|natural light|shock top|sierra nevada)\b/i,no:/root beer|ginger beer|ginger ale|beer[- ]?batter|beer cheese|beer brat|beer bread|beer can|beer bites?|beer (&|and) (a )?shot|rita\b|michelada|chelada|beer mustard|beer sauce|beer glaze|beer[- ]braised|non[- ]?alc|n\/a|ask server|wine/i,notType:'food'},
 {keys:['burger','burgers','cheeseburger','hamburger','smashburger'],re:/\b(burgers?|cheeseburgers?|hamburgers?|smash ?burgers?|smashed burgers?|patty melt)\b/i,no:/spring roll|egg roll|burger sauce|\bpatty$|^(add|extra|side)\b/i,notType:'drink'},
 {keys:['taco','tacos'],re:/\btacos?\b/i,no:/taco salad|taco bowl/i,notType:'drink'},
 {keys:['margarita','margaritas','marg','margs'],re:/\b(margaritas?|margs?)\b/i,no:/mix\b/i,notType:'food'},
 {keys:['wing','wings'],re:/\bwings?\b/i,notType:'drink'},
 {keys:['pizza','pizzas'],re:/\bpizzas?\b/i,notType:'drink'},
 {keys:['oyster','oysters'],re:/\boysters?\b/i,no:/oyster (sauce|cracker)/i},
 {keys:['mimosa','mimosas'],re:/\bmimosas?\b/i},
 {keys:['martini','martinis'],re:/\bmartinis?\b/i,notType:'food'},
 {keys:['sushi'],re:/\b(sushi|nigiri|sashimi|maki)\b/i,notType:'drink'},
 {keys:['nachos','nacho'],re:/\bnachos?\b/i,notType:'drink'},
 {keys:['fries'],re:/\bfries\b/i,notType:'drink'},
 {keys:['sandwich','sandwiches'],re:/\bsandwich(es)?\b/i,notType:'drink'},
 {keys:['steak','steaks'],re:/\b(steaks?|ribeye|filet|strip)\b/i,notType:'drink'}
];
function synFor(tok){for(var i=0;i<SYN.length;i++)if(SYN[i].keys.indexOf(tok)>=0)return SYN[i];return null}
function tokens(q){return norm(q).split(' ').filter(function(t){return t&&!STOP[t]})}
/* opt.alias = {venueOk(v), dishRe}: the Indian/Pakistani neck/curry/authentic alias from app.js */
function makeMatcher(q,opt){
  opt=opt||{};
  if(opt.alias){var A=opt.alias;return function(e,v){return A.venueOk(v)&&(!!e.std||A.dishRe.test(e.name))}}
  var toks=tokens(q);if(!toks.length)return null;
  var preds=toks.map(function(t){
    var s=synFor(t);
    if(s)return function(e){return s.re.test(e.name)&&!(s.no&&s.no.test(e.name))&&!(s.notType&&e.type===s.notType)};
    var base=t.length>3&&/s$/.test(t)?t.slice(0,-1):t,re=new RegExp('(^|[^a-z0-9])'+reEsc(base),'i');
    return function(e){return re.test(norm(e.name))};
  });
  return function(e){for(var i=0;i<preds.length;i++)if(!preds[i](e))return false;return true};
}

/* ---- sorting ---- */
function cmpNum(a,b){return a-b}
function cheapCmp(x,y){
  var a=hasNumeric(x.e.price),b=hasNumeric(y.e.price);
  if(a!==b)return a?-1:1;
  if(a){
    if(x.e.multi!==y.e.multi)return x.e.multi?1:-1;
    var d=x.e.price.min-y.e.price.min;if(d)return d;
    d=x.e.price.max-y.e.price.max;if(d)return d;
    d=(y.rate.vscore||0)-(x.rate.vscore||0);if(d)return d;
  }
  return nearTie(x,y);
}
function ratedCmp(x,y){
  var d=y.rate.tier-x.rate.tier;if(d)return d;
  var a=x.rate.vscore,b=y.rate.vscore;
  if((a==null)!==(b==null))return a==null?1:-1;
  if(a!=null&&b!=null){d=b-a;if(Math.abs(d)>1e-9)return d}
  var pa=hasNumeric(x.e.price),pb=hasNumeric(y.e.price);
  if(pa&&pb&&x.e.price.min!==y.e.price.min)return x.e.price.min-y.e.price.min;
  return nearTie(x,y);
}
function nearCmp(x,y){
  if((x.d==null)!==(y.d==null))return x.d==null?1:-1;
  if(x.d!=null&&Math.abs(x.d-y.d)>1e-9)return x.d-y.d;
  var pa=hasNumeric(x.e.price),pb=hasNumeric(y.e.price);
  if(pa!==pb)return pa?-1:1;
  if(pa&&x.e.price.min!==y.e.price.min)return x.e.price.min-y.e.price.min;
  return nearTie(x,y);
}
function nearTie(x,y){
  var d=(x.d==null?1e9:x.d)-(y.d==null?1e9:y.d);if(d)return d;
  return x.e.name<y.e.name?-1:x.e.name>y.e.name?1:x.e.vid-y.e.vid;
}
var SORTS={cheap:cheapCmp,rated:ratedCmp,near:nearCmp};

/* query(index,{q,alias,data,dist,verifiedOnly,sort}) -> rows [{e,v,d,rate}] */
function query(index,o){
  var m=makeMatcher(o.q,{alias:o.alias});if(!m)return [];
  var rows=[],data=o.data;
  for(var i=0;i<index.length;i++){
    var e=index[i];if(o.verifiedOnly&&e.unv)continue;
    var v=data[e.vid];if(!v)continue;
    if(!m(e,v))continue;
    rows.push({e:e,v:v,d:o.dist?o.dist(v):null,rate:rateOf(e,v)});
  }
  rows.sort(SORTS[o.sort]||cheapCmp);
  return rows;
}

/* Filters used by the items-page mockups. maxPrice: keep only items whose lowest numeric price is <= cap
   (ranges count by their low end; items with no numeric price are dropped while a price cap is on).
   maxDist: keep only items whose venue has a known distance <= cap miles (unknown distance is dropped). */
function filter(rows,o){
  o=o||{};var mp=o.maxPrice,md=o.maxDist;
  return rows.filter(function(r){
    if(mp!=null&&!(hasNumeric(r.e.price)&&r.e.price.min<=mp))return false;
    if(md!=null&&!(r.d!=null&&r.d<=md))return false;
    return true;
  });
}
/* Price histogram of numeric-priced rows: buckets of `step` dollars, the last bucket collects everything >= step*n. */
function histogram(rows,step,n){
  var b=[],i;for(i=0;i<n;i++)b.push(0);
  rows.forEach(function(r){if(!hasNumeric(r.e.price))return;var k=Math.floor(r.e.price.min/step);b[k>=n?n-1:k]++});
  return b;
}
var api={norm:norm,parsePrice:parsePrice,hasNumeric:hasNumeric,isUnverified:isUnverified,build:build,makeMatcher:makeMatcher,tokens:tokens,query:query,filter:filter,histogram:histogram,rateOf:rateOf,venueScore:venueScore,sigTier:sigTier,SORTS:SORTS,SYN:SYN,MULTI:MULTI};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BBItems=api;
})(typeof window!=='undefined'?window:globalThis);
