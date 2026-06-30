/**
 * PumpScan Pro — app.js (v3)
 * IndexedDB kalıcı veritabanı + Aylık Takvim + Kasa Defteri
 */
'use strict';

/* ════════════════════════════════════════════
   IndexedDB SINIFI
════════════════════════════════════════════ */
class PumpScanDB {
    constructor() { this.db = null; this.ready = false; }

    init() {
        return new Promise(resolve => {
            const req = indexedDB.open('PumpScanPro', 1);

            req.onupgradeneeded = e => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('trades')) {
                    const ts = db.createObjectStore('trades', { keyPath: 'id' });
                    ts.createIndex('by_date', 'date', { unique: false });
                }
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }
            };

            req.onsuccess = e => {
                this.db = e.target.result;
                this.ready = true;
                resolve(true);
            };

            req.onerror = () => {
                console.warn('[DB] IndexedDB kullanılamıyor, localStorage kullanılıyor');
                resolve(false);
            };
        });
    }

    _store(name, mode) {
        if (!this.ready || !this.db) return null;
        return this.db.transaction(name, mode).objectStore(name);
    }

    getAllTrades() {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readonly');
            if (!s) { resolve([]); return; }
            const r = s.getAll();
            r.onsuccess = () => resolve(r.result || []);
            r.onerror   = () => reject(r.error);
        });
    }

    putTrade(trade) {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.put(trade);
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    deleteTrade(id) {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.delete(id);
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    clearTrades() {
        return new Promise((resolve, reject) => {
            const s = this._store('trades', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.clear();
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }

    getSetting(key, def = null) {
        return new Promise(resolve => {
            const s = this._store('settings', 'readonly');
            if (!s) { resolve(def); return; }
            const r = s.get(key);
            r.onsuccess = () => resolve(r.result ? r.result.value : def);
            r.onerror   = () => resolve(def);
        });
    }

    setSetting(key, value) {
        return new Promise((resolve, reject) => {
            const s = this._store('settings', 'readwrite');
            if (!s) { resolve(); return; }
            const r = s.put({ key, value });
            r.onsuccess = () => resolve();
            r.onerror   = () => reject(r.error);
        });
    }
}

const DB = new PumpScanDB();

/* ════════════════════════════════════════════
   DURUM DEĞİŞKENLERİ
════════════════════════════════════════════ */
let trades       = [];
let kasaInitial  = 1000;
let direction    = 'long';
let pnlSign      = 1;
let filterMode   = 'today';    // 'today' | 'all' | 'day'
let selectedDKey = null;       // 'YYYY-MM-DD' | null

// Takvim navigasyonu
let calYear  = new Date().getFullYear();
let calMonth = new Date().getMonth();

const TR_MONTHS = [
    'Ocak','Şubat','Mart','Nisan','Mayıs','Haziran',
    'Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'
];

/* ════════════════════════════════════════════
   VERİTABANI: YÜKLEYİCİ / KAYIT
════════════════════════════════════════════ */
async function loadData() {
    if (DB.ready) {
        trades = await DB.getAllTrades();
        trades.sort((a, b) => new Date(a.date) - new Date(b.date));

        const savedKasa = await DB.getSetting('kasa_initial');
        if (savedKasa !== null) kasaInitial = savedKasa;

        // localStorage'dan geçiş
        if (trades.length === 0) {
            try {
                const lsData = localStorage.getItem('pumpscan_trades_v2');
                const lsKasa = localStorage.getItem('pumpscan_kasa_v2');
                if (lsData) {
                    const lsTrades = JSON.parse(lsData);
                    if (lsTrades.length > 0) {
                        for (const t of lsTrades) await DB.putTrade(t);
                        trades = lsTrades;
                        console.log(`[Migration] ${trades.length} işlem → IndexedDB`);
                    }
                }
                if (lsKasa) {
                    const n = parseFloat(lsKasa);
                    if (!isNaN(n)) {
                        kasaInitial = n;
                        await DB.setSetting('kasa_initial', kasaInitial);
                    }
                }
                localStorage.removeItem('pumpscan_trades_v2');
                localStorage.removeItem('pumpscan_kasa_v2');
            } catch (e) { console.warn('[Migration] Başarısız:', e); }
        }

        setDbStatus(true);
    } else {
        // localStorage geri dönüşü
        try {
            trades = JSON.parse(localStorage.getItem('pumpscan_trades_v2') || '[]');
        } catch { trades = []; }
        kasaInitial = parseFloat(localStorage.getItem('pumpscan_kasa_v2')) || 1000;
        setDbStatus(false);
    }
}

function setDbStatus(isIdb) {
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

async function persistTrade(trade) {
    if (DB.ready) {
        await DB.putTrade(trade);
    } else {
        localStorage.setItem('pumpscan_trades_v2', JSON.stringify(trades));
    }
}

async function persistKasa() {
    if (DB.ready) {
        await DB.setSetting('kasa_initial', kasaInitial);
    } else {
        localStorage.setItem('pumpscan_kasa_v2', String(kasaInitial));
    }
}

async function removeTrade(id) {
    if (DB.ready) {
        await DB.deleteTrade(id);
    } else {
        localStorage.setItem('pumpscan_trades_v2', JSON.stringify(trades));
    }
}

async function eraseAllTrades() {
    if (DB.ready) {
        await DB.clearTrades();
    } else {
        localStorage.removeItem('pumpscan_trades_v2');
    }
}

/* ════════════════════════════════════════════
   YARDIMCI FONKSİYONLAR
════════════════════════════════════════════ */
const isToday = d => new Date(d).toDateString() === new Date().toDateString();

function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function dateKey(d) {
    const dt = d instanceof Date ? d : new Date(d);
    return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
}

function fmtUSD(a) {
    const s = a < 0 ? '-' : '';
    return `${s}$${Math.abs(a).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPct(p) {
    return `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;
}

function fmtDT(str) {
    return new Date(str).toLocaleString('tr-TR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
    });
}

function fmtDayLabel(dKey) {
    const [y, m, d] = dKey.split('-');
    return `${d} ${TR_MONTHS[parseInt(m, 10) - 1]} ${y}`;
}

/* ════════════════════════════════════════════
   HESAPLAMALAR
════════════════════════════════════════════ */
function calcKasa() {
    return kasaInitial + trades.reduce((s, t) => s + t.pnl, 0);
}

function calcStats() {
    const currentKasa = calcKasa();
    const totalPnl    = currentKasa - kasaInitial;
    const totalPct    = kasaInitial !== 0 ? (totalPnl / kasaInitial) * 100 : 0;

    const wins    = trades.filter(t => t.pnl > 0);
    const losses  = trades.filter(t => t.pnl <= 0);
    const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;

    const todayTrades  = trades.filter(t => isToday(t.date));
    const prevTrades   = trades.filter(t => !isToday(t.date));
    const kasaDayStart = kasaInitial + prevTrades.reduce((s, t) => s + t.pnl, 0);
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

/* ════════════════════════════════════════════
   GENEL BAKIŞ (Kasa Kartları)
════════════════════════════════════════════ */
function updateOverview() {
    const s = calcStats();

    const bal = document.getElementById('kasaBalance');
    if (bal) {
        bal.textContent = fmtUSD(s.currentKasa);
        bal.className   = 'kc-value' + (s.totalPnl > 0 ? ' pos' : s.totalPnl < 0 ? ' neg' : '');
    }

    const kit = document.getElementById('kasaInitialText');
    if (kit) kit.textContent = fmtUSD(kasaInitial);

    const dp = document.getElementById('dayPnlDisplay');
    if (dp) {
        dp.textContent = fmtUSD(s.dayPnl);
        dp.className   = 'kc-value' + (s.dayPnl > 0 ? ' pos' : s.dayPnl < 0 ? ' neg' : '');
    }
    const dpc = document.getElementById('dayPctDisplay');
    if (dpc) {
        dpc.textContent = fmtPct(s.dayPct);
        dpc.className   = 'kc-sub' + (s.dayPct > 0 ? ' pos' : s.dayPct < 0 ? ' neg' : '');
    }

    const tp = document.getElementById('totalPctDisplay');
    if (tp) {
        tp.textContent = fmtPct(s.totalPct);
        tp.className   = 'kc-value' + (s.totalPct > 0 ? ' pos' : s.totalPct < 0 ? ' neg' : '');
    }
    const tpn = document.getElementById('totalPnlDisplay');
    if (tpn) tpn.textContent = fmtUSD(s.totalPnl);

    const wr = document.getElementById('winRateDisplay');
    if (wr) wr.textContent = `%${s.winRate.toFixed(1)}`;
    const tc = document.getElementById('tradeCountDisplay');
    if (tc) tc.textContent = `${trades.length} işlem (${s.winsCount}K / ${s.lossesCount}Z)`;

    const rp = document.getElementById('reportPanel');
    if (rp && !rp.hidden) updateReport(s);

    renderCalendar();
}

/* ════════════════════════════════════════════
   GÜNLÜK RAPOR PANELİ
════════════════════════════════════════════ */
function updateReport(stats) {
    const s = stats || calcStats();
    const now = new Date();

    const dateEl = document.getElementById('rpDate');
    if (dateEl) dateEl.textContent = now.toLocaleDateString('tr-TR', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setText('rpTotal',   s.todayCount);
    setText('rpWins',    s.dayWins);
    setText('rpLosses',  s.dayLosses);
    setText('rpWinRate', `%${s.dayWinRate.toFixed(1)}`);

    const rw = document.getElementById('rpWinRate');
    if (rw) rw.className = 'rp-val rp-highlight' + (s.dayWinRate >= 60 ? ' rp-green' : s.dayWinRate < 40 ? ' rp-red' : '');

    const dp = document.getElementById('rpDayPnl');
    if (dp) { dp.textContent = fmtUSD(s.dayPnl); dp.className = 'rp-val' + (s.dayPnl > 0 ? ' rp-green' : s.dayPnl < 0 ? ' rp-red' : ''); }
    const dpc = document.getElementById('rpDayPct');
    if (dpc) { dpc.textContent = fmtPct(s.dayPct); dpc.className = 'rp-val' + (s.dayPct > 0 ? ' rp-green' : s.dayPct < 0 ? ' rp-red' : ''); }
    const tp = document.getElementById('rpTotalPnl');
    if (tp) { tp.textContent = fmtUSD(s.totalPnl); tp.className = 'rp-val' + (s.totalPnl > 0 ? ' rp-green' : s.totalPnl < 0 ? ' rp-red' : ''); }
    const tpc = document.getElementById('rpTotalPct');
    if (tpc) { tpc.textContent = fmtPct(s.totalPct); tpc.className = 'rp-val' + (s.totalPct > 0 ? ' rp-green' : s.totalPct < 0 ? ' rp-red' : ''); }
}

/* ════════════════════════════════════════════
   TAKVİM
════════════════════════════════════════════ */
function buildDayStats(year, month) {
    const map = {};
    trades.forEach(t => {
        const d = new Date(t.date);
        if (d.getFullYear() !== year || d.getMonth() !== month) return;
        const k = dateKey(d);
        if (!map[k]) map[k] = { pnl: 0, count: 0, wins: 0, losses: 0 };
        map[k].pnl += t.pnl;
        map[k].count++;
        if (t.pnl > 0) map[k].wins++; else map[k].losses++;
    });
    return map;
}

function renderCalendar() {
    const grid  = document.getElementById('calGrid');
    const label = document.getElementById('calMonthLbl');
    if (!grid || !label) return;

    label.textContent = `${TR_MONTHS[calMonth]} ${calYear}`;

    const dayStats = buildDayStats(calYear, calMonth);
    const todayKey = dateKey(new Date());

    // Monday-first offset (JS 0=Sun,1=Mon…6=Sat → offset: 0=Mon…6=Sun)
    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const offset   = firstDow === 0 ? 6 : firstDow - 1;
    const lastDay  = new Date(calYear, calMonth + 1, 0).getDate();

    grid.innerHTML = '';

    // Leading empty cells
    for (let i = 0; i < offset; i++) {
        const d = document.createElement('div');
        d.className = 'cal-cell cal-pad';
        grid.appendChild(d);
    }

    // Day cells
    for (let day = 1; day <= lastDay; day++) {
        const dKey  = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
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
            // Show compact amount (no $ for narrow cells)
            const abs  = Math.abs(stats.pnl);
            const amt  = abs >= 1000
                ? `${sign}${(stats.pnl / 1000).toFixed(1)}k`
                : `${sign}${stats.pnl.toFixed(0)}`;
            html += `<span class="cal-pnl">${amt}</span>`;
            html += `<span class="cal-cnt">${stats.count}i</span>`;
        }
        cell.innerHTML = html;

        cell.addEventListener('click', () => onCalDayClick(dKey, stats));
        grid.appendChild(cell);
    }

    // Monthly summary
    const monthTrades  = trades.filter(t => {
        const d = new Date(t.date);
        return d.getFullYear() === calYear && d.getMonth() === calMonth;
    });
    const monthPnl     = monthTrades.reduce((s, t) => s + t.pnl, 0);
    const monthWins    = monthTrades.filter(t => t.pnl > 0).length;
    const monthWinRate = monthTrades.length > 0 ? (monthWins / monthTrades.length) * 100 : 0;

    const mpEl = document.getElementById('calMonthPnl');
    if (mpEl) {
        mpEl.textContent = monthTrades.length === 0
            ? '—'
            : (monthPnl >= 0 ? '+' : '') + monthPnl.toFixed(2) + ' USDT';
        mpEl.className = 'cal-sum-val' + (monthPnl > 0 ? ' pos' : monthPnl < 0 ? ' neg' : '');
    }
    const mcEl = document.getElementById('calMonthCount');
    if (mcEl) mcEl.textContent = monthTrades.length;
    const mwEl = document.getElementById('calMonthWinRate');
    if (mwEl) mwEl.textContent = `${monthWinRate.toFixed(1)}%`;
}

function onCalDayClick(dKey, stats) {
    const wasSelected = selectedDKey === dKey;

    if (wasSelected) {
        // Deselect — geri bugün moduna
        selectedDKey = null;
        filterMode   = 'today';
        document.getElementById('calDayDetail').style.display = 'none';
        document.getElementById('filterTodayBtn')?.classList.add('active');
        document.getElementById('filterAllBtn')?.classList.remove('active');
        hideDayTag();
    } else {
        selectedDKey = dKey;
        filterMode   = 'day';
        document.getElementById('filterTodayBtn')?.classList.remove('active');
        document.getElementById('filterAllBtn')?.classList.remove('active');

        // Gün detay panelini güncelle
        const dd = document.getElementById('calDayDetail');
        if (stats) {
            document.getElementById('cddDate').textContent = fmtDayLabel(dKey);

            const pnlEl = document.getElementById('cddPnl');
            if (pnlEl) {
                pnlEl.textContent = (stats.pnl >= 0 ? '+' : '') + stats.pnl.toFixed(2) + ' USDT';
                pnlEl.className   = stats.pnl >= 0 ? 'pos' : 'neg';
            }
            const cntEl = document.getElementById('cddCount');
            if (cntEl) cntEl.textContent = stats.count + ' işlem';
            const kzEl  = document.getElementById('cddKZ');
            if (kzEl)  kzEl.textContent  = `${stats.wins}K / ${stats.losses}Z`;

            dd.style.display = 'block';
        } else {
            // Gün seçildi ama işlem yok
            document.getElementById('cddDate').textContent = fmtDayLabel(dKey);
            document.getElementById('cddPnl').textContent  = '—';
            document.getElementById('cddPnl').className    = '';
            document.getElementById('cddCount').textContent = '0 işlem';
            document.getElementById('cddKZ').textContent   = '—';
            dd.style.display = 'block';
        }

        // İşlem listesi başlığında etiket göster
        showDayTag(fmtDayLabel(dKey));
    }

    renderCalendar();
    renderTradeList();
}

function showDayTag(label) {
    const tag = document.getElementById('filterDayTag');
    if (tag) { tag.textContent = `📅 ${label}`; tag.style.display = 'inline-flex'; }
}

function hideDayTag() {
    const tag = document.getElementById('filterDayTag');
    if (tag) tag.style.display = 'none';
}

function clearCalSelection() {
    selectedDKey = null;
    filterMode   = 'today';
    document.getElementById('calDayDetail').style.display = 'none';
    document.getElementById('filterTodayBtn')?.classList.add('active');
    document.getElementById('filterAllBtn')?.classList.remove('active');
    hideDayTag();
    renderCalendar();
    renderTradeList();
}

/* ════════════════════════════════════════════
   İŞLEM LİSTESİ
════════════════════════════════════════════ */
function getDisplayTrades() {
    if (filterMode === 'all') return [...trades].reverse();
    if (filterMode === 'day' && selectedDKey) {
        return trades
            .filter(t => dateKey(new Date(t.date)) === selectedDKey)
            .reverse();
    }
    return trades.filter(t => isToday(t.date)).reverse();
}

function renderTradeList() {
    const list  = document.getElementById('tradeList');
    const empty = document.getElementById('tradeEmpty');
    if (!list) return;

    list.querySelectorAll('.trade-item').forEach(el => el.remove());

    const display = getDisplayTrades();

    if (display.length === 0) {
        if (empty) empty.style.display = 'flex';
        return;
    }
    if (empty) empty.style.display = 'none';

    display.forEach((trade, i) => {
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
                        <span class="ti-pnl-pct">${fmtPct(trade.pnlPct)}</span>
                    </div>
                    <button class="ti-delete" data-id="${trade.id}" title="Sil">✕</button>
                </div>
                ${trade.description
                    ? `<div class="ti-desc">${trade.description}</div>`
                    : ''}
                <div class="ti-footer">
                    <span class="ti-time">${fmtDT(trade.date)}</span>
                    <span class="ti-kasa">Kasa: ${fmtUSD(trade.kasaAfter)}</span>
                </div>
            </div>
        `;

        item.querySelector('.ti-delete').addEventListener('click', e => {
            e.stopPropagation();
            deleteTrade(trade.id);
        });
        list.appendChild(item);
    });
}

/* ════════════════════════════════════════════
   İŞLEM İŞLEMLERİ (CRUD)
════════════════════════════════════════════ */
async function addTrade(coin, dir, pnl, desc) {
    const kasaBefore = calcKasa();
    const kasaAfter  = kasaBefore + pnl;
    const pnlPct     = kasaBefore !== 0 ? (pnl / kasaBefore) * 100 : 0;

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

    trades.push(trade);
    await persistTrade(trade);
    updateOverview();
    renderTradeList();
}

async function deleteTrade(id) {
    if (!confirm('Bu işlemi silmek istiyor musunuz?')) return;
    trades = trades.filter(t => t.id !== id);
    await removeTrade(id);
    updateOverview();
    renderTradeList();
}

async function clearAllTrades() {
    if (!confirm('Tüm işlemleri silmek istiyor musunuz?\nBu işlem geri alınamaz.')) return;
    trades = [];
    await eraseAllTrades();
    clearCalSelection();
    updateOverview();
    renderTradeList();
}

/* ════════════════════════════════════════════
   P&L ÖNİZLEME
════════════════════════════════════════════ */
function updatePnlPreview() {
    const el  = document.getElementById('pnlPreview');
    const inp = document.getElementById('tradePnl');
    if (!el || !inp) return;

    const raw = parseFloat(inp.value);
    if (!raw || isNaN(raw)) { el.innerHTML = ''; return; }

    const signed = raw * pnlSign;
    const before = calcKasa();
    const after  = before + signed;
    const pct    = before !== 0 ? (signed / before) * 100 : 0;
    const cls    = pct >= 0 ? 'pos' : 'neg';

    el.innerHTML = `
        <span style="color:var(--t2)">${fmtUSD(before)}</span>
        <span style="color:var(--t3)"> → </span>
        <span class="${cls}">${fmtUSD(after)} (${fmtPct(pct)})</span>
    `;
}

/* ════════════════════════════════════════════
   TARAYICI BADGE (scanner.js tarafından çağrılır)
════════════════════════════════════════════ */
window.updateScannerBadge = function(count) {
    const badge = document.getElementById('navBadge');
    if (!badge) return;
    badge.textContent = count;
    if (count > 0) badge.classList.add('active');
    else badge.classList.remove('active');
};

/* ════════════════════════════════════════════
   SCANNER OVERLAY
════════════════════════════════════════════ */
function openScanner() {
    const overlay = document.getElementById('scannerOverlay');
    if (!overlay) return;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    if (window.ScannerStart && !window.ScannerIsScanning) window.ScannerStart();
}

function closeScanner() {
    const overlay = document.getElementById('scannerOverlay');
    if (overlay) overlay.hidden = true;
    document.body.style.overflow = '';
}

/* ════════════════════════════════════════════
   RAPOR PANELİ
════════════════════════════════════════════ */
function toggleReport() {
    const panel = document.getElementById('reportPanel');
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (!panel.hidden) updateReport();
}

function closeReport() {
    const panel = document.getElementById('reportPanel');
    if (panel) panel.hidden = true;
}

/* ════════════════════════════════════════════
   KASA MODAL
════════════════════════════════════════════ */
function openKasaModal() {
    const modal = document.getElementById('editKasaModal');
    const inp   = document.getElementById('kasaInitInput');
    if (!modal || !inp) return;
    inp.value    = kasaInitial;
    modal.hidden = false;
}

function closeKasaModal() {
    const modal = document.getElementById('editKasaModal');
    if (modal) modal.hidden = true;
}

async function saveKasaFromModal() {
    const inp = document.getElementById('kasaInitInput');
    const val = parseFloat(inp && inp.value);
    if (isNaN(val) || val <= 0) { alert("Geçerli bir tutar girin (0'dan büyük)."); return; }
    kasaInitial = val;
    await persistKasa();
    closeKasaModal();
    updateOverview();
    renderTradeList();
}

/* ════════════════════════════════════════════
   EXCEL EXPORT (Chart.js dahil)
════════════════════════════════════════════ */
async function exportExcel() {
    const s = calcStats();
    let chartDataURL = null;
    try { chartDataURL = await renderDoughnut(s.winsCount, s.lossesCount); }
    catch (e) { console.warn('Chart export hatası:', e); }

    const html = buildExcelHTML(s, chartDataURL);
    const date = new Date().toLocaleDateString('tr-TR').replace(/\./g, '-');
    downloadFile(html, `PumpScan_Kasa_Raporu_${date}.xls`, 'application/vnd.ms-excel;charset=utf-8');
}

function renderDoughnut(wins, losses) {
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

function buildExcelHTML(s, chartDataURL) {
    const now = new Date().toLocaleString('tr-TR');
    const rows = trades.length
        ? [...trades].reverse().map((t, i) => {
            const bg     = i % 2 === 0 ? '#f8f9fa' : '#ffffff';
            const pnlBg  = t.pnl >= 0 ? '#e8fef0' : '#fff0f2';
            const pnlClr = t.pnl >= 0 ? '#006d35' : '#c00030';
            const dirClr = t.direction === 'long' ? '#0060c0' : '#cc0000';
            const dirTxt = t.direction === 'long' ? 'LONG' : 'SHORT';
            const pnlTxt = (t.pnl >= 0 ? '+' : '') + t.pnl.toFixed(2);
            return `<tr style="background:${bg}">
                <td style="text-align:center;color:#888">${i + 1}</td>
                <td>${fmtDT(t.date)}</td>
                <td><strong>${t.coin}</strong></td>
                <td style="color:${dirClr};font-weight:700;text-align:center">${dirTxt}</td>
                <td style="background:${pnlBg};color:${pnlClr};font-weight:700;text-align:right">${pnlTxt} USDT</td>
                <td style="background:${pnlBg};color:${pnlClr};text-align:right">${fmtPct(t.pnlPct)}</td>
                <td style="text-align:right">${fmtUSD(t.kasaBefore)}</td>
                <td style="text-align:right;font-weight:700">${fmtUSD(t.kasaAfter)}</td>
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
<tr><td>💰 Başlangıç Kasası</td>    <td><strong>${fmtUSD(kasaInitial)}</strong></td></tr>
<tr><td>💰 Mevcut Kasa</td>          <td class="${s.currentKasa >= kasaInitial ? 'pos' : 'neg'}"><strong>${fmtUSD(s.currentKasa)}</strong></td></tr>
<tr><td>📊 Toplam P&amp;L</td>       <td class="${s.totalPnl >= 0 ? 'pos' : 'neg'}"><strong>${(s.totalPnl >= 0 ? '+' : '') + s.totalPnl.toFixed(2)} USDT</strong></td></tr>
<tr><td>📊 Toplam Değişim</td>       <td class="${s.totalPct >= 0 ? 'pos' : 'neg'}"><strong>${fmtPct(s.totalPct)}</strong></td></tr>
<tr><td>📋 Toplam İşlem</td>         <td><strong>${trades.length}</strong></td></tr>
<tr><td>✅ Kazançlı</td>             <td class="pos"><strong>${s.winsCount}</strong></td></tr>
<tr><td>❌ Kayıplı</td>              <td class="neg"><strong>${s.lossesCount}</strong></td></tr>
<tr><td>🎯 Başarı Oranı</td>         <td class="${s.winRate >= 50 ? 'pos' : 'neg'}"><strong>${s.winRate.toFixed(1)}%</strong></td></tr>
<tr><td>📅 Bugünkü İşlem</td>        <td><strong>${s.todayCount}</strong></td></tr>
<tr><td>📅 Bugünün P&amp;L</td>      <td class="${s.dayPnl >= 0 ? 'pos' : 'neg'}"><strong>${(s.dayPnl >= 0 ? '+' : '') + s.dayPnl.toFixed(2)} USDT (${fmtPct(s.dayPct)})</strong></td></tr>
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

function downloadFile(content, filename, mime) {
    const blob = new Blob(['\uFEFF' + content], { type: mime });
    const url  = URL.createObjectURL(blob);
    const a    = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ════════════════════════════════════════════
   FORM KURULUMU
════════════════════════════════════════════ */
function setupForm() {
    // Yön seçimi
    document.querySelectorAll('.dir-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.dir-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            direction = btn.dataset.dir;
        });
    });

    // İşaret seçimi (+ / -)
    const sigPos = document.getElementById('signPos');
    const sigNeg = document.getElementById('signNeg');
    const pnlFld = document.getElementById('tradePnl');

    sigPos?.addEventListener('click', () => {
        pnlSign = 1;
        sigPos.classList.add('active');
        sigNeg?.classList.remove('active');
        pnlFld?.classList.remove('neg');
        updatePnlPreview();
    });
    sigNeg?.addEventListener('click', () => {
        pnlSign = -1;
        sigNeg.classList.add('active');
        sigPos?.classList.remove('active');
        pnlFld?.classList.add('neg');
        updatePnlPreview();
    });

    pnlFld?.addEventListener('input', updatePnlPreview);

    // Form gönderimi
    const form = document.getElementById('tradeForm');
    form?.addEventListener('submit', async e => {
        e.preventDefault();
        const coin = document.getElementById('tradeCoin').value.trim();
        const raw  = parseFloat(document.getElementById('tradePnl').value);
        const desc = document.getElementById('tradeDesc').value;

        if (!coin)               { alert('Coin adı boş olamaz!'); return; }
        if (isNaN(raw) || raw < 0) { alert('Geçerli bir P&L tutarı girin.'); return; }

        await addTrade(coin, direction, raw * pnlSign, desc);

        document.getElementById('tradeCoin').value  = '';
        document.getElementById('tradePnl').value   = '';
        document.getElementById('tradeDesc').value  = '';
        document.getElementById('pnlPreview').innerHTML = '';
    });
}

/* ════════════════════════════════════════════
   BAŞLATMA
════════════════════════════════════════════ */
async function init() {
    // Veritabanı başlat
    await DB.init();
    await loadData();

    setupForm();

    // Kasa modal
    document.getElementById('editKasaBtn')   ?.addEventListener('click', openKasaModal);
    document.getElementById('cancelKasaBtn') ?.addEventListener('click', closeKasaModal);
    document.getElementById('confirmKasaBtn')?.addEventListener('click', saveKasaFromModal);
    document.getElementById('editKasaModal') ?.addEventListener('click', e => {
        if (e.target.id === 'editKasaModal') closeKasaModal();
    });

    // Scanner overlay
    document.getElementById('scannerLaunchBtn')?.addEventListener('click', openScanner);
    document.getElementById('closeScannerBtn') ?.addEventListener('click', closeScanner);
    document.getElementById('scannerOverlay')  ?.addEventListener('click', e => {
        if (e.target.id === 'scannerOverlay') closeScanner();
    });

    // Rapor paneli
    document.getElementById('reportToggleBtn')?.addEventListener('click', toggleReport);
    document.getElementById('closeReportBtn') ?.addEventListener('click', closeReport);

    // Filtre butonları
    document.getElementById('filterTodayBtn')?.addEventListener('click', () => {
        filterMode   = 'today';
        selectedDKey = null;
        document.getElementById('filterTodayBtn')?.classList.add('active');
        document.getElementById('filterAllBtn')  ?.classList.remove('active');
        document.getElementById('calDayDetail').style.display = 'none';
        hideDayTag();
        renderCalendar();
        renderTradeList();
    });

    document.getElementById('filterAllBtn')?.addEventListener('click', () => {
        filterMode   = 'all';
        selectedDKey = null;
        document.getElementById('filterAllBtn')  ?.classList.add('active');
        document.getElementById('filterTodayBtn')?.classList.remove('active');
        document.getElementById('calDayDetail').style.display = 'none';
        hideDayTag();
        renderCalendar();
        renderTradeList();
    });

    // Gün seçimini kaldır (takvim içinden)
    document.getElementById('cddClearBtn')?.addEventListener('click', clearCalSelection);

    // Takvim navigasyonu
    document.getElementById('calPrevBtn')?.addEventListener('click', () => {
        calMonth--;
        if (calMonth < 0) { calMonth = 11; calYear--; }
        renderCalendar();
    });
    document.getElementById('calNextBtn')?.addEventListener('click', () => {
        calMonth++;
        if (calMonth > 11) { calMonth = 0; calYear++; }
        renderCalendar();
    });

    // İşlemleri temizle
    document.getElementById('clearTradesBtn')?.addEventListener('click', clearAllTrades);

    // Excel export
    document.getElementById('excelExportBtn')?.addEventListener('click', exportExcel);

    // ESC tuşu
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        closeScanner();
        closeReport();
        closeKasaModal();
    });

    // İlk render
    updateOverview();
    renderTradeList();
    renderCalendar();
    window.updateScannerBadge(0);
}

document.addEventListener('DOMContentLoaded', () => init().catch(console.error));
