import { eventBus } from '../core/EventBus.js';

export class DashboardView {
    constructor() {
        this.TR_MONTHS = [
            'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
            'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'
        ];
    }

    init() {
        // Event Listeners for Filters
        document.getElementById('filterTodayBtn')?.addEventListener('click', () => {
            eventBus.emit('filter:mode', { mode: 'today' });
        });
        document.getElementById('filterAllBtn')?.addEventListener('click', () => {
            eventBus.emit('filter:mode', { mode: 'all' });
        });

        // Event listener for delete all
        document.getElementById('eraseAllBtn')?.addEventListener('click', () => {
            eventBus.emit('trade:clear-all');
        });

        // Form P&L Preview listeners
        const tradePnlInput = document.getElementById('tradePnl');
        if (tradePnlInput) {
            tradePnlInput.addEventListener('input', () => this.updatePnlPreview());
        }
    }

    setDbStatus(isIdb) {
        const el = document.getElementById('dbStatus');
        if (!el) return;
        if (isIdb) {
            el.textContent = '💾 IndexedDB';
            el.className   = 'db-status db-idb';
            el.title       = 'Veriler IndexedDB\'de saklanıyor (kalıcı)';
        } else {
            el.textContent = '💾 LocalStorage';
            el.className   = 'db-status db-ls';
            el.title       = 'Veriler localStorage\'da saklanıyor';
        }
    }

    fmtUSD(a) {
        const s = a < 0 ? '-' : '';
        return `${s}$${Math.abs(a).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    fmtPct(p) {
        return `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;
    }

    fmtDT(str) {
        return new Date(str).toLocaleString('tr-TR', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    }

    fmtDayLabel(dKey) {
        const [y, m, d] = dKey.split('-');
        return `${d} ${this.TR_MONTHS[parseInt(m, 10) - 1]} ${y}`;
    }

    updateOverview(stats, tradesCount, kasaInitial) {
        const bal = document.getElementById('kasaBalance');
        if (bal) {
            bal.textContent = this.fmtUSD(stats.currentKasa);
            bal.className   = 'kc-value' + (stats.totalPnl > 0 ? ' pos' : stats.totalPnl < 0 ? ' neg' : '');
        }

        const kit = document.getElementById('kasaInitialText');
        if (kit) kit.textContent = this.fmtUSD(kasaInitial);

        const dp = document.getElementById('dayPnlDisplay');
        if (dp) {
            dp.textContent = this.fmtUSD(stats.dayPnl);
            dp.className   = 'kc-value' + (stats.dayPnl > 0 ? ' pos' : stats.dayPnl < 0 ? ' neg' : '');
        }
        const dpc = document.getElementById('dayPctDisplay');
        if (dpc) {
            dpc.textContent = this.fmtPct(stats.dayPct);
            dpc.className   = 'kc-sub' + (stats.dayPct > 0 ? ' pos' : stats.dayPct < 0 ? ' neg' : '');
        }

        const tp = document.getElementById('totalPctDisplay');
        if (tp) {
            tp.textContent = this.fmtPct(stats.totalPct);
            tp.className   = 'kc-value' + (stats.totalPct > 0 ? ' pos' : stats.totalPct < 0 ? ' neg' : '');
        }
        const tpn = document.getElementById('totalPnlDisplay');
        if (tpn) tpn.textContent = this.fmtUSD(stats.totalPnl);

        const wr = document.getElementById('winRateDisplay');
        if (wr) wr.textContent = `%${stats.winRate.toFixed(1)}`;
        const tc = document.getElementById('tradeCountDisplay');
        if (tc) tc.textContent = `${tradesCount} işlem (${stats.winsCount}K / ${stats.lossesCount}Z)`;

        const rp = document.getElementById('reportPanel');
        if (rp && !rp.hidden) this.updateReport(stats);
    }

    updateReport(stats) {
        const now = new Date();
        const dateEl = document.getElementById('rpDate');
        if (dateEl) dateEl.textContent = now.toLocaleDateString('tr-TR', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        });

        const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setText('rpTotal',   stats.todayCount);
        setText('rpWins',    stats.dayWins);
        setText('rpLosses',  stats.dayLosses);
        setText('rpWinRate', `%${stats.dayWinRate.toFixed(1)}`);

        const rw = document.getElementById('rpWinRate');
        if (rw) rw.className = 'rp-val rp-highlight' + (stats.dayWinRate >= 60 ? ' rp-green' : stats.dayWinRate < 40 ? ' rp-red' : '');

        const dp = document.getElementById('rpDayPnl');
        if (dp) { dp.textContent = this.fmtUSD(stats.dayPnl); dp.className = 'rp-val' + (stats.dayPnl > 0 ? ' rp-green' : stats.dayPnl < 0 ? ' rp-red' : ''); }
        const dpc = document.getElementById('rpDayPct');
        if (dpc) { dpc.textContent = this.fmtPct(stats.dayPct); dpc.className = 'rp-val' + (stats.dayPct > 0 ? ' rp-green' : stats.dayPct < 0 ? ' rp-red' : ''); }
        const tp = document.getElementById('rpTotalPnl');
        if (tp) { tp.textContent = this.fmtUSD(stats.totalPnl); tp.className = 'rp-val' + (stats.totalPnl > 0 ? ' rp-green' : stats.totalPnl < 0 ? ' rp-red' : ''); }
        const tpc = document.getElementById('rpTotalPct');
        if (tpc) { tpc.textContent = this.fmtPct(stats.totalPct); tpc.className = 'rp-val' + (stats.totalPct > 0 ? ' rp-green' : stats.totalPct < 0 ? ' rp-red' : ''); }
    }

    renderCalendar(year, month, dayStats, selectedDKey, todayKey) {
        const grid  = document.getElementById('calGrid');
        const label = document.getElementById('calMonthLbl');
        if (!grid || !label) return;

        label.textContent = `${this.TR_MONTHS[month]} ${year}`;

        // Monday-first offset
        const firstDow = new Date(year, month, 1).getDay();
        const offset   = firstDow === 0 ? 6 : firstDow - 1;
        const lastDay  = new Date(year, month + 1, 0).getDate();

        grid.innerHTML = '';

        // Leading empty cells
        for (let i = 0; i < offset; i++) {
            const d = document.createElement('div');
            d.className = 'cal-cell cal-pad';
            grid.appendChild(d);
        }

        // Day cells
        for (let day = 1; day <= lastDay; day++) {
            const dKey  = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
            const stats = dayStats[dKey];
            const isT   = dKey === todayKey;
            const isSel = dKey === selectedDKey;

            const cell = document.createElement('div');
            cell.className = 'cal-cell'
                + (stats ?  (stats.pnl >= 0 ? ' cal-profit' : ' cal-loss') : '')
                + (isT   ? ' cal-today'    : '')
                + (isSel ? ' cal-selected' : '');
            cell.dataset.key = dKey;

            let html = `<span class="cal-num">${day}</span>`;
            if (stats) {
                const sign = stats.pnl >= 0 ? '+' : '';
                const abs  = Math.abs(stats.pnl);
                const amt  = abs >= 1000
                    ? `${sign}${(stats.pnl / 1000).toFixed(1)}k`
                    : `${sign}${stats.pnl.toFixed(0)}`;
                html += `<span class="cal-pnl">${amt}</span>`;
                html += `<span class="cal-cnt">${stats.count}i</span>`;
            }
            cell.innerHTML = html;

            cell.addEventListener('click', () => {
                eventBus.emit('calendar:day-click', { key: dKey, stats });
            });
            grid.appendChild(cell);
        }
    }

    renderMonthSummary(monthPnl, count, winRate) {
        const mpEl = document.getElementById('calMonthPnl');
        if (mpEl) {
            mpEl.textContent = count === 0
                ? '—'
                : (monthPnl >= 0 ? '+' : '') + monthPnl.toFixed(2) + ' USDT';
            mpEl.className = 'cal-sum-val' + (monthPnl > 0 ? ' pos' : monthPnl < 0 ? ' neg' : '');
        }
        const mcEl = document.getElementById('calMonthCount');
        if (mcEl) mcEl.textContent = count;
        const mwEl = document.getElementById('calMonthWinRate');
        if (mwEl) mwEl.textContent = `${winRate.toFixed(1)}%`;
    }

    showDayDetail(dKey, stats) {
        const dd = document.getElementById('calDayDetail');
        if (!dd) return;
        document.getElementById('cddDate').textContent = this.fmtDayLabel(dKey);

        const pnlEl = document.getElementById('cddPnl');
        const cntEl = document.getElementById('cddCount');
        const kzEl  = document.getElementById('cddKZ');

        if (stats) {
            if (pnlEl) {
                pnlEl.textContent = (stats.pnl >= 0 ? '+' : '') + stats.pnl.toFixed(2) + ' USDT';
                pnlEl.className   = stats.pnl >= 0 ? 'pos' : 'neg';
            }
            if (cntEl) cntEl.textContent = stats.count + ' işlem';
            if (kzEl)  kzEl.textContent  = `${stats.wins}K / ${stats.losses}Z`;
        } else {
            if (pnlEl) {
                pnlEl.textContent  = '—';
                pnlEl.className    = '';
            }
            if (cntEl) cntEl.textContent = '0 işlem';
            if (kzEl)  kzEl.textContent   = '—';
        }
        dd.style.display = 'block';
    }

    hideDayDetail() {
        const dd = document.getElementById('calDayDetail');
        if (dd) dd.style.display = 'none';
    }

    showDayTag(label) {
        const tag = document.getElementById('filterDayTag');
        if (tag) { tag.textContent = `📅 ${label}`; tag.style.display = 'inline-flex'; }
    }

    hideDayTag() {
        const tag = document.getElementById('filterDayTag');
        if (tag) tag.style.display = 'none';
    }

    setFilterActiveButton(mode) {
        const filterTodayBtn = document.getElementById('filterTodayBtn');
        const filterAllBtn = document.getElementById('filterAllBtn');
        if (mode === 'today') {
            filterTodayBtn?.classList.add('active');
            filterAllBtn?.classList.remove('active');
        } else if (mode === 'all') {
            filterTodayBtn?.classList.remove('active');
            filterAllBtn?.classList.add('active');
        } else {
            filterTodayBtn?.classList.remove('active');
            filterAllBtn?.classList.remove('active');
        }
    }

    renderTradeList(displayTrades) {
        const list  = document.getElementById('tradeList');
        const empty = document.getElementById('tradeEmpty');
        if (!list) return;

        list.querySelectorAll('.trade-item').forEach(el => el.remove());

        if (displayTrades.length === 0) {
            if (empty) empty.style.display = 'flex';
            return;
        }
        if (empty) empty.style.display = 'none';

        displayTrades.forEach((trade, i) => {
            const item = document.createElement('div');
            item.className = `trade-item ${trade.pnl > 0 ? 'win' : 'loss'}`;
            item.style.animationDelay = `${i * 35}ms`;
            item.dataset.id = trade.id;

            const dirLabel = trade.direction === 'long' ? 'L' : 'S';
            const dirClass = trade.direction === 'long' ? 'long' : 'short';
            const pnlText  = (trade.pnl > 0 ? '+' : '') + trade.pnl.toFixed(2);

            item.innerHTML = `
                <div class="ti-stripe"></div>
                <div class="ti-body">
                    <div class="ti-top">
                        <span class="dir-tag ${dirClass}">${dirLabel}</span>
                        <span class="ti-coin">${trade.coin}</span>
                        <div class="ti-pnl">
                            <span class="ti-pnl-amount">${pnlText} USDT</span>
                            <span class="ti-pnl-pct">${this.fmtPct(trade.pnlPct)}</span>
                        </div>
                        <button class="ti-delete" data-id="${trade.id}" title="Sil">✕</button>
                    </div>
                    ${trade.description
                        ? `<div class="ti-desc">${trade.description}</div>`
                        : ''}
                    <div class="ti-footer">
                        <span class="ti-time">${this.fmtDT(trade.date)}</span>
                        <span class="ti-kasa">Kasa: ${this.fmtUSD(trade.kasaAfter)}</span>
                    </div>
                </div>
            `;

            item.querySelector('.ti-delete').addEventListener('click', e => {
                e.stopPropagation();
                eventBus.emit('trade:delete', trade.id);
            });
            list.appendChild(item);
        });
    }

    updatePnlPreview() {
        const el  = document.getElementById('pnlPreview');
        const inp = document.getElementById('tradePnl');
        if (!el || !inp) return;

        const raw = parseFloat(inp.value);
        if (isNaN(raw) || raw === 0) {
            el.textContent = '—';
            el.className = 'val';
            return;
        }

        const isLong = document.getElementById('dirLong')?.classList.contains('active');
        const pnlSign = document.getElementById('pnlPlus')?.classList.contains('active') ? 1 : -1;
        const val = raw * pnlSign;

        el.textContent = this.fmtUSD(val);
        el.className = 'val ' + (val > 0 ? 'pos' : 'neg');
    }
}

export const dashboardView = new DashboardView();
