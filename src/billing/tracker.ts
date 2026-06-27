import type { BillingConfig, BillingMode, UsageRecord, UserQuota } from './types.js'

const DEFAULT_CONFIG: BillingConfig = {
  mode: (process.env.BILLING_MODE as BillingMode) || 'free',
  freeDailyLimit: Number(process.env.FREE_DAILY_LIMIT) || 50,
  proDailyLimit: 1000,
  pricePerCall: 0.001,
  pricePerProCall: 0.0005,
  pricePerEnterpriseCall: 0.0001,
}

export class UsageTracker {
  private config: BillingConfig
  private quotas = new Map<string, UserQuota>()
  private usageLog: UsageRecord[] = []

  constructor(config?: Partial<BillingConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  getConfig(): BillingConfig {
    return this.config
  }

  private getOrCreateQuota(userId: string): UserQuota {
    let quota = this.quotas.get(userId)
    if (!quota) {
      quota = {
        userId,
        dailyUsed: 0,
        dailyReset: Date.now() + 86400000,
        monthlyUsed: 0,
        monthlyReset: Date.now() + 2592000000,
        totalSpent: 0,
        tier: 'free',
      }
      this.quotas.set(userId, quota)
    }
    // Reset daily if expired
    if (Date.now() > quota.dailyReset) {
      quota.dailyUsed = 0
      quota.dailyReset = Date.now() + 86400000
    }
    return quota
  }

  checkQuota(userId: string): { allowed: boolean; remaining: number; reason?: string } {
    const quota = this.getOrCreateQuota(userId)
    if (this.config.mode === 'free') {
      const remaining = this.config.freeDailyLimit - quota.dailyUsed
      if (remaining <= 0) {
        return { allowed: false, remaining: 0, reason: 'Daily free limit reached. Upgrade at https://mcp-research.pro' }
      }
      return { allowed: true, remaining }
    }
    return { allowed: true, remaining: 999999 }
  }

  recordUsage(userId: string, tool: string, tokens?: number): UsageRecord {
    const quota = this.getOrCreateQuota(userId)
    const cost = this.getCost(tool, quota.tier)

    quota.dailyUsed++
    quota.monthlyUsed++
    quota.totalSpent += cost

    const record: UsageRecord = { userId, tool, timestamp: Date.now(), tokens, cost }
    this.usageLog.push(record)
    return record
  }

  private getCost(tool: string, tier: string): number {
    const base = tool === 'research_search' ? 0.002 : 0.001
    const multiplier = tier === 'free' ? 1 : tier === 'pro' ? 0.5 : 0.1
    return base * multiplier
  }

  getUsage(userId: string): UserQuota | null {
    return this.quotas.get(userId) ?? null
  }

  setTier(userId: string, tier: UserQuota['tier']): void {
    const quota = this.getOrCreateQuota(userId)
    quota.tier = tier
  }

  getStats(): { totalCalls: number; totalRevenue: number; activeUsers: number } {
    return {
      totalCalls: this.usageLog.length,
      totalRevenue: this.usageLog.reduce((s, r) => s + r.cost, 0),
      activeUsers: this.quotas.size,
    }
  }
}
