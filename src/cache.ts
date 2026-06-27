interface CacheEntry<T> {
  data: T
  expiresAt: number
}

export class TieredCache {
  private memory = new Map<string, CacheEntry<any>>()
  private hits = 0
  private misses = 0

  get<T>(key: string): T | null {
    const entry = this.memory.get(key)
    if (!entry) {
      this.misses++
      return null
    }
    if (Date.now() > entry.expiresAt) {
      this.memory.delete(key)
      this.misses++
      return null
    }
    this.hits++
    return entry.data as T
  }

  set<T>(key: string, data: T, ttlMs: number): void {
    this.memory.set(key, { data, expiresAt: Date.now() + ttlMs })
    // Evict oldest if over 5000 entries
    if (this.memory.size > 5000) {
      const oldest = this.memory.entries().next().value
      if (oldest) this.memory.delete(oldest[0])
    }
  }

  getStats(): { size: number; hits: number; misses: number; hitRate: string } {
    const total = this.hits + this.misses
    return {
      size: this.memory.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? `${((this.hits / total) * 100).toFixed(1)}%` : '0%',
    }
  }
}

export const searchCache = new TieredCache()
export const scrapeCache = new TieredCache()
