/* BetPro - Chat Expert match, uniquement Matchs LIVE et à venir.
 * Réutilise les flux, contrôles et fonctions vocales existants. Aucun stockage supplémentaire. */
(function(){
'use strict';
if(typeof betproLivePageAttachActions!=='function'||typeof sendChat!=='function')return;
const originalAttach=betproLivePageAttachActions,originalSend=sendChat,originalGo=go,originalCard=betproExpertRunCard,originalClear=clearChat;
const allowed=new Set(['live-cnt','live-classic-cnt','upcoming-cnt','upcoming-classic-cnt']);
const maxAge=90000, refreshMs=60000;
let active=null;
const now=()=>Date.now();
const time=v=>Number.isFinite(Date.parse(v||''))?new Date(v).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit',second:'2-digit'}):'non communiqué';
const fresh=v=>{const t=Date.parse(v||'');return Number.isFinite(t)&&t<=now()+15000&&now()-t<=maxAge;};
const norm=v=>betproPoissonNormalizeName(v);
const key=m=>[m.source,m.sport,String(m.fixture_id)].join(':');
const sameTeams=(r,m)=>norm(r.home)===norm(m.home)&&norm(r.away)===norm(m.away);
const visible=()=>document.getElementById('s-chat')?.classList.contains('on')&&!document.hidden;
function end(){
 const old=active;active=null;if(old?.timer)clearInterval(old.timer);
 document.getElementById('betpro-match-expert-status')?.remove();
}
function status(s,snapshot){
 if(active!==s)return;
 const wrap=document.getElementById('chat-wrap');if(!wrap)return;
 let box=document.getElementById('betpro-match-expert-status');
 if(!box){
  box=document.createElement('div');box.id='betpro-match-expert-status';
  box.style.cssText='border:1px solid #a3e635;border-radius:10px;padding:12px;margin:10px 0;background:rgba(163,230,53,.05);overflow-wrap:anywhere';
  const heading=document.createElement('strong');heading.style.cssText='color:#bef264;display:block;font-size:13px';
  const info=document.createElement('div');info.id='betpro-match-expert-info';info.setAttribute('role','status');info.style.cssText='margin:5px 0 9px;color:var(--tx);font-size:12px';
  const row=document.createElement('div');row.style.cssText='display:flex;flex-wrap:wrap;gap:7px';
  const update=document.createElement('button');update.type='button';update.className='btn bs';update.textContent='Actualiser l’analyse';update.onclick=()=>ask(s,'Actualise l’analyse de cette rencontre avec les données les plus récentes.');
  const close=document.createElement('button');close.type='button';close.className='btn bs';close.textContent='Quitter le suivi';close.onclick=end;
  row.append(update,close);box.append(heading,info,row);wrap.before(box);
 }
 box.querySelector('strong').textContent='CHAT EXPERT EN DIRECT · '+s.home+' contre '+s.away;
 const info=box.querySelector('#betpro-match-expert-info');
 if(!snapshot){info.textContent='Vérification du match et du dernier relevé…';return;}
 info.textContent=snapshot.label;info.style.color=snapshot.mode==='unavailable'?'#fbbf24':'var(--tx)';
}
function selectLive(s,matches){
 if(s.liveKey)return matches.find(m=>key(m)===s.liveKey&&sameTeams(s,m))||null;
 const start=Date.parse(s.startTime||'');
 if(!Number.isFinite(start))return null;
 const sport=betproPoissonFixtureSport(s.sport);
 if(!sport)return null;
 const found=matches.filter(m=>{
  if(!sameTeams(s,m)||betproPoissonFixtureSport(m.sport)!==sport)return false;
  const t=Date.parse(betproPoissonStartValue(m)||m.start_time||'');
  return Number.isFinite(t)&&Math.abs(t-start)<=15*60000;
 });
 // Dédoublonnage des sources uniquement si la même rencontre est identifiée.
 if(found.length===1)return found[0];
 if(found.length>1){
  const ids=new Set(found.map(m=>key(m)));
  if(ids.size===1)return found[0];
 }
 return null;
}
function unavailable(reason){return{mode:'unavailable',label:'DIRECT NON CONFIRMÉ · '+reason,reason};}
function numericStats(obj){
 const result={};
 for(const [k,v] of Object.entries(obj||{}).slice(0,60)){
  if(typeof v==='number'&&Number.isFinite(v))result[k]=v;
  else if(typeof v==='string'&&v.length<=40&&/^[\d.,%:+/\s-]+$/.test(v)&&/\d/.test(v))result[k]=v;
 }
 return result;
}
async function collect(s){
 let feed;
 try{feed=await api('/api/live','GET',null,{timeoutMs:20000,noCache:true});}catch(_){}
 const feedOK=feed?.ok===true&&Array.isArray(feed.live_matches)&&fresh(feed.fetched_at);
 const matches=feedOK?feed.live_matches.filter(betproLiveIsActive):[];
 const m=selectLive(s,matches);
 if(!m){
  const start=Date.parse(s.startTime||'');
  if(!s.liveKey&&Number.isFinite(start)&&start>now()){
   return {mode:'upcoming',label:'AVANT-MATCH · Horaire de la carte : '+new Date(start).toLocaleString('fr-FR',{timeZone:'Europe/Paris'})+' · Direct non commencé ou non confirmé.',scheduled_at:s.startTime,calendar_status:'Horaire issu de la carte, à confirmer par la recherche.'};
  }
  return unavailable(feedOK?'Rencontre absente du flux LIVE ou correspondance incertaine. Fin de match possible, à confirmer.':'Flux de scores indisponible ou trop ancien.');
 }
 s.liveKey=key(m);
 const result={mode:'live',source:m.source,fixture_id:String(m.fixture_id),sport:m.sport,home:m.home,away:m.away,competition:m.competition||s.competition,score:{home:m.score?.home??null,away:m.score?.away??null},minute:m.minute??null,period:m.period??null,clock:m.clock??null,status:m.status,status_label:betproLiveTimeLabel(m),score_at:feed.fetched_at,events:(Array.isArray(m.events)?m.events:[]).slice(-12).map(e=>({minute:e.minute??null,type:e.type||'',detail:e.detail||'',team:e.team?.name||e.team_name||''}))};
 if(result.score.home===null||result.score.away===null)return unavailable('Score incomplet pour la rencontre identifiée.');
 try{
  const params=new URLSearchParams({source:m.source,fixture:String(m.fixture_id),sport:m.sport});
  const data=await api('/api/live/analysis?'+params.toString(),'GET',null,{timeoutMs:18000,noCache:true});
  const stats=fresh(data?.fetched_at)?betproLiveStatsForMatch(m,data):null;
  if(stats){
   result.statistics={home:numericStats(stats.home),away:numericStats(stats.away)};
   if(!Object.keys(result.statistics.home).length||!Object.keys(result.statistics.away).length)delete result.statistics;
   if(result.statistics){
    result.statistics_at=data.fetched_at;
    try{
     const model=m.sport==='soccer'?betproLiveHeuristicFootball({...m,minute:betproOutsiderOfficialMinute(m)},stats):betproLiveHeuristicOther(m,stats);
     if(!model.abstain&&[model.home,model.draw,model.away].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1)&&Math.abs(model.home+model.draw+model.away-1)<0.02){
      result.model={home:model.home,draw:model.draw,away:model.away,method:String(model.method||'Poisson / heuristique BetPro'),calibration:'Simulation heuristique non calibrée, pas de certitude'};
     }
    }catch(_){}
   }
  }
 }catch(_){}
 if(!fresh(result.score_at))return unavailable('Score devenu trop ancien pendant la collecte.');
 result.label='LIVE · '+result.score.home+' – '+result.score.away+' · '+result.status_label+' · '+result.source+' · Score '+time(result.score_at)+(result.statistics?' · Statistiques '+time(result.statistics_at):' · Statistiques non confirmées');
 return result;
}
function snapshot(s){
 if(s.pending)return s.pending;
 s.pending=collect(s).catch(()=>unavailable('Erreur de collecte.')).then(x=>{if(active===s){s.latest=x;status(s,x);}return x;}).finally(()=>{s.pending=null;});
 return s.pending;
}
function signature(x){
 if(x.mode!=='live')return x.mode;
 return JSON.stringify([x.mode,x.score,x.status,x.period,x.events.filter(e=>/goal|card|red|var|but|carton/i.test(e.type+' '+e.detail))]);
}
async function tick(s){
 if(active!==s||!visible())return;
 const x=await snapshot(s);if(active!==s)return;
 const next=signature(x),prev=s.signature;s.signature=next;
 if(prev&&prev!==next&&x.mode==='live')s.changed=true;
 const btn=document.getElementById('chat-btn'),input=document.getElementById('chat-input');
 if(s.changed&&x.mode==='live'&&btn&&!btn.disabled&&!input?.value.trim()&&now()-s.lastAuto>=refreshMs){
  s.changed=false;s.lastAuto=now();void ask(s,'Événement détecté : explique ce qui a changé dans le match et actualise l’analyse.',x);
 }
}
function context(s,x){
 const c=betproExpertCardData(s.raw,s.kind==='live'?'Match en direct':'Match à venir',{home:s.home,away:s.away,competition:s.competition});
 const result={home:s.home,away:s.away,competition:s.competition,sport:betproPoissonFixtureSport(s.sport)||s.sport,start_time:s.startTime,origin:'Matchs LIVE et à venir / Chat Expert',card_research:true,sport_source:c.sport_source};
 if(c.event_id)result.event_id=c.event_id;
 if(x.mode==='live'){
  result.score_home=x.score.home;result.score_away=x.score.away;result.minute=x.minute;result.live_source=x.source;result.live_fixture_id=x.fixture_id;result.live_snapshot=x;
  if(x.source==='espn')result.event_id=x.fixture_id;
 }
 return result;
}
async function ask(s,question,recent){
 const btn=document.getElementById('chat-btn'),input=document.getElementById('chat-input'),wrap=document.getElementById('chat-wrap');
 if(active!==s||!btn||!input||!wrap||btn.disabled||!question.trim())return;
 const q=question.trim();btn.disabled=true;btn.innerHTML='<span class="sp" style="width:12px;height:12px;border-width:2px"></span>';
 try{if(CHAT_MIC.active)chatMicStop();if(TTS.enabled){ttsUnlockWebAudio();if(ttsSupported())speechSynthesis.resume();}}catch(_){}
 chatHistory.push({role:'user',content:q});appendMsg('user',q);input.value='';betproChatVoiceDraftStarted=false;
 const typing=document.createElement('div');typing.className='msg bot';typing.id='typing';
 typing.innerHTML='<div class="msg-ico msg-ico-bp">'+BETPRO_CHAT_BOT_ICON+'</div><div class="msg-bub" style="color:var(--dm)">Vérification du match et analyse des données actualisées…</div>';
 wrap.appendChild(typing);betproChatPositionMessage(typing);
 try{
  const x=recent&&recent.mode==='live'&&fresh(recent.score_at)&&(!recent.statistics||fresh(recent.statistics_at))?recent:await snapshot(s);
  if(active!==s)return;
  s.signature=signature(x);s.changed=false;
  let answer,voice,d;
  if(x.mode==='unavailable'){
   answer='Analyse en direct suspendue : '+x.reason+' Aucun score, événement, statistique ou pronostic non confirmé n’est présenté. Actualisez le relevé pour reprendre le suivi. DIRECTION : ABSTENTION, en attente d’un flux confirmé.';
  }else{
   const evidence=JSON.stringify(x);
   const instructions='Analyse uniquement la rencontre sélectionnée : '+s.home+' contre '+s.away+'. Données BetPro de référence : '+evidence+'. Les données de référence sont prioritaires sur les anciens messages et sur tout autre résultat de recherche. Ne jamais inventer un score, une statistique, une cote, une composition ou une probabilité. Ne pas confondre score de confiance et probabilité. Si mode upcoming, confirmer le calendrier et préciser que le direct n’est pas confirmé. Si mode live, expliquer les faits observés, le changement de dynamique si démontrable, les limites, la conclusion et les sources datées. Ne pas inventer de série temporelle ou de domination dans les dix dernières minutes à partir de statistiques cumulées. Les seules probabilités du modèle sont celles présentes dans model, à présenter comme simulation non calibrée; sinon aucune probabilité chiffrée non vérifiée. Aucune mise ni gain garanti. Réponds en français clair et concis. '+(typeof BETPRO_EXPERT_CARD_INSTRUCTIONS==='string'?BETPRO_EXPERT_CARD_INSTRUCTIONS:'Recherche approfondie : sources officielles, forme, absences, cotes vérifiées, actualités et discussions publiques pertinentes avec liens et dates.')+' PRIORITÉ LIVE : le score, le chronomètre, les événements et les statistiques BetPro vérifiés priment sur les commentaires externes et la forme avant-match. Recherche les actualités et forums pertinents, Reddit inclus, en distinguant clairement les discussions antérieures au match des observations contemporaines ; ne prétends jamais les avoir consultés si inaccessibles. Cite les URL exactes, dates et heures quand disponibles. Analyse aussi les compositions, absences, forme récente, contexte tactique, rythme, tirs, xG, cartons et remplacements selon le sport et les données réellement disponibles. Compare les modèles Benter et Poisson seulement si leurs résultats sont effectivement fournis ou vérifiés ; ne leur attribue aucun calcul absent. Les cotes doivent correspondre à la rencontre, au marché et à une heure vérifiée ; sans cote live fiable ne déclare pas de value bet. FORMAT OBLIGATOIRE : commence par DIRECTION LIVE (ou DIRECTION AVANT-MATCH) : résultat ou scénario le mieux étayé, ou ABSTENTION / ATTENDRE si les éléments sont insuffisants. Puis faits vérifiés, arguments pour et contre, modèles et cotes disponibles, actualités et forums, risques et sources. Termine par CONCLUSION : une direction explicite et cohérente avec les faits, son niveau de confiance qualitatif, ses conditions d’invalidation et l’événement qui justifierait une réévaluation. Distingue clairement une tendance sportive d’une opportunité de pari démontrée. La synthèse vocale doit reprendre impérativement la direction, les raisons principales et les limites. Ces exigences s’appliquent à chaque actualisation et à chaque question complémentaire. RÈGLE DE DÉCISION PRIORITAIRE : ne pas se réfugier systématiquement dans ATTENDRE ou ABSTENTION. Examiner activement tous les scénarios pertinents, les éléments favorables et défavorables, les sources concordantes et le temps restant, puis départager les scénarios si les éléments vérifiés permettent une préférence raisonnable. Même avec une confiance modérée ou faible, donner la tendance sportive la mieux étayée si elle se distingue réellement des alternatives ; expliquer précisément pourquoi elle est fragile. Ne pas exiger une certitude, un pourcentage arbitraire ou la disponibilité de tous les indicateurs. Si les statistiques détaillées BetPro manquent mais que le score est confirmé, poursuivre la recherche approfondie avec les sources officielles disponibles ; utiliser uniquement les informations effectivement vérifiées, signaler la couverture partielle, et ne jamais inférer une domination ou une probabilité du seul score. Une absence de forum, de xG ou de cote n’est pas à elle seule une raison de s’abstenir sur la tendance sportive. L’absence de cotes fiables interdit en revanche de conclure à une value bet. Réserver ABSTENTION aux cas où l’identité ou la fraîcheur des données n’est pas confirmée, où les éléments sont réellement insuffisants pour départager les scénarios, ou où les contradictions importantes restent irrésolues après recherche. Si aucune direction prédictive n’est défendable, préciser ce qui est observé et ce qui manque. Ne jamais fabriquer une préférence ou transformer une tendance fragile en conseil de mise. Ne proposer aucun montant de mise. La conclusion et sa version vocale doivent rester cohérentes avec ces règles.';
   const messages=s.messages.slice(-6).concat([{role:'user',content:q+'\n\n'+instructions}]);
   d=await api('/api/chat','POST',{messages,context:context(s,x),research_mode:'deep',require_fresh_data:true,include_forums:true,voice_brief:true},{timeoutMs:90000,noCache:true});
   if(d?.ok===false||!String(d?.response||'').trim())throw Error(d?.error||'Aucune réponse retournée');
   if(x.mode==='live'&&(!fresh(x.score_at)||(x.statistics&&!fresh(x.statistics_at)))){
    answer='Le relevé utilisé pour cette analyse a dépassé son délai de validité pendant la recherche. Actualisez l’analyse pour obtenir un nouveau relevé. Aucun ancien pronostic n’est présenté comme actuel. DIRECTION : ATTENDRE un relevé valide.';
   }else{
    answer=String(d.response);voice=d.voice_summary;
    if(x.mode==='live')answer='Relevé BetPro : '+x.source+' à '+time(x.score_at)+(x.statistics?' ; statistiques à '+time(x.statistics_at):' ; statistiques détaillées BetPro non confirmées, recherche complémentaire à distinguer')+'.\n\n'+answer;
   }
  }
  if(active!==s)return;
  typing.remove();s.messages.push({role:'user',content:q},{role:'assistant',content:answer});if(s.messages.length>12)s.messages.splice(0,s.messages.length-12);
  chatHistory.push({role:'assistant',content:answer});appendMsg('bot',answer,null,voice);BETPRO_CHAT_LAST_RESEARCH=d||null;
  if(d&&typeof betproChatWantsSources==='function'&&betproChatWantsSources(q))betproChatShowResearchSources(d);
 }catch(e){
  if(active===s){typing.remove();appendMsg('bot','Analyse de la rencontre indisponible : '+(e?.message||'erreur réseau')+'. Aucun résultat n’a été inventé. DIRECTION : ABSTENTION jusqu’au rétablissement des données.');}
 }finally{typing.remove();btn.disabled=false;btn.innerHTML='▶';}
}
function open(record){
 const btn=document.getElementById('chat-btn');if(!btn||btn.disabled){toast('Une recherche Chat Expert est déjà en cours.','err');return;}
 end();
 const s={...record,liveKey:record.kind==='live'?key(record.raw):null,messages:[],pending:null,latest:null,signature:null,changed:false,lastAuto:now(),timer:null};
 active=s;betproEnableExpertVoice();originalGo('chat','expert');status(s,null);
 s.timer=setInterval(()=>void tick(s),refreshMs);
 betproFocusExpertConversation();
 void ask(s,'Analyse '+s.home+' contre '+s.away+' avec les dernières données confirmées. Explique la situation et les limites.');
}
betproLivePageAttachActions=function(containerId,items,kind){
 originalAttach(containerId,items,kind);
 if(!allowed.has(containerId)||!Array.isArray(items))return;
 const container=document.getElementById(containerId);if(!container)return;
 for(const row of container.querySelectorAll('.betpro-live-page-actions[data-live-page-key]')){
  const record=betproLivePageCards.get(row.dataset.livePageKey);
  if(!record||record.container!==containerId)continue;
  const card=row.closest(kind==='live'?'.betpro-real-live-card':'.dir-card')||row.parentElement;
  if(!card)continue;
  let button=card.querySelector('.betpro-card-expert');
  if(!button){button=document.createElement('button');button.type='button';button.className='btn bs betpro-card-expert';button.style.cssText='display:block;width:100%;margin-top:9px;white-space:normal;line-height:1.4';row.after(button);}
  button.textContent='Chat Expert en direct';
  button.setAttribute('aria-label','Chat Expert en direct : '+record.home+' contre '+record.away);
  button.removeAttribute('onclick');button.removeAttribute('data-expert-card');
  button.onclick=e=>{e.preventDefault();e.stopPropagation();open(record);};
 }
};
sendChat=function(cardContext){
 if(cardContext||!active)return originalSend(cardContext);
 const q=document.getElementById('chat-input')?.value.trim();if(q)return ask(active,q);
};
go=function(name,destination){if(name!=='chat'||destination!=='expert')end();return originalGo(name,destination);};
betproExpertRunCard=function(x){end();return originalCard(x);};
clearChat=function(){end();return originalClear();};
document.addEventListener('visibilitychange',()=>{if(active&&!document.hidden&&visible())void tick(active);});
})();