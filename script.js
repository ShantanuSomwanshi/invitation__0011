"use strict";

const EVENT_ISO = "2026-12-22T11:00:00+05:30";
const EVENT_DAY_PREFIX = "2026-12-22";

let content = null;
let currentLanguage = "en";
let countdownTimer = null;
let autoscrollTimer = null;
let resumeTimer = null;
let autoscrolling = false;
let permanentlyStopped = false;
let carouselIndex = 0;
let touchStartX = 0;
let touchStartY = 0;

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function resolveContent(obj, path) {
  return path.split(".").reduce((value, key) => value?.[key], obj) ?? "";
}

function formatText(value, element) {
  if (Array.isArray(value)) {
    return value.join(resolveContent(content, "families.parentSeparator"));
  }
  if (typeof value !== "string") return String(value ?? "");
  const photoNumber = element.dataset.photoNumber;
  return photoNumber ? value.replace("{number}", photoNumber) : value;
}

function applyContent() {
  const languageContent = content[currentLanguage];
  document.documentElement.lang = currentLanguage;
  document.title = languageContent.pageTitle;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const value = resolveContent(languageContent, element.dataset.i18n);
    element.textContent = formatText(value, element);
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    const value = resolveContent(languageContent, element.dataset.i18nAriaLabel);
    element.setAttribute("aria-label", formatText(value, element));
  });
  document.querySelectorAll("[data-i18n-title]").forEach((element) => {
    const value = resolveContent(languageContent, element.dataset.i18nTitle);
    element.title = formatText(value, element);
  });

  document.querySelector("#englishToggle").setAttribute("aria-pressed", String(currentLanguage === "en"));
  document.querySelector("#marathiToggle").setAttribute("aria-pressed", String(currentLanguage === "mr"));
  const dateIsMarathi = currentLanguage === "mr";
  document.querySelector(".date-number").hidden = dateIsMarathi;
  document.querySelector(".date-month").hidden = dateIsMarathi;
  document.querySelector(".date-marathi").hidden = !dateIsMarathi;
  updateMusicLabel();
  updateCalendar();
}

function updateMusicLabel() {
  const audio = document.querySelector("#backgroundMusic");
  const isPlaying = !audio.paused && !audio.muted;
  const labelKey = isPlaying ? "music.on" : "music.off";
  document.querySelector("#musicToggle").setAttribute(
    "aria-label",
    resolveContent(content[currentLanguage], labelKey)
  );
}

async function loadContent() {
  const response = await fetch("content.json");
  if (!response.ok) throw new Error("Unable to load content.json");
  const translations = await response.json();
  content = translations;
  applyContent();
}

function isEventDayOrLater() {
  const now = new Date();
  const istParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const values = Object.fromEntries(istParts.map((part) => [part.type, part.value]));
  const istPrefix = `${values.year}-${values.month}-${values.day}`;

  if (istPrefix > EVENT_DAY_PREFIX) return true;
  if (istPrefix < EVENT_DAY_PREFIX) return false;

  const minutes = Number(values.hour) * 60 + Number(values.minute);
  return minutes >= 660;
}

function updateCountdown() {
  const now = new Date();
  const target = new Date(EVENT_ISO).getTime();
  const remaining = target - now.getTime();
  const grid = document.querySelector("#countdownGrid");
  const today = document.querySelector("#todayMessage");

  if (isEventDayOrLater()) {
    grid.hidden = true;
    today.hidden = false;
    permanentlyStopped = true;
    stopAutoscroll();
    if (countdownTimer) clearInterval(countdownTimer);
    return;
  }

  const totalSeconds = Math.max(0, Math.floor(remaining / 1000));
  document.querySelector("#days").textContent = String(Math.floor(totalSeconds / 86400)).padStart(2, "0");
  document.querySelector("#hours").textContent = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, "0");
  document.querySelector("#minutes").textContent = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  document.querySelector("#seconds").textContent = String(totalSeconds % 60).padStart(2, "0");
}

function buildCalendar() {
  const calendar = document.querySelector("#calendar");
  const weekdays = resolveContent(content[currentLanguage], "calendar.weekdays");
  weekdays.forEach((day) => {
    const label = document.createElement("div");
    label.className = "calendar-weekday";
    label.textContent = day;
    calendar.appendChild(label);
  });

  const firstDay = new Date(2026, 11, 1).getDay();
  const mondayOffset = (firstDay + 6) % 7;
  for (let i = 0; i < mondayOffset; i++) {
    calendar.appendChild(document.createElement("div"));
  }

  for (let day = 1; day <= 31; day++) {
    const cell = document.createElement("div");
    cell.className = "calendar-day";
    if (day === 22) cell.classList.add("event-day");
    const number = document.createElement("span");
    number.textContent = formatDigits(day);
    cell.appendChild(number);
    calendar.appendChild(cell);
  }
}

function formatDigits(value) {
  const digits = resolveContent(content[currentLanguage], "calendar.digits");
  return String(value).replace(/\d/g, (digit) => digits[Number(digit)]);
}

function updateCalendar() {
  const calendar = document.querySelector("#calendar");
  if (!calendar) return;
  calendar.replaceChildren();
  buildCalendar();
}

function setupCarousel() {
  const carousel = document.querySelector("#carousel");
  const dots = document.querySelector("#carouselDots");
  const photos = [1, 2, 3, 4, 5];

  photos.forEach((number, index) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "carousel-item";
    item.dataset.photoNumber = String(number);
    item.dataset.i18nAriaLabel = "gallery.photoLabel";
    const image = document.createElement("img");
    image.src = `images/photo${number}.jpg`;
    image.alt = "";
    image.loading = "lazy";
    item.appendChild(image);
    item.addEventListener("click", () => setCarouselIndex(index));
    carousel.appendChild(item);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "carousel-dot";
    dot.dataset.photoNumber = String(number);
    dot.dataset.i18nAriaLabel = "gallery.choosePhotoLabel";
    dot.addEventListener("click", () => setCarouselIndex(index));
    dots.appendChild(dot);
  });

  carousel.addEventListener("touchstart", (event) => {
    touchStartX = event.changedTouches[0].clientX;
    touchStartY = event.changedTouches[0].clientY;
  }, { passive: true });
  carousel.addEventListener("touchend", (event) => {
    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      setCarouselIndex(carouselIndex + (dx < 0 ? 1 : -1));
    }
  }, { passive: true });

  setCarouselIndex(0);
  applyContent();
}

function setCarouselIndex(index) {
  const items = [...document.querySelectorAll(".carousel-item")];
  const dots = [...document.querySelectorAll(".carousel-dot")];
  carouselIndex = (index + items.length) % items.length;

  items.forEach((item, itemIndex) => {
    let position = itemIndex - carouselIndex;
    if (position > 2) position -= items.length;
    if (position < -2) position += items.length;
    item.dataset.position = String(position);
  });

  dots.forEach((dot, dotIndex) => {
    dot.classList.toggle("active", dotIndex === carouselIndex);
  });
}

function burstConfetti() {
  if (reduceMotion.matches) return;
  const container = document.querySelector("#confetti");
  const palette = getComputedStyle(document.documentElement);
  const colours = ["--gold-line", "--botanical-rose", "--maroon-deep", "--tan-label"]
    .map((name) => palette.getPropertyValue(name).trim());
  for (let i = 0; i < 70; i++) {
    const piece = document.createElement("i");
    piece.className = "confetti-piece";
    piece.style.left = `${20 + Math.random() * 60}%`;
    piece.style.background = colours[i % colours.length];
    piece.style.setProperty("--drift", `${-180 + Math.random() * 360}px`);
    piece.style.setProperty("--spin", `${360 + Math.random() * 720}deg`);
    piece.style.animationDelay = `${Math.random() * 180}ms`;
    container.appendChild(piece);
  }
  window.setTimeout(() => container.replaceChildren(), 2500);
}

async function startMusic() {
  const audio = document.querySelector("#backgroundMusic");
  const button = document.querySelector("#musicToggle");
  try {
    await audio.play();
    button.classList.remove("muted");
    updateMusicLabel();
  } catch {
    audio.muted = true;
    button.classList.add("muted");
    updateMusicLabel();
  }
}

function toggleMusic() {
  const audio = document.querySelector("#backgroundMusic");
  const button = document.querySelector("#musicToggle");
  if (audio.paused || audio.muted) {
    audio.muted = false;
    audio.play().then(() => {
      button.classList.remove("muted");
      updateMusicLabel();
    }).catch((error) => {
      console.error("Unable to start background music.", error);
      audio.muted = true;
      button.classList.add("muted");
      updateMusicLabel();
    });
  } else {
    audio.pause();
    button.classList.add("muted");
    updateMusicLabel();
  }
}

function setupLanguageToggle() {
  document.querySelector("#englishToggle").addEventListener("click", () => {
    currentLanguage = "en";
    applyContent();
  });
  document.querySelector("#marathiToggle").addEventListener("click", () => {
    currentLanguage = "mr";
    applyContent();
  });
}

function stopAutoscroll() {
  autoscrolling = false;
  if (autoscrollTimer) cancelAnimationFrame(autoscrollTimer);
  autoscrollTimer = null;
}

function scrollStep() {
  if (!autoscrolling || permanentlyStopped) return;
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (atBottom) {
    stopAutoscroll();
    return;
  }
  document.scrollingElement.scrollTop += 1;
  autoscrollTimer = requestAnimationFrame(scrollStep);
}

function startAutoscroll() {
  if (permanentlyStopped || isEventDayOrLater()) {
    stopAutoscroll();
    return;
  }
  if (autoscrolling) return;
  autoscrolling = true;
  autoscrollTimer = requestAnimationFrame(scrollStep);
}

function handleTouchStart() {
  stopAutoscroll();
  if (resumeTimer) clearTimeout(resumeTimer);
  resumeTimer = setTimeout(() => {
    if (!permanentlyStopped) startAutoscroll();
  }, 5000);
}

function setupMapLazyLoad() {
  const iframe = document.querySelector(".venue-map");
  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, mapObserver) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            iframe.src = iframe.dataset.src;
            mapObserver.disconnect();
          }
        });
      }, { rootMargin: "300px" })
    : null;
  if (observer) observer.observe(iframe);
  else iframe.src = iframe.dataset.src;
}

function setupCover() {
  const cover = document.querySelector("#cover");
  const button = document.querySelector("#openInvitation");
  const musicButton = document.querySelector("#musicToggle");
  const invitation = document.querySelector("#invitation");
  let opened = false;

  button.addEventListener("click", () => {
    if (opened) return;
    opened = true;
    cover.classList.add("opening");
    let openingFinished = false;

    const finishOpening = () => {
      if (openingFinished) return;
      openingFinished = true;
      cover.hidden = true;
      document.body.classList.remove("cover-active");
      invitation.hidden = false;
      musicButton.hidden = false;
      burstConfetti();
      startAutoscroll();
      startMusic();
    };

    if (reduceMotion.matches) {
      finishOpening();
    } else {
      cover.querySelector(".cover-card").addEventListener("transitionend", (event) => {
        if (event.propertyName === "transform") finishOpening();
      }, { once: true });
      window.setTimeout(finishOpening, 850);
    }
  });

  document.addEventListener("touchstart", handleTouchStart, { passive: true });
  document.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") handleTouchStart();
  });
}

function setupScrollTop() {
  const button = document.querySelector("#scrollTop");
  const update = () => {
    button.hidden = window.scrollY < 500;
  };
  window.addEventListener("scroll", update, { passive: true });
  button.addEventListener("click", () => {
    stopAutoscroll();
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
  });
  update();
}

async function init() {
  await loadContent();
  setupCarousel();
  setupLanguageToggle();
  setupCover();
  setupScrollTop();
  setupMapLazyLoad();
  document.querySelector("#musicToggle").addEventListener("click", toggleMusic);
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);
}

init().catch((error) => {
  console.error(error);
});
