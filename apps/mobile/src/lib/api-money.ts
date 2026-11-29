import type { Id } from '@booqi/business-shared';
import { request, requestList } from '@/lib/api';

/** Money / offers / analytics endpoints, same paths and bodies as salon-hub (moneyService, discountService, analyticsService). */
const B = (b: Id) => `/businesses/${b}`;
const rng = (from?: string, to?: string) => { const p = new URLSearchParams(); if (from) p.set('from', from); if (to) p.set('to', to); const s = p.toString(); return s ? `?${s}` : ''; };

export interface MoneySettings { tax_rate: number; prices_include_tax: boolean; tax_number: string | null; legal_name: string | null; legal_address: string | null; currency: string | null; tips_enabled: boolean; tip_presets: string; payout_iban: string | null; payout_account_name: string | null; payout_day_of_week: number; platform_fee_percent: number | null }
export interface MoneySettingsUpdate { taxRatePercent?: number; pricesIncludeTax?: boolean; taxNumber?: string; legalName?: string; legalAddress?: string; tipsEnabled?: boolean; tipPresets?: string; payoutIban?: string; payoutAccountName?: string }
export interface PayoutItem { id: Id; booking_id: string | null; kind: 'SALE' | 'REFUND' | 'FEE' | 'ADJUSTMENT'; description: string; amount: number; occurred_on: string }
export interface PayoutBatch { id: Id; period_start: string; period_end: string; gross_amount: number; refund_amount: number; fee_amount: number; net_amount: number; status: 'PENDING' | 'IN_TRANSIT' | 'PAID' | 'FAILED'; expected_on: string | null; paid_at: string | null; reference: string | null; items?: PayoutItem[] }
export interface PayoutOverview { currency: string | null; feePercent: number; bank: { payout_iban: string | null; payout_account_name: string | null; payout_day_of_week: number }; pending: { gross: number; refunds: number; fee: number; net: number; periodStart: string; periodEnd: string; expectedOn: string }; batches: PayoutBatch[]; totals: { paid: number; on_the_way: number; fees: number } }
export interface ForfeitCandidate { id: string; appointment_date: string; start_time: string; status: string; deposit_amount: number; client_name: string | null; client_phone: string | null; staff_name: string | null }
export interface ForfeitReport { totals: { kept: number; bookings: number }; uncovered: { bookings: number; lost: number }; kept: { id: Id; appointment_date: string; client_name: string | null; amount: number; reason: string | null; deposit_forfeited_at: string }[] }
export interface InvoiceFull { id: Id; number: string; status: 'ISSUED' | 'VOID'; gross_amount: number }
export interface ServiceDiscount { id: Id; name: string; price: number; duration: number; is_active: boolean; discount_percent: number | null; discount_starts_on: string | null; discount_ends_on: string | null; discount_label: string | null; running: boolean; sale_price: number | null }
export interface DiscountInput { percent: number | null; startsOn?: string | null; endsOn?: string | null; label?: string | null }

export const apiM = {
  moneySettings: (b: Id) => request<MoneySettings>(`${B(b)}/money-settings`),
  saveMoneySettings: (b: Id, body: MoneySettingsUpdate) => request<MoneySettings>(`${B(b)}/money-settings`, { method: 'PUT', body }),
  payouts: (b: Id) => request<PayoutOverview>(`${B(b)}/payouts`),
  payout: (b: Id, id: Id) => request<PayoutBatch>(`${B(b)}/payouts/${id}`),
  forfeits: (b: Id, from?: string, to?: string) => request<ForfeitReport>(`${B(b)}/deposit-forfeits${rng(from, to)}`),
  forfeitCandidates: (b: Id) => requestList<ForfeitCandidate>(`${B(b)}/deposit-forfeits/eligible`),
  keepDeposit: (b: Id, bookingId: string, reason: string) => request<{ amount: number }>(`${B(b)}/deposit-forfeits/${bookingId}`, { method: 'POST', body: { reason } }),
  issueInvoice: (b: Id, saleId: Id, buyer?: { buyerName?: string; buyerAddress?: string; buyerTaxNumber?: string; buyerEmail?: string }) => request<InvoiceFull>(`${B(b)}/invoices`, { method: 'POST', body: { saleId, ...(buyer ?? {}) } }),
  discounts: (b: Id) => requestList<ServiceDiscount>(`/services/business/${b}/discounts`),
  setServiceDiscount: (b: Id, serviceId: Id, input: DiscountInput) => request<void>(`/services/${serviceId}/discount`, { method: 'PUT', body: { businessId: b, ...input } }),
  setAllDiscount: (b: Id, input: DiscountInput) => request<{ services: number }>(`/services/business/${b}/discount`, { method: 'PUT', body: input }),
};
