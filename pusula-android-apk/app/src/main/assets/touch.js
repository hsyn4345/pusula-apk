'use strict';
(function(){
  const state = {
    mode: null, // 'priceAxis' | 'timeAxis' | 'pinch' | 'crosshair'
    startY: 0, startX: 0,
    startTop: 0.15, startBottom: 0.12,
    startRange: null,
    pinchDist: 0, pinchSpan: 0, pinchCenter: 0,
    topMargin: 0.15, bottomMargin: 0.12,
    longPressTimer: null,
    lastTapAt: 0, lastTapZone: '',
    badgeTimer: null
  };

  function showGestureBadge(text){
    let el = document.getElementById('touchBadge');
    if(!el) return;
    el.textContent = text;
    el.hidden = false;
    el.classList.add('show');
    clearTimeout(state.badgeTimer);
    state.badgeTimer = setTimeout(()=>{ el.classList.remove('show'); el.hidden = true; }, 1100);
  }

  function applyVerticalScale(top, bottom){
    if(!window.liveChart && typeof liveChart === 'undefined') return;
    const ch = typeof liveChart !== 'undefined' ? liveChart : window.liveChart;
    if(!ch) return;
    state.topMargin = Math.max(0.02, Math.min(0.44, top));
    state.bottomMargin = Math.max(0.02, Math.min(0.44, bottom));
    ch.priceScale('right').applyOptions({
      autoScale: true,
      scaleMargins: { top: state.topMargin, bottom: state.bottomMargin }
    });
  }

  function getZone(rect, x, y){
    const rightZone = x >= rect.width - 64;
    const bottomZone = y >= rect.height - 34;
    if(rightZone && !bottomZone) return 'priceAxis';
    if(bottomZone && !rightZone) return 'timeAxis';
    return 'plot';
  }

  function bindTouchGestures(){
    const plot = document.getElementById('plot');
    const chartEl = document.getElementById('chart');
    if(!plot || !chartEl) return;

    // Quick touch controls overlay (Zoom -, Zoom +, Auto Reset)
    const quickBar = document.createElement('div');
    quickBar.id = 'touchQuickBar';
    quickBar.innerHTML = '<button type="button" data-tz="out" aria-label="Uzaklaştır">−</button><button type="button" data-tz="in" aria-label="Yakınlaştır">+</button><button type="button" data-tz="auto" aria-label="Otomatik Ölçek">Oto</button>';
    plot.appendChild(quickBar);

    const badgeEl = document.createElement('div');
    badgeEl.id = 'touchBadge';
    badgeEl.hidden = true;
    plot.appendChild(badgeEl);

    quickBar.addEventListener('click', e => {
      const btn = e.target.closest('[data-tz]');
      if(!btn || typeof liveChart === 'undefined' || !liveChart) return;
      e.stopPropagation();
      const act = btn.dataset.tz;
      if(act === 'auto'){
        resetRange();
        showGestureBadge('Otomatik Ölçek');
        return;
      }
      const r = liveChart.timeScale().getVisibleLogicalRange();
      if(!r) return;
      const span = r.to - r.from;
      const nextSpan = act === 'in' ? Math.max(12, span * 0.78) : Math.min(500, span * 1.28);
      const center = (r.from + r.to) / 2;
      liveChart.timeScale().setVisibleLogicalRange({ from: center - nextSpan / 2, to: center + nextSpan / 2 });
      showGestureBadge(act === 'in' ? 'Yakınlaştırıldı' : 'Uzaklaştırıldı');
    });

    // Pointer/Touch handlers on #chart for smooth Right Price Axis, Bottom Time Axis, Pinch & Long-Press
    chartEl.addEventListener('touchstart', e => {
      if(typeof liveChart === 'undefined' || !liveChart) return;
      const rect = chartEl.getBoundingClientRect();
      clearTimeout(state.longPressTimer);

      // 2-finger pinch (works smoothly even if drawing tool was tapped)
      if(e.touches.length === 2){
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        state.mode = 'pinch';
        state.pinchDist = Math.hypot(dx, dy) || 1;
        const r = liveChart.timeScale().getVisibleLogicalRange();
        if(r){ state.pinchSpan = r.to - r.from; state.pinchCenter = (r.from + r.to) / 2; }
        state.startTop = state.topMargin;
        state.startBottom = state.bottomMargin;
        return;
      }

      if(e.touches.length === 1){
        const t = e.touches[0];
        const x = t.clientX - rect.left;
        const y = t.clientY - rect.top;
        const zone = getZone(rect, x, y);

        // Double-tap detection on price axis, time axis, or plot
        const now = Date.now();
        if(now - state.lastTapAt < 300 && state.lastTapZone === zone){
          state.lastTapAt = 0;
          if(zone === 'priceAxis' || zone === 'timeAxis'){
            e.preventDefault();
            resetRange();
            showGestureBadge(zone === 'priceAxis' ? 'Fiyat Ekseni Sıfırlandı' : 'Zaman Ekseni Sıfırlandı');
            return;
          }
        }
        state.lastTapAt = now;
        state.lastTapZone = zone;

        if(zone === 'priceAxis'){
          e.preventDefault();
          state.mode = 'priceAxis';
          state.startY = y;
          state.startTop = state.topMargin;
          state.startBottom = state.bottomMargin;
          plot.classList.add('scaling-price');
          return;
        }
        if(zone === 'timeAxis'){
          e.preventDefault();
          state.mode = 'timeAxis';
          state.startX = x;
          state.startRange = liveChart.timeScale().getVisibleLogicalRange();
          plot.classList.add('scaling-time');
          return;
        }

        // Long-press (260ms) in plot activates haptic crosshair hint
        if(typeof drawing === 'undefined' || !drawing){
          state.startX = x; state.startY = y;
          state.longPressTimer = setTimeout(() => {
            if(navigator.vibrate) try{ navigator.vibrate(14); }catch(err){}
            showGestureBadge('⊕ İnceleme Modu');
          }, 260);
        }
      }
    }, { passive: false });

    chartEl.addEventListener('touchmove', e => {
      if(typeof liveChart === 'undefined' || !liveChart) return;
      if(e.touches.length === 1 && state.longPressTimer){
        const rect = chartEl.getBoundingClientRect();
        const dx = Math.abs(e.touches[0].clientX - rect.left - state.startX);
        const dy = Math.abs(e.touches[0].clientY - rect.top - state.startY);
        if(dx > 8 || dy > 8) clearTimeout(state.longPressTimer);
      }

      if(state.mode === 'pinch' && e.touches.length === 2){
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy) || 1;
        const ratio = state.pinchDist / dist;
        if(state.pinchSpan > 0){
          const nextSpan = Math.max(12, Math.min(500, state.pinchSpan * ratio));
          liveChart.timeScale().setVisibleLogicalRange({
            from: state.pinchCenter - nextSpan / 2,
            to: state.pinchCenter + nextSpan / 2
          });
        }
        showGestureBadge('⤢ Yakınlaştırma');
        return;
      }

      if(state.mode === 'priceAxis' && e.touches.length === 1){
        e.preventDefault();
        const rect = chartEl.getBoundingClientRect();
        const y = e.touches[0].clientY - rect.top;
        const dy = (y - state.startY) / Math.max(140, rect.height);
        applyVerticalScale(state.startTop + dy * 0.45, state.startBottom + dy * 0.45);
        showGestureBadge('↕ Fiyat Ölçeği');
        return;
      }

      if(state.mode === 'timeAxis' && e.touches.length === 1 && state.startRange){
        e.preventDefault();
        const rect = chartEl.getBoundingClientRect();
        const x = e.touches[0].clientX - rect.left;
        const dx = x - state.startX;
        const span = state.startRange.to - state.startRange.from;
        const nextSpan = Math.max(12, Math.min(500, span * Math.exp(-dx * 0.005)));
        const rightEdge = state.startRange.to;
        liveChart.timeScale().setVisibleLogicalRange({ from: rightEdge - nextSpan, to: rightEdge });
        showGestureBadge('↔ Zaman Ölçeği');
      }
    }, { passive: false });

    const endGesture = () => {
      clearTimeout(state.longPressTimer);
      state.mode = null;
      plot.classList.remove('scaling-price', 'scaling-time');
    };
    chartEl.addEventListener('touchend', endGesture);
    chartEl.addEventListener('touchcancel', endGesture);

    // Desktop mouse drag on bottom time axis & right price axis cursor feedback
    chartEl.addEventListener('mousemove', e => {
      const rect = chartEl.getBoundingClientRect();
      const zone = getZone(rect, e.clientX - rect.left, e.clientY - rect.top);
      chartEl.style.cursor = zone === 'priceAxis' ? 'ns-resize' : zone === 'timeAxis' ? 'ew-resize' : '';
    });
  }

  // Live CoinMarketCap-style Global Market Strip (Market Cap, BTC Dom, Fear & Greed, USD/TRY)
  async function loadGlobalStrip(){
    const strip = document.getElementById('cmcStrip');
    if(!strip) return;
    const fetchTO = async(url, ms=4200) => {
      const c = new AbortController(), t = setTimeout(()=>c.abort(), ms);
      try { const r = await fetch(url, {signal:c.signal}); clearTimeout(t); if(!r.ok) throw 0; return await r.json(); }
      catch(e){ clearTimeout(t); return null; }
    };
    const [g, fng, fx] = await Promise.all([
      fetchTO('https://api.coingecko.com/api/v3/global'),
      fetchTO('https://api.alternative.me/fng/?limit=1'),
      fetchTO('https://open.er-api.com/v6/latest/USD')
    ]);
    const parts = [];
    if(g?.data?.total_market_cap?.usd){
      const mc = g.data.total_market_cap.usd / 1e12;
      const chg = g.data.market_cap_change_percentage_24h_usd || 0;
      parts.push(`<span>Piyasa <b>$${mc.toFixed(2)}T</b> <em class="${chg>=0?'up':'down'}">${chg>=0?'+':''}${chg.toFixed(1)}%</em></span>`);
    }
    if(g?.data?.market_cap_percentage?.btc){
      parts.push(`<span>BTC Dom <b>%${g.data.market_cap_percentage.btc.toFixed(1)}</b></span>`);
    }
    if(fng?.data?.[0]?.value){
      const v = Number(fng.data[0].value);
      const cls = v >= 60 ? 'up' : v <= 40 ? 'down' : '';
      parts.push(`<span>Korku/Açg. <b class="${cls}">${v}/100</b></span>`);
    }
    if(fx?.rates?.TRY){
      parts.push(`<span>USD/TRY <b>${fx.rates.TRY.toFixed(2)} ₺</b></span>`);
    }
    if(parts.length){
      strip.innerHTML = parts.join('<i class="sep">·</i>');
      strip.hidden = false;
    }
  }

  window.PusulaTouch = {
    resetState: () => { state.topMargin = 0.15; state.bottomMargin = 0.12; }
  };

  window.addEventListener('DOMContentLoaded', () => {
    bindTouchGestures();
    loadGlobalStrip();
    setInterval(loadGlobalStrip, 120000);
  });
})();
