import { businessToday } from "@/lib/date";
import { paisaToMoneyString, parseMoneyToPaisa } from "@/lib/money";
import { permissionsFor, type Permission, type Role } from "@/lib/permissions";
import type {
  AuthResult,
  CollectTodayItem,
  ContactAttempt,
  ContactAttemptInput,
  PromiseDto,
  PromiseInput,
  PtpStatus,
  Channel,
  ConsentStatus,
  Customer,
  CustomerInput,
  CustomerQuery,
  DashboardSummary,
  MonthlyTrendPoint,
  DuesReportRow,
  DailyCollectionRow,
  CollectorReportRow,
  Direction,
  EntryType,
  Language,
  LedgerEntry,
  LedgerWriteResult,
  Me,
  MembershipSummary,
  Page,
  PartyAging,
  PartyGroup,
  PaymentMethod,
  PublicStatement,
  SessionDto,
  SetupChecklist,
  StatementLink,
  SubscriptionStatus,
  TenantProfile,
  TenantSettings,
} from "@/lib/api/types";

const ROLES = new Set<Role>(["Owner", "Manager", "Staff", "Collector", "Viewer"]);
const ENTRY_TYPES = new Set<EntryType>([
  "OpeningBalance",
  "CreditSale",
  "PaymentReceived",
  "Discount",
  "WriteOff",
  "SalesReturn",
  "Refund",
  "CreditPurchase",
  "PaymentMade",
  "PurchaseReturn",
  "Reversal",
]);
const METHODS = new Set<PaymentMethod>(["Cash", "Bkash", "Nagad", "Rocket", "Bank", "Cheque", "Card", "Other"]);

const FIELD_CODES = new Set([
  "PHONE_INVALID",
  "REQUIRED",
  "AMOUNT_INVALID",
  "OTP_INVALID",
  "OTP_EXPIRED",
  "OTP_LOCKED",
  "BAD_CREDENTIALS",
  "DUPLICATE_PHONE",
  "PASSWORD_SHORT",
  "REASON_REQUIRED",
  "REFERENCE_REQUIRED",
  "FUTURE_DATE",
  "DATE_INVALID",
  "CONCURRENCY_CONFLICT",
  "WINDOW_ORDER",
  "FORBIDDEN",
  "NOT_FOUND",
  "UNAUTHORIZED",
]);

export interface SessionWire {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
  tenantId?: string | null;
  user?: {
    id?: string;
    phone?: string;
    fullName?: string;
    email?: string | null;
    preferredLanguage?: string;
  };
  memberships?: MembershipWire[];
}

export interface MembershipWire {
  membershipId?: string;
  id?: string;
  tenantId?: string;
  tenantName?: string;
  role?: string;
  isActive?: boolean;
}

export interface MeWire {
  user?: SessionWire["user"];
  tenantId?: string | null;
  role?: string | null;
  permissions?: string[];
  memberships?: MembershipWire[];
}

export interface CustomerWire {
  id?: string;
  code?: string;
  name?: string;
  nameBn?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  email?: string | null;
  address?: string | null;
  area?: string | null;
  groupId?: string | null;
  groupName?: string | null;
  assignedCollectorId?: string | null;
  creditLimit?: string | null;
  creditDays?: number | null;
  preferredLanguage?: string | null;
  preferredChannel?: string | null;
  notes?: string | null;
  doNotRemind?: boolean;
  currentBalance?: string | number | null;
  openingDueDate?: string | null;
  isArchived?: boolean;
  overdue?: boolean;
  consents?: { channel?: string; status?: string }[];
  version?: string;
  etag?: string;
}

export interface LedgerWireItem {
  id?: string;
  entryDate?: string;
  createdAt?: string;
  type?: string;
  amount?: string | number;
  method?: string | null;
  note?: string | null;
  runningBalance?: string | number;
  recordedBy?: { id?: string; name?: string } | null;
  reversedByEntryId?: string | null;
  reversesEntryId?: string | null;
  reversedByDocumentNo?: string;
  reversalOfDocumentNo?: string;
  documentNo?: string;
  direction?: Direction;
  sequenceNo?: number;
  partyId?: string;
  referenceNo?: string;
  dueDate?: string;
  reversalReason?: string;
  isReversed?: boolean;
  correctionOfEntryId?: string;
}

export interface DashboardWire {
  totalReceivable?: string | number;
  todayCollected?: string | number;
  todayCreditGiven?: string | number;
  overdueAmount?: string | number;
  overdueCustomers?: number;
  customersWithDue?: number;
  last7Days?: { date?: string; credit?: string | number; collected?: string | number }[];
  topDebtors?: { customerId?: string; name?: string; balance?: string | number }[];
  totalPayable?: string | number;
  monthCollected?: string | number;
  promisesDueToday?: number;
  walletBalance?: string | number;
  walletLow?: boolean;
}

export interface TenantWire {
  id?: string;
  name?: string;
  nameBn?: string | null;
  businessType?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  defaultLanguage?: string | null;
  lockedUntilDate?: string | null;
  subscriptionStatus?: string | null;
  trialEndsAtUtc?: string | null;
  walletBalance?: string | number | null;
  settings?: Record<string, unknown> | null;
}

/** Customer and tenant money is a decimal string. A bare number is taka, not paisa. */
export function decimalMoney(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value)) return paisaToMoneyString(Math.round(value * 100));
  if (typeof value === "string" && value.trim()) return paisaToMoneyString(parseMoneyToPaisa(value));
  return "0.00";
}

/**
 * Ledger and dashboard amounts on the new contract are integer paisa.
 * A decimal string is still accepted so a taka string ("1500.00") is not divided by 100.
 */
export function ledgerMoney(value: unknown): string {
  if (typeof value === "number" && Number.isInteger(value)) return paisaToMoneyString(value);
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return paisaToMoneyString(Number(value.trim()));
  return decimalMoney(value);
}

export function paisaAmount(money: string): number {
  return parseMoneyToPaisa(money);
}

export function readEtag(header: string | null | undefined, version?: unknown): string {
  const raw = header || (typeof version === "string" ? version : "");
  return raw.replace(/^W\//, "").replaceAll('"', "");
}

export function camelField(name: string): string {
  if (!name) return name;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export function knownFieldCode(field: string, message: string): string {
  const token = message.trim().replaceAll(".", "_").replaceAll("-", "_").toUpperCase();
  if (FIELD_CODES.has(token) || token.startsWith("BR_")) return token;
  if (field === "sendWindowEnd" || field === "sendWindowStart" || /window/i.test(message)) return "WINDOW_ORDER";
  if (field === "phone" || field === "altPhone" || /phone/i.test(message)) return "PHONE_INVALID";
  if (field === "password" || field === "newPassword" || field === "currentPassword" || /password/i.test(message)) return "PASSWORD_SHORT";
  if (/required/i.test(message) || /must not be empty/i.test(message)) return "REQUIRED";
  if (/amount/i.test(message)) return "AMOUNT_INVALID";
  if (/date/i.test(message)) return "DATE_INVALID";
  return "UNKNOWN";
}

export function normalizeFieldErrors(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const field = camelField(key);
    const messages = Array.isArray(value) ? value.map(String) : [String(value)];
    out[field] = messages.map((message) => knownFieldCode(field, message));
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function asRole(value: unknown): Role {
  return ROLES.has(value as Role) ? (value as Role) : "Viewer";
}

function asLanguage(value: unknown): Language {
  return value === "en" ? "en" : "bn";
}

function mapMembership(row: MembershipWire): MembershipSummary {
  const name = row.tenantName ?? "";
  return {
    id: row.membershipId ?? row.id ?? "",
    tenantId: row.tenantId ?? "",
    tenantName: name,
    tenantNameBn: name,
    role: asRole(row.role),
    isActive: row.isActive !== false,
  };
}

function meFrom(user: SessionWire["user"], tenantId: string, role: Role, memberships: MembershipSummary[]): Me {
  return {
    id: user?.id ?? "",
    fullName: user?.fullName ?? "",
    phoneE164: user?.phone ?? "",
    email: user?.email ?? undefined,
    preferredLanguage: asLanguage(user?.preferredLanguage),
    memberships,
    currentTenantId: tenantId,
    role,
    permissions: tenantId ? permissionsFor(role) : [],
    platformRole: null,
  };
}

export function mapSession(body: unknown): AuthResult {
  if (!body || typeof body !== "object") throw new Error("SESSION");
  const dto = body as SessionWire;
  if (!dto.accessToken || !dto.user?.id) throw new Error("SESSION");
  const memberships = (dto.memberships ?? []).map(mapMembership);
  const tenantId = dto.tenantId ?? "";
  const current = memberships.find((item) => item.tenantId === tenantId && item.isActive);
  const role = tenantId ? (current?.role ?? "Viewer") : "Viewer";
  return {
    accessToken: dto.accessToken,
    refreshToken: dto.refreshToken ?? "",
    expiresIn: dto.expiresIn ?? 900,
    user: meFrom(dto.user, tenantId, role, memberships),
  };
}

export function mapMe(body: unknown): Me {
  if (!body || typeof body !== "object") throw new Error("ME");
  const dto = body as MeWire;
  const memberships = (dto.memberships ?? []).map(mapMembership);
  const tenantId = dto.tenantId ?? "";
  const role = tenantId ? asRole(dto.role) : "Viewer";
  const user = meFrom(dto.user, tenantId, role, memberships);
  const known = (dto.permissions ?? []).filter((item): item is Permission => permissionsFor(role).includes(item as Permission));
  if (known.length > 0) user.permissions = known;
  return user;
}

export function activeMembership(result: AuthResult): MembershipSummary | undefined {
  return result.user.memberships.find((item) => item.isActive);
}

function consentStatus(rows: CustomerWire["consents"], channel: string): ConsentStatus {
  const match = rows?.find((item) => String(item.channel ?? "").toLowerCase() === channel);
  const status = String(match?.status ?? "unknown").toLowerCase();
  if (status === "optedin") return "OptedIn";
  if (status === "optedout") return "OptedOut";
  return "Unknown";
}

function preferredChannel(value: unknown): Channel {
  const text = String(value ?? "").toLowerCase();
  if (text === "whatsapp") return "WhatsApp";
  if (text === "none") return "None";
  if (text === "sms") return "Sms";
  return "WhatsApp";
}

function customerStatus(balance: string, overdue: boolean): Customer["status"] {
  const paisa = parseMoneyToPaisa(balance);
  if (paisa < 0) return "advance";
  if (paisa === 0) return "settled";
  if (overdue) return "overdue";
  return "open";
}

export function mapCustomer(body: unknown, etagHeader?: string | null): Customer {
  const dto = (body ?? {}) as CustomerWire;
  const balance = decimalMoney(dto.currentBalance);
  const overdue = Boolean(dto.overdue);
  const name = dto.name ?? "";
  const nameBn = dto.nameBn || undefined;
  return {
    id: dto.id ?? "",
    code: dto.code ?? "",
    name: nameBn || name,
    nameEn: nameBn && name && name !== nameBn ? name : undefined,
    phoneE164: dto.phone ?? "",
    altPhoneE164: dto.altPhone ?? undefined,
    address: dto.address ?? undefined,
    area: dto.area ?? "",
    groupId: dto.groupId ?? undefined,
    groupName: dto.groupName ?? undefined,
    creditLimit: dto.creditLimit ? decimalMoney(dto.creditLimit) : "0.00",
    creditDays: dto.creditDays ?? 0,
    preferredLanguage: asLanguage(dto.preferredLanguage),
    preferredChannel: preferredChannel(dto.preferredChannel),
    assignedCollectorId: dto.assignedCollectorId ?? undefined,
    notes: dto.notes ?? undefined,
    balance,
    overdue: overdue ? balance : "0.00",
    dpd: null,
    nextDueDate: dto.openingDueDate ?? undefined,
    status: customerStatus(balance, overdue),
    doNotRemind: Boolean(dto.doNotRemind),
    smsConsent: consentStatus(dto.consents, "sms"),
    whatsAppConsent: consentStatus(dto.consents, "whatsapp"),
    isArchived: Boolean(dto.isArchived),
    rowVersion: readEtag(etagHeader ?? dto.etag, dto.version),
  };
}

export function mapCustomerPage(body: unknown): Page<Customer> {
  const dto = (body ?? {}) as { items?: unknown[]; page?: number; pageSize?: number; totalCount?: number; totalPages?: number };
  const items = (dto.items ?? []).map((item) => mapCustomer(item));
  return {
    items,
    page: dto.page ?? 1,
    pageSize: dto.pageSize ?? items.length,
    totalCount: dto.totalCount ?? items.length,
    totalPages: dto.totalPages ?? 1,
  };
}

function wireChannel(channel: Channel | undefined): string | undefined {
  if (!channel) return undefined;
  if (channel === "WhatsApp") return "whatsapp";
  if (channel === "None") return "none";
  return "sms";
}

export function toCustomerBody(body: CustomerInput, mode: "create" | "update"): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: body.nameEn || body.name,
    nameBn: body.name,
    phone: body.phone || undefined,
    altPhone: body.altPhone,
    address: body.address,
    area: body.area,
    groupId: body.groupId ? body.groupId : null,
    creditLimit: body.creditLimit,
    creditDays: body.creditDays,
    preferredLanguage: body.preferredLanguage,
    preferredChannel: wireChannel(body.preferredChannel),
    notes: body.notes,
  };
  if (mode === "create") {
    payload.openingBalance = body.openingBalance;
    payload.openingDueDate = body.openingDueDate;
    payload.collectorId = body.assignedCollectorId;
  }
  return Object.fromEntries(Object.entries(payload).filter(([, value]) => value !== undefined));
}

export function customerListQuery(query: CustomerQuery = {}): Record<string, string | number | boolean | undefined> {
  const sortField = query.sort === "name" || query.sort === "dpd" ? "name" : "balance";
  const direction = query.direction ?? (sortField === "name" ? "asc" : "desc");
  const params: Record<string, string | number | boolean | undefined> = {
    search: query.search,
    groupId: query.groupId,
    area: query.area,
    collectorId: query.collectorId,
    sort: `${sortField}:${direction}`,
    page: query.page,
    pageSize: query.pageSize,
  };
  if (query.filter === "overdue") params.overdue = true;
  if (query.filter === "due") params.minBalance = "0.01";
  if (query.filter === "settled") params.maxBalance = "0.00";
  if (query.includeArchived) params.archived = true;
  return params;
}

export function mapGroup(body: unknown): PartyGroup {
  const dto = (body ?? {}) as { id?: string; name?: string; color?: string };
  return { id: dto.id ?? "", name: dto.name ?? "", color: dto.color ?? "#0F766E" };
}

export function toWireMethod(method: PaymentMethod): string {
  if (method === "Bkash") return "bKash";
  return method;
}

export function fromWireMethod(method: unknown): PaymentMethod | undefined {
  if (typeof method !== "string" || !method) return undefined;
  if (method === "bKash" || method.toLowerCase() === "bkash") return "Bkash";
  return METHODS.has(method as PaymentMethod) ? (method as PaymentMethod) : undefined;
}

function directionForCustomer(type: EntryType): Direction {
  if (type === "OpeningBalance" || type === "CreditSale" || type === "Refund" || type === "PaymentMade" || type === "PurchaseReturn") return "Dr";
  return "Cr";
}

/** The API sends camelCase codes (`paymentReceived`); the client uses PascalCase. */
function asEntryType(value: unknown): EntryType {
  const text = typeof value === "string" && value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
  return ENTRY_TYPES.has(text as EntryType) ? (text as EntryType) : "CreditSale";
}

export function mapLedgerItem(body: unknown, partyId = ""): LedgerEntry {
  const dto = (body ?? {}) as LedgerWireItem;
  const entryType = asEntryType(dto.type);
  const id = dto.id ?? "";
  return {
    id,
    partyId: dto.partyId || partyId,
    entryType,
    direction: dto.direction ?? directionForCustomer(entryType),
    amount: ledgerMoney(dto.amount),
    entryDate: dto.entryDate ?? "",
    documentNo: dto.documentNo || id.slice(0, 8),
    sequenceNo: dto.sequenceNo ?? 0,
    balanceAfter: ledgerMoney(dto.runningBalance),
    paymentMethod: fromWireMethod(dto.method),
    referenceNo: dto.referenceNo,
    note: dto.note ?? undefined,
    dueDate: dto.dueDate,
    isReversed: Boolean(dto.isReversed || dto.reversedByEntryId),
    reversalOfEntryId: dto.reversesEntryId ?? undefined,
    reversalOfDocumentNo: dto.reversalOfDocumentNo,
    reversedByEntryId: dto.reversedByEntryId ?? undefined,
    reversedByDocumentNo: dto.reversedByDocumentNo,
    reversalReason: dto.reversalReason,
    correctionOfEntryId: dto.correctionOfEntryId,
    createdAtUtc: dto.createdAt ?? "",
    createdByName: dto.recordedBy?.name ?? "",
  };
}

export function toLedgerWire(entry: LedgerEntry): LedgerWireItem {
  return {
    id: entry.id,
    entryDate: entry.entryDate,
    createdAt: entry.createdAtUtc,
    type: entry.entryType,
    amount: paisaAmount(entry.amount),
    method: entry.paymentMethod ? toWireMethod(entry.paymentMethod) : null,
    note: entry.note ?? null,
    runningBalance: paisaAmount(entry.balanceAfter),
    recordedBy: { id: "", name: entry.createdByName },
    reversedByEntryId: entry.reversedByEntryId ?? null,
    reversedByDocumentNo: entry.reversedByDocumentNo,
    reversesEntryId: entry.reversalOfEntryId ?? null,
    reversalOfDocumentNo: entry.reversalOfDocumentNo,
    documentNo: entry.documentNo,
    direction: entry.direction,
    sequenceNo: entry.sequenceNo,
    partyId: entry.partyId,
    referenceNo: entry.referenceNo,
    dueDate: entry.dueDate,
    reversalReason: entry.reversalReason,
    isReversed: entry.isReversed,
    correctionOfEntryId: entry.correctionOfEntryId,
  };
}

export function mapLedgerItems(items: unknown[], partyId = ""): LedgerEntry[] {
  return items.map((item) => mapLedgerItem(item, partyId));
}

export function mapLedgerPage(body: unknown, partyId = ""): Page<LedgerEntry> {
  const dto = (body ?? {}) as { items?: unknown[]; page?: number; pageSize?: number; totalCount?: number; totalPages?: number };
  const items = mapLedgerItems(dto.items ?? [], partyId);
  return {
    items,
    page: dto.page ?? 1,
    pageSize: dto.pageSize ?? items.length,
    totalCount: dto.totalCount ?? items.length,
    totalPages: dto.totalPages ?? 1,
  };
}

export function mapLedgerWrite(body: unknown): LedgerWriteResult {
  const dto = (body ?? {}) as Record<string, unknown>;
  const entry = (dto.entry && typeof dto.entry === "object" ? dto.entry : dto) as LedgerWireItem & { entryId?: string; balanceAfter?: string | number; documentNo?: string };
  const mapped = mapLedgerItem(entry);
  return {
    entryId: String(dto.entryId ?? entry.entryId ?? mapped.id),
    documentNo: String(dto.documentNo ?? mapped.documentNo),
    balanceAfter: dto.balanceAfter !== undefined ? ledgerMoney(dto.balanceAfter) : mapped.balanceAfter,
    allocations: [],
    unallocated: "0.00",
  };
}

export function creditSaleBody(amount: string, note?: string, dueDate?: string, entryDate?: string): Record<string, unknown> {
  return compact({ amount: paisaAmount(amount), note: note ?? "", dueDate, entryDate });
}

export function paymentBody(amount: string, method: PaymentMethod, note?: string, entryDate?: string): Record<string, unknown> {
  return compact({ amount: paisaAmount(amount), method: toWireMethod(method), note: note ?? "", entryDate });
}

function compact(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== ""));
}

export function mapDashboard(body: unknown, keep?: Partial<DashboardSummary>): DashboardSummary {
  const dto = (body ?? {}) as DashboardWire;
  const days = dto.last7Days ?? [];
  const collectedMonth = days.reduce((sum, day) => sum + parseMoneyToPaisa(ledgerMoney(day.collected)), 0);
  const mapped: DashboardSummary = {
    receivable: ledgerMoney(dto.totalReceivable),
    payable: dto.totalPayable !== undefined ? ledgerMoney(dto.totalPayable) : (keep?.payable ?? "0.00"),
    overdue: ledgerMoney(dto.overdueAmount),
    collectedToday: ledgerMoney(dto.todayCollected),
    // An API from before the dashboard extension has no month total; the last 7 days stand in.
    collectedThisMonth: dto.monthCollected !== undefined ? ledgerMoney(dto.monthCollected) : (keep?.collectedThisMonth ?? paisaToMoneyString(collectedMonth)),
    ptpDueToday: dto.promisesDueToday ?? keep?.ptpDueToday ?? 0,
    walletBalance: dto.walletBalance !== undefined ? ledgerMoney(dto.walletBalance) : (keep?.walletBalance ?? "0.00"),
    walletLow: dto.walletLow ?? keep?.walletLow ?? false,
    customerCount: keep?.customerCount ?? dto.customersWithDue ?? 0,
    businessName: keep?.businessName ?? "",
    businessDate: keep?.businessDate ?? businessToday(),
  };
  return mapped;
}

export function toDashboardWire(summary: DashboardSummary, days: { date: string; credit: string; collected: string }[], debtors: { customerId: string; name: string; balance: string }[], counts?: { overdueCustomers?: number; customersWithDue?: number; todayCreditGiven?: string }): DashboardWire {
  return {
    totalReceivable: summary.receivable,
    todayCollected: summary.collectedToday,
    todayCreditGiven: counts?.todayCreditGiven ?? "0.00",
    overdueAmount: summary.overdue,
    overdueCustomers: counts?.overdueCustomers ?? 0,
    customersWithDue: counts?.customersWithDue ?? summary.customerCount,
    last7Days: days,
    topDebtors: debtors,
  };
}

export function mapTrends(body: unknown): { date: string; amount: string }[] {
  const days = ((body ?? {}) as DashboardWire).last7Days ?? [];
  return days.map((day) => ({ date: day.date ?? "", amount: ledgerMoney(day.collected) }));
}

export interface MonthlyTrendsWire {
  months?: { month?: string; credit?: string | number; collected?: string | number; outstanding?: string | number }[];
}

export function mapMonthlyTrends(body: unknown): MonthlyTrendPoint[] {
  const months = ((body ?? {}) as MonthlyTrendsWire).months ?? [];
  return months.map((point) => ({
    month: point.month ?? "",
    credit: ledgerMoney(point.credit),
    collected: ledgerMoney(point.collected),
    outstanding: ledgerMoney(point.outstanding),
  }));
}

interface DuesReportWire {
  items?: { customerId?: string; name?: string; phoneE164?: string | null; area?: string | null; balance?: string | number; overdue?: string | number; dpd?: number | null }[];
}

export function mapDuesReport(body: unknown): DuesReportRow[] {
  return (((body ?? {}) as DuesReportWire).items ?? []).map((row) => ({
    customerId: row.customerId ?? "",
    name: row.name ?? "",
    phoneE164: row.phoneE164 ?? "",
    area: row.area ?? "",
    balance: ledgerMoney(row.balance),
    overdue: ledgerMoney(row.overdue),
    dpd: row.dpd ?? null,
  }));
}

interface CollectionsReportWire {
  days?: { date?: string; count?: number; amount?: string | number }[];
  collectors?: { collectorId?: string; name?: string; role?: string; count?: number; amount?: string | number }[];
}

export function mapCollectionDays(body: unknown): DailyCollectionRow[] {
  return (((body ?? {}) as CollectionsReportWire).days ?? []).map((day) => ({ date: day.date ?? "", count: day.count ?? 0, amount: ledgerMoney(day.amount) }));
}

export function mapCollectorRows(body: unknown): CollectorReportRow[] {
  return (((body ?? {}) as CollectionsReportWire).collectors ?? []).map((row) => ({
    collectorId: row.collectorId ?? "",
    name: row.name ?? "",
    role: asRole(row.role),
    count: row.count ?? 0,
    amount: ledgerMoney(row.amount),
  }));
}

export function mapAgingFromSummary(body: unknown): PartyAging {
  const dto = (body ?? {}) as DashboardWire;
  const receivable = parseMoneyToPaisa(ledgerMoney(dto.totalReceivable));
  const overdue = parseMoneyToPaisa(ledgerMoney(dto.overdueAmount));
  const current = Math.max(0, receivable - overdue);
  const buckets = [
    { key: "b0_30" as const, labelKey: "b0_30", amount: paisaToMoneyString(current), customers: Math.max(0, (dto.customersWithDue ?? 0) - (dto.overdueCustomers ?? 0)) },
    { key: "b31_60" as const, labelKey: "b31_60", amount: "0.00", customers: 0 },
    { key: "b61_90" as const, labelKey: "b61_90", amount: "0.00", customers: 0 },
    { key: "b90" as const, labelKey: "b90", amount: paisaToMoneyString(overdue), customers: dto.overdueCustomers ?? 0 },
  ];
  return {
    current: paisaToMoneyString(current),
    b1_30: "0.00",
    b31_60: "0.00",
    b61_90: "0.00",
    b90: paisaToMoneyString(overdue),
    overdue: paisaToMoneyString(overdue),
    buckets,
  };
}

const SETTINGS_DEFAULTS: TenantSettings = {
  defaultCreditDays: 7,
  backdateLimitDays: 90,
  sendWindowStart: "10:00",
  sendWindowEnd: "20:00",
  sendDays: "all",
  digestTime: "21:00",
  requireCollectionApproval: false,
  collectorCanSeeAll: false,
  collectorCanRecordCredit: false,
  staffReverseWindowMinutes: 30,
  minReminderBalance: "100.00",
  maxRemindersPerCustomerPerDay: 1,
  fallbackToSms: true,
  receiptsIgnoreOptOut: false,
  enforceCreditLimit: false,
  defaultLanguage: "bn",
  skipFridayJummah: true,
  notifyOnEntry: true,
};

function asStatus(value: unknown): SubscriptionStatus {
  if (value === "Active" || value === "PastDue" || value === "Suspended" || value === "Cancelled" || value === "Trial") return value;
  return "Trial";
}

export function mapTenant(body: unknown): TenantProfile {
  const dto = (body ?? {}) as TenantWire;
  const settings = dto.settings ?? {};
  const nameBn = dto.nameBn || dto.name || "";
  const trial = typeof dto.trialEndsAtUtc === "string" ? dto.trialEndsAtUtc.slice(0, 10) : undefined;
  return {
    id: dto.id ?? "",
    name: dto.name ?? "",
    nameBn,
    businessType: dto.businessType ?? "",
    phoneE164: dto.phone ?? "",
    email: dto.email ?? undefined,
    address: dto.address ?? "",
    logoText: nameBn.slice(0, 1) || "আ",
    timeZone: "Asia/Dhaka",
    currencyCode: "BDT",
    status: asStatus(dto.subscriptionStatus),
    trialEndsOn: trial,
    settings: {
      ...SETTINGS_DEFAULTS,
      defaultCreditDays: numberSetting(settings.defaultCreditDays, SETTINGS_DEFAULTS.defaultCreditDays),
      backdateLimitDays: numberSetting(settings.backdateLimitDays, SETTINGS_DEFAULTS.backdateLimitDays),
      lockedUntilDate: typeof dto.lockedUntilDate === "string" ? dto.lockedUntilDate : undefined,
      sendWindowStart: stringSetting(settings.sendWindowStart, SETTINGS_DEFAULTS.sendWindowStart),
      sendWindowEnd: stringSetting(settings.sendWindowEnd, SETTINGS_DEFAULTS.sendWindowEnd),
      digestTime: stringSetting(settings.digestTime, SETTINGS_DEFAULTS.digestTime),
      requireCollectionApproval: Boolean(settings.requireCollectionApproval),
      collectorCanSeeAll: Boolean(settings.collectorCanSeeAll),
      staffReverseWindowMinutes: numberSetting(settings.staffReverseWindowMinutes, SETTINGS_DEFAULTS.staffReverseWindowMinutes),
      minReminderBalance: settings.minReminderBalance !== undefined ? decimalMoney(settings.minReminderBalance) : SETTINGS_DEFAULTS.minReminderBalance,
      maxRemindersPerCustomerPerDay: numberSetting(settings.maxRemindersPerCustomerPerDay, SETTINGS_DEFAULTS.maxRemindersPerCustomerPerDay),
      fallbackToSms: settings.fallbackToSms !== false,
      receiptsIgnoreOptOut: Boolean(settings.receiptsIgnoreOptOut),
      enforceCreditLimit: Boolean(settings.enforceCreditLimit),
      defaultLanguage: asLanguage(dto.defaultLanguage),
      skipFridayJummah: settings.skipFridayPrayer !== false,
    },
  };
}

function numberSetting(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stringSetting(value: unknown, fallback: string): string {
  return typeof value === "string" && value ? value : fallback;
}

export function toTenantBody(body: { name?: string; nameBn?: string; businessType?: string; phone?: string; email?: string; address?: string }, language?: Language): Record<string, unknown> {
  return compact({
    name: body.name,
    nameBn: body.nameBn,
    businessType: body.businessType,
    phone: body.phone,
    email: body.email,
    address: body.address,
    defaultLanguage: language,
  });
}

export function toSettingsBody(settings: Partial<TenantSettings>): Record<string, unknown> {
  return compact({
    defaultCreditDays: settings.defaultCreditDays,
    backdateLimitDays: settings.backdateLimitDays,
    sendWindowStart: settings.sendWindowStart,
    sendWindowEnd: settings.sendWindowEnd,
    digestTime: settings.digestTime,
    fallbackToSms: settings.fallbackToSms,
    maxRemindersPerCustomerPerDay: settings.maxRemindersPerCustomerPerDay,
    minReminderBalance: settings.minReminderBalance,
    collectorCanSeeAll: settings.collectorCanSeeAll,
    requireCollectionApproval: settings.requireCollectionApproval,
    enforceCreditLimit: settings.enforceCreditLimit,
    receiptsIgnoreOptOut: settings.receiptsIgnoreOptOut,
    skipFridayPrayer: settings.skipFridayJummah,
    staffReverseWindowMinutes: settings.staffReverseWindowMinutes,
  });
}

export function mapChecklist(body: unknown): SetupChecklist {
  const items = ((body ?? {}) as { items?: { key?: string; done?: boolean }[] }).items ?? [];
  const done = (key: string) => Boolean(items.find((item) => item.key === key)?.done);
  return {
    customersAdded: done("customersAdded"),
    openingBalances: done("openingBalances"),
    reminderRulesReviewed: done("reminderRulesReviewed"),
    testMessageSent: done("testMessageSent"),
    staffInvited: done("staffInvited"),
  };
}

export function mapStatementLink(body: unknown): StatementLink {
  const dto = (body ?? {}) as { token?: string; url?: string; expiresAtUtc?: string };
  const token = dto.token ?? "";
  let path = `/s/${token}`;
  if (dto.url?.startsWith("/")) path = dto.url;
  else if (dto.url?.startsWith("http")) {
    try {
      const url = new URL(dto.url);
      if (url.pathname.startsWith("/s/")) path = url.pathname;
    } catch {
      path = `/s/${token}`;
    }
  }
  return { token, path, expiresOn: dto.expiresAtUtc?.slice(0, 10) ?? "" };
}

/** View times (UTC ISO) from GET /customers/{id}/statement-link, newest first. */
export function mapStatementViews(body: unknown): string[] {
  const dto = (body ?? {}) as { recentViewsUtc?: string[] };
  return (dto.recentViewsUtc ?? []).filter((at) => typeof at === "string" && at.length > 0).map((at) => (/[zZ]|[+-]\d\d:\d\d$/.test(at) ? at : `${at}Z`));
}

interface PublicStatementWire {
  shopName?: string;
  shopPhone?: string | null;
  customerPhoneMasked?: string | null;
  overdueAmount?: string | number;
  entries?: { entryDate?: string; type?: string; amount?: string | number; note?: string | null; runningBalance?: string | number; direction?: string }[];
}

/** Bangla-first labels for the public page, which has no translation bundle for ledger codes. */
const PUBLIC_ENTRY_LABELS: Record<string, { bn: string; en: string }> = {
  creditSale: { bn: "বাকি", en: "Credit" },
  paymentReceived: { bn: "জমা", en: "Payment" },
  discount: { bn: "ছাড়", en: "Discount" },
  reversal: { bn: "সংশোধন", en: "Correction" },
  openingBalance: { bn: "আগের বাকি", en: "Opening balance" },
};

export function mapPublicStatement(body: unknown): PublicStatement {
  if (body && typeof body === "object" && "shopName" in body) return mapApiPublicStatement(body as PublicStatementWire & { customerName?: string; balance?: string | number; language?: string });
  const dto = (body ?? {}) as Partial<PublicStatement> & { entries?: PublicStatement["entries"] };
  return {
    businessName: dto.businessName ?? "",
    businessPhone: dto.businessPhone ?? "",
    logoText: dto.logoText ?? (dto.businessName ?? "").slice(0, 1),
    address: dto.address ?? "",
    customerName: dto.customerName ?? "",
    maskedPhone: dto.maskedPhone ?? "",
    balance: ledgerMoney(dto.balance),
    overdue: ledgerMoney(dto.overdue),
    language: asLanguage(dto.language),
    entries: (dto.entries ?? []).map((entry) => ({
      date: entry.date,
      label: entry.label,
      amount: ledgerMoney(entry.amount),
      direction: entry.direction === "Cr" ? "Cr" : "Dr",
      balanceAfter: ledgerMoney(entry.balanceAfter),
    })),
  };
}

function mapApiPublicStatement(dto: PublicStatementWire & { customerName?: string; balance?: string | number; language?: string }): PublicStatement {
  const language = asLanguage(dto.language);
  const name = dto.shopName ?? "";
  return {
    businessName: name,
    businessPhone: dto.shopPhone ?? "",
    logoText: name.slice(0, 1),
    address: "",
    customerName: dto.customerName ?? "",
    maskedPhone: dto.customerPhoneMasked ?? "",
    balance: ledgerMoney(dto.balance),
    overdue: ledgerMoney(dto.overdueAmount),
    language,
    entries: (dto.entries ?? []).map((entry) => ({
      date: entry.entryDate ?? "",
      label: [PUBLIC_ENTRY_LABELS[entry.type ?? ""]?.[language] ?? entry.type ?? "", entry.note].filter(Boolean).join(" · "),
      amount: ledgerMoney(entry.amount),
      direction: entry.direction === "Cr" ? "Cr" : "Dr",
      balanceAfter: ledgerMoney(entry.runningBalance),
    })),
  };
}

export function mapSessionRow(body: unknown): SessionDto {
  const dto = (body ?? {}) as { id?: string; deviceName?: string; platform?: string; createdAtUtc?: string; lastSeenAtUtc?: string; isCurrent?: boolean; current?: boolean };
  return {
    id: dto.id ?? "",
    deviceName: dto.deviceName ?? "",
    platform: dto.platform ?? "",
    createdAtUtc: dto.createdAtUtc ?? "",
    lastSeenAtUtc: dto.lastSeenAtUtc ?? "",
    current: Boolean(dto.isCurrent ?? dto.current),
  };
}

export function toBusinessBody(body: { name: string; nameBn?: string; businessType?: string; phone?: string; address?: string; defaultCreditDays?: number; language?: Language }): Record<string, unknown> {
  return {
    name: body.name,
    nameBn: body.nameBn || body.name,
    businessType: body.businessType || "retail",
    phone: body.phone || null,
    email: null,
    address: body.address || null,
    defaultCreditDays: body.defaultCreditDays ?? 7,
    defaultLanguage: body.language ?? "bn",
  };
}

/* ---------- Collections (backend docs/api/collections.md; amounts are integer paisa) ---------- */

type CollectWire = {
  customerId?: string;
  name?: string;
  area?: string | null;
  phoneE164?: string | null;
  balance?: number | string;
  overdue?: number | string;
  dpd?: number | null;
  reason?: string;
  priority?: number;
  promiseDate?: string | null;
};

export function mapCollectItem(body: unknown): CollectTodayItem {
  const dto = (body ?? {}) as CollectWire;
  const reason = dto.reason === "ptp" || dto.reason === "dueToday" ? dto.reason : "overdue";
  return {
    customerId: dto.customerId ?? "",
    name: dto.name ?? "",
    area: dto.area ?? "",
    phoneE164: dto.phoneE164 ?? "",
    balance: ledgerMoney(dto.balance),
    overdue: ledgerMoney(dto.overdue),
    dpd: typeof dto.dpd === "number" ? dto.dpd : null,
    reason,
    priority: dto.priority ?? 0,
    promiseDate: dto.promiseDate ?? undefined,
  };
}

/** `{ items: [...] }` from /collections/today and /collections/overdue, or a bare array. */
export function mapCollectList(body: unknown): CollectTodayItem[] {
  const items = Array.isArray(body) ? body : ((body as { items?: unknown[] } | null)?.items ?? []);
  return items.map(mapCollectItem);
}

const PTP_STATUS: Record<string, PtpStatus> = {
  open: "Open",
  kept: "Kept",
  partiallykept: "PartiallyKept",
  broken: "Broken",
  cancelled: "Cancelled",
};

export function toWirePtpStatus(status: string): string {
  return status ? status.charAt(0).toLowerCase() + status.slice(1) : status;
}

type PromiseWire = {
  id?: string;
  customerId?: string;
  customerName?: string;
  amount?: number | string;
  amountPaid?: number | string;
  promiseDate?: string;
  status?: string;
  channel?: string;
  note?: string | null;
  createdAtUtc?: string;
};

export function mapPromise(body: unknown): PromiseDto {
  const dto = (body ?? {}) as PromiseWire;
  const channel = dto.channel?.toLowerCase();
  return {
    id: dto.id ?? "",
    customerId: dto.customerId ?? "",
    customerName: dto.customerName ?? "",
    amount: ledgerMoney(dto.amount),
    amountPaid: ledgerMoney(dto.amountPaid),
    promiseDate: dto.promiseDate ?? "",
    status: PTP_STATUS[dto.status?.toLowerCase() ?? ""] ?? "Open",
    note: dto.note ?? undefined,
    channel: channel === "whatsapp" ? "WhatsApp" : channel === "visit" ? "visit" : "call",
    createdAtUtc: dto.createdAtUtc ?? "",
  };
}

export function toPromiseBody(body: Partial<PromiseInput>): Record<string, unknown> {
  return {
    customerId: body.customerId,
    amount: body.amount === undefined ? undefined : parseMoneyToPaisa(body.amount),
    promiseDate: body.promiseDate || undefined,
    channel: body.channel ? body.channel.toLowerCase() : undefined,
    note: body.note,
  };
}

type ContactWire = {
  id?: string;
  customerId?: string;
  channel?: string;
  outcome?: string;
  note?: string | null;
  atUtc?: string;
  user?: { name?: string } | null;
};

const CONTACT_CHANNEL: Record<string, ContactAttemptInput["channel"]> = { call: "Call", visit: "Visit", whatsapp: "WhatsApp" };
const CONTACT_OUTCOME: Record<string, ContactAttemptInput["outcome"]> = {
  promised: "Promised",
  paid: "Paid",
  notreachable: "NotReachable",
  disputed: "Disputed",
  refused: "Refused",
};

export function mapContactAttempt(body: unknown): ContactAttempt {
  const dto = (body ?? {}) as ContactWire;
  return {
    id: dto.id ?? "",
    customerId: dto.customerId ?? "",
    channel: CONTACT_CHANNEL[dto.channel?.toLowerCase() ?? ""] ?? "Call",
    outcome: CONTACT_OUTCOME[dto.outcome?.toLowerCase() ?? ""] ?? "NotReachable",
    note: dto.note ?? undefined,
    atUtc: dto.atUtc ?? "",
    userName: dto.user?.name ?? "",
  };
}

export function toContactBody(body: ContactAttemptInput): Record<string, unknown> {
  return { customerId: body.customerId, channel: body.channel.toLowerCase(), outcome: body.outcome.charAt(0).toLowerCase() + body.outcome.slice(1), note: body.note };
}

type AgingWire = {
  current?: number | string;
  b1_30?: number | string;
  b31_60?: number | string;
  b61_90?: number | string;
  b90?: number | string;
  overdue?: number | string;
  buckets?: { key?: string; amount?: number | string; customers?: number }[];
};

/** Backend aging (paisa) to the web shape. The web's first tab (০–৩০) is current plus 1–30 days. */
export function mapAging(body: unknown): PartyAging {
  const dto = (body ?? {}) as AgingWire;
  const paisa = (value: unknown) => parseMoneyToPaisa(ledgerMoney(value));
  const count = (key: string) => dto.buckets?.find((bucket) => bucket.key === key)?.customers ?? 0;
  const current = paisa(dto.current);
  const b1 = paisa(dto.b1_30);
  return {
    current: paisaToMoneyString(current),
    b1_30: paisaToMoneyString(b1),
    b31_60: ledgerMoney(dto.b31_60),
    b61_90: ledgerMoney(dto.b61_90),
    b90: ledgerMoney(dto.b90),
    overdue: ledgerMoney(dto.overdue),
    buckets: [
      // A customer can sit in both "current" and "1–30"; the larger count is the closest single number.
      { key: "b0_30", labelKey: "b0_30", amount: paisaToMoneyString(current + b1), customers: Math.max(count("current"), count("b1_30")) },
      { key: "b31_60", labelKey: "b31_60", amount: ledgerMoney(dto.b31_60), customers: count("b31_60") },
      { key: "b61_90", labelKey: "b61_90", amount: ledgerMoney(dto.b61_90), customers: count("b61_90") },
      { key: "b90", labelKey: "b90", amount: ledgerMoney(dto.b90), customers: count("b90") },
    ],
  };
}
