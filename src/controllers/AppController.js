import { eventBus } from '../core/EventBus.js';
import { dbModel } from '../models/DatabaseModel.js';
import { dashboardView } from '../views/DashboardView.js';

export class AppController {
    constructor() {
        this.trades = [];
        this.kasaInitial = 1000;
        this.direction = 'long';
        this.pnlSign = 1;
        this.filterMode = 'today';
        this.selectedDKey = null;

        // Calendar state
        this.calYear = new Date().getFullYear();
        this.calMonth = new Date().getMonth();
    }

    async init() {
        // Init DB Model
        const isIdb = await dbModel.init();
        dashboardView.init();
        dashboardView.setDbStatus(isIdb);

        await this.loadData();
        this.setupForm();
        this.setupModals();
        this.bindEvents();

        // Initial render
        this.updateOverview();
        this.renderCalendar();
        this.renderTradeList();
        this.updateScannerBadge(0);
    }

    async loadData() {
        if (dbModel.ready) {
            this.trades = await dbModel.getAllTrades();
            this.trades.sort((a, b) => new Date(a.date) - new Date(b.date));

            const savedKasa = await dbModel.getSetting('kasa_initial');
            if (savedKasa !== null) this.kasaInitial = savedKasa;

            // localStorage migration
            if (this.trades.length === 0) {
                try {
                    const lsData = localStorage.getItem('pumpscan_trades_v2');
                    const lsKasa = localStorage.getItem('pumpscan_kasa_v2');
                    if (lsData) {
                        const lsTrades = JSON.parse(lsData);
                        if (lsTrades.length > 0) {
                            for (const t of lsTrades) await dbModel.putTrade(t);
                            this.trades = lsTrades;
                            console.log(`[Migration] ${this.trades.length} işlem → IndexedDB`);
                        }
                    }
                    if (lsKasa) {
                        const n = parseFloat(lsKasa);
                        if (!isNaN(n)) {
                            this.kasaInitial = n;
                            await dbModel.setSetting('kasa_initial', this.kasaInitial);
                        }
                    }
                    localStorage.removeItem('pumpscan_trades_v2');
                    localStorage.removeItem('pumpscan_kasa_v2');
                } catch (e) {
                    console.warn('[Migration] Başarısız:', e);
                }
            }
        } else {
            // LocalStorage fallback
            try {
                this.trades = JSON.parse(localStorage.getItem('pumpscan_trades_v2') || '[]');
            } catch {
                this.trades = [];
            }
            this.kasaInitial = parseFloat(localStorage.getItem('pumpscan_kasa_v2')) || 1000;
        }
    }

    async persistTrade(trade) {
        if (dbModel.ready) {
            await dbModel.putTrade(trade);
        } else {
            localStorage.setItem('pumpscan_trades_v2', JSON.stringify(this.trades));
        }
    }

    async persistKasa() {
        if (dbModel.ready) {
            await dbModel.setSetting('kasa_initial', this.kasaInitial);
        } else {
            localStorage.setItem('pumpscan_kasa_v2', String(this.kasaInitial));
        }
    }

    async removeTrade(id) {
        if (dbModel.ready) {
            await dbModel.deleteTrade(id);
        } else {
            localStorage.setItem('pumpscan_trades_v2', JSON.stringify(this.trades));
        }
    }

    async eraseAllTrades() {
        if (dbModel.ready) {
            await dbModel.clearTrades();
        } else {
            localStorage.removeItem('pumpscan_trades_v2');
        }
    }

    calcKasa() {
        return this.kasaInitial + this.trades.reduce((s, t) => s + t.pnl, 0);
    }

    isToday(d) {
        return new Date(d).toDateString() === new Date().toDateString();
    }

    dateKey(d) {
        const dt = d instanceof Date ? d : new Date(d);
        return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
    }

    calcStats() {
        const currentKasa = this.calcKasa();
        const totalPnl    = currentKasa - this.kasaInitial;
        const totalPct    = this.kasaInitial !== 0 ? (totalPnl / this.kasaInitial) * 100 : 0;

        const wins    = this.trades.filter(t => t.pnl > 0);
        const losses  = this.trades.filter(t => t.pnl <= 0);
        const winRate = this.trades.length > 0 ? (wins.length / this.trades.length) * 100 : 0;

        const todayTrades  = this.trades.filter(t => this.isToday(t.date));
        const prevTrades   = this.trades.filter(t => !this.isToday(t.date));
        const kasaDayStart = this.kasaInitial + prevTrades.reduce((s, t) => s + t.pnl, 0);
        const dayPnl       = todayTrades.reduce((s, t) => s + t.pnl, 0);
        const dayPct       = kasaDayStart !== 0 ? (dayPnl / kasaDayStart) * 100 : 0;
        const dayWins      = todayTrades.filter(t => t.pnl > 0).length;
        const dayLosses    = todayTrades.filter(t => t.pnl <= 0).length;
        const dayWinRate   = todayTrades.length > 0 ? (dayWins / todayTrades.length) * 100 : 0;

        return {
            currentKasa, totalPnl, totalPct,
            winsCount: wins.length, lossesCount: losses.length, winRate,
            todayCount: todayTrades.length, dayPnl, dayPct,
            dayWins, dayLosses, dayWinRate,
        };
    }

    updateOverview() {
        const s = this.calcStats();
        dashboardView.updateOverview(s, this.trades.length, this.kasaInitial);
    }

    buildDayStats(year, month) {
        const map = {};
        this.trades.forEach(t => {
            const d = new Date(t.date);
            if (d.getFullYear() !== year || d.getMonth() !== month) return;
            const k = this.dateKey(d);
            if (!map[k]) map[k] = { pnl: 0, count: 0, wins: 0, losses: 0 };
            map[k].pnl += t.pnl;
            map[k].count++;
            if (t.pnl > 0) map[k].wins++; else map[k].losses++;
        });
        return map;
    }

    renderCalendar() {
        const dayStats = this.buildDayStats(this.calYear, this.calMonth);
        const todayKey = this.dateKey(new Date());
        dashboardView.renderCalendar(this.calYear, this.calMonth, dayStats, this.selectedDKey, todayKey);

        // Render monthly summary
        const monthTrades  = this.trades.filter(t => {
            const d = new Date(t.date);
            return d.getFullYear() === this.calYear && d.getMonth() === this.calMonth;
        });
        const monthPnl     = monthTrades.reduce((s, t) => s + t.pnl, 0);
        const monthWins    = monthTrades.filter(t => t.pnl > 0).length;
        const monthWinRate = monthTrades.length > 0 ? (monthWins / monthTrades.length) * 100 : 0;
        dashboardView.renderMonthSummary(monthPnl, monthTrades.length, monthWinRate);
    }

    getDisplayTrades() {
        if (this.filterMode === 'all') return [...this.trades].reverse();
        if (this.filterMode === 'day' && this.selectedDKey) {
            return this.trades
                .filter(t => this.dateKey(new Date(t.date)) === this.selectedDKey)
                .reverse();
        }
        return this.trades.filter(t => this.isToday(t.date)).reverse();
    }

    renderTradeList() {
        const display = this.getDisplayTrades();
        dashboardView.renderTradeList(display);
    }

    async addTrade(coin, dir, pnl, desc) {
        const kasaBefore = this.calcKasa();
        const kasaAfter  = kasaBefore + pnl;
        const pnlPct     = kasaBefore !== 0 ? (pnl / kasaBefore) * 100 : 0;

        const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

        const trade = {
            id          : uid(),
            date        : new Date().toISOString(),
            coin        : coin.trim().toUpperCase(),
            direction   : dir,
            pnl,
            description : desc.trim(),
            kasaBefore,
            kasaAfter,
            pnlPct,
        };

        this.trades.push(trade);
        await this.persistTrade(trade);
        this.updateOverview();
        this.renderCalendar();
        this.renderTradeList();
    }

    async deleteTrade(id) {
        if (!confirm('Bu işlemi silmek istiyor musunuz?')) return;
        this.trades = this.trades.filter(t => t.id !== id);
        await this.removeTrade(id);
        this.updateOverview();
        this.renderCalendar();
        this.renderTradeList();
    }

    async clearAllTrades() {
        if (!confirm('Tüm işlemleri silmek istiyor musunuz?\nBu işlem geri alınamaz.')) return;
        this.trades = [];
        await this.eraseAllTrades();
        this.clearCalSelection();
        this.updateOverview();
        this.renderCalendar();
        this.renderTradeList();
    }

    clearCalSelection() {
        this.selectedDKey = null;
        this.filterMode   = 'today';
        dashboardView.hideDayDetail();
        dashboardView.setFilterActiveButton('today');
        dashboardView.hideDayTag();
        this.renderCalendar();
        this.renderTradeList();
    }

    setupForm() {
        // Direction selection buttons
        document.querySelectorAll('.dir-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.direction = btn.dataset.dir;
                dashboardView.updatePnlPreview();
            });
        });

        // Sign selection (+ / -)
        const sigPos = document.getElementById('signPos');
        const sigNeg = document.getElementById('signNeg');
        const pnlFld = document.getElementById('tradePnl');

        sigPos?.addEventListener('click', () => {
            this.pnlSign = 1;
            sigPos.classList.add('active');
            sigNeg?.classList.remove('active');
            pnlFld?.classList.remove('neg');
            dashboardView.updatePnlPreview();
        });
        sigNeg?.addEventListener('click', () => {
            this.pnlSign = -1;
            sigNeg.classList.add('active');
            sigPos?.classList.remove('active');
            pnlFld?.classList.add('neg');
            dashboardView.updatePnlPreview();
        });

        // Form submission
        const form = document.getElementById('tradeForm');
        form?.addEventListener('submit', async e => {
            e.preventDefault();
            const coin = document.getElementById('tradeCoin').value.trim();
            const raw  = parseFloat(document.getElementById('tradePnl').value);
            const desc = document.getElementById('tradeDesc').value;

            if (!coin) { alert('Coin adı boş olamaz!'); return; }
            if (isNaN(raw) || raw < 0) { alert('Geçerli bir P&L tutarı girin.'); return; }

            await this.addTrade(coin, this.direction, raw * this.pnlSign, desc);

            document.getElementById('tradeCoin').value  = '';
            document.getElementById('tradePnl').value   = '';
            document.getElementById('tradeDesc').value  = '';
            document.getElementById('pnlPreview').innerHTML = '';
        });

        // Expose autofillTradeForm globally for sinyal kartı buttons
        window.autofillTradeForm = (coin, isLong) => {
            const coinInput = document.getElementById('tradeCoin');
            if (coinInput) {
                coinInput.value = coin.toUpperCase().replace('USDT', '').trim();
            }

            const targetDir = isLong ? 'long' : 'short';
            const btnLong = document.getElementById('btnLong');
            const btnShort = document.getElementById('btnShort');
            
            if (btnLong && btnShort) {
                if (targetDir === 'long') {
                    btnLong.classList.add('active');
                    btnShort.classList.remove('active');
                } else {
                    btnShort.classList.add('active');
                    btnLong.classList.remove('active');
                }
                this.direction = targetDir;
            }

            const pnlInput = document.getElementById('tradePnl');
            if (pnlInput) {
                pnlInput.value = '';
                pnlInput.focus();
            }
            const descInput = document.getElementById('tradeDesc');
            if (descInput) descInput.value = '';
            
            const preview = document.getElementById('pnlPreview');
            if (preview) preview.innerHTML = '';

            // Close panels
            document.getElementById('botPanel').hidden = true;
            document.getElementById('liqPanel').hidden = true;
            document.getElementById('pivotPanel').hidden = true;

            // Scroll to form
            const entryPanel = document.querySelector('.entry-panel');
            if (entryPanel) {
                entryPanel.scrollIntoView({ behavior: 'smooth' });
            }
        };
    }

    setupModals() {
        // Edit Initial Kasa modal
        document.getElementById('editKasaBtn')?.addEventListener('click', () => {
            const modal = document.getElementById('editKasaModal');
            const inp   = document.getElementById('kasaInitInput');
            if (modal && inp) {
                inp.value = this.kasaInitial;
                modal.hidden = false;
            }
        });
        document.getElementById('cancelKasaBtn')?.addEventListener('click', () => {
            document.getElementById('editKasaModal').hidden = true;
        });
        document.getElementById('confirmKasaBtn')?.addEventListener('click', async () => {
            const inp = document.getElementById('kasaInitInput');
            const val = parseFloat(inp && inp.value);
            if (isNaN(val) || val <= 0) { alert("Geçerli bir tutar girin (0'dan büyük)."); return; }
            this.kasaInitial = val;
            await this.persistKasa();
            document.getElementById('editKasaModal').hidden = true;
            this.updateOverview();
            this.renderCalendar();
            this.renderTradeList();
        });
        document.getElementById('editKasaModal')?.addEventListener('click', e => {
            if (e.target.id === 'editKasaModal') document.getElementById('editKasaModal').hidden = true;
        });

        // Scanner overlay
        document.getElementById('scannerLaunchBtn')?.addEventListener('click', () => {
            document.getElementById('scannerOverlay').hidden = false;
            document.body.style.overflow = 'hidden';
            eventBus.emit('scanner:open');
        });
        const closeScanner = () => {
            document.getElementById('scannerOverlay').hidden = true;
            document.body.style.overflow = '';
        };
        document.getElementById('closeScannerBtn')?.addEventListener('click', closeScanner);
        document.getElementById('scannerOverlay')?.addEventListener('click', e => {
            if (e.target.id === 'scannerOverlay') closeScanner();
        });

        // Report panel
        document.getElementById('reportToggleBtn')?.addEventListener('click', () => {
            const panel = document.getElementById('reportPanel');
            if (panel) {
                panel.hidden = !panel.hidden;
                if (!panel.hidden) dashboardView.updateReport(this.calcStats());
            }
        });
        document.getElementById('closeReportBtn')?.addEventListener('click', () => {
            document.getElementById('reportPanel').hidden = true;
        });

        // Chart Detail Modal Kapatma
        const closeChartModal = () => {
            const modal = document.getElementById('chartDetailModal');
            if (modal) modal.hidden = true;
            document.getElementById('tvWidgetContainer').innerHTML = ''; // Temizle
        };
        document.getElementById('closeChartModalBtn')?.addEventListener('click', closeChartModal);
        document.getElementById('chartDetailModal')?.addEventListener('click', e => {
            if (e.target.id === 'chartDetailModal') closeChartModal();
        });

        // Global openChartModal Fonksiyonu Tanımlama
        window.openChartModal = async (symbol) => {
            const modal = document.getElementById('chartDetailModal');
            const title = document.getElementById('chartModalTitle');
            const pivotContainer = document.getElementById('pivotListContainer');
            
            if (!modal) return;
            
            title.textContent = `🪙 ${symbol} Detay ve Analiz`;
            modal.hidden = false;
            pivotContainer.innerHTML = `<div class="pivot-row loading">Günlük veriler çekiliyor ve pivotlar hesaplanıyor...</div>`;
            
            // TradingView Widget Yükleme (4 Saatlik Grafik)
            const container = document.getElementById('tvWidgetContainer');
            container.innerHTML = ''; // Reset
            
            const widgetDiv = document.createElement('div');
            widgetDiv.id = `tv-widget-${symbol}`;
            widgetDiv.style.width = '100%';
            widgetDiv.style.height = '100%';
            container.appendChild(widgetDiv);
            
            // TV script inject
            const script = document.createElement('script');
            script.src = 'https://s3.tradingview.com/tv.js';
            script.async = true;
            script.onload = () => {
                new TradingView.widget({
                    "autosize": true,
                    "symbol": `BINANCE:${symbol}.P`,
                    "interval": "240", // 4H
                    "timezone": "Etc/UTC",
                    "theme": "dark",
                    "style": "1",
                    "locale": "tr",
                    "enable_publishing": false,
                    "hide_side_toolbar": false,
                    "allow_symbol_change": false,
                    "container_id": widgetDiv.id,
                    "studies": [
                        "PivotPointsStandard@tv-basicstudies",
                        "RSI@tv-basicstudies"
                    ]
                });
            };
            document.head.appendChild(script);

            // Pivot Seviyelerini Hesaplama ve Arayüze Ekleme
            try {
                const { binanceModel } = await import('../models/BinanceModel.js');
                // 1 günlük mum verisini çek (Pivot günlük hesaplanır)
                const klines = await binanceModel.fetchKlines(symbol, '1d', 2);
                if (klines && klines.length >= 2) {
                    // Bir önceki günün mum verileri (Index 0)
                    const prevDay = klines[0];
                    const high = parseFloat(prevDay[2]);
                    const low = parseFloat(prevDay[3]);
                    const close = parseFloat(prevDay[4]);
                    
                    // Klasik Pivot Seviyeleri Hesabı
                    const P = (high + low + close) / 3;
                    const R1 = (2 * P) - low;
                    const S1 = (2 * P) - high;
                    const R2 = P + (high - low);
                    const S2 = P - (high - low);
                    const R3 = R1 + (high - low);
                    const S3 = S1 - (high - low);
                    const R4 = R2 + (high - low);
                    const S4 = S2 - (high - low);

                    const fmt = (num) => num >= 1 ? num.toFixed(4) : num.toFixed(6);

                    pivotContainer.innerHTML = `
                        <div class="pivot-row"><span class="pivot-label-tag r">R4</span><span class="pivot-val-num">${fmt(R4)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag r">R3</span><span class="pivot-val-num">${fmt(R3)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag r">R2</span><span class="pivot-val-num">${fmt(R2)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag r">R1</span><span class="pivot-val-num">${fmt(R1)}</span></div>
                        <div class="pivot-row" style="border-color:var(--blue)"><span class="pivot-label-tag p">PP (Pivot)</span><span class="pivot-val-num" style="color:var(--blue)">${fmt(P)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag s">S1</span><span class="pivot-val-num">${fmt(S1)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag s">S2</span><span class="pivot-val-num">${fmt(S2)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag s">S3</span><span class="pivot-val-num">${fmt(S3)}</span></div>
                        <div class="pivot-row"><span class="pivot-label-tag s">S4</span><span class="pivot-val-num">${fmt(S4)}</span></div>
                    `;
                } else {
                    pivotContainer.innerHTML = `<div class="pivot-row loading" style="color:var(--red)">Hata: Günlük veri okunamadı.</div>`;
                }
            } catch (e) {
                console.error("Pivot calculation error:", e);
                pivotContainer.innerHTML = `<div class="pivot-row loading" style="color:var(--red)">Hesaplama Hatası oluştu.</div>`;
            }
        };

        // Pivot Hunter Panel Kapatma
        const closePivotPanel = () => {
            document.getElementById('pivotPanel').hidden = true;
        };
        document.getElementById('closePivotBtn')?.addEventListener('click', closePivotPanel);

        // ESC key global listener
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            closeScanner();
            document.getElementById('reportPanel').hidden = true;
            document.getElementById('editKasaModal').hidden = true;
            closeChartModal();
            closePivotPanel();
        });
    }

    bindEvents() {
        // Event listeners from View
        eventBus.on('filter:mode', ({ mode }) => {
            this.filterMode = mode;
            this.selectedDKey = null;
            dashboardView.setFilterActiveButton(mode);
            dashboardView.hideDayDetail();
            dashboardView.hideDayTag();
            this.renderCalendar();
            this.renderTradeList();
        });

        eventBus.on('calendar:day-click', ({ key, stats }) => {
            const wasSelected = this.selectedDKey === key;
            if (wasSelected) {
                this.clearCalSelection();
            } else {
                this.selectedDKey = key;
                this.filterMode = 'day';
                dashboardView.setFilterActiveButton('day');
                dashboardView.showDayDetail(key, stats);
                dashboardView.showDayTag(dashboardView.fmtDayLabel(key));
                this.renderCalendar();
                this.renderTradeList();
            }
        });

        eventBus.on('trade:delete', async (id) => {
            await this.deleteTrade(id);
        });

        eventBus.on('trade:clear-all', async () => {
            await this.clearAllTrades();
        });

        // Excel export
        document.getElementById('excelExportBtn')?.addEventListener('click', () => this.exportExcel());

        // Navigation Scanner Badge exposed API
        window.updateScannerBadge = (count) => this.updateScannerBadge(count);

        // Day detail clear selection button
        document.getElementById('cddClearBtn')?.addEventListener('click', () => this.clearCalSelection());

        // Calendar pagination navigation
        document.getElementById('calPrevBtn')?.addEventListener('click', () => {
            this.calMonth--;
            if (this.calMonth < 0) { this.calMonth = 11; this.calYear--; }
            this.renderCalendar();
        });
        document.getElementById('calNextBtn')?.addEventListener('click', () => {
            this.calMonth++;
            if (this.calMonth > 11) { this.calMonth = 0; this.calYear++; }
            this.renderCalendar();
        });
    }

    updateScannerBadge(count) {
        const badge = document.getElementById('navBadge');
        if (!badge) return;
        badge.textContent = count;
        if (count > 0) badge.classList.add('active');
        else badge.classList.remove('active');
    }

    async exportExcel() {
        const s = this.calcStats();
        let chartDataURL = null;
        try {
            chartDataURL = await this.renderDoughnut(s.winsCount, s.lossesCount);
        } catch (e) {
            console.warn('Chart export hatası:', e);
        }

        const html = this.buildExcelHTML(s, chartDataURL);
        const date = new Date().toLocaleDateString('tr-TR').replace(/\./g, '-');
        
        const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8' });
        const url  = URL.createObjectURL(blob);
        const a    = Object.assign(document.createElement('a'), { href: url, download: `PumpScan_Kasa_Raporu_${date}.xls` });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    renderDoughnut(wins, losses) {
        return new Promise((resolve, reject) => {
            if (!window.Chart) { reject('Chart.js yok'); return; }

            const canvas = document.createElement('canvas');
            canvas.width  = 520;
            canvas.height = 400;
            Object.assign(canvas.style, { position: 'absolute', left: '-9999px', top: '-9999px' });
            document.body.appendChild(canvas);

            try {
                new Chart(canvas.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: [`✅ Kazançlı (${wins})`, `❌ Kayıplı (${losses})`],
                        datasets: [{
                            data           : [Math.max(wins, 0), Math.max(losses, 0)],
                            backgroundColor: ['#00e676', '#ff1744'],
                            borderColor    : ['#009944', '#aa0020'],
                            borderWidth    : 2,
                            hoverOffset    : 10,
                        }]
                    },
                    options: {
                        responsive: false,
                        animation : false,
                        cutout    : '50%',
                        plugins   : {
                            legend: { position: 'bottom', labels: { font: { size: 13, weight: 'bold' }, color: '#111', padding: 18 } },
                            title : { display: true, text: 'İşlem Dağılımı — Kazanç / Kayıp', font: { size: 16, weight: 'bold' }, color: '#111', padding: { bottom: 18 } }
                        }
                    }
                });

                requestAnimationFrame(() => requestAnimationFrame(() => {
                    try { resolve(canvas.toDataURL('image/png')); }
                    catch (e) { reject(e); }
                    finally { if (canvas.parentNode) canvas.parentNode.removeChild(canvas); }
                }));
            } catch (e) {
                if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
                reject(e);
            }
        });
    }

    buildExcelHTML(s, chartDataURL) {
        const now = new Date().toLocaleString('tr-TR');
        const rows = this.trades.length
            ? [...this.trades].reverse().map((t, i) => {
                const bg     = i % 2 === 0 ? '#f8f9fa' : '#ffffff';
                const pnlBg  = t.pnl >= 0 ? '#e8fef0' : '#fff0f2';
                const pnlClr = t.pnl >= 0 ? '#006d35' : '#c00030';
                const dirClr = t.direction === 'long' ? '#0060c0' : '#cc0000';
                const dirTxt = t.direction === 'long' ? 'LONG' : 'SHORT';
                const pnlTxt = (t.pnl >= 0 ? '+' : '') + t.pnl.toFixed(2);
                return `<tr style="background:${bg}">
                    <td style="text-align:center;color:#888">${i + 1}</td>
                    <td>${dashboardView.fmtDT(t.date)}</td>
                    <td><strong>${t.coin}</strong></td>
                    <td style="color:${dirClr};font-weight:700;text-align:center">${dirTxt}</td>
                    <td style="background:${pnlBg};color:${pnlClr};font-weight:700;text-align:right">${pnlTxt} USDT</td>
                    <td style="background:${pnlBg};color:${pnlClr};text-align:right">${dashboardView.fmtPct(t.pnlPct)}</td>
                    <td style="text-align:right">${dashboardView.fmtUSD(t.kasaBefore)}</td>
                    <td style="text-align:right;font-weight:700">${dashboardView.fmtUSD(t.kasaAfter)}</td>
                    <td style="color:#555;font-style:italic">${t.description || '—'}</td>
                </tr>`;
            }).join('')
            : `<tr><td colspan="9" style="text-align:center;color:#aaa;padding:20px">İşlem bulunamadı</td></tr>`;

        const chartSec = chartDataURL
            ? `<h2 style="color:#1a2040;margin-top:30px">📊 İşlem Dağılımı Grafiği</h2>
               <img src="${chartDataURL}" alt="Dağılım" width="520" height="400"
                    style="border:1px solid #ddd;border-radius:8px;margin-top:8px"><br><br>`
            : '';

        return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="UTF-8">
<title>PumpScan Pro — Kasa Raporu</title>
<style>
  body{font-family:Arial,sans-serif;font-size:12px;margin:28px;color:#222}
  h1{font-size:22px;color:#0d1325;border-bottom:3px solid #00aa55;padding-bottom:10px;margin-bottom:6px}
  h2{font-size:14px;color:#1a2040;margin:22px 0 8px}
  p{color:#666;font-size:11px;margin:0 0 20px}
  table{border-collapse:collapse;width:100%;margin-bottom:24px}
  th{background:#1a2040;color:#fff;padding:9px 12px;text-align:left;font-size:11px;border:1px solid #0d1325}
  td{padding:7px 12px;border:1px solid #e0e0e0;vertical-align:middle}
  .sum td:first-child{font-weight:bold;color:#444;background:#f4f5f8;width:220px}
  .pos{color:#006d35}.neg{color:#c00030}
  .footer{color:#aaa;font-size:10px;margin-top:36px;border-top:1px solid #eee;padding-top:10px}
</style></head><body>
<h1>⚡ PumpScan Pro — Kasa Raporu</h1>
<p>Oluşturulma: <strong>${now}</strong></p>
<h2>📈 Özet</h2>
<table class="sum">
<tr><td>💰 Başlangıç Kasası</td>    <td><strong>${dashboardView.fmtUSD(this.kasaInitial)}</strong></td></tr>
<tr><td>💰 Mevcut Kasa</td>          <td class="${s.currentKasa >= this.kasaInitial ? 'pos' : 'neg'}"><strong>${dashboardView.fmtUSD(s.currentKasa)}</strong></td></tr>
<tr><td>📊 Toplam P&amp;L</td>       <td class="${s.totalPnl >= 0 ? 'pos' : 'neg'}"><strong>${(s.totalPnl >= 0 ? '+' : '') + s.totalPnl.toFixed(2)} USDT</strong></td></tr>
<tr><td>📊 Toplam Değişim</td>       <td class="${s.totalPct >= 0 ? 'pos' : 'neg'}"><strong>${dashboardView.fmtPct(s.totalPct)}</strong></td></tr>
<tr><td>📋 Toplam İşlem</td>         <td><strong>${this.trades.length}</strong></td></tr>
<tr><td>✅ Kazançlı</td>             <td class="pos"><strong>${s.winsCount}</strong></td></tr>
<tr><td>❌ Kayıplı</td>              <td class="neg"><strong>${s.lossesCount}</strong></td></tr>
<tr><td>🎯 Başarı Oranı</td>         <td class="${s.winRate >= 50 ? 'pos' : 'neg'}"><strong>${s.winRate.toFixed(1)}%</strong></td></tr>
<tr><td>📅 Bugünkü İşlem</td>        <td><strong>${s.todayCount}</strong></td></tr>
<tr><td>📅 Bugünün P&amp;L</td>      <td class="${s.dayPnl >= 0 ? 'pos' : 'neg'}"><strong>${(s.dayPnl >= 0 ? '+' : '') + s.dayPnl.toFixed(2)} USDT (${dashboardView.fmtPct(s.dayPct)})</strong></td></tr>
</table>
${chartSec}
<h2>📋 İşlem Geçmişi</h2>
<table><thead><tr>
  <th>#</th><th>Tarih / Saat</th><th>Coin</th><th>Yön</th>
  <th>P&amp;L (USDT)</th><th>Değişim %</th>
  <th>Önceki Kasa</th><th>Sonraki Kasa</th><th>Açıklama</th>
</tr></thead><tbody>${rows}</tbody></table>
<div class="footer">Bu rapor PumpScan Pro tarafından oluşturulmuştur. ${now}</div>
</body></html>`;
    }
}

export const appController = new AppController();
