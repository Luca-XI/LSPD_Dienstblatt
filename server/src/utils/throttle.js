/**
 * Throttle-Funktion für Performance-Optimierung
 * Verhindert zu häufige Aufrufe derselben Funktion
 */
const throttleMap = new Map();

export function throttle(key, fn, delayMs = 1000) {
  const now = Date.now();
  const lastCall = throttleMap.get(key);
  
  if (!lastCall || now - lastCall >= delayMs) {
    throttleMap.set(key, now);
    return fn();
  }
  
  return Promise.resolve();
}

/**
 * Debounce-Funktion für verzögerte Ausführung
 * Wartet bis keine weiteren Aufrufe mehr kommen
 */
const debounceTimers = new Map();

export function debounce(key, fn, delayMs = 500) {
  const existingTimer = debounceTimers.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }
  
  const timer = setTimeout(() => {
    debounceTimers.delete(key);
    fn();
  }, delayMs);
  
  debounceTimers.set(key, timer);
}

/**
 * Cache für DB-Abfragen mit TTL
 */
class QueryCache {
  constructor(ttlMs = 2000) {
    this.cache = new Map();
    this.ttl = ttlMs;
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    const now = Date.now();
    if (now - entry.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.data;
  }

  set(key, data) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
    });
  }

  clear(pattern) {
    if (!pattern) {
      this.cache.clear();
      return;
    }
    
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        this.cache.delete(key);
      }
    }
  }
}

export const queryCache = new QueryCache(2000);
