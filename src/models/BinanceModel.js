export class BinanceModel {
    constructor() {
        this.baseUrl = 'https://fapi.binance.com';
    }

    async getFuturesSymbols() {
        try {
            const res = await fetch(`${this.baseUrl}/fapi/v1/exchangeInfo`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (!data || !Array.isArray(data.symbols)) throw new Error('Invalid exchangeInfo response');
            
            return data.symbols
                .filter(s => s.quoteAsset === 'USDT' && s.status === 'TRADING' && s.contractType === 'PERPETUAL')
                .map(s => s.symbol);
        } catch (e) {
            console.warn('[BinanceModel] exchangeInfo fetch failed, using fallback symbols:', e);
            return [
                'BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'BNBUSDT', 'SUIUSDT', 'DOGEUSDT', 
                'AVAXUSDT', 'LINKUSDT', 'DOTUSDT', 'LTCUSDT', 'NEARUSDT', 'TRXUSDT', 'APTUSDT', 
                'OPUSDT', 'ARBUSDT', 'INJUSDT', 'TIAUSDT', 'ORDIUSDT', 'FTMUSDT', 'SEIUSDT', 'WLDUSDT', 
                'RNDRUSDT', 'DYDXUSDT', 'PEPEUSDT', 'SHIBUSDT', 'BONKUSDT', '1000SATSUSDT'
            ];
        }
    }

    async fetchKlines(symbol, interval, limit = 60) {
        const res = await fetch(`${this.baseUrl}/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
        if (!res.ok) throw new Error('API Error');
        return await res.json();
    }

    async fetchAllPremiumIndexes() {
        try {
            const res = await fetch(`${this.baseUrl}/fapi/v1/premiumIndex`);
            const data = await res.json();
            const premiumIndexes = {};
            data.forEach(d => {
                premiumIndexes[d.symbol] = parseFloat(d.lastFundingRate);
            });
            return premiumIndexes;
        } catch (e) {
            console.warn('Premium Index API Error:', e);
            return {};
        }
    }

    async getOpenInterest(symbol) {
        try {
            const res = await fetch(`${this.baseUrl}/fapi/v1/openInterest?symbol=${symbol}`);
            const data = await res.json();
            return parseFloat(data.openInterest);
        } catch (e) {
            return null;
        }
    }

    async fetchGlobalLongShortRatio(symbol, period = '1d') {
        try {
            const res = await fetch(`${this.baseUrl}/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=${period}&limit=1`);
            const data = await res.json();
            if (data && data.length > 0) {
                return data[0]; // { longAccount, shortAccount, longShortRatio }
            }
            return null;
        } catch (e) {
            return null;
        }
    }

    async fetchTopTraderPositionRatio(symbol, period = '1d') {
        try {
            const res = await fetch(`${this.baseUrl}/futures/data/topLongShortPositionRatio?symbol=${symbol}&period=${period}&limit=1`);
            const data = await res.json();
            if (data && data.length > 0) {
                return data[0]; // { longAccount, shortAccount, longShortRatio }
            }
            return null;
        } catch (e) {
            return null;
        }
    }
}

export const binanceModel = new BinanceModel();
