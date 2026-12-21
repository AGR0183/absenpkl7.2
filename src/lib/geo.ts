export type GeoPos = { lat: number; lng: number; accuracy: number };

const CACHE_KEY = "lastKnownGeoPos";

function saveCache(pos: GeoPos) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...pos, savedAt: Date.now() }));
  } catch {
    /* ignore */
  }
}

function loadCache(): GeoPos | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (typeof v?.lat !== "number" || typeof v?.lng !== "number") return null;
    return { lat: v.lat, lng: v.lng, accuracy: v.accuracy ?? 9999 };
  } catch {
    return null;
  }
}

export function getCurrentPosition(): Promise<GeoPos> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      const cached = loadCache();
      if (cached) return resolve(cached);
      reject(new Error("GPS tidak didukung di perangkat ini."));
      return;
    }

    let settled = false;
    const fallbackTimer = globalThis.setTimeout(() => fail(), 9000);
    const finish = (pos: GeoPos) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(fallbackTimer);
      saveCache(pos);
      resolve(pos);
    };
    const fail = (err?: GeolocationPositionError) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(fallbackTimer);
      const cached = loadCache();
      if (cached) {
        resolve(cached);
        return;
      }
      reject(
        new Error(
          err?.message || "GPS tidak merespons. Pastikan layanan lokasi aktif dan izin diberikan.",
        ),
      );
    };

    const ok = (pos: GeolocationPosition) => {
      const out: GeoPos = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
      };
      finish(out);
    };

    // iOS/PWA geolocation can ignore timeout or remain pending.
    // Always settle from here so the photo button is never locked forever.
    // Optimized single call: high-accuracy hardware GPS, 10-min cache, 8s timeout.
    navigator.geolocation.getCurrentPosition(
      ok,
      (err) => {
        fail(err);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 600000 },
    );
  });
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: { "Accept-Language": "id" }, signal: controller.signal },
    );
    if (!res.ok) return "Lokasi tidak diketahui";
    const data = await res.json();
    return data.display_name || "Lokasi tidak diketahui";
  } catch {
    return "Lokasi tidak diketahui";
  } finally {
    globalThis.clearTimeout(timer);
  }
}
