import { eventBus } from '../core/EventBus.js';

export class BotView {
    constructor() {
        this.maxCards = 50;
    }

    init() {
        const d = this.getBotDOM();
        const dl = this.getLiqDOM();

        // M1 Hammer Panel Toggles
        d.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('bot:panel-toggle');
        });
        d.closeBtn?.addEventListener('click', () => {
            eventBus.emit('bot:panel-close');
        });
        d.clearBtn?.addEventListener('click', () => {
            eventBus.emit('bot:clear');
        });
        d.autoScan?.addEventListener('change', (e) => {
            eventBus.emit('bot:autoscan-change', e.target.checked);
        });

        // M1 Hammer Filter UI Changes
        const fTrend = document.getElementById('filterTrend');
        const fVol = document.getElementById('filterVol');
        const fZone = document.getElementById('filterZone');
        const fDiv = document.getElementById('filterDiv');

        fTrend?.addEventListener('change', (e) => {
            eventBus.emit('bot:filter-change', { type: 'trend', value: e.target.checked });
        });
        fVol?.addEventListener('change', (e) => {
            eventBus.emit('bot:filter-change', { type: 'volume', value: e.target.checked });
        });
        fZone?.addEventListener('change', (e) => {
            eventBus.emit('bot:filter-change', { type: 'zone', value: e.target.checked });
        });
        fDiv?.addEventListener('change', (e) => {
            eventBus.emit('bot:filter-change', { type: 'divergence', value: e.target.checked });
        });

        // Liquidity Hunter Panel Toggles
        dl.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('liq:panel-toggle');
        });
        dl.closeBtn?.addEventListener('click', () => {
            eventBus.emit('liq:panel-close');
        });
        dl.clearBtn?.addEventListener('click', () => {
            eventBus.emit('liq:clear');
        });
        dl.autoScan?.addEventListener('change', (e) => {
            eventBus.emit('liq:autoscan-change', e.target.checked);
        });

        // Pivot Hunter Panel Toggles
        const dp = this.getPivotDOM();
        dp.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('pivot:panel-toggle');
        });
        dp.closeBtn?.addEventListener('click', () => {
            eventBus.emit('pivot:panel-close');
        });
        dp.clearBtn?.addEventListener('click', () => {
            eventBus.emit('pivot:clear');
        });
        dp.autoScan?.addEventListener('change', (e) => {
            eventBus.emit('pivot:autoscan-change', e.target.checked);
        });
    }

    getBotDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('botToggleBtn'),
            panel      : $('botPanel'),
            closeBtn   : $('closeBotBtn'),
            clearBtn   : $('botClearBtn'),
            autoScan   : $('botAutoScan'),
            countdown  : $('botCountdown'),
            statusText : $('botStatusText'),
            feed       : $('botFeedContainer'),
            empty      : $('botEmptyState'),
            badge      : $('botBadge'),
            pulse      : $('botPulse')
        };
    }

    getLiqDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('liqToggleBtn'),
            panel      : $('liqPanel'),
            closeBtn   : $('closeLiqBtn'),
            clearBtn   : $('liqClearBtn'),
            autoScan   : $('liqAutoScan'),
            countdown  : $('liqCountdown'),
            statusText : $('liqStatusText'),
            feed       : $('liqFeedContainer'),
            empty      : $('liqEmptyState'),
            badge      : $('liqBadge'),
            pulse      : $('liqPulse')
        };
    }

    getPivotDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('pivotToggleBtn'),
            panel      : $('pivotPanel'),
            closeBtn   : $('closePivotBtn'),
            clearBtn   : $('pivotClearBtn'),
            autoScan   : $('pivotAutoScan'),
            countdown  : $('pivotCountdown'),
            statusText : $('pivotStatusText'),
            feed       : $('pivotFeedContainer'),
            empty      : $('pivotEmptyState'),
            badge      : $('pivotBadge'),
            pulse      : $('pivotPulse')
        };
    }

    getExclamations(val, isRsi) {
        if (val === null || val === undefined) return '';
        let extreme = false;
        if (isRsi) {
            if (val <= 30 || val >= 70) extreme = true;
        } else { // SRSI
            if (val <= 20 || val >= 80) extreme = true;
        }
        if (extreme) return ` <span style="color:var(--red);font-weight:900">❗</span>`;
        return '';
    }

    getBoostStars(pct) {
        const abs = Math.abs(pct);
        if (abs >= 8) return '⭐⭐⭐⭐';
        if (abs >= 5) return '⭐⭐⭐';
        if (abs >= 3) return '⭐⭐';
        if (abs >= 2) return '⭐';
        return '';
    }

    fmt(val, decimals = 2) {
        if (val === null || val === undefined) return '—';
        if (val >= 1000000) return (val / 1000000).toFixed(decimals) + 'M';
        if (val >= 1000) return (val / 1000).toFixed(decimals) + 'K';
        return val.toFixed(decimals);
    }

    fmtPrice(p) {
        if (p >= 10000) return p.toFixed(1);
        if (p >= 1000)  return p.toFixed(2);
        if (p >= 1)     return p.toFixed(4);
        if (p >= 0.01)  return p.toFixed(5);
        return p.toFixed(6);
    }

    updateBadge(type, count) {
        if (type === 'bot') {
            const d = this.getBotDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        } else if (type === 'liq') {
            const d = this.getLiqDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        } else if (type === 'pivot') {
            const d = this.getPivotDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        }
    }

    renderBotCard(data) {
        const d = this.getBotDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const isLong = data.direction === 'LONG';
        const card = document.createElement('div');
        card.className = `tg-card ${isLong ? 'is-long' : 'is-short'}`;

        const tvUrl = `tradingview://chart?symbol=BINANCE:${data.symbol}.P`;
        const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;
        
        // Bybit links
        const bbUrl = `https://www.bybit.com/trade/usdt/${data.symbol}`;
        const bbtvUrl = `https://www.tradingview.com/chart/?symbol=BYBIT:${data.symbol}.P`;
        
        const rsi1mStr = `1m.${data.rsi1m?.toFixed(0)}${this.getExclamations(data.rsi1m, true)}`;
        const rsi5mStr = `5m.${data.rsi5m?.toFixed(0)}${this.getExclamations(data.rsi5m, true)}`;
        const rsi1hStr = `1h.${data.rsi1h?.toFixed(0)}${this.getExclamations(data.rsi1h, true)}`;
        
        const srsi1mStr = `1m.${data.srsi1m?.toFixed(0)}${this.getExclamations(data.srsi1m, false)}`;
        const srsi5mStr = `5m.${data.srsi5m?.toFixed(0)}${this.getExclamations(data.srsi5m, false)}`;
        const srsi1hStr = `1h.${data.srsi1h?.toFixed(0)}${this.getExclamations(data.srsi1h, false)}`;

        const boostPrefix = data.boostVal > 0 ? '+' : '';
        const stars = this.getBoostStars(data.boostVal);

        let frHtml = '';
        if (data.fundingRate !== undefined && data.fundingRate !== null) {
            const frPct = data.fundingRate * 100;
            if (frPct <= -0.1 || frPct >= 0.1) {
                frHtml = `<div class="tg-data-row" style="margin-top:4px"><span class="tg-lbl">FR:</span> <span>${frPct.toFixed(4)} ⚠️</span></div>`;
            }
        }

        const divBadge = data.hasDiv ? `<span style="background:var(--purple);color:#fff;padding:1px 5px;border-radius:4px;font-size:9px;font-weight:bold;margin-left:6px;vertical-align:middle;display:inline-block">⚡ UYUMSUZLUK</span>` : '';
        
        let fibHtml = '';
        if (data.targetPrice) {
            fibHtml = `
                <div class="tg-data-row" style="color:var(--green)">
                    <span class="tg-lbl">Hedef Fiyat (0.618):</span> 
                    <span style="font-weight:bold">${this.fmtPrice(data.targetPrice)} ${data.dollarSign || ''}</span>
                </div>
                <div class="tg-data-row" style="color:var(--green)">
                    <span class="tg-lbl">Potansiyel Kar:</span> 
                    <span style="font-weight:bold">%${data.targetPnl.toFixed(2)}</span>
                </div>
            `;
        }

        const viewCount = Math.floor(Math.random() * 30) + 15;

        card.innerHTML = `
            <div class="tg-title" style="color: #9c27b0; font-weight: 700; display: flex; align-items: center;">
                <span>M1 Hammer</span>${divBadge}
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: #00a8ff; font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    ${isLong ? '🟢' : '🔴'} #${data.symbol}
                </span>
                <span class="tg-stars">${stars}</span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">Boost Value:</span> 
                    <span>${boostPrefix}${data.boostVal.toFixed(2)}%</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Current Price:</span> 
                    <span>${this.fmtPrice(data.currPrice)}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Previous Price:</span> 
                    <span>${this.fmtPrice(data.prevPrice)}</span>
                </div>
                ${fibHtml}
            </div>
            <div class="tg-multi-row">
                <span class="tg-lbl">RSI:</span> ${rsi1mStr} <span class="sep">|</span> ${rsi5mStr} <span class="sep">|</span> ${rsi1hStr}
            </div>
            <div class="tg-multi-row" style="margin-top:4px; margin-bottom: 6px;">
                <span class="tg-lbl">SRSI:</span> ${srsi1mStr} <span class="sep">|</span> ${srsi5mStr} <span class="sep">|</span> ${srsi1hStr}
            </div>
            ${frHtml}
            <div class="tg-links" style="display: flex; flex-direction: column; gap: 4px; border-bottom: 1px solid var(--bdr); padding-bottom: 8px; margin-bottom: 8px;">
                <div style="display: flex; gap: 6px; align-items: center;">
                    <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
                    <span class="sep" style="color: var(--t3);">|</span>
                    <a href="${tvUrl}" class="tg-link">TradingView</a>
                </div>
                <div style="display: flex; gap: 6px; align-items: center;">
                    <a href="${bbUrl}" class="tg-link" target="_blank">Bybit</a>
                    <span class="sep" style="color: var(--t3);">|</span>
                    <a href="${bbtvUrl}" class="tg-link" target="_blank">TradingView</a>
                </div>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--t3);">
                <div class="tg-time" style="margin-left: 0; display: flex; align-items: center; gap: 4px;">
                    <span>👁</span>
                    <span>${viewCount}</span>
                    <span style="margin-left: 6px;">${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
                </div>
            </div>
            <div class="tg-action-row" style="border-top: none; padding-top: 0; margin-top: 6px;">
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', ${isLong})">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }

    renderLiqCard(data) {
        const d = this.getLiqDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const card = document.createElement('div');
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

        const symbolNoUsdt = data.symbol.replace('USDT','');
        const oiVal = data.oi ? `${this.fmt(data.oi)} ${symbolNoUsdt}` : '—';

        card.innerHTML = `
            <div class="tg-title ${isLong ? 'is-long' : 'is-short'}" style="color:var(--cyan)">
                🐋 Liquidity Hunter
            </div>
            <div class="tg-coin-row">
                <div class="tg-coin-dot ${isLong ? 'green' : 'red'}"></div>
                <span class="tg-coin-name" style="font-size:16px; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">#${data.symbol}</span>
                <span class="tg-stars" style="color:var(--cyan);font-weight:700;">${isLong ? '🟢 ALIM YÖNLÜ' : '🔴 SATIŞ YÖNLÜ'}</span>
            </div>
            <div class="tg-data">
                <div class="tg-data-row">
                    <span class="tg-lbl">Hacim Patlaması:</span> 
                    <span style="font-weight:bold;color:var(--cyan)">${boostPrefix}${data.volIncreasePct.toFixed(0)}%</span>
                    <span style="color:var(--t3);font-size:11px;">(${this.fmt(data.currVol)} ${symbolNoUsdt})</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Para Girişi:</span> 
                    <span style="font-weight:bold;color:var(--green)">$${this.fmt(data.usdtInflow)} USDT</span>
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
            <div class="tg-action-row">
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', ${isLong})">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

    }

    renderPivotCard(data) {
        const d = this.getPivotDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const card = document.createElement('div');
        card.className = 'tg-card is-short is-pivot-signal'; // Pivot sahte kırılımları düşüş yönlü (Short) sinyal üretir

        const tvUrl = `tradingview://chart?symbol=BINANCE:${data.symbol}.P`;
        const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;

        const fmt = (num) => num >= 1 ? num.toFixed(4) : num.toFixed(6);

        card.innerHTML = `
            <div class="tg-title" style="color:var(--purple); font-weight:700;">
                🎯 Pivot Hunter (4H)
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: var(--purple); font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    🔴 #${data.symbol} (SHORT)
                </span>
                <span style="background:var(--red); color:#fff; padding:1px 5px; border-radius:4px; font-size:9px; font-weight:bold; margin-left:6px;">SAHTE KIRILIM</span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">Süpürülen Direnç:</span> 
                    <span style="font-weight:bold; color:var(--red);">${data.levelName} (${fmt(data.levelValue)})</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Önceki 4H Zirve:</span> 
                    <span>${fmt(data.prevHigh)}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Anlık Fiyat:</span> 
                    <span style="font-weight:bold;">${fmt(data.currPrice)}</span>
                </div>
                <div class="tg-data-row" style="color:var(--green)">
                    <span class="tg-lbl">Hedef Düzeltme Düşüşü:</span> 
                    <span style="font-weight:bold;">~%5.00</span>
                </div>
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
            <div class="tg-action-row">
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', false)">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }
}

export const botView = new BotView();
