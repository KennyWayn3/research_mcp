export type BillingMode = 'free' | 'quota' | 'stripe'

export interface UsageRecord {
  userId: string
  tool: string
  timestamp: number
  tokens?: number
  cost: number
}

export interface UserQuota {
  userId: string
  dailyUsed: number
  dailyReset: number
  monthlyUsed: number
  monthlyReset: number
  totalSpent: number
  tier: 'free' | 'pro' | 'enterprise'
}

export interface BillingConfig {
  mode: BillingMode
  freeDailyLimit: number
  proDailyLimit: number
  pricePerCall: number
  pricePerProCall: number
  pricePerEnterpriseCall: number
}
