// Isolated Apps Script research module. No trigger, no mail, no key in source.
// Market IDs and sport IDs must be mapped from verified /v4/markets and /v4/sports metadata.
// Input fixtures must be cached and settled. Historical endpoint is quota-free; 3.2 s between calls.
// Do not append these samples to live recommendations or infer betting profitability.

function opNormalizeName_(v) {
  return String(v||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}

function opMatchFixture_(event,fixtures) {
  const start=Number(event.startsAt);
  if(!Number.isFinite(start)||start<=0||!Number.isInteger(event.sportId))return null;
  const h=opNormalizeName_(event.home), a=opNormalizeName_(event.away);
  if(!h||!a||h===a)return null;
  const candidates=fixtures.filter(f=>f.statusId===2&&f.sportId===event.sportId&&/^id[0-9]+$/.test(String(f.fixtureId))&&Math.abs(Date.parse(f.startTime)-start)<=60*60*1000).map(f=>{
    const f1=opNormalizeName_(f.participant1Name), f2=opNormalizeName_(f.participant2Name);
    return {f,orientation:f1===h&&f2===a?"normal":f1===a&&f2===h?"reversed":null};
  }).filter(x=>x.orientation);
  return candidates.length===1?{fixture:candidates[0].f,orientation:candidates[0].orientation}:null;
}

function opCutoff_(fixture) {
  if(fixture.statusId!==2)return null;
  const planned=Date.parse(fixture.startTime);
  const actual=Date.parse(fixture.trueStartTime||"");
  if(!Number.isFinite(planned))return null;
  return Math.min(planned,Number.isFinite(actual)?actual:planned)-60000;
}

function opHistoricalReference_(payload,fixture,book,market) {
  if(payload.fixtureId!==fixture.fixtureId)return null;
  const cutoff=opCutoff_(fixture);
  if(!Number.isFinite(cutoff)||!market||!Array.isArray(market.outcomes))return null;
  const sides=market.outcomes.map(x=>x.side).sort().join(",");
  if(sides!=="p1,p2"&&sides!=="draw,p1,p2")return null;
  if(new Set(market.outcomes.map(x=>String(x.outcomeId))).size!==market.outcomes.length)return null;
  const m=payload.bookmakers?.[book]?.markets?.[String(market.marketId)];
  const selected={}; let inv=0;
  for(const spec of market.outcomes){
    const hist=m?.outcomes?.[String(spec.outcomeId)]?.players?.["0"];
    if(!Array.isArray(hist))return null;
    const valid=hist.map(r=>({...r,t:Date.parse(r.createdAt)})).filter(r=>Number.isFinite(r.t)&&r.t<=cutoff).sort((a,b)=>b.t-a.t);
    const r=valid[0];
    if(!r||r.active!==true||typeof r.price!=="number"||!Number.isFinite(r.price)||r.price<=1||cutoff-r.t>12*3600000)return null;
    if(valid.length>1&&valid[1].t===r.t&&(valid[1].price!==r.price||valid[1].active!==r.active))return null;
    selected[spec.side]={price:r.price,at:new Date(r.t).toISOString()};
    inv+=1/r.price;
  }
  if(inv<0.90||inv>1.40)return null;
  const probabilities={};
  for(const [side,v] of Object.entries(selected))probabilities[side]=(1/v.price)/inv;
  return {fixtureId:fixture.fixtureId,book,marketId:String(market.marketId),cutoff:new Date(cutoff).toISOString(),overround:inv-1,probabilities,prices:selected,referenceType:"PREMATCH_ONLY"};
}

function opGradeArchived_(event,match,reference){
  if(!match||!reference||match.fixture.fixtureId!==reference.fixtureId||!["won","lost"].includes(event.status)||!Number.isFinite(event.probability)||event.probability<0||event.probability>100)return null;
  const leader=opNormalizeName_(event.leader);
  const home=opNormalizeName_(event.home),away=opNormalizeName_(event.away);
  if(!leader||(leader!==home&&leader!==away)||home===away)return null;
  const side=(leader===home)===(match.orientation==="normal")?"p1":"p2";
  const marketProbability=reference.probabilities[side];
  if(!Number.isFinite(marketProbability))return null;
  const observed=event.status==="won"?1:0, modelProbability=event.probability/100;
  const note="Pre-match market reference versus archived live model; timing differs. No return or profit estimate.";
  return {fixtureId:reference.fixtureId,sport:event.sport,book:reference.book,observed,modelProbability,marketProbability,modelBrier:(modelProbability-observed)**2,marketBrier:(marketProbability-observed)**2,startsAt:event.startsAt,observedAt:event.observedAt,comparisonNote:note};
}

function opFetchHistoricalBatch_(apiKey,items) {
  if(typeof apiKey!=="string"||!apiKey.trim())throw new Error("Missing authorized API key");
  if(!Array.isArray(items)||items.length>12)throw new Error("Research batch max 12");
  const out=[],seen=new Set();
  for(const item of items){
    const f=item.fixture;
    if(!f||f.statusId!==2||!/^id[0-9]+$/.test(String(f.fixtureId))||seen.has(f.fixtureId))continue;
    if(out.length)Utilities.sleep(3200);
    seen.add(f.fixtureId);
    let response, code;
    try{
      const path="https://api.oddspapi.io/v4/historical-odds?fixtureId="+encodeURIComponent(f.fixtureId)+"&bookmakers="+encodeURIComponent("pinnacle")+"&apiKey="+encodeURIComponent(apiKey);
      response=UrlFetchApp.fetch(path,{muteHttpExceptions:true,followRedirects:false});
      code=response.getResponseCode();
    }catch(err){out.push({fixtureId:f.fixtureId,status:"transport_error"});break;}
    if(code!==200){out.push({fixtureId:f.fixtureId,status:"http_"+code});if([401,403,429].includes(code)||code>=500)break;continue;}
    try{
      const reference=opHistoricalReference_(JSON.parse(response.getContentText()),f,"pinnacle",item.market);
      out.push({fixtureId:f.fixtureId,status:reference?"ok":"missing_comparable_odds",reference});
    }catch(err){out.push({fixtureId:f.fixtureId,status:"invalid_payload"});}
  }
  return out;
}

function testOddsResearchModule_(){
  const f={fixtureId:"id123456",sportId:10,statusId:2,startTime:"2026-12-01T18:00:00Z",participant1Name:"A Team",participant2Name:"B Team"};
  const e={sport:"soccer",sportId:10,startsAt:Date.parse(f.startTime),leader:"A Team",home:"A Team",away:"B Team",status:"won",probability:80,observedAt:Date.parse("2026-12-01T19:20:00Z")};
  const market={marketId:101,outcomes:[{outcomeId:1,side:"p1"},{outcomeId:2,side:"draw"},{outcomeId:3,side:"p2"}]};
  const row=(price,active=true,createdAt="2026-12-01T17:50:00Z")=>({price,active,createdAt});
  const payload={fixtureId:f.fixtureId,bookmakers:{pinnacle:{markets:{"101":{outcomes:{"1":{players:{"0":[row(1.9),row(1.01,true,"2026-12-01T18:20:00Z")]}},"2":{players:{"0":[row(3.5)]}},"3":{players:{"0":[row(4.0)]}}}}}}}};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const result=[];
  const ok=(name,cond)=>{if(!cond)throw new Error("Failed "+name);result.push(name);};
  const m=opMatchFixture_(e,[f]);ok("exact settled fixture",m?.orientation==="normal");
  ok("reversed participants",opMatchFixture_({...e,home:e.away,away:e.home},[f])?.orientation==="reversed");
  ok("reject ambiguous fixtures",opMatchFixture_(e,[f,{...f,fixtureId:"id123457"}])===null);
  ok("reject live fixture",opMatchFixture_(e,[{...f,statusId:1}])===null);
  ok("reject wrong sport",opMatchFixture_({...e,sportId:11},[f])===null);
  ok("reject mismatched name",opMatchFixture_({...e,home:"Other Team"},[f])===null);
  const ref=opHistoricalReference_(payload,f,"pinnacle",market);
  ok("ignore later live price",ref?.prices.p1.price===1.9);
  ok("normalize all outcomes",Math.abs(Object.values(ref.probabilities).reduce((a,b)=>a+b,0)-1)<1e-10);
  let p=clone(payload);p.bookmakers.pinnacle.markets["101"].outcomes["1"].players["0"].push(row(1.9,false,"2026-12-01T17:55:00Z"));
  ok("reject suspended closing outcome",opHistoricalReference_(p,f,"pinnacle",market)===null);
  p=clone(payload);delete p.bookmakers.pinnacle.markets["101"].outcomes["2"];
  ok("reject incomplete market",opHistoricalReference_(p,f,"pinnacle",market)===null);
  ok("reject mismatched identity",opHistoricalReference_({...payload,fixtureId:"id999"},f,"pinnacle",market)===null);
  const graded=opGradeArchived_(e,m,ref);ok("correct Brier",Math.abs(graded.modelBrier-0.04)<1e-10);
  ok("reject pending result",opGradeArchived_({...e,status:"pending"},m,ref)===null);
  ok("reject unknown winner",opGradeArchived_({...e,leader:"Unknown"},m,ref)===null);
  return result;
}
