(() => {
  "use strict";

  const CFG = window.APP_CONFIG;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key);
        return v == null ? fallback : JSON.parse(v);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch {}
    },
  };

  const FREE_DURATIONS = { focus: 25, short: 5, long: 15, longEvery: 4 };
  const DEFAULTS = { ...FREE_DURATIONS, autoBreak: true, autoFocus: false, notify: false, chime: 0.6, theme: "tomato" };
  const THEMES = [
    { id: "tomato", color: "#e5484d" },
    { id: "forest", color: "#2f9e60" },
    { id: "ocean", color: "#0b84d8" },
    { id: "lavender", color: "#8e4ec6" },
    { id: "sunset", color: "#f76b15" },
  ];
  const LABELS = { focus: "專注時間", short: "短休息", long: "長休息" };
  const RING = 2 * Math.PI * 96;

  let settings = { ...DEFAULTS, ...store.get("settings", {}) };
  let license = store.get("license", null);
  let sessions = store.get("sessions", []);
  let timer = { mode: "focus", endAt: null, remaining: null, cycle: 0, ...store.get("timer", {}) };
  let volumes = store.get("volumes", {});

  const isPro = () => !!license;
  const current = () => (isPro() ? settings : { ...settings, ...FREE_DURATIONS, theme: "tomato" });
  const modeSeconds = (mode) => current()[mode] * 60;
  const running = () => !!timer.endAt;
  const saveTimer = () => store.set("timer", timer);

  function remainingSec() {
    if (timer.endAt) return Math.max(0, (timer.endAt - Date.now()) / 1000);
    return timer.remaining ?? modeSeconds(timer.mode);
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  // ---------- 計時 ----------

  function start() {
    Sounds.unlock();
    timer.endAt = Date.now() + remainingSec() * 1000;
    timer.remaining = null;
    saveTimer();
    render();
  }

  function pause() {
    timer.remaining = remainingSec();
    timer.endAt = null;
    saveTimer();
    render();
  }

  function setMode(mode, autoStart = false) {
    timer.mode = mode;
    timer.endAt = null;
    timer.remaining = null;
    if (autoStart) start();
    else { saveTimer(); render(); }
  }

  function nextBreak() {
    return timer.cycle > 0 && timer.cycle % current().longEvery === 0 ? "long" : "short";
  }

  function complete() {
    Sounds.chime(settings.chime);
    if (timer.mode === "focus") {
      sessions.push({ end: Date.now(), minutes: current().focus, task: $("#task").value.trim() });
      store.set("sessions", sessions);
      timer.cycle += 1;
      const next = nextBreak();
      notify("專注完成 🍅", next === "long" ? "做得好！來個長休息吧。" : "休息一下，起來動一動。");
      setMode(next, settings.autoBreak);
    } else {
      notify("休息結束", "準備好開始下一個番茄了嗎？");
      setMode("focus", settings.autoFocus);
    }
  }

  function skip() {
    setMode(timer.mode === "focus" ? "short" : "focus");
  }

  function tick() {
    if (running() && remainingSec() <= 0) complete();
    renderTime();
  }

  // ---------- 通知 ----------

  async function notify(title, body) {
    if (!settings.notify || !("Notification" in window) || Notification.permission !== "granted") {
      if (document.hidden) return;
      return toast(`${title}　${body}`);
    }
    const options = { body, icon: "icons/icon-192.png", tag: "tomato-timer" };
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) return reg.showNotification(title, options);
    } catch {}
    try { new Notification(title, options); } catch {}
  }

  // ---------- 畫面 ----------

  const fmt = (sec) => {
    const s = Math.ceil(sec);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };

  function renderTime() {
    const total = modeSeconds(timer.mode);
    const rem = remainingSec();
    const text = fmt(rem);
    $("#time").textContent = text;
    $("#ring").style.strokeDashoffset = String(RING * (1 - rem / total));
    document.title = running() ? `${text} · ${LABELS[timer.mode]}` : "番茄專注鐘｜免費番茄鐘＋白噪音";
  }

  function render() {
    document.body.dataset.mode = timer.mode;
    document.body.dataset.theme = current().theme;
    document.body.classList.toggle("pro", isPro());
    $$(".mode").forEach((b) => b.classList.toggle("active", b.dataset.mode === timer.mode));
    $("#mode-label").textContent = LABELS[timer.mode];
    $("#btn-start").textContent = running() ? "暫停" : timer.remaining != null ? "繼續" : "開始";

    const every = current().longEvery;
    const filled = timer.cycle % every === 0 && timer.cycle > 0 && timer.mode !== "focus" ? every : timer.cycle % every;
    $("#dots").innerHTML = Array.from({ length: every }, (_, i) => `<i class="${i < filled ? "on" : ""}"></i>`).join("");

    const today = todayStats();
    $("#today").textContent = today.count
      ? `今天完成 ${today.count} 個番茄 · 共 ${today.minutes} 分鐘`
      : "今天還沒有完成番茄，從第一個開始吧！";

    const pill = $("#btn-pro");
    pill.textContent = isPro() ? "Pro ✓" : "升級 Pro";
    pill.classList.toggle("is-pro", isPro());
    renderTime();
  }

  // ---------- 聲音 ----------

  function renderSounds() {
    $("#sound-grid").innerHTML = Sounds.DEFS.map((d) => {
      const locked = !d.free && !isPro();
      const on = Sounds.isPlaying(d.id);
      return `<div class="sound ${on ? "on" : ""} ${locked ? "locked" : ""}" data-id="${d.id}" role="button" tabindex="0" aria-pressed="${on}">
        ${locked ? '<span class="lock">🔒</span>' : ""}
        <span class="emoji">${d.emoji}</span><span>${d.name}</span>
        ${on ? `<input type="range" min="0" max="1" step="0.02" value="${volumes[d.id] ?? 0.5}" aria-label="${d.name}音量">` : ""}
      </div>`;
    }).join("");
    const anyOn = Sounds.playingIds().length > 0;
    $("#btn-stop-sounds").hidden = !anyOn;
    $("#sound-hint").textContent = isPro() ? "可以同時開好幾種聲音，自己調出喜歡的組合。" : "免費版一次播放一種聲音。升級 Pro 解鎖全部聲音與混音。";
  }

  function toggleSound(id) {
    const def = Sounds.DEFS.find((d) => d.id === id);
    if (!def.free && !isPro()) return openPro();
    if (Sounds.isPlaying(id)) {
      Sounds.stop(id);
    } else {
      if (!isPro()) Sounds.playingIds().forEach(Sounds.stop);
      Sounds.play(id, volumes[id] ?? 0.5);
    }
    renderSounds();
  }

  // ---------- 統計 ----------

  const dayKey = (ms) => new Date(ms).toLocaleDateString("sv");

  function todayStats() {
    const key = dayKey(Date.now());
    const list = sessions.filter((s) => dayKey(s.end) === key);
    return { count: list.length, minutes: list.reduce((a, s) => a + s.minutes, 0) };
  }

  function minutesByDay() {
    const map = {};
    for (const s of sessions) map[dayKey(s.end)] = (map[dayKey(s.end)] || 0) + s.minutes;
    return map;
  }

  function streak(map) {
    const d = new Date();
    if (!map[dayKey(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (map[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  function renderStats() {
    const map = minutesByDay();
    const today = todayStats();
    $("#st-today").textContent = today.count;
    $("#st-minutes").textContent = today.minutes;
    $("#st-streak").textContent = streak(map);
    $("#st-total").textContent = (sessions.reduce((a, s) => a + s.minutes, 0) / 60).toFixed(1);

    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return { label: i === 6 ? "今天" : "週" + "日一二三四五六"[d.getDay()], value: map[dayKey(d)] || 0 };
    });
    const max = Math.max(60, ...days.map((d) => d.value));
    $("#chart7").innerHTML = days.map((d) =>
      `<div class="bar"><b>${d.value || ""}</b><i class="${d.value ? "" : "zero"}" style="height:${Math.max(3, (d.value / max) * 100)}%"></i><span>${d.label}</span></div>`
    ).join("");

    // 12 週熱力圖：每一欄是一週（週日到週六）
    const end = new Date();
    end.setDate(end.getDate() + (6 - end.getDay()));
    const cells = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(end);
      d.setDate(end.getDate() - i);
      const m = isPro() ? map[dayKey(d)] || 0 : [0, 25, 50, 100, 0, 75][i % 6];
      const level = m === 0 ? "" : m < 50 ? "l1" : m < 100 ? "l2" : "l3";
      cells.push(`<i class="${level}" title="${dayKey(d)}：${m} 分鐘"></i>`);
    }
    $("#heatmap").innerHTML = cells.join("");

    const recent = sessions.slice(-30).reverse();
    $("#history").innerHTML = recent.length
      ? recent.map((s) => {
          const d = new Date(s.end);
          const when = d.toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
          return `<li><span>${escapeHTML(s.task || "專注")}</span><span>${when} · ${s.minutes} 分</span></li>`;
        }).join("")
      : '<li class="empty">完成第一個番茄後，紀錄就會出現在這裡。</li>';
  }

  function escapeHTML(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function exportCSV() {
    if (!isPro()) return openPro();
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [["完成時間", "分鐘", "內容"], ...sessions.map((s) => [new Date(s.end).toLocaleString("zh-TW"), s.minutes, s.task || ""])];
    const blob = new Blob(["﻿" + rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `番茄紀錄-${dayKey(Date.now())}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- 設定 ----------

  const NUM_FIELDS = ["focus", "short", "long", "longEvery"];
  const BOOL_FIELDS = ["autoBreak", "autoFocus", "notify"];

  function renderSettings() {
    const c = current();
    for (const f of NUM_FIELDS) {
      const el = $(`#set-${f}`);
      el.value = c[f];
      el.disabled = !isPro();
    }
    for (const f of BOOL_FIELDS) $(`#set-${f}`).checked = settings[f];
    $("#set-chime").value = settings.chime;
    $("#themes").innerHTML = THEMES.map((t) =>
      `<button class="swatch ${c.theme === t.id ? "active" : ""}" data-theme="${t.id}" style="background:${t.color}" aria-label="${t.id}"></button>`
    ).join("");
    $("#license-info").innerHTML = isPro()
      ? `<span class="ok">✓ 已啟用 Pro</span>　<span class="muted">${license.offline ? `序號 #${license.id}` : `序號 ${escapeHTML(license.key.slice(0, 8))}…`}</span>　<button class="link" id="btn-deactivate">在這台裝置停用</button>`
      : `<button class="secondary" data-open-pro>升級 Pro・${CFG.priceText}</button>`;
  }

  function saveSettings() {
    store.set("settings", settings);
    render();
  }

  // ---------- Pro 序號 ----------

  class LicenseError extends Error {
    constructor(message, definitive) { super(message); this.definitive = definitive; }
  }

  const isLocalhost = () => ["localhost", "127.0.0.1"].includes(location.hostname);

  // 自己發的序號：TOMATO- + base64url(版本 1B + 編號 4B + 發行日 2B + ECDSA P-256 簽章 64B)，用公鑰離線驗證
  const OFFLINE_PREFIX = "TOMATO-";

  function b64urlDecode(text) {
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  }

  async function verifyOffline(key) {
    const invalid = new LicenseError("序號不正確，請確認有沒有貼完整", true);
    if (!CFG.licensePublicKey) throw new LicenseError("賣家還沒設定公鑰（config.js）", false);
    let raw;
    try { raw = b64urlDecode(key.slice(OFFLINE_PREFIX.length).replace(/\s/g, "")); } catch { throw invalid; }
    if (raw.length !== 71 || raw[0] !== 1) throw invalid;
    const publicKey = await crypto.subtle.importKey(
      "raw", b64urlDecode(CFG.licensePublicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]
    );
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, raw.slice(7), raw.slice(0, 7));
    if (!ok) throw invalid;
    const id = new DataView(raw.buffer).getUint32(1);
    if ((CFG.revokedIds || []).includes(id)) throw new LicenseError("這組序號已經停用", true);
    return { key, id, offline: true, verifiedAt: Date.now() };
  }

  async function verifyLicense(key, activate) {
    key = key.trim();
    if (!key) throw new LicenseError("請輸入序號", false);
    if (key === "DEV-PRO-TEST" && isLocalhost()) return { key, verifiedAt: Date.now(), dev: true };
    if (key.startsWith(OFFLINE_PREFIX)) return verifyOffline(key);
    if (!CFG.gumroadProductId) throw new LicenseError("序號格式不對，請確認有沒有貼完整", true);

    let data;
    try {
      const res = await fetch("https://api.gumroad.com/v2/licenses/verify", {
        method: "POST",
        body: new URLSearchParams({
          product_id: CFG.gumroadProductId,
          license_key: key,
          increment_uses_count: String(activate),
        }),
      });
      data = await res.json();
    } catch {
      throw new LicenseError("無法連線，請確認網路後再試一次", false);
    }
    if (!data.success) throw new LicenseError("找不到這個序號，請確認有沒有貼完整", true);
    const p = data.purchase || {};
    if (p.refunded || p.chargebacked || p.disputed) throw new LicenseError("這筆購買已退款，序號無法使用", true);
    if (activate && data.uses > CFG.maxDevices) throw new LicenseError(`這組序號已經在超過 ${CFG.maxDevices} 台裝置啟用`, true);
    return { key, verifiedAt: Date.now() };
  }

  async function activate(e) {
    e.preventDefault();
    const msg = $("#license-msg");
    const btn = $("#license-submit");
    btn.disabled = true;
    msg.className = "small center muted";
    msg.textContent = "驗證中…";
    try {
      license = await verifyLicense($("#license-input").value, true);
      store.set("license", license);
      msg.className = "small center ok";
      msg.textContent = "已解鎖 Pro，謝謝你的支持！";
      render();
      renderSounds();
      setTimeout(() => $("#dlg-pro").close(), 900);
    } catch (err) {
      msg.className = "small center err";
      msg.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  }

  // 每 7 天在背景重新確認一次；只有確定無效（例如退款）才取消 Pro，斷網時照常使用
  // 自己發的序號每次開啟都重新驗證（不用連網），停用名單才會生效
  async function revalidate() {
    if (!license || license.dev) return;
    if (!license.offline && (!navigator.onLine || Date.now() - (license.verifiedAt || 0) < 7 * 864e5)) return;
    try {
      license = await verifyLicense(license.key, false);
      store.set("license", license);
    } catch (err) {
      if (err.definitive) {
        license = null;
        store.remove("license");
        render();
        renderSounds();
        toast("Pro 序號已失效");
      }
    }
  }

  function deactivate() {
    license = null;
    store.remove("license");
    Sounds.playingIds().forEach((id) => { if (!Sounds.DEFS.find((d) => d.id === id).free) Sounds.stop(id); });
    render();
    renderSounds();
    renderSettings();
  }

  function openPro() {
    const buy = $("#buy-link");
    const manual = !CFG.buyUrl;
    const url = manual ? CFG.purchase.contactUrl : CFG.buyUrl;
    buy.textContent = manual ? `${CFG.purchase.contactLabel}（${CFG.priceText}）` : `購買 Pro（${CFG.priceText}）`;
    if (url) buy.href = url;
    else buy.removeAttribute("href");
    $("#pay-steps").hidden = !manual;
    $("#pay-methods").textContent = CFG.purchase.methods;
    $("#gumroad-note").hidden = manual;
    $("#license-msg").textContent = "";
    $$("dialog[open]").forEach((d) => d.close());
    $("#dlg-pro").showModal();
  }

  // ---------- 事件 ----------

  function bind() {
    $("#btn-start").addEventListener("click", () => (running() ? pause() : start()));
    $("#btn-reset").addEventListener("click", () => setMode(timer.mode));
    $("#btn-skip").addEventListener("click", skip);
    $$(".mode").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

    $("#task").value = store.get("task", "");
    $("#task").addEventListener("input", (e) => store.set("task", e.target.value));

    $("#sound-grid").addEventListener("click", (e) => {
      if (e.target.matches("input")) return;
      const tile = e.target.closest(".sound");
      if (tile) toggleSound(tile.dataset.id);
    });
    $("#sound-grid").addEventListener("keydown", (e) => {
      const tile = e.target.closest(".sound");
      if (tile && (e.key === "Enter" || e.key === " ") && !e.target.matches("input")) {
        e.preventDefault();
        toggleSound(tile.dataset.id);
      }
    });
    $("#sound-grid").addEventListener("input", (e) => {
      const id = e.target.closest(".sound").dataset.id;
      volumes[id] = Number(e.target.value);
      store.set("volumes", volumes);
      Sounds.setVolume(id, volumes[id]);
    });
    $("#btn-stop-sounds").addEventListener("click", () => {
      Sounds.playingIds().forEach(Sounds.stop);
      renderSounds();
    });

    $("#btn-stats").addEventListener("click", () => { renderStats(); $("#dlg-stats").showModal(); });
    $("#btn-settings").addEventListener("click", () => { renderSettings(); $("#dlg-settings").showModal(); });
    $("#btn-pro").addEventListener("click", () => {
      if (isPro()) { renderSettings(); $("#dlg-settings").showModal(); } else openPro();
    });
    $("#btn-export").addEventListener("click", exportCSV);
    $("#license-form").addEventListener("submit", activate);

    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
      if (e.target.closest("[data-open-pro]")) openPro();
      if (e.target.id === "btn-deactivate") deactivate();
      if (e.target.matches("dialog")) e.target.close(); // 點背景關閉
    });

    for (const f of NUM_FIELDS) {
      $(`#set-${f}`).addEventListener("change", (e) => {
        const el = e.target;
        const v = Math.round(Number(el.value));
        settings[f] = Math.min(Number(el.max), Math.max(Number(el.min), v || DEFAULTS[f]));
        el.value = settings[f];
        saveSettings();
      });
    }
    for (const f of BOOL_FIELDS) {
      $(`#set-${f}`).addEventListener("change", async (e) => {
        settings[f] = e.target.checked;
        if (f === "notify" && settings.notify) {
          if (!("Notification" in window)) {
            toast("這個瀏覽器不支援通知");
            settings.notify = e.target.checked = false;
          } else if ((await Notification.requestPermission()) !== "granted") {
            toast("通知權限被拒絕，請到瀏覽器設定開啟");
            settings.notify = e.target.checked = false;
          }
        }
        saveSettings();
      });
    }
    $("#set-chime").addEventListener("change", (e) => {
      settings.chime = Number(e.target.value);
      saveSettings();
      Sounds.chime(settings.chime);
    });
    $("#themes").addEventListener("click", (e) => {
      const t = e.target.closest(".swatch");
      if (!t) return;
      if (!isPro()) return openPro();
      settings.theme = t.dataset.theme;
      saveSettings();
      renderSettings();
    });

    document.addEventListener("keydown", (e) => {
      if (e.code !== "Space" || e.target.matches("input, button, [role=button]") || $("dialog[open]")) return;
      e.preventDefault();
      running() ? pause() : start();
    });
    document.addEventListener("visibilitychange", tick);
  }

  // 本機測試用：在 console 執行 __tomato.finish() 可以直接跳到時間到
  if (isLocalhost()) window.__tomato = { finish: () => { if (running()) timer.endAt = Date.now(); } };

  bind();
  render();
  renderSounds();
  setInterval(tick, 250);
  revalidate();

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
