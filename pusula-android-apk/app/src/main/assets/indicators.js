'use strict';
const Studies = (() => {
  function sma(values,n) {
    let sum=0;
    return values.map((v,i)=>{
      sum+=v;
      if(i>=n) sum-=values[i-n];
      return i+1<n?null:sum/n;
    });
  }
  function ema(values,n) {
    let sum=0, avg;
    return values.map((v,i)=>{
      if(i<n) sum+=v;
      if(i+1<n) return null;
      avg=i===n-1?sum/n:avg+(v-avg)*2/(n+1);
      return avg;
    });
  }
  function rsi(values,n=14) {
    let gain=0,loss=0;
    return values.map((v,i)=>{
      if(i===0) return null;
      const diff=v-values[i-1];
      gain=(i<=n?gain:gain*(n-1))+Math.max(diff,0);
      loss=(i<=n?loss:loss*(n-1))+Math.max(-diff,0);
      if(i<n) return null;
      gain/=n;loss/=n;
      return gain+loss===0?50:100*gain/(gain+loss);
    });
  }
  function bollinger(values,n=20,mult=2) {
    const mid=sma(values,n);
    const sigma=mid.map((v,i)=>{
      if(v===null) return null;
      let sum=0;
      for(let j=i-n+1;j<=i;j++) sum+=(values[j]-v)**2;
      return Math.sqrt(sum/n);
    });
    return [mid.map((v,i)=>v===null?null:v+mult*sigma[i]),mid,mid.map((v,i)=>v===null?null:v-mult*sigma[i])];
  }
  function macd(values,f=12,s=26,sig=9) {
    const fast=ema(values,f),slow=ema(values,s);
    const line=slow.map((v,i)=>v===null?null:fast[i]-v);
    const signal=Array(Math.min(values.length,s-1)).fill(null).concat(ema(line.slice(s-1),sig));
    return [line,signal,signal.map((v,i)=>v===null?null:line[i]-v)];
  }
  return {sma,ema,rsi,bollinger,macd};
})();
if(typeof module!=='undefined')module.exports=Studies;
