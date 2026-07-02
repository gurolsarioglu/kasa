import { eventBus } from '../core/EventBus.js';
import { binanceModel } from '../models/BinanceModel.js';
import { scannerView } from '../views/ScannerView.js';

export class ScannerController {
    constructor() {
        this.CFG = {
            INTERVAL    : '4h',
            KLINE_LIMIT : 52,
            BATCH_SIZE  : 6,
            BATCH_DELAY : 280,
            AUTO_REFRESH: 5 * 60, // 5 minutes
            CONS_WINDOW : 28,
            PUMP_WINDOW : 4,
        };

        this.results = [];
        this.sortMode = 'score';
        this.scanning = false;
        this.stopFlag = false;
        this.countdownId = null;
        this.seenSymbols = new Set();
    }

    init() {
        scannerView.init();
        this.bindEvents();

        // Expose ScannerStart globally for AppController modals
        window.ScannerStart = () => {
            if (!this.scanning) this.runScan().catch(console.error);
        };
        window.ScannerIsScanning = false;
    }

    bindEvents() {
        eventBus.on('scanner:open', () => {
            window.ScannerIsScanning = this.scanning;
            if (!this.scanning) this.runScan().catch(console.error);
        });

        eventBus.on('scanner:start', () => {
            if (!this.scanning) this.runScan().catch(console.error);
        });

        eventBus.on('scanner:stop', () => {
            this.stopFlag = true;
            const DOM = scannerView.getDOM();
            if (DOM.statusText) DOM.statusText.textContent = 'Durduruluyor...';
        });

        eventBus.on('scanner:refresh-change', (checked) => {
            if (!checked) this.stopCountdown();
        });

        eventBus.on('scanner:sort', (mode) => {
            this.sortMode = mode;
            this.renderResults();
        });
    }

    calcRSI(closes, period = 14) {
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

    analyzePattern(klines) {
        if (!klines || klines.length < this.CFG.CONS_WINDOW + this.CFG.PUMP_WINDOW + 5) return null;
        const n = klines.length;
        const highs   = klines.map(k => parseFloat(k[2]));
        const lows    = klines.map(k => parseFloat(k[3]));
        const closes  = klines.map(k => parseFloat(k[4]));
        const volumes = klines.map(k => parseFloat(k[5]));

        const cEnd   = n - this.CFG.PUMP_WINDOW;
        const cStart = Math.max(0, cEnd - this.CFG.CONS_WINDOW);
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

        const pumpVolumes = volumes.slice(n - this.CFG.PUMP_WINDOW);
        const currentClose = closes[n - 1];

        const pump3c  = ((currentClose - closes[n - 4]) / closes[n - 4]) * 100;
        const pump5c  = n > 6  ? ((currentClose - closes[n - 6])  / closes[n - 6])  * 100 : pump3c;
        const pump10c = n > 11 ? ((currentClose - closes[n - 11]) / closes[n - 11]) * 100 : pump5c;
        const aboveConsHigh = ((currentClose - consHigh) / consHigh) * 100;

        const avgPumpVolume = pumpVolumes.reduce((a, b) => a + b, 0) / pumpVolumes.length;
        const maxPumpVolume = Math.max(...pumpVolumes);
        const volRatio    = avgConsVolume > 0 ? avgPumpVolume / avgConsVolume : 1;
        const maxVolRatio = avgConsVolume > 0 ? maxPumpVolume / avgConsVolume : 1;

        const rsi = this.calcRSI(closes, 14);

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

    passesFilter(r) {
        const DOM = scannerView.getDOM();
        const minPump     = parseFloat(DOM.minPump.value);
        const minVol      = parseFloat(DOM.minVolRatio.value);
        const minRsi      = parseFloat(DOM.minRsi.value);
        const minBreakout = parseFloat(DOM.minBreakout.value);
        
        if (r.pump3c        < minPump)     return false;
        if (r.volRatio      < minVol)      return false;
        if (r.rsi !== null && r.rsi < minRsi) return false;
        if (r.aboveConsHigh < minBreakout) return false;
        return true;
    }

    getSorted() {
        return [...this.results].sort((a, b) => {
            switch (this.sortMode) {
                case 'pump'    : return b.pump3c        - a.pump3c;
                case 'volume'  : return b.volRatio      - a.volRatio;
                case 'rsi'     : return (b.rsi||0)      - (a.rsi||0);
                case 'breakout': return b.aboveConsHigh - a.aboveConsHigh;
                default        : return b.score         - a.score;
            }
        });
    }

    renderResults() {
        const sorted = this.getSorted();
        scannerView.renderResults(sorted);
    }

    async runScan() {
        if (this.scanning) return;
        this.scanning = true;
        this.stopFlag = false;
        this.results = [];

        window.ScannerIsScanning = true;
        scannerView.setScanningState(true);
        this.stopCountdown();

        let scanned = 0;
        let found = 0;

        try {
            const symbols = await binanceModel.getFuturesSymbols();
            const total   = symbols.length;
            
            scannerView.updateProgress(0, total, `${total} Futures sembolü taranıyor`);

            for (let i = 0; i < symbols.length; i += this.CFG.BATCH_SIZE) {
                if (this.stopFlag) break;
                const batch = symbols.slice(i, i + this.CFG.BATCH_SIZE);

                await Promise.allSettled(batch.map(async sym => {
                    try {
                        const klines = await binanceModel.fetchKlines(sym, this.CFG.INTERVAL, this.CFG.KLINE_LIMIT);
                        const res    = this.analyzePattern(klines);
                        if (res && this.passesFilter(res)) {
                            this.results.push({ symbol: sym, ...res });
                            found++;
                            const DOM = scannerView.getDOM();
                            if (DOM.statFound) DOM.statFound.textContent = found;
                            this.renderResults();
                            
                            // Update navigation badge
                            if (typeof window.updateScannerBadge === 'function') {
                                window.updateScannerBadge(found);
                            }
                        }
                    } catch (e) {
                        console.error('Scan error for ' + sym, e);
                    } finally {
                        scanned++;
                        scannerView.updateProgress(scanned, total);
                    }
                }));

                await new Promise(r => setTimeout(r, this.CFG.BATCH_DELAY));
            }

            this.scanning = false;
            window.ScannerIsScanning = false;
            
            const statusTextVal = this.stopFlag ? 'Durduruldu' : 'Tamamlandı';
            scannerView.setScanningState(false, statusTextVal);
            scannerView.setLastScanTime(new Date());

            if (this.results.length === 0) this.renderResults();
            
            const autoRefresh = scannerView.getDOM().autoRefresh;
            if (!this.stopFlag && autoRefresh && autoRefresh.checked) {
                this.startCountdown();
            }
        } catch (e) {
            console.error('Scanner runScan error:', e);
            this.scanning = false;
            window.ScannerIsScanning = false;
            scannerView.setScanningState(false, 'Hata Oluştu');
        }
    }

    startCountdown() {
        this.stopCountdown();
        let sec = this.CFG.AUTO_REFRESH;
        scannerView.setCountdown(sec);

        this.countdownId = setInterval(() => {
            sec--;
            scannerView.setCountdown(sec);
            if (sec <= 0) {
                this.stopCountdown();
                this.runScan().catch(console.error);
            }
        }, 1000);
    }

    stopCountdown() {
        if (this.countdownId) {
            clearInterval(this.countdownId);
            this.countdownId = null;
        }
        scannerView.clearCountdown();
    }
}

export const scannerController = new ScannerController();
