const API = location.port === '3000' ? '/api' : 'http://localhost:3000/api';
const $ = s => document.querySelector(s);
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const when = d => new Date(d).toLocaleString('en-IN');
async function api(path, method, body) {
  const r = await fetch(API + path, method ? {method, headers: {'Content-Type': 'application/json'}, body: body && JSON.stringify(body)} : undefined);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}
addEventListener('unhandledrejection', e => alert(e.reason.message || e.reason));

function bars(sel, rows, money = true) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  $(sel).innerHTML = rows.map(([l, v]) => `<div class="bar-row"><span>${esc(l)}</span><div class="bar"><i style="width:${v / max * 100}%"></i></div><b>${money ? inr(v) : v}</b></div>`).join('') || '<p class="muted">No data yet</p>';
}

async function dashboard() {
  const d = await api('/dashboard');
  $('#k-rev').textContent = inr(d.todayRevenue);
  $('#k-ord').textContent = d.totalOrders;
  $('#k-prod').textContent = d.totalProducts;
  $('#k-low').textContent = d.lowStockItems;
  $('#recent').innerHTML = d.recentTransactions.map(t => `<tr><td>${esc(t.InvoiceNo)}</td><td>${esc(t.CustomerName)}</td><td>${when(t.SaleDate)}</td><td>${inr(t.Total)}</td></tr>`).join('') || '<tr><td colspan="4">No sales yet</td></tr>';
  bars('#monthly', d.monthlySales.map(m => [m.month, m.revenue]));
}

let cart = [], prods = [];
async function billing() {
  prods = await api('/products');
  const cs = await api('/customers');
  $('#cust').innerHTML = cs.map(c => `<option value="${c.CustomerId}">${esc(c.Name)}</option>`).join('');
  drawProd(); drawCart();
}
function drawProd() {
  const q = $('#psearch').value.toLowerCase();
  $('#plist').innerHTML = prods.filter(p => p.Name.toLowerCase().includes(q)).map(p =>
    `<div class="item"><div><b>${esc(p.Name)}</b><small>${inr(p.Price)} · stock ${p.Stock}</small></div><button ${p.Stock < 1 ? 'disabled' : ''} onclick="add(${p.ProductId})">Add</button></div>`).join('');
}
function add(id) {
  const p = prods.find(x => x.ProductId === id), l = cart.find(x => x.id === id);
  if (l) { if (l.qty < p.Stock) l.qty++; } else cart.push({id, name: p.Name, price: p.Price, qty: 1});
  drawCart();
}
function qty(id, d) {
  const l = cart.find(x => x.id === id);
  l.qty += d;
  if (l.qty < 1) cart = cart.filter(x => x.id !== id);
  drawCart();
}
function drawCart() {
  const sub = cart.reduce((s, l) => s + l.price * l.qty, 0);
  const disc = Math.min(+$('#disc').value || 0, sub), tax = (sub - disc) * 0.18;
  $('#cart').innerHTML = cart.map(l => `<div class="item"><div><b>${esc(l.name)}</b><small>${inr(l.price)} × ${l.qty}</small></div><span><button onclick="qty(${l.id},-1)">−</button> <button onclick="qty(${l.id},1)">+</button></span></div>`).join('') || '<p class="muted">Cart is empty</p>';
  $('#totals').innerHTML = `Subtotal: ${inr(sub)}<br>GST (18%): ${inr(tax)}<br><b>Total: ${inr(sub - disc + tax)}</b>`;
}
async function checkout() {
  if (!cart.length) return alert('Cart is empty');
  const r = await api('/sales', 'POST', {customerId: +$('#cust').value || null, paymentMethod: $('#pay').value, discount: +$('#disc').value || 0, items: cart.map(l => ({productId: l.id, quantity: l.qty}))});
  alert('Sale complete!\nInvoice: ' + r.sale.InvoiceNo + '\nTotal: ' + inr(r.sale.Total));
  cart = []; $('#disc').value = 0; billing();
}

async function products() {
  const ps = await api('/products');
  $('#ptable').innerHTML = ps.map(p => `<tr><td>${esc(p.Name)}</td><td>${esc(p.Category)}</td><td>${inr(p.Price)}</td><td class="${p.Stock <= p.ReorderLevel ? 'low' : ''}">${p.Stock}</td><td><button class="del" onclick="delProd(${p.ProductId})">Delete</button></td></tr>`).join('');
}
async function saveProduct(e) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  await api('/products', 'POST', {name: d.name, category: d.category, price: +d.price, stock: +d.stock});
  e.target.reset(); products();
}
async function delProd(id) { if (confirm('Delete this product?')) { await api('/products/' + id, 'DELETE'); products(); } }

async function customers() {
  const cs = await api('/customers');
  $('#ctable').innerHTML = cs.map(c => `<tr><td>${esc(c.Name)}</td><td>${esc(c.Phone)}</td><td>${esc(c.Email)}</td><td>${c.OrderCount}</td><td>${inr(c.TotalSpent)}</td><td><button class="del" onclick="delCust(${c.CustomerId})">Delete</button></td></tr>`).join('');
}
async function saveCustomer(e) {
  e.preventDefault();
  await api('/customers', 'POST', Object.fromEntries(new FormData(e.target)));
  e.target.reset(); customers();
}
async function delCust(id) { if (confirm('Delete this customer?')) { await api('/customers/' + id, 'DELETE'); customers(); } }

async function sales() {
  const ss = await api('/sales?search=' + encodeURIComponent($('#ssearch').value));
  $('#stable').innerHTML = ss.map(s => `<tr><td>${esc(s.InvoiceNo)}</td><td>${esc(s.CustomerName)}</td><td>${when(s.SaleDate)}</td><td>${esc(s.PaymentMethod)}</td><td>${inr(s.Total)}</td></tr>`).join('') || '<tr><td colspan="5">No sales yet</td></tr>';
}

async function analytics() {
  const [s, m, t, c] = await Promise.all([api('/analytics/summary'), api('/analytics/monthly'), api('/analytics/top-products'), api('/analytics/by-category')]);
  const k = (l, v) => `<div class="card"><p class="muted">${l}</p><div class="big">${v}</div></div>`;
  $('#asum').innerHTML = k('Total Revenue', inr(s.totalRevenue)) + k('Total Orders', s.totalOrders) + k('Avg Order Value', inr(s.avgOrderValue)) + k('Gross Profit', inr(s.grossProfit));
  bars('#amonthly', m.map(x => [x.month, x.revenue]));
  bars('#atop', t.map(x => [x.Name, x.unitsSold]), false);
  bars('#acat', c.map(x => [x.category, x.revenue]));
}

const pages = {dashboard, billing, products, customers, sales, analytics};
const titles = {dashboard: 'Dashboard', billing: 'Billing / POS', products: 'Products', customers: 'Customers', sales: 'Sales History', analytics: 'Analytics'};
function show(p) {
  document.querySelectorAll('.page').forEach(e => e.hidden = e.id !== p);
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.page === p));
  $('#title').textContent = titles[p];
  pages[p]();
}
document.querySelectorAll('.nav a').forEach(a => a.onclick = () => show(a.dataset.page));
show('dashboard');