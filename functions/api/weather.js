const fields = [
  'temperature_2m',
  'weather_code',
  'precipitation',
  'cloud_cover',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
];
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const unavailable = () =>
  new Response(null, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });

export async function onRequestGet({ env }) {
  const { WEATHER_LATITUDE: lat, WEATHER_LONGITUDE: lon } = env;
  // Unconfigured previews use a coarse point in the Coimbatore region.
  const latitude = Number(lat ?? 11);
  const longitude = Number(lon ?? 77);
  if (
    (lat == null) !== (lon == null) ||
    lat === '' ||
    lon === '' ||
    !Number.isFinite(latitude) ||
    Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) ||
    Math.abs(longitude) > 180
  )
    return unavailable();

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude,
    longitude,
    current: fields.join(','),
    daily: 'sunrise,sunset',
    timezone: 'Asia/Kolkata',
    forecast_days: '1',
  });
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(7000),
      redirect: 'manual',
      cf: { cacheEverything: true, cacheTtl: 600 },
    });
    if (!response.ok) return unavailable();
    const data = await response.json();
    const time = data.current?.time;
    if (typeof time !== 'string' || !timestamp.test(time)) return unavailable();
    const current = { time };
    for (const key of fields) {
      const value = data.current[key];
      if (Number.isFinite(value)) current[key] = value;
    }
    if (current.temperature_2m == null || current.weather_code == null) return unavailable();
    const daily = {};
    for (const event of ['sunrise', 'sunset']) {
      const value = data.daily?.[event]?.[0];
      if (typeof value === 'string' && timestamp.test(value)) daily[event] = [value];
    }
    return Response.json(
      { current, daily },
      {
        headers: { 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' },
      },
    );
  } catch {
    // Upstream errors can include the request URL and location.
    return unavailable();
  }
}
