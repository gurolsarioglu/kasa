export function calcRSI(closes, period = 14) {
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

export function calcSMA(dataArray, period = 14) {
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

export function calcSRSI(rsiArray, period = 14, smoothK = 3) {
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

export function calcEMA(prices, period = 200) {
    if (prices.length < period) return null;
    const k = 2 / (period + 1);
    let sum = 0;
    for (let i = 0; i < period; i++) {
        sum += prices[i];
    }
    let ema = sum / period;
    for (let i = period; i < prices.length; i++) {
        ema = prices[i] * k + ema * (1 - k);
    }
    return ema;
}

/**
 * RSI ve Fiyat arasındaki uyumsuzluğu (Divergence) kontrol eder.
 */
export function checkDivergence(rsiArr, highs, lows, currIdx, direction) {
    const start = Math.max(2, currIdx - 35);
    const end = currIdx - 4;
    let prevSwing = null;

    if (direction === 'LONG') {
        for (let i = end; i >= start; i--) {
            if (lows[i] < lows[i-1] && lows[i] < lows[i-2] && lows[i] < lows[i+1] && lows[i] < lows[i+2]) {
                prevSwing = { index: i, price: lows[i], rsi: rsiArr[i] };
                break;
            }
        }
        if (!prevSwing) return { hasDiv: false };

        const priceCurr = lows[currIdx - 1];
        const rsiCurr = rsiArr[currIdx - 1];

        const hasDiv = priceCurr < prevSwing.price && rsiCurr > prevSwing.rsi;
        return { hasDiv, prevSwing };
    } else {
        for (let i = end; i >= start; i--) {
            if (highs[i] > highs[i-1] && highs[i] > highs[i-2] && highs[i] > highs[i+1] && highs[i] > highs[i+2]) {
                prevSwing = { index: i, price: highs[i], rsi: rsiArr[i] };
                break;
            }
        }
        if (!prevSwing) return { hasDiv: false };

        const priceCurr = highs[currIdx - 1];
        const rsiCurr = rsiArr[currIdx - 1];

        const hasDiv = priceCurr > prevSwing.price && rsiCurr < prevSwing.rsi;
        return { hasDiv, prevSwing };
    }
}

/**
 * Günlük Pivot seviyelerine göre 4 Saatlik grafiklerde sahte kırılımları (Sweep & Deviation) denetler.
 */
export function checkPivotBreakout(klines4h, klines1d) {
    if (klines4h.length < 2 || klines1d.length < 2) return { hasSignal: false };

    // 1D Verilerinden Klasik Pivotları Hesapla (Bir önceki günün mumu)
    const prevDay = klines1d[klines1d.length - 2]; // Dünkü mum
    const dayHigh  = parseFloat(prevDay[2]);
    const dayLow   = parseFloat(prevDay[3]);
    const dayClose = parseFloat(prevDay[4]);

    const P = (dayHigh + dayLow + dayClose) / 3;
    const R1 = (2 * P) - dayLow;
    const R2 = P + (dayHigh - dayLow);
    const R3 = R1 + (dayHigh - dayLow);
    const R4 = R2 + (dayHigh - dayLow);

    // 4H Mumları (Son iki mum)
    const currIdx = klines4h.length - 1;
    const prevIdx = currIdx - 1;

    const curr4h = klines4h[currIdx];
    const prev4h = klines4h[prevIdx];

    const prev4hHigh = parseFloat(prev4h[2]);
    const prev4hClose = parseFloat(prev4h[4]);
    
    const curr4hClose = parseFloat(curr4h[4]);
    const curr4hOpen = parseFloat(curr4h[1]);

    // R3 veya R4 seviyesinde Sahte Kırılım Kontrolü (Sweep & Deviation)
    let brokenLevelName = null;
    let brokenLevelValue = 0;

    if (prev4hHigh > R4 && prev4hClose > R4 && curr4hClose < R4) {
        brokenLevelName = 'R4';
        brokenLevelValue = R4;
    } else if (prev4hHigh > R3 && prev4hClose > R3 && curr4hClose < R3) {
        brokenLevelName = 'R3';
        brokenLevelValue = R3;
    }

    if (brokenLevelName) {
        const isRedCandle = curr4hClose < curr4hOpen; // Güncel mum kırmızı olmalı
        if (isRedCandle) {
            // Düşüş potansiyeli hedefi (Yükseliş boyunun yarısı kadar geri çekilme - Fib 0.5 tahmini)
            const targetPnl = ((curr4hClose - (curr4hClose * 0.95)) / curr4hClose) * 100; // Örnek tahmini kar aralığı %5
            return {
                hasSignal: true,
                levelName: brokenLevelName,
                levelValue: brokenLevelValue,
                currPrice: curr4hClose,
                prevPrice: prev4hClose,
                prevHigh: prev4hHigh,
                pivotPoints: { P, R1, R2, R3, R4 },
                targetPnl
            };
        }
    }

    return { hasSignal: false };
}

/**
 * 1 Günlük (1D) grafiklerde Gizli Ayı ve Boğa Uyumsuzluklarını (Hidden Divergence) denetler.
 */
export function checkHiddenDivergence1D(rsiArr, highs, lows, currIdx) {
    const start = Math.max(2, currIdx - 45); // Son 45 gün
    const end = currIdx - 3; 

    // Olası güncel tepe (Bearish için)
    let recentHigh = -Infinity;
    let recentHighIdx = -1;
    for (let i = currIdx - 2; i <= currIdx; i++) {
        if (highs[i] > recentHigh) {
            recentHigh = highs[i];
            recentHighIdx = i;
        }
    }

    // Olası güncel dip (Bullish için)
    let recentLow = Infinity;
    let recentLowIdx = -1;
    for (let i = currIdx - 2; i <= currIdx; i++) {
        if (lows[i] < recentLow) {
            recentLow = lows[i];
            recentLowIdx = i;
        }
    }

    // Bullish Hidden Divergence (Price HL, RSI LL)
    let prevSwingLow = null;
    for (let i = end; i >= start; i--) {
        if (lows[i] < lows[i-1] && lows[i] < lows[i-2] && lows[i] < lows[i+1] && lows[i] < lows[i+2]) {
            prevSwingLow = { index: i, price: lows[i], rsi: rsiArr[i] };
            break;
        }
    }

    let isBullish = false;
    if (prevSwingLow && recentLowIdx > prevSwingLow.index) {
        let currRsi = rsiArr[recentLowIdx];
        if (recentLow >= prevSwingLow.price && currRsi < prevSwingLow.rsi) {
            isBullish = true;
        }
    }

    // Bearish Hidden Divergence (Price LH, RSI HH)
    let prevSwingHigh = null;
    for (let i = end; i >= start; i--) {
        if (highs[i] > highs[i-1] && highs[i] > highs[i-2] && highs[i] > highs[i+1] && highs[i] > highs[i+2]) {
            prevSwingHigh = { index: i, price: highs[i], rsi: rsiArr[i] };
            break;
        }
    }

    let isBearish = false;
    if (prevSwingHigh && recentHighIdx > prevSwingHigh.index) {
        let currRsi = rsiArr[recentHighIdx];
        if (recentHigh <= prevSwingHigh.price && currRsi > prevSwingHigh.rsi) {
            isBearish = true;
        }
    }

    if (isBullish && isBearish) {
        if (recentLowIdx > recentHighIdx) return { hasSignal: true, direction: 'BULLISH', startIndex: prevSwingLow.index, endIndex: recentLowIdx };
        else return { hasSignal: true, direction: 'BEARISH', startIndex: prevSwingHigh.index, endIndex: recentHighIdx };
    }

    if (isBullish) return { hasSignal: true, direction: 'BULLISH', startIndex: prevSwingLow.index, endIndex: recentLowIdx };
    if (isBearish) return { hasSignal: true, direction: 'BEARISH', startIndex: prevSwingHigh.index, endIndex: recentHighIdx };
    
    return { hasSignal: false };
}
