export class VolumeWeightedDojiStrategy {
    /**
     * @param {Object} params - Strategy parameters
     * @param {number} params.dojiThreshold - Max body to range ratio to be considered a doji
     * @param {number} params.highVolMultiplier - Multiplier for high volume detection
     * @param {number} params.lowVolMultiplier - Multiplier for low volume detection
     * @param {number} params.rrRatio - Risk/Reward ratio for TP calculation
     * @param {number} params.trendPeriod - Period for SMA-based trend detection
     * @param {number} params.volPeriod - Period for SMA-based volume detection
     */
    constructor(params = {}) {
        this.dojiThreshold = params.dojiThreshold || 0.10;
        this.highVolMultiplier = params.highVolMultiplier || 1.5;
        this.lowVolMultiplier = params.lowVolMultiplier || 0.8;
        this.rrRatio = params.rrRatio || 2.0;
        this.trendPeriod = params.trendPeriod || 14;
        this.volPeriod = params.volPeriod || 20;
    }

    /**
     * Simple trend detection using Close vs SMA(Close)
     */
    detectTrend(klines, currentIndex) {
        if (currentIndex < this.trendPeriod) return "NEUTRAL";
        
        let sum = 0;
        for (let i = currentIndex - this.trendPeriod; i < currentIndex; i++) {
            sum += klines[i].close;
        }
        const sma = sum / this.trendPeriod;
        
        // If current close is above the SMA of the period, we consider it an Uptrend.
        return klines[currentIndex].close > sma ? "UPTREND" : "DOWNTREND";
    }

    /**
     * Analyze a single coin's kline data and generate a signal if conditions are met.
     * @param {string} symbol - Coin symbol (e.g. BTCUSDT)
     * @param {Array} klines - Array of Binance format klines [time, open, high, low, close, volume, ...] or objects
     */
    analyze(symbol, klines) {
        const requiredDataLength = Math.max(this.volPeriod, this.trendPeriod) + 1;
        if (!klines || klines.length < requiredDataLength) {
            return { symbol, signal: "NEUTRAL" };
        }

        // Normalize klines format to objects
        let formattedKlines = klines;
        if (Array.isArray(klines[0])) {
            formattedKlines = klines.map(k => ({
                timestamp: k[0],
                open: parseFloat(k[1]),
                high: parseFloat(k[2]),
                low: parseFloat(k[3]),
                close: parseFloat(k[4]),
                volume: parseFloat(k[5])
            }));
        }

        // Analyze the most recently closed candle
        // Note: For real-time, the last candle might be incomplete. 
        // Typically, we check formattedKlines.length - 2 if real-time, but let's assume it's the last one for now.
        const currentIdx = formattedKlines.length - 1;
        const currentCandle = formattedKlines[currentIdx];
        
        const open = currentCandle.open;
        const close = currentCandle.close;
        const high = currentCandle.high;
        const low = currentCandle.low;
        const volume = currentCandle.volume;
        
        const range = high - low;
        const body = Math.abs(close - open);
        
        if (range === 0) return { symbol, signal: "NEUTRAL" };

        // 1. Doji Condition Check
        const isDoji = body <= (range * this.dojiThreshold);
        if (!isDoji) {
            return { symbol, signal: "NEUTRAL" };
        }

        // 2. Doji Types Determination
        const maxOC = Math.max(open, close);
        const minOC = Math.min(open, close);
        
        let dojiType = "STANDARD";
        if ((high - maxOC) <= (range * 0.10) && (minOC - low) >= (range * 0.60)) {
            dojiType = "DRAGONFLY";
        } else if ((minOC - low) <= (range * 0.10) && (high - maxOC) >= (range * 0.60)) {
            dojiType = "GRAVESTONE";
        }

        // 3. Volume Filter
        let volSum = 0;
        for (let i = currentIdx - this.volPeriod; i < currentIdx; i++) {
            volSum += formattedKlines[i].volume;
        }
        const volMA = volSum / this.volPeriod;
        
        let volumeStatus = "NORMAL";
        if (volume > volMA * this.highVolMultiplier) {
            volumeStatus = "HIGH_VOLUME";
        } else if (volume < volMA * this.lowVolMultiplier) {
            volumeStatus = "LOW_VOLUME";
        }

        // 4. Trend Filter
        const trend = this.detectTrend(formattedKlines, currentIdx);

        // 5. Signal Generation & Trade Parameters
        let signal = "NEUTRAL";
        let entryPrice = close;
        let stopLoss = 0;
        let takeProfit = 0;
        let risk = 0;

        if (trend === "DOWNTREND") {
            // Sadece düşen trendin dibinde, 5x hacimle, uzun alt fitilli DRAGONFLY doji gelirse LONG
            if (volumeStatus === "HIGH_VOLUME" && dojiType === "DRAGONFLY") {
                signal = "STRONG_BUY";
                stopLoss = low * 0.998;
                risk = entryPrice - stopLoss;
                takeProfit = entryPrice + (risk * this.rrRatio);
            }
        } else if (trend === "UPTREND") {
            // Sadece yükselen trendin tepesinde, 5x hacimle, uzun üst fitilli GRAVESTONE doji gelirse SHORT
            if (volumeStatus === "HIGH_VOLUME" && dojiType === "GRAVESTONE") {
                signal = "STRONG_SELL";
                stopLoss = high * 1.002;
                risk = stopLoss - entryPrice;
                takeProfit = entryPrice - (risk * this.rrRatio);
            }
        }

        if (signal === "NEUTRAL") {
            return { symbol, signal };
        }

        return {
            symbol,
            signal,
            entry_price: parseFloat(entryPrice.toFixed(5)),
            stop_loss: parseFloat(stopLoss.toFixed(5)),
            take_profit: parseFloat(takeProfit.toFixed(5)),
            ratio: this.rrRatio,
            timestamp: currentCandle.timestamp,
            // Additional debug info
            _debug: { trend, dojiType, volumeStatus, bodyToRange: body/range }
        };
    }
}
