/**
 * PumpScan Pro — scanner.js (v2)
 * Binance USDT-M Futures Parabolik Pump Tarayıcı
 * Adapted to work as background module inside scanner modal.
 */
'use strict';

const CFG = {
    BASE_URL    : 'https://fapi.binance.com',
    INTERVAL    : '4h',
    KLINE_LIMIT : 52,
    BATCH_SIZE  : 6,
    BATCH_DELAY : 280,
    AUTO_REFRESH: 5 * 60,
    CONS_WINDOW : 28,
    PUMP_WINDOW : 4,
};

let results   = [];
let sortMode  = 'score';
let scanning  = false;
let stopFlag  = false;
let countdownId = null;
let seenSymbols = new Set();

const $  = id => document.getElementById(id);
const DOM = {
    scanBtn        : () => $('scanBtn'),
    scanBtnText    : () => $('scanBtnText'),
    scanBtnIcon    : () => $('scanBtnIcon'),
    stopBtn        : () => $('stopBtn'),
    statusDot      : () => $('statusDot'),
    statusText     : () => $('statusText'),
    progressSec    : () => $('progressSection'),
    progressBar    : () => $('progressBar'),
    progressLabel  : () => $('progressLabel'),
    progressNums   : () => $('progressNums'),
    statsBar       : () => $('statsBar'),
    sortRow        : () => $('sortRow'),
    resultsGrid    : () => $('resultsGrid'),
    statScanned    : () => $('statScanned'),
    statFound      : () => $('statFound'),
    statLastScan   : () => $('statLastScan'),
    statNextScan   : () => $('statNextScan'),
    resultCount    : () => $('resultCount'),
    countdownDisp  : () => $('countdownDisplay'),
    autoRefresh    : () => $('autoRefresh'),
    minPump        : () => $('minPump'),
    minPumpVal     : () => $('minPumpVal'),
    minVolRatio    : () => $('minVolRatio'),
    minVolRatioVal : () => $('minVolRatioVal'),
    minRsi         : () => $('minRsi'),
    minRsiVal      : () => $('minRsiVal'),
    minBreakout    : () => $('minBreakout'),
    minBreakoutVal : () => $('minBreakoutVal'),
};

// ── Utilities ────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

function fmtPrice(p) {
    if (p >= 10000) return p.toFixed(1);
    if (p >= 1000)  return p.toFixed(2);
    if (p >= 1)     return p.toFixed(4);
    if (p >= 0.01)  return p.toFixed(5);
    if (p >= 0.001) return p.toFixed(6);
    return p.toFixed(8);
}

function fmtTime(date) {
    return date.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
}

function fmtCountdown(sec) {
    return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
}

function getRsiColor(rsi) {
    if (rsi >= 85) return '#ff4757';
    if (rsi >= 75) return '#ff9500';
    if (rsi >= 65) return '#ffd60a';
    return '#00ff88';
}
function getRsiClass(rsi) {
    if (rsi >= 85) return 'c-red';
    if (rsi >= 75) return 'c-orange';
    if (rsi >= 65) return 'c-yellow';
    return 'c-green';
}
function getVolClass(r) {
    return r >= 15 ? 'c-green' : r >= 7 ? 'c-yellow' : r >= 3 ? 'c-orange' : 'c-red';
}
function getConsClass(r) {
    return r <= 15 ? 'c-green' : r <= 30 ? 'c-yellow' : r <= 50 ? 'c-orange' : 'c-red';
}

// ── RSI (Wilder's EMA) ───────────────────────────────────────
function calcRSI(closes, period = 14) {
    if (closes.length < period + 1) return null;
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const d = closes[i] - closes[i - 1];
        if (d > 0) gains += d; else losses -= d;
    }
    let ag = gains / period, al = losses / period;
    for (let i = period + 1; i < closes.length; i++) {
        const d = closes[i] - closes[i - 1];
        ag = (ag * (period - 1) + Math.max(d, 0)) / period;
        al = (al * (period - 1) + Math.max(-d, 0)) / period;
    }
    if (al === 0) return 100;
    return 100 - 100 / (1 + ag / al);
}

// ── Pattern Analysis ─────────────────────────────────────────
function analyzePattern(klines) {
    if (!klines || klines.length < CFG.CONS_WINDOW + CFG.PUMP_WINDOW + 5) return null;
    const n = klines.length;
    const opens   = klines.map(k => parseFloat(k[1]));
    const highs   = klines.map(k => parseFloat(k[2]));
    const lows    = klines.map(k => parseFloat(k[3]));
    const closes  = klines.map(k => parseFloat(k[4]));
    const volumes = klines.map(k => parseFloat(k[5]));

    const cEnd   = n - CFG.PUMP_WINDOW;
    const cStart = Math.max(0, cEnd - CFG.CONS_WINDOW);
    const cHighs   = highs.slice(cStart, cEnd);
    const cLows    = lows.slice(cStart, cEnd);
    const cCloses  = closes.slice(cStart, cEnd);
    const cVolumes = volumes.slice(cStart, cEnd);

    const consHigh = Math.max(...cHighs);
    const consLow  = Math.min(...cLows);
    const consRange = ((consHigh - consLow) / consLow) * 100;
    const avgConsClose  = cCloses.reduce((a, b) => a + b, 0) / cCloses.length;
    const avgConsVolume = cVolumes.reduce((a, b) => a + b, 0) / cVolumes.length;

    let atrSum = 0;
    for (let i = cStart + 1; i < cEnd; i++) {
        atrSum += Math.max(
            highs[i] - lows[i],
            Math.abs(highs[i] - closes[i - 1]),
            Math.abs(lows[i]  - closes[i - 1])
        );
    }
    const consATR    = atrSum / Math.max(1, cEnd - cStart - 1);
    const consATRPct = avgConsClose > 0 ? (consATR / avgConsClose) * 100 : 0;

    const pumpVolumes = volumes.slice(n - CFG.PUMP_WINDOW);
    const currentClose = closes[n - 1];

    const pump3c  = ((currentClose - closes[n - 4]) / closes[n - 4]) * 100;
    const pump5c  = n > 6  ? ((currentClose - closes[n - 6])  / closes[n - 6])  * 100 : pump3c;
    const pump10c = n > 11 ? ((currentClose - closes[n - 11]) / closes[n - 11]) * 100 : pump5c;
    const aboveConsHigh = ((currentClose - consHigh) / consHigh) * 100;

    const avgPumpVolume = pumpVolumes.reduce((a, b) => a + b, 0) / pumpVolumes.length;
    const maxPumpVolume = Math.max(...pumpVolumes);
    const volRatio    = avgConsVolume > 0 ? avgPumpVolume / avgConsVolume : 1;
    const maxVolRatio = avgConsVolume > 0 ? maxPumpVolume / avgConsVolume : 1;

    const rsi = calcRSI(closes, 14);

    const normPump     = Math.max(0, Math.min(pump3c, 200))   / 200;
    const normVol      = Math.max(0, Math.min(volRatio, 30))  / 30;
    const normBreakout = Math.max(0, Math.min(aboveConsHigh, 200)) / 200;
    const normTight    = Math.max(0, 1 - Math.min(consATRPct, 10) / 10);

    const score = normPump * 40 + normVol * 28 + normBreakout * 22 + normTight * 10;

    return {
        score        : Math.round(score * 10) / 10,
        pump3c       : Math.round(pump3c  * 10) / 10,
        pump5c       : Math.round(pump5c  * 10) / 10,
        pump10c      : Math.round(pump10c * 10) / 10,
        volRatio     : Math.round(volRatio    * 10) / 10,
        maxVolRatio  : Math.round(maxVolRatio * 10) / 10,
        consRange    : Math.round(consRange   * 10) / 10,
        consATRPct   : Math.round(consATRPct  * 100) / 100,
        aboveConsHigh: Math.round(aboveConsHigh * 10) / 10,
        rsi          : rsi !== null ? Math.round(rsi * 10) / 10 : null,
        currentPrice : currentClose,
        consHigh, consLow,
    };
}

// ── Filter ───────────────────────────────────────────────────
function passesFilter(r) {
    const minPump     = parseFloat(DOM.minPump().value);
    const minVol      = parseFloat(DOM.minVolRatio().value);
    const minRsi      = parseFloat(DOM.minRsi().value);
    const minBreakout = parseFloat(DOM.minBreakout().value);
    if (r.pump3c        < minPump)     return false;
    if (r.volRatio      < minVol)      return false;
    if (r.rsi !== null && r.rsi < minRsi) return false;
    if (r.aboveConsHigh < minBreakout) return false;
    return true;
}

// ── Binance API ──────────────────────────────────────────────
async function getSymbols() {
    const res  = await fetch(`${CFG.BASE_URL}/fapi/v1/exchangeInfo`);
    const data = await res.json();
    return data.symbols
        .filter(s => s.quoteAsset === 'USDT' && s.status === 'TRADING' && s.contractType === 'PERPETUAL')
        .map(s => s.symbol);
}

async function getKlines(symbol) {
    const res = await fetch(
        `${CFG.BASE_URL}/fapi/v1/klines?symbol=${symbol}&interval=${CFG.INTERVAL}&limit=${CFG.KLINE_LIMIT}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// ── Render Coin Card ─────────────────────────────────────────
function buildCard(symbol, r, rank) {
    const base   = symbol.replace('USDT', '');
    const url_bn = `https://www.binance.com/en/futures/${symbol}`;
    const url_tv = `https://www.tradingview.com/chart/?symbol=BINANCE:${symbol}.P`;
    const scorePct = Math.min(100, r.score);
    const rsiColor = r.rsi ? getRsiColor(r.rsi) : '#40475e';
    const rsiW     = r.rsi ? Math.min(r.rsi, 100) : 0;

    const card = document.createElement('div');
    card.className = 'coin-card';
    card.style.animationDelay = `${(rank % 12) * 40}ms`;
    card.dataset.symbol = symbol;

    card.innerHTML = `
        <div class="card-rank">#${rank + 1}</div>
        <div class="card-score">⚡ ${r.score.toFixed(1)}</div>
        <div class="card-top">
            <div class="coin-name">${base}</div>
            <div class="coin-price">$${fmtPrice(r.currentPrice)}</div>
        </div>
        <div class="pump-hero">
            <div>
                <div class="pump-num">+${r.pump3c.toFixed(1)}%</div>
                <div class="pump-sub">son 12 saat (3 mum)</div>
            </div>
            <div class="pump-extra">
                <span class="pump-extra-row">5 mum: +${r.pump5c.toFixed(1)}%</span>
                <span class="pump-extra-row">10 mum: +${r.pump10c.toFixed(1)}%</span>
            </div>
        </div>
        <div class="card-metrics">
            <div class="metric">
                <span class="metric-lbl">Hacim x</span>
                <span class="metric-val ${getVolClass(r.volRatio)}">${r.volRatio.toFixed(1)}x</span>
            </div>
            <div class="metric">
                <span class="metric-lbl">Kons.Aralık</span>
                <span class="metric-val ${getConsClass(r.consRange)}">%${r.consRange.toFixed(1)}</span>
            </div>
            <div class="metric">
                <span class="metric-lbl">Kırılım</span>
                <span class="metric-val c-cyan">+${r.aboveConsHigh.toFixed(1)}%</span>
            </div>
        </div>
        <div class="rsi-row">
            <span class="rsi-tag">RSI</span>
            <div class="rsi-track">
                <div class="rsi-fill" style="width:${rsiW}%;background:${rsiColor};"></div>
            </div>
            <span class="rsi-num ${r.rsi ? getRsiClass(r.rsi) : ''}">
                ${r.rsi !== null ? r.rsi.toFixed(0) : '—'}
            </span>
        </div>
        <div class="score-row">
            <div class="score-header">
                <span>Pattern Skoru</span>
                <span style="color:var(--green)">${r.score.toFixed(1)} / 100</span>
            </div>
            <div class="score-track">
                <div class="score-fill" style="width:${scorePct}%"></div>
            </div>
        </div>
        <div class="card-footer">
            <a href="${url_bn}" target="_blank" rel="noopener noreferrer" class="btn-link btn-primary">📈 Binance</a>
            <a href="${url_tv}" target="_blank" rel="noopener noreferrer" class="btn-link btn-secondary">📊 TV</a>
        </div>
    `;
    card.addEventListener('click', e => {
        if (!e.target.closest('a')) window.open(url_bn, '_blank');
    });
    return card;
}

function getSorted() {
    return [...results].sort((a, b) => {
        switch (sortMode) {
            case 'pump'    : return b.pump3c        - a.pump3c;
            case 'volume'  : return b.volRatio      - a.volRatio;
            case 'rsi'     : return (b.rsi||0)      - (a.rsi||0);
            case 'breakout': return b.aboveConsHigh - a.aboveConsHigh;
            default        : return b.score         - a.score;
        }
    });
}

function renderResults() {
    const grid = DOM.resultsGrid();
    if (!grid) return;
    grid.querySelectorAll('.coin-card').forEach(c => c.remove());
    const sorted = getSorted();
    const rc = DOM.resultCount();

    if (sorted.length === 0) {
        let es = document.getElementById('emptyState');
        if (!es) {
            es = document.createElement('div');
            es.id = 'emptyState'; es.className = 'empty-state';
            es.innerHTML = `<div class="empty-rocket">🔍</div>
                <h2 class="empty-title">Sonuç Bulunamadı</h2>
                <p class="empty-desc">Filtre değerlerini düşürmeyi deneyin</p>`;
            grid.appendChild(es);
        }
        if (rc) rc.textContent = '';
        return;
    }
    const es = document.getElementById('emptyState');
    if (es) es.remove();
    if (rc) rc.textContent = `${sorted.length} coin`;
    sorted.forEach((item, i) => grid.appendChild(buildCard(item.symbol, item, i)));
}

// ── Scan ─────────────────────────────────────────────────────
async function runScan() {
    if (scanning) return;
    scanning = true; stopFlag = false; results = [];

    window.ScannerIsScanning = true;

    const sb   = DOM.scanBtn();
    const sbt  = DOM.scanBtnText();
    const sbi  = DOM.scanBtnIcon();
    const stpb = DOM.stopBtn();
    const sd   = DOM.statusDot();
    const st   = DOM.statusText();

    if (sb)  { sb.disabled = true; sb.classList.add('scanning'); }
    if (sbt) sbt.textContent = 'Taranıyor...';
    if (sbi) sbi.textContent = '⏳';
    if (stpb) stpb.style.display = 'inline-flex';
    if (sd) sd.classList.add('active');
    if (st) st.textContent = 'Taranıyor';

    const ps = DOM.progressSec();
    const sb2 = DOM.statsBar();
    const sr  = DOM.sortRow();
    if (ps)  ps.style.display  = 'block';
    if (sb2) sb2.style.display = 'grid';
    if (sr)  sr.style.display  = 'flex';

    const pb  = DOM.progressBar();
    const sc  = DOM.statScanned();
    const sf  = DOM.statFound();
    if (pb) pb.style.width = '0%';
    if (sc) sc.textContent = '0';
    if (sf) sf.textContent = '0';

    stopCountdown();

    let scanned = 0, found = 0;

    try {
        const pl = DOM.progressLabel();
        if (pl) pl.textContent = 'Semboller alınıyor...';

        const symbols = await getSymbols();
        const total   = symbols.length;
        const pn = DOM.progressNums();
        if (pl) pl.textContent = `${total} Futures sembolü taranıyor`;
        if (pn) pn.textContent = `0 / ${total}`;

        for (let i = 0; i < symbols.length; i += CFG.BATCH_SIZE) {
            if (stopFlag) break;
            const batch = symbols.slice(i, i + CFG.BATCH_SIZE);

            await Promise.allSettled(batch.map(async sym => {
                try {
                    const klines = await getKlines(sym);
                    const res    = analyzePattern(klines);
                    if (res && passesFilter(res)) {
                        results.push({ symbol: sym, ...res });
                        found++;
                        const sf2 = DOM.statFound();
                        if (sf2) sf2.textContent = found;
                        renderResults();
                        // Update navigation badge
                        if (typeof window.updateScannerBadge === 'function') {
                            window.updateScannerBadge(found);
                        }
                    }
                } catch (_) {}

                scanned++;
                const sc2 = DOM.statScanned();
                const pn2 = DOM.progressNums();
                const pb2 = DOM.progressBar();
                if (sc2) sc2.textContent = scanned;
                if (pn2) pn2.textContent = `${scanned} / ${total}`;
                if (pb2) pb2.style.width = `${(scanned / total) * 100}%`;
            }));

            if (i + CFG.BATCH_SIZE < symbols.length && !stopFlag) {
                await sleep(CFG.BATCH_DELAY);
            }
        }
    } catch (err) {
        const pl = DOM.progressLabel();
        if (pl) pl.textContent = `⚠ Hata: ${err.message}`;
        console.error('[Scanner]', err);
    }

    scanning = false;
    window.ScannerIsScanning = false;

    const sb3 = DOM.scanBtn();
    if (sb3)  { sb3.disabled = false; sb3.classList.remove('scanning'); }
    if (sbt) sbt.textContent = 'Yeniden Tara';
    if (sbi) sbi.textContent = '🔍';
    if (stpb) stpb.style.display = 'none';
    if (sd) sd.classList.remove('active');
    if (st) st.textContent = stopFlag ? 'Durduruldu' : 'Tamamlandı';
    if (ps) ps.style.display = 'none';

    const sl = DOM.statLastScan();
    if (sl) sl.textContent = fmtTime(new Date());

    if (results.length === 0) renderResults();
    if (!stopFlag && DOM.autoRefresh() && DOM.autoRefresh().checked) {
        startCountdown();
    }
}

// ── Countdown ────────────────────────────────────────────────
function startCountdown() {
    stopCountdown();
    let sec = CFG.AUTO_REFRESH;
    const sn = DOM.statNextScan();
    const cd = DOM.countdownDisp();
    if (sn) sn.textContent = fmtCountdown(sec);
    if (cd) cd.textContent = `(${fmtCountdown(sec)})`;

    countdownId = setInterval(() => {
        sec--;
        const sn2 = DOM.statNextScan();
        const cd2 = DOM.countdownDisp();
        if (sn2) sn2.textContent = fmtCountdown(sec);
        if (cd2) cd2.textContent = `(${fmtCountdown(sec)})`;
        if (sec <= 0) { stopCountdown(); runScan(); }
    }, 1000);
}

function stopCountdown() {
    if (countdownId) { clearInterval(countdownId); countdownId = null; }
    const sn = DOM.statNextScan();
    const cd = DOM.countdownDisp();
    if (sn) sn.textContent = '—';
    if (cd) cd.textContent = '';
}

// ── Init ─────────────────────────────────────────────────────
function initScanner() {
    // Expose API for app.js
    window.ScannerIsScanning = false;
    window.ScannerStart = () => { if (!scanning) runScan(); };

    // Slider bindings (lazy — elements may not exist yet)
    function bindSlider(id, valId, suffix) {
        const el  = $(id);
        const vel = $(valId);
        if (el && vel) {
            el.addEventListener('input', () => { vel.textContent = el.value + suffix; });
        }
    }
    bindSlider('minPump',      'minPumpVal',      '%');
    bindSlider('minVolRatio',  'minVolRatioVal',  'x');
    bindSlider('minRsi',       'minRsiVal',       '');
    bindSlider('minBreakout',  'minBreakoutVal',  '%');

    const sb = $('scanBtn');
    if (sb) sb.addEventListener('click', () => { if (!scanning) runScan(); });

    const stpb = $('stopBtn');
    if (stpb) stpb.addEventListener('click', () => {
        stopFlag = true;
        const st = DOM.statusText();
        if (st) st.textContent = 'Durduruluyor...';
    });

    const ar = $('autoRefresh');
    if (ar) ar.addEventListener('change', () => {
        if (!ar.checked) stopCountdown();
    });

    document.querySelectorAll('.sort-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.sort-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            sortMode = pill.dataset.sort;
            renderResults();
        });
    });
}

document.addEventListener('DOMContentLoaded', initScanner);
