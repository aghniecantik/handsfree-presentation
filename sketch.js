// ================= KONFIGURASI TEACHABLE MACHINE (p5.js + ml5.js) =================
const MODEL_URL = "https://teachablemachine.withgoogle.com/models/bXdmgrXb9/";
const CONFIDENCE_THRESHOLD = 0.88; // 88% sesuai spesifikasi Plan
const COOLDOWN_MS = 2500; // 2.5 detik per kelas
const HOLD_MS = 450; // Gestur ditahan stabil 0,45 detik (anti kedipan transisi)

const GESTURE_EMOJI = {
  next: "👌",
  previous: "👈",
  play: "👍",
  pause: "☝️",
  idle: "✋",
};

// Decision layer: cooldown per kelas & tracker kestabilan gestur
const lastFire = {};
let holdLabel = null;
let holdStartTime = 0;

// Variabel p5.js & ml5.js
let p5Canvas;
let classifier = null;
let video = null;
let isAIRunning = false;
let hasDrawnFrame = false;
let currentLabel = "idle";

// Web Audio API untuk UI Feedback Sound per kelas (tanpa file eksternal / bebas 404)
let audioCtx = null;

function unlockAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playUISound(action) {
  if (action === "idle") return;
  unlockAudio();
  if (!audioCtx) return;

  const now = audioCtx.currentTime;

  const playTone = (freq, startOffset, duration, type = "sine", peakGain = 0.16) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);

    // Attack cepat tanpa silence di awal, decay halus tanpa bunyi klik
    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (action === "next") {
    // Dua nada naik (chime maju slide)
    playTone(523.25, 0.0, 0.14, "triangle", 0.16); // C5
    playTone(659.25, 0.1, 0.18, "triangle", 0.16); // E5
  } else if (action === "previous") {
    // Dua nada turun (chime mundur slide)
    playTone(659.25, 0.0, 0.14, "triangle", 0.16); // E5
    playTone(523.25, 0.1, 0.18, "triangle", 0.16); // C5
  } else if (action === "play") {
    // Tiga nada arpeggio cerah (play media)
    playTone(523.25, 0.0, 0.12, "sine", 0.16); // C5
    playTone(659.25, 0.08, 0.12, "sine", 0.16); // E5
    playTone(783.99, 0.16, 0.2, "sine", 0.18); // G5
  } else if (action === "pause") {
    // Dua ketukan pendek lembut (pause media)
    playTone(440.0, 0.0, 0.11, "sine", 0.15); // A4
    playTone(440.0, 0.14, 0.13, "sine", 0.15); // A4
  }
}

// ================= DECK BAWAAN (KELOMPOK 6) =================
const DEFAULT_DECK = {
  id: "default-kelompok-6",
  title: "Hands-Free Presentation Helper",
  subtitle: "Kelompok 6 • AI Gesture Controller",
  isDefault: true,
  slides: [
    {
      type: "cover",
      kicker: "KELOMPOK 6 • AI PRESENTATION CONTROLLER",
      title: "Hands-Free Presentation Helper",
      subtitle: "“Have you ever thought about delivering a presentation in a more professional and polished way?”",
      team: [
        { role: "Product Manager", name: "Luna Diandra Tanusaputra" },
        { role: "Engineer", name: "Aghnie Prasta" },
        { role: "Designer", name: "Muhammad Ammar Fathan M." },
        { role: "Artist", name: "Muhammad Farrel Sadikin S." },
      ],
    },
    {
      type: "cards",
      kicker: "PROBLEM & AUDIENCE",
      title: "Menjaga Fokus & Kontak Mata Saat Presentasi",
      subtitle: "Dirancang untuk dosen, mahasiswa, dan pembicara webinar yang presentasi solo dari depan webcam laptop.",
      cards: [
        {
          heading: "Masalah Utama",
          body: "Presenter solo kehilangan kontak mata saat harus menjangkau keyboard untuk mengganti slide atau memutar video.",
        },
        {
          heading: "100% Berbasis Web",
          body: "Berjalan langsung di browser menggunakan p5.js dan ml5.js tanpa remote clicker tambahan.",
        },
        {
          heading: "Decision Layer Aman",
          body: "Menggabungkan threshold 0.88 dan cooldown 2,5 detik per kelas agar satu gestur menghasilkan satu aksi bersih.",
        },
      ],
    },
    {
      type: "bullets",
      kicker: "MODEL & DATASET MAPPING",
      title: "5 Gestur Tangan yang Intuitif",
      bullets: [
        "OK (👌) — Maju satu slide berikutnya (Next)",
        "Telunjuk ke Samping (👈) — Mundur satu slide sebelumnya (Previous)",
        "Jempol (👍) — Mulai memutar video presentasi (Play)",
        "Telunjuk ke Atas (☝️) — Menjeda pemutaran video (Pause)",
        "Posisi Santai (✋) — Diabaikan oleh sistem saat berbicara (Idle)",
      ],
    },
    {
      type: "media",
      kicker: "LIVE MEDIA CONTROL DEMO",
      title: "Uji Gestur Play 👍 & Pause ☝️",
      subtitle: "Arahkan gestur Jempol untuk memutar video YouTube di bawah ini dan Telunjuk ke Atas untuk menjeda.",
      youtubeId: "uXymCnWk9LI",
      videoTitle: "Olivia Rodrigo - take me home (4 christmas)",
    },
    {
      type: "cards",
      kicker: "PRIVACY BY DESIGN",
      title: "Aman & Transparan di Browser Anda",
      subtitle: "Seluruh inferensi gestur dijalankan lokal tanpa menyimpan atau mengirim data kamera keluar perangkat.",
      cards: [
        {
          heading: "Run in Browser",
          body: "Pemrosesan model AI berjalan lokal via TensorFlow.js (ml5.js) tanpa server luar.",
        },
        {
          heading: "Store Nothing",
          body: "Tidak ada foto atau rekaman video yang disimpan oleh sistem.",
        },
        {
          heading: "Consent & Visibility",
          body: "Meminta izin pengguna sebelum deteksi aktif dan selalu menampilkan preview kamera.",
        },
      ],
    },
    {
      type: "closing",
      kicker: "KELOMPOK 6",
      title: "Terima Kasih.",
      subtitle: "Gunakan gestur Previous (👈) untuk mengulas kembali atau klik Kembali untuk memilih presentasi lain.",
    },
  ],
};

let decks = [DEFAULT_DECK];
let activeDeck = null;
let currentSlideIndex = 0;

// State Media Player
let isDemoPlaying = false;
let demoProgress = 20;
let demoTimer = null;

// ================= P5.JS LIFECYCLE =================
function setup() {
  p5Canvas = createCanvas(220, 165);
  p5Canvas.parent("webcam-container");
  pixelDensity(1);

  loadSavedDecks();
  renderDeckGrid();
  setupHeroModal();
  setupPresenterControls();
}

function draw() {
  background(3, 10, 12);

  if (isAIRunning && video && video.elt && video.elt.readyState >= 2) {
    push();
    translate(width, 0);
    scale(-1, 1);
    image(video, 0, 0, width, height);
    pop();
    hasDrawnFrame = true;

    updateCooldownBar();
  }
}

// ================= ML5.JS TEACHABLE MACHINE ENGINE =================
function startAI() {
  if (isAIRunning) return;
  unlockAudio();

  const gestureEl = document.getElementById("detected-gesture");
  const placeholder = document.getElementById("cam-placeholder");
  const liveDot = document.getElementById("live-dot");

  gestureEl.innerText = "Memuat AI...";

  const onModelReady = () => {
    if (!isAIRunning) return;
    gestureEl.innerText = "Menyalakan Cam...";

    video = createCapture(VIDEO, () => {
      if (!isAIRunning) {
        stopAI();
        return;
      }
      placeholder.classList.add("hidden");
      liveDot.classList.remove("hidden");
      gestureEl.innerText = "✋ IDLE";
      classifyVideo();
    });

    video.size(220, 165);
    video.hide();

    if (video.elt) {
      video.elt.onerror = () => {
        gestureEl.innerText = "Kamera Ditolak";
        stopAI();
      };
    }
  };

  isAIRunning = true;

  if (!classifier) {
    classifier = ml5.imageClassifier(MODEL_URL + "model.json", onModelReady);
  } else {
    onModelReady();
  }
}

function classifyVideo() {
  if (!isAIRunning || !classifier || !video) return;

  if (hasDrawnFrame && video.elt && video.elt.readyState >= 2) {
    classifier.classify(p5Canvas.elt, gotResult);
  } else {
    setTimeout(classifyVideo, 120);
  }
}

function gotResult(error, results) {
  if (!isAIRunning) return;

  if (error) {
    console.error("ml5 classify error:", error);
    setTimeout(classifyVideo, 300);
    return;
  }

  if (results && results.length > 0) {
    const top = results[0];
    const label = top.label.toLowerCase().trim();
    const conf = top.confidence;
    const pct = Math.round(conf * 100);
    const emoji = GESTURE_EMOJI[label] || "";

    currentLabel = label;
    document.getElementById("detected-gesture").innerText = `${emoji} ${label.toUpperCase()}`;
    document.getElementById("detected-conf").innerText = `${pct}%`;

    const confFill = document.getElementById("conf-fill");
    confFill.style.width = `${pct}%`;
    confFill.style.backgroundColor = label !== "idle" && conf >= CONFIDENCE_THRESHOLD ? "#34d399" : "#22d3ee";

    // 1. Kelas idle atau akurasi < 88% diabaikan (video tetap berjalan)
    if (label === "idle" || conf < CONFIDENCE_THRESHOLD) {
      holdLabel = null;
      holdStartTime = 0;
    } else {
      const now = millis();

      // 2. Gestur harus ditahan stabil minimal 450 ms agar lepas tangan tidak memicu aksi
      if (holdLabel !== label) {
        holdLabel = label;
        holdStartTime = now;
      }

      if (now - holdStartTime >= HOLD_MS) {
        const lastTime = lastFire[label] !== undefined ? lastFire[label] : -COOLDOWN_MS;

        if (now - lastTime >= COOLDOWN_MS) {
          const onMediaSlide = activeDeck && activeDeck.slides[currentSlideIndex] && activeDeck.slides[currentSlideIndex].type === "media";

          const shouldSkipPlay = label === "play" && onMediaSlide && isDemoPlaying;
          const shouldSkipPause = label === "pause" && !isDemoPlaying;

          if (!shouldSkipPlay && !shouldSkipPause) {
            lastFire[label] = now;

            // Kunci pasangan play <-> pause 2.5 detik agar lepas tangan tidak langsung pause
            if (label === "play") lastFire["pause"] = now;
            if (label === "pause") lastFire["play"] = now;

            holdLabel = null;
            holdStartTime = 0;
            executeAction(label);
          }
        }
      }
    }
  }

  classifyVideo();
}

function updateCooldownBar() {
  const fill = document.getElementById("cooldown-fill");
  const now = millis();

  if (currentLabel !== "idle" && lastFire[currentLabel] !== undefined) {
    const elapsed = now - lastFire[currentLabel];
    if (elapsed < COOLDOWN_MS) {
      const pct = Math.min(100, (elapsed / COOLDOWN_MS) * 100);
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = "#fbbf24";
      return;
    }
  }

  fill.style.width = "100%";
  fill.style.backgroundColor = "#34d399";
}

function stopAI() {
  isAIRunning = false;
  hasDrawnFrame = false;
  currentLabel = "idle";
  holdLabel = null;
  holdStartTime = 0;

  if (video) {
    const stream = video.elt && video.elt.srcObject;
    if (stream && stream.getTracks) {
      stream.getTracks().forEach((track) => track.stop());
    }
    video.remove();
    video = null;
  }

  document.getElementById("cam-placeholder").classList.remove("hidden");
  document.getElementById("live-dot").classList.add("hidden");
  document.getElementById("detected-gesture").innerText = "Standby";
  document.getElementById("detected-conf").innerText = "--%";
  document.getElementById("conf-fill").style.width = "0%";
  document.getElementById("cooldown-fill").style.width = "100%";
  document.getElementById("cooldown-fill").style.backgroundColor = "#34d399";
}

// ================= PENYIMPANAN DECK =================
function loadSavedDecks() {
  try {
    const raw = localStorage.getItem("hf_present_decks_p5");
    if (raw) {
      const customDecks = JSON.parse(raw);
      decks = [DEFAULT_DECK, ...customDecks];
    }
  } catch (e) {}
}

function persistCustomDecks() {
  try {
    const customOnly = decks.filter((d) => !d.isDefault && !d.hasLargeBinary);
    localStorage.setItem("hf_present_decks_p5", JSON.stringify(customOnly));
  } catch (e) {}
}

// ================= MAIN 1: HERO DECK GRID =================
function renderDeckGrid() {
  const grid = document.getElementById("deck-grid");
  document.getElementById("deck-count").innerText = `${decks.length} Presentasi`;
  grid.innerHTML = "";

  decks.forEach((deck) => {
    const card = document.createElement("article");
    card.className = "deck-card";

    const firstSlide = deck.slides[0];
    const thumbContent =
      firstSlide && firstSlide.type === "image"
        ? `<img src="${firstSlide.src}" alt="${escapeHTML(deck.title)}" />`
        : `<span class="deck-thumb-tag">16:9 DARK DECK</span>
           <div class="deck-thumb-title">${escapeHTML(deck.title)}</div>`;

    card.innerHTML = `
      ${!deck.isDefault ? `<button class="delete-deck-btn" title="Hapus Deck" data-id="${deck.id}">✕</button>` : ""}
      <div class="deck-thumb">${thumbContent}</div>
      <div class="deck-meta">
        <div>
          <h3>${escapeHTML(deck.title)}</h3>
          <p>${escapeHTML(deck.subtitle || "Klik untuk mulai presentasi")}</p>
        </div>
        <span class="deck-badge">${deck.slides.length} Slide</span>
      </div>
    `;

    card.addEventListener("click", (e) => {
      if (e.target.closest(".delete-deck-btn")) {
        e.stopPropagation();
        deleteDeck(deck.id);
        return;
      }
      openPresenter(deck);
    });

    grid.appendChild(card);
  });

  const addCard = document.createElement("button");
  addCard.className = "add-deck-card";
  addCard.innerHTML = `
    <span class="add-plus">+</span>
    <strong>Add Presentation</strong>
    <span style="font-size:0.78rem;">Upload slide PNG/JPG atau buat slide baru</span>
  `;
  addCard.addEventListener("click", openAddModal);
  grid.appendChild(addCard);
}

function deleteDeck(id) {
  decks = decks.filter((d) => d.id !== id);
  persistCustomDecks();
  renderDeckGrid();
}

// ================= MODAL ADD PRESENTATION =================
let activeTab = "upload-tab";
let uploadedImages = [];
let uploadedVideoURL = null;

function setupHeroModal() {
  const modal = document.getElementById("add-modal");
  const imgInput = document.getElementById("slide-images-input");
  const vidInput = document.getElementById("slide-video-input");
  const badge = document.getElementById("upload-count-badge");

  document.getElementById("open-add-modal-top").addEventListener("click", openAddModal);
  document.getElementById("close-add-modal").addEventListener("click", () => modal.classList.add("hidden"));
  document.getElementById("cancel-add-modal").addEventListener("click", () => modal.classList.add("hidden"));

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      activeTab = btn.dataset.tab;
      document.getElementById(activeTab).classList.add("active");
    });
  });

  imgInput.addEventListener("change", (e) => {
    const files = Array.from(e.target.files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    uploadedImages = files.map((file) => URL.createObjectURL(file));
    if (uploadedImages.length > 0) {
      badge.innerText = `${uploadedImages.length} gambar slide dipilih`;
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  });

  vidInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    uploadedVideoURL = file ? URL.createObjectURL(file) : null;
  });

  document.getElementById("add-slide-row-btn").addEventListener("click", () => addBuilderRow());

  document.getElementById("save-deck-btn").addEventListener("click", saveNewDeck);
}

function openAddModal() {
  document.getElementById("deck-title-input").value = "";
  document.getElementById("deck-subtitle-input").value = "";
  document.getElementById("slide-images-input").value = "";
  document.getElementById("slide-video-input").value = "";
  const ytInput = document.getElementById("slide-youtube-input");
  if (ytInput) ytInput.value = "";
  document.getElementById("upload-count-badge").classList.add("hidden");
  uploadedImages = [];
  uploadedVideoURL = null;

  const list = document.getElementById("builder-slides-list");
  list.innerHTML = "";
  addBuilderRow("Judul Presentasi", "Ringkasan pembuka presentasi Anda.");
  addBuilderRow("Poin Pembahasan", "Poin pertama\nPoin kedua\nPoin ketiga");

  document.getElementById("add-modal").classList.remove("hidden");
}

function addBuilderRow(defaultTitle = "", defaultBody = "") {
  const list = document.getElementById("builder-slides-list");
  const idx = list.children.length + 1;
  const row = document.createElement("div");
  row.className = "builder-row";
  row.innerHTML = `
    <div class="builder-row-head">
      <span>Slide #${idx}</span>
      <button type="button" class="icon-btn remove-row">Hapus</button>
    </div>
    <input type="text" class="b-title" placeholder="Judul Slide" value="${escapeHTML(defaultTitle)}" />
    <textarea class="b-body" rows="2" placeholder="Tulis poin per baris...">${escapeHTML(defaultBody)}</textarea>
    <label class="checkbox-inline">
      <input type="checkbox" class="b-media" /> Sertakan video YouTube demo (Play/Pause)
    </label>
  `;
  row.querySelector(".remove-row").addEventListener("click", () => {
    if (list.children.length > 1) row.remove();
  });
  list.appendChild(row);
}

function extractYouTubeId(url) {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function saveNewDeck() {
  const title = document.getElementById("deck-title-input").value.trim();
  const subtitle = document.getElementById("deck-subtitle-input").value.trim();
  if (!title) {
    alert("Mohon isi judul presentasi terlebih dahulu.");
    return;
  }

  let slides = [];
  let hasLargeBinary = false;

  if (activeTab === "upload-tab") {
    const ytInput = document.getElementById("slide-youtube-input");
    const ytId = extractYouTubeId(ytInput ? ytInput.value.trim() : "");

    if (uploadedImages.length === 0 && !uploadedVideoURL && !ytId) {
      alert("Pilih minimal 1 gambar slide, link YouTube, atau file video.");
      return;
    }

    hasLargeBinary = uploadedImages.length > 0 || Boolean(uploadedVideoURL);
    slides = uploadedImages.map((src) => ({ type: "image", src }));

    if (ytId) {
      slides.push({
        type: "media",
        kicker: "VIDEO PRESENTASI",
        title: title,
        subtitle: "Gunakan gestur Jempol (Play) & Telunjuk Atas (Pause).",
        youtubeId: ytId,
        videoTitle: "YouTube Video",
      });
    } else if (uploadedVideoURL) {
      slides.push({
        type: "media",
        kicker: "VIDEO PRESENTASI",
        title: title,
        subtitle: "Gunakan gestur Jempol (Play) & Telunjuk Atas (Pause).",
        videoSrc: uploadedVideoURL,
        videoTitle: "Video Lokal",
      });
    }
  } else {
    const rows = document.querySelectorAll(".builder-row");
    rows.forEach((row, i) => {
      const sTitle = row.querySelector(".b-title").value.trim() || `Slide ${i + 1}`;
      const sBody = row.querySelector(".b-body").value.trim();
      const hasMedia = row.querySelector(".b-media").checked;

      if (hasMedia) {
        slides.push({
          type: "media",
          kicker: title.toUpperCase(),
          title: sTitle,
          subtitle: sBody || "Kontrol pemutaran media dengan gestur Play & Pause.",
          youtubeId: "uXymCnWk9LI",
          videoTitle: "Olivia Rodrigo - take me home (4 christmas)",
        });
      } else if (i === 0) {
        slides.push({
          type: "cover",
          kicker: subtitle ? subtitle.toUpperCase() : "PRESENTASI",
          title: sTitle,
          subtitle: sBody,
        });
      } else {
        const lines = sBody
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        slides.push({
          type: "bullets",
          kicker: title.toUpperCase(),
          title: sTitle,
          bullets: lines.length ? lines : ["Konten slide presentasi."],
        });
      }
    });
  }

  const newDeck = {
    id: "deck-" + Date.now(),
    title,
    subtitle: subtitle || `${slides.length} slide siap tampil`,
    hasLargeBinary,
    slides,
  };

  decks.push(newDeck);
  persistCustomDecks();
  renderDeckGrid();
  document.getElementById("add-modal").classList.add("hidden");
}

// ================= MAIN 2: PRESENTER STAGE =================
function openPresenter(deck) {
  unlockAudio();
  activeDeck = deck;
  currentSlideIndex = 0;
  stopDemoPlayback();

  document.getElementById("hero-view").classList.add("hidden");
  document.getElementById("presenter-view").classList.remove("hidden");
  document.getElementById("active-deck-title").innerText = deck.title;

  renderCurrentSlide();

  if (!isAIRunning) {
    document.getElementById("consent-overlay").classList.remove("hidden");
  }
}

function closePresenter() {
  stopAI();
  stopDemoPlayback();
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
  document.getElementById("presenter-view").classList.add("hidden");
  document.getElementById("hero-view").classList.remove("hidden");
}

function setupPresenterControls() {
  document.getElementById("back-to-hero-btn").addEventListener("click", closePresenter);

  document.getElementById("consent-allow-btn").addEventListener("click", () => {
    unlockAudio();
    document.getElementById("consent-overlay").classList.add("hidden");
    startAI();
  });

  document.getElementById("consent-skip-btn").addEventListener("click", () => {
    unlockAudio();
    document.getElementById("consent-overlay").classList.add("hidden");
  });

  document.getElementById("enable-ai-btn").addEventListener("click", startAI);

  document.getElementById("btn-prev").addEventListener("click", () => executeAction("previous"));
  document.getElementById("btn-next").addEventListener("click", () => executeAction("next"));
  document.getElementById("btn-play").addEventListener("click", () => executeAction("play"));
  document.getElementById("btn-pause").addEventListener("click", () => executeAction("pause"));

  document.getElementById("toggle-guide-btn").addEventListener("click", () => {
    document.getElementById("gesture-popover").classList.toggle("hidden");
  });

  document.getElementById("fullscreen-btn").addEventListener("click", () => {
    const view = document.getElementById("presenter-view");
    if (!document.fullscreenElement) {
      view.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  window.addEventListener("keydown", (e) => {
    if (document.getElementById("presenter-view").classList.contains("hidden")) {
      return;
    }
    if (e.key === "ArrowRight") executeAction("next");
    if (e.key === "ArrowLeft") executeAction("previous");
    if (e.key === " ") {
      e.preventDefault();
      executeAction(isDemoPlaying ? "pause" : "play");
    }
  });
}

function renderCurrentSlide(autoPlayYT = false) {
  if (!activeDeck) return;
  const slide = activeDeck.slides[currentSlideIndex];
  const canvas = document.getElementById("slide-canvas");
  const num = String(currentSlideIndex + 1).padStart(2, "0");
  const total = String(activeDeck.slides.length).padStart(2, "0");
  document.getElementById("slide-indicator").innerText = `${num} / ${total}`;

  if (slide.type === "image") {
    canvas.innerHTML = `
      <div class="ppt-image-slide">
        <img src="${slide.src}" alt="Slide ${num}" />
      </div>
    `;
    return;
  }

  if (slide.type === "cover") {
    const teamHTML = slide.team
      ? `<div class="ppt-team-row">
          ${slide.team.map((m) => `<div class="ppt-member-pill"><span>${escapeHTML(m.role)}</span>${escapeHTML(m.name)}</div>`).join("")}
        </div>`
      : "";

    canvas.innerHTML = `
      <div class="ppt-slide theme-cover">
        <div class="ppt-accent-bar"></div>
        <div class="ppt-kicker">${escapeHTML(slide.kicker || "")}</div>
        <h2 class="ppt-title">${escapeHTML(slide.title)}</h2>
        <p class="ppt-subtitle">${escapeHTML(slide.subtitle || "")}</p>
        ${teamHTML}
      </div>
    `;
    return;
  }

  if (slide.type === "cards") {
    canvas.innerHTML = `
      <div class="ppt-slide">
        <div class="ppt-accent-bar"></div>
        <div class="ppt-kicker">${escapeHTML(slide.kicker || "")}</div>
        <h2 class="ppt-title">${escapeHTML(slide.title)}</h2>
        <p class="ppt-subtitle">${escapeHTML(slide.subtitle || "")}</p>
        <div class="ppt-cards-grid">
          ${slide.cards
            .map(
              (c) => `
            <div class="ppt-mini-card">
              <strong>${escapeHTML(c.heading)}</strong>
              <p>${escapeHTML(c.body)}</p>
            </div>`,
            )
            .join("")}
        </div>
      </div>
    `;
    return;
  }

  if (slide.type === "bullets") {
    canvas.innerHTML = `
      <div class="ppt-slide">
        <div class="ppt-accent-bar"></div>
        <div class="ppt-kicker">${escapeHTML(slide.kicker || "")}</div>
        <h2 class="ppt-title">${escapeHTML(slide.title)}</h2>
        <ul class="ppt-bullets">
          ${slide.bullets.map((b) => `<li>${escapeHTML(b)}</li>`).join("")}
        </ul>
      </div>
    `;
    return;
  }

  if (slide.type === "media") {
    let playerInner = "";

    if (slide.youtubeId) {
      const autoplayParam = autoPlayYT ? "&autoplay=1" : "";
      playerInner = `
        <iframe
          id="yt-slide-iframe"
          src="https://www.youtube.com/embed/${slide.youtubeId}?enablejsapi=1&rel=0&modestbranding=1&playsinline=1${autoplayParam}"
          title="${escapeHTML(slide.videoTitle || "YouTube Video")}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
        ></iframe>
      `;
    } else if (slide.videoSrc) {
      playerInner = `<video id="real-slide-video" src="${slide.videoSrc}" playsinline loop></video>`;
    } else {
      playerInner = `
        <div class="demo-media-screen">
          <div class="demo-wave">
            <span></span><span></span><span></span><span></span><span></span>
          </div>
          <div id="demo-media-status" class="demo-media-status">
            ${isDemoPlaying ? "▶ MEDIA SEDANG DIPUTAR" : "⏸ MEDIA DIJEDA (PAUSED)"}
          </div>
          <div class="demo-media-sub">Simulasi pemutar video presentasi interaktif</div>
        </div>
        <div class="demo-progress-bar">
          <div id="demo-progress-fill" class="demo-progress-fill" style="width:${demoProgress}%"></div>
        </div>
      `;
    }

    canvas.innerHTML = `
      <div class="ppt-slide slide-media-layout">
        <div class="ppt-accent-bar"></div>
        <div class="ppt-kicker">${escapeHTML(slide.kicker || "")}</div>
        <h2 class="ppt-title">${escapeHTML(slide.title)}</h2>
        <p class="ppt-subtitle">${escapeHTML(slide.subtitle || "")}</p>
        <div class="ppt-media-wrap">
          <div id="ppt-media-player" class="ppt-media-player ${isDemoPlaying ? "is-playing" : ""}">
            ${playerInner}
          </div>
          <div id="media-status-bar" class="media-status-bar ${isDemoPlaying ? "is-playing" : ""}">
            <span id="media-state-pill" class="media-state-pill">
              ${isDemoPlaying ? "▶ VIDEO DIPUTAR (PLAY)" : "⏸ VIDEO DIJEDA (PAUSED)"}
            </span>
            <span class="media-video-title">${escapeHTML(slide.videoTitle || "Media Presentasi")}</span>
          </div>
        </div>
      </div>
    `;

    const ytIframe = document.getElementById("yt-slide-iframe");
    if (ytIframe) {
      ytIframe.addEventListener("load", () => {
        if (isDemoPlaying) {
          sendYouTubeCommand("playVideo");
        }
      });
    }
    return;
  }

  // Closing slide
  canvas.innerHTML = `
    <div class="ppt-slide theme-cover">
      <div class="ppt-accent-bar"></div>
      <div class="ppt-kicker">${escapeHTML(slide.kicker || "")}</div>
      <h2 class="ppt-title">${escapeHTML(slide.title)}</h2>
      <p class="ppt-subtitle">${escapeHTML(slide.subtitle || "")}</p>
    </div>
  `;
}

// ================= KONTROL YOUTUBE, MEDIA & UI SOUND =================
function sendYouTubeCommand(funcName) {
  const ytIframe = document.getElementById("yt-slide-iframe");
  if (ytIframe && ytIframe.contentWindow) {
    ytIframe.contentWindow.postMessage(
      JSON.stringify({
        event: "command",
        func: funcName,
        args: [],
      }),
      "*",
    );
  }
}

function executeAction(action) {
  if (!activeDeck) return;
  playUISound(action);
  showTriggerFeedback(action);

  if (action === "next") {
    stopDemoPlayback();
    currentSlideIndex = (currentSlideIndex + 1) % activeDeck.slides.length;
    renderCurrentSlide();
  } else if (action === "previous") {
    stopDemoPlayback();
    currentSlideIndex = (currentSlideIndex - 1 + activeDeck.slides.length) % activeDeck.slides.length;
    renderCurrentSlide();
  } else if (action === "play") {
    const mediaIndex = activeDeck.slides.findIndex((s) => s.type === "media");
    if (mediaIndex !== -1 && currentSlideIndex !== mediaIndex) {
      currentSlideIndex = mediaIndex;
      isDemoPlaying = true;
      renderCurrentSlide(true);
      return;
    }
    startMediaPlayback();
  } else if (action === "pause") {
    stopDemoPlayback();
  }
}

function startMediaPlayback() {
  isDemoPlaying = true;
  sendYouTubeCommand("playVideo");

  const realVideo = document.getElementById("real-slide-video");
  if (realVideo) realVideo.play().catch(() => {});

  updateMediaVisualState(true);

  if (!demoTimer) {
    demoTimer = setInterval(() => {
      demoProgress = (demoProgress + 1.5) % 100;
      const fill = document.getElementById("demo-progress-fill");
      if (fill) fill.style.width = `${demoProgress}%`;
    }, 200);
  }
}

function stopDemoPlayback() {
  isDemoPlaying = false;
  sendYouTubeCommand("pauseVideo");

  const realVideo = document.getElementById("real-slide-video");
  if (realVideo) realVideo.pause();

  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }

  updateMediaVisualState(false);
}

function updateMediaVisualState(playing) {
  const box = document.getElementById("ppt-media-player");
  const statusBar = document.getElementById("media-status-bar");
  const statePill = document.getElementById("media-state-pill");
  const demoStatus = document.getElementById("demo-media-status");

  if (box) box.classList.toggle("is-playing", playing);
  if (statusBar) statusBar.classList.toggle("is-playing", playing);
  if (statePill) {
    statePill.innerText = playing ? "▶ VIDEO DIPUTAR (PLAY)" : "⏸ VIDEO DIJEDA (PAUSED)";
  }
  if (demoStatus) {
    demoStatus.innerText = playing ? "▶ MEDIA SEDANG DIPUTAR" : "⏸ MEDIA DIJEDA (PAUSED)";
  }
}

function showTriggerFeedback(action) {
  const toast = document.getElementById("trigger-toast");
  const dock = document.getElementById("ai-dock");
  const emoji = GESTURE_EMOJI[action] || "⚡";

  toast.innerText = `${emoji} TRIGGER: ${action.toUpperCase()}`;
  toast.classList.remove("hidden");
  dock.classList.add("is-triggered");

  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
    dock.classList.remove("is-triggered");
  }, 1100);
}

function escapeHTML(str) {
  return String(str).replace(
    /[&<>"']/g,
    (m) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[m],
  );
}
