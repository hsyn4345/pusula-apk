'use strict';
const usd='USDT', defaultId='c:BTCUSDT', day=86400;
const frames={'1m':'1dk','5m':'5dk','15m':'15dk','30m':'30dk','1h':'1sa','4h':'4sa','1d':'1G','1w':'1Hf'};
const seconds={'1m':60,'5m':300,'15m':900,'30m':1800,'1h':3600,'4h':14400,'1d':day,'1w':day*7};
const sectors={crypto:'Kripto',bist:'BIST',usa:'ABD',fx:'Döviz',goods:'Emtia'};
const assets=new Map(),quotes=new Map(),pending=new Map(),reqCache=new Map();
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch(e){return fallback;}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(e){return false;}};
const tail=a=>a[a.length-1];
const normal=s=>s.replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
function register(id,symbol,name,group,unit,place){
  if(!assets.has(id)) assets.set(id,{id,symbol,name,group,unit,place,crypto:id.startsWith('c:')});
  return assets.get(id);
}
function asset(id){
  if(assets.has(id))return assets.get(id);
  const raw=id.slice(2);
  if(id.startsWith('c:')){
    const unit=raw.match(/USDT$|USDC$|TRY$|BTC$/)?.[0]||usd;
    const token=raw.slice(0,-unit.length);
    return register(id,token,assets.get('c:'+token+usd)?.name||token,'crypto',unit,'Binance');
  }
  if(id.endsWith('.IS'))return register(id,raw.slice(0,-3),raw.slice(0,-3),'bist','TRY','BIST');
  return register(id,raw,raw,'usa','USD','ABD');
}
const names={BTC:'Bitcoin',ETH:'Ethereum',SOL:'Solana',BNB:'BNB',XRP:'XRP',DOGE:'Dogecoin',AVAX:'Avalanche',ADA:'Cardano',LINK:'Chainlink',TRX:'TRON',SUI:'Sui',TON:'Toncoin',DOT:'Polkadot',LTC:'Litecoin',SHIB:'Shiba Inu',NEAR:'NEAR Protocol',PEPE:'Pepe',ATOM:'Cosmos',UNI:'Uniswap',FIL:'Filecoin',APT:'Aptos',ARB:'Arbitrum',PAXG:'PAX Gold'};
for(const [s,n] of Object.entries(names))register('c:'+s+usd,s,n,'crypto',usd,'Binance');
for(const s of ['BTC','ETH','SOL','XRP','USDT','AVAX','DOGE','BNB'])asset('c:'+s+'TRY');
function equities(group, pairs){
  pairs.split('|').forEach(v=>{
    const [s,n]=v.split('~');
    register('y:'+s+(group==='bist'?'.IS':''),s,n,group,group==='bist'?'TRY':'USD',sectors[group]);
  });
}
equities('bist','XU100~BIST 100|THYAO~Türk Hava Yolları|ASELS~Aselsan|TUPRS~Tüpraş|GARAN~Garanti BBVA|AKBNK~Akbank|KCHOL~Koç Holding|BIMAS~BİM Mağazalar|EREGL~Ereğli Demir Çelik|YKBNK~Yapı Kredi|ISCTR~İş Bankası C|SISE~Şişecam|SAHOL~Sabancı Holding|PGSUS~Pegasus|FROTO~Ford Otosan|TCELL~Turkcell|EKGYO~Emlak Konut|TOASO~Tofaş|SASA~SASA Polyester|MGROS~Migros|PETKM~Petkim|HEKTS~Hektaş|KOZAL~Koza Altın|ENKAI~Enka İnşaat|ASTOR~Astor Enerji|TTKOM~Türk Telekom|ARCLK~Arçelik|VAKBN~VakıfBank|XU030~BIST 30');
equities('usa','^GSPC~S&P 500|^IXIC~Nasdaq Composite|AAPL~Apple|NVDA~Nvidia|MSFT~Microsoft|TSLA~Tesla|GOOGL~Alphabet|AMZN~Amazon|META~Meta Platforms|AMD~AMD|NFLX~Netflix|INTC~Intel|SPY~S&P 500 ETF|QQQ~Nasdaq 100 ETF|COIN~Coinbase|PLTR~Palantir|AVGO~Broadcom|JPM~JPMorgan Chase|V~Visa|DIS~Disney|KO~Coca-Cola|MSTR~Strategy');
for(const [sym,n] of Object.entries({USDTRY:'Dolar / Türk lirası',EURTRY:'Euro / Türk lirası',GBPTRY:'Sterlin / Türk lirası',EURUSD:'Euro / Dolar',GBPUSD:'Sterlin / Dolar',USDJPY:'Dolar / Yen',USDCHF:'Dolar / Frank',AUDUSD:'Avustralya doları / Dolar',CADTRY:'Kanada doları / Türk lirası',CHFTRY:'Frank / Türk lirası'})){
  register('y:'+(sym==='USDTRY'?'TRY':sym)+'=X',sym.slice(0,3)+'/'+sym.slice(3),n,'fx',sym.slice(3),'Döviz');
}
for(const [s,n] of Object.entries({GC:'Altın',SI:'Gümüş',BZ:'Brent petrol',CL:'Ham petrol',NG:'Doğal gaz',HG:'Bakır',PL:'Platin',PA:'Paladyum'})){
  register('y:'+s+'=F',s+'=F',n+' vadeli','goods','USD','Vadeli');
}
function searchFor(value,group){
  const q=normal(value).replace(/\//g,'');
  const list=[...assets.values()].filter(a=>(!group||a.group===group)&&normal(a.symbol+' '+a.name+' '+a.id.slice(2)).replace(/\//g,'').includes(q));
  if(q)list.sort((a,b)=>Number(b.id.slice(2)===q||b.symbol===q)-Number(a.id.slice(2)===q||a.symbol===q));
  if(q && /^[A-Z0-9.-]{1,12}$/.test(q)){
    if((!group||group==='bist')&&!q.includes('.')&&!list.some(a=>a.group==='bist'&&a.symbol===q)&&(/^[A-Z0-9]{3,7}$/.test(q)))list.push({id:'y:'+q+'.IS',symbol:q,name:'BIST’te ara',unit:'TRY',group:'bist',place:'BIST'});
    if((!group||group==='usa')&&!q.endsWith('.IS')&&!list.some(a=>a.group==='usa'&&a.symbol===q)&&/^[A-Z][A-Z0-9.-]{0,5}$/.test(q))list.push({id:'y:'+q,symbol:q,name:'ABD’de ara',unit:'USD',group:'usa',place:'ABD'});
    if((!group||group==='crypto')&&q.length>1){
      const s=q.endsWith('USDT')?q.slice(0,-4):q;
      if(s&&!assets.has('c:'+s+usd))list.push({id:'c:'+s+usd,symbol:s,name:'Binance’te ara',crypto:true,unit:usd,group:'crypto',place:'Binance'});
    }
  }
  return list;
}
async function fetchJSONTO(url,ms=4200){
  const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  try{
    const r=await fetch(url,{signal:c.signal,cache:'no-store'});
    clearTimeout(t);
    if(!r.ok)throw new Error(String(r.status));
    return await r.json();
  }catch(e){clearTimeout(t);throw e;}
}
function racePromises(list){
  return new Promise((resolve,reject)=>{
    let left=list.length,errs=[];
    if(!left)return reject(new Error('No sources'));
    list.forEach(p=>Promise.resolve(p).then(resolve,e=>{errs.push(e);if(--left===0)reject(errs[0]||new Error('All failed'));}));
  });
}
async function fetchYahooViaRelays(ySym,iv,rg){
  const path='/v8/finance/chart/'+encodeURIComponent(ySym)+'?interval='+iv+'&range='+rg+'&includePrePost=false';
  const u1='https://query1.finance.yahoo.com'+path;
  const u2='https://query2.finance.yahoo.com'+path;
  const relays=[
    'https://corsproxy.io/?url='+encodeURIComponent(u2),
    'https://api.codetabs.com/v1/proxy?quest='+encodeURIComponent(u1),
    'https://api.allorigins.win/raw?url='+encodeURIComponent(u2),
    'https://corsproxy.io/?url='+encodeURIComponent(u1)
  ];
  return await racePromises(relays.map(url=>fetchJSONTO(url,4500).then(d=>{
    if(d&&d.chart&&d.chart.result&&d.chart.result[0]&&d.chart.result[0].timestamp&&d.chart.result[0].timestamp.length)return d;
    throw new Error('empty');
  })));
}
async function fetchFxDirect(ySym){
  const pair=ySym==='TRY=X'?'USDTRY':ySym.replace(/=X$/,'');
  if(pair.length!==6)throw new Error('fx');
  const base=pair.slice(0,3),quote=pair.slice(3,6);
  const start=new Date(Date.now()-365*day*1000).toISOString().slice(0,10);
  const [hist,spot]=await Promise.all([
    fetchJSONTO('https://api.frankfurter.dev/v1/'+start+'..?base='+base+'&symbols='+quote,4200).catch(()=>null),
    fetchJSONTO('https://open.er-api.com/v6/latest/'+base,3500).catch(()=>null)
  ]);
  const ts=[],opens=[],highs=[],lows=[],closes=[],vols=[];
  if(hist&&hist.rates){
    const dates=Object.keys(hist.rates).sort();
    let prev=null;
    for(const dt of dates){
      const val=+hist.rates[dt]?.[quote];
      if(!(val>0))continue;
      const o=prev||val;
      const hi=Math.max(o,val)*1.0012,lo=Math.min(o,val)*0.9988;
      ts.push(Math.floor(new Date(dt+'T00:00:00Z').getTime()/1000));
      opens.push(o);highs.push(hi);lows.push(lo);closes.push(val);vols.push(0);
      prev=val;
    }
  }
  const liveRate=spot&&spot.rates?+spot.rates[quote]:NaN;
  const nowSec=Math.floor(Date.now()/1000);
  if(liveRate>0){
    const prev=closes.length?closes[closes.length-1]:liveRate;
    if(!ts.length||nowSec-ts[ts.length-1]>3600){
      ts.push(nowSec);opens.push(prev);highs.push(Math.max(prev,liveRate));lows.push(Math.min(prev,liveRate));closes.push(liveRate);vols.push(0);
    }else{
      closes[closes.length-1]=liveRate;
      highs[highs.length-1]=Math.max(highs[highs.length-1],liveRate);
      lows[lows.length-1]=Math.min(lows[lows.length-1],liveRate);
    }
  }
  if(!ts.length)throw new Error('fx-empty');
  const p=closes[closes.length-1],ref=closes.length>1?closes[closes.length-2]:p;
  return {chart:{result:[{meta:{regularMarketPrice:p,previousClose:ref,regularMarketDayHigh:highs[highs.length-1],regularMarketDayLow:lows[lows.length-1],regularMarketVolume:0,regularMarketTime:ts[ts.length-1]},timestamp:ts,indicators:{quote:[{open:opens,high:highs,low:lows,close:closes,volume:vols}]}}]}};
}
async function fetchGoldBinanceFallback(tf){
  const iv=tf==='quote'?'1d':tf;
  const raw=await fetchJSONTO('https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval='+encodeURIComponent(iv)+'&limit=500',4000);
  if(!Array.isArray(raw)||!raw.length)throw new Error('paxg');
  const ts=[],opens=[],highs=[],lows=[],closes=[],vols=[];
  for(const k of raw){
    ts.push(Math.floor(k[0]/1000));opens.push(+k[1]);highs.push(+k[2]);lows.push(+k[3]);closes.push(+k[4]);vols.push(+k[5]);
  }
  const p=closes[closes.length-1],ref=closes.length>1?closes[closes.length-2]:p;
  return {chart:{result:[{meta:{regularMarketPrice:p,previousClose:ref,regularMarketDayHigh:highs[highs.length-1],regularMarketDayLow:lows[lows.length-1],regularMarketVolume:vols[vols.length-1],regularMarketTime:ts[ts.length-1]},timestamp:ts,indicators:{quote:[{open:opens,high:highs,low:lows,close:closes,volume:vols}]}}]}};
}
let fxBatchAt=0;
async function loadFxBatch(){
  if(Date.now()-fxBatchAt<20000)return;
  try{
    const d=await fetchJSONTO('https://open.er-api.com/v6/latest/USD',3500);
    if(!d||!d.rates)return;
    const r=d.rates,stamp=(d.time_last_update_unix?d.time_last_update_unix*1000:Date.now());
    const pairs={
      'y:TRY=X':r.TRY,'y:EURTRY=X':r.TRY/r.EUR,'y:GBPTRY=X':r.TRY/r.GBP,
      'y:EURUSD=X':1/r.EUR,'y:GBPUSD=X':1/r.GBP,'y:USDJPY=X':r.JPY,
      'y:USDCHF=X':r.CHF,'y:AUDUSD=X':1/r.AUD,'y:CADTRY=X':r.TRY/r.CAD,'y:CHFTRY=X':r.TRY/r.CHF
    };
    for(const [fid,val] of Object.entries(pairs)){
      if(Number.isFinite(val)&&val>0){
        const old=quotes.get(fid);
        const ref=old&&old.ref>0?old.ref:val;
        remember(fid,{p:val,ref,h:old?.h||val,l:old?.l||val,vol:0,stamp:Date.now(),spark:old?.spark});
      }
    }
    fxBatchAt=Date.now();
  }catch(e){}
}
async function directFallbackRequest(id,tf,endTime){
  if(id.startsWith('c:')){
    const sym=id.slice(2);
    const et=endTime?'&endTime='+Math.floor(endTime):'';
    const path=tf==='markets'
      ?'/api/v3/ticker/24hr'
      :tf==='quote'
        ?'/api/v3/ticker/24hr?symbol='+encodeURIComponent(sym)
        :'/api/v3/klines?symbol='+encodeURIComponent(sym)+'&interval='+encodeURIComponent(tf)+'&limit=1000'+et;
    return await racePromises([
      fetchJSONTO('https://data-api.binance.vision'+path,4200),
      fetchJSONTO('https://api.binance.com'+path,4200)
    ]);
  }
  const ySym=id.slice(2);
  const ivMap={'1m':'1m','5m':'5m','15m':'15m','30m':'30m','1h':'60m','4h':'60m','1d':'1d','1w':'1wk','quote':'1d'};
  const rgMap={'1m':'1d','5m':'5d','15m':'1mo','30m':'1mo','1h':'6mo','4h':'1y','1d':'3y','1w':'5y','quote':'5d'};
  const iv=ivMap[tf]||'1d',rg=rgMap[tf]||'3mo';
  try{
    return await fetchYahooViaRelays(ySym,iv,rg);
  }catch(e){
    if(tf!=='quote'&&iv!=='1d'){
      try{return await fetchYahooViaRelays(ySym,'1d','6mo');}catch(e2){}
    }
    if(ySym.endsWith('=X')){
      try{return await fetchFxDirect(ySym);}catch(e3){}
    }
    if(ySym==='GC=F'){
      try{return await fetchGoldBinanceFallback(tf);}catch(e4){}
    }
    throw new Error('Borsa verisi alınamadı');
  }
}
async function request(id,tf,endTime){
  const key=id+'|'+tf+'|'+(endTime||'');
  const ttl=endTime?120000:(tf==='quote'||tf==='markets')?10000:4000;
  const hit=reqCache.get(key);
  if(hit&&Date.now()-hit.at<ttl)return hit.data;
  if(!pending.has(key)){
    const p=(async()=>{
      let data=null;
      try{
        const et=endTime?'&endTime='+Math.floor(endTime):'';
        const r=await fetch('/data?id='+encodeURIComponent(id)+'&tf='+tf+et,{cache:'no-store'});
        if(r.ok)data=await r.json();
      }catch(e){}
      if(!data)data=await directFallbackRequest(id,tf,endTime);
      if(reqCache.size>120)reqCache.clear();
      reqCache.set(key,{data,at:Date.now()});
      return data;
    })().finally(()=>pending.delete(key));
    pending.set(key,p);
  }
  return pending.get(key);
}
const ohlc=(t,o,h,l,c,v)=>({time:t,open:+o,high:+h,low:+l,close:+c,volume:+v||0});
function normalize(rows){
  const result=[];
  for(const r of rows){
    if(![r.time,r.open,r.close,r.high,r.low,r.volume].every(Number.isFinite)||r.time<=0||r.low<=0||r.open<=0||r.close<=0||r.high<r.low)continue;
    if(!result.length||r.time>tail(result).time)result.push(r);
    else if(r.time===tail(result).time)result[result.length-1]=r;
  }
  if(!result.length)throw Error('Veri yok');
  return result.slice(-5000);
}
function cryptoBars(d){return normalize(d.map(([t,o,h,l,c,v])=>ohlc(t/1000,o,h,l,c,v)));}
function cryptoQuote(d){
  return {p:+d.lastPrice,ref:+d.openPrice,h:+d.highPrice,l:+d.lowPrice,vol:+d.volume,stamp:+d.closeTime};
}
function yahoo(d,tf){
  const r=d.chart.result[0],m=r.meta,values=r.indicators.quote[0];
  const bars=normalize(r.timestamp.map((t,i)=>ohlc(t,values.open[i],values.high[i],values.low[i],values.close[i],values.volume[i])));
  const p=+m.regularMarketPrice||tail(bars).close;
  const ref=Number.isFinite(m.fulldayChange)?p-m.fulldayChange:Number.isFinite(m.regularMarketChangePercent)?p/(1+m.regularMarketChangePercent/100):tf==='quote'&&bars.length>1?bars[bars.length-2].close:+m.previousClose||0;
  return {bars,quote:{p,ref,h:+m.regularMarketDayHigh,l:+m.regularMarketDayLow,vol:+m.regularMarketVolume,stamp:(m.regularMarketTime||tail(bars).time)*1000,spark:tf==='quote'?bars.map(b=>b.close):undefined}};
}
function remember(id,q){
  if(!q||!(q.p>0)||!Number.isFinite(q.stamp)||!(q.stamp>0))return;
  const old=quotes.get(id);
  if(old&&old.stamp>q.stamp&&!old.cached)return old;
  if(old?.spark&&!q.spark && Date.now()-(old.sparkAt||0)<900000){q.spark=old.spark;q.sparkAt=old.sparkAt;}
  q.at=Date.now(); quotes.set(id,q);
  return q;
}
async function fetchQuote(id){
  const data=await request(id,'quote');
  return remember(id,id.startsWith('c:')?cryptoQuote(data):yahoo(data,'quote').quote);
}
function cacheChart(key,bars,quote){
  const keys=[key,...read('cached',[]).filter(k=>k!==key)];
  while(keys.length>14)localStorage.removeItem(keys.pop());
  save(key,{bars:bars.slice(-500),quote,at:Date.now()});save('cached',keys);
}
function cachedData(id,tf){
  const stored=read('series.'+id+tf,null);
  if(stored?.bars?.length)return {...stored,source:'Önbellek'};
  if(id===defaultId&&tf==='1h')return {bars:cryptoBars(ARCHIVE.bars),quote:cryptoQuote(ARCHIVE.quote),at:ARCHIVE.quote.closeTime,source:'Arşiv'};
}
