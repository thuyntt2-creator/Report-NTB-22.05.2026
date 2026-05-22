// app.js
// JavaScript logic for the operation dashboard.

// Global state variables
let rawData = [];
let hangMoiTrend = [];
let hangTonTrend = [];

let filteredData = [];
let currentPage = 1;
const rowsPerPage = 10;
let currentSortColumn = 'volume';
let currentSortDirection = 'desc';

// Chart instances
let chartTrend = null;
let chartAm = null;
let chartManager = null;
let chartAmGtcTrend = null;
let chartWarehouseGtc = null;
let warehouseGtcDirection = 'top';

// Tab management
document.getElementById('tab-dashboard').addEventListener('click', (e) => switchTab(e.target, 'view-dashboard-panel'));
document.getElementById('tab-report').addEventListener('click', (e) => switchTab(e.target, 'view-report-panel'));

function switchTab(activeButton, panelId) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
        btn.setAttribute('aria-selected', 'false');
    });
    activeButton.classList.add('active');
    activeButton.setAttribute('aria-selected', 'true');

    // Hide all panels
    document.getElementById('view-dashboard-panel').style.display = 'none';
    document.getElementById('view-report-panel').style.display = 'none';

    // Show active panel
    document.getElementById(panelId).style.display = 'block';
}

// Convert MM/YYYY to YYYY/MM for sorting
function convertTimeToSortable(timeStr) {
    if (!timeStr) return '';
    const parts = timeStr.split('/');
    if (parts.length === 2) {
        // if MM/YYYY
        if (parts[0].length === 2 && parts[1].length === 4) {
            return `${parts[1]}/${parts[0]}`;
        }
        // if YYYY/MM
        if (parts[0].length === 4 && parts[1].length === 2) {
            return timeStr;
        }
    }
    return timeStr;
}

// Convert YYYY/MM back to MM/YYYY for display
function convertTimeToDisplay(timeStr) {
    if (!timeStr) return '';
    const parts = timeStr.split('/');
    if (parts.length === 2 && parts[0].length === 4) {
        return `${parts[1]}/${parts[0]}`;
    }
    return timeStr;
}

// Format numbers for presentation
function formatNumber(num) {
    return Math.round(num).toLocaleString('vi-VN');
}

// Load data from global variable and initialize
async function init() {
    try {
        const data = DASHBOARD_DATA;
        
        rawData = data.raw_data || [];
        hangMoiTrend = data.hang_moi_trend || [];
        hangTonTrend = data.hang_ton_trend || [];
        
        // Standardize time formats in rawData to sortable YYYY/MM
        rawData.forEach(item => {
            item.sortableTime = convertTimeToSortable(item.time);
        });

        // Initialize Filter Dropdowns
        populateFilters();

        // Bind filter change events
        document.getElementById('filter-time').addEventListener('change', filterAndRefresh);
        document.getElementById('filter-manager').addEventListener('change', filterAndRefresh);
        document.getElementById('filter-am').addEventListener('change', filterAndRefresh);
        document.getElementById('filter-detail').addEventListener('change', filterAndRefresh);
        document.getElementById('btn-reset-filters').addEventListener('click', resetFilters);
        document.getElementById('table-search').addEventListener('input', handleSearch);

        // Bind warehouse GTC ranking toggle
        document.getElementById('btn-warehouse-gtc-toggle').addEventListener('click', toggleWarehouseGtcDirection);

        // Bind table sorting
        document.querySelectorAll('th[data-sort]').forEach(th => {
            th.addEventListener('click', () => {
                const column = th.getAttribute('data-sort');
                handleSort(column);
            });
        });

        // Bind table pagination
        document.getElementById('btn-prev-page').addEventListener('click', () => changePage(-1));
        document.getElementById('btn-next-page').addEventListener('click', () => changePage(1));

        // Initial Filter and Refresh
        filterAndRefresh();
        showToast('Dữ liệu đã được tải thành công!');
    } catch (error) {
        console.error('Error loading data:', error);
        showToast('Lỗi khi tải dữ liệu! Vui lòng thử lại.', 'danger');
    }
}

// Populates dropdown filters dynamically
function populateFilters() {
    const timeSelect = document.getElementById('filter-time');
    const managerSelect = document.getElementById('filter-manager');
    const amSelect = document.getElementById('filter-am');
    const detailSelect = document.getElementById('filter-detail');

    // Extract unique values
    const times = [...new Set(rawData.map(item => item.sortableTime))].filter(Boolean).sort();
    const managers = [...new Set(rawData.map(item => item.cap_quan_ly))].filter(Boolean).sort();
    const ams = [...new Set(rawData.map(item => item.am))].filter(Boolean).sort();
    const details = [...new Set(rawData.map(item => item.chi_tiet))].filter(Boolean).sort();

    // Populate
    times.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = convertTimeToDisplay(t);
        timeSelect.appendChild(opt);
    });

    managers.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m;
        opt.textContent = m;
        managerSelect.appendChild(opt);
    });

    ams.forEach(am => {
        const opt = document.createElement('option');
        opt.value = am;
        opt.textContent = am;
        amSelect.appendChild(opt);
    });

    details.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        detailSelect.appendChild(opt);
    });
}

// Reset all filters
function resetFilters() {
    document.getElementById('filter-time').value = '';
    document.getElementById('filter-manager').value = '';
    document.getElementById('filter-am').value = '';
    document.getElementById('filter-detail').value = '';
    document.getElementById('table-search').value = '';
    filterAndRefresh();
    showToast('Đã lập lại toàn bộ bộ lọc.');
}

// Toggle Warehouse GTC Ranking Direction
function toggleWarehouseGtcDirection() {
    const btn = document.getElementById('btn-warehouse-gtc-toggle');
    if (warehouseGtcDirection === 'top') {
        warehouseGtcDirection = 'bottom';
        btn.textContent = 'Xem Cao Nhất';
        btn.className = 'badge danger';
    } else {
        warehouseGtcDirection = 'top';
        btn.textContent = 'Xem Thấp Nhất';
        btn.className = 'badge success';
    }
    renderCharts();
}

// Handle search in details table
let searchTimeout;
function handleSearch() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        filterAndRefresh();
    }, 300);
}

// Core filtering logic
function filterAndRefresh() {
    const selectedTime = document.getElementById('filter-time').value;
    const selectedManager = document.getElementById('filter-manager').value;
    const selectedAm = document.getElementById('filter-am').value;
    const selectedDetail = document.getElementById('filter-detail').value;
    const searchValue = document.getElementById('table-search').value.toLowerCase().trim();

    filteredData = rawData.filter(item => {
        if (selectedTime && item.sortableTime !== selectedTime) return false;
        if (selectedManager && item.cap_quan_ly !== selectedManager) return false;
        if (selectedAm && item.am !== selectedAm) return false;
        if (selectedDetail && item.chi_tiet !== selectedDetail) return false;
        
        if (searchValue) {
            const matchesSearch = 
                item.cap_quan_ly.toLowerCase().includes(searchValue) ||
                item.chi_tiet.toLowerCase().includes(searchValue) ||
                item.loai_hang.toLowerCase().includes(searchValue) ||
                item.am.toLowerCase().includes(searchValue);
            if (!matchesSearch) return false;
        }

        return true;
    });

    currentPage = 1;
    updateKPIs();
    renderCharts();
    renderTable();
}

// Calculate and render KPIs
function updateKPIs() {
    let totalVolume = 0;
    let totalVolumeGan = 0;
    let totalVolumeGtc = 0;

    filteredData.forEach(item => {
        totalVolume += item.volume;
        totalVolumeGan += item.volume_gan;
        totalVolumeGtc += item.volume_gtc;
    });

    const pctGan = totalVolume > 0 ? (totalVolumeGan / totalVolume) * 100 : 0;
    const pctGtc = totalVolume > 0 ? (totalVolumeGtc / totalVolume) * 100 : 0;

    document.getElementById('kpi-total-volume').textContent = formatNumber(totalVolume);
    document.getElementById('kpi-assignment-rate').textContent = pctGan.toFixed(1) + '%';
    document.getElementById('kpi-gtc-rate').textContent = pctGtc.toFixed(1) + '%';
    document.getElementById('kpi-gtc-volume').textContent = formatNumber(totalVolumeGtc);
}

// Sort the table data
function handleSort(column) {
    if (currentSortColumn === column) {
        currentSortDirection = currentSortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        currentSortColumn = column;
        currentSortDirection = 'desc';
    }

    // Render table headers sorting indicator
    document.querySelectorAll('th[data-sort]').forEach(th => {
        const indicator = th.querySelector('span');
        if (th.getAttribute('data-sort') === column) {
            indicator.textContent = currentSortDirection === 'asc' ? ' ⇅' : ' ⇅';
            th.style.color = 'var(--color-indigo)';
        } else {
            indicator.textContent = ' ⇅';
            th.style.color = '';
        }
    });

    renderTable();
}

// Render data table rows
function renderTable() {
    // Sort logic
    filteredData.sort((a, b) => {
        let valA = a[currentSortColumn];
        let valB = b[currentSortColumn];

        // Handle string values for sorting
        if (typeof valA === 'string') {
            valA = valA.toLowerCase();
            valB = valB.toLowerCase();
        }

        if (valA < valB) return currentSortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return currentSortDirection === 'asc' ? 1 : -1;
        return 0;
    });

    const tbody = document.getElementById('table-body');
    tbody.innerHTML = '';

    const startIdx = (currentPage - 1) * rowsPerPage;
    const endIdx = Math.min(startIdx + rowsPerPage, filteredData.length);
    const paginatedData = filteredData.slice(startIdx, endIdx);

    if (paginatedData.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-secondary); padding: 40px;">Không tìm thấy dữ liệu phù hợp</td></tr>`;
        document.getElementById('table-page-info').textContent = 'Hiển thị 0 đến 0 của 0 bản ghi';
        document.getElementById('btn-prev-page').disabled = true;
        document.getElementById('btn-next-page').disabled = true;
        return;
    }

    paginatedData.forEach(row => {
        const tr = document.createElement('tr');
        
        // Pct Gan badge style
        const ganBadgeClass = row.pct_gan >= 85 ? 'success' : (row.pct_gan >= 60 ? 'warning' : 'danger');
        // Pct Gtc badge style
        const gtcBadgeClass = row.pct_gtc >= 65 ? 'success' : (row.pct_gtc >= 45 ? 'warning' : 'danger');

        tr.innerHTML = `
            <td>${row.cap_quan_ly}</td>
            <td style="max-width: 320px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${row.chi_tiet}">${row.chi_tiet}</td>
            <td><span class="badge ${row.loai_hang.includes('Tồn') ? 'warning' : 'success'}">${row.loai_hang}</span></td>
            <td>${convertTimeToDisplay(row.sortableTime)}</td>
            <td style="font-weight: 600;">${formatNumber(row.volume)}</td>
            <td><span class="badge ${ganBadgeClass}">${row.pct_gan.toFixed(1)}%</span></td>
            <td><span class="badge ${gtcBadgeClass}">${row.pct_gtc.toFixed(1)}%</span></td>
            <td style="color: var(--text-secondary);">${row.am}</td>
        `;
        tbody.appendChild(tr);
    });

    // Update pagination details
    document.getElementById('table-page-info').textContent = `Hiển thị ${startIdx + 1} đến ${endIdx} của ${filteredData.length} bản ghi`;
    document.getElementById('btn-prev-page').disabled = currentPage === 1;
    document.getElementById('btn-next-page').disabled = endIdx >= filteredData.length;
}

// Change Page
function changePage(direction) {
    currentPage += direction;
    renderTable();
}

// Render Charts
function renderCharts() {
    // ----------------------------------------------------
    // Chart 1: Historical Trend Chart (Line & Area)
    // ----------------------------------------------------
    // Collect all monthly data points from filteredData
    const monthlyMap = {};
    filteredData.forEach(item => {
        const t = item.sortableTime;
        if (!monthlyMap[t]) {
            monthlyMap[t] = { volume: 0, volume_gan: 0, volume_gtc: 0, hm_vol: 0, ht_vol: 0 };
        }
        monthlyMap[t].volume += item.volume;
        monthlyMap[t].volume_gan += item.volume_gan;
        monthlyMap[t].volume_gtc += item.volume_gtc;
        if (item.loai_hang_format.includes('Mới')) {
            monthlyMap[t].hm_vol += item.volume;
        } else if (item.loai_hang_format.includes('Tồn')) {
            monthlyMap[t].ht_vol += item.volume;
        }
    });

    // If data is filtered to a specific month, it might be better to fall back to the global historical trend
    // so the chart isn't just a single dot. Let's design it: if filter-time is empty, show the trend. If it's selected, 
    // we show the full trend but highlight the selected month, OR we filter it. Dynamic trend is best.
    const sortedMonths = Object.keys(monthlyMap).sort();
    const trendLabels = sortedMonths.map(convertTimeToDisplay);
    const trendVolumeHM = sortedMonths.map(m => monthlyMap[m].hm_vol);
    const trendVolumeHT = sortedMonths.map(m => monthlyMap[m].ht_vol);
    const trendPctGan = sortedMonths.map(m => monthlyMap[m].volume > 0 ? (monthlyMap[m].volume_gan / monthlyMap[m].volume) * 100 : 0);
    const trendPctGtc = sortedMonths.map(m => monthlyMap[m].volume > 0 ? (monthlyMap[m].volume_gtc / monthlyMap[m].volume) * 100 : 0);

    if (chartTrend) chartTrend.destroy();
    
    const ctxTrend = document.getElementById('chart-historical-trend').getContext('2d');
    chartTrend = new Chart(ctxTrend, {
        type: 'bar',
        data: {
            labels: trendLabels,
            datasets: [
                {
                    label: 'Sản lượng Hàng Mới (Cột)',
                    data: trendVolumeHM,
                    backgroundColor: 'rgba(99, 102, 241, 0.45)',
                    borderColor: 'rgba(99, 102, 241, 0.8)',
                    borderWidth: 1,
                    yAxisID: 'yVolume',
                    order: 3
                },
                {
                    label: 'Sản lượng Hàng Tồn (Cột)',
                    data: trendVolumeHT,
                    backgroundColor: 'rgba(245, 158, 11, 0.35)',
                    borderColor: 'rgba(245, 158, 11, 0.7)',
                    borderWidth: 1,
                    yAxisID: 'yVolume',
                    order: 4
                },
                {
                    label: 'Tỷ lệ Gán (%)',
                    data: trendPctGan,
                    type: 'line',
                    borderColor: '#10b981',
                    borderWidth: 3,
                    pointBackgroundColor: '#10b981',
                    pointHoverRadius: 6,
                    fill: false,
                    yAxisID: 'yQuality',
                    order: 1
                },
                {
                    label: 'Tỷ lệ GTC (%)',
                    data: trendPctGtc,
                    type: 'line',
                    borderColor: '#f43f5e',
                    borderWidth: 3,
                    pointBackgroundColor: '#f43f5e',
                    pointHoverRadius: 6,
                    fill: false,
                    yAxisID: 'yQuality',
                    order: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: { color: '#e5e7eb' }
                },
                yVolume: {
                    type: 'linear',
                    position: 'left',
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: { 
                        color: '#e5e7eb',
                        callback: function(value) { return value.toLocaleString('vi-VN'); }
                    },
                    title: {
                        display: true,
                        text: 'Sản Lượng (Đơn)',
                        color: '#e5e7eb'
                    }
                },
                yQuality: {
                    type: 'linear',
                    position: 'right',
                    min: 0,
                    max: 100,
                    grid: { drawOnChartArea: false }, // avoid grid overlap
                    ticks: { 
                        color: '#e5e7eb',
                        callback: function(value) { return value + '%'; }
                    },
                    title: {
                        display: true,
                        text: 'Chất Lượng (%)',
                        color: '#e5e7eb'
                    }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: '#ffffff', boxWidth: 15 }
                },
                tooltip: {
                    backgroundColor: '#121a2f',
                    titleColor: '#fff',
                    bodyColor: '#e5e7eb',
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1
                }
            }
        }
    });

    // ----------------------------------------------------
    // Chart 2: AM Performance Chart (Grouped Horizontal Bar)
    // ----------------------------------------------------
    const amMap = {};
    filteredData.forEach(item => {
        const am = item.am;
        if (!amMap[am]) {
            amMap[am] = { volume: 0, volume_gan: 0, volume_gtc: 0 };
        }
        amMap[am].volume += item.volume;
        amMap[am].volume_gan += item.volume_gan;
        amMap[am].volume_gtc += item.volume_gtc;
    });

    const amLabels = Object.keys(amMap);
    const amGans = amLabels.map(am => amMap[am].volume > 0 ? (amMap[am].volume_gan / amMap[am].volume) * 100 : 0);
    const amGtcs = amLabels.map(am => amMap[am].volume > 0 ? (amMap[am].volume_gtc / amMap[am].volume) * 100 : 0);

    if (chartAm) chartAm.destroy();
    
    const ctxAm = document.getElementById('chart-am-performance').getContext('2d');
    chartAm = new Chart(ctxAm, {
        type: 'bar',
        data: {
            labels: amLabels,
            datasets: [
                {
                    label: 'Tỷ lệ Gán (%)',
                    data: amGans,
                    backgroundColor: 'rgba(16, 185, 129, 0.85)',
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Tỷ lệ GTC (%)',
                    data: amGtcs,
                    backgroundColor: 'rgba(244, 63, 94, 0.85)',
                    borderColor: 'rgba(244, 63, 94, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    min: 0,
                    max: 100,
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: { 
                        color: '#e5e7eb',
                        callback: function(value) { return value + '%'; }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#e5e7eb' }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#ffffff', boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: '#121a2f',
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.raw.toFixed(1) + '%';
                        }
                    }
                }
            }
        }
    });

    // ----------------------------------------------------
    // Chart 3: Management Level Distribution (Pie / Donut)
    // ----------------------------------------------------
    const managerMap = {};
    filteredData.forEach(item => {
        const mgr = item.cap_quan_ly;
        if (!managerMap[mgr]) {
            managerMap[mgr] = 0;
        }
        managerMap[mgr] += item.volume;
    });

    const managerLabels = Object.keys(managerMap);
    const managerVolumes = Object.values(managerMap);

    if (chartManager) chartManager.destroy();
    
    const ctxManager = document.getElementById('chart-manager-distribution').getContext('2d');
    chartManager = new Chart(ctxManager, {
        type: 'doughnut',
        data: {
            labels: managerLabels,
            datasets: [{
                data: managerVolumes,
                backgroundColor: [
                    '#6366f1',
                    '#8b5cf6',
                    '#10b981',
                    '#f43f5e',
                    '#f59e0b',
                    '#06b6d4',
                    '#ec4899'
                ],
                borderWidth: 2,
                borderColor: '#0a0f1d'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { color: '#ffffff', boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: '#121a2f',
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1,
                    callbacks: {
                        label: function(context) {
                            const val = context.raw;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const pct = total > 0 ? (val / total * 100).toFixed(1) : 0;
                            return `${context.label}: ${val.toLocaleString('vi-VN')} đơn (${pct}%)`;
                        }
                    }
                }
            }
        }
    });

    // ----------------------------------------------------
    // Chart 4: AM GTC Trend (Line Chart)
    // ----------------------------------------------------
    if (chartAmGtcTrend) chartAmGtcTrend.destroy();

    const amTrendMap = {};
    const monthsSet = new Set();

    filteredData.forEach(item => {
        const t = item.sortableTime;
        if (!t) return;
        monthsSet.add(t);

        const am = item.am || 'Unknown';
        if (!amTrendMap[am]) {
            amTrendMap[am] = {};
        }
        if (!amTrendMap[am][t]) {
            amTrendMap[am][t] = { volume: 0, volume_gtc: 0 };
        }
        amTrendMap[am][t].volume += item.volume;
        amTrendMap[am][t].volume_gtc += item.volume_gtc;
    });

    const sortedTrendMonths = Array.from(monthsSet).sort();
    const amGtcTrendLabels = sortedTrendMonths.map(convertTimeToDisplay);

    const amColors = {
        'Cao Thị Thanh Thủy': '#10b981',
        'Trần Thị Nhung': '#6366f1',
        'Trần Công Hậu': '#f59e0b',
        'Trần Văn Phước': '#f43f5e',
        'default': '#8b5cf6'
    };
    const colorPalette = ['#10b981', '#6366f1', '#f59e0b', '#f43f5e', '#8b5cf6', '#06b6d4', '#ec4899'];
    let colorIdx = 0;

    const datasets = Object.keys(amTrendMap).map(am => {
        const data = sortedTrendMonths.map(month => {
            const cell = amTrendMap[am][month];
            if (!cell || cell.volume === 0) return null;
            return (cell.volume_gtc / cell.volume) * 100;
        });

        const color = amColors[am] || colorPalette[colorIdx++ % colorPalette.length];

        return {
            label: am,
            data: data,
            borderColor: color,
            backgroundColor: color + '20',
            borderWidth: 2.5,
            pointBackgroundColor: color,
            pointRadius: 4,
            tension: 0.2,
            spanGaps: true
        };
    });

    const ctxAmGtcTrend = document.getElementById('chart-am-gtc-trend').getContext('2d');
    chartAmGtcTrend = new Chart(ctxAmGtcTrend, {
        type: 'line',
        data: {
            labels: amGtcTrendLabels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: { color: '#e5e7eb' }
                },
                y: {
                    min: 0,
                    max: 100,
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: {
                        color: '#e5e7eb',
                        callback: function(value) { return value + '%'; }
                    },
                    title: {
                        display: true,
                        text: 'Tỷ lệ GTC (%)',
                        color: '#e5e7eb'
                    }
                }
            },
            plugins: {
                legend: {
                    position: 'top',
                    labels: { color: '#ffffff', boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: '#121a2f',
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1,
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ' + context.raw.toFixed(1) + '%';
                        }
                    }
                }
            }
        }
    });

    // ----------------------------------------------------
    // Chart 5: Warehouse GTC (Horizontal Bar Chart)
    // ----------------------------------------------------
    if (chartWarehouseGtc) chartWarehouseGtc.destroy();

    const whMap = {};
    filteredData.forEach(item => {
        const wh = item.chi_tiet;
        if (!wh) return;
        if (!whMap[wh]) {
            whMap[wh] = { volume: 0, volume_gtc: 0 };
        }
        whMap[wh].volume += item.volume;
        whMap[wh].volume_gtc += item.volume_gtc;
    });

    let whList = Object.keys(whMap)
        .map(wh => ({
            name: wh,
            volume: whMap[wh].volume,
            gtc: whMap[wh].volume > 0 ? (whMap[wh].volume_gtc / whMap[wh].volume) * 100 : 0
        }))
        .filter(w => w.volume >= 100);

    if (warehouseGtcDirection === 'top') {
        whList.sort((a, b) => b.gtc - a.gtc);
    } else {
        whList.sort((a, b) => a.gtc - b.gtc);
    }

    const topWhs = whList.slice(0, 10);
    const whLabels = topWhs.map(w => {
        let displayName = w.name;
        if (displayName.startsWith('Điểm lấy hàng ')) {
            displayName = displayName.substring('Điểm lấy hàng '.length);
        }
        if (displayName.length > 30) {
            displayName = displayName.substring(0, 27) + '...';
        }
        return displayName;
    });
    const whValues = topWhs.map(w => w.gtc);

    const whBarColor = warehouseGtcDirection === 'top' ? 'rgba(16, 185, 129, 0.85)' : 'rgba(244, 63, 94, 0.85)';
    const whBorderColor = warehouseGtcDirection === 'top' ? 'rgba(16, 185, 129, 1)' : 'rgba(244, 63, 94, 1)';

    const ctxWhGtc = document.getElementById('chart-warehouse-gtc').getContext('2d');
    chartWarehouseGtc = new Chart(ctxWhGtc, {
        type: 'bar',
        data: {
            labels: whLabels,
            datasets: [{
                label: warehouseGtcDirection === 'top' ? 'Top 10 GTC cao nhất (%)' : 'Top 10 GTC thấp nhất (%)',
                data: whValues,
                backgroundColor: whBarColor,
                borderColor: whBorderColor,
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    min: 0,
                    max: 100,
                    grid: { color: 'rgba(255, 255, 255, 0.08)' },
                    ticks: {
                        color: '#e5e7eb',
                        callback: function(value) { return value + '%'; }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#e5e7eb' }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#ffffff', boxWidth: 12 }
                },
                tooltip: {
                    backgroundColor: '#121a2f',
                    borderColor: 'rgba(255, 255, 255, 0.08)',
                    borderWidth: 1,
                    callbacks: {
                        label: function(context) {
                            const idx = context.dataIndex;
                            const origWh = topWhs[idx];
                            return [
                                `Tỷ lệ GTC: ${context.raw.toFixed(1)}%`,
                                `Tổng sản lượng: ${origWh.volume.toLocaleString('vi-VN')} đơn`
                            ];
                        }
                    }
                }
            }
        }
    });
}

// Toast notification helper
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast-message');
    const textSpan = document.getElementById('toast-text');
    
    toast.className = 'toast'; // reset classes
    if (type === 'danger') {
        toast.classList.add('danger');
        toast.querySelector('span').textContent = '❌';
    } else {
        toast.querySelector('span').textContent = '✔️';
    }
    
    textSpan.textContent = message;
    toast.classList.add('show');

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Trigger initial load on page load
window.addEventListener('DOMContentLoaded', init);
