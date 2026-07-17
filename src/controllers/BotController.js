import { eventBus } from '../core/EventBus.js';
import { binanceModel } from '../models/BinanceModel.js';
import { botView } from '../views/BotView.js';
import { calcRSI, calcSMA, calcSRSI, calcEMA, checkDivergence, checkPivotBreakout, checkHiddenDivergence1D } from '../models/SignalModel.js';
import { VolumeWeightedDojiStrategy } from '../models/VolumeWeightedDojiStrategy.js';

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

        this.dojiActive = true;
        this.dojiCountdownId = null;
        this.dojiSeenSignals = new Set();
        this.unreadDojiCount = 0;
        this.dojiStrategy = new VolumeWeightedDojiStrategy({
            dojiThreshold: 0.10,
            highVolMultiplier: 5.0,
            lowVolMultiplier: 0.8,
            rrRatio: 2.0,
            trendPeriod: 14,
            volPeriod: 20
        });

        this.divSeenSignals = new Set();
        this.unreadDivCount = 0;

        this.hammerProSeenSignals = new Set();
        this.unreadHammerProCount = 0;

        this.volSeenSignals = new Set();
        this.unreadVolCount = 0;

        this.globalPremiumIndex = {};

        // Filters - default true
        this.filterTrend = true;
        this.filterVolume = true;
        this.filterZone = true;
        this.filterDiv = true;
        this.filterDivEma = true;
    }

    init() {
        botView.init();
        this.loadFilters();
        this.bindEvents();

        // Start initial scans
        if (this.botActive || this.liqActive || this.pivotActive || this.dojiActive) {
            this.runBotScans().catch(console.error);
        }
    }

    loadFilters() {
        try {
            this.filterTrend = localStorage.getItem('m1_filter_trend') !== 'false';
            this.filterVolume = localStorage.getItem('m1_filter_volume') !== 'false';
            this.filterZone = localStorage.getItem('m1_filter_zone') !== 'false';
            this.filterDiv = localStorage.getItem('m1_filter_divergence') !== 'false';
            this.filterDivEma = localStorage.getItem('div_filter_ema') !== 'false';
        } catch (e) {}

        // Update UI checkboxes
        const fTrend = document.getElementById('filterTrend');
        const fVol = document.getElementById('filterVol');
        const fZone = document.getElementById('filterZone');
        const fDiv = document.getElementById('filterDiv');
        const fDivEma = document.getElementById('divFilterEma');

        if (fTrend) fTrend.checked = this.filterTrend;
        if (fVol) fVol.checked = this.filterVolume;
        if (fZone) fZone.checked = this.filterZone;
        if (fDiv) fDiv.checked = this.filterDiv;
        if (fDivEma) fDivEma.checked = this.filterDivEma;
    }

    bindEvents() {
        // M1 Hammer triggers
        eventBus.on('bot:panel-toggle', () => {
            const d = botView.getBotDOM();
            if (d.panel) {
                d.panel.hidden = !d.panel.hidden;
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
            const dl = botView.getLiqDOM();
            if (dl.panel) {
                dl.panel.hidden = !dl.panel.hidden;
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
            const dp = botView.getPivotDOM();
            if (dp.panel) {
                dp.panel.hidden = !dp.panel.hidden;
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

        // Doji Hunter triggers
        eventBus.on('doji:panel-toggle', () => {
            const dd = botView.getDojiDOM();
            if (dd.panel) {
                dd.panel.hidden = !dd.panel.hidden;
                if (!dd.panel.hidden) {
                    this.unreadDojiCount = 0;
                    botView.updateBadge('doji', 0);
                }
            }
        });

        eventBus.on('doji:panel-close', () => {
            const dd = botView.getDojiDOM();
            if (dd.panel) dd.panel.hidden = true;
        });

        eventBus.on('doji:clear', () => {
            const dd = botView.getDojiDOM();
            if (dd.feed) dd.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (dd.empty) dd.empty.style.display = 'flex';
            this.dojiSeenSignals.clear();
        });

        eventBus.on('doji:autoscan-change', (checked) => {
            this.dojiActive = checked;
            const dd = botView.getDojiDOM();
            if (!this.dojiActive) {
                if (dd.countdown) dd.countdown.textContent = '';
                if (dd.statusText) dd.statusText.textContent = 'Duraklatıldı';
                if (dd.pulse) dd.pulse.classList.add('idle');
            } else {
                if (this.dojiCountdownId === null) this.startBotCountdowns();
            }
        });

        // 1G Div Hunter triggers
        eventBus.on('div:panel-toggle', () => {
            const dv = botView.getDivDOM();
            if (dv.panel) {
                dv.panel.hidden = !dv.panel.hidden;
                if (!dv.panel.hidden) {
                    this.unreadDivCount = 0;
                    botView.updateBadge('div', 0);
                }
            }
        });

        eventBus.on('div:panel-close', () => {
            const dv = botView.getDivDOM();
            if (dv.panel) dv.panel.hidden = true;
        });

        eventBus.on('div:clear', () => {
            const dv = botView.getDivDOM();
            if (dv.feed) dv.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (dv.empty) dv.empty.style.display = 'flex';
            this.divSeenSignals.clear();
        });

        eventBus.on('div:start-scan', () => {
            this.runDivScan().catch(console.error);
        });

        const fDivEma = document.getElementById('divFilterEma');
        fDivEma?.addEventListener('change', (e) => {
            this.filterDivEma = e.target.checked;
            localStorage.setItem('div_filter_ema', this.filterDivEma);
        });

        // Hammer Pro triggers
        eventBus.on('hammerpro:panel-toggle', () => {
            const hp = botView.getHammerProDOM();
            if (hp.panel) {
                hp.panel.hidden = !hp.panel.hidden;
                if (!hp.panel.hidden) {
                    this.unreadHammerProCount = 0;
                    botView.updateBadge('hammerpro', 0);
                }
            }
        });

        eventBus.on('hammerpro:panel-close', () => {
            const hp = botView.getHammerProDOM();
            if (hp.panel) hp.panel.hidden = true;
        });

        eventBus.on('hammerpro:clear', () => {
            const hp = botView.getHammerProDOM();
            if (hp.feed) hp.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (hp.empty) hp.empty.style.display = 'flex';
            this.hammerProSeenSignals.clear();
        });

        eventBus.on('hammerpro:start-scan', () => {
            this.runHammerProScan().catch(console.error);
        });

        // Volume Tracker triggers
        eventBus.on('vol:panel-toggle', () => {
            const vl = botView.getVolDOM();
            if (vl.panel) {
                vl.panel.hidden = !vl.panel.hidden;
                if (!vl.panel.hidden) {
                    this.unreadVolCount = 0;
                    botView.updateBadge('vol', 0);
                }
            }
        });

        eventBus.on('vol:panel-close', () => {
            const vl = botView.getVolDOM();
            if (vl.panel) vl.panel.hidden = true;
        });

        eventBus.on('vol:clear', () => {
            const vl = botView.getVolDOM();
            if (vl.feed) vl.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (vl.empty) vl.empty.style.display = 'flex';
            this.volSeenSignals.clear();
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

    async processDojiHunter(sym) {
        try {
            const klines1h = await binanceModel.fetchKlines(sym, '1h', 50);
            const result = this.dojiStrategy.analyze(sym, klines1h);

            if (result.signal !== 'NEUTRAL') {
                const signalId = `DOJI_${sym}_${result.timestamp}_${result.signal}`;
                if (this.dojiSeenSignals.has(signalId)) return;
                this.dojiSeenSignals.add(signalId);
                if (this.dojiSeenSignals.size > 1000) this.dojiSeenSignals.clear();

                if (dd.panel && dd.panel.hidden) {
                    this.unreadDojiCount++;
                    botView.updateBadge('doji', this.unreadDojiCount);
                }

                botView.renderDojiCard(result);
            }
        } catch (e) {
            // Sessizce geçebiliriz
        }
    }

    async processDivHunter(sym) {
        try {
            // Fetch 1d klines (need at least 250 for EMA 200 calculation)
            const klines1d = await binanceModel.fetchKlines(sym, '1d', 250);
            if (klines1d.length < 50) return;

            const highs1d = klines1d.map(k => parseFloat(k[2]));
            const lows1d  = klines1d.map(k => parseFloat(k[3]));
            const closes1d = klines1d.map(k => parseFloat(k[4]));

            const rsi1d = calcRSI(closes1d, 14);
            const currIdx1d = closes1d.length - 1;
            const currentPrice = closes1d[currIdx1d];

            const divRes = checkHiddenDivergence1D(rsi1d, highs1d, lows1d, currIdx1d);

            if (divRes.hasSignal) {
                // EMA 200 Trend Filter Check
                if (this.filterDivEma && klines1d.length >= 200) {
                    const ema200 = calcEMA(closes1d, 200);
                    if (ema200 !== null) {
                        if (divRes.direction === 'BULLISH' && currentPrice < ema200) return; // Boğa uyumsuzluğu için fiyat EMA200'ün üstünde olmalı
                        if (divRes.direction === 'BEARISH' && currentPrice > ema200) return; // Ayı uyumsuzluğu için fiyat EMA200'ün altında olmalı
                    }
                }
                const signalId = `DIV1G_${sym}_${klines1d[currIdx1d][0]}_${divRes.direction}`;
                if (this.divSeenSignals.has(signalId)) return;
                this.divSeenSignals.add(signalId);
                if (this.divSeenSignals.size > 500) this.divSeenSignals.clear();

                // Fetch 1h and 4h data for the card info
                const [klines1h, klines4h] = await Promise.all([
                    binanceModel.fetchKlines(sym, '1h', 50),
                    binanceModel.fetchKlines(sym, '4h', 50)
                ]);

                const closes1h = klines1h.map(k => parseFloat(k[4]));
                const closes4h = klines4h.map(k => parseFloat(k[4]));

                const rsi1h = calcRSI(closes1h, 14);
                const rsi4h = calcRSI(closes4h, 14);

                const srsi1h = calcSRSI(rsi1h, 14, 3);
                const srsi4h = calcSRSI(rsi4h, 14, 3);
                const srsi1d = calcSRSI(rsi1d, 14, 3);

                if (dv.panel && dv.panel.hidden) {
                    this.unreadDivCount++;
                    botView.updateBadge('div', this.unreadDivCount);
                }

                // Format the dates (e.g. "11 Tem", "15 Tem")
                const formatDate = (ts) => {
                    const d = new Date(ts);
                    const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
                    return `${d.getDate()} ${months[d.getMonth()]}`;
                };
                const startDateStr = formatDate(klines1d[divRes.startIndex][0]);
                const endDateStr = formatDate(klines1d[divRes.endIndex][0]);
                const dateRangeStr = `${startDateStr} - ${endDateStr}`;

                botView.renderDivCard({
                    symbol: sym,
                    direction: divRes.direction,
                    currPrice: closes1d[currIdx1d],
                    rsi1h: rsi1h[rsi1h.length - 1],
                    rsi4h: rsi4h[rsi4h.length - 1],
                    rsi1d: rsi1d[rsi1d.length - 1],
                    srsi1h: srsi1h[srsi1h.length - 1],
                    srsi4h: srsi4h[srsi4h.length - 1],
                    srsi1d: srsi1d[srsi1d.length - 1],
                    dateRange: dateRangeStr
                });
            }
        } catch (e) {
            console.error('Div Hunter error for ' + sym, e);
        }
    }

    async processHammerPro(sym) {
        try {
            // Fetch 4H klines for Regular Divergence check
            const klines4h = await binanceModel.fetchKlines(sym, '4h', 100);
            if (klines4h.length < 50) return;

            const highs = klines4h.map(k => parseFloat(k[2]));
            const lows = klines4h.map(k => parseFloat(k[3]));
            const closes = klines4h.map(k => parseFloat(k[4]));
            const vols = klines4h.map(k => parseFloat(k[5]));
            
            const rsi = calcRSI(closes, 14);
            const currIdx = closes.length - 1;

            let direction = null;
            const divBullish = checkDivergence(rsi, highs, lows, currIdx, 'LONG'); // Price Lower Low, RSI Higher Low
            const divBearish = checkDivergence(rsi, highs, lows, currIdx, 'SHORT'); // Price Higher High, RSI Lower High

            if (divBullish.hasDiv) direction = 'BULLISH';
            else if (divBearish.hasDiv) direction = 'BEARISH';

            if (direction) {
                const signalId = `HAMMERPRO_${sym}_${klines4h[currIdx][0]}_${direction}`;
                if (this.hammerProSeenSignals.has(signalId)) return;
                this.hammerProSeenSignals.add(signalId);
                if (this.hammerProSeenSignals.size > 500) this.hammerProSeenSignals.clear();

                // Fetch Global Long/Short Ratio
                const lsRatioObj = await binanceModel.fetchGlobalLongShortRatio(sym, '4h');
                const lsRatio = lsRatioObj ? lsRatioObj.longShortRatio : 1;
                const shortPct = lsRatioObj ? lsRatioObj.shortAccount * 100 : 0;

                // Check Volume Boost on 4H
                const currVol = vols[currIdx];
                const prevVol = vols[currIdx - 1];
                const volIncreasePct = prevVol > 0 ? ((currVol - prevVol) / prevVol) * 100 : 0;

                // Format Date Range
                const formatDate = (ts) => {
                    const d = new Date(ts);
                    const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
                    return `${d.getDate()} ${months[d.getMonth()]}`;
                };

                let startIndex = direction === 'BULLISH' ? divBullish.prevSwing.index : divBearish.prevSwing.index;
                const dateRangeStr = `${formatDate(klines4h[startIndex][0])} - ${formatDate(klines4h[currIdx][0])}`;

                if (hp.panel && hp.panel.hidden) {
                    this.unreadHammerProCount++;
                    botView.updateBadge('hammerpro', this.unreadHammerProCount);
                }

                botView.renderHammerProCard({
                    symbol: sym,
                    direction,
                    currPrice: closes[currIdx],
                    volIncreasePct,
                    lsRatio,
                    shortPct,
                    dateRange: dateRangeStr
                });
            }
        } catch (e) {
            console.error('Hammer Pro error for ' + sym, e);
        }
    }

    async runVolScan() {
        try {
            const symbols = Array.from(this.hammerProSeenSignals).map(id => id.split('_')[1]);
            const uniqueSymbols = [...new Set(symbols)];
            
            if (uniqueSymbols.length === 0) return;

            const vl = botView.getVolDOM();
            if (vl.pulse) { vl.pulse.classList.remove('idle'); vl.pulse.style.background = 'var(--cyan)'; }

            for (let i = 0; i < uniqueSymbols.length; i += this.BOT_CFG.BATCH_SIZE) {
                const batch = uniqueSymbols.slice(i, i + this.BOT_CFG.BATCH_SIZE);
                await Promise.all(batch.map(sym => this.processVolTracker(sym)));
                await new Promise(r => setTimeout(r, this.BOT_CFG.BATCH_DELAY));
            }

            if (vl.pulse) { vl.pulse.classList.add('idle'); vl.pulse.style.background = 'var(--t3)'; }
        } catch (e) {
            console.error('runVolScan error:', e);
        }
    }

    async processVolTracker(sym) {
        try {
            const k15m = await binanceModel.fetchKlines(sym, '15m', 2);
            const k1h = await binanceModel.fetchKlines(sym, '1h', 2);
            const k4h = await binanceModel.fetchKlines(sym, '4h', 2);

            if (!k15m || k15m.length < 2 || !k1h || k1h.length < 2 || !k4h || k4h.length < 2) return;

            const calcBoost = (k) => {
                const prev = parseFloat(k[0][5]);
                const curr = parseFloat(k[1][5]);
                return prev > 0 ? ((curr - prev) / prev) * 100 : 0;
            };

            const vol15mBoost = calcBoost(k15m);
            const vol1hBoost = calcBoost(k1h);
            const vol4hBoost = calcBoost(k4h);

            if (vol15mBoost >= 3 || vol1hBoost >= 3 || vol4hBoost >= 3) {
                const signalId = `VOL_${sym}_${k15m[1][0]}`;
                if (this.volSeenSignals.has(signalId)) return;
                this.volSeenSignals.add(signalId);
                if (this.volSeenSignals.size > 500) this.volSeenSignals.clear();

                const vl = botView.getVolDOM();
                if (vl.panel && vl.panel.hidden) {
                    this.unreadVolCount++;
                    botView.updateBadge('vol', this.unreadVolCount);
                }

                botView.renderVolCard({
                    symbol: sym,
                    vol15mBoost,
                    vol1hBoost,
                    vol4hBoost
                });
            }
        } catch (e) {
            console.error('Volume Tracker error for ' + sym, e);
        }
    }

    async runDivScan() {
        try {
            if (dv.statusText) dv.statusText.textContent = 'Tarama başlatılıyor...';
            const symbols = await binanceModel.getFuturesSymbols();
            
            if (dv.statusText) dv.statusText.textContent = `${symbols.length} coin taranıyor...`;
            if (dv.pulse) { dv.pulse.classList.remove('idle'); dv.pulse.style.background = 'var(--red)'; }

            // Clean feed before scan
            if (dv.feed) dv.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (dv.empty) dv.empty.style.display = 'flex';
            this.divSeenSignals.clear();

            // Run in larger batches since 1D data is fewer points, but we still respect limits
            for (let i = 0; i < symbols.length; i += this.BOT_CFG.BATCH_SIZE) {
                const batch = symbols.slice(i, i + this.BOT_CFG.BATCH_SIZE);
                await Promise.all(batch.map(sym => this.processDivHunter(sym)));
                
                // Update progress
                if (dv.statusText) dv.statusText.textContent = `${i + batch.length} / ${symbols.length} taranıyor...`;
                await new Promise(r => setTimeout(r, this.BOT_CFG.BATCH_DELAY));
            }

            if (dv.statusText) dv.statusText.textContent = `Tamamlandı (${new Date().toLocaleTimeString('tr-TR')})`;
            if (dv.pulse) { dv.pulse.classList.add('idle'); dv.pulse.style.background = 'var(--t3)'; }
        } catch (e) {
            console.error('runDivScan error:', e);
            if (dv.statusText) dv.statusText.textContent = 'Hata oluştu!';
            if (dv.pulse) { dv.pulse.classList.add('idle'); dv.pulse.style.background = 'var(--t3)'; }
        }
    }

    async runHammerProScan() {
        try {
            if (hp.statusText) hp.statusText.textContent = 'Tarama başlatılıyor...';
            const symbols = await binanceModel.getFuturesSymbols();
            
            if (hp.statusText) hp.statusText.textContent = `${symbols.length} coin taranıyor...`;
            if (hp.pulse) { hp.pulse.classList.remove('idle'); hp.pulse.style.background = 'var(--green)'; }

            // Clean feed before scan
            if (hp.feed) hp.feed.querySelectorAll('.tg-card').forEach(c => c.remove());
            if (hp.empty) hp.empty.style.display = 'flex';
            this.hammerProSeenSignals.clear();

            for (let i = 0; i < symbols.length; i += this.BOT_CFG.BATCH_SIZE) {
                const batch = symbols.slice(i, i + this.BOT_CFG.BATCH_SIZE);
                await Promise.all(batch.map(sym => this.processHammerPro(sym)));
                
                // Update progress
                if (hp.statusText) hp.statusText.textContent = `${i + batch.length} / ${symbols.length} taranıyor...`;
                await new Promise(r => setTimeout(r, this.BOT_CFG.BATCH_DELAY));
            }

            if (hp.statusText) hp.statusText.textContent = `Tamamlandı (${new Date().toLocaleTimeString('tr-TR')})`;
            if (hp.pulse) { hp.pulse.classList.add('idle'); hp.pulse.style.background = 'var(--t3)'; }
        } catch (e) {
            console.error('runHammerProScan error:', e);
            if (hp.statusText) hp.statusText.textContent = 'Hata oluştu!';
            if (hp.pulse) { hp.pulse.classList.add('idle'); hp.pulse.style.background = 'var(--t3)'; }
        }
    }

    async runBotScans() {
        try {
            // Fetch Funding Rates
            this.globalPremiumIndex = await binanceModel.fetchAllPremiumIndexes();
            const symbols = await binanceModel.getFuturesSymbols();
            
            // Set Scanning Status
            const timeStr = `Son tarama: ${new Date().toLocaleTimeString('tr-TR')}`;
            
            if (this.botActive) {
                if (d.statusText) d.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (d.pulse) { d.pulse.classList.remove('idle'); d.pulse.style.background = 'var(--green)'; }
            }
            if (this.liqActive) {
                if (dl.statusText) dl.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (dl.pulse) { dl.pulse.classList.remove('idle'); dl.pulse.style.background = 'var(--cyan)'; }
            }
            if (this.pivotActive) {
                if (dp.statusText) dp.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (dp.pulse) { dp.pulse.classList.remove('idle'); dp.pulse.style.background = 'var(--purple)'; }
            }
            if (this.dojiActive) {
                if (dd.statusText) dd.statusText.textContent = `${symbols.length} coin taranıyor...`;
                if (dd.pulse) { dd.pulse.classList.remove('idle'); dd.pulse.style.background = 'var(--yellow)'; }
            }

            // Run scans in batches
            for (let i = 0; i < symbols.length; i += this.BOT_CFG.BATCH_SIZE) {
                if (!this.botActive && !this.liqActive && !this.pivotActive && !this.dojiActive) break;
                const batch = symbols.slice(i, i + this.BOT_CFG.BATCH_SIZE);
                
                await Promise.all(batch.map(sym => {
                    const tasks = [];
                    if (this.botActive) tasks.push(this.processM1Hammer(sym));
                    if (this.liqActive) tasks.push(this.processLiqHunter(sym));
                    if (this.pivotActive) tasks.push(this.processPivotBreakout(sym));
                    if (this.dojiActive) tasks.push(this.processDojiHunter(sym));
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
            if (this.dojiActive) {
                if (dd.statusText) dd.statusText.textContent = timeStr;
                if (dd.pulse) { dd.pulse.classList.add('idle'); dd.pulse.style.background = 'var(--t3)'; }
            }

            // Run Volume Scan for Hammer Pro coins
            this.runVolScan().catch(console.error);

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
            if (this.botActive && d.countdown) d.countdown.textContent = `(${sec}s)`;
            if (this.liqActive && dl.countdown) dl.countdown.textContent = `(${sec}s)`;
            if (this.pivotActive && dp.countdown) dp.countdown.textContent = `(${sec}s)`;
            if (this.dojiActive && dd.countdown) dd.countdown.textContent = `(${sec}s)`;
            
            if (sec <= 0) {
                clearInterval(this.botCountdownId);
                this.runBotScans().catch(console.error);
            }
        }, 1000);
    }
}

export const botController = new BotController();
