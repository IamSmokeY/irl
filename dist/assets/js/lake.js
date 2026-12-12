'use strict';
(() => {
  const home = document.querySelector('#home'),
    scene = home.querySelector('.scene');
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const W = 1774,
    H = 887;
  function layer(id) {
    const c = document.getElementById(id);
    c.width = W;
    c.height = H;
    return c.getContext('2d');
  }
  const sky = layer('sky'),
    air = layer('birds'),
    shore = layer('shore'),
    water = layer('ripples');
  const landscape = scene.querySelector('img');
  const clock = home.querySelector('time'),
    report = home.querySelector('.conditions');
  const artwork = home.querySelector('.print');
  const theme = document.querySelector('meta[name="theme-color"]');
  const picker = document.querySelector('.theme-picker');
  const themeKey = 'dk-color-theme';
  let mode = 'auto';
  try {
    const saved = localStorage.getItem(themeKey);
    if (saved === 'light' || saved === 'dark') mode = saved;
  } catch {}
  function nextMode(localNight) {
    const local = localNight ? 'dark' : 'light';
    if (mode === local) return 'auto';
    return mode === 'auto' ? (localNight ? 'light' : 'dark') : local;
  }
  const labels = { auto: 'Auto (Coimbatore time)', light: 'Light', dark: 'Dark' };
  const root = document.documentElement;
  const masthead = document.querySelector('.site-head');
  let reveal;
  function stopReveal() {
    if (!reveal) return;
    reveal.skipTransition();
    clearReveal(reveal);
  }
  function clearReveal(transition) {
    if (transition !== reveal) return;
    reveal = null;
    delete root.dataset.eclipse;
    for (const key of ['--origin-x', '--origin-y', '--reach']) root.style.removeProperty(key);
  }
  picker.addEventListener('click', () => {
    const interrupted = Boolean(reveal);
    stopReveal();
    mode = nextMode(weather.afterDark);
    try {
      localStorage.setItem(themeKey, mode);
    } catch {}
    const night = mode === 'auto' ? weather.afterDark : mode === 'dark';
    if (
      visible ||
      night === weather.night ||
      interrupted ||
      prefersStill.matches ||
      !document.startViewTransition ||
      document.hidden ||
      root.dataset.jump
    ) {
      update();
      return;
    }
    const box = picker.querySelector('.i').getBoundingClientRect();
    const x = box.left + box.width / 2,
      y = box.top + box.height / 2;
    const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty('--origin-x', x + 'px');
    root.style.setProperty('--origin-y', y + 'px');
    root.style.setProperty('--reach', Math.ceil(reach + 2) + 'px');
    root.dataset.eclipse = night ? 'moon' : 'sun';
    const transition = (reveal = document.startViewTransition(update));
    transition.ready.catch(() => {});
    transition.finished.then(
      () => clearReveal(transition),
      () => clearReveal(transition),
    );
  });
  prefersStill.addEventListener('change', stopReveal);
  window.addEventListener('resize', stopReveal);
  document.addEventListener(
    'click',
    (event) => {
      if (reveal && event.target.closest('a[href^="#"]')) stopReveal();
    },
    true,
  );
  picker.hidden = false;
  const supported = Boolean(sky && air && shore && water);
  let canPaint = supported;
  const lostLayers = new Set();
  let paused = false;
  // Only the approximate regional orientation is needed for the moon's tilt.
  const skyLatitude = 11,
    skyLongitude = 77;
  const api = '/api/weather';
  const cacheKey = 'portfolio-weather-v2',
    minute = 60000;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const mix = (a, b, p) => a + (b - a) * p;
  function ease(a, b, x) {
    const u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  }
  function tint(a, b, p) {
    return 'rgb(' + a.map((v, i) => Math.round(mix(v, b[i], p))).join(',') + ')';
  }
  // Orbit time always advances. Even stops are day and odd stops are night.
  let orbit,
    stop,
    dusk,
    travelling = false,
    flight = 0,
    cloudTravel = 0;
  function setOrbit(value) {
    orbit = value;
    dusk = 1 - Math.abs(1 - mod(value, 2));
  }
  function morning() {
    return mod(orbit, 2) > 1;
  }
  const windowLight = (i) => ease(0.44 + 0.3 * rand(i + 151), 0.66 + 0.3 * rand(i + 151), dusk);
  const mod = (a, b) => ((a % b) + b) % b;
  const rand = (i) => mod(Math.sin(i * 124.63 + 156.8) * 43758.545, 1);
  const ist = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  let forecast,
    loading = false,
    nextTry = 0,
    visible = false,
    frame = 0,
    last = -1000,
    texture,
    nightTexture,
    weather = {};

  function valid(d) {
    const age = Date.now() - d?.received;
    return (
      age >= 0 &&
      age < 60 * minute &&
      Number.isFinite(d.current?.weather_code) &&
      Number.isFinite(d.current?.temperature_2m) &&
      Math.abs(Date.now() - Date.parse(d.current.time + '+05:30')) < 60 * minute
    );
  }
  try {
    const old = JSON.parse(localStorage.getItem(cacheKey));
    if (valid(old)) forecast = old;
  } catch {}
  async function refresh() {
    if (
      !visible ||
      document.hidden ||
      loading ||
      Date.now() < nextTry ||
      Date.now() - forecast?.received < 15 * minute
    )
      return;
    loading = true;
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(api, { signal: controller.signal, referrerPolicy: 'no-referrer' });
      if (!res.ok) throw Error();
      const { current, daily } = await res.json(),
        packet = { received: Date.now(), current, daily };
      if (!valid(packet)) throw Error();
      forecast = packet;
      try {
        localStorage.setItem(cacheKey, JSON.stringify(packet));
      } catch {}
      update();
    } catch {
      nextTry = Date.now() + 5 * minute;
    } finally {
      clearTimeout(timer);
      loading = false;
    }
  }
  function conditions(now, data) {
    const today = new Date(now.getTime() + 330 * minute).toISOString(),
      day = today.slice(0, 10);
    const local = Number(today.slice(11, 13)) * 60 + Number(today.slice(14, 16)) + now.getSeconds() / 60;
    const event = (name, backup) => {
      const stamp = data?.daily?.[name]?.[0];
      return stamp?.startsWith(day) ? Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14, 16)) : backup;
    };
    const rise = event('sunrise', 375),
      set = event('sunset', 1110);
    const afterDark = local < rise - 20 || local >= set + 20;
    const night = mode === 'auto' ? afterDark : mode === 'dark';
    // Unwrap midnight so the moon continues moving in the same direction.
    const noon = (rise + set) / 2;
    const progress = clamp((local - rise + 40) / (set - rise + 80));
    const moonProgress = clamp((local + (local < noon ? 1440 : 0) - set + 40) / (1440 - set + rise + 80));
    const minutesFromHorizon = Math.min(Math.abs(local - rise), Math.abs(local - set));
    const warm = afterDark ? 1 : 1 - ease(0, 110, minutesFromHorizon);
    const afterglow = 1 - ease(18, 115, minutesFromHorizon);
    const m = data?.current,
      code = m?.weather_code || 0;
    const amount = m?.precipitation || 0,
      wet = amount > 0 || code >= 51;
    const fog = code === 45 || code === 48 || (m?.visibility ?? Infinity) < 1000;
    const haze = fog ? 1 : clamp(1 - (m?.visibility ?? 20000) / 16000);
    const clouds = Math.max(wet ? 0.72 : 0, clamp((m?.cloud_cover ?? 15) / 100));
    const wind = Math.max(0, m?.wind_speed_10m ?? 0);
    const gust = clamp(((m?.wind_gusts_10m ?? wind) - wind) / 28);
    const drift = -Math.sin(((m?.wind_direction_10m ?? 260) * Math.PI) / 180);
    const text =
      code >= 95
        ? 'Thunderstorms'
        : wet
          ? code >= 51 && code < 60
            ? 'Drizzle'
            : 'Rain'
          : fog
            ? 'Fog'
            : haze > 0.8
              ? 'Haze'
              : code === 3
                ? 'Overcast'
                : code === 2
                  ? 'Partly cloudy'
                  : code === 1
                    ? 'Mostly clear'
                    : 'Clear';
    return {
      night,
      afterDark,
      progress,
      moonProgress,
      afterglow,
      warm,
      wet,
      clouds,
      fog,
      haze,
      wind,
      gust,
      drift,
      text,
      amount,
      phase: night ? 'night' : wet ? 'rain' : warm > 0.32 ? 'dusk' : 'day',
    };
  }
  function disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Low-order lunar and solar coordinates in radians, measured from J2000.
  function moonlight(now) {
    const rad = Math.PI / 180,
      d = (now.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
    const { sin, cos, atan2 } = Math;
    const M = (357.5291 + 0.98560028 * d) * rad,
      m = (134.9634 + 13.064993 * d) * rad;
    const D = (297.8502 + 12.190749 * d) * rad,
      F = (93.2721 + 13.22935 * d) * rad;
    const sun = (280.4665 + 0.98564736 * d + 1.9146 * sin(M) + 0.02 * sin(2 * M)) * rad;
    const lon =
      (218.3164 +
        13.176396 * d +
        6.289 * sin(m) +
        1.274 * sin(2 * D - m) +
        0.658 * sin(2 * D) +
        0.214 * sin(2 * m) -
        0.186 * sin(M) -
        0.114 * sin(2 * F) +
        0.059 * sin(2 * D - 2 * m) +
        0.057 * sin(2 * D - M - m) +
        0.053 * sin(2 * D + m)) *
      rad;
    const lat = (5.128 * sin(F) + 0.28 * sin(m + F) + 0.277 * sin(m - F) + 0.173 * sin(2 * D - F)) * rad;
    const elongation = cos(lon - sun) * cos(lat);
    const fraction = clamp((1 - elongation) / 2);
    // Project the direction of sunlight onto the moon's disc relative to local up.
    const obliquity = 23.4393 * rad;
    const ra = atan2(sin(lon) * cos(obliquity) - Math.tan(lat) * sin(obliquity), cos(lon));
    const dec = Math.asin(sin(lat) * cos(obliquity) + cos(lat) * sin(obliquity) * sin(lon));
    const solarRA = atan2(sin(sun) * cos(obliquity), cos(sun));
    const solarDec = Math.asin(sin(obliquity) * sin(sun));
    const delta = solarRA - ra;
    const brightLimb = atan2(
      cos(solarDec) * sin(delta),
      sin(solarDec) * cos(dec) - cos(solarDec) * sin(dec) * cos(delta),
    );
    const hour = (280.46062 + 360.98564737 * d + skyLongitude) * rad - ra;
    const up = atan2(sin(hour), Math.tan(skyLatitude * rad) * cos(dec) - sin(dec) * cos(hour));
    // Position angle of the lunar north pole, with mean pole coordinates.
    const poleRA = 269.995 * rad,
      poleDec = 66.54 * rad;
    const pole = atan2(
      cos(poleDec) * sin(poleRA - ra),
      sin(poleDec) * cos(dec) - cos(poleDec) * sin(dec) * cos(poleRA - ra),
    );
    return { fraction, angle: up - brightLimb - Math.PI / 2, rotation: up - pole };
  }
  const poleX = 1100,
    poleY = 820;
  const stars = Array.from({ length: 690 }, (_, i) => {
    const k = 8000 + i * 9,
      bright = i % 11 === 0;
    const orbit = Math.sqrt(mix(300 ** 2, 1150 ** 2, rand(k)));
    return {
      orbit,
      bearing: mix(-2.95, 1.04, rand(k + 1)),
      r: bright ? 1.6 + rand(k + 2) * 0.7 : 0.6 + rand(k + 2) * 1.08,
      color: ['#fff1d4', '#f2f6ff', '#ffdfad', '#cddfff'][i % 4],
      bright,
      phase: rand(k + 3) * Math.PI * 2,
      rate: 0.85 + rand(k + 4) * 1.9,
      depth: 0.4 + 0.55 * rand(k + 5),
    };
  });
  function twinkle(t) {
    const { light, clouds, wet, fog } = weather;
    const clear = (1 - 0.85 * clouds) * (wet ? 0.19 : fog ? 0.25 : 1);
    const turn = ease(0.23, 1, dusk);
    const angle = (morning() ? 1 : -1) * 1.72 * (1 - turn) + 0.52 * (weather.moonProgress - 0.5);
    const speed = Math.sin(Math.PI * turn);
    const tail = -speed * 0.38;
    air.save();
    if (light > 0) {
      air.beginPath();
      air.rect(0, 0, W, H);
      air.moveTo(weather.x + 56, weather.y);
      air.arc(weather.x, weather.y, 56, 0, Math.PI * 2);
      air.clip('evenodd');
    }
    air.lineCap = 'round';
    for (const star of stars) {
      const { orbit, bearing, r, bright, rate, phase, depth, color } = star;
      const theta = bearing + angle;
      const x = poleX + orbit * Math.cos(theta),
        y = poleY + orbit * Math.sin(theta);
      if (x < 220 || x > W + 340 || y < -195 || y > 680) continue;
      const distance = light ? Math.hypot(x - weather.x, y - weather.y) - 55 : 320;
      const contrast = 1 - light * (1 - clamp(distance / 315)) * 0.87;
      const wave = 0.5 + 0.34 * Math.sin(t * rate + phase) + 0.16 * Math.sin(t * rate * 2.21 - phase);
      const a =
        ease(0.24 + depth * 0.18, 0.51 + depth * 0.16, dusk) *
        clear *
        contrast *
        (1 - depth * (1 - wave)) *
        (bright ? 1 : 0.83);
      if (a < 0.005) continue;
      if (speed > 0.025) {
        const end = theta + tail * (1.32 - depth);
        const trail = air.createLinearGradient(
          x,
          y,
          poleX + orbit * Math.cos(end),
          poleY + orbit * Math.sin(end),
        );
        trail.addColorStop(0, color);
        trail.addColorStop(1, color + '00');
        air.strokeStyle = trail;
        air.lineWidth = r * 0.83;
        air.globalAlpha = a * speed * (bright ? 0.85 : 0.61);
        air.beginPath();
        air.arc(poleX, poleY, orbit, theta, end, end < theta);
        air.stroke();
      }
      air.globalAlpha = a;
      disc(air, x, y, r * (0.76 + 0.3 * wave), color);
      if (!bright) continue;
      air.globalAlpha = a * 0.08;
      disc(air, x, y, r * 1.8, color);
      const flare = clamp((wave - 0.53) / 0.47) ** 2;
      if (!flare) continue;
      const length = 3 + flare * 4;
      air.globalAlpha = a * flare;
      air.beginPath();
      air.moveTo(x - length * 0.78, y);
      air.lineTo(x, y - 1.3);
      air.lineTo(x + length * 0.78, y);
      air.lineTo(x, y + 1.3);
      air.moveTo(x, y - length);
      air.lineTo(x + 1.3, y);
      air.lineTo(x, y + length);
      air.lineTo(x - 1.3, y);
      air.fill();
    }
    air.restore();
  }
  // NASA SVS CGI Moon Kit (LROC and LOLA), https://svs.gsfc.nasa.gov/4720/
  const lunarDisc = document.createElement('canvas'),
    size = 420;
  lunarDisc.width = lunarDisc.height = size;
  const lunarContext = lunarDisc.getContext('2d');
  let surface,
    loadingSurface = false;
  async function getMap(url) {
    const map = new Image();
    map.src = url;
    await map.decode();
    const tile = document.createElement('canvas');
    tile.width = map.naturalWidth;
    tile.height = map.naturalHeight;
    const ctx = tile.getContext('2d');
    ctx.drawImage(map, 0, 0);
    return ctx.getImageData(0, 0, tile.width, tile.height).data;
  }
  async function loadSurface() {
    if (loadingSurface || surface) return;
    loadingSurface = true;
    try {
      const [photo, relief] = await Promise.all([
        getMap('/assets/images/moon/lroc_color_2k.jpg'),
        getMap('/assets/images/moon/ldem_3_8bit.jpg'),
      ]);
      const values = new Float32Array(size * size * 5);
      for (let j = 0; j < size; j++)
        for (let i = 0; i < size; i++) {
          const x = (2 * i + 1) / size - 1,
            y = (2 * j + 1) / size - 1,
            z2 = 1 - x * x - y * y;
          if (z2 <= 0) continue;
          const z = Math.sqrt(z2),
            lon = Math.atan2(x, z),
            lat = Math.asin(y);
          const u = 512 + (lon * 512) / Math.PI,
            v = 256 + (lat * 512) / Math.PI;
          const p = 4 * (Math.floor(v) * 1024 + Math.floor(u)),
            q = 4 * (Math.floor(v * 2) * 2048 + Math.floor(u * 2));
          const c = Math.sqrt(1 - y * y);
          const du = ((relief[p + 4] - relief[p - 4]) * 0.0012) / Math.max(0.35, c);
          const dv = (relief[p + 4096] - relief[p - 4096]) * 0.0012;
          const k = 5 * (j * size + i);
          values[k] = x - (du * z) / c + (dv * y * x) / c;
          values[k + 1] = y - dv * c;
          values[k + 2] = z + (du * x) / c + (dv * y * z) / c;
          values[k + 3] = Math.pow((photo[q] + 2 * photo[q + 1] + photo[q + 2]) / 800, 1.36);
          values[k + 4] = z;
        }
      surface = values;
    } catch {
      // Keep the phase visible without the optional surface maps.
      return;
    } finally {
      loadingSurface = false;
    }
    if (canPaint && dusk > 0) paintSky(new Date());
  }
  function renderMoon(fraction, angle) {
    const frame = lunarContext.createImageData(size, size),
      pixels = frame.data;
    const sz = 2 * fraction - 1,
      side = Math.sqrt(Math.max(0, 1 - sz * sz));
    const sx = side * Math.cos(angle),
      sy = side * Math.sin(angle);
    for (let k = 0, p = 0; k < surface.length; k += 5, p += 4) {
      const z = surface[k + 4];
      if (!z) continue;
      // At landscape scale the smooth sphere defines the silhouette. Terrain
      // affects only the lit face, keeping isolated bright pixels out of the shadow.
      const index = p / 4;
      const x = (2 * (index % size) + 1) / size - 1,
        y = (2 * Math.floor(index / size) + 1) / size - 1;
      const incidence = x * sx + y * sy + z * sz;
      if (incidence <= 0) continue;
      const sun = Math.max(0, surface[k] * sx + surface[k + 1] * sy + surface[k + 2] * sz);
      const edge = clamp(incidence / 0.064);
      const light = clamp((0.68 + (0.55 * sun) / (sun + z)) * (0.72 + 0.28 * surface[k + 3]));
      pixels[p] = 255 * light;
      pixels[p + 1] = 245 * light;
      pixels[p + 2] = 219 * light;
      pixels[p + 3] = 255 * clamp((z * z * size) / 4) * edge * edge * (3 - 2 * edge);
    }
    lunarContext.putImageData(frame, 0, 0);
  }
  let lunarMinute,
    lunarPose,
    discReady = false;
  function paintMoon(now, x, y, r, strength) {
    const stamp = Math.floor(now.getTime() / minute);
    if (lunarMinute !== stamp) {
      lunarMinute = stamp;
      lunarPose = moonlight(now);
      discReady = false;
    }
    const { fraction, angle, rotation } = lunarPose;
    const { clouds, wet, fog } = weather;
    const clarity = strength * (wet ? 0.15 : fog ? 0.25 : 1 - 0.68 * clouds);
    const light = Math.sqrt(fraction) * clarity;
    const offset = r * (1 - fraction) * 0.78,
      dx = offset * Math.cos(angle),
      dy = offset * Math.sin(angle);
    Object.assign(weather, { x, y, radius: r, light, reflection: x + dx });
    sky.save();
    sky.translate(x, y);
    sky.globalAlpha = light;
    const glow = sky.createRadialGradient(dx, dy, 0, dx, dy, 155 + 135 * light);
    glow.addColorStop(0, '#fff0ce57');
    glow.addColorStop(0.33, '#f9e3bf1c');
    glow.addColorStop(1, '#ffe1b500');
    sky.fillStyle = glow;
    sky.fillRect(-550, -550, 1100, 1100);
    sky.globalAlpha = clarity;
    if (surface) {
      if (!discReady) {
        renderMoon(fraction, angle - rotation);
        discReady = true;
      }
      sky.rotate(rotation);
      sky.imageSmoothingQuality = 'high';
      sky.shadowBlur = 8;
      sky.shadowColor = 'rgba(255,234,192,.36)';
      sky.drawImage(lunarDisc, -r, -r, 2 * r, 2 * r);
    } else {
      if (!loadingSurface) loadSurface();
      sky.rotate(angle);
      sky.beginPath();
      sky.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      const terminator = 1 - 2 * fraction;
      sky.ellipse(
        0,
        0,
        r * Math.abs(terminator),
        r,
        0,
        Math.PI / 2,
        terminator > 0 ? -Math.PI / 2 : 1.5 * Math.PI,
        terminator > 0,
      );
      sky.closePath();
      sky.fillStyle = '#efdfc5';
      sky.fill();
    }
    sky.restore();
  }
  const sunPrint = document.createElement('canvas');
  sunPrint.width = sunPrint.height = 512;
  let solarInk;
  function paintSun(x, y, alpha, scale) {
    const { wet, warm } = weather;
    const ink = wet ? '#ed8050' : warm > 0.3 ? '#e84112' : '#f54617';
    if (solarInk !== ink) {
      const ctx = sunPrint.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);
      disc(ctx, 256, 256, 253, ink);
      for (let i = 0; i < 12500; i++) {
        const a = rand(i + 7) * 6.283,
          r = 253 * Math.sqrt(rand(i + 18423));
        ctx.fillStyle = i % 3 ? '#fff6dc24' : '#502b1717';
        ctx.fillRect(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, rand(i + 51) * 2 + 0.6, 1.6);
      }
      solarInk = ink;
    }
    sky.save();
    const glow = sky.createRadialGradient(x, y, 2, x, y, 540);
    glow.addColorStop(0, wet ? '#83929b88' : warm > 0.25 ? '#ff995b99' : '#f7cd922e');
    glow.addColorStop(1, '#ffcf9000');
    sky.globalAlpha = alpha;
    sky.fillStyle = glow;
    sky.fillRect(0, 0, W, H);
    sky.globalAlpha = alpha * (wet ? 0.23 : weather.fog ? 0.28 : 1 - weather.clouds ** 2 * 0.65);
    const half = 256 * scale;
    sky.drawImage(sunPrint, x - half, y - half, half * 2, half * 2);
    sky.restore();
  }
  function positions() {
    const { progress, moonProgress } = weather;
    const dawn = morning();
    const narrow = window.innerWidth <= 760;
    const sweep = ease(0, 0.62, dusk),
      rise = ease(0.28, 1, dusk);
    const x = mix(1080 + progress * 260, dawn ? (narrow ? 255 : 605) : 2140, sweep);
    const scale = 1 - 0.28 * sweep;
    const y = mix(482 - 141 * Math.sin(Math.PI * progress), 308, sweep) - 35 * Math.sin(Math.PI * sweep);
    const mx = mix(dawn ? 1920 : narrow ? 490 : 754, 987 + 308 * moonProgress, rise);
    const my =
      mix(288, 342 - 37 * moonProgress - 146 * Math.sin(Math.PI * moonProgress), rise) -
      75 * Math.sin(Math.PI * rise);
    return { x, y, scale, mx, my, rise };
  }
  function paintSky(now) {
    const { wet, clouds, afterglow } = weather;
    sky.clearRect(0, 0, W, H);
    const { x, y, scale, mx, my, rise } = positions();
    const sunPower = 1 - ease(morning() ? 0.2 : 0.32, 0.61, dusk);
    weather.sunX = x;
    weather.sunLight = sunPower * (1 - clouds * 0.52);
    const glowAmount = Math.max(twilightGlow(), afterglow * mix(0.48, 0.32, dusk));
    if (glowAmount > 0) {
      const glow = sky.createLinearGradient(0, 20, 0, 595);
      glow.addColorStop(0, '#54436400');
      glow.addColorStop(0.34, '#4745796e');
      glow.addColorStop(0.74, '#f68d61c4');
      glow.addColorStop(1, '#ffcc86');
      sky.globalAlpha = glowAmount * (wet ? 0.36 : 1);
      sky.fillStyle = glow;
      sky.fillRect(0, 0, W, 620);
      sky.globalAlpha = 1;
    }
    if (sunPower > 0) paintSun(x, y, sunPower, scale);
    weather.light = 0;
    weather.reflection = x;
    if (rise > 0) paintMoon(now, mx, my, 55, ease(0.39, 0.67, dusk));
  }
  function twilightGlow() {
    return ease(0.06, 0.46, dusk) * (1 - ease(0.51, 0.96, dusk));
  }
  // Limit the sky mask to the ridge so highlights on the lake stay opaque.
  function prepare(img) {
    shore.clearRect(0, 0, W, H);
    shore.drawImage(img, 0, 0, W, H);
    const raw = shore.getImageData(0, 0, W, H),
      d = raw.data;
    for (let y = 0; y < 680; y++) {
      for (let x = 0; x < W; x++) {
        if (
          y >
          (x < 700
            ? 680 - x * 0.14
            : x < 975
              ? 565 - (x - 700) * 0.31
              : x < 1440
                ? 478 - (x - 975) * 0.095
                : 409)
        )
          continue;
        const i = 4 * (y * W + x),
          a = clamp((251 - Math.min(d[i], d[i + 1], d[i + 2])) / 46);
        d[i + 3] = 255 * a;
        if (a > 0 && a < 1) for (let j = 0; j < 3; j++) d[i + j] = 255 - (255 - d[i + j]) / a;
      }
    }
    texture = raw;
    nightTexture = null;
    dayPlate = nightPlate = null;
    paintShore();
    if (!prefersStill.matches && window.requestIdleCallback)
      window.requestIdleCallback(() => {
        if (texture !== raw || !canPaint) return;
        cachePlates();
      });
  }
  // The foreground palms need a separate night exposure.
  function nightPrint() {
    const frame = shore.createImageData(W, H),
      out = frame.data,
      src = texture.data;
    for (let i = 0; i < src.length; i += 4) {
      if (!src[i + 3]) continue;
      const x = (i / 4) % W,
        y = Math.floor(i / 4 / W);
      const warmth = clamp((src[i] - src[i + 2] - 5) / 25);
      const crown = clamp((x - 1280) / 50) * clamp((435 - y) / 70);
      const trunk = clamp((x - 1510 - (y - 223) * 0.39) / 34) * clamp((755 - y) / 70);
      const palm = Math.max(crown, trunk) * (0.28 + 0.72 * warmth);
      const foreground = clamp((y - 750) / 90) * warmth * clamp((x - 650) / 160);
      const strength = 0.3 + 0.41 * palm + 0.37 * foreground;
      const tone = 15 * (1 - palm * 0.68);
      out[i] = tone + strength * src[i] + 6 * palm;
      out[i + 1] = tone + strength * src[i + 1] + 7 * palm;
      out[i + 2] = tone + strength * src[i + 2];
      out[i + 3] = src[i + 3];
    }
    return frame;
  }
  let dayPlate, nightPlate;
  function plate(pixels) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvas.getContext('2d').putImageData(pixels, 0, 0);
    return canvas;
  }
  function cachePlates() {
    dayPlate ??= plate(texture);
    nightPlate ??= plate((nightTexture ??= nightPrint()));
  }
  function paintShore() {
    if (!texture) return;
    const { wet, warm, haze, clouds } = weather;
    const shade = ease(0.09, 0.85, dusk);
    shore.save();
    if (travelling) {
      cachePlates();
      shore.clearRect(0, 0, W, H);
      // Add premultiplied colours so fine palm leaves retain their exact opacity.
      shore.globalAlpha = 1 - shade;
      shore.drawImage(dayPlate, 0, 0);
      shore.globalCompositeOperation = 'lighter';
      shore.globalAlpha = shade;
      shore.drawImage(nightPlate, 0, 0);
    } else {
      shore.putImageData(dusk ? (nightTexture ??= nightPrint()) : texture, 0, 0);
    }
    shore.globalCompositeOperation = 'source-atop';
    shore.globalAlpha = 1 - shade;
    shore.fillStyle = wet ? '#42647a52' : warm > 0.25 ? '#fe8d392d' : '#f7cc8621';
    shore.fillRect(0, 0, W, H);
    if (wet) {
      shore.globalAlpha = shade;
      shore.fillStyle = '#2e404231';
      shore.fillRect(0, 0, W, H);
    } else if (travelling) {
      shore.globalAlpha = twilightGlow() * 0.13;
      shore.fillStyle = '#fa8641';
      shore.fillRect(0, 0, W, H);
    }
    if (haze > 0 || clouds > 0.45) {
      const veil = shore.createLinearGradient(0, 310, 0, 760);
      veil.addColorStop(0, 'transparent');
      veil.addColorStop(0.68, tint([225, 222, 209], [170, 163, 153], shade));
      veil.addColorStop(1, 'transparent');
      shore.globalAlpha = mix(0.63, 0.28, shade) * Math.max(haze, clouds * 0.24);
      shore.fillStyle = veil;
      shore.fillRect(0, 310, W, 450);
    }
    shore.restore();
    if (dusk > 0.44) {
      for (let i = 0; i < 95; i++) {
        shore.globalAlpha = windowLight(i) * (1 - haze * 0.65);
        const x = 455 + rand(i) * 1180,
          y = 641 + rand(90 + i) * 23;
        disc(shore, x, y, 4, '#ffb34c35');
        disc(shore, x, y, 1.75, '#ffcf7c');
      }
      shore.globalAlpha = 1;
    }
    scene.classList.add('ready');
  }
  function loadLandscape() {
    if (!canPaint || texture || !landscape.naturalWidth) return;
    try {
      prepare(landscape);
      draw(elapsed);
    } catch {
      useStill();
    }
  }
  landscape.addEventListener('load', loadLandscape, { once: true });
  function cloudPatch() {
    const tile = document.createElement('canvas');
    tile.width = 720;
    tile.height = 128;
    const ctx = tile.getContext('2d'),
      pixels = ctx.createImageData(720, 128);
    function noise(x, y) {
      const ix = Math.floor(x),
        iy = Math.floor(y),
        a = x - ix,
        b = y - iy;
      const v = ix + iy * 127;
      return (
        (1 - b) * ((1 - a) * rand(v) + a * rand(v + 1)) + b * ((1 - a) * rand(v + 127) + a * rand(v + 128))
      );
    }
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 720; x++) {
        const edge = Math.pow((x - 360) / 360, 2) + Math.pow((y - 66) / 64, 2);
        const n = noise(x / 102, y / 63) * 0.55 + noise(x / 35, y / 22) * 0.3 + noise(x / 9, y / 7) * 0.15;
        const i = 4 * (y * 720 + x);
        pixels.data[i] = 255;
        pixels.data[i + 1] = 244;
        pixels.data[i + 2] = 225;
        pixels.data[i + 3] = clamp((n - 0.25 - edge * 0.52) * 3) * (162 + rand(i) * 92);
      }
    ctx.putImageData(pixels, 0, 0);
    return tile;
  }
  let mist;
  function animateSky(t) {
    const { wind, drift, clouds, wet, fog, gust } = weather;
    air.clearRect(0, 0, W, 610);
    if (dusk > 0.24) twinkle(t);
    if (clouds > 0 && !mist) mist = cloudPatch();
    const speed = drift * (1.6 + wind * 0.52);
    for (let i = 0; clouds > 0 && i < 9; i++) {
      const x =
        mod(
          410 +
            i * 497 +
            (t + gust * 2 * Math.sin(t * 0.32)) * speed * (0.7 + rand(i)) +
            cloudTravel * (0.65 + rand(i) * 0.58),
          2780,
        ) - 990;
      air.globalAlpha =
        mix(wet ? 0.82 : 0.61, 0.3, ease(0.1, 0.9, dusk)) * (fog ? 1 : clouds) * (0.45 + rand(i + 21) * 0.72);
      air.drawImage(mist, x, 115 + ((i * 157) % 336), 450 + rand(i + 66) * 514, 55 + rand(i) * 99);
    }
    air.globalAlpha = 1;
    if (dusk > 0.73 || wet || fog) return;
    for (let i = 0; i < 12; i++) {
      const group = Math.floor(i / 4),
        j = i % 4;
      // Integrate travel separately so a change in wind cannot reverse the flock.
      const delay = 0.085 * group + 0.013 * j;
      const bank = ease(0.02 + delay, 0.515 + delay, dusk);
      const u = mod(
        133 + t * (43 + wind * 0.38 + group * 4) + flight * (1 + group * 0.06) + group * 455 - j * 58,
        1390,
      );
      const x = 643 + u,
        y =
          195 +
          group * 67 +
          (j % 2 ? 1 : -1) * (11 + j * 8) +
          36 * Math.sin(u * 0.005 + group) +
          7 * Math.cos(t + i);
      const flap = Math.sin(t * (7 + rand(i) * 2) + i * 2.4),
        glide = 0.5 + 0.5 * Math.sin(t * 1.8 + i);
      const k = (0.72 + rand(i + 131) * 0.52) * (1 - group * 0.12);
      air.save();
      air.translate(x, y - (84 + 76 * rand(i)) * bank);
      air.rotate(0.16 * Math.cos(u * 0.005 + group) - 0.18 * Math.sin(bank * Math.PI));
      const scale = k * (1 - 0.29 * bank);
      air.scale(scale, scale);
      air.globalAlpha = clamp((u - 120) / 155) * 0.92 * (1 - ease(0.47, 1, bank));
      air.fillStyle = '#28221d';
      const wing = -5 + (3 + 8 * glide) * flap;
      air.beginPath();
      air.moveTo(-2, 0);
      air.quadraticCurveTo(-6, wing - 4, -15, wing);
      air.quadraticCurveTo(-7, wing + 1, -2, 2);
      air.lineTo(-5, 4);
      air.lineTo(2, 2);
      air.quadraticCurveTo(7, wing + 1, 14, wing - 1);
      air.quadraticCurveTo(7, wing - 4, 1, -1);
      air.fill();
      air.restore();
    }
  }
  // Stable seeds keep reflections in place when motion is paused.
  const waterSeed = Math.floor(Math.random() * 100000);
  const waves = Array.from({ length: 350 }, (_, i) => ({
    seed: waterSeed + 97 * i,
    offset: rand(13 * i + 8),
    period: 1.45 + rand(i + 57) * 3.5,
    scale: 0.48 + rand(i + 90) * 0.96,
  }));
  function openWater(x) {
    // The bank rises to the right, with tall reeds near x=1130.
    if (x < 610) return 887;
    if (x < 1060) return 877 - (x - 610) * 0.194;
    if (x < 1190) return 725;
    if (x < 1500) return 792 - (x - 1190) * 0.134;
    return 690;
  }
  function shimmer(t) {
    const { wet, drift, wind, amount, gust, haze } = weather;
    const center = weather.sunX;
    const lunar = weather.reflection;
    const moon = ease(0.45, 0.83, dusk);
    const glint = tint(wet ? [225, 244, 252] : [255, 248, 223], [223, 213, 191], moon);
    const golden = tint([255, 248, 223], [255, 158, 72], Math.max(weather.warm, twilightGlow()));
    const bright = tint([255, 248, 223], [255, 231, 187], moon);
    const breeze = clamp(wind / 32);
    const gustTime = gust * (1.15 * Math.sin(t * 0.46) + 0.36 * Math.sin(t * 0.89));
    const flow = t * (0.94 + breeze * 0.82) + gustTime;
    const brightness = 1 - 0.6 * haze;
    water.clearRect(0, wet ? 0 : 655, W, wet ? H : 232);
    water.lineCap = 'round';
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i],
        life = flow / w.period + w.offset,
        cycle = Math.floor(life),
        u = life - cycle;
      const k = w.seed + cycle * 571;
      const crest = Math.sin(Math.PI * u);
      const px = rand(k) * 1550 + drift * (u - 0.5) * (18 + wind * 1.7);
      const depth = rand(k + 1);
      const y = 672 + depth * (openWater(px + 48) - 680) + u * (2 + 5 * depth);
      const span = (5 + depth * 18 + 7 * breeze) * w.scale * crest;
      const spread = 90 + 150 * depth;
      const sunlight = Math.exp(-(((px - center) / spread) ** 2)) * weather.sunLight;
      const moonlight = Math.exp(-(((px - lunar) / spread) ** 2)) * weather.light;
      const shine = sunlight + moonlight;
      const flicker = 0.8 + 0.2 * Math.sin(3.8 * t + w.seed);
      const shadow = i % 4 === 0;
      water.globalAlpha = clamp(
        crest * crest * flicker * (shadow ? 0.22 : 0.13 + 0.12 * depth + 0.37 * shine * brightness),
      );
      water.strokeStyle = shadow
        ? '#251f1b'
        : wet
          ? glint
          : sunlight > 0.4
            ? golden
            : moonlight > 0.21
              ? bright
              : glint;
      water.lineWidth = (0.8 + 1.5 * depth) * w.scale;
      water.beginPath();
      water.moveTo(px - span, y);
      water.quadraticCurveTo(px, y + Math.sin(w.seed + flow) * 1.9, px + span, y);
      water.stroke();
    }
    if (dusk > 0.44)
      for (let i = 0; i < 95; i++) {
        const x = 455 + rand(i) * 1180;
        if (x > 1510) continue;
        const u = mod(flow * (0.23 + rand(i + 10) * 0.3) + rand(i + 30), 1);
        const y = 671 + u * (16 + rand(i + 56) * 39);
        if (y > openWater(x + 18)) continue;
        const px = x + Math.sin(flow * 2 + i) * 4 + drift * wind * u * 0.3;
        water.globalAlpha = windowLight(i) * 0.42 * (1 - haze * 0.8) * Math.sin(Math.PI * u) * (1 - u);
        water.strokeStyle = '#ffd18a';
        water.lineWidth = 1.45;
        water.beginPath();
        water.moveTo(px - 3 - u * 7, y);
        water.lineTo(px + 3 + u * 7, y);
        water.stroke();
      }
    if (wet) {
      water.strokeStyle = tint([56, 76, 92], [205, 232, 252], ease(0.2, 0.8, dusk));
      water.lineWidth = 1.4;
      for (let i = 0; i < Math.min(245, 90 + amount * 34); i++) {
        const y = mod(rand(i) * H + t * (560 + rand(i + 10) * 480), H);
        const px = mod(rand(i + 6) * W + drift * y * wind * 0.013, W);
        water.globalAlpha = clamp((px - 490) / 390) * clamp(y / 160) * (0.14 + rand(i) * 0.23);
        water.beginPath();
        water.moveTo(px, y);
        water.lineTo(px + drift * wind * 0.22, y + 19);
        water.stroke();
      }
      for (let i = 0; i < 32; i++) {
        const age = t * (1.2 + rand(i + 3)) + rand(i),
          u = mod(age, 1),
          seed = waterSeed + i + Math.floor(age) * 113;
        const x = rand(seed) * 1490;
        water.globalAlpha = (1 - u) * 0.54;
        water.beginPath();
        water.ellipse(x, 674 + rand(seed + 41) * (openWater(x + 24) - 683), 21 * u, 4 * u, 0, 0, Math.PI * 2);
        water.stroke();
      }
    }
    water.globalAlpha = 1;
  }
  let elapsed = 0;
  function draw(t) {
    if (!canPaint) return;
    if (paused || prefersStill.matches) t = elapsed;
    animateSky(t);
    shimmer(t);
  }
  const paper = { day: [250, 236, 215], dusk: [255, 223, 188], rain: [226, 227, 220], night: [23, 22, 21] };
  function paintPalette() {
    const { wet, warm } = weather;
    const phase = wet ? 'rain' : warm > 0.32 ? 'dusk' : 'day';
    const dark = dusk >= 0.49;
    const scheme = dark ? 'dark' : 'light';
    if (root.dataset.theme !== scheme) {
      root.dataset.theme = scheme;
      masthead.classList.toggle('on-dark', dark);
    }
    const skyPhase = dark ? 'night' : phase;
    if (home.dataset.sky !== skyPhase) {
      home.dataset.sky = skyPhase;
      theme.content = { night: '#171615', day: '#faecd7', rain: '#e2e3dc', dusk: '#ffdfbc' }[skyPhase];
    }
    if (travelling) {
      const muted = phase === 'day' && ['mist', 'cloudy'].includes(root.dataset.weather);
      const day = muted ? [240, 230, 214] : paper[phase];
      const night = wet ? [25, 27, 28] : paper.night;
      const amber = wet ? [151, 151, 155] : [246, 183, 133];
      const violet = wet ? [51, 60, 74] : [43, 42, 71];
      const color =
        dusk < 0.3
          ? tint(day, amber, ease(0, 0.3, dusk))
          : dusk < 0.66
            ? tint(amber, violet, ease(0.3, 0.66, dusk))
            : tint(violet, night, ease(0.66, 1, dusk));
      home.style.setProperty('--paper-sky', color);
    } else if (root.dataset.twilight) {
      home.style.removeProperty('--paper-sky');
      delete root.dataset.twilight;
    }
  }
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || prefersStill.matches || paused) return;
    if (travelling || now - last >= 40) {
      const dt = Math.min(travelling ? 150 : 65, Math.max(0, now - last)) / 1000;
      elapsed += dt;
      last = now;
      if (travelling) {
        const speed = 1 + 1.35 * ease(1, 1.65, stop - orbit);
        setOrbit(Math.min(stop, orbit + (dt * speed) / 2.35));
        flight += dt * 465 * Math.sin(Math.PI * ease(0, 0.7, dusk));
        cloudTravel += dt * weather.drift * 410 * Math.sin(Math.PI * dusk);
        travelling = orbit !== stop;
        paintPalette();
        paintSky(new Date());
        paintShore();
      }
      draw(elapsed);
    }
    frame = requestAnimationFrame(tick);
  }
  function update() {
    const now = new Date(),
      data = valid(forecast) ? forecast : null;
    weather = conditions(now, data);
    const next = nextMode(weather.afterDark);
    picker.dataset.mode = mode;
    picker.title = 'Theme · ' + labels[mode] + ' · Switch to ' + labels[next];
    picker.setAttribute('aria-label', picker.title);
    root.dataset.weather = !data
      ? ''
      : weather.wet
        ? 'rain'
        : weather.haze > 0.65
          ? 'mist'
          : weather.clouds > 0.7
            ? 'cloudy'
            : 'clear';
    const goal = Number(weather.night);
    if (orbit === undefined) setOrbit(goal);
    stop = Math.ceil(orbit);
    if (stop % 2 !== goal) stop++;
    travelling = Boolean(
      visible &&
        !document.hidden &&
        canPaint &&
        texture &&
        !paused &&
        !prefersStill.matches &&
        !root.dataset.jump &&
        !root.dataset.eclipse &&
        stop !== orbit,
    );
    if (travelling) {
      root.dataset.twilight = goal ? 'sunset' : 'sunrise';
      if (!surface && !loadingSurface) loadSurface();
    } else setOrbit(stop);
    paintPalette();
    clock.parentElement.hidden = false;
    clock.dateTime = now.toISOString();
    clock.textContent = ist.format(now).toUpperCase();
    report.hidden = !data;
    home.querySelector('.weather-gap').hidden = !data;
    if (data) {
      report.textContent = Math.round(data.current.temperature_2m) + '°C · ' + weather.text;
      report.title = 'Coimbatore · Wind ' + Math.round(weather.wind) + ' km/h · Weather by Open-Meteo';
    }
    if (!canPaint) return;
    water.clearRect(0, 0, W, H);
    paintSky(now);
    if (texture) {
      paintShore();
      draw(elapsed);
    } else loadLandscape();
  }
  function sync() {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    const interactive = canPaint && !prefersStill.matches;
    artwork.toggleAttribute('inert', !interactive);
    if (interactive) {
      artwork.removeAttribute('aria-hidden');
      artwork.setAttribute('role', 'button');
      artwork.setAttribute('aria-label', paused ? 'Resume landscape animation' : 'Pause landscape animation');
      artwork.tabIndex = 0;
    } else {
      artwork.setAttribute('aria-hidden', 'true');
      artwork.removeAttribute('role');
      artwork.removeAttribute('aria-label');
      artwork.removeAttribute('tabindex');
    }
    if (document.hidden) return;
    if (!visible) {
      if (
        travelling ||
        (mode === 'auto' && conditions(new Date(), valid(forecast) ? forecast : null).night !== weather.night)
      )
        update();
      return;
    }
    update();
    refresh();
    if (canPaint && !prefersStill.matches && !paused) frame = requestAnimationFrame(tick);
  }
  function useStill() {
    canPaint = false;
    texture = nightTexture = dayPlate = nightPlate = null;
    scene.classList.remove('ready');
    scene.classList.add('fallback');
    sync();
  }
  for (const layer of scene.querySelectorAll('canvas')) {
    layer.addEventListener('contextlost', () => {
      lostLayers.add(layer);
      useStill();
    });
    layer.addEventListener('contextrestored', () => {
      lostLayers.delete(layer);
      if (lostLayers.size || !supported) return;
      canPaint = true;
      scene.classList.remove('fallback');
      sync();
    });
  }
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(sync, 120);
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) sync();
  });
  artwork.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (!e.repeat) artwork.click();
  });
  artwork.addEventListener('click', () => {
    if (prefersStill.matches || !canPaint) return;
    paused = !paused;
    home.classList.toggle('still', paused);
    sync();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(home);
  } else {
    visible = true;
    sync();
  }
  document.addEventListener('visibilitychange', sync);
  prefersStill.addEventListener('change', sync);
  setInterval(sync, minute);
  if (!visible) update();
})();
