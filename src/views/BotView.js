import { eventBus } from '../core/EventBus.js';

export class BotView {
    constructor() {
        this.maxCards = 50;
    }

    makeDraggable(panelElement, headerSelector = '.bp-header') {
        if (!panelElement) return;
        const header = panelElement.querySelector(headerSelector);
        if (!header) return;

        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        header.style.cursor = 'grab';

        const onMouseDown = (e) => {
            isDragging = true;
            header.style.cursor = 'grabbing';
            startX = e.clientX;
            startY = e.clientY;
            
            const rect = panelElement.getBoundingClientRect();
            initialLeft = rect.left;
            initialTop = rect.top;

            // Bring to front
            document.querySelectorAll('.bot-panel').forEach(p => p.style.zIndex = '350');
            panelElement.style.zIndex = '351';
        };

        const onMouseMove = (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            
            // Apply new position
            panelElement.style.left = `${initialLeft + dx}px`;
            panelElement.style.top = `${initialTop + dy}px`;
            panelElement.style.right = 'auto'; // clear right if any
            panelElement.style.bottom = 'auto';
            panelElement.style.transform = 'none'; // reset any CSS transform
        };

        const onMouseUp = () => {
            if (isDragging) {
                isDragging = false;
                header.style.cursor = 'grab';
            }
        };

        header.addEventListener('mousedown', onMouseDown);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    init() {
        const d = this.getBotDOM();
        const dl = this.getLiqDOM();
        const dp = this.getPivotDOM();
        const dd = this.getDojiDOM();
        const dv = this.getDivDOM();
        const hp = this.getHammerProDOM();
        const vl = this.getVolDOM();

        this.makeDraggable(d.panel);
        this.makeDraggable(dl.panel);
        this.makeDraggable(dp.panel);
        this.makeDraggable(dd.panel);
        this.makeDraggable(dv.panel);
        this.makeDraggable(hp.panel);
        this.makeDraggable(vl.panel);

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

        // Doji Hunter Panel Toggles
        const dd = this.getDojiDOM();
        dd.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('doji:panel-toggle');
        });
        dd.closeBtn?.addEventListener('click', () => {
            eventBus.emit('doji:panel-close');
        });
        dd.clearBtn?.addEventListener('click', () => {
            eventBus.emit('doji:clear');
        });
        dd.autoScan?.addEventListener('change', (e) => {
            eventBus.emit('doji:autoscan-change', e.target.checked);
        });

        // Div1G Hunter Panel Toggles
        const dv = this.getDivDOM();
        dv.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('div:panel-toggle');
        });
        dv.closeBtn?.addEventListener('click', () => {
            eventBus.emit('div:panel-close');
        });
        dv.clearBtn?.addEventListener('click', () => {
            eventBus.emit('div:clear');
        });
        dv.startBtn?.addEventListener('click', () => {
            eventBus.emit('div:start-scan');
        });

        // Hammer Pro Panel Toggles
        const hp = this.getHammerProDOM();
        hp.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('hammerpro:panel-toggle');
        });
        hp.closeBtn?.addEventListener('click', () => {
            eventBus.emit('hammerpro:panel-close');
        });
        hp.clearBtn?.addEventListener('click', () => {
            eventBus.emit('hammerpro:clear');
        });
        hp.startBtn?.addEventListener('click', () => {
            eventBus.emit('hammerpro:start-scan');
        });

        // Volume Tracker Panel Toggles
        const vl = this.getVolDOM();
        vl.toggleBtn?.addEventListener('click', () => {
            eventBus.emit('vol:panel-toggle');
        });
        vl.closeBtn?.addEventListener('click', () => {
            eventBus.emit('vol:panel-close');
        });
        vl.clearBtn?.addEventListener('click', () => {
            eventBus.emit('vol:clear');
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

    getDojiDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('dojiToggleBtn'),
            panel      : $('dojiPanel'),
            closeBtn   : $('closeDojiBtn'),
            clearBtn   : $('dojiClearBtn'),
            autoScan   : $('dojiAutoScan'),
            countdown  : $('dojiCountdown'),
            statusText : $('dojiStatusText'),
            feed       : $('dojiFeedContainer'),
            empty      : $('dojiEmptyState'),
            badge      : $('dojiBadge'),
            pulse      : $('dojiPulse')
        };
    }

    getDivDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('divToggleBtn'),
            panel      : $('divPanel'),
            closeBtn   : $('closeDivBtn'),
            clearBtn   : $('divClearBtn'),
            startBtn   : $('divStartBtn'),
            statusText : $('divStatusText'),
            feed       : $('divFeedContainer'),
            empty      : $('divEmptyState'),
            badge      : $('divBadge'),
            pulse      : $('divPulse')
        };
    }

    getHammerProDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('hammerProToggleBtn'),
            panel      : $('hammerProPanel'),
            closeBtn   : $('closeHammerProBtn'),
            clearBtn   : $('hammerProClearBtn'),
            startBtn   : $('hammerProStartBtn'),
            statusText : $('hammerProStatusText'),
            feed       : $('hammerProFeed'),
            empty      : $('hammerProEmptyState'),
            badge      : $('hammerProBadge'),
            pulse      : $('hammerProPulse')
        };
    }

    getVolDOM() {
        const $ = id => document.getElementById(id);
        return {
            toggleBtn  : $('volToggleBtn'),
            panel      : $('volPanel'),
            closeBtn   : $('closeVolBtn'),
            clearBtn   : $('volClearBtn'),
            feed       : $('volFeed'),
            empty      : $('volEmptyState'),
            badge      : $('volBadge'),
            pulse      : $('volPulse')
        };
    }

    getExclamations(val, isRsi, isBullish) {
        if (val === null || val === undefined) return '';
        let exclamations = '';
        
        if (isBullish) {
            if (isRsi) {
                if (val <= 10) exclamations = '❗❗';
                else if (val < 30) exclamations = '❗';
            } else {
                if (val >= 0 && val <= 5) exclamations = '❗❗';
                else if (val > 5 && val <= 20) exclamations = '❗';
            }
        } else {
            // Bearish
            if (isRsi) {
                if (val >= 80) exclamations = '❗';
            } else {
                if (val >= 90) exclamations = '❗';
            }
        }
        
        if (exclamations) return ` <span style="color:var(--red);font-weight:900">${exclamations}</span>`;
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
        } else if (type === 'doji') {
            const d = this.getDojiDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        } else if (type === 'div') {
            const d = this.getDivDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        } else if (type === 'hammerpro') {
            const d = this.getHammerProDOM();
            if (!d.badge) return;
            if (count > 0) {
                d.badge.textContent = count;
                d.badge.style.display = 'inline-flex';
            } else d.badge.style.display = 'none';
        } else if (type === 'vol') {
            const d = this.getVolDOM();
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
        
        const rsi1mStr = `1m.${data.rsi1m?.toFixed(0)}${this.getExclamations(data.rsi1m, true, isLong)}`;
        const rsi5mStr = `5m.${data.rsi5m?.toFixed(0)}${this.getExclamations(data.rsi5m, true, isLong)}`;
        const rsi1hStr = `1h.${data.rsi1h?.toFixed(0)}${this.getExclamations(data.rsi1h, true, isLong)}`;
        
        const srsi1mStr = `1m.${data.srsi1m?.toFixed(0)}${this.getExclamations(data.srsi1m, false, isLong)}`;
        const srsi5mStr = `5m.${data.srsi5m?.toFixed(0)}${this.getExclamations(data.srsi5m, false, isLong)}`;
        const srsi1hStr = `1h.${data.srsi1h?.toFixed(0)}${this.getExclamations(data.srsi1h, false, isLong)}`;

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

    renderDojiCard(data) {
        const d = this.getDojiDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const isLong = data.signal === 'STRONG_BUY' || data.signal === 'CONTINUE_LONG';
        const card = document.createElement('div');
        card.className = `tg-card ${isLong ? 'is-long' : 'is-short'}`;

        const tvUrl = `tradingview://chart?symbol=BINANCE:${data.symbol}.P`;
        const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;

        card.innerHTML = `
            <div class="tg-title" style="color:var(--yellow); font-weight:700;">
                🕯️ Doji Hunter
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: var(--yellow); font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    ${isLong ? '🟢' : '🔴'} #${data.symbol}
                </span>
                <span style="background:${isLong ? 'var(--green)' : 'var(--red)'}; color:#fff; padding:1px 5px; border-radius:4px; font-size:9px; font-weight:bold; margin-left:6px;">${data.signal}</span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">Trend Yönü:</span> 
                    <span style="font-weight:bold;">${data._debug.trend}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Doji Tipi:</span> 
                    <span>${data._debug.dojiType}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Hacim Durumu:</span> 
                    <span>${data._debug.volumeStatus}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Giriş Fiyatı:</span> 
                    <span style="font-weight:bold;">${this.fmtPrice(data.entry_price)}</span>
                </div>
                <div class="tg-data-row" style="color:var(--red)">
                    <span class="tg-lbl">Stop Loss:</span> 
                    <span style="font-weight:bold;">${this.fmtPrice(data.stop_loss)}</span>
                </div>
                <div class="tg-data-row" style="color:var(--green)">
                    <span class="tg-lbl">Take Profit:</span> 
                    <span style="font-weight:bold;">${this.fmtPrice(data.take_profit)}</span>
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
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', ${isLong})">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }

    renderDivCard(data) {
        const d = this.getDivDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const isBullish = data.direction === 'BULLISH';
        const card = document.createElement('div');
        card.className = `tg-card ${isBullish ? 'is-long' : 'is-short'}`;

        const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;
        
        const rsi1hStr = `1h.${data.rsi1h?.toFixed(0)}${this.getExclamations(data.rsi1h, true, isBullish)}`;
        const rsi4hStr = `4h.${data.rsi4h?.toFixed(0)}${this.getExclamations(data.rsi4h, true, isBullish)}`;
        const rsi1dStr = `1d.${data.rsi1d?.toFixed(0)}${this.getExclamations(data.rsi1d, true, isBullish)}`;
        
        const srsi1hStr = `1h.${data.srsi1h?.toFixed(0)}${this.getExclamations(data.srsi1h, false, isBullish)}`;
        const srsi4hStr = `4h.${data.srsi4h?.toFixed(0)}${this.getExclamations(data.srsi4h, false, isBullish)}`;
        const srsi1dStr = `1d.${data.srsi1d?.toFixed(0)}${this.getExclamations(data.srsi1d, false, isBullish)}`;

        const titleText = isBullish ? 'Gizli Boğa Uyumsuzluğu ⭐' : 'Gizli Ayı Uyumsuzluğu ⭐';
        const titleColor = isBullish ? 'var(--green)' : 'var(--red)';
        
        const viewCount = Math.floor(Math.random() * 30) + 15;

        card.innerHTML = `
            <div class="tg-title" style="color: ${titleColor}; font-weight: 700;">
                ${titleText}
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: #00a8ff; font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    ${isBullish ? '🟢' : '🔴'} #${data.symbol}
                </span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">Oluşum Aralığı:</span> 
                    <span style="font-weight:bold; color:var(--t2);">${data.dateRange}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Current Price:</span> 
                    <span>${this.fmtPrice(data.currPrice)}</span>
                </div>
            </div>
            <div class="tg-multi-row">
                <span class="tg-lbl">RSI:</span> ${rsi1hStr} <span class="sep">|</span> ${rsi4hStr} <span class="sep">|</span> ${rsi1dStr}
            </div>
            <div class="tg-multi-row" style="margin-top:4px; margin-bottom: 6px;">
                <span class="tg-lbl">SRSI:</span> ${srsi1hStr} <span class="sep">|</span> ${srsi4hStr} <span class="sep">|</span> ${srsi1dStr}
            </div>
            <div class="tg-links" style="display: flex; gap: 6px; align-items: center; border-bottom: 1px solid var(--bdr); padding-bottom: 8px; margin-bottom: 8px;">
                <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
                <span class="sep" style="color: var(--t3);">|</span>
                <span class="tg-link" style="cursor:pointer;" onclick="window.openChartModal('${data.symbol}')">Grafik Göster</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--t3);">
                <div class="tg-time" style="margin-left: 0; display: flex; align-items: center; gap: 4px;">
                    <span>👁</span>
                    <span>${viewCount}</span>
                    <span style="margin-left: 6px;">${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
                </div>
            </div>
            <div class="tg-action-row" style="border-top: none; padding-top: 0; margin-top: 6px;">
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', ${isBullish})">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }

    renderHammerProCard(data) {
        const d = this.getHammerProDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const isBullish = data.direction === 'BULLISH';
        const card = document.createElement('div');
        card.className = `tg-card ${isBullish ? 'is-long' : 'is-short'}`;

        const bnUrl = `https://www.binance.com/en/futures/${data.symbol}`;
        
        const titleText = isBullish ? '🔨 Hammer Pro (Yükseliş)' : '🔨 Hammer Pro (Düşüş)';
        const titleColor = isBullish ? 'var(--green)' : 'var(--red)';
        
        const viewCount = Math.floor(Math.random() * 30) + 15;
        
        let fuelText = isBullish 
            ? 'Short işleme girenler yakıt oluyor 🚀' 
            : 'Long pozisyona girenler yakıt oluyor 🔻';

        let volumeHtml = '';
        if (data.volIncreasePct) {
            const boostPrefix = data.volIncreasePct > 0 ? '+' : '';
            const stars = this.getBoostStars(data.volIncreasePct);
            volumeHtml = `
                <div class="tg-data-row">
                    <span class="tg-lbl">Hacim Patlaması:</span> 
                    <span style="font-weight:bold;color:var(--cyan)">${boostPrefix}${data.volIncreasePct.toFixed(0)}%</span>
                    <span class="tg-stars" style="margin-left: 4px;">${stars}</span>
                </div>
            `;
        }

        let lsHtml = '';
        if (data.lsRatio !== undefined && data.shortPct !== undefined) {
            const lsColor = isBullish ? 'var(--red)' : 'var(--green)';
            lsHtml = `
                <div class="tg-data-row" style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed var(--bdr);">
                    <span class="tg-lbl" style="color: ${lsColor}; font-weight: bold;">Yakıt Durumu:</span> 
                    <span style="font-weight:bold; color: var(--t1);">%${data.shortPct.toFixed(2)} ${isBullish ? 'S' : 'L'}</span>
                </div>
                <div style="font-size: 11px; color: var(--t3); font-style: italic; margin-top: 2px;">
                    ${fuelText}
                </div>
            `;
        }

        card.innerHTML = `
            <div class="tg-title" style="color: ${titleColor}; font-weight: 700;">
                ${titleText}
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: #00a8ff; font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    ${isBullish ? '🟢' : '🔴'} #${data.symbol}
                </span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">Oluşum Aralığı:</span> 
                    <span style="font-weight:bold; color:var(--t2);">${data.dateRange}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">Current Price:</span> 
                    <span>${this.fmtPrice(data.currPrice)}</span>
                </div>
                ${volumeHtml}
                ${lsHtml}
            </div>
            <div class="tg-links" style="display: flex; gap: 6px; align-items: center; border-bottom: 1px solid var(--bdr); padding-bottom: 8px; margin-bottom: 8px;">
                <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
                <span class="sep" style="color: var(--t3);">|</span>
                <span class="tg-link" style="cursor:pointer;" onclick="window.openChartModal('${data.symbol}')">Grafik Göster</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--t3);">
                <div class="tg-time" style="margin-left: 0; display: flex; align-items: center; gap: 4px;">
                    <span>👁</span>
                    <span>${viewCount}</span>
                    <span style="margin-left: 6px;">${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
                </div>
            </div>
            <div class="tg-action-row" style="border-top: none; padding-top: 0; margin-top: 6px;">
                <button class="tg-action-btn" onclick="window.autofillTradeForm('${data.symbol}', ${isBullish})">
                    📝 Deftere Aktar
                </button>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }

    renderVolCard(data) {
        const d = this.getVolDOM();
        if (!d.feed) return;
        if (d.empty) d.empty.style.display = 'none';

        const card = document.createElement('div');
        card.className = 'tg-card';
        card.style.borderColor = 'var(--cyan)';
        
        const bnUrl = `https://www.binance.com/tr/futures/${data.symbol}`;
        const viewCount = Math.floor(Math.random() * 30) + 15;

        let starsHtml = '';
        if (data.vol15mBoost > 3) starsHtml += '15m⭐ ';
        if (data.vol1hBoost > 3) starsHtml += '1s⭐ ';
        if (data.vol4hBoost > 3) starsHtml += '4s⭐ ';

        card.innerHTML = `
            <div class="tg-title" style="color: var(--cyan); font-weight: 700;">
                🌊 ${data.symbol} Hacim Squeeze
            </div>
            <div class="tg-coin-row" style="margin-bottom: 6px;">
                <span class="tg-coin-name" style="font-size: 15px; color: #00a8ff; font-weight: 700; cursor: pointer; text-decoration: underline;" onclick="window.openChartModal('${data.symbol}')">
                    #${data.symbol}
                </span>
            </div>
            <div class="tg-data" style="margin-bottom: 6px;">
                <div class="tg-data-row">
                    <span class="tg-lbl">15m Hacim Artışı:</span> 
                    <span style="font-weight:bold; color:${data.vol15mBoost >= 3 ? 'var(--green)' : 'var(--t2)'};">%${data.vol15mBoost.toFixed(1)}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">1s Hacim Artışı:</span> 
                    <span style="font-weight:bold; color:${data.vol1hBoost >= 3 ? 'var(--green)' : 'var(--t2)'};">%${data.vol1hBoost.toFixed(1)}</span>
                </div>
                <div class="tg-data-row">
                    <span class="tg-lbl">4s Hacim Artışı:</span> 
                    <span style="font-weight:bold; color:${data.vol4hBoost >= 3 ? 'var(--green)' : 'var(--t2)'};">%${data.vol4hBoost.toFixed(1)}</span>
                </div>
                ${starsHtml ? `<div style="margin-top:4px;font-size:12px;color:var(--yellow);">${starsHtml}</div>` : ''}
            </div>
            <div class="tg-links" style="display: flex; gap: 6px; align-items: center; border-bottom: 1px solid var(--bdr); padding-bottom: 8px; margin-bottom: 8px;">
                <a href="${bnUrl}" class="tg-link" target="_blank">Binance</a>
                <span class="sep" style="color: var(--t3);">|</span>
                <span class="tg-link" style="cursor:pointer;" onclick="window.openChartModal('${data.symbol}')">Grafik Göster</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--t3);">
                <div class="tg-time" style="margin-left: 0; display: flex; align-items: center; gap: 4px;">
                    <span>👁</span>
                    <span>${viewCount}</span>
                    <span style="margin-left: 6px;">${new Date().toLocaleTimeString('tr-TR', {hour:'2-digit',minute:'2-digit'})}</span>
                </div>
            </div>
        `;

        d.feed.insertBefore(card, d.feed.children[1]);
        const cards = d.feed.querySelectorAll('.tg-card');
        if (cards.length > this.maxCards) cards[cards.length - 1].remove();
    }
}

export const botView = new BotView();
