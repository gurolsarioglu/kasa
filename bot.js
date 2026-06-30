/**
 * PumpScan Pro — bot.js
 * İki adet arka plan botu: M1 Hammer & Liquidity Hunter
 */
'use strict';

const BOT_CFG = {
    BASE_URL: 'https://fapi.binance.com',
    INTERVAL: 60, // Saniyede bir döngü
    KLINE_LIMIT: 60,
    BATCH_SIZE: 10,
    BATCH_DELAY: 300,
    MAX_CARDS: 50
};

// ── State Variables ──────────────────────────────────────────
let botActive = true;
let botCountdownId = null;
let botSeenSignals = new Set(); // Aynı mumda tekrar sinyal vermemek için
let unreadBotCount = 0;

let liqActive = true;
let liqCountdownId = null;
let liqSeenSignals = new Set();
let unreadLiqCount = 0;

// Funding Rate önbelleği (Liquidity Hunter için)
let globalPremiumIndex = {}; 

// ── UI Eklentileri ───────────────────────────────────────────
function getBotDOM() {
    return {
        toggleBtn: document.getElementById('botToggleBtn'),
        panel: document.getElementById('botPanel'),
        closeBtn: document.getElementById('closeBotBtn'),
        clearBtn: document.getElementById('botClearBtn'),
        autoScan: document.getElementById('botAutoScan'),
        countdown: document.getElementById('botCountdown'),
        statusText: document.getElementById('botStatusText'),
        feed: document.getElementById('botFeedContainer'),
        empty: document.getElementById('botEmptyState'),
        badge: document.getElementById('botBadge'),
        pulse: document.getElementById('botPulse')
    };
}

function getLiqDOM() {
    return {
        toggleBtn: document.getElementById('liqToggleBtn'),
        panel: document.getElementById('liqPanel'),
        closeBtn: document.getElementById('closeLiqBtn'),
        clearBtn: document.getElementById('liqClearBtn'),
        autoScan: document.getElementById('liqAutoScan'),
        countdown: document.getElementById('liqCountdown'),
        statusText: document.getElementById('liqStatusText'),
        feed: document.getElementById('liqFeedContainer'),
        empty: document.getElementById('liqEmptyState'),
        badge: document.getElementById('liqBadge'),
        pulse: document.getElementById('liqPulse')
    };
}

function updateBadge(type) {
    if (type === 'bot') {
        const d = getBotDOM();
        if (!d.badge) return;
        if (unreadBotCount > 0) {
            d.badge.textContent = unreadBotCount;
            d.badge.style.display = 'inline-flex';
        } else d.badge.style.display = 'none';
    } else if (type === 'liq') {
        const d = getLiqDOM();
        if (!d.badge) return;
        if (unreadLiqCount > 0) {
            d.badge.textContent = unreadLiqCount;
            d.badge.style.display = 'inline-flex';
        } else d.badge.style.display = 'none';
    }
}

// ── Matematik & İndikatörler ─────────────────────────────────
function calcRSI(closes, period = 14) {
    if (closes.length < period + 1) return null;
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const d = closes[i] - closes[i - 1];
        if (d > 0) gains += d; else losses -= d;
    }
    let ag = gains / period, al = losses / period;
    let rsiArray = new Array(closes.length).fill(null);
    
    rsiArray[period] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);

    for (let i = period + 1; i < closes.length; i++) {
        const d = closes[i] - closes[i - 1];
        ag = (ag * (period - 1) + Math.max(d, 0)) / period;
        al = (al * (period - 1) + Math.max(-d, 0)) / period;
        rsiArray[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
    }
    return rsiArray;
}

function calcSMA(dataArray, period = 14) {
    let sma = new Array(dataArray.length).fill(null);
    for (let i = period - 1; i < dataArray.length; i++) {
        if (dataArray[i] === null) continue;
        let sum = 0;
        let valid = true;
        for (let j = 0; j < period; j++) {
            if (dataArray[i - j] === null) { valid = false; break; }
            sum += dataArray[i - j];
        }
        if (valid) sma[i] = sum / period;
    }
    return sma;
}

function calcSRSI(rsiArray, period = 14, smoothK = 3) {
    let stoch = new Array(rsiArray.length).fill(null);
    for (let i = period - 1; i < rsiArray.length; i++) {
        if (rsiArray[i] === null) continue;
        let slice = rsiArray.slice(i - period + 1, i + 1);
        if (slice.includes(null)) continue;
        let max = Math.max(...slice);
        let min = Math.min(...slice);
        stoch[i] = max === min ? 0 : ((rsiArray[i] - min) / (max - min)) * 100;
    }
    return calcSMA(stoch, smoothK);
}

// ── Sinyal Formatlayıcı ───────────────────────────────────────
function getExclamations(val, isRsi) {
    if (val === null || val === undefined) return '';
    let res = '';
    // Aşırı Alım (Overbought)
    if (isRsi) {
        if (val >= 90) res = '❗❗❗';
        else if (val >= 80) res = '❗❗';
        else if (val >= 70) res = '❗';
    } else { // SRSI
        if (val >= 100) res = '❗❗❗';
        else if (val >= 90)  res = '❗❗';
        else if (val >= 80)  res = '❗';
    }
    // Aşırı Satım (Oversold) - YENİ EKLENDİ
    if (isRsi) {
        if (val <= 10) res = '❗❗❗';
        else if (val <= 20) res = '❗❗';
        else if (val <= 30) res = '❗';
    } else { // SRSI
        if (val <= 0) res = '❗❗❗';
        else if (val <= 10) res = '❗❗';
        else if (val <= 20) res = '❗';
    }
    if (res) return ` <span style="color:var(--red);font-weight:900">${res}</span>`;
    return '';
}

function getBoostStars(pct) {
    const abs = Math.abs(pct);
    if (abs >= 8) return '⭐⭐⭐⭐';
    if (abs >= 5) return '⭐⭐⭐';
    if (abs >= 3) return '⭐⭐';
    if (abs >= 2) return '⭐';
    return '';
}

function fmt(val, decimals = 2) {
    if (val === null || val === undefined) return '—';
    if (val >= 1000000) return (val / 1000000).toFixed(decimals) + 'M';
    if (val >= 1000) return (val / 1000).toFixed(decimals) + 'K';
    return val.toFixed(decimals);
}
function fmtPrice(p) {
    if (p >= 10000) return p.toFixed(1);
    if (p >= 1000)  return p.toFixed(2);
    if (p >= 1)     return p.toFixed(4);
    if (p >= 0.01)  return p.toFixed(5);
    return p.toFixed(6);
}

// ── Binance Veri Çekme ───────────────────────────────────────
async function fetchKlines(symbol, interval) {
    const res = await fetch(`${BOT_CFG.BASE_URL}/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${BOT_CFG.KLINE_LIMIT}`);
    if (!res.ok) throw new Error('API Error');
    return await res.json();
}

async function getFuturesSymbols() {
    const res = await fetch(`${BOT_CFG.BASE_URL}/fapi/v1/exchangeInfo`);
    const data = await res.json();
    return data.symbols
        .filter(s => s.quoteAsset === 'USDT' && s.status === 'TRADING' && s.contractType === 'PERPETUAL')
        .map(s => s.symbol);
}

async function fetchAllPremiumIndexes() {
    try {
        const res = await fetch(`${BOT_CFG.BASE_URL}/fapi/v1/premiumIndex`);
        const data = await res.json();
        data.forEach(d => { globalPremiumIndex[d.symbol] = parseFloat(d.lastFundingRate); });
    } catch (e) {
        console.warn('Premium Index API Error:', e);
    }
}

async function getOpenInterest(symbol) {
    try {
        const res = await fetch(`${BOT_CFG.BASE_URL}/fapi/v1/openInterest?symbol=${symbol}`);
        const data = await res.json();
        return parseFloat(data.openInterest);
    } catch (e) {
        return null;
    }
}

// ── Kart Render (M1 Hammer) ──────────────────────────────────
function renderBotCard(data) {
    const d = getBotDOM();
    if (!d.feed) return;
    if (d.empty) d.empty.style.display = 'none';

    unreadBotCount++;
    updateBadge('bot');

    const isLong = data.direction === 'LONG';
    const card = document.createElement('div');
    card.className = `tg-card ${isLong ? 'is-long' : 'is-short'}`;

    const tvUrl = `tradingview://chart?symbol=BINANCE:${data.symbol}.P`;
    const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;
    
    const rsi1mStr = `1m.${data.rsi1m?.toFixed(0)}${getExclamations(data.rsi1m, true)}`;
    const rsi5mStr = `5m.${data.rsi5m?.toFixed(0)}${getExclamations(data.rsi5m, true)}`;
    const rsi1hStr = `1h.${data.rsi1h?.toFixed(0)}${getExclamations(data.rsi1h, true)}`;
    
    const srsi1mStr = `1m.${data.srsi1m?.toFixed(0)}${getExclamations(data.srsi1m, false)}`;
    const srsi5mStr = `5m.${data.srsi5m?.toFixed(0)}${getExclamations(data.srsi5m, false)}`;
    const srsi1hStr = `1h.${data.srsi1h?.toFixed(0)}${getExclamations(data.srsi1h, false)}`;

    const boostPrefix = data.boostVal > 0 ? '+' : '';
    const stars = getBoostStars(data.boostVal);

    // M1 Hammer resmindeki FR (Funding Rate) eklentisi
    const fr = globalPremiumIndex[data.symbol];
    let frHtml = '';
    if (fr !== undefined) {
        const frPct = fr * 100;
        if (frPct <= -0.1 || frPct >= 0.1) {
            frHtml = `<div class="tg-multi-row" style="margin-top:4px"><span class="tg-lbl">FR:</span> ${frPct.toFixed(4)} ⚠️</div>`;
        }
    }

    card.innerHTML = `
        <div class="tg-title ${isLong ? 'is-long' : 'is-short'}">
            ${isLong ? 'M1 Hammer (LONG)' : 'M1 Hammer (SHORT)'}
        </div>
        <div class="tg-coin-row">
            <div class="tg-coin-dot ${isLong ? 'green' : 'red'}"></div>
            <span class="tg-coin-name">#${data.symbol}</span>
            <span class="tg-stars">${stars}</span>
        </div>
        <div class="tg-data">
            <div class="tg-data-row">
                <span class="tg-lbl">Boost Value:</span> 
                <span>${boostPrefix}${data.boostVal.toFixed(2)}%</span>
            </div>
            <div class="tg-data-row">
                <span class="tg-lbl">Current Price:</span> 
                <span>${fmtPrice(data.currPrice)}</span>
            </div>
            <div class="tg-data-row">
                <span class="tg-lbl">Previous Price:</span> 
                <span>${fmtPrice(data.prevPrice)}</span>
            </div>
        </div>
        <div class="tg-multi-row">
            <span class="tg-lbl">RSI:</span> ${rsi1mStr} <span class="sep">|</span> ${rsi5mStr} <span class="sep">|</span> ${rsi1hStr}
        </div>
        <div class="tg-multi-row" style="margin-top:4px">
            <span class="tg-lbl">SRSI:</span> ${srsi1mStr} <span class="sep">|</span> ${srsi5mStr} <span class="sep">|</span> ${srsi1hStr}
        </div>
        ${frHtml}
        <div class="tg-links">
            <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
            <span class="sep">|</span>
            <a href="${tvUrl}" class="tg-link">TradingView</a>
            <div class="tg-time">
                <span>👁</span>
                <span>${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
            </div>
        </div>
    `;

    d.feed.insertBefore(card, d.feed.children[1]);
    const cards = d.feed.querySelectorAll('.tg-card');
    if (cards.length > BOT_CFG.MAX_CARDS) cards[cards.length - 1].remove();
}

// ── Kart Render (Liquidity Hunter) ───────────────────────────
function renderLiqCard(data) {
    const d = getLiqDOM();
    if (!d.feed) return;
    if (d.empty) d.empty.style.display = 'none';

    unreadLiqCount++;
    updateBadge('liq');

    const card = document.createElement('div');
    // Long ağırlıklıysa yeşil (is-long), Short ağırlıklıysa kırmızı
    const isLong = data.takerBuyRatio > 50;
    card.className = `tg-card ${isLong ? 'is-long' : 'is-short'}`;

    const tvUrl = `tradingview://chart?symbol=BINANCE:${data.symbol}.P`;
    const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;

    const boostPrefix = data.volIncreasePct > 0 ? '+' : '';
    
    let frHtml = '';
    if (data.fundingRate !== null) {
        const frPct = data.fundingRate * 100;
        let frColor = frPct < -0.05 ? 'var(--red)' : frPct > 0.05 ? 'var(--green)' : 'var(--t2)';
        let warn = frPct < -0.1 ? ' ⚠️ (Squeeze!)' : '';
        frHtml = `<div class="tg-data-row"><span class="tg-lbl">Funding Rate:</span> <span style="color:${frColor}">${frPct.toFixed(4)}${warn}</span></div>`;
    }

    const oiVal = data.oi ? `${fmt(data.oi)} ${data.symbol.replace('USDT','')}` : '—';

    card.innerHTML = `
        <div class="tg-title ${isLong ? 'is-long' : 'is-short'}" style="color:var(--cyan)">
            🐋 Liquidity Hunter
        </div>
        <div class="tg-coin-row">
            <div class="tg-coin-dot ${isLong ? 'green' : 'red'}"></div>
            <span class="tg-coin-name" style="font-size:16px;">#${data.symbol}</span>
            <span class="tg-stars" style="color:var(--cyan);font-weight:700;">${isLong ? '🟢 ALIM YÖNLÜ' : '🔴 SATIŞ YÖNLÜ'}</span>
        </div>
        <div class="tg-data">
            <div class="tg-data-row">
                <span class="tg-lbl">Hacim Patlaması:</span> 
                <span style="font-weight:bold;color:var(--cyan)">${boostPrefix}${data.volIncreasePct.toFixed(0)}%</span>
                <span style="color:var(--t3);font-size:11px;">(${fmt(data.currVol)} ${data.symbol.replace('USDT','')})</span>
            </div>
            <div class="tg-data-row">
                <span class="tg-lbl">Para Girişi:</span> 
                <span style="font-weight:bold;color:var(--green)">$${fmt(data.usdtInflow)} USDT</span>
            </div>
            <div class="tg-data-row">
                <span class="tg-lbl">Alıcı (Taker) Baskısı:</span> 
                <span>%${data.takerBuyRatio.toFixed(1)} ${isLong ? 'LONG' : 'SHORT'}</span>
            </div>
            <div class="tg-data-row">
                <span class="tg-lbl">Açık Pozisyon (OI):</span> 
                <span>${oiVal}</span>
            </div>
            ${frHtml}
        </div>
        <div class="tg-links">
            <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
            <span class="sep">|</span>
            <a href="${tvUrl}" class="tg-link">TradingView</a>
            <div class="tg-time">
                <span>👁</span>
                <span>${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
            </div>
        </div>
    `;

    d.feed.insertBefore(card, d.feed.children[1]);
    const cards = d.feed.querySelectorAll('.tg-card');
    if (cards.length > BOT_CFG.MAX_CARDS) cards[cards.length - 1].remove();
}

// ── Bot Motorları ─────────────────────────────────────────────
async function processM1Hammer(sym) {
    try {
        const klines5m = await fetchKlines(sym, '5m');
        if (klines5m.length < 30) return;

        const closes5m = klines5m.map(k => parseFloat(k[4]));
        const vols5m   = klines5m.map(k => parseFloat(k[5]));
        
        const rsi5mArr = calcRSI(closes5m, 14);
        const sma5mArr = calcSMA(rsi5mArr, 14);

        const currIdx = closes5m.length - 1;
        const prevIdx = currIdx - 1;

        const rsiCurr = rsi5mArr[currIdx];
        const rsiPrev = rsi5mArr[prevIdx];
        const smaCurr = sma5mArr[currIdx];
        const smaPrev = sma5mArr[prevIdx];

        if (rsiCurr === null || smaCurr === null) return;

        let direction = null;
        if (rsiPrev <= smaPrev && rsiCurr > smaCurr) direction = 'LONG';
        else if (rsiPrev >= smaPrev && rsiCurr < smaCurr) direction = 'SHORT';

        if (direction) {
            const signalId = `M1_${sym}_${klines5m[currIdx][0]}_${direction}`;
            if (botSeenSignals.has(signalId)) return;
            botSeenSignals.add(signalId);
            if (botSeenSignals.size > 1000) botSeenSignals.clear();

            const [klines1m, klines1h] = await Promise.all([
                fetchKlines(sym, '1m'),
                fetchKlines(sym, '1h')
            ]);

            const closes1m = klines1m.map(k => parseFloat(k[4]));
            const closes1h = klines1h.map(k => parseFloat(k[4]));

            const rsi1m = calcRSI(closes1m, 14);
            const srsi1m = calcSRSI(rsi1m, 14, 3);
            const srsi5m = calcSRSI(rsi5mArr, 14, 3);
            const rsi1h = calcRSI(closes1h, 14);
            const srsi1h = calcSRSI(rsi1h, 14, 3);

            const volCurr = vols5m[currIdx];
            const volPrev = vols5m[prevIdx];
            const boostVal = volPrev > 0 ? ((volCurr - volPrev) / volPrev) * 100 : 0;

            renderBotCard({
                symbol: sym, direction,
                currPrice: closes5m[currIdx], prevPrice: closes5m[prevIdx],
                boostVal,
                rsi1m: rsi1m[rsi1m.length - 1], rsi5m: rsiCurr, rsi1h: rsi1h[rsi1h.length - 1],
                srsi1m: srsi1m[srsi1m.length - 1], srsi5m: srsi5m[srsi5m.length - 1], srsi1h: srsi1h[srsi1h.length - 1],
            });
        }
    } catch (e) {}
}

async function processLiqHunter(sym) {
    try {
        const klines5m = await fetchKlines(sym, '5m');
        if (klines5m.length < 15) return;

        const currIdx = klines5m.length - 1;
        const prevIdx = currIdx - 1;

        // Base Asset Volume
        const currVol = parseFloat(klines5m[currIdx][5]);
        const prevVol = parseFloat(klines5m[prevIdx][5]);
        
        // Quote Asset Volume (USDT)
        const currQuoteVol = parseFloat(klines5m[currIdx][7]);
        const takerBuyBaseVol = parseFloat(klines5m[currIdx][9]);

        // Hacim patlaması kuralı: 
        // 1. Önceki muma göre en az %150 artış olmalı
        // 2. 5 dakikalık para girişi en az 500,000 USDT olmalı
        const volIncreasePct = prevVol > 0 ? ((currVol - prevVol) / prevVol) * 100 : 0;
        
        if (volIncreasePct > 150 && currQuoteVol > 500000) {
            const signalId = `LIQ_${sym}_${klines5m[currIdx][0]}`;
            if (liqSeenSignals.has(signalId)) return;
            liqSeenSignals.add(signalId);
            if (liqSeenSignals.size > 1000) liqSeenSignals.clear();

            const takerBuyRatio = currVol > 0 ? (takerBuyBaseVol / currVol) * 100 : 50;
            const fundingRate = globalPremiumIndex[sym] !== undefined ? globalPremiumIndex[sym] : null;
            const oi = await getOpenInterest(sym);

            renderLiqCard({
                symbol: sym,
                volIncreasePct,
                currVol,
                usdtInflow: currQuoteVol,
                takerBuyRatio,
                fundingRate,
                oi
            });
        }
    } catch (e) {}
}

async function runBotScans() {
    // Premium Index'i global olarak çek (Liq Hunter ve M1 Hammer FR göstergesi için)
    await fetchAllPremiumIndexes();

    const symbols = await getFuturesSymbols();
    
    // M1 Hammer
    if (botActive) {
        const d = getBotDOM();
        if (d.statusText) d.statusText.textContent = `${symbols.length} coin taranıyor...`;
        if (d.pulse) { d.pulse.classList.remove('idle'); d.pulse.style.background = 'var(--green)'; }
    }
    // Liquidity Hunter
    if (liqActive) {
        const dl = getLiqDOM();
        if (dl.statusText) dl.statusText.textContent = `${symbols.length} coin taranıyor...`;
        if (dl.pulse) { dl.pulse.classList.remove('idle'); dl.pulse.style.background = 'var(--cyan)'; }
    }

    for (let i = 0; i < symbols.length; i += BOT_CFG.BATCH_SIZE) {
        if (!botActive && !liqActive) break;
        const batch = symbols.slice(i, i + BOT_CFG.BATCH_SIZE);
        
        await Promise.all(batch.map(sym => {
            const tasks = [];
            if (botActive) tasks.push(processM1Hammer(sym));
            if (liqActive) tasks.push(processLiqHunter(sym));
            return Promise.all(tasks);
        }));
        
        await new Promise(r => setTimeout(r, BOT_CFG.BATCH_DELAY));
    }

    const timeStr = `Son tarama: ${new Date().toLocaleTimeString('tr-TR')}`;
    if (botActive) {
        const d = getBotDOM();
        if (d.statusText) d.statusText.textContent = timeStr;
        if (d.pulse) { d.pulse.classList.add('idle'); d.pulse.style.background = 'var(--t3)'; }
    }
    if (liqActive) {
        const dl = getLiqDOM();
        if (dl.statusText) dl.statusText.textContent = timeStr;
        if (dl.pulse) { dl.pulse.classList.add('idle'); dl.pulse.style.background = 'var(--t3)'; }
    }

    startBotCountdowns();
}

function startBotCountdowns() {
    if (botCountdownId) clearInterval(botCountdownId);
    let sec = BOT_CFG.INTERVAL;
    
    botCountdownId = setInterval(() => {
        sec--;
        const d = getBotDOM();
        const dl = getLiqDOM();
        
        if (botActive && d.countdown) d.countdown.textContent = `(${sec}s)`;
        if (liqActive && dl.countdown) dl.countdown.textContent = `(${sec}s)`;
        
        if (sec <= 0) {
            clearInterval(botCountdownId);
            runBotScans();
        }
    }, 1000);
}

// ── Olay Dinleyicileri (Event Listeners) ──────────────────────
function initBots() {
    const d = getBotDOM();
    const dl = getLiqDOM();

    // M1 Hammer Panel Toggle
    if (d.toggleBtn) {
        d.toggleBtn.addEventListener('click', () => {
            if (!d.panel) return;
            d.panel.hidden = !d.panel.hidden;
            // Eğer diğer panel açıksa kapat
            if (!d.panel.hidden && dl.panel) dl.panel.hidden = true;
            if (!d.panel.hidden) { unreadBotCount = 0; updateBadge('bot'); }
        });
    }
    if (d.closeBtn) d.closeBtn.addEventListener('click', () => { d.panel.hidden = true; });
    if (d.clearBtn) d.clearBtn.addEventListener('click', () => {
        if (d.feed) d.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
        if (d.empty) d.empty.style.display = 'flex';
        botSeenSignals.clear();
    });
    if (d.autoScan) {
        d.autoScan.addEventListener('change', (e) => {
            botActive = e.target.checked;
            if (!botActive) {
                if (d.countdown) d.countdown.textContent = '';
                if (d.statusText) d.statusText.textContent = 'Duraklatıldı';
                if (d.pulse) d.pulse.classList.add('idle');
            }
        });
    }

    // Liquidity Hunter Panel Toggle
    if (dl.toggleBtn) {
        dl.toggleBtn.addEventListener('click', () => {
            if (!dl.panel) return;
            dl.panel.hidden = !dl.panel.hidden;
            // Eğer diğer panel açıksa kapat
            if (!dl.panel.hidden && d.panel) d.panel.hidden = true;
            if (!dl.panel.hidden) { unreadLiqCount = 0; updateBadge('liq'); }
        });
    }
    if (dl.closeBtn) dl.closeBtn.addEventListener('click', () => { dl.panel.hidden = true; });
    if (dl.clearBtn) dl.clearBtn.addEventListener('click', () => {
        if (dl.feed) dl.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
        if (dl.empty) dl.empty.style.display = 'flex';
        liqSeenSignals.clear();
    });
    if (dl.autoScan) {
        dl.autoScan.addEventListener('change', (e) => {
            liqActive = e.target.checked;
            if (!liqActive) {
                if (dl.countdown) dl.countdown.textContent = '';
                if (dl.statusText) dl.statusText.textContent = 'Duraklatıldı';
                if (dl.pulse) dl.pulse.classList.add('idle');
            }
        });
    }

    // İlk taramayı başlat
    if (botActive || liqActive) runBotScans();
}

document.addEventListener('DOMContentLoaded', initBots);
