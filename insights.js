/* ================= 衣橱统计报告 ================= */
let reportPeriod = "annual";
let reportCategory = "";
let reportStart;
let reportEnd;

const reportDay = 86400000;
const dateKey = (date) => [
  date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")
].join("-");
const parseDay = (day) => new Date(day + "T00:00:00");
const dayNumber = (day) => Date.parse(day + "T00:00:00Z") / reportDay;
const money = (value) => "¥" + value.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
const percent = (part, total) => total ? part / total * 100 : 0;
const priceKnown = (item) => item.price != null && item.price !== "" && Number.isFinite(Number(item.price));

function initInsights() {
  const now = new Date();
  $("#quarter-label").textContent = "Q" + (Math.floor(now.getMonth() / 3) + 1);
  $("#month-label").textContent = now.getMonth() + 1 + "月";
  reportStart = $("#report-start").value = dateKey(new Date(now.getFullYear(), 0, 1));
  reportEnd = $("#report-end").value = dateKey(now);
  $$(".period").forEach((button) => button.addEventListener("click", () => {
    reportPeriod = button.dataset.period;
    $$(".period").forEach((tab) => {
      tab.classList.toggle("active", tab === button);
      tab.setAttribute("aria-pressed", String(tab === button));
    });
    $("#report-range").hidden = reportPeriod !== "custom";
    if (reportPeriod === "custom") {
      $("#report-start").value = reportStart;
      $("#report-end").value = reportEnd;
    }
    renderStats();
  }));
  $("#report-range").addEventListener("submit", (event) => {
    event.preventDefault();
    const start = $("#report-start").value;
    const end = $("#report-end").value;
    if (start > end) {
      alert("开始日期不能晚于结束日期。");
      return;
    }
    reportStart = start;
    reportEnd = end;
    renderStats();
  });
}

function reportWindow() {
  const now = new Date();
  const month = now.getMonth();
  let firstMonth = 0;
  if (reportPeriod === "quarterly") firstMonth = Math.floor(month / 3) * 3;
  if (reportPeriod === "monthly") firstMonth = month;
  const start = reportPeriod === "custom" && reportStart ? reportStart : dateKey(new Date(now.getFullYear(), firstMonth, 1));
  const end = reportPeriod === "custom" && reportEnd ? reportEnd : dateKey(now);
  return { start, end, days: Math.max(1, dayNumber(end) - dayNumber(start) + 1) };
}

function reportData(window) {
  const { start, end } = window;
  const clothes = state.clothes;
  const byId = new Map(clothes.map((item) => [item.id, item]));
  const logs = state.logs.filter((log) => log.date >= start && log.date <= end);
  const dates = new Map();
  const wearCount = new Map();
  const lastWorn = new Map();
  const combinations = new Map();
  const pairs = new Map();
  for (const log of logs) {
    dates.set(log.date, (dates.get(log.date) || 0) + 1);
    const ids = [...new Set(log.clothingIds || [])].sort();
    if (ids.length) {
      const key = JSON.stringify(ids);
      combinations.set(key, (combinations.get(key) || 0) + 1);
    }
    for (const [index, id] of ids.entries()) {
      wearCount.set(id, (wearCount.get(id) || 0) + 1);
      if (!lastWorn.has(id) || lastWorn.get(id) < log.date) lastWorn.set(id, log.date);
      if (!byId.has(id)) continue;
      for (const other of ids.slice(index + 1)) {
        if (!byId.has(other)) continue;
        const key = JSON.stringify([id, other]);
        pairs.set(key, (pairs.get(key) || 0) + 1);
      }
    }
  }
  const garments = clothes.map((item) => {
    const wears = wearCount.get(item.id) || 0;
    const last = lastWorn.get(item.id);
    return {
      item, wears, last,
      cpw: wears && priceKnown(item) ? Number(item.price) / wears : null,
      idleDays: last ? dayNumber(end) - dayNumber(last) : null,
    };
  }).sort((a, b) => b.wears - a.wears);
  const totalSpend = clothes.reduce((total, item) => total + (priceKnown(item) ? Number(item.price) : 0), 0);
  return { clothes, logs, dates, combinations, pairs, byId, garments, totalSpend };
}

function reportSection(number, title, caption) {
  return `<div class="report-section-head"><h2><span>${number}.</span> ${title}</h2><span class="eyebrow">${caption}</span></div>`;
}

function reportMetric(label, value, detail) {
  return `<div class="metric"><span class="eyebrow">${label}</span><strong>${value}</strong><p>${detail}</p></div>`;
}

function reportRows(rows) {
  return rows.map(([label, value]) => `<div class="report-row"><span>${label}</span><strong>${value}</strong></div>`).join("");
}

function reportBars(labels, counts, total) {
  return labels.map((label, index) => `<div class="distribution-row"><span>${esc(label)}</span><span class="report-bar"><i style="width:${percent(counts[index], total)}%"></i></span><strong>${counts[index]}</strong></div>`).join("");
}

function reportHeatmap(dates, start, end) {
  // One calendar grid per year for bounded rendering, using the selected window's latest year.
  const year = parseDay(end).getFullYear();
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);
  const offset = (yearStart.getDay() + 6) % 7;
  const cells = Array.from({ length: offset }, () => '<span class="heat-cell blank"></span>');
  const months = [];
  for (const day = new Date(yearStart); day <= yearEnd; day.setDate(day.getDate() + 1)) {
    const key = dateKey(day);
    const column = Math.floor(cells.length / 7) + 1;
    if (day.getDate() === 1) months.push(`<span style="grid-column:${column}">${day.getMonth() + 1}月</span>`);
    const inRange = key >= start && key <= end;
    const count = inRange ? dates.get(key) || 0 : 0;
    cells.push(`<span class="heat-cell ${inRange ? "level-" + Math.min(4, count) : "outside"}" title="${key} · ${inRange ? count + " 次记录" : "范围外"}" aria-label="${key}，${inRange ? count + " 次记录" : "范围外"}"></span>`);
  }
  return `<div class="heatmap-scroll"><div class="heatmap-inner"><div class="heat-months">${months.join("")}</div><div class="heat-grid">${cells.join("")}</div></div></div>`;
}

function reportMonthly(dates, end) {
  const year = parseDay(end).getFullYear();
  const counts = Array(12).fill(0);
  for (const day of dates.keys()) {
    if (day.startsWith(year + "-")) counts[Number(day.slice(5, 7)) - 1]++;
  }
  return `<div class="monthly-chart">${counts.map((count, index) =>
    `<div class="month-column" title="${index + 1}月：${count} 天"><span class="month-count">${count}</span><div class="month-track"><i style="height:${count / 31 * 100}%"></i></div><span>${index + 1}月</span></div>`
  ).join("")}</div>`;
}

function reportGarments(data) {
  const garments = reportCategory ? data.garments.filter((g) => g.item.category === reportCategory) : data.garments;
  const priced = garments.filter((g) => g.cpw !== null);
  const maxWears = Math.max(1, ...priced.map((g) => g.wears));
  const maxCPW = Math.max(1, ...priced.map((g) => g.cpw));
  const points = priced.map((g) =>
    `<button class="scatter-point" type="button" data-garment="${esc(g.item.id)}" style="left:${g.wears / maxWears * 94}%;bottom:${g.cpw / maxCPW * 92}%" title="${esc(g.item.name)} · ${g.wears} 次 · ${money(g.cpw)}/次" aria-label="${esc(g.item.name)}"></button>`
  ).join("");
  return `<div class="performance-grid">
    <div class="report-card">
      <h3>穿着次数 × 单次成本</h3><p class="muted">单次成本 = 录入价格 / 所选时段穿着次数。点击散点查看单品档案。</p>
      ${priced.length ? `<div class="scatter-wrap"><span class="scatter-y">¥ / 次</span><div class="scatter-grid">${points}</div><div class="scatter-x"><span>0</span><span>${maxWears} 次</span></div></div>` : '<p class="chart-empty">暂无同时具备价格和穿着记录的单品</p>'}
    </div>
    <div class="ledger">
      <table><thead><tr><th>单品</th><th>次数</th><th>单次成本</th><th>最近穿着</th><th>闲置</th></tr></thead><tbody>
      ${garments.map((g) => `<tr><td><button type="button" class="garment-link" data-garment="${esc(g.item.id)}"><span class="garment-photo" data-photo="${esc(g.item.photoId || "")}" data-fallback="${esc(g.item.category || "")}"></span><span><b>${esc(g.item.name)}</b><small>${esc(g.item.category)}</small></span></button></td><td>${g.wears}</td><td class="accent">${g.cpw === null ? "—" : money(g.cpw)}</td><td>${g.last || "—"}</td><td>${g.idleDays === null ? "未穿" : g.idleDays + "天"}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">暂无单品</td></tr>'}
      </tbody></table>
    </div>
  </div>`;
}

function renderGarmentReport(data) {
  $("#garment-report").innerHTML = reportGarments(data);
  $$("#garment-report .garment-photo").forEach((thumb) => renderThumb(thumb, thumb.dataset.photo, thumb.dataset.fallback));
  $$("#garment-report [data-garment]").forEach((button) => button.addEventListener("click", () => openModal(button.dataset.garment)));
}

function renderStats() {
  if (!loaded) {
    $("#stats-content").innerHTML = '<p class="empty">衣橱档案未加载，请检查网络连接后刷新。</p>';
    return;
  }
  const window = reportWindow();
  const data = reportData(window);
  const { clothes, logs, dates, combinations, garments, totalSpend } = data;
  const recordedLooks = [...combinations.values()].reduce((sum, count) => sum + count, 0);
  const year = parseDay(window.end).getFullYear();
  const active = garments.filter((g) => g.wears > 0).length;
  const usage = percent(active, clothes.length);
  const countTags = (field, value) => clothes.filter((item) => (item[field] || []).includes(value)).length;
  const colors = COLORS.map((color) => ({ color, count: countTags("colors", color) })).filter((entry) => entry.count);
  const colorTotal = colors.reduce((sum, entry) => sum + entry.count, 0);
  const commonPairs = [...data.pairs].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const categoryCounts = CATEGORIES.map((category) => clothes.filter((item) => item.category === category).length);
  const weekdayCounts = Array(7).fill(0);
  for (const day of dates.keys()) weekdayCounts[parseDay(day).getDay()]++;
  const peak = weekdayCounts.indexOf(Math.max(...weekdayCounts));
  const periodNames = { annual: "ANNUAL REPORT", quarterly: "QUARTERLY REPORT", monthly: "MONTHLY REPORT", custom: "CUSTOM REPORT" };
  $("#report-stamp").textContent = periodNames[reportPeriod] + " / " + year;

  $("#stats-content").innerHTML = `
    <div class="report-masthead">
      <div>
        <p class="eyebrow">PERSONAL STYLE MONOGRAPH · ${year}</p>
        <h2>YOUR PERSONAL<br>STYLE, IN NUMBERS.</h2>
        <p class="masthead-subtitle">用数字重新认识你的衣橱。</p>
        <p class="masthead-copy">目前收录 ${clothes.length} 件衣物，所选时段记录了 ${dates.size} 天穿搭。从穿着频率、单品利用率及搭配组合，观察你的个人风格。</p>
        <div class="masthead-meta"><div><span class="eyebrow">ARCHIVE SPAN / 报告区间</span><strong>${window.start} — ${window.end}</strong></div><div><span class="eyebrow">DATA SOURCE / 数据来源</span><strong>衣橱与穿搭记录</strong></div></div>
      </div>
      <figure class="report-plate"><img src="images/hero_engraving_wardrobe.jpg" alt="古典版画风格的衣装与裁缝工具"><figcaption><span>PLATE I · SARTORIAL PROPORTIONS</span><span>衣装档案</span></figcaption></figure>
    </div>
    <section class="report-section" id="sec-overview">
      ${reportSection("01", "衣橱总览", "WARDROBE OVERVIEW")}
      <div class="overview-grid">
        <div class="report-card utilization">
          <div class="card-top"><span class="eyebrow">衣橱利用率 / UTILIZATION</span><span class="accent">${active} / ${clothes.length} 件穿过</span></div>
          <div class="util-number">${clothes.length ? usage.toFixed(1) + "%" : "—"}</div>
          <div class="report-bar"><i style="width:${usage}%"></i></div>
          <div class="card-top muted"><span>已穿 ${active} 件</span><span>未穿 ${clothes.length - active} 件</span></div>
          <p class="util-detail">所选时段内至少穿过一次的已收录衣物，占当前衣橱的比例。</p>
        </div>
        <div class="metric-ledger">
          ${reportMetric("衣物总数 / GARMENTS", clothes.length, "当前衣橱")}
          ${reportMetric("搭配组合 / LOOKS", state.outfits.length, `时段内穿过 ${combinations.size} 种组合`)}
          ${reportMetric("穿搭天数 / DAYS", dates.size, `${logs.length} 次记录 · ${percent(dates.size, window.days).toFixed(1)}% 天数已记录`)}
          ${reportMetric("累计花费 / SPENDING", money(totalSpend), `${clothes.filter(priceKnown).length} 件录入价格 · 衣橱累计`)}
        </div>
      </div>
      ${clothes.length ? "" : '<p class="report-note">衣橱尚未收录单品。<button type="button" class="text-action" id="report-add-clothes">添加第一件衣服</button></p>'}
    </section>
    <section class="report-section" id="sec-behavior">
      ${reportSection("02", "穿着行为", "WEARING BEHAVIOR")}
      <div class="report-card"><div class="card-top"><div><h3>${year} 年穿搭日历</h3><p class="muted">深色代表当天有更多穿搭记录。${window.start.slice(0,4) !== String(year) ? "日历显示结束日期所在年份。" : ""}</p></div><div class="heat-legend">少 <i></i><i></i><i></i><i></i><i></i> 多</div></div>${reportHeatmap(dates, window.start, window.end)}</div>
      <div class="behavior-grid"><div class="report-card"><div class="card-top"><h3>${year} 年月度穿搭趋势</h3><span class="eyebrow">记录天数 / 月</span></div>${reportMonthly(dates, window.end)}</div>
        <div class="report-rows">${reportRows([["记录频率", (dates.size / window.days * 7).toFixed(2) + " 天/周"], ["穿搭重复率", recordedLooks ? percent(recordedLooks - combinations.size, recordedLooks).toFixed(1) + "%" : "—"], ["最多记录日", dates.size ? "星期" + "日一二三四五六"[peak] : "—"], ["已记录天数", dates.size + " 天"]])}</div>
      </div>
    </section>
    <section class="report-section" id="sec-performance">
      ${reportSection("03", "单品表现", "GARMENT PERFORMANCE")}
      <div class="category-filters" aria-label="按分类筛选单品">${["", ...CATEGORIES].map((category) => `<button class="btn small category-filter ${category === reportCategory ? "selected" : ""}" type="button" aria-pressed="${category === reportCategory}" data-category="${category}">${category || "全部"}</button>`).join("")}</div>
      <div id="garment-report"></div>
    </section>
    <section class="report-section" id="sec-environment">
      ${reportSection("04", "季节 × 穿搭", "SEASON × WARDROBE")}
      <div class="two-col">
        <div class="report-card"><h3>衣橱季节分布</h3><p class="muted">按衣物季节标签统计（可多选）</p>${reportBars(SEASONS, SEASONS.map((season) => countTags("seasons", season)), clothes.length)}</div>
        <div class="report-card"><h3>季节穿搭记录</h3><p class="muted">根据记录日期所属月份计算</p>${reportBars(SEASONS, [2,5,8,11].map((first) => logs.filter((log) => [0,1,2].some((offset) => (first + offset) % 12 === Number(log.date.slice(5,7)) - 1)).length), logs.length)}<p class="muted report-note">当前档案未收录温度、湿度或舒适度。</p></div>
      </div>
    </section>
    <section class="report-section dark-folio" id="sec-events">
      <div><h2><span>05.</span> 场合 × 风格</h2><p>EVENT × STYLE</p><figure class="report-plate"><img src="images/dark_plate_silhouette.jpg" alt="深色版画风格的穿搭剪影"><figcaption>PLATE II · CONTEXT &amp; SILHOUETTE</figcaption></figure></div>
      <div><h3>衣物适用场合</h3><p>根据每件衣物已选择的场合标签统计。</p>${reportBars(OCCASIONS, OCCASIONS.map((occasion) => countTags("occasions", occasion)), clothes.length)}</div>
    </section>
    <section class="report-section" id="sec-dna">
      ${reportSection("06", "风格档案", "STYLE DNA")}
      <div class="two-col">
        <div class="report-card"><h3>衣橱色彩构成</h3><p class="muted">按衣物颜色标签的数量统计</p>
          <div class="palette-bar">${colors.map(({color,count}) => `<i style="background:${COLOR_HEX[color]};width:${percent(count,colorTotal)}%" title="${color} ${count}"></i>`).join("")}</div>
          <div class="palette-legend">${colors.map(({color,count}) => `<span><i style="background:${COLOR_HEX[color]}"></i>${color} ${percent(count,colorTotal).toFixed(0)}%</span>`).join("") || '<p class="muted">还没有颜色标签</p>'}</div>
        </div>
        <div class="report-card"><h3>常见搭配组合</h3><p class="muted">所选时段内共同穿着的单品</p>${commonPairs.length ? reportRows(commonPairs.map(([key,count]) => [JSON.parse(key).map((id) => esc(data.byId.get(id).name)).join(" + "), count + " 次"])) : '<p class="chart-empty">记录更多穿搭以发现常见组合</p>'}</div>
        <div class="report-card"><h3>衣物分类分布</h3>${reportBars(CATEGORIES, categoryCounts, clothes.length)}</div>
        <div class="report-card"><h3>所选时段未穿单品</h3>${reportRows(garments.filter((g) => !g.wears).slice(0, 12).map((g) => [esc(g.item.name), esc(g.item.category)])) || '<p class="chart-empty">所选时段没有未穿单品</p>'}</div>
      </div>
    </section>
    <footer class="report-footer"><span class="eyebrow">WARDROBE / INSIGHTS</span><span class="eyebrow">PERSONAL STYLE ARCHIVE · ${year}</span></footer>`;

  renderGarmentReport(data);
  $$(".category-filter").forEach((button) => button.addEventListener("click", () => {
    reportCategory = button.dataset.category;
    $$(".category-filter").forEach((tab) => {
      tab.classList.toggle("selected", tab === button);
      tab.setAttribute("aria-pressed", String(tab === button));
    });
    renderGarmentReport(data);
  }));
  $("#report-add-clothes")?.addEventListener("click", () => openModal(null));
}
