// Constants and initial state
var STORAGE_KEY = 'expenses_v1';
var CATEGORIES = ['Fuel', 'Food', 'Travel', 'Shopping'];

var appState = {
    expenses: [],
    filtered: [],
    sort: { by: 'date', dir: 'desc' },
    filters: { range: 'all', category: 'all', search: '' },
    editingId: null,
    charts: { week: null, month: null }
};

// ---------- Storage helpers ----------
function loadExpenses() {
    try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        var parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(function (e) {
            return e && typeof e.id === 'string' && typeof e.date === 'string' && typeof e.amount === 'number' && CATEGORIES.indexOf(e.category) !== -1;
        });
    } catch (e) {
        console.warn('Failed to parse storage, resetting.', e);
        return [];
    }
}

function saveExpenses(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function generateId() {
    return 'e_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function addExpense(expense) {
    appState.expenses.push(expense);
    saveExpenses(appState.expenses);
}

function updateExpense(id, changes) {
    var idx = appState.expenses.findIndex(function (e) { return e.id === id; });
    if (idx >= 0) {
        appState.expenses[idx] = Object.assign({}, appState.expenses[idx], changes);
        saveExpenses(appState.expenses);
    }
}

function deleteExpense(id) {
    appState.expenses = appState.expenses.filter(function (e) { return e.id !== id; });
    saveExpenses(appState.expenses);
}

// ---------- Utilities ----------
function toCurrency(n) {
    var val = Number.isFinite(n) ? n : 0;
    return val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseISO(dateStr) {
    var parts = dateStr.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function formatISO(d) {
    var yyyy = d.getFullYear();
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd;
}

function getStartOfWeek(d) {
    var day = d.getDay(); // 0 Sun - 6 Sat
    var diff = (day === 0 ? -6 : 1) - day; // make Monday first
    var start = new Date(d);
    start.setDate(d.getDate() + diff);
    start.setHours(0, 0, 0, 0);
    return start;
}

function getEndOfWeek(d) {
    var start = getStartOfWeek(d);
    var end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return end;
}

function getCurrentWeekRange() {
    var now = new Date();
    return { start: getStartOfWeek(now), end: getEndOfWeek(now) };
}

function getCurrentMonthRange() {
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), 1);
    var end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start: start, end: end };
}

// ---------- Filters ----------
function applyFilters() {
    var list = appState.expenses.slice();
    // Range filter
    if (appState.filters.range !== 'all') {
        var range = appState.filters.range === 'week' ? getCurrentWeekRange() : getCurrentMonthRange();
        list = list.filter(function (e) {
            var d = parseISO(e.date);
            return d >= range.start && d <= range.end;
        });
    }
    // Category filter
    if (appState.filters.category && appState.filters.category !== 'all') {
        list = list.filter(function (e) { return e.category === appState.filters.category; });
    }
    // Search filter
    var q = appState.filters.search.trim().toLowerCase();
    if (q) {
        list = list.filter(function (e) { return (e.note || '').toLowerCase().indexOf(q) !== -1; });
    }
    // Sorting
    var by = appState.sort.by, dir = appState.sort.dir;
    list.sort(function (a, b) {
        var cmp;
        if (by === 'amount') cmp = a.amount - b.amount; else cmp = parseISO(a.date) - parseISO(b.date);
        return dir === 'asc' ? cmp : -cmp;
    });
    appState.filtered = list;
}

function computeTotals(list) {
    var sum = list.reduce(function (acc, e) { return acc + e.amount; }, 0);
    return { count: list.length, sum: sum };
}

// ---------- Rendering ----------
function renderCardList() {
    var listContainer = document.getElementById('expensesList');
    listContainer.innerHTML = '';
    
    if (appState.filtered.length === 0) {
        var emptyCard = document.createElement('div');
        emptyCard.className = 'expense-card empty-state';
        var emptyText = document.createElement('div');
        emptyText.className = 'empty-state-text';
        emptyText.textContent = 'No expenses found.';
        emptyCard.appendChild(emptyText);
        listContainer.appendChild(emptyCard);
    } else {
        appState.filtered.forEach(function (e) {
            var card = document.createElement('div');
            card.className = 'expense-card';

            // Date
            var dateDiv = document.createElement('div');
            dateDiv.className = 'expense-date';
            dateDiv.textContent = e.date;

            // Info (Category + Note)
            var infoDiv = document.createElement('div');
            infoDiv.className = 'expense-info';
            
            var categoryDiv = document.createElement('div');
            categoryDiv.className = 'expense-category';
            var badge = document.createElement('span');
            badge.className = 'category-badge ' + e.category.toLowerCase();
            categoryDiv.appendChild(badge);
            categoryDiv.appendChild(document.createTextNode(e.category));
            
            if (e.note) {
                var noteDiv = document.createElement('div');
                noteDiv.className = 'expense-note';
                noteDiv.textContent = e.note;
                infoDiv.appendChild(noteDiv);
            }
            
            infoDiv.insertBefore(categoryDiv, infoDiv.firstChild);

            // Amount
            var amountDiv = document.createElement('div');
            amountDiv.className = 'expense-amount';
            amountDiv.textContent = toCurrency(e.amount);

            // Actions
            var actionsDiv = document.createElement('div');
            actionsDiv.className = 'expense-actions';

            var editBtn = document.createElement('button');
            editBtn.textContent = 'Edit';
            editBtn.className = 'action-btn secondary';
            editBtn.addEventListener('click', function (evt) {
                evt.stopPropagation();
                beginEdit(e);
            });

            var delBtn = document.createElement('button');
            delBtn.textContent = 'Delete';
            delBtn.className = 'action-btn danger';
            delBtn.addEventListener('click', function (evt) {
                evt.stopPropagation();
                onDelete(e.id);
            });

            actionsDiv.appendChild(editBtn);
            actionsDiv.appendChild(delBtn);

            card.appendChild(dateDiv);
            card.appendChild(infoDiv);
            card.appendChild(amountDiv);
            card.appendChild(actionsDiv);
            listContainer.appendChild(card);
        });
    }

    var totals = computeTotals(appState.filtered);
    document.getElementById('tableTotal').textContent = toCurrency(totals.sum);
    document.getElementById('tableCount').textContent = totals.count + ' items';
    document.getElementById('resultsCount').textContent = totals.count + ' items';
    document.getElementById('resultsTotal').textContent = 'Total: ' + toCurrency(totals.sum);
}

// ---------- Charts ----------
function computeWeekByDay(expenses) {
    var range = getCurrentWeekRange();
    var sums = [0, 0, 0, 0, 0, 0, 0]; // Mon..Sun mapped to 0..6
    expenses.forEach(function (e) {
        var d = parseISO(e.date);
        if (d >= range.start && d <= range.end) {
            var wd = d.getDay(); // 0..6 (Sun..Sat)
            var idx = (wd === 0) ? 6 : wd - 1; // map to Mon=0..Sun=6
            sums[idx] += e.amount;
        }
    });
    return sums;
}

function computeMonthByCategory(expenses) {
    var range = getCurrentMonthRange();
    var map = { Fuel: 0, Food: 0, Travel: 0, Shopping: 0 };
    expenses.forEach(function (e) {
        var d = parseISO(e.date);
        if (d >= range.start && d <= range.end) {
            map[e.category] += e.amount;
        }
    });
    return map;
}

function renderWeekChart() {
    var ctx = document.getElementById('weekChart').getContext('2d');
    var data = computeWeekByDay(appState.expenses);
    if (appState.charts.week) appState.charts.week.destroy();
    appState.charts.week = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            datasets: [{
                label: 'Amount',
                data: data,
                backgroundColor: 'rgba(99, 102, 241, 0.6)',
                borderColor: 'rgba(99, 102, 241, 0.8)',
                borderWidth: 2,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { 
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    titleColor: '#000000',
                    bodyColor: '#000000',
                    borderColor: 'rgba(0, 0, 0, 0.2)',
                    borderWidth: 1,
                    padding: 12,
                    titleFont: { size: 14, weight: '600' },
                    bodyFont: { size: 13 }
                }
            },
            scales: { 
                y: { 
                    beginAtZero: true,
                    ticks: { color: '#000000' },
                    grid: { color: 'rgba(0, 0, 0, 0.1)' }
                },
                x: {
                    ticks: { color: '#000000' },
                    grid: { color: 'rgba(0, 0, 0, 0.1)' }
                }
            }
        }
    });
}

function renderMonthChart() {
    var container = document.getElementById('monthChart');
    var map = computeMonthByCategory(appState.expenses);
    
    // Calculate total for percentage
    var total = CATEGORIES.reduce(function(sum, cat) { return sum + map[cat]; }, 0);
    
    // Clear container
    container.innerHTML = '';
    
    // Category colors
    var categoryColors = {
        'Fuel': 'rgba(245, 158, 11, 0.8)',
        'Food': 'rgba(16, 185, 129, 0.8)',
        'Travel': 'rgba(59, 130, 246, 0.8)',
        'Shopping': 'rgba(236, 72, 153, 0.8)'
    };
    
    var categoryBorders = {
        'Fuel': 'rgba(245, 158, 11, 1)',
        'Food': 'rgba(16, 185, 129, 1)',
        'Travel': 'rgba(59, 130, 246, 1)',
        'Shopping': 'rgba(236, 72, 153, 1)'
    };
    
    // Create category items
    CATEGORIES.forEach(function(category) {
        var amount = map[category];
        var percentage = total > 0 ? (amount / total * 100) : 0;
        
        var categoryItem = document.createElement('div');
        categoryItem.className = 'month-category-item';
        
        var categoryHeader = document.createElement('div');
        categoryHeader.className = 'month-category-header';
        
        var categoryName = document.createElement('div');
        categoryName.className = 'month-category-name';
        var badge = document.createElement('span');
        badge.className = 'category-badge ' + category.toLowerCase();
        categoryName.appendChild(badge);
        categoryName.appendChild(document.createTextNode(category));
        
        var categoryAmount = document.createElement('div');
        categoryAmount.className = 'month-category-amount';
        categoryAmount.textContent = toCurrency(amount);
        
        categoryHeader.appendChild(categoryName);
        categoryHeader.appendChild(categoryAmount);
        
        var progressBar = document.createElement('div');
        progressBar.className = 'month-category-progress';
        
        var progressFill = document.createElement('div');
        progressFill.className = 'month-category-progress-fill';
        progressFill.style.width = percentage + '%';
        progressFill.style.backgroundColor = categoryColors[category];
        progressFill.style.borderColor = categoryBorders[category];
        
        progressBar.appendChild(progressFill);
        
        categoryItem.appendChild(categoryHeader);
        categoryItem.appendChild(progressBar);
        
        container.appendChild(categoryItem);
    });
    
    // Store reference (no longer a chart object)
    appState.charts.month = null;
}

function renderAll() {
    applyFilters();
    renderCardList();
    renderWeekChart();
    renderMonthChart();
}

// ---------- Form / CRUD ----------
function beginEdit(expense) {
    appState.editingId = expense.id;
    document.getElementById('date').value = expense.date;
    document.getElementById('amount').value = String(expense.amount);
    document.getElementById('category').value = expense.category;
    document.getElementById('note').value = expense.note || '';
    document.getElementById('submitBtn').textContent = 'Update Expense';
    document.getElementById('cancelEditBtn').hidden = false;
}

function resetForm() {
    var form = document.getElementById('expenseForm');
    form.reset();
    // Set date to today
    var today = new Date();
    var yyyy = today.getFullYear();
    var mm = String(today.getMonth() + 1).padStart(2, '0');
    var dd = String(today.getDate()).padStart(2, '0');
    document.getElementById('date').value = yyyy + '-' + mm + '-' + dd;
    document.getElementById('submitBtn').textContent = 'Add Expense';
    document.getElementById('cancelEditBtn').hidden = true;
    appState.editingId = null;
}

function onDelete(id) {
    if (confirm('Delete this expense?')) {
        deleteExpense(id);
        renderAll();
    }
}

function onSubmit(e) {
    e.preventDefault();
    var date = document.getElementById('date').value;
    var amountStr = document.getElementById('amount').value;
    var category = document.getElementById('category').value;
    var note = document.getElementById('note').value.trim();

    var amount = parseFloat(amountStr);
    if (!date || !isFinite(amount) || amount < 0 || CATEGORIES.indexOf(category) === -1) {
        alert('Please provide a valid date, amount, and category.');
        return;
    }

    if (appState.editingId) {
        updateExpense(appState.editingId, { date: date, amount: amount, category: category, note: note });
        resetForm();
    } else {
        addExpense({ id: generateId(), date: date, amount: amount, category: category, note: note });
        resetForm();
    }
    renderAll();
}

// ---------- Filters wiring ----------
function onRangeClick(evt) {
    var btn = evt.currentTarget;
    var range = btn.getAttribute('data-range');
    appState.filters.range = range;
    document.querySelectorAll('.range-btn').forEach(function (b) { b.classList.remove('active'); });
    btn.classList.add('active');
    renderAll();
}

function onCategoryFilterChange() {
    var select = document.getElementById('categoryFilter');
    appState.filters.category = select.value;
    renderAll();
}

function onSearchInput() {
    var val = document.getElementById('searchInput').value || '';
    appState.filters.search = val;
    renderAll();
}

function onClearFilters() {
    appState.filters.range = 'all';
    appState.filters.category = 'all';
    appState.filters.search = '';
    document.querySelectorAll('.range-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-range') === 'all');
    });
    document.getElementById('categoryFilter').value = 'all';
    document.getElementById('searchInput').value = '';
    renderAll();
}

// ---------- Sorting ----------
function onSortClick(e) {
    var key = e.currentTarget.getAttribute('data-sort');
    if (!key) return;
    if (appState.sort.by === key) {
        appState.sort.dir = appState.sort.dir === 'asc' ? 'desc' : 'asc';
    } else {
        appState.sort.by = key;
        appState.sort.dir = key === 'amount' ? 'desc' : 'desc';
    }
    // Update button states
    document.querySelectorAll('.sort-btn').forEach(function (btn) {
        btn.classList.remove('active');
        if (btn.getAttribute('data-sort') === key) {
            btn.classList.add('active');
        }
    });
    renderAll();
}

// ---------- Export ----------
function exportJson() {
    if (typeof window.jspdf === 'undefined') {
        alert('PDF library not loaded. Please refresh the page.');
        return;
    }
    
    var { jsPDF } = window.jspdf;
    var doc = new jsPDF();
    
    // Title
    doc.setFontSize(18);
    doc.text('Expense Report', 14, 20);
    
    // Date
    doc.setFontSize(10);
    var today = new Date();
    var dateStr = today.toLocaleDateString();
    doc.text('Generated: ' + dateStr, 14, 30);
    
    // Table headers
    var startY = 40;
    var lineHeight = 8;
    var pageHeight = doc.internal.pageSize.height;
    var margin = 14;
    var tableTop = startY;
    
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text('Date', margin, tableTop);
    doc.text('Category', margin + 40, tableTop);
    doc.text('Amount', margin + 90, tableTop);
    doc.text('Note', margin + 140, tableTop);
    
    // Table data
    doc.setFont(undefined, 'normal');
    doc.setFontSize(10);
    var currentY = tableTop + lineHeight;
    
    // Sort expenses by date (newest first)
    var sortedExpenses = appState.expenses.slice().sort(function(a, b) {
        return parseISO(b.date) - parseISO(a.date);
    });
    
    sortedExpenses.forEach(function(expense) {
        // Check if we need a new page
        if (currentY > pageHeight - 20) {
            doc.addPage();
            currentY = margin;
        }
        
        doc.text(expense.date, margin, currentY);
        doc.text(expense.category, margin + 40, currentY);
        doc.text(toCurrency(expense.amount), margin + 90, currentY);
        doc.text(expense.note || '-', margin + 140, currentY);
        currentY += lineHeight;
    });
    
    // Total
    var total = sortedExpenses.reduce(function(sum, e) { return sum + e.amount; }, 0);
    currentY += lineHeight;
    if (currentY > pageHeight - 20) {
        doc.addPage();
        currentY = margin;
    }
    doc.setFont(undefined, 'bold');
    doc.text('Total: ' + toCurrency(total), margin + 90, currentY);
    
    // Save PDF
    doc.save('expenses.pdf');
}

// ---------- Init ----------
function init() {
    appState.expenses = loadExpenses();

    document.getElementById('expenseForm').addEventListener('submit', onSubmit);
    document.getElementById('cancelEditBtn').addEventListener('click', resetForm);

    document.querySelectorAll('.range-btn').forEach(function (btn) {
        btn.addEventListener('click', onRangeClick);
    });
    document.getElementById('categoryFilter').addEventListener('change', onCategoryFilterChange);
    document.getElementById('searchInput').addEventListener('input', onSearchInput);
    document.getElementById('clearFiltersBtn').addEventListener('click', onClearFilters);

    document.querySelectorAll('.sort-btn[data-sort]')
        .forEach(function (btn) { btn.addEventListener('click', onSortClick); });

    document.getElementById('exportBtn').addEventListener('click', exportJson);

    renderAll();
}

document.addEventListener('DOMContentLoaded', init);



