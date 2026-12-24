(() => {
    const isExport = new URLSearchParams(window.location.search).get('export') === '1';
    if (isExport) document.body.classList.add('is-export');
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function smoothstep(t) { const c = clamp01(t); return c * c * (3 - 2 * c); }
    function lerp(a, b, t) { return a + (b - a) * t; }

    function trackProgress(el) {
        if (!el) return 0;
        const rect = el.getBoundingClientRect();
        const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
        return clamp01(-rect.top / scrollable);
    }

    function scrollToTrackProgress(el, frac) {
        if (!el) return;
        const top = el.getBoundingClientRect().top + window.scrollY;
        const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
        window.scrollTo({
            top: top + scrollable * frac,
            behavior: prefersReduced ? 'auto' : 'smooth'
        });
    }

    // =========================================================================
    // 1. PROCEDURAL BAYER / HALFTONE WAVE CANVASES
    // =========================================================================
    function initDitherCanvas(canvas, mode) {
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const bayer4 = [
            [0, 8, 2, 10],
            [12, 4, 14, 6],
            [3, 11, 1, 9],
            [15, 7, 13, 5]
        ];
        let w = 0, h = 0, t = 0;

        function resize() {
            const rect = canvas.getBoundingClientRect();
            w = Math.max(1, Math.floor(rect.width));
            h = Math.max(1, Math.floor(rect.height));
            canvas.width = w;
            canvas.height = h;
            draw();
        }

        function draw() {
            ctx.clearRect(0, 0, w, h);
            const cell = 6;
            const cols = Math.ceil(w / cell);
            const rows = Math.ceil(h / cell);
            for (let y = 0; y < rows; y++) {
                const ny = y / rows;
                for (let x = 0; x < cols; x++) {
                    const nx = x / cols;
                    let wave;
                    if (mode === 'hero') {
                        const ridge = 0.68 + 0.14 * Math.sin(nx * 5.2 + t * 0.6) + 0.08 * Math.cos(nx * 9.5 - t * 0.45);
                        wave = Math.max(0, 1 - Math.abs(ny - ridge) * 4.4) * (0.35 + 0.65 * nx);
                    } else {
                        const ridge = 0.62 + 0.12 * Math.sin(nx * 6.0 + t * 0.5);
                        wave = Math.max(0, 1 - Math.max(0, ridge - ny) * 2.8) * 0.62;
                    }
                    const threshold = (bayer4[y & 3][x & 3] + 0.5) / 16;
                    if (wave > threshold) {
                        let fill = 'rgba(220, 228, 236, 0.24)';
                        if (nx < 0.33 && wave > 0.55) fill = 'rgba(211, 44, 51, 0.34)';
                        else if (nx >= 0.33 && nx < 0.66 && wave > 0.55) fill = 'rgba(13, 121, 175, 0.34)';
                        else if (nx >= 0.66 && wave > 0.55) fill = 'rgba(0, 145, 77, 0.34)';
                        ctx.fillStyle = fill;
                        ctx.fillRect(x * cell, y * cell, 2.2, 2.2);
                    }
                }
            }
        }

        resize();
        window.addEventListener('resize', resize, { passive: true });
        if (!prefersReduced) {
            let raf;
            const tick = () => { t += 0.016; draw(); raf = requestAnimationFrame(tick); };
            const io = new IntersectionObserver((entries) => {
                if (entries[0].isIntersecting) {
                    if (!raf) raf = requestAnimationFrame(tick);
                } else if (raf) {
                    cancelAnimationFrame(raf);
                    raf = null;
                }
            });
            io.observe(canvas);
        }
    }

    initDitherCanvas(document.getElementById('heroDither'), 'hero');
    initDitherCanvas(document.getElementById('footerDither'), 'footer');

    // =========================================================================
    // 2. LIVE GRAPHIC VECTOR LINE MORPH: CARTOGRAPHY -> LOBBY 60° SQUARE
    // =========================================================================
    const morphTrack = document.getElementById('morph');
    const morphCanvas = document.getElementById('morphCanvas');
    const morphReticle = document.getElementById('morphReticle');
    const morphCarto = document.getElementById('morphCarto');
    const morphLobbyCore = document.getElementById('morphLobbyCore');
    const morphCartoImg = document.getElementById('morphCartoImg');
    const morphLobbyImg = document.getElementById('morphLobbyImg');
    const morphSvg = document.getElementById('morphSvg');
    const pathRed = document.getElementById('morphPathRed');
    const pathBlue = document.getElementById('morphPathBlue');
    const pathGreen = document.getElementById('morphPathGreen');
    const morphNodesG = document.getElementById('morphNodes');
    const morphCards = [...document.querySelectorAll('[data-morph-card]')];
    const morphBarFill = document.getElementById('morphBarFill');
    const morphStatus = document.getElementById('morphStatus');

    // Pixel-matched normalized vertices (0..1 of carto 2000x1415 -> 0..1 of lobby square 926x926)
    // Shared exact intersections:
    //  - Red/Blue (Maidan / Istorychnyy muzey): geo [0.352, 0.490] -> schem [0.365, 0.492]
    //  - Green/Blue (Derzhprom / Universytet):  geo [0.360, 0.422] -> schem [0.571, 0.384]
    //  - Red/Green (Sportyvna / Metrobudivnykiv): geo [0.433, 0.575] -> schem [0.568, 0.621]
    const linesGeo = {
        red: [
            [0.220, 0.540], [0.278, 0.504], [0.320, 0.486], [0.348, 0.485],
            [0.352, 0.490], [0.378, 0.556], [0.433, 0.575], [0.468, 0.585],
            [0.514, 0.605], [0.562, 0.638], [0.618, 0.669], [0.682, 0.706],
            [0.734, 0.742], [0.788, 0.783]
        ],
        blue: [
            [0.352, 0.490], [0.348, 0.452], [0.360, 0.422], [0.386, 0.415],
            [0.414, 0.437], [0.454, 0.443], [0.528, 0.443], [0.558, 0.438],
            [0.588, 0.402], [0.612, 0.362], [0.632, 0.320]
        ],
        green: [
            [0.286, 0.098], [0.294, 0.152], [0.308, 0.204], [0.329, 0.246],
            [0.335, 0.296], [0.342, 0.356], [0.360, 0.422], [0.376, 0.446],
            [0.402, 0.472], [0.436, 0.498], [0.441, 0.530], [0.433, 0.575]
        ]
    };

    const linesSchem = {
        red: [
            [0.120, 0.356], [0.185, 0.356], [0.258, 0.356], [0.295, 0.368],
            [0.355, 0.462], [0.392, 0.528], [0.435, 0.595], [0.498, 0.595],
            [0.556, 0.595], [0.676, 0.595], [0.725, 0.630], [0.785, 0.730],
            [0.804, 0.780], [0.720, 0.933]
        ],
        blue: [
            [0.355, 0.462], [0.385, 0.433], [0.415, 0.383], [0.450, 0.356],
            [0.505, 0.356], [0.568, 0.356], [0.675, 0.356], [0.729, 0.330],
            [0.783, 0.225], [0.804, 0.175], [0.752, 0.088]
        ],
        green: [
            [0.381, 0.032], [0.421, 0.100], [0.462, 0.170], [0.502, 0.240],
            [0.542, 0.310], [0.558, 0.338], [0.568, 0.356], [0.605, 0.420],
            [0.632, 0.480], [0.617, 0.515], [0.589, 0.560], [0.556, 0.595]
        ]
    };

    // Exact shared transfer intersection coordinates (geo -> schem)
    const hubCoords = [
        { geo: [0.360, 0.422], schem: [0.568, 0.356] }, // Green-Blue (Derzhprom / Universytet)
        { geo: [0.352, 0.490], schem: [0.355, 0.462] }, // Red-Blue (Maidan / Istorychnyy muzey)
        { geo: [0.433, 0.575], schem: [0.556, 0.595] }  // Red-Green (Sportyvna / Metrobudivnykiv)
    ];

    const hubCircles = hubCoords.map(() => {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('r', '7');
        c.setAttribute('fill', '#FFFFFF');
        c.setAttribute('stroke', '#101316');
        c.setAttribute('stroke-width', '3');
        if (morphNodesG) morphNodesG.appendChild(c);
        return c;
    });

    function getCartoBox(cw, ch) {
        if (!morphCartoImg || !morphCanvas) return { x: 0, y: 0, w: cw, h: ch };
        const r = morphCartoImg.getBoundingClientRect();
        const cr = morphCanvas.getBoundingClientRect();
        // object-fit: contain for 2000x1415 image inside r
        const imgAspect = 2000 / 1415;
        const boxAspect = r.width / Math.max(1, r.height);
        let rw, rh;
        if (boxAspect > imgAspect) {
            rh = r.height; rw = rh * imgAspect;
        } else {
            rw = r.width; rh = rw / imgAspect;
        }
        return {
            x: (r.left - cr.left) + (r.width - rw) / 2,
            y: (r.top - cr.top) + (r.height - rh) / 2,
            w: rw,
            h: rh
        };
    }

    function getLobbyCoreBox(cw, ch) {
        if (!morphLobbyImg) return { x: 0, y: 0, w: cw, h: ch };
        const r = morphLobbyImg.getBoundingClientRect();
        const cr = morphCanvas.getBoundingClientRect();
        // object-fit: contain inside square box r
        const side = Math.min(r.width, r.height);
        return {
            x: (r.left - cr.left) + (r.width - side) / 2,
            y: (r.top - cr.top) + (r.height - side) / 2,
            w: side,
            h: side
        };
    }

    function buildSmoothPath(pts) {
        if (pts.length < 2) return '';
        let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
        for (let i = 1; i < pts.length - 1; i++) {
            const xc = (pts[i][0] + pts[i + 1][0]) * 0.5;
            const yc = (pts[i][1] + pts[i + 1][1]) * 0.5;
            d += ` Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${xc.toFixed(1)} ${yc.toFixed(1)}`;
        }
        const last = pts[pts.length - 1];
        d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
        return d;
    }

    function updateMorph() {
        const p = trackProgress(morphTrack);
        const cr = morphCanvas ? morphCanvas.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
        const cw = Math.max(1, cr.width);
        const ch = Math.max(1, cr.height);
        if (morphSvg) morphSvg.setAttribute('viewBox', `0 0 ${cw} ${ch}`);

        // Phase A (0..0.14): crisp cartographic map
        // Phase B (0.14..0.78): cartographic map fades out -> live vector lines physically morph -> lobby square fades in
        // Phase C (0.78..1.0): crisp 60° lobby square locked in!
        const morphT = smoothstep((p - 0.14) / 0.62);
        const cartoOpacity = 1 - smoothstep((p - 0.10) / 0.24);
        const lobbyOpacity = smoothstep((p - 0.66) / 0.22);

        // Vector morph lines fade in smoothly as carto recedes and hand off seamlessly to lobby SVG
        const vecIn = smoothstep((p - 0.06) / 0.12);
        const vecOut = 1 - smoothstep((p - 0.78) / 0.16);
        const vecOpacity = vecIn * vecOut;

        if (morphCarto) morphCarto.style.opacity = String(cartoOpacity.toFixed(3));
        if (morphLobbyCore) morphLobbyCore.style.opacity = String(lobbyOpacity.toFixed(3));
        if (morphSvg) morphSvg.style.opacity = String(vecOpacity.toFixed(3));

        const cartoBox = getCartoBox(cw, ch);
        const lobbyBox = getLobbyCoreBox(cw, ch);

        // Lock the architectural center crosshair strictly to the exact 60° transfer triangle centroid!
        if (morphReticle) {
            const triCx = lobbyBox.x + ((0.568 + 0.355 + 0.556) / 3) * lobbyBox.w;
            const triCy = lobbyBox.y + ((0.356 + 0.462 + 0.595) / 3) * lobbyBox.h;
            morphReticle.style.setProperty('--cx', `${triCx.toFixed(1)}px`);
            morphReticle.style.setProperty('--cy', `${triCy.toFixed(1)}px`);
        }

        function interpLine(key) {
            const g = linesGeo[key];
            const s = linesSchem[key];
            return g.map((gp, i) => {
                const sp = s[i];
                const gx = cartoBox.x + gp[0] * cartoBox.w;
                const gy = cartoBox.y + gp[1] * cartoBox.h;
                const sx = lobbyBox.x + sp[0] * lobbyBox.w;
                const sy = lobbyBox.y + sp[1] * lobbyBox.h;
                return [lerp(gx, sx, morphT), lerp(gy, sy, morphT)];
            });
        }

        const ptsRed = interpLine('red');
        const ptsBlue = interpLine('blue');
        const ptsGreen = interpLine('green');
        const allPts = { red: ptsRed, blue: ptsBlue, green: ptsGreen };

        if (pathRed) pathRed.setAttribute('d', buildSmoothPath(ptsRed));
        if (pathBlue) pathBlue.setAttribute('d', buildSmoothPath(ptsBlue));
        if (pathGreen) pathGreen.setAttribute('d', buildSmoothPath(ptsGreen));

        hubCoords.forEach((h, idx) => {
            if (!hubCircles[idx]) return;
            const gx = cartoBox.x + h.geo[0] * cartoBox.w;
            const gy = cartoBox.y + h.geo[1] * cartoBox.h;
            const sx = lobbyBox.x + h.schem[0] * lobbyBox.w;
            const sy = lobbyBox.y + h.schem[1] * lobbyBox.h;
            hubCircles[idx].setAttribute('cx', lerp(gx, sx, morphT).toFixed(1));
            hubCircles[idx].setAttribute('cy', lerp(gy, sy, morphT).toFixed(1));
        });

        if (morphBarFill) morphBarFill.style.width = `${(morphT * 100).toFixed(1)}%`;
        if (morphStatus) {
            morphStatus.textContent = morphT < 0.25
                ? 'Реальне трасування · центр зміщено'
                : morphT < 0.85
                    ? 'Трансформація ліній у сітку 60°...'
                    : 'Сітка 60° · трикутник у центрі';
        }
        const activeCard = morphT < 0.48 ? 0 : 1;
        morphCards.forEach((c, i) => c.classList.toggle('is-active', i === activeCard));
    }

    // =========================================================================
    // 3. CABIN & TUNNEL GLASS: SEAMLESS LAYER CROSSFADE + BIGGER SHELTER BLUR
    // =========================================================================
    const carTrack = document.getElementById('car');
    const carSticky = document.getElementById('carSticky');
    const carVeil = document.getElementById('carVeil');
    const carCards = [...document.querySelectorAll('[data-car-card]')];
    const carBtns = [...document.querySelectorAll('[data-car-step]')];
    const carStatus = document.getElementById('carStatus');
    let currentCarStep = -1;

    function applyCarStep(step) {
        if (step === currentCarStep) return;
        currentCarStep = step;
        // New natural flow: 0 = Light Daylight -> 1 = Dark Window -> 2 = Direct Zoom into Shelter on Dark!
        if (carSticky) {
            carSticky.classList.toggle('is-day', step === 0);
            carSticky.classList.toggle('is-shelter', step === 2);
        }
        if (carVeil) {
            // Large crisp aperture covering ENTIRE Корисна інформація + контакти block!
            carVeil.style.setProperty('--spot-x', '56%');
            carVeil.style.setProperty('--spot-y', '52%');
            carVeil.style.setProperty('--spot-rx', '39vw');
            carVeil.style.setProperty('--spot-ry', '34vh');
            carVeil.classList.toggle('is-on', step === 2);
        }
        carCards.forEach((c, i) => c.classList.toggle('is-active', i === step));
        carBtns.forEach((b, i) => b.classList.toggle('is-active', i === step));
        const labels = ['Режим: денна салонна', 'Режим: віконна темна', 'Фокус: блок безпеки'];
        if (carStatus) carStatus.textContent = labels[step] || '';
    }
    carBtns.forEach(b => b.addEventListener('click', () => {
        const s = Number(b.dataset.carStep);
        scrollToTrackProgress(carTrack, [0.06, 0.50, 0.94][s]);
    }));

    // =========================================================================
    // 4. LOBBY MAP: 5 CHAPTERS (NO PERSPECTIVE) + PRECISION WIDE SPOTLIGHTS
    // =========================================================================
    const lobbyTrack = document.getElementById('lobby');
    const lobbyZoomPlane = document.getElementById('lobbyZoomPlane');
    const lobbyVeil = document.getElementById('lobbyVeil');
    const lobbyCards = [...document.querySelectorAll('[data-lobby-card]')];
    const lobbyBtns = [...document.querySelectorAll('[data-lobby-step]')];
    const lobbyStatus = document.getElementById('lobbyStatus');
    let currentLobbyStep = -1;

    const lobbyStates = [
        {
            // 0: Full Frame
            transform: 'scale(1) translate(0%, 0%)',
            veil: false,
            status: 'Повний масштаб · 100%'
        },
        {
            // 1: Parks, rivers & landmarks in the central urban layer
            transform: 'scale(2.05) translate(16%, 4%)',
            veil: true,
            spot: { x: '60%', y: '53%', rx: '35vw', ry: '36vh' },
            status: 'Парки, річки та пам’ятки Харкова · 205%'
        },
        {
            // 2: Station List (Icons + Names + Tram/Trolleybus — WIDE & DEAD-CENTER!)
            transform: 'scale(1.75) translate(-22%, 5%)',
            veil: true,
            spot: { x: '59%', y: '52%', rx: '31vw', ry: '45vh' },
            status: 'Список станцій: іконки та наземний транспорт · 175%'
        },
        {
            // 3: Lower panel (Legend + Contacts/Hours + QR Schedule — FULL WIDTH!)
            transform: 'scale(1.62) translate(0%, -31%)',
            veil: true,
            spot: { x: '54%', y: '62%', rx: '46vw', ry: '26vh' },
            status: 'Нижня панель: легенда, контакти та QR · 162%'
        }
    ];

    function applyLobbyStep(step) {
        if (step === currentLobbyStep) return;
        currentLobbyStep = step;
        const st = lobbyStates[step];
        if (!st) return;
        if (lobbyZoomPlane) lobbyZoomPlane.style.transform = st.transform;
        if (lobbyVeil) {
            if (st.spot) {
                lobbyVeil.style.setProperty('--spot-x', st.spot.x);
                lobbyVeil.style.setProperty('--spot-y', st.spot.y);
                lobbyVeil.style.setProperty('--spot-rx', st.spot.rx);
                lobbyVeil.style.setProperty('--spot-ry', st.spot.ry);
            }
            lobbyVeil.classList.toggle('is-on', st.veil);
        }
        lobbyCards.forEach((c, i) => c.classList.toggle('is-active', i === step));
        lobbyBtns.forEach((b, i) => b.classList.toggle('is-active', i === step));
        if (lobbyStatus) lobbyStatus.textContent = st.status;
    }
    lobbyBtns.forEach(b => b.addEventListener('click', () => {
        const s = Number(b.dataset.lobbyStep);
        scrollToTrackProgress(lobbyTrack, [0.05, 0.36, 0.66, 0.96][s]);
    }));

    // =========================================================================
    // 5. ABOVE-DOOR SLIDER (1 <-> 2 <-> 3) + INSTANT SNAPPY ZOOM INTO SKYLINE PANORAMA (NO BLUR!)
    // =========================================================================
    const doorsTrack = document.getElementById('doors');
    const doorsSticky = document.getElementById('doorsSticky');
    const doorsAura = document.getElementById('doorsAura');
    const doorsSliderTrack = document.getElementById('doorsSliderTrack');
    const ribbonZoomBox = document.getElementById('ribbonZoomBox');
    const ribbonPanTrack = document.getElementById('ribbonPanTrack');
    const doorCards = [...document.querySelectorAll('[data-door-card]')];
    const doorBtns = [...document.querySelectorAll('[data-door-step]')];
    const doorsStatus = document.getElementById('doorsStatus');
    const panoAlImg = document.getElementById('panoAlImg');
    const panoHzlImg = document.getElementById('panoHzlImg');
    let currentDoorStep = -1;

    const doorStates = [
        { aura: 'rgba(211, 44, 51, 0.24)', skyline: false, status: 'Лінія 1 · Холодногірсько-Заводська' },
        { aura: 'rgba(13, 121, 175, 0.26)', skyline: false, status: 'Лінія 2 · Салтівська' },
        { aura: 'rgba(0, 145, 77, 0.24)', skyline: false, status: 'Лінія 3 · Олексіївська' },
        { aura: 'rgba(130, 168, 190, 0.14)', skyline: true, status: 'Архітектурні силуети Харкова' }
    ];

    function applyDoorStep(step) {
        if (step === currentDoorStep) return;
        currentDoorStep = step;
        const st = doorStates[step];
        if (!st) return;
        doorCards.forEach((c, i) => c.classList.toggle('is-active', i === step));
        doorBtns.forEach((b, i) => b.classList.toggle('is-active', i === step));
        if (doorsAura) {
            doorsAura.style.background = `radial-gradient(ellipse 80% 55% at 50% 58%, ${st.aura}, transparent 72%)`;
        }
        if (doorsSticky) doorsSticky.classList.toggle('is-skyline', st.skyline);
        if (doorsStatus) doorsStatus.textContent = st.status;
    }

    function updateDoorsCinema(dp) {
        if (!doorsSliderTrack || !ribbonZoomBox || !ribbonPanTrack || !panoAlImg || !panoHzlImg) return;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const baseH = panoAlImg.offsetHeight || Math.min(224, Math.max(130, vw * 0.142));
        const alW = baseH * (1209.86 / 249.56);
        const hzlW = baseH * (1683 / 249.56);
        const alCenterOffset = Math.max(16, (vw - alW) * 0.5);

        // Steps:
        //  0.00..0.18 -> Slide 0 (ХЗЛ)
        //  0.18..0.34 -> Slide 1 (СЛ)
        //  0.34..0.48 -> Slide 2 (АЛ centered at scale 1)
        //  0.48..1.00 -> INSTANT snappy zoom (CSS 0.55s) + continuous horizontal pan АЛ -> ХЗЛ to Sportyvna!
        if (dp < 0.48) {
            const slideIdx = dp < 0.18 ? 0 : dp < 0.34 ? 1 : 2;
            doorsSliderTrack.style.transform = `translate3d(${-(slideIdx * vw)}px, 0, 0)`;
            ribbonZoomBox.style.transform = `translate3d(${alCenterOffset.toFixed(1)}px, 0, 0) scale(1)`;
            ribbonPanTrack.style.transform = 'translate3d(0, 0, 0)';
            applyDoorStep(slideIdx);
            return;
        }

        // Instant snappy CSS zoom on ribbonZoomBox + smooth scroll-linked pan on ribbonPanTrack!
        applyDoorStep(3);
        const panT = clamp01((dp - 0.50) / 0.50);
        const targetScale = Math.max(2.1, Math.min(3.0, (vh * 0.58) / Math.max(100, baseH)));

        doorsSliderTrack.style.transform = `translate3d(${-(2 * vw)}px, 0, 0)`;
        // Shift down slightly so zoomed skyline sits cleanly below the top header text!
        const zoomY = vh * 0.04;
        ribbonZoomBox.style.transform = `translate3d(0, ${zoomY.toFixed(1)}px, 0) scale(${targetScale.toFixed(4)})`;

        // Pan in unscaled local coordinates (since ribbonPanTrack is inside ribbonZoomBox!)
        const startLocalX = -(alW * 0.14);
        const endLocalX = -(alW + 16 + hzlW * 0.46 - (vw / targetScale) * 0.80);
        const panX = lerp(startLocalX, Math.min(startLocalX, endLocalX), panT);
        ribbonPanTrack.style.transform = `translate3d(${panX.toFixed(1)}px, 0, 0)`;

        if (doorsStatus) {
            doorsStatus.textContent = panT < 0.5
                ? 'Силуети: Саржин Яр · Держпром · Пам’ятник Закоханим'
                : 'Силуети: Вокзал · Собор · Будинок зі шпилем · Металіст';
        }
    }

    doorBtns.forEach(b => b.addEventListener('click', () => {
        const s = Number(b.dataset.doorStep);
        scrollToTrackProgress(doorsTrack, [0.05, 0.25, 0.40, 0.52][s]);
    }));

    // =========================================================================
    // 6. MASTER SCROLL LOOP
    // =========================================================================
    const scrollRail = document.getElementById('scrollRail');
    const heroMap = document.getElementById('heroMapLayer');
    const navAnchors = [...document.querySelectorAll('.nav-links a')];
    const trackedSections = navAnchors.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);

    function onScroll() {
        const doc = document.documentElement;
        const max = Math.max(1, doc.scrollHeight - window.innerHeight);
        const totalP = clamp01(window.scrollY / max);
        if (scrollRail) scrollRail.style.width = `${(totalP * 100).toFixed(2)}%`;

        if (heroMap && !prefersReduced && window.scrollY < window.innerHeight * 1.2) {
            heroMap.style.transform = `translate3d(0, ${(window.scrollY * 0.12).toFixed(1)}px, 0) scale(${(1 + window.scrollY * 0.00018).toFixed(4)})`;
        }

        let currentId = '';
        for (const sec of trackedSections) {
            if (sec.getBoundingClientRect().top <= window.innerHeight * 0.42) currentId = '#' + sec.id;
        }
        navAnchors.forEach(a => a.classList.toggle('is-current', a.getAttribute('href') === currentId));

        // 1. Graphic vector morph
        updateMorph();

        // 2. Car (3 steps)
        const cp = trackProgress(carTrack);
        applyCarStep(cp < 0.34 ? 0 : cp < 0.68 ? 1 : 2);

        // 3. Lobby (4 steps)
        const lp = trackProgress(lobbyTrack);
        applyLobbyStep(lp < 0.22 ? 0 : lp < 0.48 ? 1 : lp < 0.74 ? 2 : 3);

        // 4. Doors (horizontal 3-line slider + seamless zoom from Line 3 -> skyline panorama)
        const dp = trackProgress(doorsTrack);
        updateDoorsCinema(dp);

        // 5. Train Interior Photorealistic Carousel (Еж3 -> 81-7036 -> 81-718.2)
        const tp = trackProgress(trainCarousel);
        updateTrainCarousel(tp);
    }

    // =========================================================================
    // 7. SCROLL-DRIVEN 3-TRAIN INTERIOR CAROUSEL (Еж3 -> 81-7036 -> 81-718.2)
    // =========================================================================
    const trainCarousel = document.getElementById('trainCarousel');
    const trainCarouselTrack = document.getElementById('trainCarouselTrack');
    const trainLineDot = document.getElementById('trainLineDot');
    const trainModelLabel = document.getElementById('trainModelLabel');
    const trainStatus = document.getElementById('trainStatus');
    const trainBtns = [...document.querySelectorAll('[data-train-step]')];
    let currentTrainStep = -1;

    const trainMeta = [
        { color: '#D32C33', label: 'Холодногірсько-Заводська лінія · Вагон Еж3', status: 'ХЗЛ · Вагон Еж3' },
        { color: '#0D79AF', label: 'Салтівська лінія · Вагон 81-7036', status: 'Салтівська · Вагон 81-7036' },
        { color: '#00914D', label: 'Олексіївська лінія · Вагон 81-718.2', status: 'Олексіївська · Вагон 81-718.2' }
    ];

    function applyTrainMeta(idx) {
        if (idx === currentTrainStep) return;
        currentTrainStep = idx;
        const m = trainMeta[idx];
        if (!m) return;
        if (trainLineDot) trainLineDot.style.background = m.color;
        if (trainModelLabel) trainModelLabel.textContent = m.label;
        if (trainStatus) trainStatus.textContent = m.status;
        trainBtns.forEach((b, i) => b.classList.toggle('is-active', i === idx));
    }

    function updateTrainCarousel(tp) {
        if (!trainCarouselTrack) return;
        const vw = window.innerWidth;

        // Instant snappy discrete switch on minimal scroll:
        // 0.00..0.33 -> Slide 0 (Еж3)
        // 0.33..0.67 -> Slide 1 (81-7036)
        // 0.67..1.00 -> Slide 2 (81-718.2)
        const slideIdx = tp < 0.33 ? 0 : tp < 0.67 ? 1 : 2;
        trainCarouselTrack.style.transform = `translate3d(${-(slideIdx * vw)}px, 0, 0)`;
        applyTrainMeta(slideIdx);
    }

    trainBtns.forEach(b => b.addEventListener('click', () => {
        const s = Number(b.dataset.trainStep);
        scrollToTrackProgress(trainCarousel, [0.06, 0.50, 0.94][s]);
    }));

    // =========================================================================
    // 8. INTERACTIVE LOBBY WALL-FRAME CURSOR LOUPE (300% -> 500% WHEEL ZOOM)
    // =========================================================================
    const lobbyFrame = document.getElementById('lobbyFrame');
    const lobbyLoupeStage = document.getElementById('lobbyLoupeStage');
    const lobbyLoupeImg = document.getElementById('lobbyLoupeImg');
    const loupeHint = document.getElementById('loupeHint');

    if (lobbyFrame && lobbyLoupeStage && lobbyLoupeImg) {
        let isHover = false;
        let rafId = 0;
        let targetScale = 1.0;
        let curScale = 1.0;
        let targetX = 0.5;
        let targetY = 0.5;
        let curX = 0.5;
        let curY = 0.5;

        function setCursorTarget(clientX, clientY) {
            const rect = lobbyLoupeStage.getBoundingClientRect();
            const rawX = (clientX - rect.left) / Math.max(1, rect.width);
            const rawY = (clientY - rect.top) / Math.max(1, rect.height);
            // Map 4%..96% -> 0%..100% so outermost corners (QR, station list) are effortlessly reachable
            targetX = clamp01((rawX - 0.04) / 0.92);
            targetY = clamp01((rawY - 0.04) / 0.92);
        }

        function updateLoupeHint() {
            if (!loupeHint) return;
            if (!isHover) {
                loupeHint.textContent = 'Наведіть для огляду · 300%–500%';
            } else {
                const pct = Math.round(targetScale * 100);
                loupeHint.textContent = `${pct}% · коліщатко до 500%`;
            }
        }

        function tickLoupe() {
            const kScale = prefersReduced ? 1 : 0.14;
            const kPos = prefersReduced ? 1 : 0.16;
            curScale += (targetScale - curScale) * kScale;
            curX += (targetX - curX) * kPos;
            curY += (targetY - curY) * kPos;

            const tx = -curX * (curScale - 1) * 100;
            const ty = -curY * (curScale - 1) * 100;
            lobbyLoupeImg.style.transform = `translate3d(${tx.toFixed(3)}%, ${ty.toFixed(3)}%, 0) scale(${curScale.toFixed(4)})`;

            const done =
                Math.abs(targetScale - curScale) < 0.001 &&
                Math.abs(targetX - curX) < 0.0005 &&
                Math.abs(targetY - curY) < 0.0005;

            if (done) {
                curScale = targetScale;
                curX = targetX;
                curY = targetY;
                const fx = -curX * (curScale - 1) * 100;
                const fy = -curY * (curScale - 1) * 100;
                lobbyLoupeImg.style.transform = curScale <= 1.0001
                    ? 'translate3d(0%, 0%, 0) scale(1)'
                    : `translate3d(${fx.toFixed(3)}%, ${fy.toFixed(3)}%, 0) scale(${curScale.toFixed(4)})`;
                rafId = 0;
            } else {
                rafId = requestAnimationFrame(tickLoupe);
            }
        }

        function startLoupe() {
            if (!rafId) rafId = requestAnimationFrame(tickLoupe);
        }

        lobbyLoupeStage.addEventListener('mouseenter', e => {
            isHover = true;
            targetScale = 3.0;
            setCursorTarget(e.clientX, e.clientY);
            lobbyFrame.classList.add('is-zooming');
            updateLoupeHint();
            startLoupe();
        });

        lobbyLoupeStage.addEventListener('mousemove', e => {
            if (!isHover) {
                isHover = true;
                targetScale = 3.0;
                lobbyFrame.classList.add('is-zooming');
                updateLoupeHint();
            }
            setCursorTarget(e.clientX, e.clientY);
            startLoupe();
        });

        lobbyLoupeStage.addEventListener('wheel', e => {
            if (!isHover) return;
            e.preventDefault();
            const dir = -Math.sign(e.deltaY);
            if (!dir) return;
            const step = Math.min(0.45, Math.max(0.25, Math.abs(e.deltaY) * 0.0035));
            targetScale = Math.max(3.0, Math.min(5.0, targetScale + dir * step));
            setCursorTarget(e.clientX, e.clientY);
            updateLoupeHint();
            startLoupe();
        }, { passive: false });

        lobbyLoupeStage.addEventListener('mouseleave', () => {
            isHover = false;
            targetScale = 1.0;
            targetX = 0.5;
            targetY = 0.5;
            lobbyFrame.classList.remove('is-zooming');
            updateLoupeHint();
            startLoupe();
        });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    window.addEventListener('load', onScroll);
    onScroll();
})();
