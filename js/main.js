(() => {
  "use strict";

  const LOCAL_KEY = "invite_config_preview";
  const app = document.getElementById("app");
  const toast = document.getElementById("toast");
  const lightbox = document.getElementById("lightbox");
  const lightboxImage = lightbox.querySelector(".lightbox-image");
  const lightboxCount = lightbox.querySelector(".lightbox-count");
  let config;
  let gallery = [];
  let galleryShown = 0;
  let galleryPageSize = 9;
  let activeImage = 0;
  let toastTimer;
  let countdownTimer;
  let touchStartX = 0;

  const escapeHtml = (value) => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const text = (value) => escapeHtml(value);
  const copyText = (key, fallback, values = {}) => {
    let value = config.copy && config.copy[key] != null ? String(config.copy[key]) : fallback;
    Object.keys(values).forEach((name) => {
      value = value.replace(new RegExp(`\\{\\{${name}\\}\\}`, "g"), String(values[name]));
    });
    return value;
  };
  const imageUrl = (value) => {
    const url = String(value || "").trim();
    if (!url || /^javascript:/i.test(url) || /^data:(?!image\/)/i.test(url)) return "";
    if (/^(https?:|data:image\/|blob:)/i.test(url)) return url;
    return url.replace(/^\/+/, "");
  };
  const linkUrl = (value) => {
    const url = String(value || "").trim();
    return /^(https?:\/\/|mailto:|tel:|sms:)/i.test(url) ? url : "";
  };
  const image = (url, alt, className = "", loading = "lazy") =>
    url ? `<img class="${className}" src="${escapeHtml(imageUrl(url))}" alt="${text(alt)}" loading="${loading}" onerror="this.classList.add('broken')">` : "";
  const parentsLabel = () => (config.parents || []).filter((p) => p && (p.role || p.name))
    .map((p) => `${p.role || ""} ${p.name || ""}`.trim()).join(" · ");
  const parentLine = () => (config.parents || []).slice(0, 2).map((p) =>
    `${text(p.role || "")} <b>${text(p.name || "")}</b>`).join(" · ");
  const getEventDate = () => {
    const date = new Date(config.event && config.event.date);
    return Number.isNaN(date.getTime()) ? null : date;
  };
  const dateParts = (date) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      weekday: "short", hour: "numeric", minute: "2-digit", hour12: true
    }).formatToParts(date);
    return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  };
  const shortDate = (date) => {
    if (!date) return "일정을 관리자에서 입력해 주세요";
    const p = dateParts(date);
    const weekdays = { Sun: "일", Mon: "월", Tue: "화", Wed: "수", Thu: "목", Fri: "금", Sat: "토" };
    const hour = Number(p.hour) % 12 || 12;
    return `${p.year}-${p.month}-${p.day} (${weekdays[p.weekday]}) ${p.dayPeriod === "AM" ? "오전" : "오후"} ${hour}:${p.minute}`;
  };
  const sectionHeading = (english, title, id) => `<header class="section-header"><h2 class="section-heading">${text(english)}</h2><h3 class="section-title"${id ? ` id="${text(id)}"` : ""}>${text(title)}</h3></header>`;
  const button = (label, className = "button button-outline", attrs = "") =>
    `<button type="button" class="${className}" ${attrs}>${text(label)}</button>`;
  const externalButton = (label, url) => {
    const href = linkUrl(url);
    return href ? `<a class="button" href="${escapeHtml(href)}" target="_blank" rel="noopener">${text(label)}</a>` : "";
  };

  function renderHero() {
    const date = getEventDate();
    return `<section class="cover" aria-label="초대장 표지">
      ${image(config.hero && config.hero.bg, "", "cover-layer cover-background", "eager")}
      ${image(config.hero && config.hero.photo, `${config.baby.fullName} 사진`, "cover-photo", "eager")}
      ${image(config.hero && config.hero.object, "", "cover-layer cover-decoration", "eager")}
      <div class="cover-copy">
        <p class="cover-kicker">${text(copyText("coverKicker", "OUR LITTLE ONE TURNS ONE"))}</p>
        <h1>${text(config.baby.fullName)}</h1>
        <p class="cover-date">${text(shortDate(date))}<br>${text(config.event.place || "")}</p>
        <p class="cover-parents">${text(parentsLabel())}</p>
      </div>
    </section>`;
  }

  function renderGreeting() {
    const contacts = (config.parents || []).filter((p) => p && p.phone).map((p) => {
      const phone = String(p.phone).replace(/[^0-9+]/g, "");
      return `<div class="contact-row"><div><span class="contact-name">${text(p.role)} ${text(p.name)}</span><span class="contact-phone">${text(p.phone)}</span></div>
        <div class="contact-links"><a class="button" href="tel:${escapeHtml(phone)}">전화</a><a class="button" href="sms:${escapeHtml(phone)}">문자</a></div></div>`;
    }).join("");
    const message = Array.isArray(config.message) ? config.message.join("\n") : config.message || "";
    return `<section class="section fade">
      ${sectionHeading(copyText("greetingEyebrow", "WELCOME"), copyText("greetingTitle", "{{name}}이의 첫 번째 생일에 초대합니다.", { name: config.baby.name, fullName: config.baby.fullName }))}
      <p class="intro-message">${text(message)}</p>
      <p class="parent-line">${parentLine()}</p>
      ${contacts ? `<div class="section-actions"><button class="button button-primary" type="button" data-toggle="contacts" aria-expanded="false">${text(copyText("contactButton", "연락하기"))}</button></div><div class="contact-list" data-panel="contacts" hidden>${contacts}</div>` : ""}
    </section>`;
  }

  function renderStory() {
    const entries = (config.story || []).filter((item) => item && (item.image || item.date || item.title));
    if (!entries.length) return "";
    const rows = entries.map((item, index) => {
      const photo = item.image ? image(item.image, item.title || "성장일기 사진", "story-photo") : "";
      const copy = `<div class="story-copy${item.image ? "" : " story-copy-only"}">${item.date ? `<time>${text(item.date)}</time>` : ""}${item.title ? `<p>${text(item.title)}</p>` : ""}</div>`;
      return `<article class="story-item">${index % 2 === 0 ? `${photo}${copy}` : `${copy}${photo}`}</article>`;
    }).join("");
    return `<section class="section fade">${sectionHeading(copyText("growthEyebrow", "GROWTH DIARY"), copyText("growthTitle", "성장일기"))}<div class="story-list">${rows}</div></section>`;
  }

  function renderCalendar() {
    const date = getEventDate();
    if (!date) return "";
    const parts = dateParts(date);
    const year = Number(parts.year);
    const month = Number(parts.month);
    const day = Number(parts.day);
    const offset = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const weekdays = Array.isArray(config.copy && config.copy.calendarWeekdays) ? config.copy.calendarWeekdays : ["일", "월", "화", "수", "목", "금", "토"];
    let cells = weekdays.map((name, i) =>
      `<div class="calendar-day calendar-head${i === 0 ? " is-sunday" : ""}">${name}</div>`).join("");
    for (let i = 0; i < offset; i += 1) cells += `<div class="calendar-day" aria-hidden="true"></div>`;
    for (let number = 1; number <= daysInMonth; number += 1) {
      const sunday = (offset + number - 1) % 7 === 0;
      cells += `<div class="calendar-day${sunday ? " is-sunday" : ""}${number === day ? " is-event" : ""}"${number === day ? ' aria-label="돌잔치 날짜"' : ""}><span>${number}</span></div>`;
    }
    return `<div class="calendar" aria-label="${year}년 ${month}월 달력">${cells}</div>`;
  }

  function renderEvent() {
    return `<section class="section fade">${sectionHeading(copyText("eventEyebrow", "INVITATION"), copyText("eventTitle", "돌잔치 안내"))}
      <p class="event-summary">${text(shortDate(getEventDate()))}<br>${text(config.event.place || "")}</p>
      ${renderCalendar()}<div class="countdown" data-countdown></div><p class="countdown-note" data-countdown-note></p>
    </section>`;
  }

  function renderFamily() {
    const family = config.family || [];
    if (!family.length) return "";
    const cards = family.map((member) => `<article class="family-card">
      ${image(member.image, member.name || member.role || "가족 사진")}
      <span class="family-role">${text(member.role || "")}</span><span class="family-name">${text(member.name || "")}</span>
      ${member.nickname ? `<span class="family-nickname">${text(member.nickname)}</span>` : ""}
    </article>`).join("");
    const qna = config.qna && (config.qna.q || config.qna.a) ?
      `<div class="qna-card"><b>Q. ${text(config.qna.q || "")}</b><p>${text(config.qna.a || "")}</p></div>` : "";
    return `<section class="section fade">${sectionHeading(copyText("familyEyebrow", "INTRODUCTION"), copyText("familyTitle", "우리 가족을 소개합니다."))}<div class="family-grid">${cards}</div>${qna}</section>`;
  }

  function renderGallery() {
    const all = (config.gallery || []).filter(Boolean).slice(0, Math.max(0, Number(config.galleryMax) || 50));
    gallery = all;
    galleryPageSize = Math.max(1, Number(config.galleryPageSize) || 9);
    galleryShown = Math.min(galleryPageSize, all.length);
    if (!all.length) return `<section class="section fade">${sectionHeading(copyText("galleryEyebrow", "GALLERY"), copyText("galleryTitle", "갤러리"))}<p class="gallery-empty">${text(copyText("galleryEmpty", "소중한 순간의 사진을 관리자에서 추가해 주세요."))}</p></section>`;
    const thumbs = all.slice(0, galleryShown).map((url, index) =>
      `<button class="gallery-thumb" type="button" data-gallery-index="${index}" aria-label="사진 ${index + 1} 크게 보기">${image(url, `갤러리 사진 ${index + 1}`)}</button>`).join("");
    return `<section class="section fade">${sectionHeading(copyText("galleryEyebrow", "GALLERY"), copyText("galleryTitle", "갤러리"))}
      <div class="gallery-grid">${thumbs}</div>
      <button class="button gallery-more" type="button" data-gallery-more${galleryShown >= all.length ? " hidden" : ""}>${text(copyText("galleryMore", "더보기 ({{shown}} / {{total}})", { shown: galleryShown, total: all.length }))}</button>
    </section>`;
  }

  function renderVideo() {
    const id = String(config.youtubeId || "").trim();
    if (!id) return "";
    if (!/^[\w-]{11}$/.test(id)) return "";
    return `<section class="section fade">${sectionHeading(copyText("videoEyebrow", "VIDEO"), copyText("videoTitle", "행복한 기적의 시작"))}
      <iframe class="video-frame" src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" title="첫 생일 영상" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
    </section>`;
  }

  function renderLocation() {
    const address = config.event.address || config.event.place || "";
    const query = encodeURIComponent(address);
    const maps = config.mapLinks || {};
    const naver = linkUrl(maps.naver) || `https://map.naver.com/v5/search/${query}`;
    const kakao = linkUrl(maps.kakao) || `https://map.kakao.com/?q=${query}`;
    const phone = String(config.event.phone || "").replace(/[^0-9+]/g, "");
    const transport = (config.transport || []).map((item) => `<article class="transport-item"><b>${text(item.icon || "")} ${text(item.title || "")}</b><p>${text(item.text || "")}</p></article>`).join("");
    return `<section class="section fade">${sectionHeading(copyText("locationEyebrow", "LOCATION"), copyText("locationTitle", "오시는 길"))}
      <p class="location-name">${text(config.event.place || "")}</p>
      ${address ? `<p class="location-address">${text(address)}</p>` : ""}
      <div class="location-links"><a class="button" href="${escapeHtml(naver)}" target="_blank" rel="noopener">${text(copyText("naverMapButton", "네이버 지도"))}</a><a class="button" href="${escapeHtml(kakao)}" target="_blank" rel="noopener">${text(copyText("kakaoMapButton", "카카오맵"))}</a>${phone ? `<a class="button" href="tel:${escapeHtml(phone)}">${text(copyText("locationPhoneButton", "안내 전화"))}</a>` : ""}</div>
      ${transport ? `<div class="transport-list">${transport}</div>` : ""}
    </section>`;
  }

  function renderInfo() {
    const info = config.info || [];
    if (!info.length) return "";
    const cards = info.map((item) => `<article class="info-card"><b>${text(item.icon || "")} ${text(item.title || "")}</b><p>${text(item.text || "")}</p></article>`).join("");
    return `<section class="section fade">${sectionHeading(copyText("infoEyebrow", "INFORMATION"), copyText("infoTitle", "안내사항"))}<div class="info-list">${cards}</div></section>`;
  }

  function renderGuestbook() {
    if (!config.guestbookUrl) return "";
    const href = linkUrl(config.guestbookUrl);
    return `<section class="section fade">${sectionHeading(copyText("guestbookEyebrow", "GUESTBOOK"), config.guestbookTitle || copyText("guestbookDefaultTitle", "축하 메시지"))}
      <p class="guestbook-note">${text(copyText("guestbookNote", "축하의 마음을 전해 주세요."))}</p>${href ? `<div class="section-actions"><a class="button button-primary" href="${escapeHtml(href)}" target="_blank" rel="noopener">${text(copyText("guestbookButton", "작성하기"))}</a></div>` : ""}
    </section>`;
  }

  function renderAccounts() {
    if (!(config.accounts || []).length) return "";
    const rows = config.accounts.map((account) => `<div class="account-row"><div><span class="account-name">${text(account.who || "")}</span><span class="account-number">${text(account.bank || "")} ${text(account.number || "")}</span></div>
      <button class="button" type="button" data-copy="${escapeHtml(`${account.bank || ""} ${account.number || ""}`.trim())}">${text(copyText("copyButton", "복사"))}</button></div>`).join("");
    return `<section class="section fade">${sectionHeading(copyText("accountsEyebrow", "THANKS TO"), copyText("accountsTitle", "마음 전하실 곳"))}
      <p class="account-note">${text(copyText("accountsIntro", "멀리서도 축하의 마음을 전하고 싶으신 분들을 위해 계좌번호를 안내드립니다.\n소중한 축하를 보내주셔서 감사드립니다."))}</p>
      <div class="section-actions"><button class="button button-primary" type="button" data-toggle="accounts" aria-expanded="false">${text(copyText("accountsButton", "계좌번호"))}</button></div>
      <div class="account-list" data-panel="accounts" hidden>${rows}</div>
    </section>`;
  }

  // function renderRsvp() {
  //   const message = copyText("rsvpSmsBody", "[{{name}} 첫 생일] 참석 여부 / 성함 / 인원:", { name: config.baby.name });
  //   const smsTo = String(config.rsvp.smsTo || "").replace(/\D/g, "");
  //   const smsUrl = smsTo ? `sms:${smsTo}?body=${encodeURIComponent(message)}` : "";
  //   const formUrl = linkUrl(config.rsvp.formUrl);
  //   const responseUrl = formUrl || smsUrl;
  //   return `<section class="section fade">${sectionHeading(copyText("rsvpEyebrow", "R / S / V / P"), copyText("rsvpTitle", "참석 의사 전달"))}
  //     <p class="rsvp-note">${text(copyText("rsvpNote", "돌잔치에 참석해주시는 모든 분들을 더욱 특별하게 모시고자 하오니,\n참석 여부 전달을 부탁드립니다."))}</p>
  //     ${responseUrl ? `<div class="section-actions"><a class="button button-primary" href="${escapeHtml(responseUrl)}"${formUrl ? ' target="_blank" rel="noopener"' : ""}>${text(copyText("rsvpButton", "전달하기"))}</a></div>` : ""}
  //     <div class="section-actions"><button type="button" class="button" data-share>${text(copyText("shareButton", "링크 복사 / 공유"))}</button></div>
  //   </section>`;
  // }

  function renderFooter() {
    return `<footer class="thanks-section">
      ${image(config.thanksImage || (config.hero && config.hero.photo), "함께해 주셔서 감사해요", "thanks-photo")}
      <h2>${text(config.baby.fullName)}</h2><p>${text(copyText("footerMessage", "첫 돌잔치에 와주셔서 감사합니다."))}</p><p class="thanks-parents">${text(parentsLabel())}</p>
      <a class="admin-link" href="admin.html">${text(copyText("adminLink", "초대장 관리자"))}</a>
    </footer>`;
  }

  // function render() {
  //   document.title = `${config.baby.name}이의 첫 번째 생일에 초대합니다`;
  //   app.innerHTML = `${renderHero()}
  //     ${config.bgm ? `<button class="music-button is-off" type="button" aria-label="배경 음악 재생" data-music>♪</button>` : ""}
  //     ${renderGreeting()}${renderStory()}${renderEvent()}${renderFamily()}${renderGallery()}${renderVideo()}${renderLocation()}${renderInfo()}${renderGuestbook()}${renderAccounts()}${renderRsvp()}${renderFooter()}`;
  //   setupFade();
  //   setupCountdown();
  // }
  function render() {
    document.title = `${config.baby.name}이의 첫 번째 생일에 초대합니다`;
    app.innerHTML = `${renderHero()}
      ${config.bgm ? `<button class="music-button is-off" type="button" aria-label="배경 음악 재생" data-music>♪</button>` : ""}
      ${renderGreeting()}${renderStory()}${renderEvent()}${renderFamily()}${renderGallery()}${renderVideo()}${renderLocation()}${renderInfo()}${renderGuestbook()}${renderAccounts()}${renderFooter()}`;
    setupFade();
    setupCountdown();
  }

  function setupFade() {
    const nodes = app.querySelectorAll(".fade");
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nodes.forEach((node) => node.classList.add("in"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    nodes.forEach((node) => observer.observe(node));
  }

  function setupCountdown() {
    clearInterval(countdownTimer);
    const date = getEventDate();
    const box = app.querySelector("[data-countdown]");
    const note = app.querySelector("[data-countdown-note]");
    if (!date || !box || !note) return;
    const tick = () => {
      const diff = date.getTime() - Date.now();
      if (diff <= 0) {
        box.innerHTML = "";
        note.textContent = copyText("countdownComplete", "♥ {{fullName}}의 생일파티가 마무리 되었습니다. ♥", { fullName: config.baby.fullName });
        clearInterval(countdownTimer);
        return;
      }
      const seconds = Math.floor(diff / 1000);
      const values = [
        [copyText("countdownDays", "DAYS"), Math.floor(seconds / 86400)],
        [copyText("countdownHours", "HOURS"), Math.floor(seconds / 3600) % 24],
        [copyText("countdownMinutes", "MIN"), Math.floor(seconds / 60) % 60],
        [copyText("countdownSeconds", "SEC"), seconds % 60]
      ];
      box.innerHTML = values.map(([label, value]) => `<div class="countdown-cell"><span class="countdown-number">${String(value).padStart(2, "0")}</span><span class="countdown-label">${text(label)}</span></div>`).join("");
      note.textContent = copyText("countdownRemaining", "{{fullName}}♥의 첫 번째 생일이 {{days}}일 남았습니다.", { fullName: config.baby.fullName, days: Math.ceil(diff / 86400000) });
    };
    tick();
    countdownTimer = window.setInterval(tick, 1000);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 1800);
  }

  async function writeClipboard(value) {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(value);
      showToast("복사되었습니다.");
    } catch (error) {
      showToast("복사에 실패했습니다.");
    }
  }

  function openLightbox(index) {
    if (!gallery.length) return;
    activeImage = (index + gallery.length) % gallery.length;
    lightboxImage.src = imageUrl(gallery[activeImage]);
    lightboxImage.alt = `갤러리 사진 ${activeImage + 1}`;
    lightboxCount.textContent = `${activeImage + 1} / ${gallery.length}`;
    lightbox.hidden = false;
    document.body.style.overflow = "hidden";
    lightbox.querySelector(".lightbox-close").focus();
  }
  function closeLightbox() {
    lightbox.hidden = true;
    document.body.style.overflow = "";
  }

  app.addEventListener("click", async (event) => {
    const toggle = event.target.closest("[data-toggle]");
    if (toggle) {
      const panel = app.querySelector(`[data-panel="${toggle.dataset.toggle}"]`);
      if (panel) {
        panel.hidden = !panel.hidden;
        toggle.setAttribute("aria-expanded", String(!panel.hidden));
      }
      return;
    }
    const more = event.target.closest("[data-gallery-more]");
    if (more) {
      galleryShown = Math.min(gallery.length, galleryShown + galleryPageSize);
      const section = more.closest(".section");
      const grid = section.querySelector(".gallery-grid");
      grid.innerHTML = gallery.slice(0, galleryShown).map((url, index) =>
        `<button class="gallery-thumb" type="button" data-gallery-index="${index}" aria-label="사진 ${index + 1} 크게 보기">${image(url, `갤러리 사진 ${index + 1}`)}</button>`).join("");
      more.textContent = copyText("galleryMore", "더보기 ({{shown}} / {{total}})", { shown: galleryShown, total: gallery.length });
      more.hidden = galleryShown >= gallery.length;
      return;
    }
    const galleryItem = event.target.closest("[data-gallery-index]");
    if (galleryItem) {
      const img = galleryItem.querySelector("img");
      if (img && !img.classList.contains("broken")) openLightbox(Number(galleryItem.dataset.galleryIndex));
      return;
    }
    const copy = event.target.closest("[data-copy]");
    if (copy) {
      await writeClipboard(copy.dataset.copy);
      return;
    }
    if (event.target.closest("[data-share]")) {
      if (navigator.share) {
        try {
          await navigator.share({ title: document.title, url: location.href });
        } catch (error) {
          if (error.name !== "AbortError") showToast("공유를 완료하지 못했습니다.");
        }
      } else {
        await writeClipboard(location.href);
      }
      return;
    }
    const music = event.target.closest("[data-music]");
    if (music) {
      const audio = document.getElementById("bgm");
      if (audio.paused) {
        audio.src = imageUrl(config.bgm);
        try {
          await audio.play();
          music.classList.remove("is-off");
          music.setAttribute("aria-label", "배경 음악 일시정지");
        } catch (error) {
          showToast("음악을 재생할 수 없습니다.");
        }
      } else {
        audio.pause();
        music.classList.add("is-off");
        music.setAttribute("aria-label", "배경 음악 재생");
      }
    }
  });

  lightbox.querySelector(".lightbox-close").addEventListener("click", closeLightbox);
  lightbox.querySelector(".lightbox-prev").addEventListener("click", () => openLightbox(activeImage - 1));
  lightbox.querySelector(".lightbox-next").addEventListener("click", () => openLightbox(activeImage + 1));
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  lightbox.addEventListener("touchstart", (event) => { touchStartX = event.changedTouches[0].screenX; }, { passive: true });
  lightbox.addEventListener("touchend", (event) => {
    const delta = event.changedTouches[0].screenX - touchStartX;
    if (Math.abs(delta) > 50) openLightbox(activeImage + (delta < 0 ? 1 : -1));
  }, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (lightbox.hidden) return;
    if (event.key === "Escape") closeLightbox();
    if (event.key === "ArrowLeft") openLightbox(activeImage - 1);
    if (event.key === "ArrowRight") openLightbox(activeImage + 1);
  });

  async function init() {
    try {
      let data;
      const localPreview = localStorage.getItem(LOCAL_KEY);
      if (localPreview) {
        try {
          data = JSON.parse(localPreview);
        } catch (error) {
          localStorage.removeItem(LOCAL_KEY);
        }
      }
      if (!data) {
        const response = await fetch("content.json", { cache: "no-cache" });
        if (!response.ok) throw new Error(`content.json returned ${response.status}`);
        data = await response.json();
      }
      if (!data || !data.baby || !data.event || !data.hero) throw new Error("초대장 설정 형식이 올바르지 않습니다.");
      config = data;
      render();
    } catch (error) {
      app.innerHTML = `<section class="section"><h1>초대장을 불러오지 못했습니다.</h1><p class="intro-message">content.json 파일이 올바른 위치에 있는지 확인해 주세요.</p></section>`;
      console.error("Invitation loading failed:", error);
    }
  }

  init();
})();
