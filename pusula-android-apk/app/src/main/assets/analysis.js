'use strict';
const Analytics=(()=>{
  const avg=typeof module!=='undefined'?require('./indicators.js'):Studies;
  const clean=x=>Number.isFinite(x)?x:null;
  function roll(values,n,fn){
    return values.map((v,i)=>{
      if(i<n-1)return null;
      const sample=values.slice(i-n+1,i+1);
      return sample.includes(null)?null:clean(fn(sample));
    });
  }
  const high=(x,n)=>roll(x,n,s=>Math.max(...s)),low=(x,n)=>roll(x,n,s=>Math.min(...s));
  const wma=(x,n)=>roll(x,n,s=>s.reduce((t,p,i)=>t+(i+1)*p,0)*2/(n*(n+1)));
  function onValid(values,n,method){
    const result=values.map(()=>null);
    let start=0;
    while(start<values.length){
      if(values[start]===null){start++;continue;}
      let end=start+1;
      while(end<values.length&&values[end]!==null)end++;
      method(values.slice(start,end),n).forEach((v,i)=>result[start+i]=clean(v));
      start=end;
    }
    return result;
  }
  function prices(rows,src){
    return rows.map(b=>src==='hl2'?(b.high+b.low)/2:src==='hlc3'?(b.high+b.low+b.close)/3:src==='ohlc4'?(b.open+b.high+b.low+b.close)/4:b[src]??b.close);
  }
  function atr(rows,n){
    let v=0;
    return rows.map((b,i)=>{
      const ref=i?rows[i-1].close:b.open,tr=Math.max(b.high,ref)-Math.min(b.low,ref);
      if(i<n)v+=tr/n;else v+=(tr-v)/n;
      return i<n-1?null:v;
    });
  }
  function supertrend(rows,n,mult){
    const range=atr(rows,n),up=[],down=[];
    let a,b,bull=false;
    rows.forEach((r,i)=>{
      if(range[i]===null){up.push(null);down.push(null);return;}
      const mid=(r.high+r.low)/2,upper=mid+range[i]*mult,lower=mid-range[i]*mult;
      const pc=rows[i-1]?.close;
      a=a===undefined||upper<a||pc>a?upper:a;
      b=b===undefined||lower>b||pc<b?lower:b;
      bull=bull?r.close>=b:r.close>a;
      up.push(bull?b:null);down.push(bull?null:a);
    });
    return [up,down];
  }
  // Tokenise a bounded expression grammar. Formulas cannot execute JavaScript.
  function formula(input,rows){
    if(!input.trim()||input.length>220)throw Error('1–220 karakterlik bir formül girin.');
    const text=input.toLowerCase(),tokens=[];
    const re=/\s+|[a-z][a-z0-9]*|(?:\d+(?:\.\d*)?|\.\d+)|[()+*/,\-]/gy;
    for(let i=0;i<text.length;){
      re.lastIndex=i;
      const t=re.exec(text);
      if(!t)throw Error('Geçersiz karakter. Ondalık sayılarda nokta kullanın.');
      if(t[0].trim())tokens.push(t[0]);
      if(tokens.length>110)throw Error('Formül çok uzun.');
      i=re.lastIndex;
    }
    let pos=0;
    const take=k=>{if(tokens[pos]===k){pos++;return true;}return false;};
    const expect=k=>{if(!take(k))throw Error('Eksik işaret '+k);};
    function length(){
      const s=tokens[pos++];
      if(!/^\d+$/.test(s)||+s<1||+s>400)throw Error('Dönem 1–400 arasında tam sayı olmalı.');
      return +s;
    }
    function atom(){
      if(take('-'))return atom().map(x=>x===null?null:-x);
      if(take('+'))return atom();
      if(take('(')){const value=expr();expect(')');return value;}
      const s=tokens[pos++];
      if(!s)throw Error('İfade tamamlanmadı.');
      if(Number.isFinite(+s))return rows.map(()=>+s);
      if(['close','open','high','low','volume','hl2','hlc3','ohlc4'].includes(s))return prices(rows,s);
      if(!['ema','sma','wma','rsi','atr','highest','lowest','lag','abs'].includes(s))throw Error('Desteklenmeyen ad. Örneklere bakın.');
      expect('(');
      if(s==='atr'){const n=length();expect(')');return atr(rows,n);}
      const arg=expr();
      if(s==='abs'){expect(')');return arg.map(x=>x===null?null:Math.abs(x));}
      expect(',');const n=length();expect(')');
      if(s==='lag')return arg.map((_,i)=>i>=n?arg[i-n]:null);
      return onValid(arg,n,{...avg,wma,highest:high,lowest:low}[s]);
    }
    function combine(a,b,op){
      return a.map((v,i)=>v===null||b[i]===null?null:clean(op==='+'?v+b[i]:op==='-'?v-b[i]:op==='*'?v*b[i]:v/b[i]));
    }
    function term(){let a=atom();while(['*','/'].includes(tokens[pos])){const op=tokens[pos++];a=combine(a,atom(),op);}return a;}
    function expr(){let a=term();while(['+','-'].includes(tokens[pos])){const op=tokens[pos++];a=combine(a,term(),op);}return a;}
    const v=expr();
    if(pos!==tokens.length)throw Error('Fazladan karakter veya eksik işlem işareti.');
    if(!v.some(Number.isFinite))throw Error('Sonuç yok. Dönemi ve sıfıra bölmeyi kontrol edin.');
    return v;
  }
  function calculate(set,rows){
    const {type,n,mult,fast,slow,signal}=set,x=prices(rows,set.src||'close');
    if(['ema','sma','rsi'].includes(type))return [avg[type](x,n)];
    if(type==='wma')return [wma(x,n)];
    if(type==='volume')return [prices(rows,'volume')];
    if(type==='bands')return avg.bollinger(x,n,mult);
    if(type==='macd')return avg.macd(x,fast,slow,signal);
    if(type==='atr')return [atr(rows,n)];
    if(type==='super')return supertrend(rows,n,mult);
    if(type==='custom')return [formula(set.expr,rows)];
    if(type==='vwap'){
      let sum=0,vol=0,lastDay;
      return [rows.map((b,i)=>{
        const day=Math.floor(b.time/86400);
        if(set.session==='day'&&day!==lastDay){sum=0;vol=0;lastDay=day;}
        sum+=x[i]*b.volume;vol+=b.volume;
        return vol?sum/vol:null;
      })];
    }
    if(type==='obv'){
      let val=0;
      return [rows.map((b,i)=>val+=i?Math.sign(b.close-rows[i-1].close)*b.volume:0)];
    }
    if(type==='roc')return [x.map((v,i)=>i<n?null:clean(100*(v/x[i-n]-1)))];
    if(type==='cci')return [roll(x,n,s=>{
      const mean=s.reduce((a,b)=>a+b)/n;
      const mad=s.reduce((a,v)=>a+Math.abs(v-mean),0)/n;
      return mad?(s[n-1]-mean)/(.015*mad):0;
    })];
    const h=high(prices(rows,'high'),n),l=low(prices(rows,'low'),n);
    if(type==='donchian')return [h,h.map((v,i)=>v===null?null:(v+l[i])/2),l];
    if(type==='stoch'){
      const k=onValid(rows.map((b,i)=>h[i]===null?null:h[i]===l[i]?50:100*(b.close-l[i])/(h[i]-l[i])),set.smooth,avg.sma);
      return [k,onValid(k,signal,avg.sma)];
    }
    throw Error('Bilinmeyen gösterge.');
  }
  return {calculate,formula,atr,wma};
})();
if(typeof module!=='undefined')module.exports=Analytics;
