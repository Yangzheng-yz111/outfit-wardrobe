// ===== 我的衣橱 app.js =====
// 数据：localStorage（结构）+ IndexedDB（照片 blob）

/* ================= 常量 ================= */
const CATEGORIES = ["上装", "下装", "外套", "连衣裙", "鞋", "包", "配饰"];
const COLORS = [
  "黑色", "白色", "灰色", "米色", "棕色", "卡其", "藏青",
  "蓝色", "红色", "粉色", "橙色", "黄色", "绿色", "紫色",
];
const COLOR_HEX = {
  "黑色": "#2b2b2b", "白色": "#f2f0ec", "灰色": "#9a9a9a", "米色": "#e8dcc8",
  "棕色": "#7a5230", "卡其": "#b8a67e", "藏青": "#2c3e5c", "蓝色": "#4a7fb5",
  "红色": "#c0392b", "粉色": "#e8a0b8", "橙色": "#e08a3c", "黄色": "#e6c34a",
  "绿色": "#6a9a5b", "紫色": "#8a6bb0",
};
const SEASONS = ["春", "夏", "秋", "冬"];
const OCCASIONS = ["日常", "工作", "正式", "运动", "居家"];

/* ================= IndexedDB（照片） ================= */
const DB_NAME = "wardrobe-db";
const DB_STORE = "photos";
let _dbPromise = null;

function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

function photoPut(id, blob) {
  return openDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).put(blob, id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  }));
}
function photoGet(id) {
  return openDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction(DB_STORE, "readonly");
    const rq = tx.objectStore(DB_STORE).get(id);
    rq.onsuccess = () => res(rq.result || null);
    rq.onerror = () => rej(rq.error);
  }));
}
function photoDel(id) {
  return openDB().then((db) => new Promise((res, rej) => {
    const tx = db.transaction(DB_STORE, "readwrite");
    tx.objectStore(DB_STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  }));
}

/* ================= localStorage（结构数据） ================= */
const LS = {
  clothes: "wardrobe_clothes",
  outfits: "wardrobe_outfits",
  logs: "wardrobe_logs",
};
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ================= 状态 ================= */
let state = {
  clothes: load(LS.clothes, []),
  outfits: load(LS.outfits, []),
  logs: load(LS.logs, []),
  editingId: null,
  photoBlob: null,   // 当前表单待保存的照片 blob（未落库）
};

/* ================= 工具 ================= */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

function renderThumb(el, photoId, fallbackText) {
  if (photoId) {
    photoGet(photoId).then((blob) => {
      if (blob) {
        const url = URL.createObjectURL(blob);
        const img = document.createElement("img");
        img.src = url;
        img.onload = () => URL.revokeObjectURL(url);
        el.innerHTML = "";
        el.appendChild(img);
      } else {
        el.textContent = fallbackText || "";
      }
    });
  } else {
    el.textContent = fallbackText || "";
  }
}

/* ================= 导航 ================= */
function initTabs() {
  $$(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".tab").forEach((b) => b.classList.remove("active"));
      $$(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      $("#" + btn.dataset.tab).classList.add("active");
      renderCurrent();
    });
  });
}

function renderCurrent() {
  const active = $(".panel.active");
  if (!active) return;
  const id = active.id;
  if (id === "wardrobe") renderWardrobe();
  else if (id === "outfits") renderOutfits();
  else if (id === "log") renderLog();
  else if (id === "stats") renderStats();
}

/* ================= 衣橱 ================= */
function initFilters() {
  const catSel = $("#filter-category");
  catSel.innerHTML = '<option value="">全部分类</option>' +
    CATEGORIES.map((c) => `<option>${c}</option>`).join("");
  const seaSel = $("#filter-season");
  seaSel.innerHTML = '<option value="">全部季节</option>' +
    SEASONS.map((s) => `<option>${s}</option>`).join("");
  [catSel, seaSel, $("#filter-search")].forEach((el) =>
    el.addEventListener("input", renderWardrobe));
}

function filteredClothes() {
  const cat = $("#filter-category").value;
  const sea = $("#filter-season").value;
  const q = $("#filter-search").value.trim().toLowerCase();
  return state.clothes.filter((c) => {
    if (cat && c.category !== cat) return false;
    if (sea && !(c.seasons || []).includes(sea)) return false;
    if (q && !c.name.toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderWardrobe() {
  const list = filteredClothes();
  const grid = $("#clothes-grid");
  grid.innerHTML = "";
  $("#clothes-count").textContent = `${list.length} / ${state.clothes.length} 件`;
  $("#empty-wardrobe").hidden = state.clothes.length > 0;
  list.forEach((c) => grid.appendChild(clothesCard(c)));
}

function clothesCard(c) {
  const div = document.createElement("div");
  div.className = "clothes-card";
  div.innerHTML = `
    <div class="thumb"></div>
    <div class="info">
      <div class="name">${esc(c.name)}</div>
      <div class="meta">${esc(c.category)} · ${(c.seasons || []).join("/") || "—"}</div>
      <div class="dots"></div>
    </div>`;
  const thumb = div.querySelector(".thumb");
  if (c.photoId) {
    renderThumb(thumb, c.photoId, c.category);
  } else {
    thumb.textContent = c.category;
  }
  const dots = div.querySelector(".dots");
  (c.colors || []).forEach((col) => {
    const d = document.createElement("span");
    d.className = "dot";
    d.style.background = COLOR_HEX[col] || "#ccc";
    d.title = col;
    dots.appendChild(d);
  });
  div.addEventListener("click", () => openModal(c.id));
  return div;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (m) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

/* ================= 表单弹窗 ================= */
function initModal() {
  // 分类下拉
  $("#f-category").innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join("");
  // 颜色 chips
  $("#f-colors").innerHTML = COLORS.map((c) =>
    `<span class="chip" data-val="${c}"><span class="swatch" style="background:${COLOR_HEX[c]}"></span>${c}</span>`).join("");
  // 季节 chips
  $("#f-seasons").innerHTML = SEASONS.map((s) => `<span class="chip" data-val="${s}">${s}</span>`).join("");
  // 场合 chips
  $("#f-occasions").innerHTML = OCCASIONS.map((o) => `<span class="chip" data-val="${o}">${o}</span>`).join("");

  // chips 点击切换
  $$("#f-colors .chip, #f-seasons .chip, #f-occasions .chip").forEach((chip) => {
    chip.addEventListener("click", () => chip.classList.toggle("on"));
  });

  // 照片上传（点击：label 默认行为触发透明覆盖的 input；拖入：桌面端用）
  const drop = $("#photo-drop");
  const input = $("#photo-input");
  input.addEventListener("change", () => {
    if (input.files && input.files[0]) setPhotoPreview(input.files[0]);
  });
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.style.borderColor = "var(--accent)"; });
  drop.addEventListener("dragleave", () => { drop.style.borderColor = ""; });
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.style.borderColor = "";
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) setPhotoPreview(f);
  });

  $("#add-clothes-btn").addEventListener("click", () => openModal(null));
  $("#modal-close").addEventListener("click", closeModal);
  $("#modal-cancel").addEventListener("click", closeModal);
  $("#modal-save").addEventListener("click", saveClothes);
  $("#modal").addEventListener("click", (e) => { if (e.target === $("#modal")) closeModal(); });
}

function setPhotoPreview(file) {
  // 用 Image + canvas 统一转 JPEG，兼容 iPad 相册的 HEIC 等格式，并压缩体积
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      const maxDim = 1200;
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (w > h && w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
      else if (h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
      canvas.width = w; canvas.height = h;
      canvas.getContext("2d").drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (blob) state.photoBlob = blob;
        $("#photo-preview").hidden = false;
        $("#photo-preview").src = canvas.toDataURL("image/jpeg", 0.85);
        $("#photo-placeholder").style.display = "none";
        URL.revokeObjectURL(url);
      }, "image/jpeg", 0.85);
    } catch (err) {
      fallback();
    }
  };
  img.onerror = () => fallback();
  img.src = url;

  function fallback() {
    state.photoBlob = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      $("#photo-preview").hidden = false;
      $("#photo-preview").src = e.target.result;
      $("#photo-placeholder").style.display = "none";
    };
    reader.readAsDataURL(file);
    URL.revokeObjectURL(url);
  }
}

function getChips(containerSel) {
  return $$(containerSel + " .chip.on").map((c) => c.dataset.val);
}

function openModal(clothesId) {
  state.editingId = clothesId;
  state.photoBlob = null;
  $("#modal-title").textContent = clothesId ? "编辑衣服" : "添加衣服";
  // 重置
  $("#f-name").value = "";
  $("#f-price").value = "";
  $("#f-purchase").value = "";
  $("#f-note").value = "";
  $("#photo-preview").hidden = true;
  $("#photo-preview").src = "";
  $("#photo-placeholder").style.display = "";
  $("#photo-input").value = "";
  $$(".modal .chip").forEach((c) => c.classList.remove("on"));

  if (clothesId) {
    const c = state.clothes.find((x) => x.id === clothesId);
    if (c) {
      $("#f-name").value = c.name;
      $("#f-category").value = c.category;
      $("#f-price").value = c.price ?? "";
      $("#f-purchase").value = c.purchaseDate ?? "";
      $("#f-note").value = c.note ?? "";
      (c.colors || []).forEach((v) => setChip("f-colors", v, true));
      (c.seasons || []).forEach((v) => setChip("f-seasons", v, true));
      (c.occasions || []).forEach((v) => setChip("f-occasions", v, true));
      if (c.photoId) {
        photoGet(c.photoId).then((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            $("#photo-preview").hidden = false;
            $("#photo-preview").src = url;
            $("#photo-placeholder").style.display = "none";
          }
        });
      }
    }
  }
  $("#modal").hidden = false;
  $("#f-name").focus();
}

function setChip(containerId, val, on) {
  const chip = $(`#${containerId} .chip[data-val="${val}"]`);
  if (chip) chip.classList.toggle("on", on);
}

function closeModal() {
  $("#modal").hidden = true;
  state.editingId = null;
  state.photoBlob = null;
}

async function saveClothes() {
  const name = $("#f-name").value.trim();
  if (!name) { alert("请填写名称"); return; }
  const category = $("#f-category").value;
  const colors = getChips("#f-colors");
  const seasons = getChips("#f-seasons");
  const occasions = getChips("#f-occasions");
  const price = $("#f-price").value ? parseFloat($("#f-price").value) : null;
  const purchaseDate = $("#f-purchase").value || null;
  const note = $("#f-note").value.trim();

  let photoId = null;
  if (state.editingId) {
    const old = state.clothes.find((x) => x.id === state.editingId);
    photoId = old ? old.photoId : null;
  }

  // 新照片落库
  if (state.photoBlob) {
    if (photoId) await photoDel(photoId);
    photoId = uid();
    await photoPut(photoId, state.photoBlob);
  }

  if (state.editingId) {
    const i = state.clothes.findIndex((x) => x.id === state.editingId);
    const prev = state.clothes[i];
    state.clothes[i] = { ...prev, name, category, colors, seasons, occasions, price, purchaseDate, note, photoId };
  } else {
    state.clothes.push({
      id: uid(), name, category, colors, seasons, occasions,
      price, purchaseDate, note, photoId, createdAt: Date.now(),
    });
  }
  save(LS.clothes, state.clothes);
  closeModal();
  renderWardrobe();
}

/* ================= 搭配 ================= */
function initOutfits() {
  $("#outfit-occasion").innerHTML = '<option value="">全部场合</option>' +
    OCCASIONS.map((o) => `<option>${o}</option>`).join("");
  $("#outfit-season").innerHTML = '<option value="">全部季节</option>' +
    SEASONS.map((s) => `<option>${s}</option>`).join("");
  $("#generate-btn").addEventListener("click", generateOutfit);
}

function renderOutfits() {
  const list = $("#outfits-list");
  list.innerHTML = "";
  $("#empty-outfits").hidden = state.outfits.length > 0;
  state.outfits.forEach((o) => list.appendChild(outfitCard(o)));
}

function generateOutfit() {
  const occ = $("#outfit-occasion").value;
  const sea = $("#outfit-season").value;
  const pool = state.clothes.filter((c) => {
    if (occ && !(c.occasions || []).includes(occ)) return false;
    if (sea && !(c.seasons || []).includes(sea)) return false;
    return true;
  });
  if (pool.length === 0) { alert("没有符合条件的衣服，先录入或放宽筛选"); return; }

  const byCat = {};
  pool.forEach((c) => { (byCat[c.category] = byCat[c.category] || []).push(c); });

  // 基础组合：上装 + 下装/连衣裙 + 鞋，可选外套
  const tops = byCat["上装"] || [];
  const bottoms = byCat["下装"] || [];
  const dresses = byCat["连衣裙"] || [];
  const shoes = byCat["鞋"] || [];
  const outer = byCat["外套"] || [];

  const combos = [];
  if (dresses.length && shoes.length) {
    dresses.forEach((d) => shoes.forEach((s) => combos.push([d, s])));
  }
  if (tops.length && bottoms.length && shoes.length) {
    tops.forEach((t) => bottoms.forEach((b) => shoes.forEach((s) => combos.push([t, b, s]))));
  }
  if (combos.length === 0) { alert("需要至少「上装+下装+鞋」或「连衣裙+鞋」才能自动搭配"); return; }

  // 颜色协调过滤：全部中性色，或含至少一个彩色但避免红绿/蓝橙冲突？简单做：优先同色系或中性色
  const scored = combos.map((items) => {
    const cols = items.flatMap((c) => c.colors || []);
    const neutral = ["黑色", "白色", "灰色", "米色", "卡其", "藏青"];
    const neutrals = cols.filter((c) => neutral.includes(c)).length;
    return { items, score: neutrals };
  });
  scored.sort((a, b) => b.score - a.score);
  // 随机取 4 套（中性色多的靠前）
  const picked = [];
  const seen = new Set();
  for (const s of scored) {
    const key = s.items.map((x) => x.id).join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(s.items);
    if (picked.length >= 4) break;
  }
  if (picked.length === 0) { alert("没有可生成的搭配"); return; }

  picked.forEach((items, i) => {
    state.outfits.unshift({
      id: uid(), name: `自动搭配 ${new Date().toLocaleDateString()} #${state.outfits.length + i + 1}`,
      clothingIds: items.map((x) => x.id), createdAt: Date.now(), timesWorn: 0, note: "",
    });
  });
  save(LS.outfits, state.outfits);
  renderOutfits();
}

function outfitCard(o) {
  const div = document.createElement("div");
  div.className = "outfit-card";
  const items = o.clothingIds.map((id) => state.clothes.find((c) => c.id === id)).filter(Boolean);
  const cats = [...new Set(items.map((c) => c.category))].join(" / ");
  div.innerHTML = `
    <div class="head">
      <span class="nm">${esc(o.name)}</span>
      <span class="tag">${cats} · 穿过 ${o.timesWorn} 次</span>
    </div>
    <div class="outfit-thumbs"></div>
    <div class="foot">
      <button class="btn small" data-act="wear">记录今天穿了这套</button>
      <button class="btn small danger" data-act="del">删除</button>
    </div>`;
  const thumbs = div.querySelector(".outfit-thumbs");
  items.forEach((c) => {
    const t = document.createElement("div");
    t.className = "outfit-thumb";
    renderThumb(t, c.photoId, c.name.slice(0, 4));
    thumbs.appendChild(t);
  });
  div.querySelector('[data-act="wear"]').addEventListener("click", () => logOutfit(o.id));
  div.querySelector('[data-act="del"]').addEventListener("click", () => {
    if (confirm("删除这套搭配？")) {
      state.outfits = state.outfits.filter((x) => x.id !== o.id);
      save(LS.outfits, state.outfits);
      renderOutfits();
    }
  });
  return div;
}

/* ================= 记录 ================= */
function initLog() {
  $("#log-date").value = new Date().toISOString().slice(0, 10);
  $("#log-add-btn").addEventListener("click", () => {
    const date = $("#log-date").value;
    if (!date) { alert("请选日期"); return; }
    const picked = prompt(
      "输入要记录的搭配名称（或留空记最后一套）：\n可先到「搭配」页看，也可直接输衣橱衣服名用「/」分隔，如：白T恤/牛仔裤/运动鞋",
    );
    if (picked === null) return;
    // 简单匹配：按名称找衣服
    const names = picked.split(/[\/,，、]/).map((s) => s.trim()).filter(Boolean);
    let items = [];
    if (names.length) {
      items = names.map((n) => state.clothes.find((c) => c.name.includes(n))).filter(Boolean);
    }
    if (items.length === 0) { alert("没匹配到衣服，请在衣橱里先录入或用搭配页"); return; }
    const outfitId = null; // 自由记录，不挂搭配
    state.logs.push({ id: uid(), date, outfitId, clothingIds: items.map((x) => x.id), note: "" });
    save(LS.logs, state.logs);
    renderLog();
  });
}

function renderLog() {
  const list = $("#log-list");
  list.innerHTML = "";
  $("#empty-log").hidden = state.logs.length > 0;
  const sorted = [...state.logs].sort((a, b) => (a.date < b.date ? 1 : -1));
  sorted.forEach((l) => list.appendChild(logItem(l)));
}

function logItem(l) {
  const div = document.createElement("div");
  div.className = "log-item";
  const items = (l.clothingIds || []).map((id) => state.clothes.find((c) => c.id === id)).filter(Boolean);
  div.innerHTML = `<div class="date">${l.date}</div><div class="thumbs"></div>
    <button class="btn small danger" data-act="del" style="margin-left:auto">删除</button>`;
  const thumbs = div.querySelector(".thumbs");
  items.forEach((c) => {
    const t = document.createElement("div");
    t.className = "mini";
    renderThumb(t, c.photoId, c.name.slice(0, 3));
    thumbs.appendChild(t);
  });
  div.querySelector('[data-act="del"]').addEventListener("click", () => {
    state.logs = state.logs.filter((x) => x.id !== l.id);
    save(LS.logs, state.logs);
    renderLog();
  });
  return div;
}

function logOutfit(outfitId) {
  const date = new Date().toISOString().slice(0, 10);
  const o = state.outfits.find((x) => x.id === outfitId);
  if (o) o.timesWorn = (o.timesWorn || 0) + 1;
  save(LS.outfits, state.outfits);
  state.logs.push({ id: uid(), date, outfitId, clothingIds: o ? o.clothingIds : [], note: "" });
  save(LS.logs, state.logs);
  renderOutfits();
}

/* ================= 统计 ================= */
function renderStats() {
  const box = $("#stats-content");
  const clothes = state.clothes;
  $("#empty-stats").hidden = clothes.length > 0;
  if (clothes.length === 0) { box.innerHTML = ""; return; }

  // 每件衣服穿着次数（从 logs）
  const wearCount = {};
  state.logs.forEach((l) => {
    (l.clothingIds || []).forEach((id) => { wearCount[id] = (wearCount[id] || 0) + 1; });
  });

  // 分类分布
  const byCat = {};
  clothes.forEach((c) => { byCat[c.category] = (byCat[c.category] || 0) + 1; });
  const totalCat = clothes.length;

  // 闲置（从未穿过 或 30天没穿）
  const neverWorn = clothes.filter((c) => !wearCount[c.id]);
  const idle = clothes.filter((c) => {
    if (wearCount[c.id]) return false;
    return true;
  });

  // 总花费
  const totalSpend = clothes.reduce((s, c) => s + (Number(c.price) || 0), 0);

  box.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <h3>总览</h3>
        <div class="stat-row"><span>衣物总数</span><b>${clothes.length} 件</b></div>
        <div class="stat-row"><span>搭配套数</span><b>${state.outfits.length} 套</b></div>
        <div class="stat-row"><span>穿搭记录</span><b>${state.logs.length} 次</b></div>
        <div class="stat-row"><span>累计花费</span><b>¥${totalSpend.toFixed(0)}</b></div>
      </div>
      <div class="stat-card">
        <h3>分类分布</h3>
        ${CATEGORIES.map((cat) => {
          const n = byCat[cat] || 0;
          const pct = totalCat ? (n / totalCat * 100) : 0;
          return `<div class="stat-row"><span>${cat}</span>
            <span class="bar"><i style="width:${pct}%"></i></span><b>${n}</b></div>`;
        }).join("")}
      </div>
      <div class="stat-card">
        <h3>闲置（从未穿过）</h3>
        <div class="idle-list">
          ${neverWorn.length === 0 ? "<p style='color:var(--muted);font-size:13px'>没有闲置，全部穿过 👍</p>" :
            neverWorn.slice(0, 12).map((c) => `<div class="item"><span>${esc(c.name)}</span><span style="color:var(--muted)">${c.category}</span></div>`).join("") +
            (neverWorn.length > 12 ? `<div class="item" style="color:var(--muted)">…还有 ${neverWorn.length - 12} 件</div>` : "")}
        </div>
      </div>
      <div class="stat-card">
        <h3>穿着次数 Top</h3>
        <div class="idle-list">
          ${clothes.filter((c) => wearCount[c.id]).sort((a, b) => wearCount[b.id] - wearCount[a.id]).slice(0, 10)
            .map((c) => `<div class="item"><span>${esc(c.name)}</span><b>${wearCount[c.id]} 次</b></div>`).join("") ||
            "<p style='color:var(--muted);font-size:13px'>还没有穿搭记录</p>"}
        </div>
      </div>
    </div>`;
}

/* ================= 备份 ================= */
function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

async function exportBackup() {
  const ids = new Set();
  state.clothes.forEach((c) => { if (c.photoId) ids.add(c.photoId); });
  const photos = {};
  for (const id of ids) {
    const blob = await photoGet(id);
    if (blob) photos[id] = await blobToBase64(blob);
  }
  const data = {
    clothes: state.clothes, outfits: state.outfits, logs: state.logs, photos,
  };
  const json = JSON.stringify(data);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `衣橱备份-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function importBackup(file) {
  const r = new FileReader();
  r.onload = async (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!Array.isArray(data.clothes)) throw new Error("备份文件无效");
      state.clothes = data.clothes;
      state.outfits = data.outfits || [];
      state.logs = data.logs || [];
      save(LS.clothes, state.clothes);
      save(LS.outfits, state.outfits);
      save(LS.logs, state.logs);
      for (const [id, dataUrl] of Object.entries(data.photos || {})) {
        const blob = await fetch(dataUrl).then((r) => r.blob());
        await photoPut(id, blob);
      }
      renderWardrobe();
      alert("导入成功");
    } catch (err) {
      alert("导入失败：" + err.message);
    }
  };
  r.readAsText(file);
}

function initBackup() {
  $("#export-btn").addEventListener("click", exportBackup);
  $("#import-btn").addEventListener("click", () => $("#import-input").click());
  $("#import-input").addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) importBackup(e.target.files[0]);
  });
}

/* ================= 启动 ================= */
function boot() {
  initTabs();
  initFilters();
  initModal();
  initOutfits();
  initLog();
  initBackup();
  renderWardrobe();
}
document.addEventListener("DOMContentLoaded", boot);

// 注册 service worker（离线缓存，部署后生效）
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
