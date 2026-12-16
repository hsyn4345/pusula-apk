'use strict';
const pages={markets:['globe','Piyasalar'],watch:['bookmark','İzleme'],chart:['chart-candlestick','Grafik'],wallet:['wallet','Portföy'],alerts:['bell','Alarmlar']};
let watch=read('watch',[defaultId,'c:ETHUSDT','c:SOLUSDT','y:THYAO.IS','y:TRY=X']),holdings=read('portfolio',[]);
let page='chart',sector='crypto',sort=0,group='',searchText='',intent='chart',sheet='',toastTimer;
let token=0,ws=null,socketAt=0,failed=false,cacheLabel='',asOf=0,lastLoad=0,lastCheck=0,quoteTimer=0,listToken=0,allAt=0,rateLimit=0;
let refresh=read('refresh',true),full=false;
const A=window.PusulaAlerts;
const validId=s=>/^(c:[A-Z0-9]{2,18}(USDT|USDC|TRY|BTC)|y:[A-Z0-9.^=-]{1,20})$/.test(s);
const label=a=>a.crypto?a.symbol+'/'+a.unit:a.symbol;
const icoBtn=(act,ico,aria,data='')=>'<button class="round" data-act="'+act+'" data-v="'+data+'" aria-label="'+aria+'">'+sym(ico)+'</button>';
const button=(act,text,ico='',data='',cls='mainbtn')=>'<button class="'+cls+'" data-act="'+act+'" data-v="'+data+'">'+(ico?sym(ico):'')+text+'</button>';
const rowBtn=(act,text,ico,data='',extra='',on=false)=>'<button class="rowbtn '+(on?'selected':'')+'" data-act="'+act+'" data-v="'+data+'">'+sym(ico)+'<span>'+text+'</span><span class="spacer"></span>'+extra+'</button>';
const toggle='<span class="toggle"></span>';
const priceField=(key,name,value='',placeholder='0,00')=>'<label class="field" for="'+key+'">'+name+'</label><input type="text" inputmode="decimal" autocomplete="off" id="'+key+'" value="'+String(value).replace('.',',')+'" placeholder="'+placeholder+'">';
const readNum=key=>Number($('#'+key).value.trim().replace(/\s/g,'').replace(',','.'));
const logoSvg=path=>'<svg viewBox="0 0 32 32" fill="white">'+path+'</svg>';
const marks={
  BTC:['#f7931a',logoSvg('<path transform="translate(4 4) rotate(14 12 12)" fill-rule="evenodd" d="M6 4H10V1H12V4H14V1H16V4.2C21 5 21.1 10 18 11.5C22 12.4 21.8 19.5 16 20V23H14V20.2H12V23H10V20H5.5L6 17.5H8V6.5H6ZM11.4 6.6V10.5C18.4 11.2 18.1 5.9 11.4 6.6ZM11.4 13V17.6C19.6 18.3 19.3 12.2 11.4 13Z"/>')],
  ETH:['#647aea',logoSvg('<path d="M16 1 7 16l9 5 9-5z M7 18l9 13 9-13-9 5z"/><path fill="#ced8ff" d="M16 1v20l9-5z M16 23v8l9-13z"/>')],
  SOL:['#252637',logoSvg('<path fill="#5df2c5" d="M8 5h21l-5 5H3Z"/><path fill="#6ebcf7" d="M3 13h21l5 5H8Z"/><path fill="#ac6df6" d="M8 21h21l-5 5H3Z"/>')],
  BNB:['#e8b31c',logoSvg('<path d="M4 12 0 16l4 4 4-4zM28 12l4 4-4 4-4-4zM16 12l4 4-4 4-4-4zM6 10 16 0l10 10-4 4-6-6-6 6zM6 22l4-4 6 6 6-6 4 4-10 10z"/>')],
  XRP:['#324052',logoSvg('<path d="M3 5h5l5.7 6a3.5 3.5 0 0 0 4.6 0L24 5h5l-8 8a7 7 0 0 1-10 0zM3 27h5l5.7-6a3.5 3.5 0 0 1 4.6 0l5.7 6h5l-8-8a7 7 0 0 0-10 0z"/>')],
  AVAX:['#ef4b50',logoSvg('<path d="M3 26 15 4q1-2 2 0l4 8-8 14zM17 26l6-10 6 10z"/>')],
  DOGE:['#bda454','Ð'],THYAO:['#e4404c','TH'],ASELS:['#286acd','AS'],XU100:['#24799e','100'],AAPL:['#546278','A'],NVDA:['#66a035','NV'],'GC=F':['#c69c3c','Au'],'SI=F':['#768ba1','Ag']
};
function coin(a){
  const [ink,mark]=marks[a.symbol]||[['#3670b1','#6c56c3','#2d8a81','#ac5579','#435fa1','#82609d'][a.symbol.charCodeAt(0)%6],a.symbol.replace(/[^A-Z0-9]/g,'').slice(0,2)];
  return '<span class="coin" style="--ink:'+ink+'">'+mark+'</span>';
}
function toast(msg){
  clearTimeout(toastTimer);$('#toast').textContent=msg;$('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2700);
}
function modal(type,title,body){
  sheet=type;
  $('aside').innerHTML='<div class="handle"></div><div class="line sheetTitle"><h2 id="sheetTitle">'+title+'</h2>'+icoBtn('close','x','Kapat')+'</div>'+body;
  $('#shade').hidden=false;$('aside').scrollTop=0;
}
function closeModal(){$('#shade').hidden=true;sheet='';$('aside').innerHTML='';}
function nav(){
  $('nav').innerHTML=Object.keys(pages).map(k=>button('page',pages[k][1],pages[k][0],k,k===page?'selected':'')).join('');
}
function showPage(key){
  lastLoad=Date.now();
  closeModal();setFull(false);cancelDraw();stopStream();listToken++;token++;
  page=key;nav();
  $('#graph').hidden=key!=='chart';$('#page').hidden=key==='chart';$('main').scrollTop=0;
  if(key==='chart')loadChart();
  else {renderPage();updateList();}
}
function setFull(on){
  full=on;document.body.classList.toggle('full',on);
  $('#full').innerHTML=sym(on?'minimize':'maximize');$('#full').ariaLabel=on?'Tam ekrandan çık':'Tam ekran';
  if(on)$('main').scrollTop=0;
}
function openSymbol(value){
  if(!validId(value))return;
  const next=asset(value);
  if(id!==value){
    const chosen=read('interval.'+next.group,null);
    if(chosen)tf=chosen;
    else if(!next.crypto)tf='1d';
    else if(!asset(id).crypto)tf='1h';
  }
  id=value;save('symbol',id);save('tf',tf);showPage('chart');
}
window.openSymbol=openSymbol;
function controls(){
  const a=asset(id);
  $('#pair').innerHTML=coin(a)+'<span><strong>'+label(a)+sym('chevron-down')+'</strong><small>'+a.name+' · '+a.place+'</small></span>';
  $('#star').className=watch.includes(id)?'fav':'';
  $('#star').setAttribute('aria-label',watch.includes(id)?'İzlemeden çıkar':'İzlemeye ekle');
  $('#frames').innerHTML=Object.keys(frames).filter(k=>a.crypto?k!=='30m':k!=='4h')
    .map(k=>button('frame',frames[k],'',k,tf===k?'selected':'')).join('');
  $('#kind').innerHTML=sym({candle:'chart-candlestick',area:'chart-area',line:'chart-line'}[kind]);
  $('#studyCount').textContent=visibleStudies().length;
}
function status(text,cls=''){
  $('#status').className=cls;$('#status').innerHTML='<i></i>'+text;
}
const marketTime=()=>{
  if(cacheLabel)return asOf;
  const q=quotes.get(id);
  return socketAt||(!q?.cached&&q?.stamp)||asOf;
};
function feed(){
  if(page!=='chart')return;
  const crypto=asset(id).crypto,streaming=crypto&&socketAt>Date.now()-12000;
  const time=marketTime(),stale=crypto&&time&&Date.now()-time>120000,showDate=!!(cacheLabel||stale||!crypto);
  const src=crypto?'Binance':'Yahoo Finance';
  if(cacheLabel)status(failed?'Çevrimdışı':cacheLabel,'old');
  else if(failed)status('Yeniden dene','old');
  else if(streaming)status('Canlı','live');
  else if(!asOf)status('Bağlanıyor');
  else if(stale)status('Gecikmeli','old');
  else status(refresh?'Güncel':'Manuel','ok');
  const stamp=$('#sourceFlag');
  stamp.hidden=!cacheLabel;
  if(cacheLabel)stamp.textContent=cacheLabel+' · '+dateTime(time).slice(0,10);
  $('#feed').className=failed||cacheLabel?'old':'';
  $('#feed').innerHTML=sym(failed?'wifi-off':'clock-3')+(cacheLabel?cacheLabel+' · ':'')+src+' · '+dateTime(time,showDate,!showDate)+
    '<button data-act="refresh" aria-label="Verileri yenile">'+sym('refresh-cw')+'</button>';
}
function drawPrice(){
  if(page!=='chart')return;
  const a=asset(id),q=quotes.get(id);
  const latest=tail(bars),p=latest&&(!q||q.stamp<latest.time*1000||a.crypto&&socketAt>q.stamp)?latest.close:q?.p;
  const x=q?.ref>0?(p/q.ref-1)*100:NaN;
  const period=a.crypto?'24 sa':'Günlük';
  $('#price').innerHTML='<div class="prices"><b>'+num(p,digits(p,a))+'</b><span>'+a.unit+'</span></div><div class="delta">'+
    (Number.isFinite(x)?badge(x)+'<span class="'+colorSign(x)+'">'+signed(p-q.ref,digits(p,a))+'</span><span class="muted">· '+period+'</span>':'<span class="muted">'+(failed?'Son fiyat alınamadı':'Fiyat bilgisi')+'</span>')+'</div>';
  const valid=q?.h>0&&q?.l>0&&q?.h>=q?.l;
  $('#range').hidden=!valid;
  if(valid){
    const loc=Math.max(0,Math.min(100,(p-q.l)/(q.h-q.l||1)*100));
    $('#range').innerHTML='<div class="line"><small>'+period+' düşük</small><small>'+period+' yüksek</small></div><div class="rangeLine"><i style="left:'+loc+'%"></i></div><div class="line"><b>'+num(q.l,digits(q.l,a))+'</b><b>'+num(q.h,digits(q.h,a))+'</b></div>';
  }
  function info(name,v){return '<div class="line"><span>'+name+'</span><b>'+v+'</b></div>';}
  $('#details').innerHTML=(q||latest?'<h3>Piyasa özeti</h3>'+info(a.crypto?'24 sa açılış':'Önceki kapanış',q?.ref?num(q.ref,digits(q.ref,a)):'—')+
    info(period+' hacim',compact(q?.vol)+(a.crypto?' '+a.symbol:''))+
    info('Son mum · '+frames[tf],latest?dateTime(latest.time*1000):'—')+
    info('RSI (14)',num(metrics.rsi?tail(metrics.rsi[0]):NaN,2))+info('MACD (12, 26)',num(metrics.macd?tail(metrics.macd[0]):NaN,dec(p||1)))+
    button('hold','Portföye ekle','plus',id,'altbtn'):'')+
    '<p class="note">'+(a.crypto?'Binance spot verileri. Değişim son 24 saati kapsar.':'Yahoo Finance verileri gecikebilir. Fiyat, son seansı yansıtabilir.')+' Saatler cihazın yerel saatidir. Yatırım tavsiyesi değildir.</p>'+credit();
  feed();
}
function credit(){return '<p><a href="https://www.tradingview.com/">TradingView Lightweight Charts™</a><br>Copyright (с) 2025 TradingView, Inc.</p>';}
function message(text='',retry=false){
  $('#plotMessage').hidden=!text;$('#plotMessage').innerHTML=text+(retry?button('refresh','Yeniden dene','refresh-cw','','tag'):'');
}
let livePollTimer=null,loadingHistory=false,historyExhausted=false;
function stopStream(){
  if(ws){ws.onmessage=null;ws.onclose=null;ws.close();ws=null;}
  if(livePollTimer){clearInterval(livePollTimer);livePollTimer=null;}
  socketAt=0;
}
async function loadOlderHistory(){
  if(loadingHistory||historyExhausted||!bars.length||!id.startsWith('c:')||page!=='chart')return;
  loadingHistory=true;
  const run=token,chosen=id,interval=tf,oldestMs=bars[0].time*1000-1;
  try{
    const raw=await request(chosen,interval,oldestMs);
    if(run!==token||chosen!==id||interval!==tf)return;
    const older=cryptoBars(raw).filter(b=>b.time<bars[0].time);
    if(!older.length){historyExhausted=true;return;}
    const prevRange=liveChart?liveChart.timeScale().getVisibleLogicalRange():null;
    const shift=older.length;
    bars=[...older,...bars].slice(-5000);
    refreshSeries(false);
    if(prevRange&&liveChart){
      liveChart.timeScale().setVisibleLogicalRange({from:prevRange.from+shift,to:prevRange.to+shift});
    }
    renderDrawings();
  }catch(e){}finally{loadingHistory=false;}
}
async function pollLiveTick(run){
  if(!refresh||document.hidden||page!=='chart'||run!==token||!bars.length)return;
  const a=asset(id);
  if(a.crypto&&socketAt>Date.now()-6000)return; // WebSocket is actively streaming
  try{
    const data=await request(id,tf);
    if(run!==token)return;
    const res=a.crypto?{bars:cryptoBars(data)}:yahoo(data,tf);
    if(!res.bars.length)return;
    const lastOld=tail(bars),lastNew=tail(res.bars);
    if(res.quote)remember(id,res.quote);
    if(lastNew.time===lastOld.time){
      bars[bars.length-1]=lastNew;
      refreshSeries(true);
    }else if(lastNew.time>lastOld.time){
      const map=new Map(bars.map(b=>[b.time,b]));
      res.bars.forEach(b=>map.set(b.time,b));
      bars=[...map.values()].sort((x,y)=>x.time-y.time).slice(-5000);
      refreshSeries(false);
    }
    asOf=Date.now();cacheLabel='';failed=false;
    drawPrice();
    testAlerts(id,tail(bars).close,asOf);
  }catch(e){}
}
function beginStream(run){
  if(!refresh||document.hidden||page!=='chart'||run!==token||!bars.length)return;
  stopStream();
  historyExhausted=false;
  const pollMs=id.startsWith('c:')?4500:8000;
  livePollTimer=setInterval(()=>pollLiveTick(run),pollMs);
  if(!id.startsWith('c:'))return;
  try{
    ws=new WebSocket('wss://data-stream.binance.vision/ws/'+id.slice(2).toLowerCase()+'@kline_'+tf);
    ws.onmessage=e=>{
      if(token!==run||!bars.length)return;
      const event=JSON.parse(e.data),k=event.k;if(!k||k.i!==tf||k.s!==id.slice(2))return;
      const b=ohlc(k.t/1000,k.o,k.h,k.l,k.c,k.v),last=tail(bars);
      if(b.time<last.time||!Number.isFinite(b.close)||b.close<=0)return;
      if(b.time-last.time>seconds[tf]){loadChart(true);return;}
      if(b.time===last.time)bars[bars.length-1]=b;else bars.push(b);
      socketAt=asOf=+event.E;failed=false;
      const q=quotes.get(id);
      if(q&&!q.cached){q.p=b.close;q.stamp=asOf;}
      refreshSeries(true);drawPrice();testAlerts(id,b.close,asOf);
    };
  }catch(e){}
}
async function loadChart(soft=false){
  const run=++token,chosen=id,interval=tf,a=asset(chosen),key='series.'+chosen+interval;
  lastLoad=Date.now();stopStream();failed=false;historyExhausted=false;controls();
  if(!soft){
    dispose();bars=[];cacheLabel='';asOf=0;
    const saved=cachedData(chosen,interval);
    if(saved){
      bars=saved.bars;cacheLabel=saved.source;asOf=saved.quote?.stamp||saved.at;
      if(saved.quote&&!quotes.has(chosen))quotes.set(chosen,{...saved.quote,cached:true});
      construct();message();
    }else message('Grafik yükleniyor…');
  }
  drawPrice();
  const qTask=a.crypto?fetchQuote(chosen).then(q=>{
    if(token!==run||!q)return;
    if(cacheLabel&&failed){
      const saved=cachedData(chosen,interval);if(saved?.quote){quotes.set(chosen,{...saved.quote,cached:true});asOf=saved.quote.stamp;}
    }else if(!cacheLabel)drawPrice();
    testAlerts(chosen,q.p,q.stamp);
  }).catch(()=>{}):Promise.resolve();
  try{
    const data=await request(chosen,interval);
    if(run!==token)return;
    const response=a.crypto?{bars:cryptoBars(data)}:yahoo(data,interval);
    if(response.quote)remember(chosen,response.quote);
    const old=quotes.get(chosen);
    if(old?.cached)quotes.delete(chosen);
    bars=response.bars;
    asOf=a.crypto?Math.min(Date.now(),(tail(bars).time+seconds[tf])*1000):response.quote.stamp;
    cacheLabel='';message();
    if(!primary)construct();else {refreshSeries(false);renderDrawings();}
    drawPrice();beginStream(run);
    await qTask;
    if(run===token)cacheChart(key,bars,quotes.get(chosen));
  }catch(err){
    if(run!==token)return;
    failed=true;if(err.message==='429')rateLimit=Date.now()+90000;
    if(bars.length){cacheLabel=cacheLabel||'Önbellek';}
    else message(err.message==='429'?'Veri kaynağının istek sınırına ulaşıldı. Biraz sonra tekrar deneyin.':'Grafik alınamadı. Sembolü ve bağlantınızı kontrol edin.',true);
    if(cacheLabel){
      const saved=cachedData(chosen,interval);
      if(saved?.quote){quotes.set(chosen,{...saved.quote,cached:true});asOf=saved.quote.stamp;}
    }
    drawPrice();
  }
}
function spark(q){
  if(!q?.spark||q.spark.length<2)return '';
  const v=q.spark.slice(-32),low=Math.min(...v),high=Math.max(...v);
  const points=v.map((p,i)=>(100*i/(v.length-1)).toFixed(1)+','+(28-24*(p-low)/(high-low||1)).toFixed(1)).join(' ');
  return '<svg class="spark '+colorSign(change(q))+'" viewBox="0 0 100 32" preserveAspectRatio="none"><polyline points="'+points+'" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>';
}
function marketRow(a,search=false){
  const q=quotes.get(a.id);
  return '<button class="marketRow" data-act="'+(search?'choose':'open')+'" data-v="'+a.id+'">'+coin(a)+
    '<span class="assetText"><b>'+label(a)+'</b><small>'+a.name+(a.crypto?'':' · '+a.unit)+'</small></span>'+
    (search?watch.includes(a.id)?'<span class="fav">'+sym('star')+'</span>':sym('chevron-right'):spark(q)+
    '<span class="num"><b>'+num(q?.p,digits(q?.p,a))+'</b>'+(q?.cached?'<small>Önbellek</small>':badge(change(q)))+'</span>')+'</button>';
}
function tabs(key,current,all){
  return '<div class="tabbar">'+Object.entries(all?{'':'Tümü',...sectors}:sectors).map(([k,v])=>button(key,v,'',k,'tag '+(current===k?'selected':''))).join('')+'</div>';
}
function search(mode='chart'){
  intent=mode;group='';searchText='';
  modal('search',mode==='chart'?'Sembol ara':mode==='watch'?'İzlemeye ekle':mode==='hold'?'Varlık seç':'Alarm için sembol seç',
    '<div class="searchbox">'+sym('search')+'<input type="search" id="query" autocomplete="off" placeholder="Bitcoin, THYAO, USD/TRY…"></div><div id="groups">'+tabs('group',group,true)+'</div><div id="results"></div>');
  $('#query').oninput=e=>{searchText=e.target.value;results();};
  results();$('#query').focus();
}
function results(){
  let list=searchFor(searchText,group);
  if(!group&&!searchText)list=[...new Set([...watch,defaultId,'c:ETHUSDT','c:SOLUSDT','y:XU100.IS','y:THYAO.IS','y:TRY=X','y:GC=F','y:AAPL',...list.map(a=>a.id)])].map(asset);
  $('#results').innerHTML=list.slice(0,80).map(a=>marketRow(a,true)).join('')||'<p class="note">Sembol bulunamadı.</p>';
  $('#results').scrollTop=0;
}
function star(value){
  const add=!watch.includes(value);
  watch=add?[...watch,value]:watch.filter(i=>i!==value);save('watch',watch);
  toast(label(asset(value))+(add?' izlemeye eklendi':' izlemeden çıkarıldı'));
  if(page==='chart')controls();else renderPage();
}
function listAssets(){
  if(page==='watch')return watch.map(asset);
  if(page==='wallet')return holdings.map(h=>asset(h.id));
  if(page==='alerts')return alertList().map(h=>asset(h.id));
  return [...assets.values()].filter(a=>a.group===sector).slice(0,sector==='crypto'?32:40);
}
const title=(text,action,icon='plus')=>'<div class="title line"><h1>'+text+'</h1>'+icoBtn(action,icon,icon==='plus'?'Ekle':'Ara')+'</div>';
function empty(icon,head,desc,action,text){
  return '<div class="empty">'+sym(icon)+'<h2>'+head+'</h2><p>'+desc+'</p>'+button(action,text,'plus')+'</div>';
}
function marketBody(){
  const isWatch=page==='watch',list=listAssets();
  if(sort)list.sort((a,b)=>sort*((change(quotes.get(b.id))||0)-(change(quotes.get(a.id))||0)));
  if(!list.length)return empty('bookmark','İzleme listeniz boş','Takip etmek istediğiniz sembolleri yıldızla kaydedin.','watchAdd','Sembol ekle');
  return '<div class="line headrow"><span>Varlık</span>'+button('sort',sort===1?'En çok yükselen':sort===-1?'En çok düşen':'Fiyat / Değişim','chevrons-up-down','','')+'</div>'+
    list.map(a=>marketRow(a)).join('')+'<p class="note">'+(isWatch?'İzlemeden çıkarmak için grafikteki yıldıza dokunun. ':'')+'Kriptoda 24 saatlik, diğer piyasalarda günlük değişim gösterilir. Veriler gecikebilir.</p>';
}
function renderPage(){
  if(page==='chart')return;
  const head=page==='watch'?title('İzleme listem','watchAdd'):page==='markets'?title('Piyasalar','search','search')+tabs('sector',sector,false):page==='wallet'?title('Portföyüm','addHolding'):title('Fiyat alarmları','alertSearch');
  $('#page').innerHTML=head+'<div id="rows"></div>';
  const selected=$('.tabbar .selected');if(selected)selected.parentElement.scrollLeft=Math.max(0,selected.offsetLeft-90);
  renderRows();
}
function renderRows(){
  if(page!=='chart')$('#rows').innerHTML=page==='wallet'?walletBody():page==='alerts'?alertBody():marketBody();
}
async function loadAll(){
  if(Date.now()-allAt<27000)return;
  const d=await request(defaultId,'markets');
  for(const item of d){
    if(!/^[A-Z0-9]{2,18}(USDT|TRY|USDC|BTC)$/.test(item.symbol)||!(+item.lastPrice>0)||!(+item.volume>0))continue;
    const value='c:'+item.symbol;
    if(item.symbol.endsWith('USDT')||item.symbol.endsWith('TRY'))asset(value);
    remember(value,cryptoQuote(item));
  }
  allAt=Date.now();
}
async function updateList(){
  const run=++listToken;if(page==='chart')return;
  const list=listAssets();
  if(!list.length){status('Hazır','ok');return;}
  status('Yükleniyor');
  let any=false,errors=false;
  if(list.some(a=>a.crypto)){
    try{await loadAll();any=true;}catch(e){errors=true;}
    if(run!==listToken)return;renderRows();
  }
  if(list.some(a=>a.group==='fx')){
    try{await loadFxBatch();any=true;}catch(e){}
    if(run!==listToken)return;renderRows();
  }
  const queue=list.filter(a=>!a.crypto||!quotes.has(a.id)).slice(0,40);
  async function worker(){
    while(run===listToken&&queue.length&&Date.now()>rateLimit){
      const a=queue.shift(),q=quotes.get(a.id);
      if(!q||q.cached||Date.now()-q.at>25000){
        try{await fetchQuote(a.id);any=true;}catch(e){if(!quotes.has(a.id))errors=true;if(e.message==='429')rateLimit=Date.now()+90000;}
      }else any=true;
      if(run===listToken)renderRows();
    }
  }
  await Promise.all([worker(),worker(),worker(),worker(),worker(),worker()]);
  if(run!==listToken)return;
  const delayed=list.some(a=>!a.crypto||Date.now()-quotes.get(a.id)?.stamp>120000);
  status(!any?'Yeniden dene':errors?'Kısmi veri':delayed?'Gecikmeli':'Güncel',errors||!any||delayed?'old':'ok');
  for(const a of list.slice(0,9)){
    if(run!==listToken)return;
    const q=quotes.get(a.id);
    if(!q||q.cached)continue;
    testAlerts(a.id,q.p,q.stamp);
    if(a.crypto&&!q.spark){
      try{
        q.spark=cryptoBars(await request(a.id,'1h')).slice(-24).map(b=>b.close);q.sparkAt=Date.now();
        if(run===listToken)renderRows();
      }catch(e){}
    }
  }
}
function holdingCard(h){
  const a=asset(h.id),q=quotes.get(h.id),value=q?.p*h.amount,profit=value-h.cost*h.amount;
  return '<div class="card"><div class="line"><button data-act="open" data-v="'+h.id+'">'+coin(a)+' '+label(a)+'</button>'+
    '<div class="cardActions">'+icoBtn('hold','pencil-line','Pozisyonu düzenle',h.id)+icoBtn('removeHolding','trash-2','Pozisyonu sil',h.id)+'</div></div>'+
    '<div class="line"><small>'+num(h.amount,Math.min(8,(String(h.amount).split('.')[1]||'').length))+' × '+num(h.cost)+' '+a.unit+'</small><b>'+num(value,2)+' '+a.unit+'</b></div>'+
    '<div class="line"><small>'+(q?.cached?'Önbellek':q?dateTime(q.stamp):'Fiyat bekleniyor')+'</small><b class="'+colorSign(profit)+'">'+(q?signed(profit,2)+' ('+signed(profit/(h.amount*h.cost)*100,2)+'%)':'—')+'</b></div></div>';
}
function walletBody(){
  if(!holdings.length)return empty('wallet','İlk varlığınızı ekleyin','Adet ve ortalama maliyetinizi girerek portföyünüzün değerini ve kârını takip edin.','addHolding','Varlık ekle');
  const totals={};
  for(const h of holdings){
    const unit=asset(h.id).unit,q=quotes.get(h.id);
    const t=totals[unit]||(totals[unit]={cost:0,value:0,missing:false,old:false});
    if(q){t.value+=q.p*h.amount;t.cost+=h.amount*h.cost;if(q.cached)t.old=true;}else t.missing=true;
  }
  return Object.entries(totals).map(([unit,t])=>'<div class="card"><small>Toplam değer · '+unit+(t.missing?' · Eksik fiyat':t.old?' · Önbellek':'')+'</small><div class="line"><h2>'+num(t.missing?NaN:t.value,2)+'</h2>'+(!t.missing?badge((t.value/t.cost-1)*100):'')+'</div><div class="line"><small>Kâr / zarar</small><b class="'+colorSign(t.value-t.cost)+'">'+(t.missing?'—':signed(t.value-t.cost,2)+' '+unit)+'</b></div></div>').join('')+holdings.map(holdingCard).join('')+'<p class="note">Para birimleri ayrı hesaplanır. Veriler gecikebilir. Portföy bilgileri bu cihazda saklanır.</p>';
}
let editing='';
function hold(value){
  editing=value;
  const a=asset(value),h=holdings.find(h=>h.id===value);
  modal('hold',label(a)+' · '+(h?'Düzenle':'Ekle'),priceField('amount','Adet / miktar',h?.amount)+priceField('cost','Ortalama birim maliyeti ('+a.unit+')',h?.cost)+
    '<p class="note">Yalnızca portföy takibi içindir. Alım satım emri gönderilmez.</p>'+button('saveHolding','Kaydet','check'));
}
function saveHolding(){
  const amount=readNum('amount'),cost=readNum('cost');
  if(!(amount>0&&cost>0&&Number.isFinite(amount*cost)&&amount<1e16&&cost<1e13))return toast('Geçerli bir miktar ve maliyet girin');
  holdings=holdings.filter(h=>h.id!==editing);
  holdings.push({id:editing,amount,cost});save('portfolio',holdings);
  showPage('wallet');toast('Portföy kaydedildi');
}
function alertList(){return A?JSON.parse(A.list()):read('alerts',[]);}
function alertBody(){
  const list=alertList().reverse();
  const body=list.length?list.map(item=>{
    const a=asset(item.id);
    return '<div class="card"><div class="line"><button data-act="open" data-v="'+a.id+'">'+coin(a)+' '+label(a)+'</button>'+icoBtn('deleteAlert','trash-2','Alarmı sil',item.key)+'</div><div class="line"><b>'+ (item.above?'≥ ':'≤ ')+item.target.toLocaleString('tr-TR',{maximumFractionDigits:12})+' '+a.unit+'</b><span class="'+(item.fired?'muted':'accent')+'">'+(item.fired?'Tetiklendi':'Etkin')+'</span></div><div class="line"><small>'+(item.fired?dateTime(item.fired):'Son fiyat')+'</small><span>'+num(item.fired?item.price:quotes.get(item.id)?.p,digits(item.target,a))+'</span></div></div>';
  }).join(''):empty('bell-ring','Henüz alarm yok','Fiyat belirlediğiniz seviyeye ulaştığında bildirim alın.','alertSearch','Alarm oluştur');
  return body+(A&&!A.enabled()&&list.length?'<p class="note">Bildirimler kapalı. Cihaz ayarlarından Pusula bildirimlerini etkinleştirin.</p>'+button('permission','Bildirim izni iste','bell','','altbtn'):'')+
    '<p class="note">Alarmlar bir kez tetiklenir. Uygulama açıkken düzenli olarak, arka planda Android izin verdiğinde yaklaşık 15 dakikada bir kontrol edilir. Gecikmeler olabilir, kısa süreli fiyat hareketleri kaçabilir.</p>';
}
let above=true;
function condition(){
  $('#condition').innerHTML=button('direction','Üzerinde','arrow-up','up',above?'selected':'')+button('direction','Altında','arrow-down','down',!above?'selected':'');
}
function addAlert(value){
  editing=value;above=true;
  const a=asset(value),q=quotes.get(value);
  modal('alarm',label(a)+' alarmı','<p id="refPrice">'+(q?'Son fiyat '+num(q.p,digits(q.p,a))+' '+a.unit+(q.cached?' · Önbellek':''):'Fiyat alınıyor…')+'</p>'+
    '<div class="seg" id="condition"></div>'+priceField('target','Hedef fiyat ('+a.unit+')')+
    '<p class="note">Eşiğe ulaşıldığında bir kez bildirim alırsınız. Arka planda kontroller yaklaşık 15 dakikada bir yapılır ve gecikebilir.</p>'+button('saveAlert','Alarmı kur','bell-plus'));
  condition();
  fetchQuote(value).then(q=>{if(sheet==='alarm'&&editing===value&&q)$('#refPrice').textContent='Son fiyat '+num(q.p,digits(q.p,a))+' '+a.unit+' · '+dateTime(q.stamp);}).catch(()=>{if(!q&&sheet==='alarm'&&editing===value)$('#refPrice').textContent='Güncel fiyat alınamadı';});
}
function saveAlert(){
  const target=readNum('target');
  if(!(target>0&&target<1e13))return toast('Geçerli bir fiyat girin');
  if(A){
    if(!A.add(editing,target,above))return toast('En fazla 30 alarm saklanabilir');
    if(!A.enabled())A.permission();
  }else{
    const list=alertList();list.push({id:editing,key:String(Date.now()),target,above});save('alerts',list);
  }
  closeModal();toast('Fiyat alarmı kuruldu');lastCheck=0;
  if(page==='alerts'){renderPage();updateList();}
}
function testAlerts(value,p,stamp){
  if(!p||!stamp||Math.abs(Date.now()-stamp)>(value.startsWith('c:')?300000:3600000))return;
  let fired=false;
  if(A)fired=A.tick(value,p,stamp);
  else{
    const list=alertList();
    for(const i of list)if(!i.fired&&i.id===value&&(i.above?p>=i.target:p<=i.target)){
      i.fired=Date.now();i.price=p;fired=true;
    }
    if(fired)save('alerts',list);
  }
  if(fired){toast(label(asset(value))+' hedefe ulaştı · '+num(p));if(page==='alerts')renderRows();}
}
async function checkAll(){
  const items=alertList();
  const ids=[...new Set(items.filter(i=>!i.fired).map(i=>i.id))];
  for(const value of ids){
    if(document.hidden)break;
    try{
      let q=quotes.get(value);
      if(!q||q.cached||Date.now()-q.at>22000)q=await fetchQuote(value);
      if(q)testAlerts(value,q.p,q.stamp);
    }catch(e){}
  }
  if(page==='alerts')renderRows();
}
function settings(){
  modal('settings','Ayarlar',rowBtn('auto','Otomatik yenileme<small>Kriptoda canlı akış, diğerlerinde aralıklı kontrol</small>','refresh-cw','',toggle,refresh)+
    rowBtn('grid','Grafik ızgarası','grid-2x2','',toggle,grid)+
    (A?rowBtn('compact','Temel moda geç<small>Sınırlı sembol listesi ve temel grafik</small>','chart-line','',sym('chevron-right')):'')+
    rowBtn('about','Veri kaynakları ve lisanslar','info','',sym('chevron-right'))+
    '<p class="note">Fiyatlar, çizimler, izleme listesi ve portföy bilgileri bu cihazda saklanır. Uygulamayı kaldırmak bu verileri siler.</p><p>Pusula Pro 3.1.0</p>');
}
function about(){
  modal('about','Pusula hakkında','<h3>Veri kaynakları</h3><p class="note">Binance spot verileri, herkese açık REST ve WebSocket hizmetlerinden gelir. Hisse, döviz, endeks ve vadeli işlem fiyatları Yahoo Finance üzerinden alınır. Bu hizmetin erişimi kısıtlanabilir. Fiyatlar gecikmeli olabilir.</p><p class="note">Açılışta bağlantı yoksa BTC/USDT için tarihli bir Binance arşiv grafiği gösterilir. Önbellek ve arşiv verileri alarm tetiklemez.</p><p class="note">Pusula bağımsız bir takip uygulamasıdır. İşlem yapmaz. Harici sağlayıcılara yalnızca piyasa verisi sorguları gönderilir.</p>'+
    credit()+rowBtn('license','Lightweight Charts · Apache 2.0','external-link','lightweight')+
    rowBtn('license','Lucide · ISC / MIT','external-link','lucide')+rowBtn('license','Manrope · OFL','external-link','manrope'));
}
function reload(){
  if(page==='chart')loadChart(!!bars.length);else{allAt=0;for(const a of listAssets())if(quotes.has(a.id))quotes.get(a.id).at=0;updateList();}
}
function action(act,v){
  switch(act){
    case 'close':closeModal();break;
    case 'page':showPage(v);break;
    case 'open':openSymbol(v);break;
    case 'search':search();break;
    case 'watchAdd':search('watch');break;
    case 'group':group=v;$('#groups').innerHTML=tabs('group',group,true);const chosen=$('#groups .selected');chosen.parentElement.scrollLeft=Math.max(0,chosen.offsetLeft-90);results();break;
    case 'choose':
      if(!validId(v))break;
      asset(v);
      if(intent==='chart')openSymbol(v);
      if(intent==='watch'){star(v);closeModal();updateList();}
      if(intent==='alarm')addAlert(v);
      if(intent==='hold')hold(v);break;
    case 'sector':sector=v;sort=0;renderPage();updateList();break;
    case 'sort':sort=sort===0?1:sort===1?-1:0;renderRows();break;
    case 'star':star(id);break;
    case 'frame':if(tf!==v){tf=v;save('tf',tf);save('interval.'+asset(id).group,tf);loadChart();}break;
    case 'kind':modal('kind','Grafik türü',[['candle','Mum','chart-candlestick'],['line','Çizgi','chart-line'],['area','Alan','chart-area']].map(([key,text,ico])=>rowBtn('shape',text,ico,key,kind===key?sym('check'):'',kind===key)).join(''));break;
    case 'shape':kind=v;save('kind',kind);controls();construct(true);closeModal();break;
    case 'studies':showStudies();break;
    case 'draw':drawingsMenu();break;
    case 'full':setFull(!full);break;
    case 'reset':cancelDraw();resetRange();break;
    case 'refresh':reload();break;
    case 'settings':settings();break;
    case 'compact':if(A)A.compact();break;
    case 'about':about();break;
    case 'license':modal('license','Lisans','<pre></pre>');fetch('/vendor/'+v+'-license.txt').then(r=>r.text()).then(t=>{if(sheet==='license')$('pre').textContent=t;});break;
    case 'auto':refresh=!refresh;save('refresh',refresh);if(refresh)reload();else{stopStream();feed();}settings();break;
    case 'grid':grid=!grid;save('grid',grid);if(page==='chart')construct(true);settings();break;
    case 'alertSearch':search('alarm');break;
    case 'addAlert':addAlert(id);break;
    case 'permission':if(A)A.permission();break;
    case 'direction':above=v==='up';condition();break;
    case 'saveAlert':saveAlert();break;
    case 'deleteAlert':modal('delete','Alarm silinsin mi?',button('confirmAlert','Alarmı sil','trash-2',v)+button('close','Vazgeç','','','altbtn'));break;
    case 'confirmAlert':if(A)A.drop(v);else save('alerts',alertList().filter(a=>a.key!==v));closeModal();renderRows();break;
    case 'addHolding':search('hold');break;
    case 'hold':hold(v);break;
    case 'saveHolding':saveHolding();break;
    case 'removeHolding':modal('delete',label(asset(v))+' silinsin mi?',button('confirmHolding','Portföyden sil','trash-2',v)+button('close','Vazgeç','','','altbtn'));break;
    default:studyAction(act,v);inkAction(act,v);break;
    case 'confirmHolding':holdings=holdings.filter(h=>h.id!==v);save('portfolio',holdings);closeModal();renderRows();break;
  }
}
window.backAction=()=>{
  if(sheet)closeModal();else if(drawing||selectedInk)cancelDraw();else if(full)setFull(false);else if(page!=='chart')showPage('chart');else return false;
  return true;
};
$('#shade').addEventListener('pointerdown',e=>{
  if(e.target===$('#shade')){e.preventDefault();closeModal();}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b)action(b.dataset.act,b.dataset.v||'');
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')window.backAction();});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopStream();
  else {if(refresh)reload();lastCheck=0;}
});
window.addEventListener('online',()=>{if(refresh)reload();});
setInterval(()=>{
  if(document.hidden)return;
  const now=Date.now(),a=asset(id);
  if(now-lastCheck>=30000){lastCheck=now;checkAll();}
  if(page==='chart')feed();
  if(!refresh||now<rateLimit)return;
  if(page==='chart'){
    if(socketAt>now-12000){
      if(now-quoteTimer>30000){
        quoteTimer=now;const value=id;
        fetchQuote(value).then(()=>{if(id===value)drawPrice();}).catch(()=>{});
      }
    }else if(now-lastLoad>(failed?35000:a.crypto?15000:60000))loadChart(true);
  }else if(now-lastLoad>60000){lastLoad=now;updateList();}
},2500);
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=sym(el.dataset.icon));
showPage('chart');
