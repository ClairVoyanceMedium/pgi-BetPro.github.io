/* BetPro - écussons PSG et adversaires, résolution par identité exacte et sources sportives. */
(function(){
'use strict';
const psgUrl='https://a.espncdn.com/i/teamlogos/soccer/500/160.png';
// Direct crest URLs confirmed from the club website and the Wikimedia file page.
const knownCrests=new Map([['mamelodi sundowns',['https://sundownsfc.co.za/wp-content/uploads/2017/09/Logo-2Stars-2026-128x109.png','https://sundownsfc.co.za/wp-content/uploads/2026/05/web-logo-2026.png']],['como',['https://upload.wikimedia.org/wikipedia/commons/2/2c/Logo_Como_1907_2019.png']],['saint pierre milizac',['https://spmilizac.fr/wp-content/uploads/2022/06/cropped-cropped-cropped-cropped-cropped-cropped-cropped-cropped-cropped-logo1_ajuste-150x150.png?crop=1']]]);
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases=new Map([
 ['psg','paris saint germain'],['paris sg','paris saint germain'],['paris saint germain fc','paris saint germain'],
 ['racing club de lens','lens'],['rc lens','lens'],['angers sco','angers'],['sco angers','angers'],
 ['como 1907','como'],['calcio como 1907','como'],['calcio como','como'],['como 1907 fc','como'],['mamelodi sundowns fc','mamelodi sundowns'],['mamelodi sundowns f c','mamelodi sundowns'],['galatasaray sk','galatasaray'],['galatasaray as','galatasaray'],
 ['olympique de marseille','marseille'],['olympique marseille','marseille'],['om','marseille'],
 ['olympique lyonnais','lyon'],['ol','lyon'],['toulouse fc','toulouse'],['fc toulouse','toulouse'],
 ['as monaco','monaco'],['as monaco fc','monaco'],['losc lille','lille'],['lille osc','lille'],
 ['stade rennais','rennes'],['stade rennais fc','rennes'],['ogc nice','nice'],['fc nantes','nantes'],
 ['stade brestois 29','brest'],['stade brestois','brest'],['rc strasbourg alsace','strasbourg'],['racing strasbourg','strasbourg'],
 ['paris fc','paris fc'],['fc paris','paris fc'],['saint pierre milizac fc','saint pierre milizac'],['saint pierre de milizac','saint pierre milizac'],['la saint pierre de milizac','saint pierre milizac'],['la st pierre de milizac','saint pierre milizac'],['sp milizac','saint pierre milizac'],['milizac','saint pierre milizac'],
 ['aston villa fc','aston villa'],['fc barcelona','barcelona'],['fc barcelone','barcelona'],['barcelone','barcelona'],
 ['bayern munchen','bayern munich'],['fc bayern munchen','bayern munich'],['bayern munich','bayern munich']
]);
// Exact alternate names of the clubs; no fuzzy city or abbreviation matching.
for(const [a,b] of [["racing club de strasbourg alsace","strasbourg"],["rc strasbourg","strasbourg"],["le havre","le havre ac"],["h ac","le havre ac"],["estac troyes","troyes"],["estac","troyes"],["fc lorient","lorient"],["le mans fc","le mans"],["aj auxerre","auxerre"],["association jeunesse auxerroise","auxerre"],["angers sco football","angers"],["galatasaray istanbul","galatasaray"],["calcio como","como"],["inter","internazionale"],["inter milan","internazionale"],["man utd","manchester united"],["man city","manchester city"],["fc porto","fc porto"],["sporting lisbonne","sporting cp"],["sporting clube de portugal","sporting cp"],["as roma","as roma"],["as rome","as roma"],["borussia dortmund","borussia dortmund"],["bvb","borussia dortmund"],["atletico de madrid","atletico madrid"],["bodo glimt","bodo glimt"],["club de bruges","club brugge"],["shakhtar donetsk","shakhtar donetsk"],["slavia prague","slavia prague"],["fc barcelona","barcelona"],["fenerbahce sk","fenerbahce"]])aliases.set(a,b);
const canonical=v=>{const n=normalize(v);return aliases.get(n)||n;};
// ESPN team directory verified on 2027-01-01: Ligue 1 and Champions League (51 unique clubs).
const verifiedTeamCatalog=[["172",["AJ Auxerre","Auxerre"]],["174",["AS Monaco","Monaco"]],["7868",["Angers"]],["6997",["Brest"]],["3236",["Le Havre AC"]],["2697",["Le Mans"]],["175",["Lens"]],["166",["Lille"]],["273",["Lorient"]],["167",["Lyon"]],["176",["Marseille"]],["2502",["Nice"]],["6851",["Paris FC"]],["160",["PSG","Paris Saint-Germain"]],["169",["Rennes","Stade Rennais"]],["180",["Strasbourg"]],["179",["Toulouse"]],["170",["Troyes"]],["887",["AEK Athens"]],["104",["AS Roma"]],["359",["Arsenal"]],["362",["Aston Villa"]],["1068",["Atlético","Atlético Madrid"]],["83",["Barcelona"]],["132",["Bayern","Bayern Munich"]],["2980",["Bodo/Glimt"]],["124",["Borussia Dortmund","Dortmund"]],["570",["Club Brugge"]],["2572",["Como"]],["437",["FC Porto"]],["436",["Fenerbahce"]],["142",["Feyenoord","Feyenoord Rotterdam"]],["432",["Galatasaray"]],["110",["Inter Milan","Internazionale"]],["4411",["LASK Linz"]],["364",["Liverpool"]],["382",["Man City","Manchester City"]],["360",["Man Utd","Manchester United"]],["114",["Napoli"]],["148",["PSV","PSV Eindhoven"]],["11420",["RB Leipzig"]],["244",["Betis","Real Betis"]],["86",["Real Madrid"]],["21922",["Sabah","Sabah FK"]],["493",["Shakhtar","Shakhtar Donetsk"]],["494",["Slavia Prague"]],["521",["S Bratislava","Slovan Bratislava"]],["2250",["Sporting","Sporting CP"]],["134",["Stuttgart","VfB Stuttgart"]],["510",["Viking FK"]],["102",["Villarreal"]]];
const verifiedTeamId=new Map(),ambiguousTeamKeys=new Set();
for(const [id,names] of verifiedTeamCatalog)for(const name of names){
 const k=canonical(name),old=verifiedTeamId.get(k);
 if(!k||ambiguousTeamKeys.has(k))continue;
 if(old&&old!==id){verifiedTeamId.delete(k);ambiguousTeamKeys.add(k);}else verifiedTeamId.set(k,id);
}

const isPSG=v=>canonical(v)==='paris saint germain';
const pair=(h,a)=>!!h&&!!a&&(isPSG(h)!==isPSG(a));
const validUrl=v=>{
 try{const u=new URL(String(v||''));return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['a.espncdn.com','media.espn.com','media.espncdn.com','media.api-sports.io','media.psg.fr','api.psg.fr','www.psg.fr'].includes(u.hostname)?u.href:'';}catch(_){return '';}
};
const espnUrl=id=>/^\d{1,12}$/.test(String(id||''))?'https://a.espncdn.com/i/teamlogos/soccer/500/'+id+'.png':'';
const afUrl=id=>/^\d{1,12}$/.test(String(id||''))?'https://media.api-sports.io/football/teams/'+id+'.png':'';
const cache=new Map(),fetches=new Map();
const ttl=24*3600000;
const leagues=(raw={})=>{
 const all=[raw.feed,raw.espn_feed,raw.sport_source,raw.competition,raw.sport,raw._sport,raw.sport_title].filter(Boolean).map(String);
 const out=[];
 for(const a of all){
  const n=normalize(a),v=a.replace(/^soccer\//,'').toLowerCase();
  if(/^(?:[a-z]{3}\.\d+|uefa\.champions|fra\.coupe_de_france|fifa\.club\.world\.cup|fifa\.intercontinental_cup)$/.test(v))out.push(v);
  if(/ligue 1|france ligue one|soccer france ligue one|soccer france ligue 1/.test(n))out.push('fra.1');
  if(/champions league|ligue des champions|uefa champions/.test(n))out.push('uefa.champions');
  if(/coupe de france|french cup|france cup/.test(n))out.push('fra.coupe_de_france');
  if(/intercontinental/.test(n))out.push('fifa.intercontinental_cup');
  if(/club world cup|coupe du monde des clubs/.test(n))out.push('fifa.club.world.cup');
 }
 return [...new Set([...out,'fra.1','uefa.champions'])].slice(0,4);
};
async function getJSON(url){
 const old=fetches.get(url);if(old&&Date.now()-old.at<(old.failed?300000:ttl))return old.promise;
 const entry={at:Date.now(),failed:false,promise:null};entry.promise=(async()=>{
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
  try{const res=await fetch(url,{signal:ctrl.signal,credentials:'omit',headers:{Accept:'application/json'}});if(!res.ok)throw Error('HTTP '+res.status);return await res.json();}
  catch(_){entry.failed=true;return null;}finally{clearTimeout(timer);}
 })();fetches.set(url,entry);return entry.promise;
}
function teamEntry(t){
 if(!t||typeof t!=='object')return null;
 const names=[t.displayName,t.shortDisplayName,t.name].filter(Boolean).map(canonical);
 const url=espnUrl(t.id)||validUrl(t.logo)||validUrl(t.logos?.find(x=>validUrl(x?.href))?.href);
 return url&&names.length?{names,url}:null;
}
function uniqueLogo(entries,name){
 const n=canonical(name),matches=[...new Set(entries.filter(x=>x?.names.includes(n)).map(x=>x.url))];
 return matches.length===1?matches[0]:'';
}
function scheduleEntries(d){
 const result=[];
 for(const e of (Array.isArray(d?.events)?d.events:[])){
  for(const c of (Array.isArray(e.competitions)?e.competitions:[])){
   const teams=(c.competitors||[]).map(x=>teamEntry(x.team)).filter(Boolean);
   if(teams.some(t=>t.names.includes('paris saint germain')))result.push(...teams);
  }
 }
 return result;
}
async function resolve(name,raw={}){
 if(isPSG(name))return psgUrl;
 if(!name||/confirmer|inconnu|tbd|winner|vainqueur/i.test(String(name)))return '';
 const n=canonical(name),ls=leagues(raw),d=new Date(raw.start||raw.start_time||Date.now()),year=Number.isFinite(d.getTime())?d.getUTCFullYear()-(d.getUTCMonth()<6?1:0):new Date().getUTCFullYear(),k=n+'|'+year+'|'+ls.join(',');
 const old=cache.get(k);if(old&&Date.now()-old.at<(old.url?ttl:300000))return old.url;
 const base='https://site.api.espn.com/apis/site/v2/sports/soccer/';
 // Le calendrier du PSG est prioritaire : correspondance exacte du nom de l'adversaire.
 const schedules=await Promise.all(ls.map(league=>getJSON(base+league+'/teams/160/schedule?season='+year)));
 const scheduleLogo=uniqueLogo(schedules.flatMap(scheduleEntries),name);
 if(scheduleLogo){cache.set(k,{at:Date.now(),url:scheduleLogo});return scheduleLogo;}
 // Catalogue parallèle, strictement par nom canonique, jamais par ville seule.
 const directories=await Promise.all(ls.map(league=>getJSON(base+league+'/teams?limit=200')));
 const entries=directories.flatMap(d=>(d?.sports||[]).flatMap(s=>(s.leagues||[]).flatMap(l=>(l.teams||[]).map(x=>teamEntry(x.team||x)))));
 const directoryLogo=uniqueLogo(entries,name);
 if(directoryLogo){cache.set(k,{at:Date.now(),url:directoryLogo});return directoryLogo;}
 cache.set(k,{at:Date.now(),url:''});return '';
}
function sideData(raw,side,name){
 const t=raw?.[side+'_team']&&typeof raw[side+'_team']==='object'?raw[side+'_team']:raw?.[side]&&typeof raw[side]==='object'?raw[side]:null;
 const url=validUrl(raw?.[side+'_logo'])||validUrl(raw?.[side+'_logo_url'])||validUrl(t?.logo)||validUrl(t?.logos?.[0]?.href);
 const src=String(raw?.source||'').toLowerCase(),id=raw?.[side+'_id']??raw?.[side+'_team_id']??t?.id;
 if(isPSG(name))return psgUrl;
 const label=t?.displayName||t?.name||raw?.[side+'_logo_team']||'';
 if(label&&canonical(label)!==canonical(name))return '';
 if(url&&(/\/160\.png(?:\?|$)/.test(url)&&url.includes('espn')||/\/85\.png(?:\?|$)/.test(url)&&url.includes('api-sports')))return '';
 return url||(src==='espn'?espnUrl(id):src==='api-football'?afUrl(id):'');
}
function directCandidates(name,raw={},side=''){
 if(isPSG(name))return [psgUrl];
 if(!name||/confirmer|inconnu|tbd|winner|vainqueur/i.test(String(name)))return [];
 return [...new Set([...(knownCrests.get(canonical(name))||[]),espnUrl(verifiedTeamId.get(canonical(name))),sideData(raw,side,name)].filter(Boolean))];
}
function warmFixtures(fixtures){
 if(!Array.isArray(fixtures))return;
 for(const f of fixtures.slice(0,4))for(const side of ['home','away']){
  const name=f?.[side];
  if(!name||f.opponent_pending||/confirmer|inconnu|tbd|winner|vainqueur/i.test(String(name)))continue;
  if(!directCandidates(name,f,side).length)void resolve(name,f).catch(()=> '');
 }
}
function initials(name){
 const n=String(name||'').trim();if(!n||/confirmer|inconnu|tbd|winner|vainqueur/i.test(n))return '?';
 const parts=n.split(/[\s-]+/).filter(Boolean);return (parts.length>1?parts.slice(0,3).map(x=>x[0]).join(''):parts[0].slice(0,3)).toUpperCase();
}
function badge(name,raw={},side='',size=34){
 const box=document.createElement('span');box.className='bp-psg-auto-badge';box.style.setProperty('--bp-logo-size',size+'px');box.title='Écusson de '+name;
 const fallback=document.createElement('span');fallback.className='bp-psg-auto-fallback';fallback.textContent=initials(name);fallback.setAttribute('aria-label','Écusson non disponible : '+name);box.append(fallback);
 box.dataset.bpTeam=canonical(name);
 const attempted=new Set();
 function display(url){
  if(!url||attempted.has(url))return false;
  attempted.add(url);
  const img=document.createElement('img');img.width=size;img.height=size;img.alt='Logo '+name;img.decoding='async';img.loading='eager';img.hidden=true;
  img.addEventListener('load',()=>{fallback.hidden=true;img.hidden=false;box.title='Écusson de '+name;},{once:true});
  img.addEventListener('error',()=>{img.remove();fallback.hidden=false;box.title='Écusson indisponible : '+name;void secondary();},{once:true});
  box.append(img);img.src=url;return true;
 }
 let requested=false;
 const direct=directCandidates(name,raw,side);
 function nextDirect(){return direct.find(url=>!attempted.has(url));}
 async function secondary(){
  const url=nextDirect();if(url&&display(url))return;
  if(!requested){requested=true;const resolved=await resolve(name,raw).catch(()=> '');
   if(!box.isConnected)return;if(resolved&&!attempted.has(resolved)&&display(resolved))return;
  }
  box.title='Écusson indisponible : '+name;
 }
 if(!display(nextDirect()))void secondary();
 return box;
}
function decorateHeading(node,home,away,raw={}){
 if(!node||!pair(home,away))return;
 const mark=canonical(home)+'|'+canonical(away);
 if(node.dataset.bpPsgLogoPair===mark&&node.querySelectorAll('.bp-psg-auto-badge').length===2)return;
 node.querySelectorAll('.bp-psg-auto-badge').forEach(x=>x.remove());
 const h=node.querySelector('.betpro-fixture-home'),a=node.querySelector('.betpro-fixture-away');
 const homeBadge=badge(home,raw,'home',26),awayBadge=badge(away,raw,'away',26);
 if(h&&a){h.prepend(homeBadge);a.prepend(awayBadge);}else{node.prepend(homeBadge);node.append(awayBadge);}
 node.dataset.bpPsgLogoPair=mark;node.classList.add('bp-psg-logo-heading');
}
function clearChatLogo(){document.getElementById('bp-psg-chat-logo-pair')?.remove();}
function chatFixture(raw){
 clearChatLogo();if(!pair(raw?.home,raw?.away))return;
 const wrap=document.getElementById('chat-wrap');if(!wrap)return;
 const row=document.createElement('div');row.id='bp-psg-chat-logo-pair';row.className='bp-psg-chat-logo-pair';
 for(const side of ['home','away']){
  if(side==='away'){const vs=document.createElement('span');vs.textContent='contre';vs.className='bp-psg-chat-vs';row.append(vs);}
  const team=document.createElement('span');team.className='bp-psg-chat-team';team.append(badge(raw[side],raw,side,38),document.createTextNode(raw[side]));row.append(team);
 }
 wrap.before(row);
}
window.BetProPsgLogos={badge,decorateHeading,chatFixture,clearChatLogo,isPSG,pair,canonical,warmFixtures};
if(typeof go==='function'){const original=go;go=function(...args){clearChatLogo();return original.apply(this,args);};}
if(typeof clearChat==='function'){const original=clearChat;clearChat=function(...args){clearChatLogo();return original.apply(this,args);};}
})();
