const KEY = "africano_erp_v1";
const USERS_KEY = "africano_users";
const CURRENT_USER_KEY = "africano_current";
const THEME_KEY = "africano_theme";

const ROLES = { iron:"🔥 مكوة", machine:"⚙️ مكن", floor:"🏠 أرضية", overlock:"🧵 أوفر" };
const DAY_NAMES = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];

// ============================================================
// ============ إدارة التاريخ (توقيت القاهرة) ============
// ============================================================
function dateToLocalStr(d){
  if (!d) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(d);
  const y = parts.find(p => p.type === "year").value;
  const m = parts.find(p => p.type === "month").value;
  const day = parts.find(p => p.type === "day").value;
  return `${y}-${m}-${day}`;
}
function today(){ return dateToLocalStr(new Date()); }
function cairoMidnight(dateStr){
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
}
function daysDiff(ds){ 
  if (!ds) return null;
  return Math.round((cairoMidnight(ds).getTime() - cairoMidnight(today()).getTime()) / 86400000);
}

// ============================================================
// ============ البيانات (بدون weeklyPay) ============
// ============================================================
let data = {
  users:[], products:[], cuts:[],
  pieceWork:[], advances:[], payments:[],
  attendance:[],
  nextId:{user:1,prod:1,cut:1,work:1,adv:1,pay:1}
};

let dashChart = null;
let confirmCb = null;
let currentWeekStart = null;
let editContext = { type: null, id: null };
let customSaveHandler = null;

function save(){ localStorage.setItem(KEY, JSON.stringify(data)); }
function load(){ const s = localStorage.getItem(KEY); if(s){ try{ data = JSON.parse(s); }catch(e){} } }
function fmt(n){ n = Number(n)||0; return Math.round(n).toLocaleString("en-US"); }

function toast(msg, type="success"){ 
  const t = document.getElementById("toast"); 
  if (!t) return;
  const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
  t.innerHTML = `<span style="font-size:18px">${icons[type] || ""}</span><span>${msg}</span>`;
  t.className = "toast " + type + " show"; 
  setTimeout(()=>t.classList.remove("show"), 2800); 
}

// ============================================================
// ============ تسجيل الدخول ============
// ============================================================
function loadUsers(){
  const s = localStorage.getItem(USERS_KEY);
  if (s) {
    try {
      const arr = JSON.parse(s);
      if (Array.isArray(arr) && arr.length) return arr;
    } catch(e){}
  }
  const defaultUser = { id: 1, username: "africano", fullName: "مدير أفريكانو", password: "2711#", role: "admin", active: true };
  localStorage.setItem(USERS_KEY, JSON.stringify([defaultUser]));
  return [defaultUser];
}
function currentUser(){ return { id: 1, username: "africano", fullName: "مدير أفريكانو", role: "admin", active: true }; }

function doLogin(){
  const pass = document.getElementById("pwInput").value;
  const errBox = document.getElementById("loginErr");
  if (!pass) { errBox.textContent = "❌ أدخل كلمة السر"; errBox.style.display = "block"; return; }
  if (pass !== "2711#") {
    errBox.textContent = "❌ كلمة السر غير صحيحة";
    errBox.style.display = "block";
    document.getElementById("pwInput").value = "";
    return;
  }
  errBox.style.display = "none";
  sessionStorage.setItem(CURRENT_USER_KEY, "1");
  document.getElementById("login").style.display = "none";
  document.getElementById("app").style.display = "block";
  load();
  renderAll();
  updateUserBadge();
  toast(`أهلاً بك في أفريكانو 👋`);
}

function logout(){ 
  if (!confirm("هل تريد الخروج من النظام؟")) return;
  sessionStorage.removeItem(CURRENT_USER_KEY);
  window.location.replace(window.location.pathname + "?logout=" + Date.now());
}

(function checkLogoutParam() {
  if (window.location.search.includes("logout=")) {
    sessionStorage.removeItem(CURRENT_USER_KEY);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
})();

function updateUserBadge(){
  const u = currentUser();
  const nameEl = document.getElementById("userName");
  const roleEl = document.getElementById("userRole");
  const avatarEl = document.getElementById("userAvatar");
  if (nameEl) nameEl.textContent = u.fullName || u.username;
  if (roleEl) roleEl.textContent = "👑 مدير";
  if (avatarEl) avatarEl.textContent = ((u.fullName || u.username) || "A").trim().charAt(0).toUpperCase();
}

// ============================================================
// ============ الثيم ============
// ============================================================
function toggleTheme(){
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem(THEME_KEY, next);
  if (dashChart) drawDashChart();
}
(function(){ 
  const t = localStorage.getItem(THEME_KEY) || "light"; 
  document.documentElement.setAttribute("data-theme", t); 
})();

function toggleSidebar(){ document.getElementById("sidebar").classList.toggle("open"); }

// ============================================================
// ============ محرك التعديل ============
// ============================================================
function openEditModal(title, html, type, id) {
  editContext = { type, id };
  document.getElementById("editModalTitle").textContent = "✏️ " + title;
  document.getElementById("editModalBody").innerHTML = html;
  document.getElementById("editModalBg").classList.add("show");
}
function closeEditModal() {
  document.getElementById("editModalBg").classList.remove("show");
  editContext = { type: null, id: null };
  customSaveHandler = null;
}

function saveEdit() {
  if (typeof customSaveHandler === "function") { const fn = customSaveHandler; customSaveHandler = null; fn(); return; }
  const { type, id } = editContext;
  if (!type) return;
  try {
    if (type === "user") {
      const u = data.users.find(x => x.id === id);
      u.name = document.getElementById("edit-user-name").value.trim();
      u.role = document.getElementById("edit-user-role").value;
      if (u.role === "floor" || u.role === "overlock") {
        u.weekly_rate = Number(document.getElementById("edit-user-rate").value) || 0;
      } else { delete u.weekly_rate; }
    } else if (type === "product") {
      const p = data.products.find(x => x.id === id);
      p.name = document.getElementById("edit-prod-name").value.trim();
      p.price_iron = Number(document.getElementById("edit-prod-iron").value) || 0;
      p.price_machine = Number(document.getElementById("edit-prod-machine").value) || 0;
    } else if (type === "cut") {
      const c = data.cuts.find(x => x.id === id);
      c.name = document.getElementById("edit-cut-name").value.trim();
      c.product_id = Number(document.getElementById("edit-cut-product").value);
      c.qty = Number(document.getElementById("edit-cut-qty").value) || c.qty;
      c.date = document.getElementById("edit-cut-date").value;
      c.note = document.getElementById("edit-cut-note").value;
    } else if (type === "work") {
      const w = data.pieceWork.find(x => x.id === id);
      w.qty = Number(document.getElementById("edit-work-qty").value) || w.qty;
      w.color = document.getElementById("edit-work-color").value || null;
      w.price = Number(document.getElementById("edit-work-price").value) || w.price;
      w.total = w.qty * w.price;
    } else if (type === "advance") {
      const a = data.advances.find(x => x.id === id);
      a.amount = Number(document.getElementById("edit-adv-amount").value) || a.amount;
      a.note = document.getElementById("edit-adv-note").value;
    } else if (type === "payment") {
      const p = data.payments.find(x => x.id === id);
      p.amount = Number(document.getElementById("edit-pay-amount").value) || p.amount;
      p.note = document.getElementById("edit-pay-note").value;
    }
    save(); renderAll(); closeEditModal();
    toast("تم حفظ التعديل ✅");
  } catch (err) { console.error(err); toast("حدث خطأ في التعديل", "error"); }
}

function editUser(id) {
  const u = data.users.find(x => x.id === id);
  const html = `
    <label>الاسم</label>
    <input id="edit-user-name" value="${u.name}">
    <label>الدور</label>
    <select id="edit-user-role" onchange="document.getElementById('edit-user-rate-wrap').style.display=(this.value==='floor'||this.value==='overlock')?'block':'none'">
      <option value="iron" ${u.role==='iron'?'selected':''}>🔥 مكوة</option>
      <option value="machine" ${u.role==='machine'?'selected':''}>⚙️ مكن</option>
      <option value="floor" ${u.role==='floor'?'selected':''}>🏠 أرضية</option>
      <option value="overlock" ${u.role==='overlock'?'selected':''}>🧵 أوفر</option>
    </select>
    <div id="edit-user-rate-wrap" style="display:${u.role==='floor'||u.role==='overlock'?'block':'none'}">
      <label>الأجر الأسبوعي</label>
      <input type="number" id="edit-user-rate" value="${u.weekly_rate || 0}">
    </div>
  `;
  openEditModal("تعديل عضو الفريق", html, "user", id);
}
function editProduct(id) {
  const p = data.products.find(x => x.id === id);
  const html = `
    <label>اسم الصنف</label>
    <input id="edit-prod-name" value="${p.name}">
    <label>سعر المكوة</label>
    <input type="number" id="edit-prod-iron" value="${p.price_iron}">
    <label>سعر المكن</label>
    <input type="number" id="edit-prod-machine" value="${p.price_machine}">
  `;
  openEditModal("تعديل الصنف", html, "product", id);
}
function editCut(id) {
  const c = data.cuts.find(x => x.id === id);
  const prodOpts = data.products.map(p => `<option value="${p.id}" ${p.id===c.product_id?'selected':''}>${p.name}</option>`).join('');
  const html = `
    <label>اسم القصة</label>
    <input id="edit-cut-name" value="${c.name}">
    <label>الصنف</label>
    <select id="edit-cut-product">${prodOpts}</select>
    <label>العدد</label>
    <input type="number" id="edit-cut-qty" value="${c.qty}">
    <label>التاريخ</label>
    <input type="date" id="edit-cut-date" value="${c.date || ''}">
    <label>ملاحظات</label>
    <input id="edit-cut-note" value="${c.note || ''}">
  `;
  openEditModal("تعديل القصة", html, "cut", id);
}
function editWork(id) {
  const w = data.pieceWork.find(x => x.id === id);
  const html = `
    <label>العدد</label>
    <input type="number" id="edit-work-qty" value="${w.qty}">
    <label>اللون</label>
    <input id="edit-work-color" value="${w.color || ''}">
    <label>السعر</label>
    <input type="number" id="edit-work-price" value="${w.price}">
  `;
  openEditModal("تعديل الإنتاج", html, "work", id);
}
function editAdvance(id) {
  const a = data.advances.find(x => x.id === id);
  const html = `
    <label>المبلغ</label>
    <input type="number" id="edit-adv-amount" value="${a.amount}">
    <label>ملاحظة</label>
    <input id="edit-adv-note" value="${a.note || ''}">
  `;
  openEditModal("تعديل المصروف", html, "advance", id);
}
function editPayment(id) {
  const p = data.payments.find(x => x.id === id);
  const html = `
    <label>المبلغ</label>
    <input type="number" id="edit-pay-amount" value="${p.amount}">
    <label>ملاحظة</label>
    <input id="edit-pay-note" value="${p.note || ''}">
  `;
  openEditModal("تعديل الصرف", html, "payment", id);
}

// ============================================================
// ============ PDF & Share ============
// ============================================================
function downloadPDF(elementId, filename) {
  const element = document.getElementById(elementId);
  if(!element) return toast("لا يوجد تقرير للتحميل", "error");
  const btns = element.querySelectorAll('.btn, .no-print');
  btns.forEach(b => b.style.display = 'none');
  const opt = {
    margin: 10, filename: `${filename}_${today()}.pdf`,
    image: { type: 'jpeg', quality: 0.98 },
    html2canvas: { scale: 2, useCORS: true },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  toast("جاري تحضير الملف...", "info");
  html2pdf().set(opt).from(element).save().then(()=>{
    btns.forEach(b => b.style.display = '');
    toast("تم التحميل بنجاح ✅");
  });
}

function shareReport(){
  const wid = Number(document.getElementById("repWorker").value);
  if (!wid) return toast("اختار عامل الأول", "error");
  const u = data.users.find(x => x.id === wid);
  const from = document.getElementById("repFrom").value;
  const to = document.getElementById("repTo").value;
  const inRange = (d) => (!from || d >= from) && (!to || d <= to);
  
  let txt = `🌸 أفريكانو — Africano\n`;
  txt += `تقرير ${ROLES[u.role]}\n`;
  txt += `👤 ${u.name}\n`;
  txt += `📅 ${from || 'البداية'} → ${to || 'اليوم'}\n`;
  txt += `━━━━━━━━━━━━━━━━━━\n`;
  
  if (u.role === "iron" || u.role === "machine") {
    const works = data.pieceWork.filter(w => w.worker_id === wid && inRange(w.date));
    const totalQty = works.reduce((s,w) => s+w.qty, 0);
    const totalVal = works.reduce((s,w) => s+w.total, 0);
    txt += `📦 عدد القطع: ${fmt(totalQty)}\n💰 إجمالي الإنتاج: ${fmt(totalVal)} ج\n`;
    const advTotal = totalAdv(wid);
    const paidTotal = totalPaid(wid);
    if (advTotal > 0) txt += `💸 المصاريف: ${fmt(advTotal)} ج\n`;
    if (paidTotal > 0) txt += `💵 المدفوع: ${fmt(paidTotal)} ج\n`;
    txt += `✅ الصافي: ${fmt(totalVal - advTotal - paidTotal)} ج\n`;
  } else {
    const att = data.attendance.filter(a => a.worker_id === wid && inRange(a.date));
    const present = att.filter(a => a.present).length;
    const totalEarn = att.filter(a => a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
    const advTotal = totalAdv(wid);
    const paidTotal = totalPaid(wid);
    txt += `📅 أيام الحضور: ${present}\n💰 المستحقات: ${fmt(totalEarn)} ج\n`;
    if (advTotal > 0) txt += `💸 المصاريف: ${fmt(advTotal)} ج\n`;
    if (paidTotal > 0) txt += `💵 المدفوع: ${fmt(paidTotal)} ج\n`;
    txt += `✅ الصافي: ${fmt(totalEarn - advTotal - paidTotal)} ج\n`;
  }
  txt += `━━━━━━━━━━━━━━━━━━\n📅 ${today()}`;
  
  if (navigator.share) {
    navigator.share({ title: "تقرير عامل", text: txt }).then(()=>toast("تمت المشاركة ✅")).catch(()=>copyToClipboard(txt));
  } else copyToClipboard(txt);
}
function copyToClipboard(txt){
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(()=>toast("تم النسخ ✅")).catch(()=>fallbackCopy(txt));
  } else fallbackCopy(txt);
}
function fallbackCopy(txt){
  const ta = document.createElement("textarea");
  ta.value = txt; ta.style.position="fixed"; ta.style.opacity="0";
  document.body.appendChild(ta); ta.select();
  try{ document.execCommand("copy"); toast("تم النسخ ✅"); } catch(e){ toast("تعذر النسخ", "error"); }
  ta.remove();
}

// ============================================================
// ============ الحسابات ============
// ============================================================
function totalWork(wid){ return data.pieceWork.filter(w=>w.worker_id===wid).reduce((s,w)=>s+w.total,0); }
function totalPieces(wid){ return data.pieceWork.filter(w=>w.worker_id===wid).reduce((s,w)=>s+w.qty,0); }
function totalAdv(wid){ return data.advances.filter(a=>a.worker_id===wid).reduce((s,a)=>s+a.amount,0); }
function totalPaid(wid){ return data.payments.filter(p=>p.worker_id===wid).reduce((s,p)=>s+p.amount,0); }

function netForWorker(wid) {
  const u = data.users.find(x => x.id === wid);
  if (!u) return 0;
  if (u.role === "iron" || u.role === "machine") {
    return totalWork(wid) - totalAdv(wid) - totalPaid(wid);
  } else {
    const earn = data.attendance.filter(a => a.worker_id===wid && a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
    return earn - totalAdv(wid) - totalPaid(wid);
  }
}

// ============================================================
// ============ الأسبوع ============
// ============================================================
function weekStartOf(dateStr){
  const d = new Date(dateStr + "T00:00:00");
  const day = d.getDay();
  const diff = (day + 1) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}
function weekDays(startDate){
  const days = [];
  for (let i = 0; i < 7; i++){
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    days.push({ date: dateToLocalStr(d), name: DAY_NAMES[d.getDay()], isFriday: d.getDay() === 5 });
  }
  return days;
}
function weekLabel(startStr){
  const s = new Date(startStr + "T00:00:00");
  const e = new Date(s); e.setDate(e.getDate() + 6);
  return `${startStr} → ${dateToLocalStr(e)}`;
}
function dailyRateOf(u){ if (!u || !u.weekly_rate) return 0; return Number(u.weekly_rate) / 6; }
function getWeeklyRate(u){ if (!u) return 0; if (u.weekly_rate) return Number(u.weekly_rate); if (u.daily_rate) return Number(u.daily_rate) * 6; return 0; }
function getAttendance(wid, date){ return data.attendance.find(a=>a.worker_id===wid && a.date===date); }
function setAttendance(wid, date, present, pay){
  let a = data.attendance.find(x=>x.worker_id===wid && x.date===date);
  if (a){ a.present = present; a.pay = pay; }
  else { data.attendance.push({ worker_id:wid, date, present, pay }); }
  save();
}

// ============================================================
// ============ أدوات نطاق الأسابيع ============
// ============================================================
function buildWeekOptions(count = 26) {
  const weeks = [];
  let cursor = weekStartOf(today());
  for (let i = 0; i < count; i++) {
    const start = dateToLocalStr(cursor);
    const end = new Date(cursor); end.setDate(end.getDate() + 6);
    weeks.push({ start, end: dateToLocalStr(end), label: `${start} → ${dateToLocalStr(end)}` });
    cursor = new Date(cursor); cursor.setDate(cursor.getDate() - 7);
  }
  return weeks;
}

// يحسب نطاق الأسابيع بناءً على mode
function computeWeekRange(mode, startWeekVal, customFrom, customTo) {
  const weeks = buildWeekOptions(26);
  if (mode === "all") return { start: null, end: null, label: "كل الفترات", weeks: weeks.slice().reverse() };
  if (mode === "custom") {
    return { start: customFrom || null, end: customTo || null, label: `${customFrom || 'البداية'} → ${customTo || 'اليوم'}`, weeks: null };
  }
  let count = 1;
  if (mode === "week2") count = 2;
  if (mode === "week3") count = 3;
  const idx = weeks.findIndex(w => w.start === startWeekVal);
  if (idx < 0) return { start: null, end: null, label: "غير محدد", weeks: [] };
  // من الأقدم إلى الأحدث داخل النطاق
  const selected = weeks.slice(idx, idx + count).slice().reverse();
  const first = selected[0];
  const last = selected[selected.length - 1];
  return { start: first.start, end: last.end, label: `${first.start} → ${last.end}`, weeks: selected };
}

// ============================================================
// ============ القصات ============
// ============================================================
function cutStatus(c){
  if (c.status==="closed") return "closed";
  const distM = cutDistributed(c.id, "machine");
  const distI = cutDistributed(c.id, "iron");
  if (distM >= c.qty && distI >= c.qty) return "done";
  return "open";
}
function cutDistributed(id, type = null){
  return data.pieceWork.filter(w => {
    if (w.cut_id !== id) return false;
    if (!type) return true;
    const worker = data.users.find(u => u.id === w.worker_id);
    return worker && worker.role === type;
  }).reduce((s,w) => s + w.qty, 0);
}
function cutColorDistributed(id, color, type = null){
  return data.pieceWork.filter(w => {
    if (w.cut_id !== id || w.color !== color) return false;
    if (!type) return true;
    const worker = data.users.find(u => u.id === w.worker_id);
    return worker && worker.role === type;
  }).reduce((s,w) => s + w.qty, 0);
}

// ============================================================
// ============ Dashboard ============
// ============================================================
function renderDashboard(){
  let machineDues = 0, makwaDues = 0, floorDues = 0;
  data.users.filter(u => u.role==="iron" || u.role==="machine").forEach(u => {
    const n = netForWorker(u.id);
    if (u.role === "iron") makwaDues += n;
    if (u.role === "machine") machineDues += n;
  });
  let dailyDues = 0;
  data.users.filter(u => u.role==="floor" || u.role==="overlock").forEach(u => {
    const n = netForWorker(u.id);
    if (u.role === "floor") floorDues += n;
    dailyDues += n;
  });
  const totalDues = machineDues + makwaDues + dailyDues;
  const totalCutPieces = data.cuts.reduce((s,c) => s+c.qty, 0);
  const totalDistMachine = data.cuts.reduce((s,c) => s + cutDistributed(c.id, "machine"), 0);
  const totalDistIron = data.cuts.reduce((s,c) => s + cutDistributed(c.id, "iron"), 0);

  const el = document.getElementById("dashKpis");
  if (!el) return;
  el.innerHTML = `
    <div class="kpi green"><div class="kpi-label">💰 مستحقات صنايعية (مكن)</div><div class="kpi-value ${machineDues>=0?'pos':'neg'}">${fmt(machineDues)} ج</div></div>
    <div class="kpi purple"><div class="kpi-label">💰 مستحقات مكوة</div><div class="kpi-value ${makwaDues>=0?'pos':'neg'}">${fmt(makwaDues)} ج</div></div>
    <div class="kpi blue"><div class="kpi-label">💰 مستحقات أرضية</div><div class="kpi-value ${floorDues>=0?'pos':'neg'}">${fmt(floorDues)} ج</div></div>
    <div class="kpi orange"><div class="kpi-label">📊 إجمالي المستحقات</div><div class="kpi-value ${totalDues>=0?'pos':'neg'}">${fmt(totalDues)} ج</div></div>
    <div class="kpi purple"><div class="kpi-label">✂️ موزع مكن</div><div class="kpi-value">${fmt(totalDistMachine)} / ${fmt(totalCutPieces)}</div></div>
    <div class="kpi red"><div class="kpi-label">🔥 موزع مكوة</div><div class="kpi-value">${fmt(totalDistIron)} / ${fmt(totalCutPieces)}</div></div>
    <div class="kpi blue"><div class="kpi-label">👥 عدد الفريق</div><div class="kpi-value">${data.users.length}</div></div>
    <div class="kpi green"><div class="kpi-label">✂️ عدد القصّات</div><div class="kpi-value">${data.cuts.length}</div></div>
  `;

  const alerts = [];
  const openCuts = data.cuts.filter(c => cutStatus(c)==="open");
  openCuts.forEach(c => {
    const remM = c.qty - cutDistributed(c.id, "machine");
    const remI = c.qty - cutDistributed(c.id, "iron");
    if (remM > 0 || remI > 0) alerts.push(`<div class="order-card" style="border-right:4px solid var(--warning)"><div class="order-title">✂️ ${c.name} — باقي مكن: ${remM} • مكوة: ${remI}</div></div>`);
  });
  if (!alerts.length) alerts.push(`<div class="empty"><div class="icon">✨</div><p>لا يوجد تنبيهات</p></div>`);
  document.getElementById("dashAlerts").innerHTML = alerts.join("");
  drawDashChart();
}

function drawDashChart(){
  const ctx = document.getElementById("dashChart");
  if (!ctx) return;
  if (dashChart) dashChart.destroy();
  const workers = data.users.filter(u => u.role==="iron" || u.role==="machine");
  const labels = workers.map(u => u.name);
  const pieces = workers.map(u => totalPieces(u.id));
  const isDark = document.documentElement.getAttribute("data-theme")==="dark";
  const tc = isDark ? "#f1f5f9" : "#0f172a";
  const gc = isDark ? "#334155" : "#e2e8f0";
  dashChart = new Chart(ctx, {
    type: "bar",
    data: { labels, datasets: [{ label: "عدد القطع", data: pieces, backgroundColor: "#8b5cf6", borderRadius: 6 }] },
    options: { responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: tc }}, tooltip: { rtl: true, callbacks: { label: c => `${fmt(c.parsed.y)} قطعة` }}},
      scales: { x: { ticks: { color: tc }, grid: { display: false }}, y: { ticks: { color: tc }, grid: { color: gc }}}
    }
  });
}

// ============================================================
// ============ Inventory ============
// ============================================================
function renderInventory(){
  const dateEl = document.getElementById("invDate");
  if (dateEl) dateEl.textContent = new Date().toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" });
  let totalCost = 0;
  data.users.forEach(u => {
    if (u.role === "machine" || u.role === "iron") totalCost += totalWork(u.id);
    else if (u.role === "floor" || u.role === "overlock") totalCost += data.attendance.filter(a => a.worker_id===u.id && a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
  });
  const totalExpenses = data.advances.reduce((s,a) => s+a.amount, 0);
  const totalPaidOut = data.payments.reduce((s,p) => s+p.amount, 0);
  const totalDues = data.users.reduce((s,u) => s + netForWorker(u.id), 0);
  const kpisEl = document.getElementById("invKpis");
  if (!kpisEl) return;
  kpisEl.innerHTML = `
    <div class="kpi red"><div class="kpi-label">💸 تكلفة العمال</div><div class="kpi-value">${fmt(totalCost)} ج</div></div>
    <div class="kpi orange"><div class="kpi-label">💸 مصاريف</div><div class="kpi-value">${fmt(totalExpenses)} ج</div></div>
    <div class="kpi purple"><div class="kpi-label">💰 المدفوع للعمال</div><div class="kpi-value">${fmt(totalPaidOut)} ج</div></div>
    <div class="kpi blue"><div class="kpi-label">📊 إجمالي المستحقات</div><div class="kpi-value ${totalDues>=0?'pos':'neg'}">${fmt(totalDues)} ج</div></div>
  `;
  const teamBody = document.getElementById("invTeamBody");
  if (teamBody) teamBody.innerHTML = data.users.map((u, index) => {
    let detail;
    if (u.role==="iron" || u.role==="machine") {
      const p = totalPieces(u.id), v = totalWork(u.id);
      detail = `${fmt(p)} قطعة - إنتاج ${fmt(v)} ج`;
    } else {
      const a = data.attendance.filter(x => x.worker_id===u.id && x.present).length;
      const earn = data.attendance.filter(x => x.worker_id===u.id && x.present).reduce((s,x) => s + (Number(x.pay)||0), 0);
      detail = `${a} يوم حضور - مستحقات ${fmt(earn)} ج`;
    }
    const net = netForWorker(u.id);
    return `<tr><td>${index+1}</td><td><b>${u.name}</b></td><td><span class="badge ${u.role}">${ROLES[u.role]}</span></td><td>${detail}</td><td class="${net>=0?'pos':'neg'}">${fmt(net)} ج</td></tr>`;
  }).join("");
  const cutsBody = document.getElementById("invCutsBody");
  if (cutsBody) cutsBody.innerHTML = data.cuts.map(c => {
    const p = data.products.find(x => x.id===c.product_id);
    const distM = cutDistributed(c.id, "machine");
    const distI = cutDistributed(c.id, "iron");
    return `<tr><td><b>${c.name}</b></td><td>${p?p.name:'?'}</td><td>${fmt(c.qty)}</td><td class="pos">${fmt(distM)} مكن • ${fmt(distI)} مكوة</td><td class="${(c.qty-distM)>0?'neg':'pos'}">${fmt(c.qty-distM)} مكن • ${fmt(c.qty-distI)} مكوة</td></tr>`;
  }).join("");
}

// ============================================================
// ============ Team ============
// ============================================================
document.addEventListener("change", (e) => {
  if (e.target.id === "teamRole") {
    const role = e.target.value;
    document.getElementById("dailyRateWrap").style.display = (role==="floor"||role==="overlock") ? "block" : "none";
  }
});

function renderTeam(){
  const body = document.getElementById("teamBody");
  if (!body) return;
  if (!data.users.length) { body.innerHTML = emptyState("لا يوجد أعضاء", "أضف أول عضو"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>#</th><th>الاسم</th><th>الدور</th><th>الأجر الأسبوعي</th><th>الصافي</th><th></th></tr>
    ${data.users.map((u, index) => {
      const net = netForWorker(u.id);
      const rateTxt = (u.role==="floor"||u.role==="overlock") ? (getWeeklyRate(u) ? fmt(getWeeklyRate(u)) + ' ج' : '-') : '-';
      return `<tr><td>${index+1}</td><td><b>${u.name}</b></td><td><span class="badge ${u.role}">${ROLES[u.role]}</span></td><td>${rateTxt}</td><td class="${net>=0?'pos':'neg'}">${fmt(net)} ج</td><td><button class="btn info sm" onclick="viewWorker(${u.id})">👁️</button> <button class="btn warning sm" onclick="editUser(${u.id})">✏️</button> <button class="btn danger sm" onclick="delUser(${u.id})">🗑️</button></td></tr>`;
    }).join("")}
  </table></div>`;
}

function addTeam(){
  const name = document.getElementById("teamName").value.trim();
  const role = document.getElementById("teamRole").value;
  const rate = Number(document.getElementById("teamDailyRate").value) || 0;
  if (name.length < 2) return toast("الاسم قصير", "error");
  const user = { id: data.nextId.user++, name, role };
  if (role==="floor"||role==="overlock") user.weekly_rate = rate;
  data.users.push(user);
  save(); renderAll();
  document.getElementById("teamName").value = "";
  document.getElementById("teamDailyRate").value = 0;
  document.getElementById("dailyRateWrap").style.display = "none";
  toast(`تم إضافة ${name} ✅`);
}
function delUser(id){
  const u = data.users.find(x => x.id===id);
  openModal("حذف عضو", `سيتم حذف "${u.name}" وكل عملياته. متابعة؟`, () => {
    data.users = data.users.filter(x => x.id!==id);
    data.pieceWork = data.pieceWork.filter(x => x.worker_id!==id);
    data.advances = data.advances.filter(x => x.worker_id!==id);
    data.payments = data.payments.filter(x => x.worker_id!==id);
    data.attendance = data.attendance.filter(x => x.worker_id!==id);
    save(); renderAll(); toast("تم الحذف");
  });
}
function viewWorker(id){
  const u = data.users.find(x => x.id===id);
  let html = `<div><h3>${u.name} — ${ROLES[u.role]}</h3>`;
  if (u.role==="iron" || u.role==="machine") {
    const works = data.pieceWork.filter(w => w.worker_id===id);
    html += `<p style="color:var(--text-muted);margin:10px 0">📦 إنتاج: ${fmt(totalPieces(id))} قطعة • 💰 ${fmt(totalWork(id))} ج</p>`;
    html += `<table><tr><th>القصة</th><th>اللون</th><th>العدد</th><th>الإجمالي</th></tr>`;
    works.forEach(w => {
      const c = data.cuts.find(x => x.id===w.cut_id);
      html += `<tr><td>${c?c.name:'?'}</td><td>${w.color||'-'}</td><td>${fmt(w.qty)}</td><td>${fmt(w.total)} ج</td></tr>`;
    });
    html += `</table>`;
  } else {
    const att = data.attendance.filter(a => a.worker_id===id);
    const present = att.filter(a => a.present).length;
    const totalEarn = att.filter(a => a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
    html += `<p style="color:var(--text-muted);margin:10px 0">📅 حضور: ${present} يوم • 💰 مستحقات: ${fmt(totalEarn)} ج • 💵 أجر أسبوعي: ${fmt(getWeeklyRate(u))} ج</p>`;
    html += `<table><tr><th>التاريخ</th><th>الحضور</th><th>الأجر</th></tr>`;
    att.slice().sort((a,b) => new Date(b.date)-new Date(a.date)).slice(0,20).forEach(a => {
      html += `<tr><td>${a.date}</td><td>${a.present?'✅ حاضر':'❌ غايب'}</td><td>${fmt(a.pay)} ج</td></tr>`;
    });
    html += `</table>`;
  }
  html += `<div style="margin-top:14px">
    <p>💸 مصاريف: ${fmt(totalAdv(id))} ج • 💵 مدفوع: ${fmt(totalPaid(id))} ج • الصافي: ${fmt(netForWorker(id))} ج</p>
  </div></div>`;
  openInfoModal("كشف حساب العامل", html);
}

// ============================================================
// ============ Products ============
// ============================================================
function renderProducts(){
  const body = document.getElementById("prodBody");
  if (!body) return;
  if (!data.products.length) { body.innerHTML = emptyState("لا يوجد أصناف", "أضف أول صنف"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>#</th><th>الصنف</th><th>🔥 مكوة</th><th>⚙️ مكن</th><th></th></tr>
    ${data.products.map((p, index) => `<tr><td>${index+1}</td><td><b>${p.name}</b></td><td>${fmt(p.price_iron)} ج</td><td>${fmt(p.price_machine)} ج</td><td><button class="btn warning sm" onclick="editProduct(${p.id})">✏️</button> <button class="btn danger sm" onclick="delProduct(${p.id})">🗑️</button></td></tr>`).join("")}
  </table></div>`;
}
function addProduct(){
  const name = document.getElementById("prodName").value.trim();
  const pi = Number(document.getElementById("prodIron").value) || 0;
  const pm = Number(document.getElementById("prodMachine").value) || 0;
  if (name.length < 2) return toast("اسم قصير", "error");
  if (pi <= 0 && pm <= 0) return toast("لازم سعر واحد على الأقل", "error");
  data.products.push({ id: data.nextId.prod++, name, price_iron: pi, price_machine: pm });
  save(); renderAll();
  document.getElementById("prodName").value = "";
  document.getElementById("prodIron").value = 0;
  document.getElementById("prodMachine").value = 0;
  toast(`تم إضافة ${name} ✅`);
}
function delProduct(id){
  const p = data.products.find(x => x.id===id);
  openModal("حذف صنف", `حذف "${p.name}" وكل عملياته؟`, () => {
    data.products = data.products.filter(x => x.id!==id);
    data.pieceWork = data.pieceWork.filter(x => x.product_id!==id);
    data.cuts = data.cuts.filter(x => x.product_id!==id);
    save(); renderAll(); toast("تم الحذف");
  });
}

// ============================================================
// ============ Cuts ============
// ============================================================
function renderCuts(){
  const pSel = document.getElementById("cutProduct");
  if (!pSel) return;
  const pv = pSel.value;
  pSel.innerHTML = `<option value="">— اختار —</option>` + data.products.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
  pSel.value = pv;
  if (!document.getElementById("cutColorsList").children.length) addColorRow();
  const filter = document.getElementById("cutFilter").value;
  const search = (document.getElementById("cutSearch").value||"").toLowerCase();
  let cuts = data.cuts.slice().reverse();
  if (filter) cuts = cuts.filter(c => cutStatus(c)===filter);
  if (search) cuts = cuts.filter(c => {
    const p = data.products.find(x => x.id===c.product_id);
    return c.name.toLowerCase().includes(search) || (p && p.name.toLowerCase().includes(search));
  });
  const body = document.getElementById("cutsBody");
  if (!cuts.length) { body.innerHTML = emptyState("لا يوجد قصّات", "سجّل أول قصّة"); return; }
  body.innerHTML = cuts.map(c => {
    const p = data.products.find(x => x.id===c.product_id);
    const distM = cutDistributed(c.id, "machine");
    const distI = cutDistributed(c.id, "iron");
    const remM = c.qty - distM;
    const remI = c.qty - distI;
    const st = cutStatus(c);
    const labels = { open:"🔓 مفتوحة", done:"✅ مكتملة", closed:"🔒 مغلقة" };
    const progM = c.qty>0 ? Math.round((distM/c.qty)*100) : 0;
    const progI = c.qty>0 ? Math.round((distI/c.qty)*100) : 0;
    const colorsHtml = (c.colors||[]).map(col => {
      const cdM = cutColorDistributed(c.id, col.name, "machine");
      const cdI = cutColorDistributed(c.id, col.name, "iron");
      return `<div style="padding:6px 8px;background:var(--card);border-radius:6px;margin-bottom:4px;font-size:11px">
        <div style="font-weight:700">🎨 ${col.name} — إجمالي: ${col.qty}</div>
        <div style="color:var(--text-muted)">⚙️ مكن: ${cdM} • باقي <b class="${(col.qty-cdM)>0?'neg':'pos'}">${col.qty-cdM}</b></div>
        <div style="color:var(--text-muted)">🔥 مكوة: ${cdI} • باقي <b class="${(col.qty-cdI)>0?'neg':'pos'}">${col.qty-cdI}</b></div>
      </div>`;
    }).join("");
    return `<div class="order-card">
      <div class="order-header">
        <div><div class="order-title">✂️ ${c.name}</div><div style="font-size:11px;color:var(--text-muted);margin-top:4px">📦 ${p?p.name:'?'} • 📅 ${c.date||'-'}</div></div>
        <span class="badge ${st==='done'?'done':st==='closed'?'cancelled':'pending'}">${labels[st]}</span>
      </div>
      <div class="order-stats">
        <div class="order-stat"><div class="label">إجمالي</div><div class="val">${fmt(c.qty)}</div></div>
        <div class="order-stat"><div class="label">⚙️ مكن</div><div class="val pos">${fmt(distM)}</div></div>
        <div class="order-stat"><div class="label">⚙️ باقي مكن</div><div class="val ${remM>0?'neg':'pos'}">${fmt(remM)}</div></div>
        <div class="order-stat"><div class="label">🔥 مكوة</div><div class="val pos">${fmt(distI)}</div></div>
        <div class="order-stat"><div class="label">🔥 باقي مكوة</div><div class="val ${remI>0?'neg':'pos'}">${fmt(remI)}</div></div>
      </div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:8px">⚙️ تقدم المكن</div>
      <div class="progress"><div class="progress-bar ${remM<=0?'done':''}" style="width:${progM}%"></div></div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:8px">🔥 تقدم المكوة</div>
      <div class="progress"><div class="progress-bar ${remI<=0?'done':''}" style="width:${progI}%"></div></div>
      <div style="margin-top:10px"><div style="font-size:11px;font-weight:700;color:var(--text-muted);margin-bottom:6px">🎨 الألوان:</div>${colorsHtml||'<div style="font-size:11px;color:var(--text-muted)">بدون ألوان</div>'}</div>
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
        <button class="btn info sm" onclick="viewCut(${c.id})">👁️</button>
        <button class="btn warning sm" onclick="editCut(${c.id})">✏️</button>
        <button class="btn danger sm" onclick="delCut(${c.id})">🗑️</button>
      </div>
    </div>`;
  }).join("");
}
function addColorRow(){
  const list = document.getElementById("cutColorsList");
  const div = document.createElement("div");
  div.style.cssText = "display:grid;grid-template-columns:2fr 1fr auto;gap:8px;margin-bottom:6px";
  div.innerHTML = `<input placeholder="اسم اللون" class="color-name" oninput="updateColorsTotal()"><input type="number" placeholder="العدد" class="color-qty" min="0" oninput="updateColorsTotal()"><button class="btn danger sm" onclick="this.parentElement.remove();updateColorsTotal()">❌</button>`;
  list.appendChild(div);
}
function updateColorsTotal(){
  let total = 0;
  document.querySelectorAll("#cutColorsList .color-qty").forEach(i => { total += Number(i.value) || 0; });
  document.getElementById("cutColorsTotal").textContent = total;
}
function addCut(){
  const name = document.getElementById("cutName").value.trim();
  const pid = Number(document.getElementById("cutProduct").value);
  const qty = Number(document.getElementById("cutQty").value);
  const date = document.getElementById("cutDate").value;
  const note = document.getElementById("cutNote").value;
  if (name.length < 2) return toast("اسم قصير", "error");
  if (!pid) return toast("اختار الصنف", "error");
  if (!qty || qty <= 0) return toast("عدد غير صحيح", "error");
  const colors = []; let ct = 0;
  document.querySelectorAll("#cutColorsList > div").forEach(row => {
    const cname = row.querySelector(".color-name").value.trim();
    const cqty = Number(row.querySelector(".color-qty").value) || 0;
    if (cname && cqty > 0) { colors.push({ name: cname, qty: cqty }); ct += cqty; }
  });
  if (ct > qty) return toast(`إجمالي الألوان (${ct}) أكبر من العدد (${qty})`, "error");
  data.cuts.push({ id: data.nextId.cut++, name, product_id: pid, qty, date, note, colors, status: "open", created: today() });
  save(); renderAll();
  document.getElementById("cutName").value = "";
  document.getElementById("cutQty").value = "";
  document.getElementById("cutNote").value = "";
  document.getElementById("cutColorsList").innerHTML = "";
  document.getElementById("cutColorsTotal").textContent = "0";
  toast(`تم تسجيل القصّة ✅`);
}
function delCut(id){
  const c = data.cuts.find(x => x.id===id);
  const distM = cutDistributed(id, "machine");
  const distI = cutDistributed(id, "iron");
  if (distM > 0 || distI > 0) return toast(`لا يمكن الحذف — تم التوزيع`, "error");
  openModal("حذف قصّة", `حذف "${c.name}"؟`, () => { data.cuts = data.cuts.filter(x => x.id!==id); save(); renderAll(); toast("تم الحذف"); });
}
function viewCut(id){
  const c = data.cuts.find(x => x.id===id);
  const p = data.products.find(x => x.id===c.product_id);
  const distM = cutDistributed(id, "machine");
  const distI = cutDistributed(id, "iron");
  const colorsRows = (c.colors||[]).map(col => {
    const cdM = cutColorDistributed(id, col.name, "machine");
    const cdI = cutColorDistributed(id, col.name, "iron");
    return `<tr><td>🎨 ${col.name}</td><td>${fmt(col.qty)}</td><td class="pos">${fmt(cdM)}</td><td class="${col.qty-cdM>0?'neg':'pos'}">${fmt(col.qty-cdM)}</td><td class="pos">${fmt(cdI)}</td><td class="${col.qty-cdI>0?'neg':'pos'}">${fmt(col.qty-cdI)}</td></tr>`;
  }).join("") || `<tr><td colspan="6">بدون ألوان</td></tr>`;
  const dists = data.pieceWork.filter(w => w.cut_id===id);
  const distRows = dists.map(w => {
    const u = data.users.find(x => x.id===w.worker_id);
    return `<tr><td>${u?u.name:'?'}</td><td><span class="badge ${u?u.role:''}">${u?ROLES[u.role]:''}</span></td><td>${w.color||'-'}</td><td>${fmt(w.qty)}</td><td>${w.date}</td></tr>`;
  }).join("") || `<tr><td colspan="5">لا يوجد توزيع</td></tr>`;
  const html = `<div><h3>✂️ ${c.name}</h3>
    <p style="color:var(--text-muted);font-size:13px;margin-bottom:14px">📦 ${p?p.name:'?'}</p>
    <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">
      <div class="kpi"><div class="kpi-label">إجمالي</div><div class="kpi-value">${fmt(c.qty)}</div></div>
      <div class="kpi green"><div class="kpi-label">⚙️ مكن</div><div class="kpi-value">${fmt(distM)}</div></div>
      <div class="kpi red"><div class="kpi-label">⚙️ باقي</div><div class="kpi-value">${fmt(c.qty-distM)}</div></div>
      <div class="kpi green"><div class="kpi-label">🔥 مكوة</div><div class="kpi-value">${fmt(distI)}</div></div>
      <div class="kpi red"><div class="kpi-label">🔥 باقي</div><div class="kpi-value">${fmt(c.qty-distI)}</div></div>
    </div>
    <h4 style="margin:14px 0 8px">🎨 الألوان</h4>
    <table><tr><th>اللون</th><th>إجمالي</th><th>مكن</th><th>مكن باقي</th><th>مكوة</th><th>مكوة باقي</th></tr>${colorsRows}</table>
    <h4 style="margin:14px 0 8px">🧵 التوزيع (${dists.length})</h4>
    <table><tr><th>الصنايعي</th><th>القسم</th><th>اللون</th><th>العدد</th><th>التاريخ</th></tr>${distRows}</table>
  </div>`;
  openInfoModal("تفاصيل القصّة", html);
}
function exportCuts(){
  let csv = "القصّة,الصنف,العدد,موزع مكن,باقي مكن,موزع مكوة,باقي مكوة,التاريخ\n";
  data.cuts.forEach(c => {
    const p = data.products.find(x => x.id===c.product_id);
    const distM = cutDistributed(c.id, "machine");
    const distI = cutDistributed(c.id, "iron");
    csv += `${c.name},${p?p.name:""},${c.qty},${distM},${c.qty-distM},${distI},${c.qty-distI},${c.date||""}\n`;
  });
  downloadCSV(csv, `cuts_${today()}.csv`);
}

// ============================================================
// ============ Work Machine ============
// ============================================================
function renderWorkMachine(){
  const wSel = document.getElementById("workWorkerMachine");
  if (!wSel) return;
  const wv = wSel.value;
  const workers = data.users.filter(u => u.role==="machine");
  wSel.innerHTML = `<option value="">— اختار —</option>` + workers.map(u => `<option value="${u.id}">${u.name}</option>`).join("");
  wSel.value = wv;
  const cSel = document.getElementById("workCutMachine");
  const cv = cSel.value;
  cSel.innerHTML = `<option value="">— بدون —</option>` + data.cuts.filter(c => cutStatus(c)==="open").map(c => {
    const p = data.products.find(x => x.id===c.product_id);
    const rem = c.qty - cutDistributed(c.id, "machine");
    return `<option value="${c.id}">${c.name} — ${p?p.name:'?'} (باقي للمكن: ${rem})</option>`;
  }).join("");
  cSel.value = cv;
  updateCutRemainingMachine();
  updateWorkColorsMachine();
  const logs = data.pieceWork.filter(l => data.users.find(u => u.id===l.worker_id)?.role === 'machine').slice().reverse().slice(0,30);
  const body = document.getElementById("workLogsMachine");
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد إنتاج مسجل للمكن", "سجل أول إنتاج"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>الصنايعي</th><th>القصة</th><th>اللون</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th></th></tr>
    ${logs.map(l => {
      const u = data.users.find(x => x.id===l.worker_id);
      const c = data.cuts.find(x => x.id===l.cut_id);
      return `<tr><td>${u?u.name:'?'}</td><td>${c?c.name:'?'}</td><td>${l.color||'-'}</td><td>${fmt(l.qty)}</td><td>${fmt(l.price)} ج</td><td><b>${fmt(l.total)} ج</b></td><td><button class="btn warning sm" onclick="editWork(${l.id})">✏️</button> <button class="btn danger sm" onclick="delWork(${l.id})">🗑️</button></td></tr>`;
    }).join("")}
  </table></div>`;
}
function updateCutRemainingMachine(){
  const cid = Number(document.getElementById("workCutMachine").value);
  const info = document.getElementById("cutRemainingInfoMachine");
  if (!cid) { info.style.display = "none"; return; }
  const c = data.cuts.find(x => x.id===cid);
  const dist = cutDistributed(cid, "machine");
  const rem = c.qty - dist;
  info.style.display = "block";
  info.innerHTML = `✂️ باقي للمكن: <b>${fmt(rem)}</b> قطعة من أصل ${fmt(c.qty)}`;
  updateWorkColorsMachine();
}
function updateWorkColorsMachine(){
  const cid = Number(document.getElementById("workCutMachine").value);
  const colorSel = document.getElementById("workColorMachine");
  if (!cid) { colorSel.innerHTML = `<option value="">— بدون —</option>`; return; }
  const c = data.cuts.find(x => x.id===cid);
  const avail = (c.colors||[]).map(col => {
    const cd = cutColorDistributed(cid, col.name, "machine");
    return { name: col.name, remaining: col.qty - cd };
  }).filter(x => x.remaining > 0);
  colorSel.innerHTML = `<option value="">— بدون —</option>` + avail.map(x => `<option value="${x.name}">${x.name} (باقي: ${x.remaining})</option>`).join("");
}
function addWorkMachine(){
  const wid = Number(document.getElementById("workWorkerMachine").value);
  const qty = Number(document.getElementById("workQtyMachine").value);
  const cid = Number(document.getElementById("workCutMachine").value) || 0;
  const color = document.getElementById("workColorMachine").value || null;
  if (!wid) return toast("اختار الصنايعي", "error");
  if (!qty || qty <= 0) return toast("عدد غير صحيح", "error");
  if (!cid) return toast("اختار القصة", "error");
  const c = data.cuts.find(x => x.id===cid);
  if (!c) return toast("القصة غير موجودة", "error");
  const rem = c.qty - cutDistributed(cid, "machine");
  if (qty > rem) return toast(`الباقي للمكن ${rem} فقط`, "error");
  if (color) {
    const col = (c.colors||[]).find(x => x.name===color);
    if (col) {
      const cd = cutColorDistributed(cid, color, "machine");
      const cr = col.qty - cd;
      if (qty > cr) return toast(`الباقي من اللون ${color} للمكن = ${cr} فقط`, "error");
    }
  }
  const p = data.products.find(x => x.id===c.product_id);
  const price = p ? p.price_machine : 0;
  const total = qty * price;
  data.pieceWork.push({ id: data.nextId.work++, worker_id: wid, product_id: c.product_id, qty, price, total, cut_id: cid, color, date: today() });
  save(); renderAll();
  document.getElementById("workQtyMachine").value = "";
  toast(`تم تسجيل ${qty} = ${fmt(total)} ج للمكن ✅`);
}

// ============================================================
// ============ Work Iron ============
// ============================================================
function renderWorkIron(){
  const wSel = document.getElementById("workWorkerIron");
  if (!wSel) return;
  const wv = wSel.value;
  const workers = data.users.filter(u => u.role==="iron");
  wSel.innerHTML = `<option value="">— اختار —</option>` + workers.map(u => `<option value="${u.id}">${u.name}</option>`).join("");
  wSel.value = wv;
  const cSel = document.getElementById("workCutIron");
  const cv = cSel.value;
  cSel.innerHTML = `<option value="">— بدون —</option>` + data.cuts.filter(c => cutStatus(c)==="open").map(c => {
    const p = data.products.find(x => x.id===c.product_id);
    const rem = c.qty - cutDistributed(c.id, "iron");
    return `<option value="${c.id}">${c.name} — ${p?p.name:'?'} (باقي للمكوة: ${rem})</option>`;
  }).join("");
  cSel.value = cv;
  updateCutRemainingIron();
  updateWorkColorsIron();
  const logs = data.pieceWork.filter(l => data.users.find(u => u.id===l.worker_id)?.role === 'iron').slice().reverse().slice(0,30);
  const body = document.getElementById("workLogsIron");
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد إنتاج مسجل للمكوة", "سجل أول إنتاج"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>المكوة</th><th>القصة</th><th>اللون</th><th>العدد</th><th>السعر</th><th>الإجمالي</th><th></th></tr>
    ${logs.map(l => {
      const u = data.users.find(x => x.id===l.worker_id);
      const c = data.cuts.find(x => x.id===l.cut_id);
      return `<tr><td>${u?u.name:'?'}</td><td>${c?c.name:'?'}</td><td>${l.color||'-'}</td><td>${fmt(l.qty)}</td><td>${fmt(l.price)} ج</td><td><b>${fmt(l.total)} ج</b></td><td><button class="btn warning sm" onclick="editWork(${l.id})">✏️</button> <button class="btn danger sm" onclick="delWork(${l.id})">🗑️</button></td></tr>`;
    }).join("")}
  </table></div>`;
}
function updateCutRemainingIron(){
  const cid = Number(document.getElementById("workCutIron").value);
  const info = document.getElementById("cutRemainingInfoIron");
  if (!cid) { info.style.display = "none"; return; }
  const c = data.cuts.find(x => x.id===cid);
  const dist = cutDistributed(cid, "iron");
  const rem = c.qty - dist;
  info.style.display = "block";
  info.innerHTML = `✂️ باقي للمكوة: <b>${fmt(rem)}</b> قطعة من أصل ${fmt(c.qty)}`;
  updateWorkColorsIron();
}
function updateWorkColorsIron(){
  const cid = Number(document.getElementById("workCutIron").value);
  const colorSel = document.getElementById("workColorIron");
  if (!cid) { colorSel.innerHTML = `<option value="">— بدون —</option>`; return; }
  const c = data.cuts.find(x => x.id===cid);
  const avail = (c.colors||[]).map(col => {
    const cd = cutColorDistributed(cid, col.name, "iron");
    return { name: col.name, remaining: col.qty - cd };
  }).filter(x => x.remaining > 0);
  colorSel.innerHTML = `<option value="">— بدون —</option>` + avail.map(x => `<option value="${x.name}">${x.name} (باقي: ${x.remaining})</option>`).join("");
}
function addWorkIron(){
  const wid = Number(document.getElementById("workWorkerIron").value);
  const qty = Number(document.getElementById("workQtyIron").value);
  const cid = Number(document.getElementById("workCutIron").value) || 0;
  const color = document.getElementById("workColorIron").value || null;
  if (!wid) return toast("اختار المكوة", "error");
  if (!qty || qty <= 0) return toast("عدد غير صحيح", "error");
  if (!cid) return toast("اختار القصة", "error");
  const c = data.cuts.find(x => x.id===cid);
  if (!c) return toast("القصة غير موجودة", "error");
  const rem = c.qty - cutDistributed(cid, "iron");
  if (qty > rem) return toast(`الباقي للمكوة ${rem} فقط`, "error");
  if (color) {
    const col = (c.colors||[]).find(x => x.name===color);
    if (col) {
      const cd = cutColorDistributed(cid, color, "iron");
      const cr = col.qty - cd;
      if (qty > cr) return toast(`الباقي من اللون ${color} للمكوة = ${cr} فقط`, "error");
    }
  }
  const p = data.products.find(x => x.id===c.product_id);
  const price = p ? p.price_iron : 0;
  const total = qty * price;
  data.pieceWork.push({ id: data.nextId.work++, worker_id: wid, product_id: c.product_id, qty, price, total, cut_id: cid, color, date: today() });
  save(); renderAll();
  document.getElementById("workQtyIron").value = "";
  toast(`تم تسجيل ${qty} = ${fmt(total)} ج للمكوة ✅`);
}
function delWork(id){
  openModal("حذف عملية", "سيتم الحذف.", () => { data.pieceWork = data.pieceWork.filter(x => x.id!==id); save(); renderAll(); toast("تم الحذف"); });
}

// ============================================================
// ============ Attendance ============
// ============================================================
function renderAttendance(){
  const wSel = document.getElementById("attWorker");
  if (!wSel) return;
  const wv = wSel.value;
  const workers = data.users.filter(u => u.role==="floor" || u.role==="overlock");
  wSel.innerHTML = `<option value="">— اختار —</option>` + workers.map(u => `<option value="${u.id}">${ROLES[u.role]} ${u.name}</option>`).join("");
  wSel.value = wv;
  if (!currentWeekStart) currentWeekStart = weekStartOf(today());
  const days = weekDays(currentWeekStart);
  document.getElementById("attWeekLabel").textContent = `الأسبوع: ${days[0].date} → ${days[6].date}`;
  const wid = Number(wSel.value);
  const grid = document.getElementById("attGrid");
  const summary = document.getElementById("attSummary");
  if (!wid) {
    grid.innerHTML = `<div class="empty"><div class="icon">📅</div><p>اختار العامل لعرض الحضور</p></div>`;
    summary.innerHTML = "";
    return;
  }
  const u = data.users.find(x => x.id===wid);
  const dayRate = dailyRateOf({ weekly_rate: getWeeklyRate(u) });
  let totalEarn = 0, presentCount = 0, absentCount = 0;
  grid.innerHTML = days.map(d => {
    const a = getAttendance(wid, d.date);
    const present = a ? a.present : false;
    const pay = d.isFriday ? (a ? (Number(a.pay) || dayRate) : dayRate) : dayRate;
    if (present) { totalEarn += pay; presentCount++; } else if (a) { absentCount++; }
    const payInput = d.isFriday
      ? `<input type="number" class="day-pay" value="${pay}" onchange="setAttPay(${wid},'${d.date}',this.value)" placeholder="أجر الجمعة">`
      : `<div class="day-pay" style="background:var(--bg);color:var(--text-muted);cursor:not-allowed;display:flex;align-items:center;justify-content:center;font-weight:700">${present ? fmt(pay)+' ج' : '—'}</div>`;
    return `<div class="att-day ${d.isFriday?'friday':''}">
      <div class="day-name">${d.name}</div>
      <div class="day-date">${d.date.slice(5)}</div>
      <div class="day-buttons">
        <button class="btn-present ${present?'active':''}" onclick="setAtt(${wid},'${d.date}',true)">✓ حاضر</button>
        <button class="btn-absent ${!present&&a?'active':''}" onclick="setAtt(${wid},'${d.date}',false)">✗ غايب</button>
      </div>
      ${payInput}
      ${d.isFriday ? '<div class="friday-label">⭐ جمعة (بكامل الأجر)</div>' : ''}
    </div>`;
  }).join("");
  const advRem = totalAdv(wid);
  const net = totalEarn - advRem;
  const weeklyRate = getWeeklyRate(u);
  summary.innerHTML = `<div class="kpis">
    <div class="kpi green"><div class="kpi-label">📅 أيام الحضور</div><div class="kpi-value">${presentCount} / 7</div></div>
    <div class="kpi red"><div class="kpi-label">❌ أيام الغياب</div><div class="kpi-value">${absentCount}</div></div>
    <div class="kpi blue"><div class="kpi-label">💰 مستحقات الأسبوع</div><div class="kpi-value">${fmt(totalEarn)} ج</div></div>
    <div class="kpi purple"><div class="kpi-label">📊 الأجر الأسبوعي الثابت</div><div class="kpi-value">${fmt(weeklyRate)} ج</div></div>
    <div class="kpi orange"><div class="kpi-label">💸 مصاريف</div><div class="kpi-value">${fmt(advRem)} ج</div></div>
    <div class="kpi ${net>=0?'green':'red'}"><div class="kpi-label">✅ صافي الأسبوع</div><div class="kpi-value ${net>=0?'pos':'neg'}">${fmt(net)} ج</div></div>
  </div>`;
}
function setAtt(wid, date, present){
  const u = data.users.find(x => x.id===wid);
  const existing = getAttendance(wid, date);
  const dayRate = dailyRateOf({ weekly_rate: getWeeklyRate(u) });
  const isFriday = new Date(date+"T00:00:00").getDay() === 5;
  let pay = isFriday ? (existing ? (Number(existing.pay) || dayRate) : dayRate) : dayRate;
  setAttendance(wid, date, present, pay);
  renderAttendance();
}
function setAttPay(wid, date, val){
  const isFriday = new Date(date+"T00:00:00").getDay() === 5;
  if (!isFriday) return toast("تعديل الأجر متاح للجمعة فقط", "warning");
  const a = getAttendance(wid, date);
  const present = a ? a.present : false;
  setAttendance(wid, date, present, Number(val) || 0);
  renderAttendance();
}
function moveWeek(delta){
  const d = new Date(currentWeekStart);
  d.setDate(d.getDate() + delta*7);
  currentWeekStart = d;
  renderAttendance();
}

// ============================================================
// ============ Finance (Advances) ============
// ============================================================
function fillSelects(){
  const advWorkerSel = document.getElementById("advWorker");
  if (advWorkerSel) {
    const val = advWorkerSel.value;
    advWorkerSel.innerHTML = `<option value="">— اختار —</option>` + data.users.map(u => `<option value="${u.id}">${u.name} (${ROLES[u.role]})</option>`).join("");
    advWorkerSel.value = val;
  }
  const payWorkerSel = document.getElementById("payWorker");
  if (payWorkerSel) {
    const val = payWorkerSel.value;
    payWorkerSel.innerHTML = `<option value="">— اختار —</option>` + data.users.map(u => `<option value="${u.id}">${u.name} (${ROLES[u.role]})</option>`).join("");
    payWorkerSel.value = val;
  }
}
function renderAdvances(){
  fillSelects();
  const logs = data.advances.slice().reverse().slice(0,50);
  const body = document.getElementById("advLogs");
  if (!body) return;
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد مصاريف", "سجل أول مصروف"); return; }
  body.innerHTML = `<div class="table-wrap"><table>
    <tr><th>العضو</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(l => {
      const u = data.users.find(x => x.id === l.worker_id);
      return `<tr>
        <td>${u?u.name:'?'}</td>
        <td><b class="neg">${fmt(l.amount)} ج</b></td>
        <td>${l.note||"-"}</td>
        <td>${l.date}</td>
        <td><button class="btn warning sm" onclick="editAdvance(${l.id})">✏️</button> <button class="btn danger sm" onclick="delAdv(${l.id})">🗑️</button></td>
      </tr>`;
    }).join("")}
  </table></div>`;
}
function addAdvance(){
  const wid = Number(document.getElementById("advWorker").value);
  const amt = Number(document.getElementById("advAmount").value);
  const note = document.getElementById("advNote").value;
  if (!wid) return toast("اختار العضو", "error");
  if (!amt || amt <= 0) return toast("مبلغ غير صحيح", "error");
  data.advances.push({ id: data.nextId.adv++, worker_id: wid, amount: amt, note, date: today() });
  save(); renderAll();
  document.getElementById("advAmount").value = "";
  document.getElementById("advNote").value = "";
  toast(`تم تسجيل مصروف ${fmt(amt)} ج ✅`);
}
function delAdv(id){
  openModal("حذف مصروف", "سيتم الحذف.", () => { data.advances = data.advances.filter(x => x.id!==id); save(); renderAll(); toast("تم الحذف"); });
}

// ============================================================
// ============ Payments (صرف مستحقات - نطاق أسابيع) ============
// ============================================================
function onPayRangeChange(){
  const mode = document.getElementById("payRangeMode").value;
  const controls = document.getElementById("payRangeControls");
  controls.innerHTML = "";
  if (mode === "all" || mode === "custom") {
    if (mode === "custom") {
      controls.innerHTML = `<div class="form-row">
        <div><label>من تاريخ</label><input type="date" id="payCustomFrom" onchange="renderPayments()"></div>
        <div><label>إلى تاريخ</label><input type="date" id="payCustomTo" onchange="renderPayments()"></div>
      </div>`;
    }
    renderPayments();
    return;
  }
  // أسبوع واحد / أسبوعين / 3 أسابيع
  const weeks = buildWeekOptions(26);
  const opts = weeks.map(w => `<option value="${w.start}">${w.label}</option>`).join("");
  let lbl = "الأسبوع المحدد";
  if (mode === "week2") lbl = "من أسبوع (يظهر أسبوعين معاً)";
  if (mode === "week3") lbl = "من أسبوع (يظهر 3 أسابيع معاً)";
  controls.innerHTML = `<div><label>${lbl}</label><select id="payStartWeek" onchange="renderPayments()">${opts}</select></div>`;
  renderPayments();
}

function getPayRange(){
  const mode = document.getElementById("payRangeMode").value;
  if (mode === "all") return { start: null, end: null, label: "كل الفترات", weeks: null };
  if (mode === "custom") {
    const from = document.getElementById("payCustomFrom")?.value || "";
    const to = document.getElementById("payCustomTo")?.value || "";
    return { start: from || null, end: to || null, label: `${from || 'البداية'} → ${to || 'اليوم'}`, weeks: null };
  }
  const startVal = document.getElementById("payStartWeek")?.value;
  if (!startVal) return { start: null, end: null, label: "غير محدد", weeks: [] };
  return computeWeekRange(mode, startVal, null, null);
}

function renderPayments(){
  const payWorkerSel = document.getElementById("payWorker");
  if (payWorkerSel) {
    const val = payWorkerSel.value;
    payWorkerSel.innerHTML = `<option value="">— اختار —</option>` + data.users.map(u => `<option value="${u.id}">${u.name} (${ROLES[u.role]})</option>`).join("");
    payWorkerSel.value = val;
  }
  const range = getPayRange();
  const wid = Number(payWorkerSel ? payWorkerSel.value : 0);
  const details = document.getElementById("payWeekDetails");
  
  if (!wid) {
    if (details) details.innerHTML = `<div class="empty" style="padding:20px"><p>اختار العضو لعرض التفاصيل</p></div>`;
  } else if (details) {
    const u = data.users.find(x => x.id===wid);
    if (!u) { details.innerHTML = ""; }
    else {
      const isDaily = (u.role === "floor" || u.role === "overlock");
      const inRange = (d) => {
        if (!range.start && !range.end) return true;
        if (range.start && d < range.start) return false;
        if (range.end && d > range.end) return false;
        return true;
      };
      
      let earn = 0, detailsHtml = "", extraHtml = "";
      
      if (isDaily) {
        const attFiltered = data.attendance.filter(a => a.worker_id === wid && inRange(a.date));
        earn = attFiltered.filter(a => a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
        const present = attFiltered.filter(a => a.present).length;
        extraHtml = `<div class="kpi blue" style="padding:10px"><div class="kpi-label">أيام الحضور</div><div class="kpi-value" style="font-size:16px">${present}</div></div>`;
        
        // تفاصيل أسبوعية
        if (range.weeks && range.weeks.length) {
          detailsHtml = range.weeks.map(w => {
            const days = weekDays(new Date(w.start + "T00:00:00"));
            const weekAtt = days.map(d => {
              const a = getAttendance(wid, d.date);
              return `<div style="padding:6px;background:${a?.present?'rgba(16,185,129,.1)':'var(--bg)'};border:1px solid ${a?.present?'var(--success)':'var(--border)'};border-radius:6px;text-align:center;font-size:10px">
                <div style="font-weight:800">${d.name.slice(0,3)}</div>
                <div style="font-size:9px;color:var(--text-muted)">${d.date.slice(5)}</div>
                <div style="font-weight:700;color:${a?.present?'var(--success)':'var(--text-muted)'}">${a ? (a.present?'✅':'-') : '—'}</div>
              </div>`;
            }).join("");
            const weekEarn = attFiltered.filter(a => a.date >= w.start && a.date <= w.end && a.present).reduce((s,a) => s + (Number(a.pay)||0), 0);
            return `<div style="padding:10px;background:var(--card);border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
              <div style="font-weight:800;font-size:12px;margin-bottom:6px">📅 ${w.label} — <span style="color:var(--success)">${fmt(weekEarn)} ج</span></div>
              <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">${weekAtt}</div>
            </div>`;
          }).join("");
        } else if (range.start && range.end) {
          const days = [];
          let cur = new Date(range.start + "T00:00:00");
          const endD = new Date(range.end + "T00:00:00");
          while (cur <= endD) {
            days.push({ date: dateToLocalStr(cur), name: DAY_NAMES[cur.getDay()] });
            cur.setDate(cur.getDate() + 1);
          }
          detailsHtml = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:4px;margin-top:10px">` +
            days.map(d => {
              const a = getAttendance(wid, d.date);
              return `<div style="padding:6px;background:${a?.present?'rgba(16,185,129,.1)':'var(--bg)'};border:1px solid ${a?.present?'var(--success)':'var(--border)'};border-radius:6px;text-align:center;font-size:10px">
                <div style="font-weight:800">${d.name.slice(0,3)}</div>
                <div style="font-size:9px;color:var(--text-muted)">${d.date.slice(5)}</div>
                <div style="font-weight:700;color:${a?.present?'var(--success)':'var(--text-muted)'}">${a ? (a.present?'✅':'-') : '—'}</div>
              </div>`;
            }).join("") + `</div>`;
        }
      } else {
        const worksFiltered = data.pieceWork.filter(w => w.worker_id === wid && inRange(w.date));
        earn = worksFiltered.reduce((s,w) => s + w.total, 0);
        const totalPieces = worksFiltered.reduce((s,w) => s + w.qty, 0);
        extraHtml = `<div class="kpi green" style="padding:10px"><div class="kpi-label">عدد القطع</div><div class="kpi-value" style="font-size:16px">${fmt(totalPieces)}</div></div>`;
        
        if (range.weeks && range.weeks.length) {
          detailsHtml = range.weeks.map(w => {
            const weekWorks = worksFiltered.filter(x => x.date >= w.start && x.date <= w.end);
            const weekEarn = weekWorks.reduce((s,x) => s + x.total, 0);
            const rows = weekWorks.length ? weekWorks.map(x => {
              const c = data.cuts.find(cc => cc.id===x.cut_id);
              return `<tr><td>${x.date.slice(5)}</td><td>${c?c.name:'?'}</td><td>${x.color||'-'}</td><td>${fmt(x.qty)}</td><td>${fmt(x.total)} ج</td></tr>`;
            }).join("") : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">لا يوجد إنتاج</td></tr>`;
            return `<div style="padding:10px;background:var(--card);border:1px solid var(--border);border-radius:8px;margin-bottom:8px">
              <div style="font-weight:800;font-size:12px;margin-bottom:6px">📅 ${w.label} — <span style="color:var(--success)">${fmt(weekEarn)} ج</span></div>
              <table style="font-size:10px"><tr><th>التاريخ</th><th>القصة</th><th>اللون</th><th>العدد</th><th>الإجمالي</th></tr>${rows}</table>
            </div>`;
          }).join("");
        } else if (worksFiltered.length) {
          detailsHtml = `<div style="margin-top:10px;max-height:220px;overflow-y:auto">
            <table style="font-size:11px"><tr><th>التاريخ</th><th>القصة</th><th>اللون</th><th>العدد</th><th>الإجمالي</th></tr>
            ${worksFiltered.slice().sort((a,b) => new Date(b.date)-new Date(a.date)).map(w => {
              const c = data.cuts.find(x => x.id===w.cut_id);
              return `<tr><td>${w.date}</td><td>${c?c.name:'?'}</td><td>${w.color||'-'}</td><td>${fmt(w.qty)}</td><td>${fmt(w.total)} ج</td></tr>`;
            }).join("")}</table></div>`;
        }
      }
      
      const paidFiltered = data.payments.filter(p => p.worker_id === wid && inRange(p.date)).reduce((s,p) => s+p.amount, 0);
      const advFiltered = data.advances.filter(a => a.worker_id === wid && inRange(a.date)).reduce((s,a) => s+a.amount, 0);
      const net = earn - advFiltered - paidFiltered;
      
      details.innerHTML = `
        <div style="padding:14px;background:var(--bg-alt);border-radius:var(--radius-sm);border-right:4px solid var(--primary)">
          <div style="font-weight:800;margin-bottom:10px">📅 ${range.label}</div>
          <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:0">
            ${extraHtml}
            <div class="kpi blue" style="padding:10px"><div class="kpi-label">المستحقات</div><div class="kpi-value" style="font-size:16px">${fmt(earn)} ج</div></div>
            <div class="kpi orange" style="padding:10px"><div class="kpi-label">مصاريف</div><div class="kpi-value" style="font-size:16px">${fmt(advFiltered)} ج</div></div>
            <div class="kpi red" style="padding:10px"><div class="kpi-label">مدفوع</div><div class="kpi-value" style="font-size:16px">${fmt(paidFiltered)} ج</div></div>
            <div class="kpi ${net>=0?'purple':'red'}" style="padding:10px"><div class="kpi-label">الصافي</div><div class="kpi-value" style="font-size:16px;color:${net>=0?'var(--success)':'var(--danger)'}">${fmt(net)} ج</div></div>
          </div>
          ${detailsHtml}
        </div>
      `;
    }
  }
  
  // السجل
  let logs = data.payments.slice().reverse();
  if (wid) logs = logs.filter(l => l.worker_id === wid);
  if (range.start || range.end) {
    logs = logs.filter(l => {
      if (range.start && l.date < range.start) return false;
      if (range.end && l.date > range.end) return false;
      return true;
    });
  }
  logs = logs.slice(0, 30);
  const body = document.getElementById("payLogs");
  if (!body) return;
  if (!logs.length) { body.innerHTML = emptyState("لا يوجد مدفوعات", "سجل أول صرف"); return; }
  body.innerHTML = `<div class="table-wrap"><table><tr><th>العضو</th><th>المبلغ</th><th>ملاحظة</th><th>التاريخ</th><th></th></tr>
    ${logs.map(l => { const u = data.users.find(x => x.id===l.worker_id); return `<tr><td>${u?u.name:'?'}</td><td><b class="neg">${fmt(l.amount)} ج</b></td><td>${l.note||"-"}</td><td>${l.date}</td><td><button class="btn warning sm" onclick="editPayment(${l.id})">✏️</button> <button class="btn danger sm" onclick="delPay(${l.id})">🗑️</button></td></tr>`; }).join("")}
  </table></div>`;
}

function addPayment(){
  const wid = Number(document.getElementById("payWorker").value);
  const amt = Number(document.getElementById("payAmount").value);
  const note = document.getElementById("payNote").value;
  if (!wid) return toast("اختار العضو", "error");
  if (!amt || amt <= 0) return toast("مبلغ غير صحيح", "error");
  data.payments.push({ id: data.nextId.pay++, worker_id: wid, amount: amt, note, date: today() });
  save(); renderPayments();
  document.getElementById("payAmount").value = "";
  document.getElementById("payNote").value = "";
  toast(`تم صرف ${fmt(amt)} ج ✅`);
}

function delPay(id){
  openModal("حذف صرف", "سيتم الحذف.", () => { data.payments = data.payments.filter(x => x.id!==id); save(); renderPayments(); toast("تم الحذف"); });
}

// ============================================================
// ============ Reports (تفصيل أسبوعي) ============
// ============================================================
function renderWorkerReport(){
  const wSel = document.getElementById("repWorker");
  if (!wSel) return;
  const wv = wSel.value;
  wSel.innerHTML = `<option value="">— اختار —</option>` + data.users.map(u => `<option value="${u.id}">${ROLES[u.role]} ${u.name}</option>`).join("");
  wSel.value = wv;
  const wid = Number(wSel.value);
  const body = document.getElementById("reportBody");
  if (!wid) { body.innerHTML = emptyState("اختار عامل", "اختار من القائمة لعرض تقريره"); return; }
  const u = data.users.find(x => x.id===wid);
  const from = document.getElementById("repFrom").value;
  const to = document.getElementById("repTo").value;
  const inRange = (d) => (!from || d >= from) && (!to || d <= to);
  const isDaily = (u.role === "floor" || u.role === "overlock");

  let html = `<div class="report-header">
    <h2>${ROLES[u.role]} ${u.name}</h2>
    <p>تقرير مفصل أسبوعياً ${from||to ? `(${from||'البداية'} → ${to||'اليوم'})` : '(كل الفترة)'}</p>
  </div>`;

  // تجميع كل الأسابيع التي لها بيانات لهذا العامل
  let allWeeks = buildWeekOptions(52); // آخر سنة
  if (from || to) {
    allWeeks = allWeeks.filter(w => {
      if (from && w.end < from) return false;
      if (to && w.start > to) return false;
      return true;
    });
  }
  allWeeks = allWeeks.reverse(); // الأقدم أولاً

  // إجماليات عامة
  let grandEarn = 0, grandPieces = 0, grandPaid = 0, grandAdv = 0;

  const weeksHtml = allWeeks.map(w => {
    let weekEarn = 0, weekPieces = 0, weekDetails = "", weekAttHtml = "";
    
    if (isDaily) {
      const days = weekDays(new Date(w.start + "T00:00:00"));
      let present = 0, absent = 0;
      weekAttHtml = `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px">` +
        days.map(d => {
          const a = getAttendance(wid, d.date);
          if (a && a.present) { present++; weekEarn += Number(a.pay)||0; }
          if (a && !a.present) absent++;
          return `<div style="padding:6px;background:${a?.present?'rgba(16,185,129,.1)':'var(--bg)'};border:1px solid ${a?.present?'var(--success)':'var(--border)'};border-radius:6px;text-align:center;font-size:10px">
            <div style="font-weight:800">${d.name.slice(0,3)}</div>
            <div style="font-size:9px;color:var(--text-muted)">${d.date.slice(5)}</div>
            <div style="font-weight:700;color:${a?.present?'var(--success)':'var(--text-muted)'}">${a ? (a.present?'✅ حاضر':'❌ غايب') : '—'}</div>
            ${a?.present ? `<div style="font-size:9px;color:var(--text-muted)">${fmt(a.pay)} ج</div>` : ''}
          </div>`;
        }).join("") + `</div>`;
      weekDetails = `<div style="margin-top:6px;font-size:11px;color:var(--text-muted)">📅 حاضر: <b style="color:var(--success)">${present}</b> • غايب: <b style="color:var(--danger)">${absent}</b></div>`;
    } else {
      const weekWorks = data.pieceWork.filter(x => x.worker_id === wid && x.date >= w.start && x.date <= w.end);
      weekPieces = weekWorks.reduce((s,x) => s + x.qty, 0);
      weekEarn = weekWorks.reduce((s,x) => s + x.total, 0);
      if (weekWorks.length) {
        weekDetails = `<div style="margin-top:6px;max-height:160px;overflow-y:auto">
          <table style="font-size:10px"><tr><th>التاريخ</th><th>القصة</th><th>اللون</th><th>العدد</th><th>الإجمالي</th></tr>
          ${weekWorks.map(x => {
            const c = data.cuts.find(cc => cc.id===x.cut_id);
            return `<tr><td>${x.date.slice(5)}</td><td>${c?c.name:'?'}</td><td>${x.color||'-'}</td><td>${fmt(x.qty)}</td><td>${fmt(x.total)} ج</td></tr>`;
          }).join("")}</table>
        </div>`;
      } else {
        weekDetails = `<div style="margin-top:6px;font-size:11px;color:var(--text-muted)">لا يوجد إنتاج مسجل</div>`;
      }
    }
    
    const weekPaid = data.payments.filter(p => p.worker_id === wid && p.date >= w.start && p.date <= w.end).reduce((s,p) => s+p.amount, 0);
    const weekAdv = data.advances.filter(a => a.worker_id === wid && a.date >= w.start && a.date <= w.end).reduce((s,a) => s+a.amount, 0);
    grandEarn += weekEarn;
    grandPieces += weekPieces;
    grandPaid += weekPaid;
    grandAdv += weekAdv;
    const weekNet = weekEarn - weekPaid - weekAdv;
    
    // لا تعرض أسابيع فارغة تماماً
    if (weekEarn === 0 && weekPaid === 0 && weekAdv === 0 && weekPieces === 0) return "";
    
    return `<div class="card" style="margin-bottom:10px;border-right:4px solid ${weekNet>=0?'var(--success)':'var(--danger)'}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:6px;margin-bottom:6px">
        <div style="font-weight:800;font-size:13px">📅 أسبوع ${w.label}</div>
        <span class="badge ${weekNet>=0?'done':'late'}">صافي: ${fmt(weekNet)} ج</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:6px;font-size:11px;margin-bottom:6px">
        ${isDaily ? `<div><span style="color:var(--text-muted)">المستحقات:</span> <b style="color:var(--success)">${fmt(weekEarn)} ج</b></div>` : `<div><span style="color:var(--text-muted)">القطع:</span> <b>${fmt(weekPieces)}</b> • <b style="color:var(--success)">${fmt(weekEarn)} ج</b></div>`}
        <div><span style="color:var(--text-muted)">مدفوع:</span> <b style="color:var(--danger)">${fmt(weekPaid)} ج</b></div>
        <div><span style="color:var(--text-muted)">مصاريف:</span> <b style="color:var(--warning)">${fmt(weekAdv)} ج</b></div>
      </div>
      ${weekAttHtml}${weekDetails}
    </div>`;
  }).join("");

  const grandNet = grandEarn - grandPaid - grandAdv;
  html += `<div class="kpis">
    ${isDaily ? `<div class="kpi green"><div class="kpi-label">💰 إجمالي المستحقات</div><div class="kpi-value">${fmt(grandEarn)} ج</div></div>` : `<div class="kpi green"><div class="kpi-label">📦 إجمالي القطع</div><div class="kpi-value">${fmt(grandPieces)}</div></div><div class="kpi purple"><div class="kpi-label">💰 إجمالي الإنتاج</div><div class="kpi-value">${fmt(grandEarn)} ج</div></div>`}
    <div class="kpi orange"><div class="kpi-label">💸 مصاريف</div><div class="kpi-value">${fmt(grandAdv)} ج</div></div>
    <div class="kpi red"><div class="kpi-label">💵 مدفوع</div><div class="kpi-value">${fmt(grandPaid)} ج</div></div>
    <div class="kpi ${grandNet>=0?'blue':'red'}"><div class="kpi-label">✅ الصافي</div><div class="kpi-value ${grandNet>=0?'pos':'neg'}">${fmt(grandNet)} ج</div></div>
  </div>`;
  
  html += `<div class="card">
    <div class="card-header"><div class="card-title">📅 التفصيل الأسبوعي (${allWeeks.length} أسبوع)</div></div>
    ${weeksHtml || `<div class="empty"><div class="icon">📭</div><p>لا يوجد بيانات في هذه الفترة</p></div>`}
  </div>`;
  
  body.innerHTML = html;
}

// ============================================================
// ============ Modals ============
// ============================================================
function openModal(title, body, cb){
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").textContent = body;
  document.getElementById("modalBg").classList.add("show");
  confirmCb = cb;
}
function openInfoModal(title, html){
  document.getElementById("modalTitle").textContent = title;
  document.getElementById("modalBody").innerHTML = html;
  document.getElementById("modalBody").style.color = "var(--text)";
  document.getElementById("modalBg").classList.add("show");
  confirmCb = null;
  const btn = document.querySelector("#modalBg .modal-actions .btn.danger");
  if (btn) btn.style.display = "none";
}
function modalClose(){
  document.getElementById("modalBg").classList.remove("show");
  document.getElementById("modalBody").style.color = "";
  const btn = document.querySelector("#modalBg .modal-actions .btn.danger");
  if (btn) btn.style.display = "";
  confirmCb = null;
}
function modalConfirm(){
  if (confirmCb) confirmCb();
  modalClose();
}

// ============================================================
// ============ Backup ============
// ============================================================
function backupData(){
  const blob = new Blob([JSON.stringify(data,null,2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `africano_backup_${today()}.json`; a.click();
  toast("تم التحميل ✅");
}
function restoreData(e){
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const d = JSON.parse(ev.target.result);
      if (!d.users) throw "ملف غير صالح";
      openModal("استرجاع", "سيتم استبدال كل البيانات. متابعة؟", () => { data = d; save(); renderAll(); toast("تم الاسترجاع ✅"); });
    } catch(err) { toast("ملف غير صالح", "error"); }
  };
  reader.readAsText(file);
}
function wipeAll(){
  openModal("حذف كل البيانات", "⚠️ لا يمكن التراجع!", () => {
    data = { users: [], products: [], cuts: [], pieceWork: [], advances: [], payments: [], attendance: [], nextId: { user:1, prod:1, cut:1, work:1, adv:1, pay:1 } };
    save(); renderAll(); toast("تم الحذف");
  });
}

function downloadCSV(csv, filename){
  const blob = new Blob(["\uFEFF"+csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  toast("تم التصدير ✅");
}

function emptyState(title, sub){
  return `<div class="empty"><div class="icon">📭</div><p><b>${title}</b></p><p style="font-size:11px;margin-top:4px">${sub}</p></div>`;
}

function go(page, ev){
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  const target = document.getElementById("page-"+page);
  if (!target) return;
  target.classList.add("active");
  if (ev && ev.target) {
    const navItem = ev.target.closest(".nav-item");
    if (navItem) navItem.classList.add("active");
  }
  document.getElementById("sidebar").classList.remove("open");
}

function renderAll(){
  renderDashboard();
  renderInventory();
  renderTeam();
  renderProducts();
  renderCuts();
  renderWorkMachine();
  renderWorkIron();
  renderAttendance();
  renderAdvances();
  renderPayments();
  renderWorkerReport();
  if (!document.getElementById("payRangeControls").innerHTML) onPayRangeChange();
}

// ============================================================
// ============ Boot ============
// ============================================================
window.addEventListener("DOMContentLoaded", () => {
  const totalDuration = 2500;
  const bar = document.getElementById("loaderProgressBar");
  const loader = document.getElementById("loader");
  const startTime = Date.now();
  
  function updateProgress() {
    const elapsed = Date.now() - startTime;
    const pct = Math.min(100, (elapsed / totalDuration) * 100);
    if (bar) bar.style.width = pct + "%";
    if (elapsed < totalDuration) {
      requestAnimationFrame(updateProgress);
    } else {
      if (loader) {
        loader.classList.add("hidden");
        setTimeout(() => { if (loader) loader.style.display = "none"; }, 600);
      }
    }
  }
  updateProgress();
  
  load();
  data.users.forEach(u => {
    if ((u.role==="floor"||u.role==="overlock") && u.daily_rate && !u.weekly_rate) {
      u.weekly_rate = Number(u.daily_rate) * 6;
      delete u.daily_rate;
    }
  });
  
  const id = sessionStorage.getItem(CURRENT_USER_KEY);
  if (id) {
    setTimeout(() => {
      document.getElementById("login").style.display = "none";
      document.getElementById("app").style.display = "block";
      renderAll();
      updateUserBadge();
    }, totalDuration + 100);
  } else {
    setTimeout(() => {
      const pw = document.getElementById("pwInput");
      if (pw) pw.focus();
    }, totalDuration + 100);
  }
});