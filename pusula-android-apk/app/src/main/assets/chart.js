'use strict';
const $=s=>document.querySelector(s);
const sym=(name)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';
const two=n=>String(n).padStart(2,'0');
const dec=p=>p>=10?2:p>=1?3:p>=0.01?4:p>=0.0001?6:8;
const digits=(v,a=asset(id))=>a.group==='fx'?(a.unit==='JPY'?3:Math.abs(v)<10?5:4):dec(Math.abs(v));
const num=(p,n=dec(Math.abs(p)))=>Number.isFinite(p)?p.toLocaleString('tr-TR',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
const compact=v=>!v?'—':v>=1e9?num(v/1e9,2)+' Mr':v>=1e6?num(v/1e6,2)+' Mn':v>=1e3?num(v/1e3,1)+' B':num(v,2);
const dateTime=(t,date=true,sec=false)=>{
  if(!t)return '—';
  const d=new Date(t);
  return (date?two(d.getDate())+'.'+two(d.getMonth()+1)+'.'+d.getFullYear()+'  ':'')+two(d.getHours())+':'+two(d.getMinutes())+(sec?':'+two(d.getSeconds()):'');
};
const change=q=>q?.ref>0?100*(q.p/q.ref-1):NaN;
const colorSign=x=>x<0?'down':'up';
const signed=(v,n)=>(v>0?'+':'')+num(v,n);
const badge=x=>Number.isFinite(x)?'<span class="chg '+colorSign(x)+'">'+sym(x<0?'arrow-down-right':'arrow-up-right')+'%'+num(Math.abs(x),2)+'</span>':'';
const L=LightweightCharts, teal='#2dd4ad',rose='#fb6078';
let id=read('symbol',defaultId), tf=read('tf','1h'), kind=read('kind','candle');
let studies=initStudies(),grid=read('grid',true);
let bars=[],liveChart,primary,plots=[],metrics={},chartId;
function dispose(){
  stopOverlay();
  if(liveChart)liveChart.remove();
  liveChart=primary=null;plots=[];metrics={};
  cancelDraw();$('#legend').innerHTML='';$('#inspect').hidden=true;$('#legend').hidden=false;
}
function resetRange(){
  if(!liveChart||!bars.length)return;
  const n=Math.max(34,Math.floor(($('#chart').clientWidth-60)/6.4));
  liveChart.priceScale('right').applyOptions({autoScale:true,scaleMargins:{top:.15,bottom:enabled('volume')?.22:.08}});
  liveChart.timeScale().setVisibleLogicalRange({from:Math.max(-.5,bars.length-n),to:bars.length+3});
  if(window.PusulaTouch)window.PusulaTouch.resetState();
}
function construct(keep=false){
  const key=id+tf, range=keep&&key===chartId&&liveChart?liveChart.timeScale().getVisibleLogicalRange():null;
  dispose();chartId=key;
  if(!bars.length)return;
  const count=visibleStudies().filter(s=>s.pane).length,extra=count>0,element=$('#chart');
  $('#plot').style.setProperty('--panes',count);
  $('#plot').classList.toggle('extra',extra);
  const gridStyle={color:'#1b2330',visible:grid};
  const intraday=seconds[tf]<day;
  liveChart=L.createChart(element,{
    width:element.clientWidth,height:element.clientHeight,
    layout:{background:{type:'solid',color:'#0c1018'},textColor:'#8491a7',fontFamily:'Manrope, sans-serif',fontSize:10.5,attributionLogo:true,panes:{separatorColor:'#283142',separatorHoverColor:'#465068'}},
    grid:{vertLines:gridStyle,horzLines:gridStyle},
    crosshair:{mode:L.CrosshairMode.Normal,vertLine:{color:'#78849d',labelBackgroundColor:'#324054'},horzLine:{color:'#78849d',labelBackgroundColor:'#324054'}},
    rightPriceScale:{borderVisible:false,scaleMargins:{top:.15,bottom:enabled('volume')?.22:.08},minimumWidth:54},
    timeScale:{borderColor:'#202837',timeVisible:intraday,secondsVisible:false,rightOffset:4,barSpacing:6,minBarSpacing:2,
      tickMarkFormatter:(t,type)=>{
        const d=new Date(t*1000);
        if(intraday&&type>=3)return two(d.getHours())+':'+two(d.getMinutes());
        return d.getDate()+' '+d.toLocaleString('tr-TR',{month:'short'});
      }},
    localization:{locale:'tr-TR',timeFormatter:t=>dateTime(t*1000).slice(0,intraday?17:10)},
    handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:true},
    handleScale:{axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:{time:true,price:true},mouseWheel:true,pinch:true},
  });
  const dp=digits(tail(bars).close);
  const format={type:'custom',minMove:10**(-dp),formatter:v=>num(v,dp)};
  const base={priceFormat:format,priceLineWidth:1,priceLineStyle:2};
  if(kind==='candle')primary=liveChart.addSeries(L.CandlestickSeries,{...base,upColor:teal,downColor:rose,borderVisible:false,wickUpColor:teal,wickDownColor:rose});
  else if(kind==='area') primary=liveChart.addSeries(L.AreaSeries,{...base,lineColor:teal,topColor:'#2dd4ad60',bottomColor:'#2dd4ad00',lineWidth:2});
  else primary=liveChart.addSeries(L.LineSeries,{...base,color:teal,lineWidth:2});
  let pane=0;
  for(const study of visibleStudies()){
    const {type,color,accent,width,style}=study;
    const section=study.pane?++pane:0;
    const channels={macd:3,super:2,bands:3,donchian:3,stoch:2}[type]||1;
    const oscillator=study.pane&&!['atr','macd','obv','custom'].includes(type);
    const display=type==='obv'?{type:'volume'}:oscillator?{type:'price',precision:2,minMove:.01}:format;
    for(let index=0;index<channels;index++){
      const vol=type==='volume',hist=vol||type==='macd'&&index===2;
      const tint=channels===3&&type!=='macd'?(index===1?color:color+'ba'):index?accent:color;
      const opt={color:tint,priceLineVisible:false,lastValueVisible:false,priceFormat:vol?{type:'volume'}:display};
      if(!hist)Object.assign(opt,{lineWidth:width,lineStyle:style,crosshairMarkerVisible:false});
      if(vol)opt.priceScaleId='vol';
      const series=liveChart.addSeries(hist?L.HistogramSeries:L.LineSeries,opt,section);
      if(vol)series.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});
      plots.push({study,index,section,series,hist,vol});
      if(index===0&&'upper' in study)for(const price of [study.lower,study.upper]){
        series.createPriceLine({price,color:color+'99',axisLabelVisible:true,lineStyle:2,lineWidth:1});
      }
    }
  }
  if(extra)liveChart.panes().forEach((p,i)=>p.setStretchFactor(i?1:3));
  refreshSeries(false);
  startOverlay();
  if(range)liveChart.timeScale().setVisibleLogicalRange(range);else resetRange();
  liveChart.timeScale().subscribeVisibleLogicalRangeChange(r=>{
    if(r&&r.from<18&&typeof loadOlderHistory==='function')loadOlderHistory();
  });

  liveChart.subscribeCrosshairMove(p=>{
    if(!primary)return;
    const bar=bars.find(b=>b.time===p.time);
    const show=!!(p.point&&bar&&!drawing);
    $('#inspect').hidden=!show;$('#legend').hidden=show;
    if(show)$('#inspect').innerHTML=dateTime(bar.time*1000)+'<br>A '+num(bar.open,dp)+' &nbsp; Y '+num(bar.high,dp)+'<br>D '+num(bar.low,dp)+' &nbsp; K '+num(bar.close,dp)+'<br>Hacim '+compact(bar.volume);
  });
}
function refreshSeries(lastOnly){
  if(!primary||!bars.length)return;
  const c=bars.map(b=>b.close);
  metrics={rsi:[Studies.rsi(c)],macd:Studies.macd(c)};
  const main=b=>kind==='candle'?b:{time:b.time,value:b.close};
  if(lastOnly)primary.update(main(tail(bars)));else primary.setData(bars.map(main));
  studyErr={};
  const data={};
  for(const s of visibleStudies()){
    try{
      const values=Analytics.calculate(s,bars);
      data[s.key]=values;
      if(!values.some(a=>a.some(Number.isFinite)))studyErr[s.key]='Yeterli veri yok';
    }catch(e){studyErr[s.key]=e.message;}
  }
  for(const {study,index,series,hist,vol} of plots){
    const arr=data[study.key]?.[index]||bars.map(()=>null);
    const point=(value,i)=>{
      if(!Number.isFinite(value))return {time:bars[i].time};
      const el={time:bars[i].time,value};
      if(hist)el.color=vol?(bars[i].close>=bars[i].open?study.color:study.accent)+'6e':(value>=0?teal:rose)+'94';
      return el;
    };
    if(lastOnly)series.update(point(tail(arr),arr.length-1));else series.setData(arr.map(point));
  }
  const active=visibleStudies().filter(s=>s.type!=='volume'&&!s.pane);
  const picker=(s,extra='')=>{
    const v=data[s.key]?.map(a=>tail(a)).find(Number.isFinite);
    return '<button class="legendItem '+extra+'" data-act="editStudy" data-v="'+s.key+'" style="color:'+s.color+'">'+esc(studyName(s))+' <b>'+num(v,s.pane&&s.type!=='atr'&&s.type!=='macd'&&s.type!=='custom'?2:digits(v))+'</b></button>';
  };
  $('#legend').innerHTML=active.slice(0,2).map(s=>picker(s)).join('')+
    (active.length>2?'<button class="moreStudy" data-act="studies">+'+(active.length-2)+'</button>':'');
  $('#panelKeys').innerHTML=plots.filter(p=>p.section>0&&p.index===0).map(p=>'<div data-pane="'+p.section+'">'+picker(p.study)+'</div>').join('');
  alignPanels();
}
function alignPanels(){
  if(!liveChart)return;
  let y=0;
  const panes=liveChart.panes();
  document.querySelectorAll('#panelKeys>div').forEach(item=>{
    y+=panes[Number(item.dataset.pane)-1].getHeight()+1;
    item.style.top=(y+2)+'px';
  });
}
new ResizeObserver(entries=>{
  const {width,height}=entries[0].contentRect;
  if(liveChart&&width&&height){liveChart.resize(Math.round(width),Math.round(height));alignPanels();}
}).observe($('#chart'));
