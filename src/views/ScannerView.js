import { eventBus } from '../core/EventBus.js';

export class ScannerView {
    constructor() {}

    init() {
        // Slider bindings
        const bindSlider = (id, valId, suffix) => {
            const el  = document.getElementById(id);
            const vel = document.getElementById(valId);
            if (el && vel) {
                el.addEventListener('input', () => {
                    vel.textContent = el.value + suffix;
                });
            }
        };
        bindSlider('minPump',      'minPumpVal',      '%');
        bindSlider('minVolRatio',  'minVolRatioVal',  'x');
        bindSlider('minRsi',       'minRsiVal',       '');
        bindSlider('minBreakout',  'minBreakoutVal',  '%');

        // Buttons
        document.getElementById('scanBtn')?.addEventListener('click', () => {
            eventBus.emit('scanner:start');
        });

        document.getElementById('stopBtn')?.addEventListener('click', () => {
            eventBus.emit('scanner:stop');
        });

        document.getElementById('autoRefresh')?.addEventListener('change', (e) => {
            eventBus.emit('scanner:refresh-change', e.target.checked);
        });

        // Sorting pills
        document.querySelectorAll('.sort-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                const sortMode = pill.dataset.sort;
                document.querySelectorAll('.sort-pill').forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                eventBus.emit('scanner:sort', sortMode);
            });
        });
    }

    getDOM() {
        const $ = id => document.getElementById(id);
        return {
            scanBtn        : $('scanBtn'),
            scanBtnText    : $('scanBtnText'),
            scanBtnIcon    : $('scanBtnIcon'),
            stopBtn        : $('stopBtn'),
            statusDot      : $('statusDot'),
            statusText     : $('statusText'),
            progressSec    : $('progressSection'),
            progressBar    : $('progressBar'),
            progressLabel  : $('progressLabel'),
            progressNums   : $('progressNums'),
            statsBar       : $('statsBar'),
            sortRow        : $('sortRow'),
            resultsGrid    : $('resultsGrid'),
            statScanned    : $('statScanned'),
            statFound      : $('statFound'),
            statLastScan   : $('statLastScan'),
            statNextScan   : $('statNextScan'),
            resultCount    : $('resultCount'),
            countdownDisp  : $('countdownDisplay'),
            autoRefresh    : $('autoRefresh'),
            minPump        : $('minPump'),
            minVolRatio    : $('minVolRatio'),
            minRsi         : $('minRsi'),
            minBreakout    : $('minBreakout')
        };
    }

    fmtPrice(p) {
        if (p >= 10000) return p.toFixed(1);
        if (p >= 1000)  return p.toFixed(2);
        if (p >= 1)     return p.toFixed(4);
        if (p >= 0.01)  return p.toFixed(5);
        if (p >= 0.001) return p.toFixed(6);
        return p.toFixed(8);
    }

    fmtTime(date) {
        return date.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    }

    fmtCountdown(sec) {
        return `${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
    }

    getRsiColor(rsi) {
        if (rsi >= 85) return '#ff4757';
        if (rsi >= 75) return '#ff9500';
        if (rsi >= 65) return '#ffd60a';
        return '#00ff88';
    }

    getRsiClass(rsi) {
        if (rsi >= 85) return 'c-red';
        if (rsi >= 75) return 'c-orange';
        if (rsi >= 65) return 'c-yellow';
        return 'c-green';
    }

    getVolClass(r) {
        return r >= 15 ? 'c-green' : r >= 7 ? 'c-yellow' : r >= 3 ? 'c-orange' : 'c-red';
    }

    getConsClass(r) {
        return r <= 15 ? 'c-green' : r <= 30 ? 'c-yellow' : r <= 50 ? 'c-orange' : 'c-red';
    }

    buildCard(symbol, r, rank) {
        const base   = symbol.replace('USDT', '');
        const url_bn = `https://www.binance.com/en/futures/${symbol}`;
        const url_tv = `https://www.tradingview.com/chart/?symbol=BINANCE:${symbol}.P`;
        const scorePct = Math.min(100, r.score);
        const rsiColor = r.rsi ? this.getRsiColor(r.rsi) : '#40475e';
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
                <div class="coin-price">$${this.fmtPrice(r.currentPrice)}</div>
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
                    <span class="metric-val ${this.getVolClass(r.volRatio)}">${r.volRatio.toFixed(1)}x</span>
                </div>
                <div class="metric">
                    <span class="metric-lbl">Kons.Aralık</span>
                    <span class="metric-val ${this.getConsClass(r.consRange)}">%${r.consRange.toFixed(1)}</span>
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
                <span class="rsi-num ${r.rsi ? this.getRsiClass(r.rsi) : ''}">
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

    renderResults(sortedResults) {
        const DOM = this.getDOM();
        const grid = DOM.resultsGrid;
        if (!grid) return;
        grid.querySelectorAll('.coin-card').forEach(c => c.remove());
        const rc = DOM.resultCount;

        if (sortedResults.length === 0) {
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
        if (rc) rc.textContent = `${sortedResults.length} coin`;
        sortedResults.forEach((item, i) => grid.appendChild(this.buildCard(item.symbol, item, i)));
    }

    updateProgress(scanned, total, remainingLabel) {
        const pb = this.getDOM().progressBar;
        const sc = this.getDOM().statScanned;
        const pn = this.getDOM().progressNums;
        const pl = this.getDOM().progressLabel;

        const pct = total > 0 ? (scanned / total) * 100 : 0;
        if (pb) pb.style.width = `${pct}%`;
        if (sc) sc.textContent = scanned;
        if (pn) pn.textContent = `${scanned} / ${total}`;
        if (pl && remainingLabel) pl.textContent = remainingLabel;
    }

    setScanningState(isScanning, statusTextVal) {
        const DOM = this.getDOM();
        const sb   = DOM.scanBtn;
        const sbt  = DOM.scanBtnText;
        const sbi  = DOM.scanBtnIcon;
        const stpb = DOM.stopBtn;
        const sd   = DOM.statusDot;
        const st   = DOM.statusText;
        const ps   = DOM.progressSec;
        const sb2  = DOM.statsBar;
        const sr   = DOM.sortRow;

        if (isScanning) {
            if (sb) { sb.disabled = true; sb.classList.add('scanning'); }
            if (sbt) sbt.textContent = 'Taranıyor...';
            if (sbi) sbi.textContent = '⏳';
            if (stpb) stpb.style.display = 'inline-flex';
            if (sd) sd.classList.add('active');
            if (st) st.textContent = 'Taranıyor';
            if (ps)  ps.style.display  = 'block';
            if (sb2) sb2.style.display = 'grid';
            if (sr)  sr.style.display  = 'flex';
        } else {
            if (sb) { sb.disabled = false; sb.classList.remove('scanning'); }
            if (sbt) sbt.textContent = 'Yeniden Tara';
            if (sbi) sbi.textContent = '🔍';
            if (stpb) stpb.style.display = 'none';
            if (sd) sd.classList.remove('active');
            if (st && statusTextVal) st.textContent = statusTextVal;
            if (ps) ps.style.display = 'none';
        }
    }

    setCountdown(sec) {
        const sn = this.getDOM().statNextScan;
        const cd = this.getDOM().countdownDisp;
        if (sn) sn.textContent = this.fmtCountdown(sec);
        if (cd) cd.textContent = `(${this.fmtCountdown(sec)})`;
    }

    clearCountdown() {
        const sn = this.getDOM().statNextScan;
        const cd = this.getDOM().countdownDisp;
        if (sn) sn.textContent = '—';
        if (cd) cd.textContent = '';
    }

    setLastScanTime(time) {
        const sl = this.getDOM().statLastScan;
        if (sl) sl.textContent = this.fmtTime(time);
    }
}

export const scannerView = new ScannerView();
