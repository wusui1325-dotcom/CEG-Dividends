/* ==========================================================================
   CEG-Dividends — Interactive Choreographed Experience
   Pure Vanilla JS + High-DPI Canvas 2D Physics + Web Audio Beat Sync
   ========================================================================== */

(() => {
  'use strict';

  // ---- Mathematical constants ----
  const TOTAL_DEBT = 2440000000000;
  const POPULATION = 1404890000;
  const PER_CAPITA = TOTAL_DEBT / POPULATION; // 1736.79078077...
  const FORMATTED_RESULT = PER_CAPITA.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }); // "1,736.79"

  const AUDIO_START_SEC = 25;
  const QUOTE_STRING = '我和恒大的一切都是黨、國家和社會給的，我們必須回報社會';

  // ---- DOM References ----
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');

  const audio = document.getElementById('bgm-audio');
  const btnMute = document.getElementById('btn-mute');
  const btnReplay = document.getElementById('btn-replay');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const finaleSunburst = document.getElementById('finale-sunburst');

  // Scenes
  const sceneIntro = document.getElementById('scene-intro');
  const sceneHq = document.getElementById('scene-hq');
  const sceneQuote = document.getElementById('scene-quote');
  const sceneHouses = document.getElementById('scene-houses');
  const sceneMath = document.getElementById('scene-math');
  const sceneFinale = document.getElementById('scene-finale');

  // Scene 1-3 elements
  const envWrap1 = document.getElementById('envelope-wrap-1');
  const chibiEnv1 = document.getElementById('chibi-env-1');
  const tapPrompt1 = document.getElementById('tap-prompt-1');
  const brandReveal = document.getElementById('brand-reveal');

  // Scene 5 elements
  const quoteStage = document.getElementById('quote-stage');
  const quoteAttribution = document.getElementById('quote-attribution');
  const quoteTextEl = document.getElementById('quote-text');

  // Scene 6 elements
  const cashStackWrap = document.getElementById('cash-stack-wrap');
  const housesGrid = document.getElementById('houses-grid');

  // Scene 7-8 elements
  const mathBlock = document.getElementById('math-block');
  const mathSubtitle = document.getElementById('math-subtitle');
  const mathNumeratorRow = document.getElementById('math-numerator-row');
  const mathDivide = document.getElementById('math-divide');
  const mathDenominator = document.getElementById('math-denominator');
  const mathEquals = document.getElementById('math-equals');
  const mathResultWrap = document.getElementById('math-result-wrap');
  const mathResultEl = document.getElementById('math-result');
  const envWrap2 = document.getElementById('envelope-wrap-2');
  const chibiEnv2 = document.getElementById('chibi-env-2');
  const tapPrompt2 = document.getElementById('tap-prompt-2');

  // Scene 9 elements
  const finaleAmountEl = document.getElementById('finale-amount');
  const xuCutout = document.getElementById('xu-cutout');

  finaleAmountEl.textContent = `¥${FORMATTED_RESULT}`;

  // ---- Runtime State ----
  let runToken = 0; // Incremented on replay to cleanly cancel pending async steps
  let introOpened = false;
  let claimOpened = false;
  let isMuted = false;

  // Web Audio Analyser state
  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let audioSourceConnected = false;

  // Sway animation state for Scene 9
  let finaleActive = false;
  let swayStartTime = 0;
  let smoothEnergy = 0;
  let beatPulse = 0;
  let prevBass = 0;
  let cannonTimer = null;

  // ---- Canvas Sizing ----
  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvas() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // ---- Utility: Cancellable sleep ----
  function sleep(ms, token) {
    return new Promise((resolve, reject) => {
      const id = setTimeout(() => {
        if (token !== runToken) reject(new Error('cancelled'));
        else resolve();
      }, ms);
    });
  }

  function showScene(target) {
    [sceneIntro, sceneHq, sceneQuote, sceneHouses, sceneMath, sceneFinale].forEach((s) => {
      if (s === target) s.classList.add('active');
      else s.classList.remove('active');
    });
  }

  // ---- Audio Setup (Starts cleanly at 25s) ----
  function initAudioAndPlay() {
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          audioCtx = new AC();
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.72;
          freqData = new Uint8Array(analyser.frequencyBinCount);
        }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      if (audioCtx && analyser && !audioSourceConnected) {
        try {
          const src = audioCtx.createMediaElementSource(audio);
          src.connect(analyser);
          analyser.connect(audioCtx.destination);
          audioSourceConnected = true;
        } catch (e) {
          // Fallback if media element already connected
        }
      }

      const startAt25 = () => {
        try {
          audio.currentTime = AUDIO_START_SEC;
        } catch (_) {}
        const p = audio.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      };

      if (audio.readyState >= 1) {
        startAt25();
      } else {
        audio.addEventListener('loadedmetadata', startAt25, { once: true });
        audio.load();
        const p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.then(() => {
            if (Math.abs(audio.currentTime - AUDIO_START_SEC) > 1.5) {
              audio.currentTime = AUDIO_START_SEC;
            }
          }).catch(() => {});
        }
      }
    } catch (_) {}
  }

  btnMute.addEventListener('click', () => {
    isMuted = !isMuted;
    audio.muted = isMuted;
    iconSoundOn.style.display = isMuted ? 'none' : 'block';
    iconSoundOff.style.display = isMuted ? 'block' : 'none';
  });

  // ==========================================================================
  // High-DPI Canvas Particle Engine (Banknotes, Ribbons, House Delivery)
  // ==========================================================================
  const rainBills = [];
  const cannonParticles = [];
  const houseBills = [];
  const doorRipples = [];

  let rainConfig = { active: false, rate: 0, behindText: false };

  function drawBanknote(c, w, h, flipY, variant) {
    const sy = Math.max(0.18, Math.abs(Math.cos(flipY)));
    c.scale(1, sy);

    // Subtle paper shadow
    c.fillStyle = 'rgba(20, 56, 35, 0.18)';
    roundRect(c, -w / 2 + 2, -h / 2 + 3, w, h, 4);
    c.fill();

    // Main green banknote body
    const grad = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    if (variant === 0) {
      grad.addColorStop(0, '#5BB97A');
      grad.addColorStop(0.5, '#3A945D');
      grad.addColorStop(1, '#266E43');
    } else {
      grad.addColorStop(0, '#6BC789');
      grad.addColorStop(0.5, '#429F66');
      grad.addColorStop(1, '#2B7A4B');
    }
    c.fillStyle = grad;
    roundRect(c, -w / 2, -h / 2, w, h, 4);
    c.fill();

    // Crisp outer border
    c.strokeStyle = '#B8E8C7';
    c.lineWidth = 1.2;
    roundRect(c, -w / 2 + 0.6, -h / 2 + 0.6, w - 1.2, h - 1.2, 3.5);
    c.stroke();

    // Inner guilloche frame
    c.strokeStyle = 'rgba(232, 250, 237, 0.72)';
    c.lineWidth = 0.9;
    roundRect(c, -w / 2 + 4, -h / 2 + 3.5, w - 8, h - 7, 2);
    c.stroke();

    // Center medallion
    c.fillStyle = 'rgba(24, 78, 46, 0.42)';
    c.beginPath();
    c.ellipse(0, 0, h * 0.28, h * 0.28, 0, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = 'rgba(236, 252, 240, 0.85)';
    c.lineWidth = 0.9;
    c.stroke();

    // Yen symbol
    c.fillStyle = '#F5FDF7';
    c.font = `700 ${Math.round(h * 0.42)}px "Google Sans", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('¥', 0, 0.6);

    // Side decorative dots
    c.fillStyle = 'rgba(232, 250, 237, 0.75)';
    c.beginPath();
    c.arc(-w * 0.31, 0, Math.max(1.2, h * 0.06), 0, Math.PI * 2);
    c.arc(w * 0.31, 0, Math.max(1.2, h * 0.06), 0, Math.PI * 2);
    c.fill();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function spawnRainBill(startY = -60) {
    const depth = 0.55 + Math.random() * 0.75; // parallax layer
    const baseW = W < 520 ? 44 : 58;
    rainBills.push({
      x: Math.random() * (W + 80) - 40,
      y: startY - Math.random() * 140,
      w: baseW * depth,
      h: baseW * 0.5 * depth,
      vy: (1.6 + Math.random() * 2.4) * depth,
      vx: (Math.random() - 0.5) * 0.9,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.025 + Math.random() * 0.03,
      swayAmp: 0.6 + Math.random() * 1.4,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.05,
      flip: Math.random() * Math.PI * 2,
      flipSpeed: 0.04 + Math.random() * 0.05,
      alpha: Math.min(1, 0.52 + depth * 0.45),
      variant: Math.random() > 0.5 ? 1 : 0,
    });
  }

  function startMoneyRain(rate, behindText = false) {
    canvas.style.zIndex = behindText ? '5' : '15';
    rainConfig = { active: true, rate, behindText };
    // Immediate burst so it feels lush right away
    const initial = Math.min(48, Math.floor(rate * 16));
    for (let i = 0; i < initial; i++) {
      spawnRainBill(-20 - Math.random() * 340);
    }
  }

  function stopMoneyRain(clearImmediate = false) {
    rainConfig.active = false;
    if (clearImmediate) rainBills.length = 0;
  }

  // Launch individual bills from top stack to each house's front door
  function launchBillsToHouses(originX, originY, houseElements) {
    canvas.style.zIndex = '16';
    const total = houseElements.length;
    const baseW = W < 520 ? 34 : 44;

    houseElements.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      // Front door is centered horizontally and near bottom of house SVG
      const targetX = rect.left + rect.width * 0.5;
      const targetY = rect.top + rect.height * 0.78;

      // Graceful curved arc control point
      const midX = (originX + targetX) * 0.5 + (Math.random() - 0.5) * (W * 0.34);
      const midY = Math.min(originY, targetY) + (targetY - originY) * 0.28 - (20 + Math.random() * 65);

      houseBills.push({
        el,
        sx: originX + (Math.random() - 0.5) * 28,
        sy: originY + (Math.random() - 0.5) * 12,
        cx: midX,
        cy: midY,
        tx: targetX,
        ty: targetY,
        delay: idx * 42 + Math.random() * 60, // staggered natural departure
        elapsed: 0,
        duration: 880 + Math.random() * 280,
        w: baseW,
        h: baseW * 0.5,
        rotOffset: (Math.random() - 0.5) * 0.8,
        flipSpeed: 0.11 + Math.random() * 0.06,
        flip: Math.random() * Math.PI * 2,
        variant: idx % 2,
        done: false,
      });
    });

    return total * 42 + 1250;
  }

  // Extravagant dual-side confetti cannons of green cash & gold ribbons
  function fireSideCannons(intensity = 1.0) {
    canvas.style.zIndex = '18';
    const countPerSide = Math.round((W < 520 ? 48 : 72) * intensity);
    const ribbonColors = ['#D3A04A', '#EBC97D', '#C62127', '#42A066', '#2E7E4F'];

    for (let side of [-1, 1]) {
      const originX = side === -1 ? -10 : W + 10;
      const originY = H * (0.58 + Math.random() * 0.22);

      for (let i = 0; i < countPerSide; i++) {
        const isBill = i < countPerSide * 0.74;
        // Aim inward and upward in a dramatic cannon cone
        const angleBase = side === -1 ? -Math.PI * 0.30 : -Math.PI * 0.70;
        const spread = (Math.random() - 0.5) * 0.78;
        const angle = angleBase + spread;
        const speed = (W < 520 ? 10 : 14) + Math.random() * (W < 520 ? 14 : 18);

        const baseW = W < 520 ? 42 : 56;
        const scale = 0.72 + Math.random() * 0.55;

        cannonParticles.push({
          isBill,
          x: originX,
          y: originY + (Math.random() - 0.5) * 80,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (2 + Math.random() * 5),
          gravity: isBill ? 0.16 + Math.random() * 0.08 : 0.12 + Math.random() * 0.08,
          drag: isBill ? 0.978 : 0.982,
          w: isBill ? baseW * scale : (8 + Math.random() * 8),
          h: isBill ? baseW * 0.5 * scale : (18 + Math.random() * 18),
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.16,
          flip: Math.random() * Math.PI * 2,
          flipSpeed: 0.08 + Math.random() * 0.09,
          swayPhase: Math.random() * Math.PI * 2,
          color: ribbonColors[i % ribbonColors.length],
          variant: i % 2,
          life: 0,
          maxLife: 240 + Math.random() * 140,
        });
      }
    }
  }

  // ---- Main 60fps Animation Loop ----
  let lastFrameTime = performance.now();

  function tick(now) {
    const dt = Math.min(40, now - lastFrameTime);
    lastFrameTime = now;

    ctx.clearRect(0, 0, W, H);

    // 1. Spawn continuous rain bills if active
    if (rainConfig.active) {
      if (Math.random() < rainConfig.rate) {
        spawnRainBill();
        if (rainConfig.rate > 1 && Math.random() < rainConfig.rate - 1) {
          spawnRainBill();
        }
      }
    }

    // Update & render rain bills
    for (let i = rainBills.length - 1; i >= 0; i--) {
      const b = rainBills[i];
      b.swayPhase += b.swaySpeed * (dt / 16.6);
      b.x += (b.vx + Math.sin(b.swayPhase) * b.swayAmp) * (dt / 16.6);
      b.y += b.vy * (dt / 16.6);
      b.rot += b.rotSpeed * (dt / 16.6);
      b.flip += b.flipSpeed * (dt / 16.6);

      if (!rainConfig.active) {
        b.alpha -= 0.025 * (dt / 16.6);
      }

      if (b.y > H + 80 || b.alpha <= 0.01) {
        rainBills.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      drawBanknote(ctx, b.w, b.h, b.flip, b.variant);
      ctx.restore();
    }

    // 2. Update & render house delivery bills
    for (let i = houseBills.length - 1; i >= 0; i--) {
      const b = houseBills[i];
      b.elapsed += dt;
      if (b.elapsed < b.delay) continue;

      const tRaw = (b.elapsed - b.delay) / b.duration;
      if (tRaw >= 1) {
        if (!b.done) {
          b.done = true;
          b.el.classList.add('received');
          doorRipples.push({ x: b.tx, y: b.ty, r: 4, maxR: 26, alpha: 0.85 });
        }
        houseBills.splice(i, 1);
        continue;
      }

      // Smooth cubic ease-in-out
      const t = tRaw < 0.5 ? 2 * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 2) / 2;
      const omt = 1 - t;
      const x = omt * omt * b.sx + 2 * omt * t * b.cx + t * t * b.tx;
      const y = omt * omt * b.sy + 2 * omt * t * b.cy + t * t * b.ty;

      // Shrink & fade gently right at the doorstep
      const fadeOut = tRaw > 0.78 ? 1 - (tRaw - 0.78) / 0.22 : 1;
      const scale = tRaw < 0.15 ? 0.5 + (tRaw / 0.15) * 0.5 : (1 - tRaw * 0.42);
      b.flip += b.flipSpeed * (dt / 16.6);

      ctx.save();
      ctx.globalAlpha = Math.max(0, fadeOut);
      ctx.translate(x, y);
      ctx.rotate(b.rotOffset * (1 - t) + Math.sin(t * Math.PI * 2) * 0.25);
      ctx.scale(scale, scale);
      drawBanknote(ctx, b.w, b.h, b.flip, b.variant);
      ctx.restore();
    }

    // 3. Doorstep golden shimmer ripples
    for (let i = doorRipples.length - 1; i >= 0; i--) {
      const r = doorRipples[i];
      r.r += 1.15 * (dt / 16.6);
      r.alpha -= 0.035 * (dt / 16.6);
      if (r.alpha <= 0) {
        doorRipples.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = r.alpha;
      ctx.strokeStyle = '#D3A04A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Update & render extravagant cannon particles
    for (let i = cannonParticles.length - 1; i >= 0; i--) {
      const p = cannonParticles[i];
      p.life += dt / 16.6;
      p.vx *= Math.pow(p.drag, dt / 16.6);
      p.vy *= Math.pow(p.drag, dt / 16.6);
      p.vy += p.gravity * (dt / 16.6);
      p.swayPhase += 0.06 * (dt / 16.6);
      p.x += (p.vx + Math.sin(p.swayPhase) * 0.75) * (dt / 16.6);
      p.y += p.vy * (dt / 16.6);
      p.rot += p.rotSpeed * (dt / 16.6);
      p.flip += p.flipSpeed * (dt / 16.6);

      const alpha = p.life > p.maxLife - 45 ? Math.max(0, (p.maxLife - p.life) / 45) : 1;
      if (p.y > H + 120 || p.life >= p.maxLife || alpha <= 0.01) {
        cannonParticles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.isBill) {
        drawBanknote(ctx, p.w, p.h, p.flip, p.variant);
      } else {
        // Festive matte gold/crimson/green paper ribbon
        ctx.scale(1, Math.max(0.2, Math.abs(Math.cos(p.flip))));
        ctx.fillStyle = p.color;
        roundRect(ctx, -p.w / 2, -p.h / 2, p.w, p.h, 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Scene 9 Music-Rhythm Cutout Sway
    if (finaleActive) {
      updateCutoutDance(now, dt);
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // ==========================================================================
  // Scene 9: Beat-Reactive Left-Right Swaying for Cutout
  // ==========================================================================
  function updateCutoutDance(now, dt) {
    let bassEnergy = 0;
    let midEnergy = 0;

    if (analyser && freqData && !audio.paused && !audio.muted) {
      analyser.getByteFrequencyData(freqData);
      // Bass bins 1..10
      let sumB = 0;
      for (let i = 1; i <= 10; i++) sumB += freqData[i];
      bassEnergy = sumB / (10 * 255);

      let sumM = 0;
      for (let i = 11; i <= 32; i++) sumM += freqData[i];
      midEnergy = sumM / (22 * 255);
    } else {
      // Smooth fallback musical groove (~122 BPM) if muted or Web Audio restricted
      const tSec = (now - swayStartTime) / 1000;
      const beat = Math.abs(Math.sin(tSec * Math.PI * 2.03));
      bassEnergy = 0.25 + 0.45 * Math.pow(beat, 3);
      midEnergy = 0.3;
    }

    // Detect beat onset for extra energetic bounce
    const delta = bassEnergy - prevBass;
    prevBass = bassEnergy;
    if (delta > 0.065) {
      beatPulse = Math.min(1, beatPulse + delta * 3.4);
    }
    beatPulse *= Math.pow(0.86, dt / 16.6);
    smoothEnergy += (bassEnergy - smoothEnergy) * 0.18;

    const elapsed = (now - swayStartTime) / 1000;
    // Smooth entrance slide up over first 0.65s
    const enterT = Math.min(1, elapsed / 0.65);
    const enterEase = 1 - Math.pow(1 - enterT, 3);
    const baseY = (1 - enterEase) * 110; // percentage

    // Rhythmic left-right pendulum sway amplified by live music energy
    const swayFreq = 2.05; // synced musical cadence
    const swayWave = Math.sin(elapsed * Math.PI * swayFreq);
    const ampBoost = 1 + smoothEnergy * 0.72 + beatPulse * 0.35;

    const rotDeg = swayWave * 7.8 * ampBoost;
    const shiftX = swayWave * 14 * ampBoost;
    const bounceY = Math.abs(Math.cos(elapsed * Math.PI * swayFreq)) * (6 + smoothEnergy * 16 + beatPulse * 10);
    const scaleX = 1 + beatPulse * 0.035;
    const scaleY = 1 - beatPulse * 0.025 + midEnergy * 0.02;

    xuCutout.style.transform =
      `translate3d(${shiftX.toFixed(1)}px, calc(${baseY.toFixed(1)}% + ${(-bounceY).toFixed(1)}px), 0) ` +
      `rotate(${rotDeg.toFixed(2)}deg) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
  }

  // ==========================================================================
  // Scene 5 & Scene 6 DOM Builders
  // ==========================================================================
  function buildQuoteChars() {
    quoteTextEl.innerHTML = '';
    const chars = Array.from(QUOTE_STRING);
    const spans = [];

    chars.forEach((ch) => {
      const span = document.createElement('span');
      span.className = 'quote-char';
      span.textContent = ch;

      // Scatter randomly from all four edges & diagonals
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.max(W, H) * (0.48 + Math.random() * 0.38);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const rot = (Math.random() - 0.5) * 110;
      const sc = 0.4 + Math.random() * 0.9;

      span.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(2)})`;
      quoteTextEl.appendChild(span);
      spans.push(span);
    });

    return spans;
  }

  function buildHousesGrid() {
    housesGrid.innerHTML = '';
    // 30 houses on mobile (6x5), 32 houses on wider screens (8x4)
    const count = W >= 720 ? 32 : 30;
    const roofPalettes = [
      ['#C84B3B', '#A63A2C'],
      ['#C96A42', '#A85230'],
      ['#6E7F8D', '#526270'],
      ['#B85545', '#964033'],
    ];
    const wallPalettes = ['#FFF8EB', '#FBF1DF', '#F6E8D0', '#FFFBF2'];

    const els = [];
    for (let i = 0; i < count; i++) {
      const [roofTop, roofDark] = roofPalettes[i % roofPalettes.length];
      const wall = wallPalettes[i % wallPalettes.length];
      const div = document.createElement('div');
      div.className = 'house-item';
      div.innerHTML = `
        <svg viewBox="0 0 64 58" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="10" y="24" width="44" height="30" rx="2" fill="${wall}" stroke="#D9CBB8" stroke-width="1.4"/>
          <path d="M5 26L32 6L59 26H5Z" fill="${roofTop}" stroke="${roofDark}" stroke-width="1.4" stroke-linejoin="round"/>
          <rect x="44" y="10" width="6" height="11" rx="1" fill="${roofDark}"/>
          <rect x="26" y="36" width="12" height="18" rx="1.8" fill="#8D5836"/>
          <circle cx="35" cy="45.5" r="1.2" fill="#F2D086"/>
          <rect x="14" y="31" width="8" height="8" rx="1.2" fill="#F5D993" stroke="#C59D5F" stroke-width="1"/>
          <rect x="42" y="31" width="8" height="8" rx="1.2" fill="#F5D993" stroke="#C59D5F" stroke-width="1"/>
          <line x1="6" y1="54" x2="58" y2="54" stroke="#D5C4AE" stroke-width="2" stroke-linecap="round"/>
        </svg>
      `;
      housesGrid.appendChild(div);
      els.push(div);
    }
    return els;
  }

  // ---- Number Surge Counter (0 -> 1,736.79) ----
  function animateResultCounter(durationMs, token) {
    return new Promise((resolve, reject) => {
      const start = performance.now();
      function step(now) {
        if (token !== runToken) {
          reject(new Error('cancelled'));
          return;
        }
        const p = Math.min(1, (now - start) / durationMs);
        // Exciting ease-out-quart curve
        const eased = 1 - Math.pow(1 - p, 4);
        const val = PER_CAPITA * eased;
        mathResultEl.textContent = val.toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          mathResultEl.textContent = FORMATTED_RESULT;
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  // ==========================================================================
  // Master Choreography Controller (Scenes 1 -> 9)
  // ==========================================================================
  async function startScene1() {
    const token = ++runToken;
    introOpened = false;
    claimOpened = false;
    finaleActive = false;
    if (cannonTimer) {
      clearInterval(cannonTimer);
      cannonTimer = null;
    }

    // Reset visuals
    stopMoneyRain(true);
    cannonParticles.length = 0;
    houseBills.length = 0;
    doorRipples.length = 0;
    finaleSunburst.classList.remove('active');
    btnReplay.style.display = 'none';

    // Reset Scene 1-3 classes
    envWrap1.className = 'envelope-wrap interactive';
    chibiEnv1.classList.remove('opened');
    tapPrompt1.classList.remove('show');
    brandReveal.className = 'brand-reveal';

    // Reset Scene 5 classes
    quoteStage.className = 'quote-stage';
    quoteAttribution.classList.remove('show');

    // Reset Scene 6 classes
    cashStackWrap.className = 'cash-stack-wrap';
    housesGrid.innerHTML = '';

    // Reset Scene 7-8 classes
    mathBlock.className = 'math-block';
    mathSubtitle.classList.remove('show');
    mathNumeratorRow.classList.remove('show');
    mathDivide.classList.remove('show');
    mathDenominator.classList.remove('show');
    mathEquals.classList.remove('show');
    mathResultWrap.className = 'math-result-wrap';
    mathResultEl.className = 'math-result';
    mathResultEl.textContent = '0.00';
    envWrap2.className = 'envelope-wrap envelope-2';
    chibiEnv2.classList.remove('opened');
    tapPrompt2.classList.remove('show');

    // Reset Scene 9
    xuCutout.classList.remove('entered');
    xuCutout.style.transform = 'translateY(110%)';

    showScene(sceneIntro);

    // Force reflow then trigger drop from sky
    void envWrap1.offsetWidth;
    envWrap1.classList.add('drop-in');

    try {
      await sleep(1180, token);
      envWrap1.classList.remove('drop-in');
      envWrap1.classList.add('idle-float');
      tapPrompt1.classList.add('show');
    } catch (_) {}
  }

  async function onFirstEnvelopeClick() {
    if (introOpened) return;
    introOpened = true;
    const token = runToken;

    // Immediately start audio from 25s on user gesture!
    initAudioAndPlay();
    btnReplay.style.display = 'flex';

    try {
      // ---- SCENE 2: Shrink slightly, open flap, Evergrande logo flies out, envelope exits ----
      tapPrompt1.classList.remove('show');
      envWrap1.classList.remove('idle-float');
      envWrap1.classList.add('pressed');
      await sleep(200, token);

      chibiEnv1.classList.add('opened');
      await sleep(220, token);

      // Logo flies out & envelope drops away synchronously
      brandReveal.classList.add('logo-out');
      envWrap1.classList.add('exit-down');
      await sleep(750, token);

      // ---- SCENE 3: Bold large Google Sans headline appears below logo ----
      brandReveal.classList.add('headline-in');
      await sleep(2700, token);

      // ---- SCENE 4: Logo & headline fly upward -> Real majestic HQ photo fades in + heavy money rain ----
      brandReveal.classList.add('fly-up');
      await sleep(420, token);

      showScene(sceneHq);
      startMoneyRain(1.35, false);
      await sleep(4300, token);

      // ---- SCENE 5: Fade out -> Quote characters fly in from all directions -> Attribution fades in above ----
      stopMoneyRain(false);
      sceneHq.classList.remove('active');
      await sleep(680, token);

      const charSpans = buildQuoteChars();
      showScene(sceneQuote);
      // Force layout before converging
      void quoteTextEl.offsetWidth;

      charSpans.forEach((sp, i) => {
        setTimeout(() => {
          if (token === runToken) sp.classList.add('in-place');
        }, 60 + i * 38);
      });

      // Wait until quote finishes assembling
      await sleep(60 + charSpans.length * 38 + 980, token);

      // Fade in attribution above quote
      quoteAttribution.classList.add('show');
      await sleep(2900, token);

      // ---- SCENE 6: Whole quote shrinks & flies to top -> Morphs into green cash stack -> Dozens of houses appear -> Cash splits & flies to each doorstep ----
      quoteStage.classList.add('shrink-up');
      await sleep(720, token);

      const houseEls = buildHousesGrid();
      showScene(sceneHouses);
      void cashStackWrap.offsetWidth;
      cashStackWrap.classList.add('show');

      // Pop in dozens of houses across middle & lower area
      await sleep(240, token);
      houseEls.forEach((hEl, idx) => {
        setTimeout(() => {
          if (token === runToken) hEl.classList.add('pop-in');
        }, idx * 24);
      });

      await sleep(houseEls.length * 24 + 520, token);

      // Launch individual bills from top cash stack to every single house's front door
      cashStackWrap.classList.add('pulse');
      const stackRect = cashStackWrap.getBoundingClientRect();
      const originX = stackRect.left + stackRect.width / 2;
      const originY = stackRect.top + stackRect.height * 0.6;

      const deliveryDuration = launchBillsToHouses(originX, originY, houseEls);
      await sleep(deliveryDuration + 350, token);
      cashStackWrap.classList.remove('pulse');

      // Fade out houses scene
      sceneHouses.classList.remove('active');
      await sleep(720, token);

      // ---- SCENE 7: Math reveal & Result surge ----
      showScene(sceneMath);
      await sleep(200, token);

      // Upper-center small text fades in
      mathSubtitle.classList.add('show');
      await sleep(750, token);

      // Large ¥2,440,000,000,000 with tiny gray 債務 on the right
      mathNumeratorRow.classList.add('show');
      await sleep(1150, token);

      // Floats upward slightly
      mathBlock.classList.add('nudge-up');
      await sleep(420, token);

      // ÷ appears
      mathDivide.classList.add('show');
      await sleep(480, token);

      // 1,404,890,000人 appears
      mathDenominator.classList.add('show');
      await sleep(680, token);

      // = appears
      mathEquals.classList.add('show');
      await sleep(420, token);

      // Big result surges from 0 to 1,736.79
      mathResultWrap.classList.add('show');
      await animateResultCounter(1950, token);

      // Sudden pop-bigger-then-snap-back + money rain behind it
      mathResultEl.classList.add('pop-punch');
      startMoneyRain(1.25, true);

      // ---- SCENE 8: Wait 2 seconds -> Everything flies up leaving only result -> Red envelope flies from bottom & opens -> Result dives in -> Prompt click to claim ----
      await sleep(2000, token);

      stopMoneyRain(false);
      mathBlock.classList.add('fly-away');
      mathResultWrap.classList.add('center-solo');
      await sleep(680, token);

      // Red envelope flies up from bottom & opens top flap
      envWrap2.classList.add('rise-in');
      await sleep(680, token);

      chibiEnv2.classList.add('opened');
      await sleep(340, token);

      // Result dives into the open envelope
      mathResultWrap.classList.add('dive-in');
      await sleep(720, token);

      // Flap closes gently, envelope stays in exact center, prompt "點擊領取"
      chibiEnv2.classList.remove('opened');
      await sleep(360, token);

      envWrap2.classList.add('idle-float', 'ready-claim');
      tapPrompt2.classList.add('show');
    } catch (_) {
      // Cancelled by replay
    }
  }

  async function onClaimEnvelopeClick() {
    if (claimOpened || !envWrap2.classList.contains('ready-claim')) return;
    claimOpened = true;
    const token = runToken;

    try {
      // ---- SCENE 9: Extravagant dual-side cash cannons + Finale title + Cutout swaying to music ----
      tapPrompt2.classList.remove('show');
      envWrap2.classList.remove('idle-float');
      envWrap2.classList.add('pressed');
      await sleep(160, token);

      chibiEnv2.classList.add('opened');
      envWrap2.classList.add('burst-out');

      // Fire massive left & right green money confetti cannons!
      fireSideCannons(1.25);
      finaleSunburst.classList.add('active');

      await sleep(260, token);
      showScene(sceneFinale);

      // Start music-synced cutout sway
      swayStartTime = performance.now();
      finaleActive = true;
      xuCutout.classList.add('entered');

      // Second explosive volley shortly after reveal
      await sleep(620, token);
      fireSideCannons(0.95);

      // Keep the celebration lively with periodic gentle side volleys
      cannonTimer = setInterval(() => {
        if (token !== runToken || !finaleActive) {
          clearInterval(cannonTimer);
          return;
        }
        fireSideCannons(0.45);
      }, 3600);
    } catch (_) {}
  }

  // ---- Event Listeners ----
  envWrap1.addEventListener('click', onFirstEnvelopeClick);
  envWrap1.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFirstEnvelopeClick();
    }
  });

  envWrap2.addEventListener('click', onClaimEnvelopeClick);
  envWrap2.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClaimEnvelopeClick();
    }
  });

  btnReplay.addEventListener('click', () => {
    audio.pause();
    audio.currentTime = AUDIO_START_SEC;
    startScene1();
  });

  // Boot Scene 1 when DOM is ready
  startScene1();
})();
