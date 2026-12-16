'use strict';
const palette=['#55e6c1','#5ba8ff','#a78bff','#fabb60','#ff6f88','#f1f5ff','#3ad2fc','#d986f4'];
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const clone=x=>JSON.parse(JSON.stringify(x));
const types={
  ema:['EMA','Üstel hareketli ortalama','Fiyat',{n:20,src:'close'},2],
  sma:['SMA','Basit hareketli ortalama','Fiyat',{n:50,src:'close'},1],
  wma:['WMA','Ağırlıklı hareketli ortalama','Fiyat',{n:20,src:'close'},3],
  bands:['Bollinger Bantları','Ortalama ve standart sapma','Fiyat',{n:20,mult:2,src:'close'},1],
  super:['Supertrend','ATR tabanlı trend çizgisi','Fiyat',{n:10,mult:3},0],
  donchian:['Donchian Kanalı','En yüksek ve en düşük fiyat','Fiyat',{n:20},6],
  vwap:['VWAP','Hacim ağırlıklı ortalama fiyat','Hacim',{session:'all',src:'hlc3'},3],
  volume:['Hacim','Mum başına işlem miktarı','Hacim',{},0],
  obv:['OBV','Denge hacmi','Hacim',{pane:true},6],
  rsi:['RSI','Göreceli güç endeksi','Osilatör',{n:14,src:'close',lower:30,upper:70,pane:true},2],
  macd:['MACD','Ortalama farkı ve sinyal','Osilatör',{fast:12,slow:26,signal:9,src:'close',pane:true},1],
  stoch:['Stokastik','%K ve %D','Osilatör',{n:14,smooth:3,signal:3,lower:20,upper:80,pane:true},6],
  atr:['ATR','Ortalama gerçek aralık','Osilatör',{n:14,pane:true},3],
  cci:['CCI','Emtia kanal endeksi','Osilatör',{n:20,src:'hlc3',pane:true},2],
  roc:['ROC','Değişim oranı (%)','Osilatör',{n:12,src:'close',pane:true},0],
  custom:['Özel formül','Kendi göstergeni oluştur','Özel',{name:'EMA farkı',expr:'ema(close, 9) - ema(close, 21)',pane:true},6]
};
function makeStudy(type,settings={}){
  const t=types[type];
  return {type,key:uid(),width:2,style:0,color:palette[t[4]],accent:palette[type==='macd'||type==='stoch'?3:4],...t[3],...settings};
}
function initStudies(){
  const list=read('studio.studies',null);
  if(list)return list;
  return read('studies',['fast','slow','volume']).map(s=>s==='fast'?makeStudy('ema',{n:9}):s==='slow'?makeStudy('ema',{n:21,color:palette[3]}):makeStudy(s));
}
function studyName(s){
  if(s.type==='custom')return s.name;
  if(s.type==='macd')return 'MACD '+[s.fast,s.slow,s.signal].join('/');
  const short={bands:'BB',super:'ST',donchian:'Donchian',stoch:'Stokastik'}[s.type];
  return (short||types[s.type][0])+(s.n?' '+s.n:'')+(s.mult?' × '+s.mult:'');
}
const enabled=t=>studies.some(s=>s.type===t&&!s.hidden);
const visibleStudies=()=>studies.filter(s=>!s.hidden);
const field=(key,title,value,max=40)=>'<label class="field" for="'+key+'">'+title+'</label><input autocomplete="off" id="'+key+'" maxlength="'+max+'" value="'+esc(value)+'">';
const pick=(key,title,opts,value)=>'<div><label class="field" for="'+key+'">'+title+'</label><select id="'+key+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'" '+(String(value)===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div>';
const swatches=(key,value,title='Renk')=>'<div class="field">'+title+'</div><div class="swatches" id="'+key+'">'+palette.map(c=>'<button type="button" aria-label="'+c+'" data-color="'+c+'" style="--color:'+c+'" class="'+(value===c?'picked':'')+'">'+sym('check')+'</button>').join('')+'</div>';
const picked=key=>$('#'+key+' .picked')?.dataset.color||palette[0];
function look(s,dual=false){
  return swatches('tone',s.color)+(dual?swatches('secondTone',s.accent,'İkinci renk'):'')+'<div class="fields">'+
    pick('thick','Kalınlık',{1:'1 px',2:'2 px',3:'3 px',4:'4 px'},s.width)+pick('dash','Çizgi',{0:'Düz',1:'Noktalı',2:'Kesik'},s.style)+'</div>';
}
function styleValues(){
  return {color:picked('tone'),width:+$('#thick').value,style:+$('#dash').value,...($('#secondTone')?{accent:picked('secondTone')}:{})};
}
const cats=['Tümü','Fiyat','Osilatör','Hacim','Özel'];
let libraryTab='active',studyDraft,studyMode,studyErr={},studyPresets=read('studio.presets',[]);
function colorsMenu(el){
  el.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('picked',el===b));
}
document.addEventListener('click',event=>{
  const el=event.target.closest('[data-color]');if(el)colorsMenu(el);
});
function commitStudies(next){
  if(!save('studio.studies',next)){toast('Yeterli depolama alanı yok');return false;}
  studies=next;controls();construct(true);drawPrice();return true;
}
function showStudies(tab='active'){
  libraryTab=tab;
  const tabs='<div class="seg studyTabs">'+[['active','Grafikte · '+studies.length],['add','Ekle'],['presets','Şablonlar']].map(([key,t])=>button('studyTab',t,'',key,tab===key?'selected':'')).join('')+'</div>';
  let body='';
  if(tab==='active'){
    body=studies.map(s=>'<div class="objectRow '+(s.hidden?'faded':'')+'"><button class="objName" data-act="editStudy" data-v="'+s.key+'"><i style="background:'+s.color+'"></i><span>'+esc(studyName(s))+'<small>'+esc(studyErr[s.key]||types[s.type][1])+'</small></span></button>'+
      icoBtn('eyeStudy',s.hidden?'eye-off':'eye',s.hidden?'Göster':'Gizle',s.key)+icoBtn('editStudy','settings-2','Ayarları düzenle',s.key)+icoBtn('removeStudy','trash-2','Kaldır',s.key)+'</div>').join('')||
      '<p class="note">Grafiğe henüz gösterge eklenmedi.</p>';
    body+=button('studyTab','Gösterge ekle','plus','add');
  }else if(tab==='add'){
    body='<div class="searchbox">'+sym('search')+'<input type="search" placeholder="RSI, Supertrend, formül…" id="findStudy"></div><div class="tabbar" id="cats">'+cats.map((c,i)=>button('studyCat',c,'',String(i),'tag '+(!i?'selected':''))).join('')+'</div><div id="catalog"></div>';
  }else{
    body='<p class="note">Göstergeleri ve ayarlarını birlikte kaydedin. Yüklenen şablon grafikteki gösterge listesinin yerini alır.</p>'+
      studyPresets.map(p=>'<div class="objectRow"><button class="objName" data-act="usePreset" data-v="'+p.key+'">'+sym('layers-2')+'<span>'+esc(p.name)+'<small>'+p.items.length+' gösterge</small></span></button>'+icoBtn('deletePreset','trash-2','Şablonu sil',p.key)+'</div>').join('')+
      field('presetName','Yeni şablon adı','Şablon '+(studyPresets.length+1),32)+button('savePreset','Geçerli düzeni kaydet','save');
  }
  modal('studies','Göstergeler',tabs+body);
  if(tab==='add'){$('#findStudy').oninput=catalog;catalog();}
}
function catalog(){
  const cat=+$('#cats .selected').dataset.v,q=normal($('#findStudy').value);
  $('#catalog').innerHTML=['custom',...Object.keys(types).filter(k=>k!=='custom')].filter(k=>{
    const [name,desc,c]=types[k];return (!cat||c===cats[cat])&&normal(k+' '+name+' '+desc).includes(q);
  }).map(k=>{
    const [name,desc]=types[k];
    return rowBtn('newStudy',name+'<small>'+desc+'</small>',k==='custom'?'sigma':types[k][3].pane?'activity':'chart-no-axes-combined',k,sym('plus'),k==='custom');
  }).join('')||'<p class="note">Gösterge bulunamadı.</p>';
}
function studyForm(s,mode){
  studyDraft=clone(s);studyMode=mode;
  const names={n:'Dönem',mult:'Çarpan',fast:'Hızlı dönem',slow:'Yavaş dönem',smooth:'%K yumuşatma',signal:s.type==='stoch'?'%D dönemi':'Sinyal dönemi',lower:'Alt seviye',upper:'Üst seviye'};
  let html='';
  if(s.type==='custom'){
    html=field('customName','Gösterge adı',s.name,32)+'<label class="field" for="expression">Formül</label><textarea autocomplete="off" autocapitalize="off" id="expression" rows="3" maxlength="220">'+esc(s.expr)+'</textarea>'+
      '<div class="tabbar examples">'+['EMA farkı','RSI ortalaması','ATR kanalı','Getiri %'].map((v,i)=>button('example',v,'',String(i),'tag')).join('')+'</div>'+
      '<details><summary>Formül yardımı</summary><p class="note">Kaynaklar · open, high, low, close, volume, hl2, hlc3, ohlc4<br>İşlevler · sma, ema, wma, rsi, highest, lowest, lag, atr, abs<br>İşlemler · + − * / ( )<br>Örnek · sma(rsi(close, 14), 5)<br>Dönem 1–400 arasında olmalı. Ondalık için nokta kullanın. Bu alan Pine Script çalıştırmaz.</p></details>'+
      pick('position','Konum',{own:'Ayrı panel',main:'Fiyat grafiği'},s.pane?'own':'main');
  }
  html+='<div class="fields">'+Object.keys(names).filter(k=>k in s).map(k=>'<div>'+priceField('par_'+k,names[k],s[k])+'</div>').join('');
  if(s.src)html+=pick('source','Kaynak',{close:'Kapanış',open:'Açılış',high:'Yüksek',low:'Düşük',hl2:'HL2',hlc3:'HLC3',ohlc4:'OHLC4'},s.src);
  if(s.session)html+=pick('session','Başlangıç',{all:'Yüklü geçmiş',day:'Günlük (UTC)'},s.session);
  html+='</div>';
  const dual=['macd','stoch','super','volume'].includes(s.type);
  html+=s.type==='volume'?swatches('tone',s.color,'Yükseliş')+swatches('secondTone',s.accent,'Düşüş'):look(s,dual);
  html+='<p class="error" id="formError" role="alert"></p><div class="formActions">'+(mode==='edit'?button('duplicateStudy','Kopyala','copy','','altbtn'):'')+button('applyStudy',mode==='edit'?'Kaydet':'Grafiğe ekle','check')+'</div>';
  modal('studyForm',types[s.type][0],html);
}
function err(text){const e=$('#formError');e.textContent=text;e.scrollIntoView({block:'nearest'});}
function applyStudy(copy){
  const s=clone(studyDraft);
  for(const input of document.querySelectorAll('input[id^=par_]')){
    const k=input.id.slice(4),v=readNum(input.id),level=['lower','upper'].includes(k);
    if(input.value.trim()===''||!(k==='mult'?v>0&&v<=50:level?v>=0&&v<=100:Number.isInteger(v)&&v>=1&&v<=400))
      return err(k==='mult'?'Çarpan 0’dan büyük, en fazla 50 olmalı.':level?'Seviye 0–100 arasında olmalı.':'Dönem 1–400 arasında tam sayı olmalı.');
    s[k]=v;
  }
  if(s.fast>=s.slow)return err('Hızlı dönem yavaş dönemden küçük olmalı.');
  if(s.lower>=s.upper)return err('Alt seviye üst seviyeden küçük olmalı.');
  if(s.src)s.src=$('#source').value;
  if(s.session)s.session=$('#session').value;
  if(s.type==='custom'){
    s.name=$('#customName').value.trim();s.expr=$('#expression').value.trim();s.pane=$('#position').value==='own';
    if(!s.name)return err('Gösterge adı girin.');
    try{Analytics.formula(s.expr,bars.length?bars:cryptoBars(ARCHIVE.bars));}catch(e){return err(e.message);}
  }
  Object.assign(s,s.type==='volume'?{color:picked('tone'),accent:picked('secondTone')}:styleValues());
  if(copy)s.key=uid();
  s.hidden=false;
  let list=studies.map(v=>v.key===s.key?s:v);
  if(copy||studyMode==='new')list.push(s);
  if(commitStudies(list)){closeModal();toast(studyErr[s.key]||studyName(s)+(copy||studyMode==='new'?' eklendi':' güncellendi'));}
}
function studyAction(act,v){
  const s=studies.find(s=>s.key===v);
  switch(act){
    case 'studyTab':showStudies(v);break;
    case 'studyCat':document.querySelectorAll('#cats button').forEach(b=>b.classList.toggle('selected',b.dataset.v===v));catalog();break;
    case 'newStudy':studyForm(makeStudy(v),'new');break;
    case 'editStudy':if(s)studyForm(s,'edit');break;
    case 'applyStudy':case 'duplicateStudy':applyStudy(act==='duplicateStudy');break;
    case 'eyeStudy':commitStudies(studies.map(a=>a===s?{...a,hidden:!a.hidden}:a));showStudies();break;
    case 'removeStudy':commitStudies(studies.filter(a=>a!==s));showStudies();break;
    case 'savePreset':{
      const name=$('#presetName').value.trim();if(!name)return toast('Şablon adı girin');
      studyPresets.push({key:uid(),name,items:clone(studies)});
      if(!save('studio.presets',studyPresets)){studyPresets.pop();return toast('Depolama alanı yetersiz');}
      showStudies('presets');toast('Şablon kaydedildi');break;
    }
    case 'deletePreset':studyPresets=studyPresets.filter(p=>p.key!==v);save('studio.presets',studyPresets);showStudies('presets');break;
    case 'usePreset':if(commitStudies(clone(studyPresets.find(p=>p.key===v).items))){closeModal();toast('Şablon yüklendi');}break;
    case 'example':{
      const ex=[['EMA farkı','ema(close, 9) - ema(close, 21)'],['RSI ortalaması','sma(rsi(close, 14), 5)'],['ATR üst bandı','ema(close, 20) + 2 * atr(14)'],['Getiri %','100 * (close / lag(close, 1) - 1)']][+v];
      $('#customName').value=ex[0];$('#expression').value=ex[1];$('#position').value=v==='2'?'main':'own';break;
    }
  }
}
