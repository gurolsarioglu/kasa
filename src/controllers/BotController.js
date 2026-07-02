import { eventBus } from '../core/EventBus.js';
import { binanceModel } from '../models/BinanceModel.js';
import { botView } from '../views/BotView.js';
import { calcRSI, calcSMA, calcSRSI, calcEMA, checkDivergence, checkPivotBreakout } from '../models/SignalModel.js';

export class BotController {
    constructor() {
        this.BOT_CFG = {
            INTERVAL: 60, // Seconds
            KLINE_LIMIT: 60,
            BATCH_SIZE: 10,
            BATCH_DELAY: 300
        };

        this.botActive = true;
        this.botCountdownId = null;
        this.botSeenSignals = new Set();
        this.unreadBotCount = 0;

        this.liqActive = true;
        this.liqCountdownId = null;
        this.liqSeenSignals = new Set();
        this.unreadLiqCount = 0;

        this.pivotActive = true;
        this.pivotCountdownId = null;
        this.pivotSeenSignals = new Set();
        this.unreadPivotCount = 0;

        this.globalPremiumIndex = {};

        // Filters - default true
        this.filterTrend = true;
        this.filterVolume = true;
        this.filterZone = true;
        this.filterDiv = true;
    }

    init() {
        botView.init();
        this.loadFilters();
        this.bindEvents();

        // Start initial scans
        if (this.botActive || this.liqActive || this.pivotActive) {
            this.runBotScans().catch(console.error);
        }
    }

    loadFilters() {
        try {
            this.filterTrend = localStorage.getItem('m1_filter_trend') !== 'false';
            this.filterVolume = localStorage.getItem('m1_filter_volume') !== 'false';
            this.filterZone = localStorage.getItem('m1_filter_zone') !== 'false';
            this.filterDiv = localStorage.getItem('m1_filter_divergence') !== 'false';
        } catch (e) {}

        // Update UI checkboxes
        const fTrend = document.getElementById('filterTrend');
        const fVol = document.getElementById('filterVol');
        const fZone = document.getElementById('filterZone');
        const fDiv = document.getElementById('filterDiv');

        if (fTrend) fTrend.checked = this.filterTrend;
        if (fVol) fVol.checked = this.filterVolume;
        if (fZone) fZone.checked = this.filterZone;
        if (fDiv) fDiv.checked = this.filterDiv;
    }

    bindEvents() {
        // M1 Hammer triggers
        eventBus.on('bot:panel-toggle', () => {
            const d = botView.getBotDOM();
            const dl = botView.getLiqDOM();
            const dp = botView.getPivotDOM();
            if (d.panel) {
                d.panel.hidden = !d.panel.hidden;
                if (!d.panel.hidden && dl.panel) dl.panel.hidden = true;
                if (!d.panel.hidden && dp.panel) dp.panel.hidden = true;
                if (!d.panel.hidden) {
                    this.unreadBotCount = 0;
                    botView.updateBadge('bot', 0);
                }
            }
        });

        eventBus.on('bot:panel-close', () => {
            const d = botView.getBotDOM();
            if (d.panel) d.panel.hidden = true;
        });

        eventBus.on('bot:clear', () => {
            const d = botView.getBotDOM();
            if (d.feed) d.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (d.empty) d.empty.style.display = 'flex';
            this.botSeenSignals.clear();
        });

        eventBus.on('bot:autoscan-change', (checked) => {
            this.botActive = checked;
            const d = botView.getBotDOM();
            if (!this.botActive) {
                if (d.countdown) d.countdown.textContent = '';
                if (d.statusText) d.statusText.textContent = 'Duraklatıldı';
                if (d.pulse) d.pulse.classList.add('idle');
            } else {
                if (this.botCountdownId === null) this.startBotCountdowns();
            }
        });

        eventBus.on('bot:filter-change', ({ type, value }) => {
            if (type === 'trend') {
                this.filterTrend = value;
                localStorage.setItem('m1_filter_trend', value);
            } else if (type === 'volume') {
                this.filterVolume = value;
                localStorage.setItem('m1_filter_volume', value);
            } else if (type === 'zone') {
                this.filterZone = value;
                localStorage.setItem('m1_filter_zone', value);
            } else if (type === 'divergence') {
                this.filterDiv = value;
                localStorage.setItem('m1_filter_divergence', value);
            }
        });

        // Liquidity Hunter triggers
        eventBus.on('liq:panel-toggle', () => {
            const d = botView.getBotDOM();
            const dl = botView.getLiqDOM();
            const dp = botView.getPivotDOM();
            if (dl.panel) {
                dl.panel.hidden = !dl.panel.hidden;
                if (!dl.panel.hidden && d.panel) d.panel.hidden = true;
                if (!dl.panel.hidden && dp.panel) dp.panel.hidden = true;
                if (!dl.panel.hidden) {
                    this.unreadLiqCount = 0;
                    botView.updateBadge('liq', 0);
                }
            }
        });

        eventBus.on('liq:panel-close', () => {
            const dl = botView.getLiqDOM();
            if (dl.panel) dl.panel.hidden = true;
        });

        eventBus.on('liq:clear', () => {
            const dl = botView.getLiqDOM();
            if (dl.feed) dl.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (dl.empty) dl.empty.style.display = 'flex';
            this.liqSeenSignals.clear();
        });

        eventBus.on('liq:autoscan-change', (checked) => {
            this.liqActive = checked;
            const dl = botView.getLiqDOM();
            if (!this.liqActive) {
                if (dl.countdown) dl.countdown.textContent = '';
                if (dl.statusText) dl.statusText.textContent = 'Duraklatıldı';
                if (dl.pulse) dl.pulse.classList.add('idle');
            } else {
                if (this.liqCountdownId === null) this.startBotCountdowns();
            }
        });

        // Pivot Hunter triggers
        eventBus.on('pivot:panel-toggle', () => {
            const d = botView.getBotDOM();
            const dl = botView.getLiqDOM();
            const dp = botView.getPivotDOM();
            if (dp.panel) {
                dp.panel.hidden = !dp.panel.hidden;
                if (!dp.panel.hidden && d.panel) d.panel.hidden = true;
                if (!dp.panel.hidden && dl.panel) dl.panel.hidden = true;
                if (!dp.panel.hidden) {
                    this.unreadPivotCount = 0;
                    botView.updateBadge('pivot', 0);
                }
            }
        });

        eventBus.on('pivot:panel-close', () => {
            const dp = botView.getPivotDOM();
            if (dp.panel) dp.panel.hidden = true;
        });

        eventBus.on('pivot:clear', () => {
            const dp = botView.getPivotDOM();
            if (dp.feed) dp.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (dp.empty) dp.empty.style.display = 'flex';
            this.pivotSeenSignals.clear();
        });

        eventBus.on('pivot:autoscan-change', (checked) => {
            this.pivotActive = checked;
            const dp = botView.getPivotDOM();
            if (!this.pivotActive) {
                if (dp.countdown) dp.countdown.textContent = '';
                if (dp.statusText) dp.statusText.textContent = 'Duraklatıldı';
                if (dp.pulse) dp.pulse.classList.add('idle');
            } else {
                if (this.pivotCountdownId === null) this.startBotCountdowns();
            }
        });
    }

    async processM1Hammer(sym) {
        try {
            const klines5m = await binanceModel.fetchKlines(sym, '5m');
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
                // A. Zone Filter (RSI 35-65 Dışı) - Fast check
                if (this.filterZone) {
                    if (direction === 'LONG' && rsiCurr > 35) return;
                    if (direction === 'SHORT' && rsiCurr < 65) return;
                }

                // Divergence Detection
                const highs5m = klines5m.map(k => parseFloat(k[2]));
                const lows5m  = klines5m.map(k => parseFloat(k[3]));
                const divRes = checkDivergence(rsi5mArr, highs5m, lows5m, currIdx, direction);

                // D. Divergence Filter
                if (this.filterDiv && !divRes.hasDiv) return;

                const signalId = `M1_${sym}_${klines5m[currIdx][0]}_${direction}`;
                if (this.botSeenSignals.has(signalId)) return;
                this.botSeenSignals.add(signalId);
                if (this.botSeenSignals.size > 1000) this.botSeenSignals.clear();

                // Fetch 250 hourly candles for EMA 200
                const [klines1m, klines1h] = await Promise.all([
                    binanceModel.fetchKlines(sym, '1m'),
                    binanceModel.fetchKlines(sym, '1h', 250)
                ]);

                const closes1m = klines1m.map(k => parseFloat(k[4]));
                const closes1h = klines1h.map(k => parseFloat(k[4]));

                // B. Trend Filter (1H EMA 200)
                if (this.filterTrend) {
                    const ema200 = calcEMA(closes1h, 200);
                    if (ema200 !== null) {
                        const currentPrice = closes5m[currIdx];
                        if (direction === 'LONG' && currentPrice < ema200) return;
                        if (direction === 'SHORT' && currentPrice > ema200) return;
                    }
                }

                const rsi1m = calcRSI(closes1m, 14);
                const srsi1m = calcSRSI(rsi1m, 14, 3);
                const srsi5m = calcSRSI(rsi5mArr, 14, 3);
                const rsi1h = calcRSI(closes1h, 14);
                const srsi1h = calcSRSI(rsi1h, 14, 3);

                // 20-period volume SMA
                const volSMAPeriod = 20;
                let sumVol = 0;
                let count = 0;
                for (let i = 1; i <= volSMAPeriod; i++) {
                    const idx = prevIdx - i;
                    if (idx >= 0) {
                        sumVol += vols5m[idx];
                        count++;
                    }
                }
                const avgVol = count > 0 ? sumVol / count : 1;
                const volClosed = vols5m[prevIdx];
                const boostVal = avgVol > 0 ? ((volClosed - avgVol) / avgVol) * 100 : 0;

                // C. Volume Filter (Boost > %50)
                if (this.filterVolume && boostVal < 50) return;

                // Fibonacci Target Price Calculation
                const currentPrice = closes5m[currIdx];
                let targetPrice = null;
                if (divRes.hasDiv && divRes.prevSwing) {
                    if (direction === 'LONG') {
                        let maxPrice = -Infinity;
                        for (let i = divRes.prevSwing.index; i < currIdx; i++) {
                            if (highs5m[i] > maxPrice) maxPrice = highs5m[i];
                        }
                        targetPrice = currentPrice + (maxPrice - currentPrice) * 0.618;
                    } else {
                        let minPrice = Infinity;
                        for (let i = divRes.prevSwing.index; i < currIdx; i++) {
                            if (lows5m[i] < minPrice) minPrice = lows5m[i];
                        }
                        targetPrice = currentPrice - (currentPrice - minPrice) * 0.618;
                    }
                } else {
                    // Fallback to recent 30-candle high/low
                    const startIdx = Math.max(0, currIdx - 30);
                    const recentHighs = highs5m.slice(startIdx, currIdx);
                    const recentLows = lows5m.slice(startIdx, currIdx);
                    if (direction === 'LONG') {
                        const maxPrice = Math.max(...recentHighs);
                        targetPrice = currentPrice + (maxPrice - currentPrice) * 0.618;
                    } else {
                        const minPrice = Math.min(...recentLows);
                        targetPrice = currentPrice - (currentPrice - minPrice) * 0.618;
                    }
                }

                // Profit Percentage
                let targetPnl = 0;
                if (targetPrice) {
                    if (direction === 'LONG') {
                        targetPnl = ((targetPrice - currentPrice) / currentPrice) * 100;
                    } else {
                        targetPnl = ((currentPrice - targetPrice) / currentPrice) * 100;
                    }
                }

                // Dollar Signs
                let dollarSign = '';
                if (targetPnl >= 20) dollarSign = '💵💵';
                else if (targetPnl >= 10) dollarSign = '💵';

                // Funding Rate eklentisi
                const fundingRate = this.globalPremiumIndex[sym] !== undefined ? this.globalPremiumIndex[sym] : null;

                // Increment count and play sound if not visible
                const d = botView.getBotDOM();
                if (d.panel && d.panel.hidden) {
                    this.unreadBotCount++;
                    botView.updateBadge('bot', this.unreadBotCount);
                }

                botView.renderBotCard({
                    symbol: sym, direction,
                    currPrice: currentPrice, prevPrice: closes5m[prevIdx],
                    boostVal,
                    rsi1m: rsi1m[rsi1m.length - 1], rsi5m: rsiCurr, rsi1h: rsi1h[rsi1h.length - 1],
                    srsi1m: srsi1m[srsi1m.length - 1], srsi5m: srsi5m[srsi5m.length - 1], srsi1h: srsi1h[srsi1h.length - 1],
                    fundingRate,
                    hasDiv: divRes.hasDiv,
                    targetPrice,
                    targetPnl,
                    dollarSign
                });
            }
        } catch (e) {
            console.error('M1 Hammer error for ' + sym, e);
        }
    }

    async processLiqHunter(sym) {
        try {
            const klines5m = await binanceModel.fetchKlines(sym, '5m', 15);
            if (klines5m.length < 15) return;

            const currIdx = klines5m.length - 1;
            const prevIdx = currIdx - 1;

            const currVol = parseFloat(klines5m[currIdx][5]);
            const prevVol = parseFloat(klines5m[prevIdx][5]);
            const currQuoteVol = parseFloat(klines5m[currIdx][7]);
            const takerBuyBaseVol = parseFloat(klines5m[currIdx][9]);

            const volIncreasePct = prevVol > 0 ? ((currVol - prevVol) / prevVol) * 100 : 0;
            
            if (volIncreasePct > 150 && currQuoteVol > 500000) {
                const signalId = `LIQ_${sym}_${klines5m[currIdx][0]}`;
                if (this.liqSeenSignals.has(signalId)) return;
                this.liqSeenSignals.add(signalId);
                if (this.liqSeenSignals.size > 1000) this.liqSeenSignals.clear();

                const takerBuyRatio = currVol > 0 ? (takerBuyBaseVol / currVol) * 100 : 50;
                const fundingRate = this.globalPremiumIndex[sym] !== undefined ? this.globalPremiumIndex[sym] : null;
                const oi = await binanceModel.getOpenInterest(sym);

                const dl = botView.getLiqDOM();
                if (dl.panel && dl.panel.hidden) {
                    this.unreadLiqCount++;
                    botView.updateBadge('liq', this.unreadLiqCount);
                }

                botView.renderLiqCard({
                    symbol: sym,
                    volIncreasePct,
                    currVol,
                    usdtInflow: currQuoteVol,
                    takerBuyRatio,
                    fundingRate,
                    oi
                });
            }
        } catch (e) {
            console.error('Liq Hunter error for ' + sym, e);
        }
    }

    async processPivotBreakout(sym) {
        try {
            // 4 Saatlik 10 mum ve 1 Günlük 5 mum verisi çek
            const [klines4h, klines1d] = await Promise.all([
                binanceModel.fetchKlines(sym, '4h', 10),
                binanceModel.fetchKlines(sym, '1d', 5)
            ]);

            const res = checkPivotBreakout(klines4h, klines1d);
            if (res.hasSignal) {
                const signalId = `PIVOT_${sym}_${klines4h[klines4h.length-1][0]}_${res.levelName}`;
                if (this.pivotSeenSignals.has(signalId)) return;
                this.pivotSeenSignals.add(signalId);
                if (this.pivotSeenSignals.size > 1000) this.pivotSeenSignals.clear();

                const dp = botView.getPivotDOM();
                if (dp.panel && dp.panel.hidden) {
                    this.unreadPivotCount++;
                    botView.updateBadge('pivot', this.unreadPivotCount);
                }

                botView.renderPivotCard({
                    symbol: sym,
                    levelName: res.levelName,
                    levelValue: res.levelValue,
                    currPrice: res.currPrice,
                    prevPrice: res.prevPrice,
                    prevHigh: res.prevHigh,
                    targetPnl: res.targetPnl
                });
            }
        } catch (e) {
            // Bazı yeni paritelerde 1d mum yetersiz olabilir, log kirletmemek için sessizce geçebiliriz
        }
    }

    async runBotScans() {
        try {
            // Fetch Funding Rates
            this.globalPremiumIndex = await binanceModel.fetchAllPremiumIndexes();
            const symbols = await binanceModel.getFuturesSymbols();
            
            // Set Scanning Status
            const timeStr = `Son tarama: ${new Date().toLocaleTimeString('tr-TR')}`;
            
            const d = botView.getBotDOM();
            if (this.botActive) {
                if (d.statusText) d.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (d.pulse) { d.pulse.classList.remove('idle'); d.pulse.style.background = 'var(--green)'; }
            }
            const dl = botView.getLiqDOM();
            if (this.liqActive) {
                if (dl.statusText) dl.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (dl.pulse) { dl.pulse.classList.remove('idle'); dl.pulse.style.background = 'var(--cyan)'; }
            }
            const dp = botView.getPivotDOM();
            if (this.pivotActive) {
                if (dp.statusText) dp.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (dp.pulse) { dp.pulse.classList.remove('idle'); dp.pulse.style.background = 'var(--purple)'; }
            }

            // Run scans in batches
            for (let i = 0; i < symbols.length; i += this.BOT_CFG.BATCH_SIZE) {
                if (!this.botActive && !this.liqActive && !this.pivotActive) break;
                const batch = symbols.slice(i, i + this.BOT_CFG.BATCH_SIZE);
                
                await Promise.all(batch.map(sym => {
                    const tasks = [];
                    if (this.botActive) tasks.push(this.processM1Hammer(sym));
                    if (this.liqActive) tasks.push(this.processLiqHunter(sym));
                    if (this.pivotActive) tasks.push(this.processPivotBreakout(sym));
                    return Promise.all(tasks);
                }));
                
                await new Promise(r => setTimeout(r, this.BOT_CFG.BATCH_DELAY));
            }

            // Complete Scans
            if (this.botActive) {
                if (d.statusText) d.statusText.textContent = timeStr;
                if (d.pulse) { d.pulse.classList.add('idle'); d.pulse.style.background = 'var(--t3)'; }
            }
            if (this.liqActive) {
                if (dl.statusText) dl.statusText.textContent = timeStr;
                if (dl.pulse) { dl.pulse.classList.add('idle'); dl.pulse.style.background = 'var(--t3)'; }
            }
            if (this.pivotActive) {
                if (dp.statusText) dp.statusText.textContent = timeStr;
                if (dp.pulse) { dp.pulse.classList.add('idle'); dp.pulse.style.background = 'var(--t3)'; }
            }

            this.startBotCountdowns();
        } catch (e) {
            console.error('runBotScans error:', e);
        }
    }

    startBotCountdowns() {
        if (this.botCountdownId) clearInterval(this.botCountdownId);
        let sec = this.BOT_CFG.INTERVAL;
        
        this.botCountdownId = setInterval(() => {
            sec--;
            const d = botView.getBotDOM();
            const dl = botView.getLiqDOM();
            const dp = botView.getPivotDOM();
            
            if (this.botActive && d.countdown) d.countdown.textContent = `(${sec}s)`;
            if (this.liqActive && dl.countdown) dl.countdown.textContent = `(${sec}s)`;
            if (this.pivotActive && dp.countdown) dp.countdown.textContent = `(${sec}s)`;
            
            if (sec <= 0) {
                clearInterval(this.botCountdownId);
                this.runBotScans().catch(console.error);
            }
        }, 1000);
    }
}

export const botController = new BotController();
