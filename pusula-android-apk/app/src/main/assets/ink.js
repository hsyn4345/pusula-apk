'use strict';
const inkTypes={
  trend:['Trend çizgisi','trend',2],ray:['Işın','ray',2],arrow:['Ok','move-up-right',2],
  horizontal:['Yatay çizgi','git-commit-horizontal',1],vertical:['Dikey çizgi','git-commit-vertical',1],channel:['Paralel kanal','channel',3],
  rect:['Dikdörtgen','rectangle-horizontal',2],ellipse:['Elips','circle',2],fib:['Fibonacci','fib',2],
  extend:['Fib. uzatma','fib',3],measure:['Ölçüm','ruler',2],note:['Metin','type',1],
  brush:['Serbest çizim','brush',0],long:['Uzun pozisyon','trending-up',3],short:['Kısa pozisyon','trending-down',3]
};
let drawing=null,selectedInk=null,draft=null,drag=null,sketchData=[],snap=read('ink.snap',false),inkHidden=false;
let overlayFrame,projection='',historyFor='',past=[],future=[],activeKey='',inkDraft=null;
const drawKey=()=> 'ink.'+id+'.'+tf;
const drawings=()=>sketchData;
const defaultInk=t=>({type:t,key:uid(),color:palette[1],width:2,style:0,points:[],label:'',fill:15,...read('ink.style.'+t,{})});
function syncInk(){
  const key=drawKey();
  if(historyFor!==key){past=[];future=[];historyFor=key;inkHidden=false;}
  activeKey=key;
  sketchData=read(key,null);
  if(!sketchData){
    sketchData=read('lines.'+id+tf,[]).map(a=>a.price?{...defaultInk('horizontal'),points:[{time:tail(bars).time,value:a.price}]}:{...defaultInk('trend'),points:a.points});
    if(sketchData.length)save(key,sketchData);
  }
  cancelDraw();
}
function persistInk(next,stack=true){
  if(!save(activeKey,next)){toast('Çizim kaydedilemedi. Depolama alanını kontrol edin.');return false;}
  if(stack){past.push(sketchData);if(past.length>40)past.shift();future=[];}
  sketchData=next;cancelDraw();return true;
}
function moveHistory(redo){
  const from=redo?future:past,to=redo?past:future;
  if(!from.length)return;
  const old=sketchData;
  if(persistInk(from[from.length-1],false)){from.pop();to.push(old);inkControls();}
}
function replaceInk(item){
  return persistInk(sketchData.map(d=>d.key===item.key?item:d));
}
function cancelDraw(){
  if(drag?.obj)sketchData=sketchData.map(l=>l.key===drag.obj.key?drag.obj:l);
  drawing=draft=drag=selectedInk=null;
  $('#hint').hidden=true;$('#sketch').classList.remove('creating');
  inkControls();renderDrawings();
}
function stopOverlay(){
  cancelAnimationFrame(overlayFrame);projection='';
  $('#sketch').innerHTML='';$('#panelKeys').innerHTML='';
  activeKey='';sketchData=[];
}
function startOverlay(){
  syncInk();
  function check(){
    if(!liveChart)return;
    if(!document.hidden&&!$('#graph').hidden&&bars.length){
      const size=liveChart.paneSize(0),ts=liveChart.timeScale();
      const next=[size.width,size.height,ts.logicalToCoordinate(0),ts.logicalToCoordinate(bars.length-1),primary.priceToCoordinate(tail(bars).low),primary.priceToCoordinate(tail(bars).high),tail(bars).time].join('/');
      if(next!==projection){projection=next;alignPanels();renderDrawings();}
    }
    overlayFrame=requestAnimationFrame(check);
  }
  check();
}
function inkControls(){
  const sel=sketchData.find(s=>s.key===selectedInk),rail=$('#editRail');
  rail.hidden=!sel;
  $('#bar').hidden=!!sel;
  if(sel)rail.innerHTML='<button class="editName" data-act="editInk" data-v="'+sel.key+'"><i style="background:'+sel.color+'"></i>'+inkTypes[sel.type][0]+'</button>'+
    [['editInk','settings-2','Düzenle'],['lockInk',sel.locked?'lock':'lock-open','Kilitle veya aç'],['cloneInk','copy','Kopyala'],['dropInk','trash-2','Sil'],['cancelInk','check','Bitti']].map(([a,i,t])=>icoBtn(a,i,t,sel.key)).join('');
  for(const btn of document.querySelectorAll('#shortcuts button')){
    const act=btn.dataset.act;
    btn.classList.toggle('on',act==='snap'?snap:act==='line'&&btn.dataset.v===drawing);
    if(act==='undo'||act==='redo')btn.disabled=!(act==='undo'?past:future).length||activeKey!==drawKey();
  }
}
function drawMode(type){
  if(!primary||!bars.length)return toast('Önce grafik verisi gerekli');
  cancelDraw();inkHidden=false;drawing=type;draft=defaultInk(type);
  $('#sketch').classList.add('creating');$('#inspect').hidden=true;$('#legend').hidden=false;
  hint();inkControls();renderDrawings();
}
function hint(){
  const el=$('#hint'),n=draft.points.length;
  let msg=inkTypes[drawing][2]===1?'Konumu seçin':n===0?'İlk nokta':n===1?'İkinci nokta':'Üçüncü nokta';
  if(drawing==='channel'&&n===2)msg='Kanal genişliği';
  if(['long','short'].includes(drawing))msg=['Giriş fiyatı','Hedef ve genişlik','Stop seviyesi'][n];
  if(drawing==='brush')msg='Parmağınızla çizin';
  el.textContent=inkTypes[drawing][0]+' · '+msg+'   ×';el.hidden=false;
}
$('#hint').onclick=cancelDraw;
// Coordinates are anchored to candle timestamps. Interpolation also covers gaps between sessions.
function toIndex(time){
  const end=bars.length-1;
  if(time<=bars[0].time)return (time-bars[0].time)/seconds[tf];
  if(time>=bars[end].time)return end+(time-bars[end].time)/seconds[tf];
  let lo=0,hi=end;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(bars[mid].time<=time)lo=mid;else hi=mid;}
  return lo+(time-bars[lo].time)/(bars[hi].time-bars[lo].time);
}
function toTime(x){
  const i=Math.floor(x),end=bars.length-1;
  if(i<0)return bars[0].time+x*seconds[tf];
  if(i>=end)return bars[end].time+(x-end)*seconds[tf];
  return bars[i].time+(x-i)*(bars[i+1].time-bars[i].time);
}
function screen(p){
  const ts=liveChart.timeScale(),x=toIndex(p.time);
  const start=ts.logicalToCoordinate(0),spacing=ts.logicalToCoordinate(1)-start;
  return [start+spacing*x,primary.priceToCoordinate(p.value)];
}
function inkPoint(x,y,magnet=true){
  const ts=liveChart.timeScale(),base=ts.logicalToCoordinate(0),step=ts.logicalToCoordinate(1)-base;
  let i=(x-base)/(step||1),value=primary.coordinateToPrice(y);
  if(snap&&magnet&&bars[Math.round(i)]){
    i=Math.round(i);const b=bars[i];
    value=[b.open,b.high,b.low,b.close].sort((a,b)=>Math.abs(a-value)-Math.abs(b-value))[0];
  }
  return {time:toTime(i),value};
}
function geom(item,w,h,selected,preview=false){
  const pts=item.points.map(screen),t=item.type;
  if(!pts.length)return '';
  const [x,y]=pts[0],[a,b]=pts[1]||pts[0],[c,d]=pts[2]||pts[1]||pts[0];
  const col=item.color,active=!preview,fill=col+Math.round(item.fill*2.55).toString(16).padStart(2,'0');
  const dash=['','2 4','7 5'][item.style];
  let shapes='',handles='',labelPos=[x,y];
  const tag=(x,y,str,color=col)=>{
    const size=Math.min(w-6,Math.max(30,Array.from(str).length*6.5+12)),tx=Math.max(1,Math.min(w-size-1,x)),ty=Math.max(16,Math.min(h-3,y-4));
    return '<g class="inkLabel"><rect x="'+tx+'" y="'+(ty-14)+'" width="'+size+'" height="18" rx="4" fill="#101a29f5"/><text x="'+(tx+5)+'" y="'+(ty-1)+'" fill="'+color+'">'+esc(str)+'</text></g>';
  };
  function shape(path,color=col,bg='none',thickness=item.width,pattern=dash){
    shapes+='<path d="'+path+'" stroke="'+color+'" stroke-width="'+thickness+'" fill="'+bg+'" stroke-dasharray="'+pattern+'"/>';
    if(active)shapes+='<path d="'+path+'" class="hit" fill="none" stroke="transparent" stroke-width="15"/>';
  }
  const line=(u,v,m,n,...args)=>shape('M'+u+' '+v+'L'+m+' '+n,...args);
  const box=(u,v,m,n,...args)=>shape('M'+u+' '+v+'H'+m+'V'+n+'H'+u+'Z',...args);
  const marker=(u,v,k)=>{
    handles+='<circle cx="'+u+'" cy="'+v+'" r="5" stroke="'+col+'" stroke-width="2" fill="#101724"/><circle class="handleDot" data-k="'+k+'" cx="'+u+'" cy="'+v+'" r="12" fill="transparent"/>';
  };
  if(t==='horizontal'){
    line(0,y,w,y);shapes+=tag(w,y,num(item.points[0].value,digits(item.points[0].value)));
  }else if(t==='vertical'){line(x,0,x,h);shapes+=tag(x,h,dateTime(item.points[0].time*1000).slice(0,16));}
  else if(t==='note'){shapes+=tag(x,y,item.label||'Not');}
  else if(t==='brush'){shape('M'+pts.map(p=>p.join(' ')).join('L'));}
  else if(pts.length>=2){
    const dx=a-x,dy=b-y;
    switch(t){
      case 'rect':box(x,y,a,b,col,fill);break;
      case 'ellipse':{
        const mid=(y+b)/2,rx=Math.abs(dx/2),ry=Math.abs(dy/2);
        shape('M'+x+' '+mid+'A'+rx+' '+ry+' 0 1 1 '+a+' '+mid+'A'+rx+' '+ry+' 0 1 1 '+x+' '+mid+'Z',col,fill);break;
      }
      case 'ray':{
        const scale=Math.max(1,2*(w+h)/Math.max(.1,Math.hypot(dx,dy)));
        line(x,y,x+dx*scale,y+dy*scale);break;
      }
      case 'arrow':{
        line(x,y,a,b);
        const rad=Math.atan2(dy,dx);
        for(const ang of [rad+.48,rad-.48])line(a,b,a-13*Math.cos(ang),b-13*Math.sin(ang),col,item.width,'');
        break;
      }
      case 'measure':{
        box(x,y,a,b,col,fill,1);line(x,y,a,b);
        const delta=item.points[1].value-item.points[0].value;
        shapes+=tag(Math.min(x,a),Math.min(y,b),signed(delta/item.points[0].value*100,2)+'% · '+Math.round(Math.abs(toIndex(item.points[1].time)-toIndex(item.points[0].time)))+' mum');
        break;
      }
      case 'channel':{
        line(x,y,a,b);
        if(pts.length===3){
          const shift=d-y-dy*(c-x)/(dx||1);
          shape('M'+x+' '+y+'L'+a+' '+b+'L'+a+' '+(b+shift)+'L'+x+' '+(y+shift)+'Z',col,fill,1);
          line(x,y+shift,a,b+shift);line(x,y+shift/2,a,b+shift/2,col,1,'4 5');
        }break;
      }
      case 'fib':case 'extend':{
        line(x,y,a,b,col,1,'4 4');
        if(t==='extend'&&pts.length<3)break;
        const ext=t==='extend',top=ext?d:b,left=ext?c:Math.min(x,a),right=ext?w:Math.max(x,a);
        if(ext)line(a,b,c,d,col,1,'4 4');
        const levels=item.levels||(ext?[0,.618,1,1.272,1.618,2.618]:[0,.236,.382,.5,.618,.786,1]);
        let prev=null;
        levels.forEach((ratio,i)=>{
          const yy=top+(ext?dy:-dy)*ratio;
          const tone=[0,levels.length-1].includes(i)?col:ratio===.618?palette[3]:ratio===.5?palette[0]:col;
          if(prev!==null)shapes+='<rect x="'+left+'" y="'+Math.min(prev,yy)+'" width="'+Math.max(0,right-left)+'" height="'+Math.abs(prev-yy)+'" fill="'+tone+'" opacity="'+item.fill/160+'"/>';
          line(left,yy,right,yy,tone,item.width);
          if(yy>=0&&yy<=h)shapes+=tag(left,yy,String(ratio).replace('.',',')+'  '+num(primary.coordinateToPrice(yy),digits(item.points[0].value)),tone);
          prev=yy;
        });break;
      }
      case 'long':case 'short':{
        box(x,y,a,b,teal,teal+'30',1);
        if(pts.length===3){
          box(x,y,a,d,rose,rose+'30',1);
          line(x,y,a,y);
          const ratio=Math.abs((b-y)/(d-y));
          shapes+=tag(Math.min(x,a),y,'R/R '+num(ratio,2));
          shapes+=tag(Math.min(x,a),b,'Hedef '+num(item.points[1].value),teal);
          shapes+=tag(Math.min(x,a),d,'Stop '+num(item.points[2].value),rose);
        }break;
      }
      default:line(x,y,a,b);
    }
  }
  if(item.label&&t!=='note')shapes+=tag(...labelPos,item.label);
  if((selected&&!item.locked)||preview){
    if(t==='horizontal')marker(w*.55,y,0);
    else if(t==='vertical')marker(x,h*.5,0);
    else if(t!=='brush')pts.forEach(([u,v],k)=>marker((t==='long'||t==='short')&&k===2?a:u,v,k));
    if(t==='rect'&&pts.length===2){marker(x,b,2);marker(a,y,3);}
  }
  return '<g data-ink="'+item.key+'" opacity="'+(preview?.86:1)+'">'+shapes+handles+'</g>';
}
function renderDrawings(){
  const svg=$('#sketch');
  if(!primary||!bars.length||!activeKey){svg.innerHTML='';return;}
  const {width:w,height:h}=liveChart.paneSize(0);
  svg.style.width=w+'px';svg.style.height=h+'px';
  svg.innerHTML=(inkHidden?'':sketchData.filter(item=>!item.hidden).map(it=>geom(it,w,h,it.key===selectedInk)).join(''))+
    (draft?geom(draft,w,h,false,true):'');
}
function validInk(obj){
  const p=obj.points;
  if(!p.length||p.some(v=>!Number.isFinite(v.value)||v.value<=0||!Number.isFinite(v.time)))return 'Fiyat sıfırdan büyük olmalı.';
  if(p.length>1&&obj.type!=='brush'&&Math.abs(p[0].time-p[1].time)<.001)return 'Farklı zamanlarda iki nokta seçin.';
  if(obj.type==='long'&&!(p[1].value>p[0].value&&p[2].value<p[0].value))return 'Hedef girişin üstünde, stop altında olmalı.';
  if(obj.type==='short'&&!(p[1].value<p[0].value&&p[2].value>p[0].value))return 'Hedef girişin altında, stop üstünde olmalı.';
  if(obj.type==='note'&&!obj.label.trim())return 'Not metnini girin.';
  return '';
}
function selectInk(key){
  selectedInk=key;inkControls();renderDrawings();
}
function addInk(obj){
  if(obj.type==='note'&&!obj.label){cancelDraw();inkForm(obj,true);return;}
  const error=validInk(obj);
  if(error){toast(error);cancelDraw();return;}
  if(persistInk([...sketchData,obj]))selectInk(obj.key);
}
const layer=$('#sketch');
function cursor(e){
  const r=layer.getBoundingClientRect();
  return [Math.min(r.width,Math.max(0,e.clientX-r.left)),Math.min(r.height,Math.max(0,e.clientY-r.top))];
}
layer.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||!primary)return;
  const [x,y]=cursor(e);
  const hit=e.target.closest('[data-ink]')?.dataset.ink;
  if(!drawing&&!hit)return;
  e.stopPropagation();e.preventDefault();
  layer.setPointerCapture(e.pointerId);
  if(drawing){
    drag={x,y,pointer:e.pointerId,base:draft.points.slice()};
    if(drawing==='brush')draft.points.push(inkPoint(x,y,false));
  }else{
    const obj=sketchData.find(l=>l.key===hit);
    if(!obj)return;
    drag={x,y,pointer:e.pointerId,obj,handle:e.target.hasAttribute('data-k')?+e.target.dataset.k:-1,base:inkPoint(x,y,false)};
    selectInk(hit);
  }
});
function trackDrag(e,finish=false){
  if(!drag||drag.pointer!==e.pointerId)return;
  const [x,y]=cursor(e),moved=Math.hypot(x-drag.x,y-drag.y)>5;
  if(drawing){
    const type=drawing,len=inkTypes[drawing][2];
    if(type==='brush'){
      const prev=screen(tail(draft.points));
      if(Math.hypot(x-prev[0],y-prev[1])>=2&&draft.points.length<700)draft.points.push(inkPoint(x,y,false));
    }else{
      draft.points=drag.base.slice();
      if(!draft.points.length&&moved&&len>=2)draft.points.push(inkPoint(drag.x,drag.y));
      draft.points.push(inkPoint(x,y));
    }
    if(finish){
      drag=null;
      if(type==='brush'&&draft.points.length<2){draft.points=[];toast('Parmağınızı grafik üzerinde kaydırın');}
      else if(draft.points.length>=len){addInk(draft);return;}
      else hint();
    }
  }else if(drag.obj){
    const {obj,handle:k,base}=drag;
    if(!obj.locked&&(moved||drag.changed)){
      const updated=clone(obj),pts=updated.points;
      if(k>=0){
        const p=inkPoint(x,y);
        if(k===2&&obj.type==='rect'){pts[0].time=p.time;pts[1].value=p.value;}
        else if(k===3&&obj.type==='rect'){pts[1].time=p.time;pts[0].value=p.value;}
        else pts[k]=p;
      }else{
        const dest=inkPoint(x,y,false),delta=toIndex(dest.time)-toIndex(base.time);
        updated.points=pts.map(p=>({time:toTime(toIndex(p.time)+delta),value:p.value+dest.value-base.value}));
      }
      drag.changed=updated;
      sketchData=sketchData.map(l=>l.key===obj.key?updated:l);
    }
    if(finish){
      const edited=drag.changed;drag=null;
      if(edited){
        sketchData=sketchData.map(l=>l.key===obj.key?obj:l);
        const error=validInk(edited);
        if(error)toast(error);else if(replaceInk(edited))selectInk(obj.key);
      }
    }
  }
  renderDrawings();
}
layer.addEventListener('pointermove',e=>trackDrag(e));
layer.addEventListener('pointerup',e=>trackDrag(e,true));
function abortDrag(){
  if(drag?.obj)sketchData=sketchData.map(l=>l.key===drag.obj.key?drag.obj:l);
  if(draft&&drag)draft.points=drag.base;
  drag=null;renderDrawings();
}
layer.addEventListener('pointercancel',abortDrag);
$('#chart').addEventListener('pointerdown',()=>{if(selectedInk)cancelDraw();},true);
function drawingsMenu(){
  if(!primary)return toast('Önce grafik verisi gerekli');
  const grid=Object.entries(inkTypes).map(([k,[name,icon]])=>button('line',name,icon,k,'toolCell')).join('');
  modal('draw','Çizim araçları','<div class="toolGrid">'+grid+'</div>'+
    rowBtn('layers','Çizimlerim · '+sketchData.length,'layers-2','',sym('chevron-right'))+
    rowBtn('snap','Mıknatıs<small>Mum fiyatlarına hizala</small>','magnet','',toggle,snap)+
    '<p class="note">Noktalara dokunun veya sürükleyerek çizin. Düzenlemek için çizime dokunun. Çizimler bu sembol ve zaman aralığında saklanır.</p>');
}
function layersMenu(){
  const html=sketchData.slice().reverse().map(d=>'<div class="objectRow '+(d.hidden?'faded':'')+'"><button class="objName" data-act="editInk" data-v="'+d.key+'"><i style="background:'+d.color+'"></i><span>'+esc(d.label||inkTypes[d.type][0])+'<small>'+inkTypes[d.type][0]+' · '+num(d.points[0].value)+'</small></span></button>'+
      icoBtn('eyeInk',d.hidden?'eye-off':'eye','Göster veya gizle',d.key)+icoBtn('lockInk',d.locked?'lock':'lock-open','Kilitle veya aç',d.key)+icoBtn('dropInk','trash-2','Sil',d.key)+'</div>').join('');
  modal('layers','Çizimlerim · '+sketchData.length,'<p>'+label(asset(id))+' · '+frames[tf]+'</p>'+
    (html?rowBtn('hideAll',inkHidden?'Tümünü göster':'Tümünü gizle',inkHidden?'eye':'eye-off')+html+rowBtn('askClear','Tüm çizimleri sil','trash-2'):'<p class="note">Bu grafikte henüz çizim yok.</p>')+button('draw','Çizim ekle','plus'));
}
function inkForm(item,isNew=false){
  if(item.locked){toast('Önce çizimin kilidini açın');return;}
  inkDraft={item:clone(item),isNew};
  const t=item.type;
  let fields=field('inkLabel',t==='note'?'Not metni':'Etiket (isteğe bağlı)',item.label,60);
  if(t!=='note')fields+=look(item);else fields+=swatches('tone',item.color);
  if(['rect','fib','extend','ellipse','measure','channel'].includes(t))fields+='<label class="field" for="opacity">Dolgu yoğunluğu</label><input id="opacity" type="range" min="0" max="70" step="1" value="'+item.fill+'">';
  if(['fib','extend'].includes(t))fields+=field('levels','Fibonacci seviyeleri · boşlukla ayırın',(item.levels||(t==='fib'?[0,.236,.382,.5,.618,.786,1]:[0,.618,1,1.272,1.618,2.618])).join(' '),120);
  if(!['vertical','brush'].includes(t)){
    const captions=['long','short'].includes(t)?['Giriş','Hedef','Stop']:item.points.length===1?['Fiyat']:['Başlangıç','Bitiş','Üçüncü nokta'];
    fields+='<div class="fields">'+item.points.map((p,i)=>'<div>'+priceField('point'+i,captions[i],+p.value.toFixed(Math.max(6,digits(p.value))))+'</div>').join('')+'</div>';
  }
  modal('inkForm',inkTypes[t][0],fields+'<p class="error" id="formError"></p>'+button('applyInk','Kaydet','check'));
  if(t==='note')$('#inkLabel').focus();
}
function applyInk(){
  const {item,isNew}=inkDraft,d=clone(item);
  d.label=$('#inkLabel').value.trim();
  const style=d.type==='note'?{color:picked('tone')}:styleValues();
  if($('#opacity'))style.fill=+$('#opacity').value;
  if($('#levels')){
    const levels=[...new Set($('#levels').value.trim().split(/\s+/).map(n=>Number(n.replace(',','.'))))].sort((a,b)=>a-b);
    if(levels.length<2||levels.length>16||levels.some(x=>!Number.isFinite(x)||Math.abs(x)>20))return err('−20 ile 20 arasında en az 2, en fazla 16 farklı seviye girin.');
    style.levels=levels;
  }
  Object.assign(d,style);
  d.points.forEach((p,i)=>{if($('#point'+i))p.value=readNum('point'+i);});
  const problem=validInk(d);
  if(problem)return err(problem);
  save('ink.style.'+d.type,style);
  closeModal();inkHidden=false;
  if(isNew)addInk(d);else if(replaceInk(d))selectInk(d.key);
}
function inkAction(action,key){
  const el=sketchData.find(d=>d.key===key),inList=sheet==='layers';
  switch(action){
    case 'line':closeModal();drawMode(key);break;
    case 'cancelInk':cancelDraw();break;
    case 'snap':snap=!snap;save('ink.snap',snap);inkControls();if(sheet==='draw')drawingsMenu();else toast(snap?'Mıknatıs açık':'Mıknatıs kapalı');break;
    case 'layers':layersMenu();break;
    case 'undo':case 'redo':moveHistory(action==='redo');break;
    case 'askClear':modal('clear','Çizimler silinsin mi?','<p>Yalnızca '+label(asset(id))+' · '+frames[tf]+' çizimleri silinecek.</p>'+button('clear','Çizimleri sil','trash-2')+button('layers','Vazgeç','','','altbtn'));break;
    case 'clear':persistInk([]);closeModal();break;
    case 'hideAll':inkHidden=!inkHidden;cancelDraw();layersMenu();break;
    case 'editInk':if(el)inkForm(el);break;
    case 'applyInk':applyInk();break;
    case 'eyeInk':if(el)replaceInk({...el,hidden:!el.hidden});layersMenu();break;
    case 'lockInk':if(el){replaceInk({...el,locked:!el.locked});if(inList)layersMenu();else selectInk(key);}break;
    case 'dropInk':
      if(el?.locked)return toast('Önce çizimin kilidini açın');
      persistInk(sketchData.filter(l=>l.key!==key));if(inList)layersMenu();break;
    case 'cloneInk':if(el){
      const delta=primary.coordinateToPrice(0)-primary.coordinateToPrice(18);
      addInk({...el,key:uid(),locked:false,hidden:false,points:el.points.map(p=>({time:toTime(toIndex(p.time)+2),value:p.value+delta}))});
    }break;
  }
}
