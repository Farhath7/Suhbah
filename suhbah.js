(function () {
  'use strict';

  const app = document.getElementById('app');
  const volunteerWhatsapp = 'https://chat.whatsapp.com/JYrNJeVAlxjAvKLyQwDLyX?s=sw&p=i&mlu=4&ilr=4&iam=2';
  const volunteerMessage = 'Assalamu alaikum, I would like to volunteer at the Muslim orphanage through Suhbah. Please share the next steps.';
  let db = { events: [], testimonials: [], registrations: [], communityStats: {}, socialLinks: {} };
  let adminTab = 'events';
  let editing = {};
  let countdownTimer;
  let pastSliderController;
  let registrationEventId = '';
  let registrationFilters = {};
  const registrationFilterFields = [
    ['attendedBefore', 'Attended before'], ['receivedQuran', 'Quran received'],
  ];
  let renderedPath = window.location.pathname;
  // Recipient and UPI ID decoded from the supplied Suhbah QR code.
  const suhbahContribution = { qrImage: '/assets/suhbah-contribution-qr.png', upiId: 'farhathcr7@oksbi', recipient: 'Farhath', note: 'Suhbah' };

  // Arabic and The Clear Quran translations verified against the linked Quran.com verses.
  const weeklyVerses = [
    { reference: '18:110', surah: 'Al-Kahf', arabic: 'قُلۡ إِنَّمَآ أَنَا۠ بَشَرٞ مِّثۡلُكُمۡ يُوحَىٰٓ إِلَيَّ أَنَّمَآ إِلَٰهُكُمۡ إِلَٰهٞ وَٰحِدٞۖ فَمَن كَانَ يَرۡجُواْ لِقَآءَ رَبِّهِۦ فَلۡيَعۡمَلۡ عَمَلٗا صَٰلِحٗا وَلَا يُشۡرِكۡ بِعِبَادَةِ رَبِّهِۦٓ أَحَدَۢا ١١٠', translation: 'Say, ˹O Prophet,˺ “I am only a man like you, ˹but˺ it has been revealed to me that your God is only One God. So whoever hopes for the meeting with their Lord, let them do good deeds and associate none in the worship of their Lord.”' },
    { reference: '2:152', surah: 'Al-Baqarah', arabic: 'فَٱذْكُرُونِىٓ أَذْكُرْكُمْ وَٱشْكُرُوا۟ لِى وَلَا تَكْفُرُونِ', translation: 'remember Me; I will remember you. And thank Me, and never be ungrateful.' },
    { reference: '93:5', surah: 'Ad-Duhaa', arabic: 'وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰٓ', translation: 'And ˹surely˺ your Lord will give so much to you that you will be pleased.' },
    { reference: '112:1', surah: 'Al-Ikhlas', arabic: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ', translation: 'Say, ˹O Prophet,˺ “He is Allah—One ˹and Indivisible˺;' },
  ];

  function verseOfTheWeek(now = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now).map(({ type, value }) => [type, value]));
    const day = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
    const week = Math.floor((day - Date.UTC(2026, 9, 26)) / (7 * 86400000));
    return weeklyVerses[((week % weeklyVerses.length) + weeklyVerses.length) % weeklyVerses.length];
  }

  function weeklyVerseSection() {
    const verse = verseOfTheWeek();
    const url = `https://quran.com/${verse.reference.replace(':', '/')}`;
    return `<aside class="weekly-verse" id="verse-of-the-week" aria-labelledby="weeklyVerseTitle">
      <div class="weekly-verse-header">
        <h2 id="weeklyVerseTitle">Verse of the Week</h2>
      </div>
      <div class="weekly-verse-reading" data-verse-url="${html(url)}">
        <p class="weekly-verse-arabic" lang="ar" dir="rtl">${html(verse.arabic)}</p>
        <blockquote class="weekly-verse-translation">${html(verse.translation)}</blockquote>
        <p class="weekly-verse-reference">Surah ${html(verse.surah)} <span aria-hidden="true">&middot;</span> ${html(verse.reference)}</p>
        <div class="weekly-verse-actions"><button class="small-button" id="shareWeeklyVerse" type="button">Share verse</button></div>
      </div>
    </aside>`;
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function html(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function formData(form) {
    return Object.fromEntries(new FormData(form));
  }

  function dateLabel(date) {
    if (!date) return 'Date to be announced soon';
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${date}T00:00:00`));
  }

  function shortDate(date) {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(date));
  }

  function upcomingEvent() {
    return (
      db.events
        .filter((event) => event.status === 'upcoming')
        .sort((a, b) => new Date(a.date) - new Date(b.date))[0]
    );
  }

  function isAdmin() {
    return window.location.pathname.replace(/\/$/, '') === '/admin';
  }

  function registrationUrl(event) {
    if (!event || (!isAdmin() && event.id === upcomingEvent()?.id)) return homeAnchor('#register');
    return `/register/${encodeURIComponent(event.id)}`;
  }

  function registrationIsOpen(event) {
    return event?.status === 'upcoming' && ['Open', 'Waitlist'].includes(event.registrationStatus);
  }

  function homeAnchor(hash) {
    return window.location.pathname === '/' ? hash : `/${hash}`;
  }

  let registrationScrollFrame;
  let registrationScrollController;

  function stopRegistrationScroll() {
    cancelAnimationFrame(registrationScrollFrame);
    registrationScrollController?.abort();
  }

  function scrollToRegistration() {
    const target = document.getElementById('register');
    if (!target) return;
    stopRegistrationScroll();
    const start = window.scrollY;
    const headerHeight = document.querySelector('.header')?.getBoundingClientRect().height || 0;
    const end = Math.max(0, Math.min(
      start + target.getBoundingClientRect().top - headerHeight - 16,
      document.documentElement.scrollHeight - window.innerHeight,
    ));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      window.scrollTo({ top: end, behavior: 'instant' });
      return;
    }
    const duration = Math.min(3200, Math.max(1600, Math.abs(end - start) * 0.25));
    registrationScrollController = new AbortController();
    const options = { passive: true, signal: registrationScrollController.signal };
    window.addEventListener('wheel', stopRegistrationScroll, options);
    window.addEventListener('touchstart', stopRegistrationScroll, options);
    window.addEventListener('keydown', (event) => {
      if (['Escape', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) stopRegistrationScroll();
    }, options);
    let started;
    const step = (time) => {
      started ??= time;
      const progress = Math.min(1, (time - started) / duration);
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
      window.scrollTo({ top: start + (end - start) * eased, behavior: 'instant' });
      if (progress < 1) registrationScrollFrame = requestAnimationFrame(step);
      else stopRegistrationScroll();
    };
    registrationScrollFrame = requestAnimationFrame(step);
  }

  async function route(path) {
    stopRegistrationScroll();
    window.history.pushState({}, '', path);
    if (!window.location.hash || window.location.hash === '#register') window.scrollTo({ top: 0, behavior: 'instant' });
    await render();
    const target = document.getElementById(window.location.hash.slice(1));
    if (target?.id === 'register') scrollToRegistration();
    else if (target) target.scrollIntoView({ behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }

  async function loadPublic() {
    db = await api('/api/public');
  }

  async function loadAdmin() {
    db = await api('/api/admin');
  }

  function header(showAdmin = false) {
    return `
      <header class="header">
        <nav class="container nav" aria-label="Primary navigation">
          <a class="brand" href="/" data-route><img class="brand-logo" src="/assets/suhbah-logo-display.webp" alt="Suhbah" width="320" height="122" decoding="async" /></a>
          <div class="nav-links" id="navLinks">
            <a class="nav-link" href="${homeAnchor('#about')}">About</a>
            <a class="nav-link" href="${homeAnchor('#events')}">Gatherings</a>
            <a class="nav-link" href="${homeAnchor('#support')}">Suhbah supports</a>
            <details class="nav-resources">
              <summary class="nav-link">Resources</summary>
              <div class="nav-resource-links">
                <a class="nav-link" href="${homeAnchor('#quran-library')}">Quran</a>
                <a class="nav-link" href="/bookmarks" data-route>Bookmarks</a>
              </div>
            </details>
            ${showAdmin ? '<a class="nav-link" href="/admin" data-route>Admin</a>' : ''}
            <a class="button primary nav-mobile-join" href="${registrationUrl(upcomingEvent())}" data-route>Join Next Suhbah</a>
          </div>
          <div class="nav-actions"><a class="button primary" href="${registrationUrl(upcomingEvent())}" data-route>Join Next Suhbah</a></div>
          <button class="menu-button" type="button" aria-label="Open menu" aria-controls="navLinks" aria-expanded="false">Menu</button>
        </nav>
      </header>
    `;
  }

  function publicShell() {
    const registrationPath = window.location.pathname.match(/^\/register\/([^/]+)\/?$/);
    const event = registrationPath ? db.events.find((item) => item.id === decodeURIComponent(registrationPath[1])) : null;
    const main = registrationPath
      ? `<main class="registration-page">${event ? registrationSection(event, true) : '<section class="section white"><div class="container"><h1>Suhbah not found</h1><p>This registration link is no longer available.</p><a class="button secondary" href="/" data-route>Back to Suhbah</a></div></section>'}</main>`
      : /^\/bookmarks\/?$/.test(window.location.pathname) ? bookmarkPanel() : publicMain();
    return `<div class="site">${header()}${main}${footer()}${orphanageDonationDialog()}${volunteerDialog()}</div>`;
  }

  function bookmarkPanel() {
    return `<main class="bookmark-page"><section class="section"><div class="container">
      <div class="section-head"><span class="eyebrow">A little something for your next chapter</span><h1>Your name. Your bookmark.</h1><p class="lead">Choose a design and make it yours with your name in Arabic.</p></div>
      <div class="bookmark-layout">
        <form class="bookmark-controls" id="bookmarkForm">
          <div class="bookmark-controls-heading"><h2>Make it yours</h2><p>Pick a design. Add your name.</p></div>
          <label class="field bookmark-template-field" for="bookmarkTemplate"><span>Choose your template</span>
            <span class="bookmark-template-select"><span class="bookmark-swatch bookmark-swatch-palestine" id="bookmarkSelectedSwatch" aria-hidden="true"></span><select id="bookmarkTemplate" name="bookmarkTemplate">
              <option value="palestine">Palestine</option><option value="palestine-olives">Palestine &amp; olives</option><option value="olive-hands">Syria inspired</option><option value="heritage">Olive &amp; heritage</option><option value="jerusalem">Jerusalem stories</option><option value="watermelon">Watermelon &amp; keffiyeh</option><option value="olive">Olive garden</option><option value="midnight">Midnight gold</option><option value="rose">Rose arch</option>
            </select></span>
          </label>
          <div class="bookmark-name-section">
            <label class="field" for="bookmarkName"><span class="bookmark-section-label">Your name in Arabic</span><input id="bookmarkName" type="text" lang="ar" dir="rtl" maxlength="48" placeholder="اسمك هنا" autocomplete="off" required aria-describedby="bookmarkHint" /></label>
            <p class="bookmark-hint" id="bookmarkHint">Type or paste your Arabic name. It runs vertically through the design.</p>
          </div>
          <fieldset class="bookmark-finish" aria-label="Name appearance">
            <div class="bookmark-style-grid">
              <label class="field" for="bookmarkFont"><span>Name style</span><select id="bookmarkFont"><option value="serif">Classic</option><option value="sans-serif">Simple</option></select></label>
              <label class="field bookmark-color-field" for="bookmarkColor"><span>Name colour</span><span class="bookmark-color-control"><input id="bookmarkColor" type="color" value="#762f2c" /><span>Pick a shade</span></span></label>
            </div>
            <label class="field bookmark-size-field" for="bookmarkSize"><span>Name size <output id="bookmarkSizeValue" for="bookmarkSize">84</output></span><span class="bookmark-size-control"><span aria-hidden="true">A</span><input id="bookmarkSize" type="range" min="40" max="120" step="2" value="84" /><span aria-hidden="true">A</span></span></label>
          </fieldset>
          <div class="bookmark-download-section">
            <button class="button primary" id="bookmarkDownload" type="submit" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg><span>Download bookmark</span><span class="bookmark-file-type">PNG</span></button>
            <p class="bookmark-status" id="bookmarkStatus" role="status" aria-live="polite">Loading your design…</p>
            <p class="bookmark-privacy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Private to your browser. Long names resize to fit.</p>
          </div>
        </form>
        <figure class="bookmark-preview"><div class="bookmark-preview-heading"><span>Live preview</span><span id="bookmarkTemplateLabel">Palestine</span></div><canvas id="bookmarkCanvas" role="img" aria-label="Bookmark preview with a sample Arabic name"></canvas><figcaption>Your design, ready for the pages you love.</figcaption></figure>
      </div>
    </div></section></main>`;
  }

  function bindBookmark() {
    const canvas = document.getElementById('bookmarkCanvas');
    if (!canvas) return;
    const form = document.getElementById('bookmarkForm');
    const name = document.getElementById('bookmarkName');
    const font = document.getElementById('bookmarkFont');
    const size = document.getElementById('bookmarkSize');
    const color = document.getElementById('bookmarkColor');
    const download = document.getElementById('bookmarkDownload');
    const status = document.getElementById('bookmarkStatus');
    const context = canvas.getContext('2d');
    const templates = {
      palestine: { title: 'Palestine', color: '#762f2c', image: '/assets/bookmark-palestine.jpg' },
      'palestine-olives': { title: 'Palestine & olives', color: '#3f593e', image: '/assets/bookmark-palestine-olives.jpg', namePlacement: { x: 0.5, y: 0.228, rotation: 0, maxWidth: 0.74, sizeScale: 0.5 } },
      'olive-hands': { title: 'Syria inspired', color: '#3f593e', image: '/assets/bookmark-olive-hands.png', artworkCrop: { x: 87, width: 556 }, namePlacement: { x: 0.48, y: 0.226, rotation: 0, maxWidth: 0.78, sizeScale: 0.75 } },
      heritage: { title: 'Olive & heritage', color: '#3f593e', image: '/assets/bookmark-olive-heritage.png' },
      jerusalem: { title: 'Jerusalem stories', color: '#762f2c', image: '/assets/bookmark-jerusalem-stories.png' },
      watermelon: { title: 'Watermelon & keffiyeh', color: '#762f2c', image: '/assets/bookmark-watermelon-keffiyeh.png' },
      olive: { title: 'Olive garden', color: '#3f593e' },
      midnight: { title: 'Midnight gold', color: '#e9cb86' },
      rose: { title: 'Rose arch', color: '#833f51' },
    };
    const artworks = {};
    let selectedTemplate = 'palestine';
    canvas.width = 487;
    canvas.height = 1280;
    function paintTemplate(template) {
      const w = canvas.width, h = canvas.height;
      context.save();
      context.scale(w / 487, h / 1280);
      if (template === 'olive') {
        context.fillStyle = '#f6f3e6';
        context.fillRect(0, 0, 487, 1280);
        context.strokeStyle = '#a8b48d';
        context.lineWidth = 2;
        context.strokeRect(24, 24, 439, 1232);
        for (const bottom of [false, true]) {
          context.save();
          if (bottom) { context.translate(487, 1280); context.rotate(Math.PI); }
          for (const right of [false, true]) {
            context.save();
            if (right) { context.translate(487, 0); context.scale(-1, 1); }
            context.strokeStyle = '#65784e';
            context.lineWidth = 4;
            context.beginPath(); context.moveTo(45, 45); context.quadraticCurveTo(160, 115, 62, 345); context.stroke();
            for (let i = 0; i < 7; i++) {
              const y = 75 + i * 37, x = 82 + Math.sin(i / 2) * 24;
              context.fillStyle = i % 2 ? '#87966b' : '#526b49';
              context.beginPath(); context.ellipse(x - 18, y, 12, 30, -.65, 0, Math.PI * 2); context.fill();
              context.beginPath(); context.ellipse(x + 24, y + 15, 12, 30, .7, 0, Math.PI * 2); context.fill();
            }
            context.restore();
          }
          context.restore();
        }
      } else if (template === 'midnight') {
        context.fillStyle = '#172c3b'; context.fillRect(0, 0, 487, 1280);
        context.strokeStyle = '#b99a56'; context.lineWidth = 2;
        context.strokeRect(24, 24, 439, 1232); context.strokeRect(35, 35, 417, 1210);
        for (const y of [135, 255, 1025, 1145]) {
          for (const x of [85, 243.5, 402]) {
            context.beginPath();
            for (let i = 0; i < 16; i++) {
              const angle = i * Math.PI / 8, radius = i % 2 ? 23 : 46;
              const px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
              if (i === 0) context.moveTo(px, py); else context.lineTo(px, py);
            }
            context.closePath(); context.stroke();
          }
        }
        context.beginPath(); context.moveTo(243.5, 335); context.lineTo(243.5, 380); context.moveTo(243.5, 900); context.lineTo(243.5, 945); context.stroke();
      } else {
        context.fillStyle = '#f5e5e5'; context.fillRect(0, 0, 487, 1280);
        context.fillStyle = '#fff8ef';
        context.beginPath(); context.roundRect(67, 85, 353, 1110, 176); context.fill();
        context.strokeStyle = '#b8818d'; context.lineWidth = 3; context.stroke();
        context.beginPath(); context.roundRect(84, 103, 319, 1074, 159); context.stroke();
        for (const y of [255, 1025]) {
          context.fillStyle = '#b8818d';
          for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4;
            context.beginPath(); context.ellipse(243.5 + Math.cos(angle) * 25, y + Math.sin(angle) * 25, 11, 22, angle + Math.PI / 2, 0, Math.PI * 2); context.fill();
          }
          context.fillStyle = '#d9b369'; context.beginPath(); context.arc(243.5, y, 12, 0, Math.PI * 2); context.fill();
        }
      }
      context.restore();
    }
    const arabicLetters = /[\u0620-\u063f\u0641-\u064a\u066e-\u066f\u0671-\u06d3\u06fa-\u06fc\u0750-\u077f\u08a0-\u08c9]/u;
    function draw() {
      const template = form.elements.bookmarkTemplate.value;
      if (template !== selectedTemplate) { color.value = templates[template].color; selectedTemplate = template; }
      const artwork = artworks[template];
      const placement = templates[template].namePlacement;
      const crop = templates[template].artworkCrop;
      const imageTemplate = Boolean(templates[template].image);
      const ready = !imageTemplate || Boolean(artwork?.naturalWidth);
      document.getElementById('bookmarkTemplateLabel').textContent = templates[template].title;
      document.getElementById('bookmarkSelectedSwatch').className = `bookmark-swatch bookmark-swatch-${template}`;
      document.getElementById('bookmarkSizeValue').value = size.value;
      document.getElementById('bookmarkHint').textContent = placement
        ? 'Type or paste your Arabic name. It sits in the open space above the illustration.'
        : 'Type or paste your Arabic name. It runs vertically through the design.';
      const text = name.value.trim();
      const valid = text.length > 0 && arabicLetters.test(text) && /^[\p{Script_Extensions=Arabic}\s\-]+$/u.test(text);
      name.setCustomValidity(text && !valid ? 'Please enter your name using Arabic letters.' : '');
      download.disabled = !valid || !ready;
      canvas.width = 487;
      canvas.height = 1280;
      context.clearRect(0, 0, canvas.width, canvas.height);
      const artworkWidth = ready && imageTemplate ? (crop?.width ?? artwork.naturalWidth) : canvas.width;
      const artworkHeight = ready && imageTemplate ? artwork.naturalHeight : canvas.height;
      context.save();
      if (imageTemplate) {
        if (!ready) {
          status.textContent = artwork?.dataset.failed ? 'The design could not load. Please choose another template or refresh.' : 'Loading your design…';
          context.restore();
          return;
        }
        // Fit the entire artwork into the shared size without stretching or clipping it.
        context.fillStyle = '#f6f3e6';
        context.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(canvas.width / artworkWidth, canvas.height / artworkHeight);
        context.translate((canvas.width - artworkWidth * scale) / 2, (canvas.height - artworkHeight * scale) / 2);
        context.scale(scale, scale);
        context.drawImage(artwork, crop?.x ?? 0, 0, artworkWidth, artworkHeight, 0, 0, artworkWidth, artworkHeight);
      } else paintTemplate(template);
      context.direction = 'rtl';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = color.value;
      const label = text || 'اسمك هنا';
      let pixels = Number(size.value) * artworkWidth / 487 * (placement?.sizeScale || 1);
      const maxNameWidth = placement ? artworkWidth * placement.maxWidth : artworkHeight * 0.48;
      const family = font.value === 'serif' ? '"Times New Roman", serif' : 'Tahoma, Arial, sans-serif';
      context.font = `${pixels}px ${family}`;
      while (context.measureText(label).width > maxNameWidth && pixels > 6) {
        pixels -= 1;
        context.font = `${pixels}px ${family}`;
      }
      context.save();
      context.translate(artworkWidth * (placement?.x ?? (imageTemplate ? 0.30 : 0.50)), artworkHeight * (placement?.y ?? (imageTemplate ? 0.48 : 0.50)));
      context.rotate(placement?.rotation ?? -Math.PI / 2);
      context.fillText(label, 0, 0);
      context.restore();
      context.restore();
      canvas.setAttribute('aria-label', text ? `Bookmark preview for ${text}` : 'Bookmark preview with a sample Arabic name');
      status.textContent = text && !valid ? 'Please use Arabic letters for your name.' : valid ? 'Your bookmark is ready to download.' : 'Enter your Arabic name to download your bookmark.';
    }
    form.addEventListener('input', draw);
    form.addEventListener('change', draw);
    Object.entries(templates).forEach(([key, template]) => {
      if (!template.image) return;
      const artwork = new Image();
      artworks[key] = artwork;
      artwork.onload = () => { if (selectedTemplate === key) draw(); };
      artwork.onerror = () => { artwork.dataset.failed = 'true'; if (selectedTemplate === key) draw(); };
      artwork.src = template.image;
    });
    draw();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (download.disabled || !form.reportValidity()) return;
      draw();
      download.disabled = true;
      canvas.toBlob((blob) => {
        if (!blob) {
          draw();
          status.textContent = 'The download could not be created. Please try again.';
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `suhbah-bookmark-${selectedTemplate}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        draw();
      }, 'image/png');
    });
  }

  function ambientSparkles(count = 90) {
    const between = (min, max) => min + Math.random() * (max - min);
    return `<div class="conversation-ambient" aria-hidden="true">${Array.from({ length: count }, (_, index) => `<span class="ambient-sparkle${index % 2 === 0 ? ' is-star' : ''}" style="--spark-x:${between(2, 98)}%;--spark-y:${between(5, 95)}%;--spark-size:${index % 2 === 0 ? between(9, 16) : between(3, 6)}px;--spark-duration:${between(2.2, 4.8)}s;--spark-delay:-${between(0, 10)}s;--drift-x:${between(-45, 45)}px;--drift-y:${between(-45, 45)}px;--bend-x:${between(-28, 28)}px;--bend-y:${between(-28, 28)}px"></span>`).join('')}</div>`;
  }

  function publicMain() {
    const event = upcomingEvent();
    const gatherings = [
      ...db.events.filter((item) => item.status === 'upcoming').sort((a, b) => new Date(a.date) - new Date(b.date)),
      ...db.events.filter((item) => item.status === 'past'),
    ];
    const covers = gatherings.length > 1 ? [...gatherings, ...gatherings, ...gatherings] : gatherings;
    const stats = db.communityStats;

    return `
      <main>
        <div class="sky-intro">
          <div class="live-sky" aria-hidden="true"><div class="sky-clouds-right"></div></div>
        <section class="tagline-band" aria-label="Quranic community tagline">
          <div class="container tagline-inner fade-in">
            <span class="tagline-reference">Quran 81:26</span>
            <p class="tagline-transliteration">Fa’ayna Tadhhaboon</p>
            <p class="tagline-translation">Where are you headed?</p>
          </div>
        </section>
        <section class="hero" id="home">
          <div class="container hero-grid">
            <div class="hero-copy fade-in">
              <span class="eyebrow hero-eyebrow"><span class="dot"></span> Monthly Quran Gathering</span>
              <h1>Reconnect with the Quran.<span class="hero-heading-line">Reconnect with yourself.</span></h1>
              <p class="lead">Suhbah is a community of young people coming together every month to explore the Quran, ask questions, reflect on its message, and build a lasting connection with it.</p>
              <div class="hero-actions">
                <a class="button primary" href="${registrationUrl(event)}" data-route>Join the Next Suhbah</a>
                <a class="button ghost" href="#about">Learn About Suhbah</a>
              </div>
            </div>
            ${eventCard(event)}
          </div>
        </section>
        </div>
        <section class="section about-section" id="about">
          <div class="container">
            <div class="section-head fade-in">
              <h2>What is Suhbah?</h2>
              <p class="lead">Suhbah is more than an event. It is a space for young people to slow down, ask meaningful questions, and rediscover their relationship with the Quran.</p>
            </div>
            <div class="card-grid">
              ${feature('Pause', 'Reflect', 'Slow down with verses that speak to real questions, struggles, choices, and hopes.')}
              ${feature('Gather', 'Connect', 'Sit with people who are also trying to understand the Quran and live with more purpose.')}
              ${feature('Carry', 'Grow', 'Leave with one thought, habit, or reminder to take into the rest of your month.')}
            </div>
          </div>
        </section>
        <section class="section navy" id="why">
          ${ambientSparkles()}
          <div class="conversation-sparkles" aria-hidden="true"></div>
          <div class="container conversation-panel fade-in">
            <div class="conversation-copy">
              <p class="conversation-label">Why Suhbah exists</p>
              <h2>Suhbah creates a space where these conversations can happen.</h2>
              <p class="lead">The Quran is not just something we read. It is something we live.</p>
            </div>
            <div class="reflection-list">
              ${[
                'I want to understand the Quran better.',
                "I don't know where to start.",
                'I read it, but I struggle to connect with it.',
                'I want a community that helps me grow.',
                "I have questions I don't know who to ask.",
              ].map((text) => `<div class="reflection-prompt"><span></span><p>${html(text)}</p></div>`).join('')}
            </div>
          </div>
        </section>
        <section class="section cream" id="experience">
          <div class="container">
            <div class="section-head fade-in"><h2>What happens at Suhbah?</h2></div>
            <div class="timeline">
              ${timeline('01', 'Gather', 'Meet other young people and settle into the space.')}
              ${timeline('02', 'Explore', 'Dive into a Quranic theme and selected verses.')}
              ${timeline('03', 'Reflect', 'Think about what the Quran is saying and how it relates to our lives.')}
              ${timeline('04', 'Discuss', 'Share thoughts, questions, perspectives and experiences.')}
              ${timeline('05', 'Take It Forward', 'Leave with something practical to carry into the month.')}
            </div>
          </div>
        </section>
        <section class="section white" id="events">
          <div class="container">
            ${upcomingEventCards()}
            <div class="section-head past-slider-heading fade-in"><div><h2 id="pastSuhbahsTitle">Suhbah Gatherings</h2><p class="past-swipe-hint">Swipe to bring a gathering into focus &rarr;</p></div></div>
            <div class="past-coverflow">
              <button class="past-slider-arrow" type="button" data-past-prev aria-label="Previous Suhbahs" aria-controls="pastSuhbahsSlider" disabled>&lt;&lt;</button>
              <div class="past-grid" id="pastSuhbahsSlider" role="region" aria-roledescription="carousel" aria-labelledby="pastSuhbahsTitle" tabindex="0">${covers.map((event, index) => `<div class="past-slide">${pastCard(event, covers.length > gatherings.length && (index < gatherings.length || index >= gatherings.length * 2))}</div>`).join('')}</div>
              <button class="past-slider-arrow" type="button" data-past-next aria-label="Next Suhbahs" aria-controls="pastSuhbahsSlider" disabled>&gt;&gt;</button>
            </div>
          </div>
        </section>
        <section class="section stat-band" id="community">
          <div class="container fade-in">
            <h2>Come for the Quran.<br />Stay for the community.</h2>
            <div class="stats-grid">
              ${stat(stats.members, 'Young people connected')}
              ${stat(stats.gatherings, 'Monthly gatherings')}
              ${stat(stats.community, stats.other || 'Growing community')}
            </div>
          </div>
        </section>
        ${supportSection()}
        <section class="section cream" id="testimonials">
          <div class="container">
            <div class="section-head fade-in"><h2>What the community says</h2></div>
            <div class="testimonials">${db.testimonials.map(testimonial).join('')}</div>
          </div>
        </section>
        <section class="section quran-library" id="quran-library">
          <div class="container">
            <div class="quran-library-intro">
              <div class="quran-library-head">
                <span class="quran-eyebrow">Read. Reflect. Reconnect.</span>
                <h2>Quran Library</h2>
                <p>A little time with the Quran, every day.</p>
              </div>
              <span class="quran-library-stats">30 Chapters <span aria-hidden="true">&middot;</span> 114 Surahs</span>
            </div>
            <div class="quran-workspace">
              <div class="quran-navigator">
            <div class="quran-browse-bar">
              <div><h3>Find your place</h3><p>Select a Chapter or search for a surah.</p></div>
              <label class="quran-search" for="quranSearch">
                <input id="quranSearch" type="search" placeholder="Search Chapter or surah" aria-label="Search by Chapter number or surah name" autocomplete="off" />
              </label>
            </div>
                <p class="quran-results" id="quranResults" role="status" aria-live="polite" aria-atomic="true">Choose from 30 Chapters</p>
                <div class="quran-juz-selector" role="group" aria-label="Choose a Chapter">
                  ${QuranLibrary.juz.map(({ number }) => `<button type="button" class="quran-juz-button" data-juz="${number}" aria-label="Chapter ${number}" aria-controls="quran-juz-${number}" aria-pressed="${number === 1}"><span>Chapter</span> ${String(number)}</button>`).join('')}
                </div>
                <div class="quran-empty" id="quranEmpty" hidden><p>No matching Chapter or surah.</p><button type="button" id="quranClear">Clear search</button></div>
              </div>
              <div class="quran-reading-panel" id="quranReadingPanel">
                ${quranParaLinks()}
              </div>
            </div>
            <div class="quran-reminder">
              <figure class="quran-hadith">
              <blockquote lang="ar" dir="rtl">عَنْ عُثْمَانَ ـ رضى الله عنه ـ عَنِ النَّبِيِّ صلى الله عليه وسلم قَالَ "خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ"</blockquote>
              <figcaption>
                <span class="hadith-translation">Narrated Uthman: The Prophet (ﷺ) said, "The best among you are those who learn the Qur'an and teach it."</span>
                <span class="hadith-source">Sahih al-Bukhari 5027</span>
              </figcaption>
              </figure>
            </div>
          </div>
        </section>
        <section class="quran-translations fade-in" id="quran-translations" aria-labelledby="translations-title">
          <div class="translations-layout">
            <div class="translations-intro">
              <span class="translations-label">Quran translations</span>
              <h2 id="translations-title">Go beyond <em>recitation.</em></h2>
              <p>Discover what Allah is saying to&nbsp;you, in a language you understand.</p>
              <img src="/assets/translations/mosque.webp" alt="" width="1080" height="720" loading="lazy" decoding="async" />
            </div>
            <div class="translation-options">
              ${translationCard('English', 'Dr. Muhammad Taqi-ud-Din al-Hilali <span>and Dr. Muhammad Muhsin Khan</span>', 'quran-english.pdf', 'Read in English')}
              ${translationCard('Roman Urdu', 'Maulana Faheemuddin Ahmed Siddiqui', 'quran-roman-urdu.pdf', 'Read in Urdu')}
            </div>
          </div>
        </section>
        <section class="section cta">
          <div class="container fade-in">
            <h2>Your next step starts here.</h2>
            <p class="lead">You don't need to know everything about the Quran.<br />You just need to show up.</p>
            <div class="cta-row">
              <a class="button secondary" href="${registrationUrl(event)}" data-route>Join the Next Suhbah</a>
              <a class="button ghost" href="${html(db.socialLinks.whatsapp)}" target="_blank" rel="noreferrer">Join the Community</a>
            </div>
          </div>
        </section>
        <div class="weekly-verse-section"><div class="container">${weeklyVerseSection()}</div></div>
        ${registrationSection(event)}
      </main>
    `;
  }

  function translationCard(language, translators, filename, action) {
    const pdf = `/assets/translations/${filename}`;
    return `<article class="translation-card">
      <h3>${language}</h3>
      <p>Translated by ${translators}</p>
      <div class="translation-actions">
        <a href="${pdf}" target="_blank" rel="noopener noreferrer">${action}</a>
        <a href="${pdf}" download aria-label="Download PDF in ${language}">Download PDF</a>
      </div>
    </article>`;
  }

  function topicImage(event) {
    if (event.image) return displayImage(event.image);
    if (event.id === 'event-suhbah-05') return '/assets/suhbah-05-answers.webp';
    if (event.id === 'event-suhbah-04') return '/assets/suhbah-04-belong-speaker-display.webp';
    return '';
  }

  function upcomingEventCards() {
    const events = db.events.filter((event) => event.status === 'upcoming').sort((a, b) => new Date(a.date) - new Date(b.date));
    if (!events.length) return '';
    return `<div class="section-head fade-in"><h2>Upcoming Suhbahs</h2><p class="lead">Choose your gathering to view its registration.</p></div>
      <div class="upcoming-registration-grid">${events.map((event) => `<article class="admin-card upcoming-registration-card fade-in">
        <div class="galaxy-backdrop" aria-hidden="true">${Array.from({ length: 110 }, () => `<i style="left:${Math.random() * 100}%;top:${Math.random() * 100}%;--star-size:${.7 + Math.random() * 1.5}px;--twinkle-time:${2 + Math.random() * 4}s;--twinkle-delay:-${Math.random() * 8}s"></i>`).join('')}</div>
        ${ambientSparkles(42)}
        <span class="event-kicker">${html(event.number)} · ${html(event.registrationStatus)}</span>
        ${topicImage(event) ? `<img class="topic-cover" src="${html(topicImage(event))}" alt="" decoding="async" />` : ''}
        <div class="galaxy-event-summary">
          <h3>${html(event.theme)}</h3>
          <div class="galaxy-event-schedule">
            <div><span class="detail-caption">Date</span><span>${html(dateLabel(event.date))}</span></div>
            <div><span class="detail-caption">Time</span><span>${html(event.time)}</span></div>
          </div>
        </div>
        <div class="galaxy-venue-card"><span class="detail-caption">Location</span>${locationDetails(event.location, event.mapUrl)}</div>
        <a class="button secondary" href="${registrationUrl(event)}" data-route>${registrationIsOpen(event) ? (event.registrationStatus === 'Waitlist' ? 'Join Waitlist' : 'Register for this Suhbah') : 'View Suhbah'}</a>
      </article>`).join('')}</div>`;
  }

  function registrationSection(event, standalone = false) {
    if (!event) return `<section class="section white" id="register"><div class="container"><h2>Registrations will open soon</h2><p class="lead">Check back for the next Suhbah.</p></div></section>`;
    const titleParts = event.theme.match(/^(.*?)\s*-\s*(Upcoming)$/i);
    return `<section class="section white" id="register">
          ${standalone ? '<div class="container registration-back"><a href="/#events">All Suhbahs</a></div>' : ''}
          <div class="container registration-grid">
            <div class="registration-copy fade-in">
              <p class="registration-label-text">Event registration</p>
              <h2 class="registration-brand">Next Suhbah</h2>
              <p class="registration-subtitle">${registrationIsOpen(event) ? (event.registrationStatus === 'Waitlist' ? 'Join the waitlist' : 'Reserve your spot') : 'Registrations closed'}</p>
              <${standalone ? 'h1' : 'h3'} class="lead registration-event-title"><span class="registration-event-number">${html(event.number)}</span><span class="registration-event-name">${html(titleParts ? titleParts[1] : event.theme)}</span>${titleParts ? `<span class="registration-event-status">${html(titleParts[2])}</span>` : ''}</${standalone ? 'h1' : 'h3'}>
              <div class="registration-details">
              <div class="registration-event-strip">
                <div class="registration-schedule">
                  <div><span class="detail-caption">Date</span><span class="schedule-value">${html(dateLabel(event.date))}</span></div>
                  <div><span class="detail-caption">Time</span><span class="schedule-value">${html(event.time)}</span></div>
                </div>
                <div class="registration-venue"><span class="detail-caption">Location</span>${locationDetails(event.location, event.mapUrl)}</div>
              </div>
              </div>

            </div>
            <div class="registration-art" aria-hidden="true"><img src="/assets/registration-still-life-display.webp" alt="" width="960" height="480" loading="lazy" decoding="async" /></div>
            <div id="registrationMount" class="fade-in">${registrationForm(event)}</div>
              <div class="registration-note" aria-label="What to expect at Suhbah">
                <span class="registration-note-kicker">Inside the gathering</span>
                <h3>What to expect</h3>
                <p class="registration-note-intro">A slow evening with reminders, reflection, and people who are also finding their way back.</p>
                <ul>
                  <li>Reflective Quran reminders made for young hearts.</li>
                  <li>Honest conversations in a calm, welcoming space.</li>
                  <li>Time to meet people walking a similar path.</li>
                  <li>Please carry a bag so you can take your Quran back with you safely.</li>
                </ul>
                <p class="registration-note-closing">Come as you are. Bring a notebook if you like, and bring a friend if someone comes to mind.</p>
              </div>
          </div>
        </section>
    `;
  }

  function eventCard(event) {
    if (!event) return `<article class="event-card fade-in" aria-label="Next Suhbah date"><div class="event-card-body"><span class="event-section-label">The Next Suhbah</span><h2>${html(dateLabel('2026-12-06'))}</h2><p class="lead">Save the date. More details coming soon.</p></div></article>`;
    const titleParts = event.theme.match(/^(.*?)\s*-\s*(Upcoming)$/i);
    return `
      <article class="event-card fade-in" id="upcoming-banner" aria-label="Upcoming Suhbah event">
        <div class="event-card-media">
          <img class="event-poster" src="${html(topicImage(event) || '/assets/suhbah-quran.jpg')}" alt="" decoding="async" fetchpriority="high" />
          ${registrationStatus(event.registrationStatus)}
        </div>
        <div class="event-card-body">
          <div class="event-heading-meta"><span class="event-section-label">The Next Suhbah</span><span class="event-kicker">${html(event.number)}</span></div>
          <h2 class="event-title">${html(titleParts ? titleParts[1] : event.theme)}</h2>
          ${titleParts ? `<span class="event-upcoming-status">${html(titleParts[2])}</span>` : ''}
          <p class="event-description">${html(event.description)}</p>
          <div class="event-meta">${meta('Date', dateLabel(event.date))}${meta('Time', event.time)}${meta('Location', event.location, event.mapUrl)}</div>
          ${event.date ? `<div class="countdown" data-countdown="${html(event.date)}T17:00:00+05:30">
            ${['Days', 'Hours', 'Minutes', 'Seconds'].map((label) => `<div class="count-unit"><span class="count-value">00</span><span class="count-label">${label}</span></div>`).join('')}
          </div>` : ''}
          <a class="button primary event-reserve-button" href="${registrationUrl(event)}" data-route>${registrationIsOpen(event) ? (event.registrationStatus === 'Waitlist' ? 'Join the Waitlist' : 'Reserve Your Spot') : 'View Suhbah'}</a>
        </div>
      </article>
    `;
  }

  function locationDetails(location, mapUrl) {
    if (/to be (announced|decided)/i.test(location || '')) return `<span class="venue-pending">${html(location)}</span>`;
    const parts = String(location || '').split(',').map((part) => part.trim());
    if (parts.length < 3) return `<span class="venue-inline"><span class="venue-short">${html(location)}</span>${mapLink(location, mapUrl)}</span>`;
    const venue = parts.shift();
    const street = parts.splice(0, 2).join(', ');
    const landmark = /^behind\b/i.test(parts[0] || '') ? parts.shift() : '';
    const lines = [street, landmark, parts.join(', ')].filter(Boolean);
    return `<span class="venue-name">${html(venue)}</span><span class="venue-address">${lines.map((line) => `<span class="venue-address-line">${html(line)}</span>`).join('')}</span>${mapLink(location, mapUrl)}`;
  }

  function mapLink(location, mapUrl) {
    if (!location || /to be (announced|decided)/i.test(location)) return '';
    let url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
    try {
      const exact = new URL(mapUrl);
      if (['https:', 'http:'].includes(exact.protocol)) url = exact.href;
    } catch {}
    return `<a class="event-map-link" href="${html(url)}" target="_blank" rel="noopener noreferrer">View on Google Maps</a>`;
  }

  function meta(label, value, mapUrl) {
    return `<div class="meta-item${label === 'Location' ? ' location-meta' : ''}"><span class="meta-label">${html(label)}</span><span class="meta-value">${label === 'Location' ? locationDetails(value, mapUrl) : html(value)}</span></div>`;
  }

  function registrationStatus(status = 'Open') {
    if (status === 'Closed') return closedRegistrationSign();
    const messages = {
      Open: ['Reserve your seat', 'Reserve yours before this gathering fills up.'],
      Waitlist: ['Waitlist is open', 'Join the list and we will reach out if a spot opens.'],
      Closed: ['Registrations closed', 'This gathering is full. Watch for the next Suhbah.'],
    };
    const [title] = messages[status] || messages.Open;
    return `<div class="registration-label" aria-label="Registration status"><span>${html(status)}</span>${html(title)}</div>`;
  }

  function closedRegistrationSign() {
    return `<div class="registration-closed-sign" aria-label="Registration status: closed">
      <svg class="closed-sign-cord" viewBox="0 0 160 42" aria-hidden="true"><path d="M8 41 L80 5 L152 41" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="80" cy="5" r="4" fill="currentColor"/></svg>
      <div class="closed-sign-board"><span>Closed</span><strong>Registrations closed</strong></div>
    </div>`;
  }

  // Keep stored event URLs and original artwork intact; use smaller display copies.
  // Uploaded and external images pass through unchanged.
  function displayImage(image) {
    const copies = {
      '/assets/suhbah-01-quran-changes-you.png': '/assets/suhbah-01-quran-changes-you-display.webp',
      '/assets/suhbah-02-whos-in-your-cave.png': '/assets/suhbah-02-whos-in-your-cave-display.webp',
      '/assets/suhbah-03-trials-that-define-us.webp': '/assets/suhbah-03-trials-that-define-us-display.webp',
      '/assets/suhbah-quran.jpg': '/assets/suhbah-quran-display.webp',
    };
    return copies[image] || image;
  }

  function quranParaLinks() {
    const paraNames = [
      'الم',
      'سيقول',
      'تلك الرسل',
      'لن تنالوا',
      'والمحصنات',
      'لا يحب الله',
      'وإذا سمعوا',
      'ولو أننا',
      'قال الملأ',
      'واعلموا',
      'يعتذرون',
      'وما من دابة',
      'وما أبرئ',
      'ربما',
      'سبحان الذي',
      'قال ألم',
      'اقترب للناس',
      'قد أفلح',
      'وقال الذين',
      'أمن خلق',
      'اتل ما أوحي',
      'ومن يقنت',
      'وما لي',
      'فمن أظلم',
      'إليه يرد',
      'حم',
      'قال فما خطبكم',
      'قد سمع الله',
      'تبارك الذي',
      'عم',
    ];

    return QuranLibrary.juz.map(({ number, surahs }, index) => {
      const label = String(number);
      return `
        <article class="quran-juz" id="quran-juz-${number}" aria-labelledby="quran-title-${number}" ${number === 1 ? '' : 'hidden'}>
          <header class="quran-card">
            <div class="quran-juz-title"><h3 class="quran-juz-label" id="quran-title-${number}">Chapter ${label}</h3><strong lang="ar" dir="rtl">${paraNames[index]}</strong><span class="quran-juz-meta">${surahs.length} surah${surahs.length === 1 ? '' : 's'}</span></div>
          </header>
          <div class="quran-juz-content">
            <ul class="quran-surahs" tabindex="0" aria-label="Surahs in Chapter ${number}">
              ${surahs.map((surah) => `
                <li>
                  <a class="quran-surah-link" href="${QuranLibrary.pdfUrl(surah.juz, surah.page)}" target="_blank" rel="noreferrer" aria-label="Open Surah ${html(surah.name)} from the beginning, Chapter ${surah.juz}, PDF page ${surah.page}">
                    <span><strong>${html(surah.name)}</strong></span>
                  </a>
                  ${surah.juz < number ? `<a class="quran-surah-continue" href="${QuranLibrary.pdfUrl(number)}" target="_blank" rel="noreferrer" aria-label="Continue Surah ${html(surah.name)} in Chapter ${number}">Continue in this Chapter</a>` : ''}
                </li>
              `).join('')}
            </ul>
            <a class="quran-open-juz" href="${QuranLibrary.pdfUrl(number)}" target="_blank" rel="noreferrer" aria-label="Open full Chapter ${label} (opens in a new tab)">Read full chapter <span aria-hidden="true">↗</span></a>
          </div>
        </article>
      `;
    }).join('');
  }

  function feature(label, title, text) {
    return `<article class="feature-card fade-in"><span class="feature-label">${html(label)}</span><h3>${html(title)}</h3><p class="muted">${html(text)}</p></article>`;
  }

  function timeline(number, title, text) {
    return `<article class="timeline-item fade-in"><div class="timeline-number">${number}</div><div class="timeline-content"><h3>${html(title)}</h3><p class="muted">${html(text)}</p></div></article>`;
  }

  function pastCard(event, clone = false) {
    const upcoming = event.status === 'upcoming';
    const image = topicImage(event) || (upcoming ? '/assets/suhbah-quran.jpg' : '');
    const action = upcoming ? (registrationIsOpen(event) ? (event.registrationStatus === 'Waitlist' ? 'Join Waitlist' : 'Register for this Suhbah') : 'View Suhbah') : 'View Recap';
    return `
      <article class="past-card" data-recap-id="${html(event.id)}" ${clone ? 'data-cover-clone aria-hidden="true"' : ''} role="button" tabindex="${clone ? '-1' : '0'}" aria-label="${upcoming ? action : 'View recap for'} ${html(event.number)}: ${html(event.theme)}">
        <div class="past-image">${image ? `<img src="${html(image)}" alt="${html(event.number)}: ${html(event.theme)}" loading="lazy" decoding="async" />` : ''}</div>
        <div class="past-body">
          <span class="event-kicker">${html(event.number)}${upcoming ? ' &middot; Upcoming' : ''}</span>
          <h3>${html(event.theme)}</h3>
          ${upcoming ? `<p>${html(dateLabel(event.date))} &middot; ${html(event.time)}</p>` : ''}
          ${event.speaker ? `<p class="speaker-line"><span>Speaker:</span> ${html(event.speaker)}</p>` : ''}
          <p>${html(event.description)}</p>
          <span class="button linkish">${action}</span>
        </div>
      </article>
    `;
  }

  function openRecap(eventId) {
    const session = db.events.find((event) => event.id === eventId);
    if (!session) return;
    if (session.status === 'upcoming') return route(registrationUrl(session));
    const recapPoints = (session.recap || session.description || '').split(/\r?\n/).map((point) => point.trim()).filter(Boolean);
    document.querySelector('.recap-overlay')?.remove();
    document.body.classList.add('modal-open');
    document.body.insertAdjacentHTML(
      'beforeend',
      `
        <div class="recap-overlay" role="presentation">
          <section class="recap-dialog" role="dialog" aria-modal="true" aria-labelledby="recapTitle">
            <button class="recap-close" type="button" aria-label="Close recap">Close</button>
            <div class="recap-heading">
              ${session.image ? `<img class="recap-thumbnail" src="${html(displayImage(session.image))}" decoding="async" alt="${html(session.number)}: ${html(session.theme)}" />` : ''}
              <div><span class="event-kicker">${html(session.number)}</span><h2 id="recapTitle">${html(session.theme)}</h2></div>
            </div>
            <p class="recap-meta">${html(dateLabel(session.date))} · ${html(session.time)} · ${html(session.location)}</p>
            ${recapPoints.length > 1 ? `<h3 class="recap-takeaways-heading">Key takeaways</h3><ol class="lead recap-points">${recapPoints.map((point) => `<li>${html(point)}</li>`).join('')}</ol><p class="recap-reflection">Which one will you put into practice this week?</p>` : `<p class="lead">${html(recapPoints[0] || '')}</p>`}
            ${session.speechLink ? `<a class="button secondary" href="${html(session.speechLink)}" target="_blank" rel="noreferrer">Open full session</a>` : ''}
          </section>
        </div>
      `,
    );
    document.querySelector('.recap-close')?.focus();
  }

  function closeRecap() {
    document.querySelector('.recap-overlay')?.remove();
    document.body.classList.remove('modal-open');
  }

  function stat(number, label) {
    return `<div class="stat"><span class="stat-number">${html(number)}</span><span class="stat-label">${html(label)}</span></div>`;
  }

  function testimonial(item) {
    return `<article class="testimonial-card fade-in"><p>"${html(item.quote)}"</p><strong>${html(item.name)}</strong></article>`;
  }

  function communityGroupUrl(event) {
    const link = String(event?.communityGroupLink || '').trim();
    try {
      const url = new URL(link);
      if (!['https:', 'http:'].includes(url.protocol)) return '';
    } catch {
      return '';
    }
    return link;
  }

  function communityGroupLink(event) {
    const link = communityGroupUrl(event);
    if (!link) return '';
    return `<div class="community-group-link"><p class="muted">Join the WhatsApp group for ${html(event.number)} for this month's gathering updates and reminders.</p><a class="button secondary" href="${html(link)}" target="_blank" rel="noopener noreferrer">Join this month's Suhbah WhatsApp group</a></div>`;
  }

  function googleCalendarUrl(event) {
    if (!event || !/^\d{4}-\d{2}-\d{2}$/.test(event.date || '')) return '';
    const day = new Date(`${event.date}T00:00:00Z`);
    if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== event.date) return '';
    // Admin times may share a trailing meridiem ("3:00 - 5:00 PM").
    const range = String(event.time || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[-–—]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (!range) return '';
    const [, startHour, startMinute = '0', startPeriod, endHour, endMinute = '0', endPeriod] = range;
    const minutes = (hour, minute, period) => {
      const h = Number(hour), m = Number(minute);
      if (m > 59 || (period ? h < 1 || h > 12 : h > 23)) return NaN;
      return (period ? h % 12 + (period.toUpperCase() === 'PM' ? 12 : 0) : h) * 60 + m;
    };
    let start = minutes(startHour, startMinute, startPeriod || endPeriod);
    let end = minutes(endHour, endMinute, endPeriod || startPeriod);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return '';
    // "11 - 1 PM" crosses noon; explicit "11 PM - 1 AM" crosses midnight.
    if (!startPeriod && endPeriod && start > end) start = (start + 720) % 1440;
    if (end <= start) end += 1440;
    const stamp = (offset) => new Date(day.getTime() + offset * 60000).toISOString().slice(0, 19).replace(/[-:]/g, '');
    const url = new URL('https://calendar.google.com/calendar/render');
    url.search = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${event.number}: ${event.theme}`,
      dates: `${stamp(start)}/${stamp(end)}`,
      ctz: 'Asia/Kolkata',
      location: event.location || '',
      details: [event.description, `Event details and registration: ${new URL(registrationUrl(event), window.location.origin).href}`, event.mapUrl ? `Venue map: ${event.mapUrl}` : ''].filter(Boolean).join('\n\n'),
    }).toString();
    return url.href;
  }

  function eventCalendarOption(event) {
    const url = googleCalendarUrl(event);
    if (!url) return '';
    return `<div class="registration-calendar"><a class="button secondary" href="${html(url)}" target="_blank" rel="noopener noreferrer" aria-label="Add to Google Calendar (opens in a new tab)">Add to Google Calendar</a></div>`;
  }

  function registrationForm(event) {
    if (!registrationIsOpen(event)) return `<div class="form-panel registration-closed-panel">${closedRegistrationSign()}<p class="lead">Registration for ${html(event.number)}: ${html(event.theme)} is closed.</p><a class="button secondary" href="/#events">See other Suhbahs</a></div>`;
    const waitlist = event.registrationStatus === 'Waitlist';
    return `
      <form class="form-panel" id="registrationForm" aria-label="Registration for ${html(event.number)}: ${html(event.theme)}">
        <header class="registration-form-header"><h2>${waitlist ? 'Join the waitlist' : 'Register'} for ${html(event.number)}</h2>
        <p class="muted">${html(event.theme)}${waitlist ? ' · We will contact you if a spot opens.' : ''}</p></header>
        <div class="registration-fields">
          <input type="hidden" name="eventId" value="${html(event.id)}" />
          <fieldset class="registration-field-group"><legend>Your details</legend>
          <label class="field full-width"><span>Full name</span><input name="name" autocomplete="name" required /></label>
          <label class="field contact-field"><span>Email</span><input name="email" type="email" autocomplete="email" required /></label>
          <label class="field contact-field"><span>Phone number</span><input name="phone" type="tel" autocomplete="tel" required /></label>
          <label class="field"><span>Age</span><input name="age" type="number" inputmode="numeric" required /></label>
          <label class="field">
            <span>Gender</span>
            <select name="gender" required>
              <option value="">Select one</option>
              <option>Female</option>
              <option>Male</option>
            </select>
          </label>
          </fieldset>
          <fieldset class="registration-field-group"><legend>A little about you</legend>
          <label class="field full-width">
            <span>What best describes you?</span>
            <select name="profile" required>
              <option value="">Select one</option>
              <option>Student</option>
              <option>Working professional</option>
              <option>College student</option>
              <option>Others</option>
            </select>
          </label>
          <fieldset class="attendance-choice full-width"><legend>Have you attended Suhbah before?</legend>
            <div class="attendance-options"><label><input type="radio" name="attendedBefore" value="Yes" required /> Yes</label><label><input type="radio" name="attendedBefore" value="No" required /> No, this is my first time</label></div>
          </fieldset>
          <label class="field full-width" id="receivedQuranField" hidden>
            <span>Did you receive a Quran?</span>
            <select name="receivedQuran">
              <option>Yes</option>
              <option>No</option>
            </select>
          </label>
          <label class="field full-width">
            <span>How did you hear about Suhbah?</span>
            <select name="source" required>
              <option value="">Select one</option>
              <option>Instagram</option>
              <option>WhatsApp</option>
              <option>Friend</option>
              <option>Community group</option>
              <option>Other</option>
            </select>
          </label>
          </fieldset>
          <details class="registration-message"><summary>Add a message <span>(optional)</span></summary><label class="field"><span>Anything you want us to know?</span><textarea name="message" rows="2"></textarea></label></details>
          <div class="registration-actions">
            <button class="button primary" type="submit">${waitlist ? 'Join Waitlist' : 'Reserve My Spot'}</button>
            ${eventCalendarOption(event)}
          </div>
          <p class="muted">Next: an optional contribution to Suhbah. You can skip it.${communityGroupUrl(event) ? ' Then join this month\'s WhatsApp group.' : ''}</p>
        </div>
      </form>
    `;
  }

  function field(label, name, type, value = '', required = true) {
    return `<label class="field"><span>${html(label)}</span><input name="${html(name)}" type="${html(type)}" value="${html(value)}" ${required ? 'required' : ''} /></label>`;
  }

  function donationAppLinks(query = 'pa=THEHUBFOUNDATION%40rbl&pn=THE%20HUB%20FOUN&mc=8398&cu=INR&tn=MOMoney', qrId = 'donationQr') {
    const android = /Android/i.test(navigator.userAgent);
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const mobile = android || ios;
    const googlePay = android
      ? `intent://pay?${query}#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end`
      : ios ? `gpay://upi/pay?${query}` : `#${qrId}`;
    const phonePe = android
      ? `intent://pay?${query}#Intent;scheme=upi;package=com.phonepe.app;end`
      : ios ? `phonepe://upi/pay?${query}` : `#${qrId}`;
    return `<div class="donation-apps" aria-label="Donate using a UPI app">
      <div class="donation-app-options">
        <a class="donation-app-choice" href="${html(googlePay)}" aria-label="Donate via Google Pay" ${!mobile ? 'data-donation-qr' : ''}><img src="/assets/google-pay-logo.png" alt="" width="100" height="40" /></a>
        <a class="donation-app-choice" href="${html(phonePe)}" aria-label="Donate via PhonePe" ${!mobile ? 'data-donation-qr' : ''}><img src="/assets/phonepe-logo.svg" alt="" width="100" height="40" /></a>
      </div>
      ${android ? `<a class="button secondary" href="${html(`upi://pay?${query}`)}">Pay with any UPI app</a>` : ''}
    </div>`;
  }

  function volunteerDialog() {
    return `<dialog class="volunteer-dialog" id="volunteerDialog" aria-labelledby="volunteerTitle" aria-describedby="volunteerInstructions">
      <button class="recap-close" type="button" data-close-volunteer aria-label="Close volunteer details" autofocus><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      <h2 id="volunteerTitle">Join us as a volunteer</h2>
      <p id="volunteerInstructions">Copy this introduction, join the WhatsApp group, then paste it into the group chat and tap Send. Our team will get back to you soon.</p>
      <blockquote>${html(volunteerMessage)}</blockquote>
      <div class="volunteer-actions"><button class="button secondary" type="button" data-copy-volunteer>Copy message</button><a class="button primary" href="${html(db.socialLinks.volunteerWhatsapp || volunteerWhatsapp)}" target="_blank" rel="noopener noreferrer">Join WhatsApp group</a></div>
      <p data-volunteer-status role="status" aria-live="polite"></p>
    </dialog>`;
  }

  function showRegistrationConfirmation(registration) {
    const event = db.events.find((item) => item.id === registration.eventId);
    const waitlist = registration.registrationStatus === 'Waitlist';
    const mount = document.getElementById('registrationMount');
    mount.innerHTML = `<div class="success-panel" tabindex="-1">
      <div><h3>${waitlist ? "You're on the waitlist." : "You're in."}</h3>
        <p class="lead">${waitlist ? 'You joined the waitlist for' : 'Your spot is reserved for'} ${html(registration.eventNumber)}: ${html(registration.eventTheme)}.${waitlist ? ' We will contact you if a spot opens.' : ' We look forward to seeing you there.'}</p>
        <p class="muted">Email reminders are scheduled for 5 PM the day before and 9 AM on the day of Suhbah (India time).</p>
        ${communityGroupLink(event)}
        <div class="success-actions">${eventCalendarOption(event)}<a class="button secondary" href="/">Back to Suhbah</a></div>
      </div></div>`;
    mount.querySelector('.success-panel').focus({ preventScroll: true });
    mount.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function showRegistrationContribution(registration) {
    const mount = document.getElementById('registrationMount');
    const payment = suhbahContribution;
    const ready = !!(payment.qrImage && payment.upiId && payment.recipient);
    const query = new URLSearchParams({ pa: payment.upiId, pn: payment.recipient, cu: 'INR', tn: payment.note }).toString();
    const waitlist = registration.registrationStatus === 'Waitlist';
    mount.innerHTML = `<section class="contribution-panel" aria-labelledby="contributionTitle" tabindex="-1">
      <ol class="contribution-progress" aria-label="Registration progress"><li class="is-complete" aria-label="Registered (complete)"><span class="contribution-step" aria-hidden="true">✓</span><span>Registered</span></li><li aria-current="step"><span class="contribution-step" aria-hidden="true">2</span><span>Contribute<small class="contribution-step-note">(optional)</small></span></li><li><span class="contribution-step" aria-hidden="true">3</span><span>All set</span></li></ol>
      <p class="contribution-confirmed">${waitlist ? "You're on the waitlist" : 'Your registration is confirmed'}</p>
      <h2 id="contributionTitle">A little support.<br />More Suhbah.</h2>
      <p class="contribution-copy">Help us bring young hearts together around the Quran. Your contribution helps make future gatherings possible.</p>
      <p class="contribution-optional">This contribution is optional.${waitlist ? ' Skipping keeps your place on the waitlist.' : ' Your spot is reserved whether you contribute or skip.'}</p>
      ${ready ? `<div class="contribution-payment"><p class="contribution-amount">Contribute any amount</p>
        ${donationAppLinks(query, 'suhbahContributionQr')}
        <details class="contribution-qr-details"><summary>Scan QR code</summary>
        <img id="suhbahContributionQr" class="contribution-qr" src="${html(payment.qrImage)}" alt="Suhbah contribution payment QR code" width="240" height="240" />
        <p>Payment note: <strong>${html(payment.note)}</strong></p>
        <a class="contribution-save" href="${html(payment.qrImage)}" download="suhbah-contribution-qr.png">Save QR code</a>
        </details></div>
        <p class="muted contribution-privacy">Anonymous on Suhbah. Your UPI recipient can still see payment details.</p>
        <button class="button primary" type="button" data-contribution-continue>Continue after payment</button>`
        : '<div class="contribution-pending"><strong>Payment details coming soon</strong><p>You can continue with your registration below.</p></div>'}
      <button class="button secondary contribution-skip" type="button" data-contribution-skip>Skip for now</button>
    </section>`;
    mount.querySelectorAll('[data-donation-qr]').forEach((link) => link.addEventListener('click', (event) => {
      event.preventDefault();
      mount.querySelector('.contribution-qr-details').open = true;
      mount.querySelector('#suhbahContributionQr').scrollIntoView({ block: 'center' });
    }));
    mount.querySelectorAll('[data-contribution-continue], [data-contribution-skip]').forEach((button) => {
      button.addEventListener('click', () => showRegistrationConfirmation(registration));
    });
    mount.querySelector('.contribution-panel').focus({ preventScroll: true });
    mount.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function orphanageDonationDialog() {
    return `
      <dialog class="donation-dialog" id="donationDialog" aria-labelledby="donationTitle" aria-describedby="donationInstructions">
        <button class="recap-close" type="button" data-close-donation aria-label="Close donation QR code" autofocus><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
        <h2 id="donationTitle">Donate to the Muslim orphanage</h2>
        <p id="donationInstructions">Choose an app or scan the QR code to support the Muslim orphanage.</p>
        ${donationAppLinks()}
        <img id="donationQr" class="donation-qr-image" src="/assets/donation-upi-momoney.png" alt="UPI donation QR code for THEHUBFOUNDATION@rbl" width="530" height="530" />
        <p class="donation-recipient">UPI ID <strong>THEHUBFOUNDATION@rbl</strong></p>
        <p class="donation-note">Payment note: <strong>MOMoney</strong><br />Add it in your UPI app if missing.</p>
        <div class="donation-tools"><button class="button secondary" type="button" data-copy-donation-note>Copy payment note</button><a class="button primary" href="/assets/donation-upi-momoney.png" download="orphanage-donation-qr.png">Save QR code</a></div>
        <p data-donation-note-status role="status" aria-live="polite"></p>
      </dialog>
    `;
  }

  function supportContact(title, action) {
    return `https://mail.google.com/mail/?view=cm&fs=1&to=suhbah.connect%40gmail.com&su=${encodeURIComponent(`${action} - ${title}`)}`;
  }

  function supportSection() {
    const projects = (db.supportProjects || []).filter((project) => project.status !== 'Draft');
    return `<section class="section support-section" id="support" aria-labelledby="supportTitle">
      <div class="container">
        <div class="support-intro"><div><h2 id="supportTitle">Suhbah supports</h2><p class="support-tagline">Good company. Shared purpose.<br />A helping hand.</p></div>
          <div class="support-intro-copy"><p>Together, we can make kindness go further. Discover opportunities to volunteer at Muslim orphanages and be part of something meaningful.</p></div>
        </div>
        <div class="support-projects">${projects.length ? projects.map((project) => {
          const open = project.status === 'Open';
          return `<article class="support-card"><div class="support-card-meta"><span>${html(project.organisation || 'Community initiative')}</span><span class="support-badge">${open ? 'Get involved' : 'Completed'}</span></div><h3>${html(project.title)}</h3>${project.location ? `<p class="support-location">${html(project.location)}</p>` : ''}<p class="support-description">${html(project.description)}</p>
            <div class="support-needs">${project.fundingNeed ? `<div><h4>${open ? 'Funds needed' : 'Funding support'}</h4><p>${html(project.fundingNeed)}</p></div>` : ''}${project.volunteerNeed ? `<div><h4>${open ? 'Volunteers needed' : 'Volunteer support'}</h4><p>${html(project.volunteerNeed)}</p></div>` : ''}</div>
            ${open ? `<div class="support-actions">${project.fundingNeed ? `<a class="button primary" href="${html(project.donationUrl || supportContact(project.title, 'Help with funds'))}" ${project.donationUrl ? 'target="_blank" rel="noopener noreferrer"' : ''}>Help with funds <span aria-hidden="true">&#8599;</span></a>` : ''}${project.volunteerNeed ? `<button class="button secondary" type="button" data-volunteer aria-haspopup="dialog" aria-controls="volunteerDialog">I want to Volunteer</button>` : ''}</div>` : ''}</article>`;
        }).join('') : `<div class="support-empty"><div><h3>Volunteer at a Muslim orphanage</h3><p>Give your time, share your skills, and lend a helping hand at a Muslim orphanage. Get in touch to learn about volunteer opportunities and how you can help.</p></div><div class="orphanage-actions"><button class="button primary" type="button" data-volunteer aria-haspopup="dialog" aria-controls="volunteerDialog">I want to Volunteer</button><button class="button secondary" type="button" data-donate aria-haspopup="dialog" aria-controls="donationDialog">Donate</button></div></div>`}</div>
        ${orphanageDonationPanel()}
      </div></section>`;
  }

  function orphanageDonationPanel() {
    const donation = db.orphanageDonation || {};
    if (!donation.qrImage) return '';
    return `<aside class="orphanage-donation" aria-labelledby="orphanageDonationTitle">
      <div class="orphanage-donation-copy"><h3 id="orphanageDonationTitle">Another way to lend a hand.</h3><p>Support the Muslim orphanage with a donation. Scan the QR code with your payment app to send your contribution.</p>${donation.note ? `<p class="orphanage-donation-note">${html(donation.note)}</p>` : ''}<p class="orphanage-donation-recipient">Payment recipient <strong>${html(donation.recipient)}</strong></p></div>
      <figure class="orphanage-qr"><img src="${html(donation.qrImage)}" alt="Donation payment QR code for the Muslim orphanage" width="240" height="240" loading="lazy" /><figcaption>Scan to donate</figcaption><a href="${html(donation.qrImage)}" download="orphanage-donation-qr" class="orphanage-qr-download">Save QR code</a></figure>
    </aside>`;
  }

  function footer() {
    return `
      <footer class="footer">
        <div class="container">
          <div class="footer-grid">
            <div><a class="brand footer-brand" href="/" data-route><img class="brand-logo" src="/assets/suhbah-logo-display.webp" alt="Suhbah" width="320" height="122" decoding="async" /></a><p>Reconnecting young people with the Quran, one gathering at a time.</p></div>
            <div><h3>Links</h3><div class="footer-links"><a href="${homeAnchor('#home')}">Home</a><a href="${homeAnchor('#about')}">About</a><a href="${homeAnchor('#events')}">Events</a><a href="${homeAnchor('#community')}">Community</a></div></div>
            <div><h3>Connect</h3><div class="social-links"><a href="${html(db.socialLinks.instagram)}" target="_blank" rel="noreferrer">Instagram</a><a href="${html(db.socialLinks.whatsapp)}" target="_blank" rel="noreferrer">WhatsApp</a></div><div class="footer-email"><a href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=suhbahconnects%40gmail.com" target="_blank" rel="noopener noreferrer">Write to us<span class="footer-email-address">suhbahconnects@gmail.com</span></a></div></div>
          </div>
          <div class="footer-bottom">© 2026 Suhbah. All rights reserved.</div>
        </div>
      </footer>
    `;
  }

  function adminLogin(message = '') {
    return `
      <div class="login-wrap">
        <form class="login-card" id="loginForm">
          <a class="brand login-brand" href="/" data-route><img class="brand-logo" src="/assets/suhbah-logo-display.webp" alt="Suhbah" width="320" height="122" decoding="async" /></a>
          <h2 style="margin-top: 22px;">Admin sign in</h2>
          <p class="muted">Protected dashboard for managing events, registrations, testimonials, statistics, and social links.</p>
          ${message ? `<div class="notice">${html(message)}</div>` : ''}
          <div class="form-grid" style="margin-top: 16px;">
            ${field('Email', 'email', 'email')}
            ${field('Password', 'password', 'password')}
            <button class="button primary" type="submit">Sign in</button>
          </div>
        </form>
      </div>
    `;
  }

  function adminShell() {
    const summaries = [
      ['Total events', db.events.length, 'Gatherings in your library'],
      ['Upcoming', db.events.filter((event) => event.status === 'upcoming').length, 'Gatherings ahead'],
      ['Registrations', db.registrations.length, 'Across all gatherings'],
      ['Testimonials', db.testimonials.length, 'Voices from the community'],
    ];
    return `
      <div class="admin-layout">
        <header class="admin-header"><div class="container admin-header-inner">
          <a class="brand" href="/" data-route><img class="brand-logo" src="/assets/suhbah-logo-display.webp" alt="Suhbah" width="320" height="122" decoding="async" /></a>
          <a class="admin-workspace-label" href="/admin" data-route>Admin workspace</a>
          <div class="admin-header-actions"><a class="small-button" href="/" target="_blank" rel="noreferrer">View website</a><button class="small-button" id="logoutButton" type="button">Log out</button></div>
        </div></header>
        <main class="container admin-shell">
          <div class="admin-top">
            <div><span class="admin-overline">COMMUNITY MANAGEMENT</span><h1 class="admin-title">Your Suhbah workspace</h1></div>
          </div>
          <div class="admin-summary" aria-label="Community overview">
            ${summaries.map(([label, value, detail]) => `<div class="admin-metric"><span>${label}</span><strong>${value}</strong><small>${detail}</small></div>`).join('')}
          </div>
          <nav class="admin-tabs" aria-label="Dashboard sections">
            ${['events', 'registrations', 'support', 'testimonials', 'statistics', 'social'].map((tab) => `<button class="admin-tab ${adminTab === tab ? 'active' : ''}" data-tab="${tab}" aria-current="${adminTab === tab ? 'page' : 'false'}" type="button">${tab === 'support' ? 'Suhbah supports' : tab[0].toUpperCase() + tab.slice(1)}</button>`).join('')}
          </nav>
          <section class="admin-content" aria-label="${html(adminTab)}">${adminSection()}</section>
        </main>
      </div>
    `;
  }

  function adminSection() {
    if (adminTab === 'support') return supportAdmin();
    if (adminTab === 'events') return eventsAdmin();
    if (adminTab === 'registrations') return registrationsAdmin();
    if (adminTab === 'testimonials') return testimonialsAdmin();
    if (adminTab === 'statistics') return statsAdmin();
    return socialAdmin();
  }

  function eventsAdmin() {
    const active = editing.events ? db.events.find((event) => event.id === editing.events) : null;
    const eventDate = (event) => Date.parse(event.date || '') || Date.parse(event.createdAt || '') || 0;
    const events = [...db.events].sort((a, b) => eventDate(b) - eventDate(a) || String(b.number || '').localeCompare(String(a.number || ''), undefined, { numeric: true }));
    return `
      <div class="admin-grid admin-events-grid">
        <details class="admin-event-editor" id="eventEditor" ${active ? 'open' : ''}>
        <summary><span><strong>${active ? 'Edit event' : 'Create an event'}</strong><small>${active ? 'Update the details your community sees.' : 'Add a gathering when you’re ready.'}</small></span></summary>
        <form class="form-panel" id="eventForm">
          <input type="hidden" name="id" value="${html(active?.id || '')}" />
          <div class="form-grid">
            ${adminInput('Event number', 'number', active?.number)}
            ${adminInput('Theme', 'theme', active?.theme)}
            ${adminInput('Date (leave blank to announce later)', 'date', active?.date, 'date', false)}
            ${adminInput('Time', 'time', active?.time)}
            ${adminInput('Location', 'location', active?.location)}
            ${adminInput('Speaker', 'speaker', active?.speaker, 'text', false)}
            <label class="field"><span>Community group link</span><input name="communityGroupLink" type="url" pattern="https?://.*" value="${html(active?.communityGroupLink || '')}" placeholder="https://chat.whatsapp.com/..." aria-describedby="communityGroupHelp" /><small class="muted" id="communityGroupHelp">The group for this month's Suhbah. Registration opens this invite so attendees can join on WhatsApp.</small></label>
            <label class="field"><span>Upload image</span><input name="imageFile" type="file" accept="image/*" /></label>
            <label class="field"><span>Upload full speech PDF</span><input name="speechPdfFile" type="file" accept="application/pdf,.pdf" /></label>
            ${adminInput('Full speech PDF link', 'speechLink', active?.speechLink, 'text', false)}
            ${adminSelect('Status', 'status', active?.status || 'upcoming', ['upcoming', 'past'])}
            ${adminSelect('Registration status', 'registrationStatus', active?.registrationStatus || 'Open', ['Open', 'Waitlist', 'Closed'])}
            <label class="field"><span>Description</span><textarea name="description" required>${html(active?.description || '')}</textarea></label>
            <label class="field"><span>Recap summary</span><textarea name="recap" rows="5" aria-describedby="recapHelp">${html(active?.recap || '')}</textarea><small class="muted" id="recapHelp">Shown in View Recap for past gatherings. Put each point on a new line to show a numbered list. Leave blank to use the event description.</small></label>
            <div class="admin-form-actions"><button class="button primary" type="submit">${active ? 'Save changes' : 'Create event'}</button>${active ? '<button class="button secondary" type="button" id="cancelEventEdit">Cancel editing</button>' : ''}</div>
          </div>
        </form>
        </details>
        <div class="admin-cards admin-event-library" role="region" aria-label="Event library">
          <div class="admin-list-heading"><div><span class="admin-overline">YOUR GATHERINGS</span><h2>Event library</h2></div><span class="admin-count">${db.events.length} events</span></div>
          ${events.map((event, index) => `
            <article class="admin-card admin-event-card ${index === 0 ? 'is-latest' : ''}" data-event-id="${html(event.id)}">
              <div class="admin-event-top"><span class="event-kicker">${html(event.number)}</span><span class="admin-status ${event.status === 'upcoming' ? 'is-upcoming' : ''}">${html(event.status)}</span></div>
              ${index === 0 ? '<span class="admin-latest-label">Latest Suhbah</span>' : ''}
              <h3>${html(event.theme)}</h3>
              <p class="admin-event-details">${html(event.date ? shortDate(`${event.date}T00:00:00`) : 'Date to be confirmed')}${event.time ? ` &middot; ${html(event.time)}` : ''}<br>${html(event.location || 'Location to be confirmed')}</p>
              <div class="admin-event-registration"><span>Registration <strong>${html(event.registrationStatus)}</strong></span><span>${db.registrations.filter((reg) => reg.eventId === event.id).length} registered</span></div>
              ${event.status === 'upcoming' ? `<div class="row-actions"><button class="small-button ${registrationIsOpen(event) ? 'registration-disable' : 'registration-enable'}" data-toggle-registration="${html(event.id)}" type="button" aria-label="${registrationIsOpen(event) ? 'Disable' : 'Enable'} registrations for ${html(event.number)}">${registrationIsOpen(event) ? 'Disable registrations' : 'Enable registrations'}</button></div>` : ''}
              <div class="row-actions"><button class="small-button" data-edit-event="${html(event.id)}" type="button">Edit event</button><a class="small-button" href="${registrationUrl(event)}" target="_blank" rel="noreferrer">Registration page</a><button class="small-button admin-delete" data-delete-event="${html(event.id)}" type="button" aria-label="Delete ${html(event.number)}">Delete</button></div>
            </article>
          `).join('') || '<div class="admin-empty"><h3>Your first gathering starts here</h3><p>Create an event using the form. It will appear here, ready to manage.</p></div>'}
        </div>
      </div>
    `;
  }

  function registrationsAdmin() {
    const registrations = filteredRegistrations();
    const selectedEvent = db.events.find((event) => event.id === registrationEventId);
    const eventRegistrations = registrationsForSelectedEvent();
    const canDeleteAll = registrationEventId && eventRegistrations.length && (!selectedEvent || selectedEvent.status === 'past');
    const eventIds = [...new Set([...db.events.map((event) => event.id), ...db.registrations.map((reg) => reg.eventId)])];
    return `
      <div class="table-panel admin-card">
        <div class="admin-top"><div><h2>Registrations</h2><p class="muted" role="status">Showing ${registrations.length} of ${eventRegistrations.length} registrations${registrationEventId ? ' for this Suhbah' : ' across all Suhbahs'}.</p></div><div class="registration-actions"><button class="button secondary" id="exportCsv" type="button">Export CSV (Excel)</button><button class="button secondary admin-delete" id="deleteEventRegistrations" type="button" ${canDeleteAll ? '' : 'disabled'}>Delete all registrations</button></div></div>
        <form id="registrationFilters" class="registration-filters" aria-label="Filter registrations">
        <label class="field registration-filter"><span>Filter by Suhbah</span><select id="registrationEventFilter"><option value="">All Suhbahs</option>${eventIds.map((id) => {
          const event = db.events.find((item) => item.id === id);
          const reg = db.registrations.find((item) => item.eventId === id);
          const count = db.registrations.filter((item) => item.eventId === id).length;
          return `<option value="${html(id)}" ${registrationEventId === id ? 'selected' : ''}>${html(event ? `${event.number}: ${event.theme}` : `${registrationEventLabel(reg)} (archived)`)} (${count})</option>`;
        }).join('')}</select></label>
        ${registrationFilterFields.map(([key, label]) => {
          const values = ['Yes', 'No'];
          return `<label class="field"><span>${label}</span><select name="${key}"><option value="">All</option>${values.map((value) => `<option value="${html(value)}" ${registrationFilters[key] === value ? 'selected' : ''}>${html(value)}</option>`).join('')}</select></label>`;
        }).join('')}
        <div class="registration-actions"><button class="small-button" type="button" id="clearRegistrationFilters">Clear filters</button></div>
        </form>
        <p class="muted">To delete a completed Suhbah’s registrations, select it above and export a copy first. The Suhbah must be marked as past.</p>
        <p class="admin-table-hint" id="registrationScrollHint">Scroll sideways to see all registration details and actions.</p>
        <div class="table-wrap" role="region" aria-label="Registration details" aria-describedby="registrationScrollHint" tabindex="0">
          <table>
            <thead><tr><th>S.No</th><th>Name</th><th>Email</th><th>Phone</th><th>Age</th><th>Gender</th><th>Profile</th><th>Attended before</th><th>Quran received</th><th>Suhbah</th><th>Registration date</th><th>Actions</th></tr></thead>
            <tbody>
              ${registrations.map((reg, index) => `<tr><td>${index + 1}</td><td>${html(reg.name)}</td><td>${html(reg.email)}</td><td>${html(reg.phone)}</td><td>${html(reg.age)}</td><td>${html(reg.gender || '')}</td><td>${html(reg.profile || '')}</td><td>${html(reg.attendedBefore || '')}</td><td>${html(reg.receivedQuran || '')}</td><td>${html(registrationEventLabel(reg))}</td><td>${html(shortDate(reg.createdAt))}</td><td><button class="small-button admin-delete" type="button" data-delete-registration="${html(reg.id)}" aria-label="Delete registration for ${html(reg.name)}">Delete</button></td></tr>`).join('') || '<tr><td colspan="12">No registrations for this selection.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function filteredRegistrations() {
    return registrationsForSelectedEvent().filter((reg) =>
      registrationFilterFields.every(([key]) => !registrationFilters[key] || registrationFilterValue(reg, key) === registrationFilters[key]));
  }

  function registrationFilterValue(reg, key) {
    return reg[key] || 'Not provided';
  }

  function registrationsForSelectedEvent() {
    return db.registrations.filter((reg) => !registrationEventId || reg.eventId === registrationEventId);
  }

  function registrationEventLabel(reg) {
    const event = db.events.find((item) => item.id === reg.eventId);
    return event ? `${event.number}: ${event.theme}` : [reg.eventNumber, reg.eventTheme].filter(Boolean).join(': ') || `Suhbah (${reg.eventId})`;
  }

  function testimonialsAdmin() {
    const active = editing.testimonials ? db.testimonials.find((item) => item.id === editing.testimonials) : null;
    return `
      <div class="admin-grid">
        <form class="form-panel" id="testimonialForm">
          <h2>${active ? 'Edit testimonial' : 'Add testimonial'}</h2>
          <input type="hidden" name="id" value="${html(active?.id || '')}" />
          <div class="form-grid">
            ${adminInput('Name', 'name', active?.name)}
            <label class="field"><span>Quote</span><textarea name="quote" required>${html(active?.quote || '')}</textarea></label>
            <button class="button primary" type="submit">${active ? 'Save testimonial' : 'Add testimonial'}</button>
          </div>
        </form>
        <div class="admin-cards">
          ${db.testimonials.map((item) => `<article class="admin-card"><p>"${html(item.quote)}"</p><strong>${html(item.name)}</strong><div class="row-actions" style="margin-top: 12px;"><button class="small-button" data-edit-testimonial="${html(item.id)}" type="button">Edit</button><button class="small-button" data-delete-testimonial="${html(item.id)}" type="button">Delete</button></div></article>`).join('')}
        </div>
      </div>
    `;
  }

  function supportAdmin() {
    const projects = db.supportProjects || [];
    const active = projects.find((project) => project.id === editing.support);
    const donation = db.orphanageDonation || {};
    return `<form class="form-panel orphanage-donation-admin" id="orphanageDonationForm"><h2>Orphanage donation QR code</h2><p class="muted">Upload your payment QR code to show a donation area below the orphanage panel.</p><div class="form-grid">
      <label class="field"><span>Upload QR code (PNG, JPEG or WebP, up to 2 MB)</span><input type="file" name="qrFile" accept="image/png,image/jpeg,image/webp" /></label>
      ${adminInput('Payment recipient name', 'recipient', donation.recipient, 'text', false)}
      <label class="field"><span>What donations support (optional)</span><textarea name="note" maxlength="1000">${html(donation.note || '')}</textarea></label>
      <div class="orphanage-qr-preview" id="orphanageQrPreview">${donation.qrImage ? `<img src="${html(donation.qrImage)}" alt="Current donation QR code" width="180" height="180" />` : ''}</div>
      ${donation.qrImage ? '<label class="orphanage-remove-qr"><input type="checkbox" name="removeQr" /> Remove the QR code and hide the donation area</label>' : ''}
      <p id="orphanageDonationStatus" role="status" aria-live="polite"></p><button class="button primary" type="submit">Save donation details</button>
      </div></form><div class="admin-grid"><form class="form-panel" id="supportForm"><h2>${active ? 'Edit support project' : 'Add a support project'}</h2><p class="muted">Share community projects and the help they need. Drafts stay private; completed projects remain visible without appeal buttons.</p><input type="hidden" name="id" value="${html(active?.id || '')}" /><div class="form-grid">
      ${adminInput('Project title', 'title', active?.title)}${adminInput('Organisation / orphanage', 'organisation', active?.organisation, 'text', false)}${adminInput('Location', 'location', active?.location, 'text', false)}
      <label class="field"><span>About the project</span><textarea name="description" required>${html(active?.description || '')}</textarea></label>
      <label class="field"><span>Funding needs (optional)</span><textarea name="fundingNeed" placeholder="What funds will cover, amount needed, and who to contact">${html(active?.fundingNeed || '')}</textarea></label>
      ${adminInput('Donation / funding contact link (optional)', 'donationUrl', active?.donationUrl, 'url', false)}
      <label class="field"><span>Volunteer needs (optional)</span><textarea name="volunteerNeed" placeholder="Roles, timings, location, and any requirements">${html(active?.volunteerNeed || '')}</textarea></label>
      <p class="muted">Volunteer buttons open the volunteer WhatsApp group configured in Social Links.</p>
      <p class="muted">Without a funding link, the funding button opens an email to the Suhbah team with the project name.</p>
      ${adminSelect('Status', 'status', active?.status || 'Draft', ['Draft', 'Open', 'Completed'])}
      <p id="supportFormStatus" role="status" aria-live="polite"></p><button class="button primary" type="submit">Save project</button>${active ? '<button class="button secondary" type="button" id="cancelSupportEdit">Cancel editing</button>' : ''}
      </div></form><div class="admin-cards">${projects.length ? projects.map((project) => `<article class="admin-card"><span class="support-badge">${html(project.status)}</span><h3>${html(project.title)}</h3><p>${html(project.description)}</p><div class="row-actions"><button class="small-button" data-edit-support="${html(project.id)}" type="button">Edit</button><button class="small-button" data-delete-support="${html(project.id)}" type="button">Delete</button></div></article>`).join('') : '<p class="muted">No support projects yet. Add your first initiative here.</p>'}</div></div>`;
  }

  function statsAdmin() {
    return `<form class="form-panel" id="statsForm"><h2>Community Statistics</h2><div class="form-grid">${adminInput('Number of members', 'members', db.communityStats.members)}${adminInput('Number of gatherings', 'gatherings', db.communityStats.gatherings)}${adminInput('Community count', 'community', db.communityStats.community)}${adminInput('Other statistic label', 'other', db.communityStats.other)}<button class="button primary" type="submit">Save statistics</button></div></form>`;
  }

  function socialAdmin() {
    return `<form class="form-panel" id="socialForm"><h2>Social Links</h2><p class="muted">Keep your community connected on Instagram and WhatsApp.</p><div class="form-grid">${adminInput('Instagram', 'instagram', db.socialLinks.instagram, 'url')}${adminInput('WhatsApp', 'whatsapp', db.socialLinks.whatsapp, 'url')}${adminInput('Volunteer WhatsApp group', 'volunteerWhatsapp', db.socialLinks.volunteerWhatsapp || volunteerWhatsapp, 'url', false)}<button class="button primary" type="submit">Save social links</button></div></form>`;
  }

  function adminInput(label, name, value = '', type = 'text', required = true) {
    return `<label class="field"><span>${html(label)}</span><input name="${html(name)}" type="${html(type)}" value="${html(value)}" ${required ? 'required' : ''} /></label>`;
  }

  function adminSelect(label, name, value, options) {
    return `<label class="field"><span>${html(label)}</span><select name="${html(name)}" required>${options.map((option) => `<option ${option === value ? 'selected' : ''}>${html(option)}</option>`).join('')}</select></label>`;
  }

  let navigationController;

  function bindCommon() {
    navigationController?.abort();
    navigationController = new AbortController();
    const volunteer = document.getElementById('volunteerDialog');
    document.querySelectorAll('[data-volunteer]').forEach((button) => {
      button.addEventListener('click', () => {
        volunteer.showModal();
        volunteer.scrollTop = 0;
        document.body.classList.add('modal-open');
      });
    });
    volunteer?.querySelector('[data-copy-volunteer]').addEventListener('click', async () => {
      const status = volunteer.querySelector('[data-volunteer-status]');
      try {
        await navigator.clipboard.writeText(volunteerMessage);
        if (volunteer.open) status.textContent = 'Copied. Join the group, paste the message, and tap Send.';
      } catch {
        if (volunteer.open) status.textContent = 'Select and copy the introduction above, then paste it into the group chat.';
      }
    });
    volunteer?.querySelector('[data-close-volunteer]').addEventListener('click', () => volunteer.close());
    volunteer?.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      volunteer.querySelector('[data-volunteer-status]').textContent = '';
    });
    volunteer?.addEventListener('click', (event) => {
      if (event.target !== volunteer) return;
      const bounds = volunteer.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) volunteer.close();
    });
    const donationDialog = document.getElementById('donationDialog');
    donationDialog?.querySelectorAll('[data-donation-qr]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        donationDialog.querySelector('#donationQr').scrollIntoView({ block: 'center' });
      });
    });
    document.querySelectorAll('[data-donate]').forEach((button) => {
      button.addEventListener('click', () => {
        donationDialog.showModal();
        document.body.classList.add('modal-open');
      });
    });
    donationDialog?.querySelector('[data-copy-donation-note]').addEventListener('click', async () => {
      const status = donationDialog.querySelector('[data-donation-note-status]');
      try {
        await navigator.clipboard.writeText('MOMoney');
        status.textContent = 'Copied MOMoney. Paste it into the payment note in your UPI app.';
      } catch {
        status.textContent = 'Enter MOMoney in the payment note in your UPI app.';
      }
    });
    donationDialog?.querySelector('[data-close-donation]').addEventListener('click', () => donationDialog.close());
    donationDialog?.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      donationDialog.querySelector('[data-donation-note-status]').textContent = '';
    });
    donationDialog?.addEventListener('click', (event) => {
      if (event.target !== donationDialog) return;
      const bounds = donationDialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) donationDialog.close();
    });
    const resources = document.querySelector('.nav-resources');
    document.addEventListener('click', (event) => {
      if (resources && !resources.contains(event.target)) resources.open = false;
    }, { signal: navigationController.signal });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (resources?.open) {
        resources.open = false;
        resources.querySelector('summary').focus();
      } else if (document.querySelector('.nav-links.open')) {
        document.querySelector('.menu-button')?.click();
        document.querySelector('.menu-button')?.focus();
      }
    }, { signal: navigationController.signal });
    document.querySelectorAll('[data-route]').forEach((link) => {
      link.addEventListener('click', (event) => {
        const href = link.getAttribute('href');
        if (!href) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (href === '#register') {
          event.preventDefault();
          if (window.location.hash !== href) window.history.pushState({}, '', href);
          scrollToRegistration();
          return;
        }
        if (href.startsWith('#')) return;
        event.preventDefault();
        route(href);
      });
    });

    const menu = document.querySelector('.menu-button');
    const links = document.querySelector('.nav-links');
    if (menu && links) {
      menu.addEventListener('click', () => {
        const open = links.classList.toggle('open');
        document.body.classList.toggle('menu-open', open);
        menu.setAttribute('aria-expanded', String(open));
      });
      links.querySelectorAll('a').forEach((link) =>
        link.addEventListener('click', () => {
          links.classList.remove('open');
          document.body.classList.remove('menu-open');
          menu.setAttribute('aria-expanded', 'false');
          if (resources) resources.open = false;
        }),
      );
    }
  }

  function bindConversationSparkles() {
    const section = document.getElementById('why');
    const layer = section?.querySelector('.conversation-sparkles');
    if (!layer) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lastSparkle = 0;
    section.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
      const now = performance.now();
      if (now - lastSparkle < 24) return;
      lastSparkle = now;
      const bounds = section.getBoundingClientRect();
      for (let index = 0; index < 5; index += 1) {
        if (layer.childElementCount >= 140) break;
        const sparkle = document.createElement('span');
        const size = index ? 4 + Math.random() * 4 : 12 + Math.random() * 9;
        sparkle.className = index ? 'conversation-sparkle is-dust' : 'conversation-sparkle';
        sparkle.style.left = `${event.clientX - bounds.left + (Math.random() - .5) * 38}px`;
        sparkle.style.top = `${event.clientY - bounds.top + (Math.random() - .5) * 38}px`;
        sparkle.style.width = `${size}px`;
        sparkle.style.height = `${size}px`;
        sparkle.style.color = Math.random() > .5 ? '#ffe7b5' : '#effbff';
        layer.appendChild(sparkle);
        const driftX = (Math.random() - .5) * 70;
        const driftY = -28 - Math.random() * 48;
        const animation = sparkle.animate([
          { opacity: 0, transform: 'translate(-50%, -50%) scale(.25) rotate(0deg)', offset: 0 },
          { opacity: 1, transform: 'translate(-50%, -50%) scale(1) rotate(20deg)', offset: .2 },
          { opacity: 0, transform: `translate(calc(-50% + ${driftX}px), calc(-50% + ${driftY}px)) scale(.1) rotate(80deg)`, offset: 1 },
        ], { duration: 550 + Math.random() * 300, easing: 'ease-out' });
        animation.onfinish = () => sparkle.remove();
      }
    }, { passive: true });
  }

  function openVerseShare(button) {
    document.getElementById('verseShareDialog')?.remove();
    const card = button.closest('.weekly-verse').querySelector('.weekly-verse-reading');
    const verseUrl = card.dataset.verseUrl;
    const [, surah, ayah] = new URL(verseUrl).pathname.split('/');
    const arabic = card.querySelector('.weekly-verse-arabic').textContent;
    const translation = card.querySelector('.weekly-verse-translation').textContent;
    const reference = card.querySelector('.weekly-verse-reference').textContent;
    const credit = 'Translation: Dr. Mustafa Khattab, The Clear Quran';
    const icons = {
      facebook: '<path fill="currentColor" stroke="none" d="M14 22v-9h3l.5-4H14V7c0-1 .3-2 2-2h2V1.5A25 25 0 0 0 15 1c-3 0-5 2-5 5v3H7v4h3v9z"/>',
      x: '<path d="m4 3 16 18M20 3 4 21M4 3h5l11 18h-5z"/>',
      whatsapp: '<path d="M21 11.5a9 9 0 0 1-13.4 7.8L3 21l1.5-4.7A9 9 0 1 1 21 11.5Z"/><path d="M8 7c-2 3 3 8 6 8l2-2-3-2-1 1-2-2 1-1-2-3Z"/>',
      image: '<rect x="3" y="3" width="18" height="18" rx="1"/><circle cx="8" cy="8" r="1"/><path d="m3 18 6-6 4 4 3-3 5 5"/>',
    };
    const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${icons[name]}</svg>`;
    const dialog = document.createElement('dialog');
    dialog.id = 'verseShareDialog';
    dialog.className = 'verse-share-dialog';
    dialog.setAttribute('aria-labelledby', 'verseShareTitle');
    dialog.innerHTML = `
      <button class="verse-share-close" type="button" aria-label="Close sharing dialog">&times;</button>
      <h2 id="verseShareTitle">Share the Quran!</h2>
      <p class="verse-share-hadith">The Prophet ﷺ said:<br><strong>‘Convey from me, even if it is one verse.’</strong><br><span>(Bukhari 3461)</span></p>
      <p class="verse-share-label">Link opens</p>
      <div class="verse-share-tabs" role="group" aria-label="Link opens">
        <button type="button" data-verse-mode="verse" aria-pressed="true">Verse only</button>
        <button type="button" data-verse-mode="surah" aria-pressed="false">Verse in surah</button>
      </div>
      <div class="verse-share-link"><input id="verseShareLink" aria-label="Verse link" readonly><button type="button" data-share-action="link">Copy Link</button></div>
      <div class="verse-share-options">
        <a data-share-social="facebook" target="_blank" rel="noopener noreferrer">${icon('facebook')}<span>Facebook</span></a>
        <a data-share-social="x" target="_blank" rel="noopener noreferrer">${icon('x')}<span>X</span></a>
        <a data-share-social="whatsapp" target="_blank" rel="noopener noreferrer">${icon('whatsapp')}<span>WhatsApp</span></a>
        <button type="button" data-share-action="image">${icon('image')}<span>Copy/Download</span></button>
      </div>
      <section class="verse-share-media" aria-label="Verse image" hidden>
        <h3>Your verse image</h3>
        <canvas aria-label="Verse image with Arabic, translation and reference" role="img"></canvas>
        <div class="verse-share-media-actions"><button type="button" data-share-action="copy-image">Copy Image</button><button type="button" data-share-action="download">Download PNG</button></div>
      </section>
      <p class="verse-share-status" role="status" aria-live="polite"></p>
      <textarea class="verse-share-manual" aria-label="Content to copy" readonly hidden></textarea>`;
    document.body.append(dialog);
    const status = dialog.querySelector('.verse-share-status');
    const manual = dialog.querySelector('.verse-share-manual');
    const media = dialog.querySelector('.verse-share-media');
    const canvas = dialog.querySelector('canvas');
    const selectedUrl = () => dialog.querySelector('#verseShareLink').value;
    const limit = async (operation, milliseconds = 2000) => {
      let timer;
      try {
        return await Promise.race([operation, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Request timed out')), milliseconds);
        })]);
      } finally { clearTimeout(timer); }
    };
    const copy = async (value, message) => {
      manual.hidden = true;
      status.textContent = 'Copying…';
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await limit(navigator.clipboard.writeText(value));
        status.textContent = message;
      } catch {
        manual.value = value;
        manual.hidden = false;
        manual.focus();
        manual.select();
        status.textContent = 'Select and copy the content below.';
      }
    };
    const paintImage = () => {
      const ctx = canvas.getContext('2d');
      canvas.width = 1080;
      const wrap = (value, font, width) => {
        ctx.font = font;
        const lines = [];
        let line = '';
        for (const word of value.split(/\s+/)) {
          const next = line ? `${line} ${word}` : word;
          if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
          else line = next;
        }
        if (line) lines.push(line);
        return lines;
      };
      const arabicFont = '48px "Uthmanic Hafs", serif';
      const translationFont = '30px Arial, sans-serif';
      const arabicLines = wrap(arabic, arabicFont, 900);
      const translationLines = wrap(translation, translationFont, 900);
      canvas.height = 390 + arabicLines.length * 90 + translationLines.length * 46;
      const background = ctx.createLinearGradient(0, 0, 1080, canvas.height);
      background.addColorStop(0, '#eff6ff'); background.addColorStop(1, '#fffdf5');
      ctx.fillStyle = background; ctx.fillRect(0, 0, 1080, canvas.height);
      ctx.strokeStyle = '#c9d8e2'; ctx.lineWidth = 2; ctx.strokeRect(34, 34, 1012, canvas.height - 68);
      ctx.fillStyle = '#082344'; ctx.textAlign = 'center'; ctx.direction = 'ltr';
      ctx.font = 'bold 28px Arial'; ctx.fillText('VERSE OF THE WEEK  |  SUHBAH', 540, 105);
      ctx.font = arabicFont; ctx.direction = 'rtl';
      let y = 205;
      for (const line of arabicLines) { ctx.fillText(line, 540, y); y += 90; }
      y += 20; ctx.font = translationFont; ctx.direction = 'ltr';
      for (const line of translationLines) { ctx.fillText(line, 540, y); y += 46; }
      ctx.font = 'bold 24px Arial'; ctx.fillText(reference, 540, y + 36);
      ctx.fillStyle = '#526879'; ctx.font = '19px Arial'; ctx.fillText(credit, 540, y + 76);
      ctx.fillText(selectedUrl(), 540, y + 112);
    };
    const updateLinks = (mode) => {
      const url = mode === 'surah' ? `https://quran.com/${surah}?startingVerse=${ayah}` : verseUrl;
      dialog.querySelector('#verseShareLink').value = url;
      dialog.querySelectorAll('[data-verse-mode]').forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.verseMode === mode)));
      const encoded = encodeURIComponent(url);
      dialog.querySelector('[data-share-social="facebook"]').href = `https://www.facebook.com/sharer/sharer.php?u=${encoded}`;
      dialog.querySelector('[data-share-social="x"]').href = `https://twitter.com/intent/tweet?url=${encoded}&text=${encodeURIComponent(reference)}`;
      dialog.querySelector('[data-share-social="whatsapp"]').href = `https://wa.me/?text=${encodeURIComponent(`${arabic}\n\n${translation}\n\n${reference}\n${credit}\n\n${url}`)}`;
      status.textContent = ''; manual.hidden = true;
      if (!media.hidden) paintImage();
    };
    const imageBlob = () => limit(new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image unavailable')), 'image/png')));
    let busy = false;
    dialog.addEventListener('click', async (event) => {
      if (event.target.closest('.verse-share-close')) { dialog.close(); return; }
      if (event.target === dialog) {
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
        return;
      }
      const tab = event.target.closest('[data-verse-mode]');
      if (tab && !busy) { updateLinks(tab.dataset.verseMode); return; }
      const actionButton = event.target.closest('[data-share-action]');
      if (!actionButton || busy) return;
      busy = true;
      actionButton.disabled = true;
      try {
        const action = actionButton.dataset.shareAction;
        if (action === 'link') await copy(selectedUrl(), 'Link copied. Ready to share.');
        if (action === 'image') {
          status.textContent = 'Preparing image…';
          try { await limit(document.fonts.load('48px "Uthmanic Hafs"')); } catch {}
          paintImage(); media.hidden = false;
          status.textContent = 'Your image is ready to copy or download.';
          media.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        if (action === 'download') {
          const url = URL.createObjectURL(await imageBlob());
          const link = document.createElement('a'); link.href = url; link.download = `suhbah-verse-${surah}-${ayah}.png`;
          document.body.append(link); link.click(); link.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          status.textContent = 'Image downloaded.';
        }
        if (action === 'copy-image') {
          if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error('Image copying unavailable');
          await limit(navigator.clipboard.write([new ClipboardItem({ 'image/png': imageBlob() })]));
          status.textContent = 'Image copied. Paste it into your message.';
        }
      } catch {
        status.textContent = 'Your browser could not copy or save the image. Use Download PNG, or save the preview image.';
      } finally { busy = false; actionButton.disabled = false; }
    });
    dialog.addEventListener('close', () => { dialog.remove(); button.focus({ preventScroll: true }); }, { once: true });
    updateLinks('verse');
    dialog.showModal();
  }

  function bindPublic() {
    const slider = document.getElementById('pastSuhbahsSlider');
    if (slider) {
      pastSliderController = new AbortController();
      const options = { signal: pastSliderController.signal };
      const previous = document.querySelector('[data-past-prev]');
      const next = document.querySelector('[data-past-next]');
      const cards = [...slider.querySelectorAll('.past-card')];
      const realCount = cards.filter(card => !card.hasAttribute('data-cover-clone')).length;
      const looping = realCount > 1;
      const firstIndex = looping ? realCount : 0;
      const lastIndex = firstIndex + realCount - 1;
      let activeIndex = firstIndex + Math.floor((realCount - 1) / 2);
      let pointerWasSide = false;
      let pointerIsDown = false;
      const targetFor = (index) => cards[index].offsetLeft + cards[index].offsetWidth / 2 - slider.clientWidth / 2;
      const update = () => {
        if (!cards.length) return;
        activeIndex = cards.reduce((best, card, index) => Math.abs(targetFor(index) - slider.scrollLeft) < Math.abs(targetFor(best) - slider.scrollLeft) ? index : best, 0);
        // Identical covers on each side keep swipes continuous. Recenter on the
        // matching real cover only once snapping has finished, without animation.
        if (looping && (activeIndex < firstIndex || activeIndex > lastIndex) && Math.abs(targetFor(activeIndex) - slider.scrollLeft) < 1) {
          const matchingIndex = firstIndex + activeIndex % realCount;
          slider.scrollTo({ left: targetFor(matchingIndex), behavior: 'instant' });
          activeIndex = matchingIndex;
        }
        cards.forEach((card, index) => {
          const distance = Math.max(-2, Math.min(2, (targetFor(index) - slider.scrollLeft) / card.offsetWidth));
          card.style.setProperty('--cover-shift', `${distance * -60}px`);
          card.style.setProperty('--cover-angle', `${distance * -28}deg`);
          card.style.setProperty('--cover-scale', String(1 - Math.min(Math.abs(distance), 2) * .2));
          card.style.setProperty('--cover-opacity', String(1 - Math.min(Math.abs(distance), 2) * .18));
          card.style.zIndex = String(10 - Math.round(Math.abs(distance) * 3));
          card.classList.toggle('is-centered', index === activeIndex);
          card.setAttribute('aria-current', String(index === activeIndex));
        });
        previous.disabled = !looping;
        next.disabled = !looping;
      };
      const center = (index, instant = false) => {
        if (!cards.length) return;
        index = Math.max(0, Math.min(cards.length - 1, index));
        slider.scrollTo({ left: targetFor(index), behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        update();
      };
      const move = (direction) => {
        center(activeIndex + direction);
      };
      previous.addEventListener('click', () => move(-1), options);
      next.addEventListener('click', () => move(1), options);
      slider.addEventListener('scroll', update, { ...options, passive: true });
      window.addEventListener('resize', () => center(activeIndex, true), options);
      cards.forEach((card, index) => {
        card.addEventListener('focus', () => { if (!pointerIsDown) center(index); }, options);
      });
      slider.addEventListener('pointerdown', (event) => {
        pointerIsDown = true;
        const card = event.target.closest('.past-card');
        pointerWasSide = !!card && !card.classList.contains('is-centered');
      }, options);
      slider.addEventListener('pointercancel', () => { pointerWasSide = false; pointerIsDown = false; }, options);
      window.addEventListener('pointerup', () => { pointerIsDown = false; }, options);
      slider.addEventListener('click', (event) => {
        const card = event.target.closest('.past-card');
        const shouldCenter = pointerWasSide || (card && !card.classList.contains('is-centered'));
        pointerWasSide = false;
        pointerIsDown = false;
        if (card && shouldCenter) {
          event.stopPropagation();
          event.preventDefault();
          center(cards.indexOf(card));
        }
      }, { ...options, capture: true });
      slider.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Home') center(firstIndex);
        else if (event.key === 'End') center(lastIndex);
        else move(event.key === 'ArrowLeft' ? -1 : 1);
      }, options);
      center(activeIndex, true);
    }
    document.getElementById('shareWeeklyVerse')?.addEventListener('click', (event) => openVerseShare(event.currentTarget));

    bindBookmark();
    bindConversationSparkles();
    const quranSearch = document.getElementById('quranSearch');
    if (quranSearch) {
      const normalizeSearch = (value) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\u0600-\u06ff]/g, '');
      const cards = [...document.querySelectorAll('.quran-juz')];
      const buttons = [...document.querySelectorAll('.quran-juz-button')];
      let selectedJuz = 1;
      let matchingJuz = QuranLibrary.juz;
      let surahQuery = '';
      const selectJuz = (number) => {
        selectedJuz = number;
        cards.forEach((card, index) => {
          const selected = index + 1 === number;
          card.hidden = !selected;
          if (selected) {
            card.querySelectorAll('.quran-surahs li').forEach((row, rowIndex) => {
              row.hidden = !!surahQuery && !normalizeSearch(QuranLibrary.juz[index].surahs[rowIndex].name).includes(surahQuery);
            });
          }
        });
        buttons.forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.juz) === number)));
      };
      const filterQuran = () => {
        const query = normalizeSearch(quranSearch.value);
        const juzNumber = query.match(/^(?:chapter|juz|para)?0*(\d+)$/)?.[1];
        surahQuery = query && !juzNumber ? query : '';
        matchingJuz = QuranLibrary.juz.filter((juz, index) => !query || (juzNumber
          ? juz.number === Number(juzNumber)
          : normalizeSearch(cards[index].querySelector('[lang="ar"]').textContent).includes(query)
            || juz.surahs.some((surah) => normalizeSearch(surah.name).includes(query))));
        // Arabic Chapter names should display all the surahs in that Chapter.
        if (surahQuery && !matchingJuz.some((juz) => juz.surahs.some((surah) => normalizeSearch(surah.name).includes(surahQuery)))) surahQuery = '';
        buttons.forEach((button) => { button.hidden = !matchingJuz.some((juz) => juz.number === Number(button.dataset.juz)); });
        document.getElementById('quranResults').textContent = query ? `${matchingJuz.length} matching chapter${matchingJuz.length === 1 ? '' : 's'}` : 'Choose from 30 Chapters';
        document.getElementById('quranEmpty').hidden = matchingJuz.length > 0;
        document.getElementById('quranReadingPanel').hidden = matchingJuz.length === 0;
        if (matchingJuz.length) selectJuz(matchingJuz.some((juz) => juz.number === selectedJuz) ? selectedJuz : matchingJuz[0].number);
      };
      buttons.forEach((button) => button.addEventListener('click', () => selectJuz(Number(button.dataset.juz))));
      quranSearch.addEventListener('input', filterQuran);
      document.getElementById('quranClear').addEventListener('click', () => {
        quranSearch.value = '';
        filterQuran();
        quranSearch.focus();
      });
    }
    document.querySelectorAll('.past-card[data-recap-id]').forEach((card) => {
      card.addEventListener('click', () => openRecap(card.dataset.recapId));
      card.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openRecap(card.dataset.recapId);
      });
    });

    document.addEventListener('click', (event) => {
      if (event.target.classList.contains('recap-overlay') || event.target.closest('.recap-close')) {
        closeRecap();
      }
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeRecap();
    });

    const registrationFormElement = document.getElementById('registrationForm');
    registrationFormElement?.addEventListener('change', (event) => {
      if (event.target.name !== 'attendedBefore') return;
      const attended = registrationFormElement.elements.attendedBefore.value === 'Yes';
      const question = registrationFormElement.elements.receivedQuran;
      document.getElementById('receivedQuranField').hidden = !attended;
      question.required = attended;
      question.value = '';
    });

    registrationFormElement?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const data = formData(form);
      if (data.attendedBefore === 'No') data.receivedQuran = 'No';
      const button = form.querySelector('button[type="submit"]');
      const originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = 'Reserving...';
      try {
        const { registration } = await api('/api/registrations', { method: 'POST', body: JSON.stringify(data) });
        if (!form.isConnected) return;
        showRegistrationContribution(registration);
      } catch (error) {
        button.disabled = false;
        button.textContent = originalLabel;
        form.querySelector('.notice')?.remove();
        form.insertAdjacentHTML('afterbegin', `<div class="notice" role="alert">${html(error.message)}</div>`);
      }
    });
  }

  function bindAdmin() {
    let pendingQrImage = '';
    const donationForm = document.getElementById('orphanageDonationForm');
    donationForm?.querySelector('[name="qrFile"]').addEventListener('change', async (event) => {
      const file = event.target.files[0];
      const status = document.getElementById('orphanageDonationStatus');
      pendingQrImage = '';
      status.textContent = '';
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
        status.textContent = 'Choose a PNG, JPEG, or WebP image smaller than 2 MB.';
        event.target.value = '';
        return;
      }
      try {
        pendingQrImage = await fileToDataUrl(file);
        document.getElementById('orphanageQrPreview').innerHTML = `<img src="${html(pendingQrImage)}" alt="New donation QR preview" width="180" height="180" />`;
        const remove = donationForm.querySelector('[name="removeQr"]');
        if (remove) remove.checked = false;
      } catch { status.textContent = 'Could not read that image. Please choose it again.'; }
    });
    donationForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = donationForm.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const data = formData(donationForm);
        delete data.qrFile;
        data.removeQr = donationForm.querySelector('[name="removeQr"]')?.checked || false;
        if (donationForm.querySelector('[name="qrFile"]').files.length && !pendingQrImage) throw new Error('Wait for the QR preview before saving.');
        if (pendingQrImage) data.qrImage = pendingQrImage;
        await api('/api/admin/orphanage-donation', { method: 'PUT', body: JSON.stringify(data) });
        await render();
        document.getElementById('orphanageDonationStatus').textContent = 'Donation details saved.';
      } catch (error) { document.getElementById('orphanageDonationStatus').textContent = error.message; }
      finally { button.disabled = false; }
    });
    document.getElementById('cancelEventEdit')?.addEventListener('click', async () => {
      editing = {};
      await render();
    });
    document.getElementById('loginForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      try {
        await api('/api/login', { method: 'POST', body: JSON.stringify(formData(event.target)) });
        await render();
      } catch (error) {
        app.innerHTML = adminLogin(error.message === 'Invalid credentials' ? 'Invalid admin credentials.' : error.message || 'Sign in failed. Please try again.');
        bindCommon();
        bindAdmin();
      }
    });

    document.getElementById('logoutButton')?.addEventListener('click', async () => {
      await api('/api/logout', { method: 'POST', body: '{}' });
      await render();
    });

    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', async () => {
        adminTab = tab.dataset.tab;
        editing = {};
        await render();
      });
    });

    document.getElementById('eventForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      document.getElementById('eventFormError')?.remove();
      try {
        const data = formData(event.target);
        const file = event.target.imageFile.files[0];
        if (file) data.image = await fileToDataUrl(file);
        const speechPdfFile = event.target.speechPdfFile.files[0];
        if (speechPdfFile?.size > 3_000_000) throw new Error('Please choose a PDF smaller than 3 MB.');
        if (speechPdfFile) data.speechLink = await fileToDataUrl(speechPdfFile);
        delete data.imageFile;
        delete data.speechPdfFile;
        const body = JSON.stringify(data);
        if (new TextEncoder().encode(body).length > 4_200_000) throw new Error('Files are too large. Please use a smaller image or PDF.');
        await api('/api/admin/events', { method: data.id ? 'PUT' : 'POST', body });
        editing = {};
        await render();
      } catch (error) {
        const message = document.createElement('p');
        message.id = 'eventFormError';
        message.setAttribute('role', 'alert');
        message.textContent = error.message || 'Could not save the event. Please try again.';
        event.target.append(message);
      }
    });

    document.querySelectorAll('[data-edit-event]').forEach((button) => {
      button.addEventListener('click', async () => {
        editing = { events: button.dataset.editEvent };
        await render();
        document.getElementById('eventForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    document.querySelectorAll('[data-delete-event]').forEach((button) => {
      button.addEventListener('click', async () => {
        await api('/api/admin/events', { method: 'DELETE', body: JSON.stringify({ id: button.dataset.deleteEvent }) });
        await render();
      });
    });

    document.querySelectorAll('[data-toggle-registration]').forEach((button) => {
      button.addEventListener('click', async () => {
        const event = db.events.find((item) => item.id === button.dataset.toggleRegistration);
        if (!event || event.status !== 'upcoming') return;
        const card = button.closest('.admin-event-card');
        card.querySelector('[data-registration-error]')?.remove();
        const originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Saving…';
        try {
          await api('/api/admin/events', { method: 'PUT', body: JSON.stringify({
            id: event.id, registrationStatus: registrationIsOpen(event) ? 'Closed' : 'Open',
          }) });
          await render();
        } catch (error) {
          button.disabled = false;
          button.textContent = originalLabel;
          const message = document.createElement('p');
          message.dataset.registrationError = '';
          message.setAttribute('role', 'alert');
          message.textContent = error.message || 'Could not update registrations. Please try again.';
          card.append(message);
        }
      });
    });

    document.getElementById('testimonialForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = formData(event.target);
      await api('/api/admin/testimonials', { method: data.id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      editing = {};
      await render();
    });

    document.querySelectorAll('[data-edit-testimonial]').forEach((button) => {
      button.addEventListener('click', async () => {
        editing = { testimonials: button.dataset.editTestimonial };
        await render();
      });
    });

    document.querySelectorAll('[data-delete-testimonial]').forEach((button) => {
      button.addEventListener('click', async () => {
        await api('/api/admin/testimonials', {
          method: 'DELETE',
          body: JSON.stringify({ id: button.dataset.deleteTestimonial }),
        });
        await render();
      });
    });

    document.getElementById('supportForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const data = formData(form);
        await api('/api/admin/support', { method: data.id ? 'PUT' : 'POST', body: JSON.stringify(data) });
        editing = {};
        await render();
        document.getElementById('supportFormStatus').textContent = 'Project saved.';
      } catch (error) {
        form.querySelector('#supportFormStatus').textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById('cancelSupportEdit')?.addEventListener('click', async () => { editing = {}; await render(); });
    document.querySelectorAll('[data-edit-support]').forEach((button) => button.addEventListener('click', async () => {
      editing = { support: button.dataset.editSupport };
      await render();
      document.getElementById('supportForm')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    document.querySelectorAll('[data-delete-support]').forEach((button) => button.addEventListener('click', async () => {
      if (!window.confirm('Delete this support project?')) return;
      try {
        await api('/api/admin/support', { method: 'DELETE', body: JSON.stringify({ id: button.dataset.deleteSupport }) });
        editing = {};
        await render();
      } catch (error) { document.getElementById('supportFormStatus').textContent = error.message; }
    }));

    document.getElementById('statsForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      await api('/api/admin/statistics', { method: 'PUT', body: JSON.stringify(formData(event.target)) });
      await render();
    });

    document.getElementById('socialForm')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      await api('/api/admin/social', { method: 'PUT', body: JSON.stringify(formData(event.target)) });
      await render();
    });

    document.querySelectorAll('[data-delete-registration]').forEach((button) => {
      button.addEventListener('click', async () => {
        const registration = db.registrations.find((item) => item.id === button.dataset.deleteRegistration);
        if (!registration || !window.confirm(`Delete ${registration.name}'s registration for ${registrationEventLabel(registration)}? This cannot be undone.`)) return;
        button.disabled = true;
        const panel = button.closest('.table-panel');
        panel.querySelector('[data-delete-error]')?.remove();
        try {
          await api('/api/admin/registrations', { method: 'DELETE', body: JSON.stringify({ id: registration.id }) });
          await render();
        } catch (error) {
          button.disabled = false;
          const message = document.createElement('p');
          message.dataset.deleteError = '';
          message.setAttribute('role', 'alert');
          message.textContent = error.message || 'Could not delete registration. Please try again.';
          panel.prepend(message);
        }
      });
    });

    document.getElementById('exportCsv')?.addEventListener('click', () => exportCsv());
    document.getElementById('deleteEventRegistrations')?.addEventListener('click', showDeleteRegistrationsDialog);
    const filtersForm = document.getElementById('registrationFilters');
    const applyRegistrationFilters = async () => {
      registrationFilters = Object.fromEntries(new FormData(filtersForm));
      registrationEventId = document.getElementById('registrationEventFilter').value;
      await render();
    };
    filtersForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      applyRegistrationFilters();
    });
    filtersForm?.querySelectorAll('select').forEach((select) => select.addEventListener('change', applyRegistrationFilters));
    document.getElementById('clearRegistrationFilters')?.addEventListener('click', async () => {
      registrationFilters = {};
      registrationEventId = '';
      await render();
    });
  }

  function showDeleteRegistrationsDialog() {
    const registrations = registrationsForSelectedEvent();
    const eventId = registrationEventId;
    if (!eventId || !registrations.length) return;
    const label = registrationEventLabel(registrations[0]);
    const dialog = document.createElement('dialog');
    dialog.className = 'registration-delete-dialog';
    dialog.setAttribute('aria-labelledby', 'deleteRegistrationsTitle');
    dialog.setAttribute('aria-describedby', 'deleteRegistrationsWarning');
    dialog.innerHTML = `
      <h2 id="deleteRegistrationsTitle">Delete registrations?</h2>
      <p><strong>${html(label)}</strong> · ${registrations.length} registrations</p>
      <p id="deleteRegistrationsWarning">Export these registrations and save the file before deleting. The CSV opens in Excel. This permanently removes all registrations for this Suhbah from the database and cannot be undone.</p>
      <button class="button secondary" type="button" data-export-registrations>Export CSV (Excel)</button>
      <label class="registration-export-confirm"><input type="checkbox" data-export-confirmed> I have saved an export of these registrations.</label>
      <p role="alert" data-delete-status></p>
      <div class="registration-actions"><button class="button secondary" type="button" data-cancel-delete autofocus>Cancel</button><button class="button secondary admin-delete" type="button" data-confirm-delete disabled>Delete ${registrations.length} registrations permanently</button></div>`;
    document.body.append(dialog);
    const confirm = dialog.querySelector('[data-confirm-delete]');
    const checkbox = dialog.querySelector('[data-export-confirmed]');
    const cancel = dialog.querySelector('[data-cancel-delete]');
    let deleting = false;
    dialog.querySelector('[data-export-registrations]').addEventListener('click', () => exportCsv(registrations));
    checkbox.addEventListener('change', () => { confirm.disabled = !checkbox.checked; });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', (event) => { if (deleting) event.preventDefault(); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      document.getElementById('deleteEventRegistrations')?.focus();
    }, { once: true });
    confirm.addEventListener('click', async () => {
      if (deleting || !checkbox.checked) return;
      deleting = true;
      confirm.disabled = true;
      checkbox.disabled = true;
      cancel.disabled = true;
      const status = dialog.querySelector('[data-delete-status]');
      status.textContent = 'Deleting registrations…';
      try {
        await api('/api/admin/registrations', { method: 'DELETE', body: JSON.stringify({ eventId, exportConfirmed: true }) });
      } catch (error) {
        status.textContent = error.message || 'Could not delete registrations. Please try again.';
        deleting = false;
        confirm.disabled = false;
        checkbox.disabled = false;
        cancel.disabled = false;
        return;
      }
      dialog.close();
      await render();
    });
    dialog.showModal();
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function exportCsv(registrations = filteredRegistrations()) {
    const rows = [
      [
        'S.No',
        'Name',
        'Email',
        'Phone',
        'Age',
        'Gender',
        'Profile',
        'Attended before',
        'Quran received',
        'Event',
        'Registration date',
      ],
      ...registrations.map((reg, index) => {
        return [
          index + 1,
          reg.name,
          reg.email,
          reg.phone,
          reg.age,
          reg.gender || '',
          reg.profile || '',
          reg.attendedBefore || '',
          reg.receivedQuran || '',
          registrationEventLabel(reg),
          shortDate(reg.createdAt),
        ];
      }),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = registrationEventId ? `suhbah-${registrationEventId.replace(/[^a-z0-9_-]/gi, '-')}-registrations.csv` : 'suhbah-registrations.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function countdowns() {
    clearInterval(countdownTimer);
    const targets = document.querySelectorAll('[data-countdown]');
    if (!targets.length) return;
    const update = () => {
      targets.forEach((target) => {
        const distance = Math.max(0, new Date(target.dataset.countdown) - new Date());
        const values = [
          Math.floor(distance / 86400000),
          Math.floor((distance % 86400000) / 3600000),
          Math.floor((distance % 3600000) / 60000),
          Math.floor((distance % 60000) / 1000),
        ];
        target.querySelectorAll('.count-value').forEach((item, index) => {
          item.textContent = String(values[index]).padStart(2, '0');
        });
      });
    };
    update();
    countdownTimer = setInterval(update, 1000);
  }

  function reveal() {
    const items = document.querySelectorAll('.fade-in');
    if (!('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    items.forEach((item) => observer.observe(item));
  }

  async function render() {
    pastSliderController?.abort();
    stopRegistrationScroll();
    renderedPath = window.location.pathname;
    try {
      if (isAdmin()) {
        try {
          await loadAdmin();
          app.innerHTML = adminShell();
        } catch (error) {
          app.innerHTML = adminLogin();
        }
      } else {
        await loadPublic();
        app.innerHTML = publicShell();
      }
      bindCommon();
      bindPublic();
      bindAdmin();
      countdowns();
      reveal();
    } catch (error) {
      app.innerHTML = `<div class="login-wrap"><div class="login-card"><h2>Something went wrong</h2><p class="muted">${html(error.message)}</p></div></div>`;
    }
  }

  window.addEventListener('popstate', () => {
    stopRegistrationScroll();
    if (window.location.pathname !== renderedPath) render();
  });
  render().then(async () => {
    // The homepage is inserted after the browser tries to resolve the fragment.
    if (window.location.hash !== '#quran-translations') return;
    await document.fonts.ready;
    if (window.location.hash === '#quran-translations') {
      document.getElementById('quran-translations')?.scrollIntoView({ behavior: 'instant' });
    }
  });
})();
