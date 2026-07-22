/* ==========================================================================
   biz-kit.js — поведение: каталог, расписание, калькулятор, онлайн-запись,
   эмуляция онлайн-оплаты. Без зависимостей.
   Сайт задаёт window.BIZ_CONFIG и подключает этот файл.
   ========================================================================== */
(function () {
  "use strict";

  const CFG = window.BIZ_CONFIG || {};
  const CUR = (CFG.pay && CFG.pay.currency) || "₽";
  const days = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const daysShort = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

  const fmt = (n) => new Intl.NumberFormat("ru-RU").format(Math.round(n));

  /* ---------------- утилиты ---------------- */
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function money(n) { return fmt(n) + " " + CUR; }

  /* ---------------- каталог ---------------- */
  function renderCatalog() {
    const host = document.querySelector("[data-bk-catalog]");
    if (!host || !CFG.catalog) return;
    const grid = el("div", "bk-catalog");
    CFG.catalog.forEach((item) => {
      const card = el("div", "bk-card");
      const emoji = item.emoji || "📷";
      card.innerHTML = `
        <div class="bk-card__media">${emoji}</div>
        <div class="bk-card__body">
          <h3 class="bk-card__title">${item.title}</h3>
          <p class="bk-card__desc">${item.desc || ""}</p>
          <div class="bk-card__foot">
            <div class="bk-card__price">${money(item.price)}${item.unit ? ` <small>/ ${item.unit}</small>` : ""}</div>
            <button class="bk-card__btn" data-book="${item.id}">Записаться</button>
          </div>
        </div>`;
      grid.appendChild(card);
    });
    host.appendChild(grid);
  }

  /* ---------------- расписание ---------------- */
  function renderSchedule() {
    const host = document.querySelector("[data-bk-schedule]");
    if (!host || !CFG.schedule) return;
    const wrap = el("div", "bk-schedule");
    const order = ["mon","tue","wed","thu","fri","sat","sun"];
    const names = { mon:"Понедельник", tue:"Вторник", wed:"Среда", thu:"Четверг", fri:"Пятница", sat:"Суббота", sun:"Воскресенье" };
    order.forEach((d) => {
      const s = CFG.schedule[d];
      const off = !s || s.off;
      const day = el("div", "bk-sch-day" + (off ? " bk-sch-day--off" : ""));
      day.innerHTML = `
        <div class="bk-sch-day__name">${names[d]}</div>
        <div class="bk-sch-day__time">${off ? "Выходной" : `${s.from}–${s.to}`}</div>`;
      wrap.appendChild(day);
    });
    host.appendChild(wrap);
  }

  /* ---------------- калькулятор ---------------- */
  let calcState = {};
  function renderCalc() {
    const host = document.querySelector("[data-bk-calc]");
    if (!host || !CFG.calculator) return;
    const c = CFG.calculator;
    const box = el("div", "bk-calc");
    if (c.title) box.appendChild(el("h3", "bk-calc__title", c.title));
    const list = el("div");
    calcState = {};
    c.items.forEach((it) => {
      calcState[it.id] = it.qty || 0;
      const row = el("div", "bk-calc__item");
      row.innerHTML = `
        <div class="bk-calc__item-info">
          <div class="bk-calc__item-name">${it.label}</div>
          <div class="bk-calc__item-price">${money(it.price)}${it.unit ? " / " + it.unit : ""}</div>
        </div>
        <div class="bk-stepper">
          <button data-act="minus" data-id="${it.id}">−</button>
          <span data-val="${it.id}">${it.qty || 0}</span>
          <button data-act="plus" data-id="${it.id}">+</button>
        </div>`;
      list.appendChild(row);
    });
    box.appendChild(list);
    const total = el("div", "bk-calc__total");
    total.innerHTML = `<span class="bk-calc__total-label">Итого</span><span class="bk-calc__total-value" data-total>—</span>`;
    box.appendChild(total);
    if (c.note) box.appendChild(el("p", "bk-calc__note", c.note));
    const btn = el("button", "bk-btn bk-btn--primary bk-btn--block", "Записаться со списком");
    btn.style.marginTop = "16px";
    btn.setAttribute("data-calc-book", "");
    box.appendChild(btn);
    host.appendChild(box);

    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !b.dataset.act) return;
      const id = b.dataset.id;
      const cur = calcState[id];
      const item = c.items.find((x) => x.id === id);
      const next = b.dataset.act === "plus" ? Math.min(cur + 1, item.max || 20) : Math.max(cur - 1, item.min || 0);
      calcState[id] = next;
      box.querySelector(`[data-val="${id}"]`).textContent = next;
      recompute();
    });
    recompute();
  }
  function recompute() {
    let sum = 0;
    CFG.calculator.items.forEach((it) => { sum += (calcState[it.id] || 0) * it.price; });
    const t = document.querySelector("[data-bk-calc] [data-total]");
    if (t) t.textContent = sum > 0 ? money(sum) : "—";
  }
  function selectedCalcItems() {
    return CFG.calculator.items
      .filter((it) => (calcState[it.id] || 0) > 0)
      .map((it) => ({ ...it, qty: calcState[it.id] }));
  }

  /* ---------------- оверлей ---------------- */
  let overlay, modalBody, modalTitle, modalSub, stepsEl, footEl;
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = el("div", "bk-overlay");
    overlay.innerHTML = `
      <div class="bk-modal" role="dialog" aria-modal="true">
        <div class="bk-modal__head">
          <div>
            <h2 class="bk-modal__title" data-mtitle>Онлайн-запись</h2>
            <p class="bk-modal__sub" data-msub></p>
          </div>
          <button class="bk-modal__close" data-close aria-label="Закрыть">✕</button>
        </div>
        <div class="bk-steps" data-steps><div class="bk-steps__dot"></div><div class="bk-steps__dot"></div><div class="bk-steps__dot"></div></div>
        <div class="bk-modal__body" data-mbody></div>
        <div class="bk-modal__foot" data-mfoot></div>
      </div>`;
    document.body.appendChild(overlay);
    modalTitle = overlay.querySelector("[data-mtitle]");
    modalSub = overlay.querySelector("[data-msub]");
    stepsEl = overlay.querySelector("[data-steps]");
    modalBody = overlay.querySelector("[data-mbody]");
    footEl = overlay.querySelector("[data-mfoot]");
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target.closest("[data-close]")) close();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    return overlay;
  }
  function open() { ensureOverlay(); overlay.setAttribute("data-open", "true"); document.body.style.overflow = "hidden"; }
  function close() { if (!overlay) return; overlay.removeAttribute("data-open"); document.body.style.overflow = ""; }
  function setTitle(t, s) { modalTitle.textContent = t; modalSub.textContent = s || ""; }
  function setStep(i) {
    [...stepsEl.children].forEach((d, idx) => d.setAttribute("data-on", String(idx === i)));
    stepsEl.style.display = i < 0 ? "none" : "";
  }

  /* ---------------- wizard записи ---------------- */
  let bk = { service: null, items: [], date: null, time: null, name: "", phone: "", payNow: true };

  function startBooking(opts) {
    bk = { service: null, items: [], date: null, time: null, name: "", phone: "", payNow: true };
    if (opts && opts.serviceId) bk.service = CFG.services.find((s) => s.id === opts.serviceId) || null;
    if (opts && opts.items) bk.items = opts.items;
    open();
    stepService();
  }

  function stepService() {
    setStep(0);
    setTitle("Выберите услугу", "Шаг 1 из 3 · услуга");
    modalBody.innerHTML = "";
    const opts = el("div", "bk-options");
    CFG.services.forEach((s) => {
      const o = el("div", "bk-option" + (bk.service && bk.service.id === s.id ? "" : ""));
      if (bk.service && bk.service.id === s.id) o.setAttribute("data-on", "true");
      o.innerHTML = `
        <div><div class="bk-option__name">${s.title}</div><div class="bk-option__meta">${s.duration || ""}</div></div>
        <div class="bk-option__price">${money(s.price)}</div>`;
      o.onclick = () => { bk.service = s; stepService(); if (s.id !== (bk.service && bk.service.id)) {} stepDate(); };
      o.onclick = () => { bk.service = s; stepDate(); };
      opts.appendChild(o);
    });
    if (bk.items.length) {
      const note = el("p", "bk-calc__note", "Из калькулятора: " + bk.items.map((i) => `${i.label} ×${i.qty}`).join(", "));
      modalBody.appendChild(note);
    }
    modalBody.appendChild(opts);
    footEl.innerHTML = `<button class="bk-btn bk-back" data-close>Отмена</button>`;
  }

  function stepDate() {
    if (!bk.service) { stepService(); return; }
    setStep(1);
    setTitle("Дата и время", "Шаг 2 из 3 · " + bk.service.title);
    modalBody.innerHTML = "";

    // даты на 14 дней вперёд, исключая выходные по расписанию
    const dates = [];
    const today = new Date(); today.setHours(0,0,0,0);
    for (let i = 0; i < 14 && dates.length < 8; i++) {
      const d = new Date(today); d.setDate(today.getDate() + i);
      const key = ["sun","mon","tue","wed","thu","fri","sat"][d.getDay()];
      const s = CFG.schedule && CFG.schedule[key];
      if (!s || s.off) continue;
      dates.push(d);
    }

    const dateChips = el("div", "bk-chips");
    dates.forEach((d) => {
      const chip = el("div", "bk-chip");
      const label = `${daysShort[d.getDay()]} ${d.getDate()}.${String(d.getMonth()+1).padStart(2,"0")}`;
      chip.textContent = label;
      if (bk.date && sameDay(bk.date, d)) chip.setAttribute("data-on", "true");
      chip.onclick = () => { bk.date = d; bk.time = null; stepDate(); };
      dateChips.appendChild(chip);
    });
    modalBody.appendChild(el("p", "bk-calc__note", "Выберите день"));
    modalBody.appendChild(dateChips);

    if (bk.date) {
      const key = ["sun","mon","tue","wed","thu","fri","sat"][bk.date.getDay()];
      const s = CFG.schedule[key];
      const slots = buildSlots(s.from, s.to, bk.service.durationMin || 30);
      if (slots.length) {
        modalBody.appendChild(el("p", "bk-calc__note", "Свободное время"));
        const timeChips = el("div", "bk-chips");
        slots.forEach((t) => {
          const chip = el("div", "bk-chip");
          chip.textContent = t;
          if (bk.time === t) chip.setAttribute("data-on", "true");
          chip.onclick = () => { bk.time = t; stepDate(); };
          timeChips.appendChild(chip);
        });
        modalBody.appendChild(timeChips);
      }
    }
    footEl.innerHTML = `<button class="bk-btn bk-back" data-back>Назад</button>
      <button class="bk-btn bk-btn--primary" data-next ${(!bk.date || !bk.time) ? "disabled style='opacity:0.5;cursor:not-allowed'" : ""}>Далее</button>`;
    footEl.querySelector("[data-back]").onclick = stepService;
    const next = footEl.querySelector("[data-next]");
    if (next && bk.date && bk.time) next.onclick = stepContacts;
  }

  function stepContacts() {
    setStep(2);
    setTitle("Ваши данные", "Шаг 3 из 3 · подтверждение");
    const total = bookingTotal();
    modalBody.innerHTML = `
      <div class="bk-summary">
        <div class="bk-summary__row"><span>Услуга</span><span>${bk.service.title}</span></div>
        <div class="bk-summary__row"><span>Дата</span><span>${fmtDate(bk.date)}</span></div>
        <div class="bk-summary__row"><span>Время</span><span>${bk.time}</span></div>
        ${bk.items.length ? `<div class="bk-summary__row"><span>Дополнительно</span><span>${bk.items.map(i=>i.label+" ×"+i.qty).join(", ")}</span></div>` : ""}
        <div class="bk-summary__row bk-summary__total"><span>К оплате</span><span>${money(total)}</span></div>
      </div>
      <div class="bk-field"><label>Ваше имя</label><input class="bk-input" data-name placeholder="Иван" value="${bk.name}"></div>
      <div class="bk-field"><label>Телефон</label><input class="bk-input" data-phone placeholder="+7 (___) ___-__-__" value="${bk.phone}"></div>
      <div class="bk-field">
        <label>Способ оплаты</label>
        <div class="bk-chips">
          <div class="bk-chip" data-pay="now">Оплатить онлайн</div>
          <div class="bk-chip" data-pay="later">Оплата в клинике</div>
        </div>
      </div>`;
    modalBody.querySelectorAll("[data-pay]").forEach((c) => {
      if ((c.dataset.pay === "now") === bk.payNow) c.setAttribute("data-on", "true");
      c.onclick = () => { bk.payNow = c.dataset.pay === "now"; stepContacts(); };
    });
    modalBody.querySelector("[data-name]").oninput = (e) => bk.name = e.target.value;
    modalBody.querySelector("[data-phone]").oninput = (e) => bk.phone = e.target.value;
    footEl.innerHTML = `<button class="bk-btn bk-back" data-back>Назад</button>
      <button class="bk-btn bk-btn--primary" data-confirm>Подтвердить</button>`;
    footEl.querySelector("[data-back]").onclick = stepDate;
    footEl.querySelector("[data-confirm]").onclick = () => {
      if (!bk.name.trim() || !bk.phone.trim()) { toast("Заполните имя и телефон"); return; }
      if (bk.payNow) payFlow(total, () => success()); else success();
    };
  }

  function success() {
    setStep(-1);
    setTitle("Заявка принята", "");
    modalBody.innerHTML = `
      <div class="bk-success">
        <div class="bk-success__icon">✓</div>
        <h3 class="bk-success__title">${bk.name}, вы записаны!</h3>
        <p class="bk-success__text">${bk.service.title}<br>${fmtDate(bk.date)} в ${bk.time}<br>${bk.payNow ? "Оплата прошла онлайн" : "Оплата при посещении"}.</p>
      </div>`;
    footEl.innerHTML = `<button class="bk-btn bk-btn--primary bk-btn--block" data-close>Готово</button>`;
  }

  /* ---------------- эмуляция оплаты ---------------- */
  function payFlow(amount, onDone) {
    setTitle("Оплата онлайн", "Эмуляция платёжного шлюза");
    setStep(-1);
    modalBody.innerHTML = `
      <div class="bk-card-vis">
        <div class="bk-card-vis__row"><span>${CFG.pay && CFG.pay.gateway || "SecurePay"}</span><span>${money(amount)}</span></div>
        <div class="bk-card-vis__num">4242 4242 4242 4242</div>
        <div class="bk-card-vis__row"><span class="bk-card-vis__name">TEST CARD</span><span>12/34</span></div>
      </div>
      <div class="bk-card-form">
        <div class="bk-field"><label>Номер карты</label><input class="bk-input" data-card maxlength="19" placeholder="0000 0000 0000 0000"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="bk-field"><label>Срок</label><input class="bk-input" data-exp maxlength="5" placeholder="ММ/ГГ"></div>
          <div class="bk-field"><label>CVC</label><input class="bk-input" data-cvc maxlength="3" placeholder="123"></div>
        </div>
      </div>`;
    footEl.innerHTML = `<button class="bk-btn bk-back" data-back>Назад</button>
      <button class="bk-btn bk-btn--primary" data-pay>Оплатить ${money(amount)}</button>`;

    // автоформат
    const card = modalBody.querySelector("[data-card]");
    card.oninput = () => {
      let v = card.value.replace(/\D/g, "").slice(0,16);
      card.value = v.replace(/(.{4})/g, "$1 ").trim();
    };
    const exp = modalBody.querySelector("[data-exp]");
    exp.oninput = () => {
      let v = exp.value.replace(/\D/g, "").slice(0,4);
      if (v.length >= 3) v = v.slice(0,2) + "/" + v.slice(2);
      exp.value = v;
    };

    footEl.querySelector("[data-back]").onclick = stepContacts;
    footEl.querySelector("[data-pay]").onclick = () => {
      processing(amount, onDone);
    };
  }

  function processing(amount, onDone) {
    setTitle("Обработка платежа", "");
    setStep(-1);
    modalBody.innerHTML = `<div style="text-align:center;padding:30px 0"><div class="bk-spinner"></div><p class="bk-success__text">Платёж обрабатывается…</p></div>`;
    footEl.innerHTML = "";
    setTimeout(() => {
      setTitle("Оплата прошла", "");
      modalBody.innerHTML = `
        <div class="bk-success">
          <div class="bk-success__icon">✓</div>
          <h3 class="bk-success__title">Списано ${money(amount)}</h3>
          <p class="bk-success__text">Чек отправлен на телефон. Это демо-оплата, реальные деньги не списывались.</p>
        </div>`;
      footEl.innerHTML = `<button class="bk-btn bk-btn--primary bk-btn--block" data-continue>Продолжить</button>`;
      footEl.querySelector("[data-continue]").onclick = () => { onDone && onDone(); };
    }, 1600);
  }

  /* ---------------- хелперы дат/слотов ---------------- */
  function sameDay(a, b) { return a && b && a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }
  function fmtDate(d) { return `${d.getDate()} ${["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"][d.getMonth()]}`; }
  function buildSlots(from, to, stepMin) {
    const [fh, fm] = from.split(":").map(Number);
    const [th, tm] = to.split(":").map(Number);
    const start = fh * 60 + fm, end = th * 60 + tm;
    const out = [];
    for (let t = start; t + stepMin <= end; t += stepMin) {
      const h = Math.floor(t / 60), m = t % 60;
      out.push(`${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}`);
    }
    // псевдо-«занятые» слоты
    return out.filter((_, i) => i % 3 !== 1);
  }
  function bookingTotal() {
    let sum = bk.service ? bk.service.price : 0;
    bk.items.forEach((i) => { sum += i.price * i.qty; });
    return sum;
  }

  /* ---------------- тост ---------------- */
  let toastEl;
  function toast(msg) {
    if (!toastEl) { toastEl = el("div", "bk-toast"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.setAttribute("data-on", "true");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.removeAttribute("data-on"), 2500);
  }

  /* ---------------- init ---------------- */
  function init() {
    renderCatalog();
    renderSchedule();
    renderCalc();
    // кнопки записи
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-book], [data-bk-book], [data-calc-book]");
      if (!b) return;
      if (b.hasAttribute("data-calc-book")) {
        const items = selectedCalcItems();
        if (!items.length) { toast("Выберите хотя бы одну услугу"); return; }
        startBooking({ items });
        return;
      }
      const sid = b.getAttribute("data-book") || b.getAttribute("data-bk-book");
      startBooking(sid ? { serviceId: sid } : {});
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
