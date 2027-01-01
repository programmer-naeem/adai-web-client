import type { ApiClient } from "@/lib/api/client";
import {
  activeMembership,
  creditSaleBody,
  customerListQuery,
  mapAging,
  mapAgingFromSummary,
  mapCollectList,
  mapContactAttempt,
  mapPromise,
  toContactBody,
  toPromiseBody,
  toWirePtpStatus,
  mapChecklist,
  mapCustomer,
  mapCustomerPage,
  decimalMoney,
  mapDashboard,
  mapGroup,
  mapLedgerItem,
  mapLedgerPage,
  mapLedgerWrite,
  mapMe,
  mapPublicStatement,
  mapSession,
  mapSessionRow,
  mapStatementLink,
  mapStatementViews,
  mapTenant,
  mapTrends,
  mapMonthlyTrends,
  mapDuesReport,
  mapCollectionDays,
  mapCollectorRows,
  paymentBody,
  toBusinessBody,
  toCustomerBody,
  toSettingsBody,
  toTenantBody,
} from "@/lib/api/dto";
import { apiFetch, postJson, refreshSession } from "@/lib/api/http";
import { setAccessToken } from "@/lib/api/token";
import { ApiError } from "@/lib/problem";
import type {
  AdminInvoice,
  AdminPlan,
  AdminTenantDetail,
  AdminTenantSummary,
  AppNotification,
  ChannelRate,
  Holiday,
  AuditLog,
  BulkPreview,
  CashHandover,
  CollectorReportRow,
  DailyCollectionRow,
  DuesReportRow,
  ImportPreview,
  LedgerEntry,
  LedgerWriteResult,
  Member,
  MessageTemplate,
  OutboundMessage,
  Page,
  PendingCollection,
  ReminderRule,
  SubscriptionInfo,
  TemplatePreview,
  TimelineEvent,
  Wallet,
  WalletTransaction,
} from "@/lib/api/types";

const q = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

async function listOrPage<T>(path: string): Promise<T[]> {
  const data = await apiFetch<T[] | Page<T>>(path);
  return Array.isArray(data) ? data : data.items;
}

const DEVICE = { deviceName: "Aadai Web", platform: "Web" };

async function establish(body: unknown): Promise<import("@/lib/api/types").AuthResult> {
  let session = mapSession(body);
  setAccessToken(session.accessToken);
  if (!session.user.currentTenantId) {
    const membership = activeMembership(session);
    if (membership) {
      const switched = await postJson<unknown>("/auth/switch-tenant", { tenantId: membership.tenantId });
      session = mapSession(switched);
      setAccessToken(session.accessToken);
    }
  }
  return session;
}

async function createBusinessAndSwitch(body: Parameters<ApiClient["auth"]["createBusiness"]>[0], phone?: string) {
  const created = await postJson<{ id: string }>("/tenants", toBusinessBody({ ...body, phone: body.phone || phone }));
  const switched = await postJson<unknown>("/auth/switch-tenant", { tenantId: created.id });
  const session = mapSession(switched);
  setAccessToken(session.accessToken);
  return session;
}

let dashboardFlight: Promise<unknown> | null = null;

function loadDashboard(): Promise<unknown> {
  if (!dashboardFlight) {
    dashboardFlight = apiFetch<unknown>("/dashboard/summary").finally(() => {
      dashboardFlight = null;
    });
  }
  return dashboardFlight;
}

function authFailure(error: unknown, code: string): never {
  if (error instanceof ApiError && (error.status === 401 || error.status === 409)) {
    throw new ApiError(error.status, code, { title: error.message, rule: error.rule, errors: error.errors });
  }
  throw error;
}

/** Real HTTP client. Same interface as the mock; swap with NEXT_PUBLIC_API_MODE=real. */
export const realApi: ApiClient = {
  auth: {
    requestOtp: async (body) => {
      const sent = await postJson<{ expiresAtUtc?: string; resendAfterSeconds?: number }>("/auth/otp/request", body);
      const expires = sent.expiresAtUtc ? Math.max(0, Math.round((Date.parse(sent.expiresAtUtc) - Date.now()) / 1000)) : 300;
      return { expiresInSeconds: expires, retryAfterSeconds: sent.resendAfterSeconds ?? 60 };
    },
    verifyOtp: async (body) => {
      try {
        const verified = await postJson<{ ticket?: string | null; session?: unknown }>("/auth/otp/verify", { ...body, ...DEVICE });
        if (verified.session) return { auth: await establish(verified.session) };
        return { ticket: verified.ticket ?? undefined };
      } catch (error) {
        authFailure(error, "OTP_INVALID");
      }
    },
    signup: async (body) => {
      try {
        const raw = await postJson<unknown>("/auth/signup", { ticket: body.ticket, fullName: body.fullName, password: body.password || undefined, ...DEVICE });
        const session = await establish(raw);
        if (!body.businessName?.trim()) return session;
        return createBusinessAndSwitch({
          name: body.businessName,
          nameBn: body.businessNameBn,
          businessType: body.businessType,
          address: body.address,
          defaultCreditDays: body.defaultCreditDays,
          language: body.language,
          phone: session.user.phoneE164,
        });
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) authFailure(error, "CONFLICT");
        throw error;
      }
    },
    createBusiness: async (body) => createBusinessAndSwitch(body),
    login: async (body) => {
      try {
        return await establish(await postJson<unknown>("/auth/login", { ...body, ...DEVICE }));
      } catch (error) {
        authFailure(error, "BAD_CREDENTIALS");
      }
    },
    refresh: async () => {
      const session = await refreshSession();
      if (!session) throw new ApiError(401, "UNAUTHORIZED");
      return session;
    },
    logout: async () => {
      try {
        await postJson<void>("/auth/logout", {});
      } catch {
        /* the cookie clear still ends the browser session */
      }
      await fetch("/api/auth/logout", { method: "POST" });
      setAccessToken(null);
    },
    resetPassword: (body) => postJson<void>("/auth/password/reset", { ticket: body.ticket, newPassword: body.newPassword }),
    changePassword: (body) => postJson<void>("/auth/password/change", { currentPassword: body.current, newPassword: body.newPassword }),
    switchTenant: async (body) => establish(await postJson<unknown>("/auth/switch-tenant", body)),
    me: async () => mapMe(await apiFetch<unknown>("/me")),
    updateMe: async (body) => {
      await apiFetch("/me", { method: "PATCH", body: JSON.stringify(body) });
      return mapMe(await apiFetch<unknown>("/me"));
    },
    sessions: async () => (await apiFetch<unknown[]>("/me/sessions")).map(mapSessionRow),
    revokeSession: (id) => apiFetch<void>(`/me/sessions/${id}`, { method: "DELETE" }),
  },
  customers: {
    list: async (query) => mapCustomerPage(await apiFetch(`/customers${q(customerListQuery(query))}`)),
    get: async (id) => mapCustomer(await apiFetch(`/customers/${id}`)),
    create: async (body) => mapCustomer(await postJson("/customers", toCustomerBody(body, "create"))),
    update: async (id, body, rowVersion) =>
      mapCustomer(await apiFetch(`/customers/${id}`, { method: "PUT", body: JSON.stringify(toCustomerBody(body, "update")), headers: { "If-Match": rowVersion } })),
    remove: (id) => apiFetch<void>(`/customers/${id}`, { method: "DELETE" }),
    archive: async (id) => mapCustomer(await postJson(`/customers/${id}/archive`, {})),
    checkDuplicate: async (phone) => {
      const found = await apiFetch<{ duplicate?: boolean; customerId?: string | null }>(`/customers/check-duplicate${q({ phone })}`);
      return { duplicate: Boolean(found.duplicate), customerId: found.customerId ?? undefined };
    },
    groups: async () => (await apiFetch<unknown[]>("/party-groups")).map(mapGroup),
    ledger: async (id, query) =>
      mapLedgerPage(
        await apiFetch(`/customers/${id}/ledger${q({ page: query?.page, pageSize: query?.pageSize, from: query?.from, to: query?.to })}`),
        id,
      ),
    aging: async (id) => mapAging(await apiFetch(`/customers/${id}/aging`)),
    messages: (id) => listOrPage<OutboundMessage>(`/customers/${id}/messages`),
    // The API has no timeline route yet. Compose it from the ledger, promises, contact attempts, and statement views.
    timeline: async (id) => {
      const [ledger, promises, contacts, views] = await Promise.all([
        apiFetch(`/customers/${id}/ledger${q({ page: 1, pageSize: 50 })}`).then((page) => mapLedgerPage(page, id).items),
        apiFetch<unknown[]>(`/promises${q({ customerId: id })}`).then((rows) => rows.map(mapPromise)),
        apiFetch<unknown[]>(`/customers/${id}/contact-attempts`).then((rows) => rows.map(mapContactAttempt)),
        // Viewers may not read the share link; the timeline still loads without views.
        apiFetch<unknown>(`/customers/${id}/statement-link`).then(mapStatementViews).catch(() => [] as string[]),
      ]);
      const events: TimelineEvent[] = [
        ...ledger.map((entry) => ({ id: entry.id, at: entry.createdAtUtc, kind: "entry" as const, title: entry.documentNo || entry.entryType, detail: entry.note })),
        ...promises.map((promise) => ({ id: promise.id, at: promise.createdAtUtc, kind: "promise" as const, title: promise.status, detail: promise.note })),
        ...contacts.map((contact) => ({ id: contact.id, at: contact.atUtc, kind: "contact" as const, title: contact.outcome, detail: contact.note })),
        ...views.map((at, index) => ({ id: `view-${index}-${at}`, at, kind: "statement" as const, title: "viewed", detail: at })),
      ];
      return events.sort((a, b) => b.at.localeCompare(a.at));
    },
    setConsent: async (id, channel, status) =>
      mapCustomer(
        await apiFetch(`/customers/${id}/consent`, {
          method: "PUT",
          body: JSON.stringify({ channel: channel === "WhatsApp" ? "whatsapp" : "sms", status: status === "OptedIn" ? "optedIn" : "optedOut", source: "tenant" }),
        }),
      ),
    assignCollector: async (id, collectorId) => mapCustomer(await apiFetch(`/customers/${id}/collector`, { method: "PUT", body: JSON.stringify({ collectorId }) })),
    createStatementLink: async (id) => mapStatementLink(await postJson(`/customers/${id}/statement-link`, {})),
    revokeStatementLinks: async (id) => ((await postJson<{ revoked?: number }>(`/customers/${id}/statement-link/revoke`, {})).revoked ?? 0),
  },
  suppliers: {
    list: async (query) => mapCustomerPage(await apiFetch(`/suppliers${q({ search: query?.search, page: query?.page, pageSize: query?.pageSize })}`)),
    get: async (id) => mapCustomer(await apiFetch(`/suppliers/${id}`)),
    create: async (body) => mapCustomer(await postJson("/suppliers", { ...toCustomerBody(body, "create"), collectorId: undefined })),
    update: async (id, body, rowVersion) =>
      mapCustomer(await apiFetch(`/suppliers/${id}`, { method: "PUT", body: JSON.stringify(toCustomerBody(body, "update")), headers: { "If-Match": rowVersion } })),
    remove: (id) => apiFetch<void>(`/suppliers/${id}`, { method: "DELETE" }),
    ledger: async (id) => mapLedgerPage(await apiFetch(`/suppliers/${id}/ledger${q({ page: 1, pageSize: 100 })}`), id).items,
  },
  ledger: {
    creditSale: async (body, key) => mapLedgerWrite(await postJson(`/customers/${body.customerId}/credit-sales`, creditSaleBody(body.amount, body.note, body.dueDate, body.entryDate), key)),
    creditPurchase: async (body, key) =>
      mapLedgerWrite(await postJson(`/suppliers/${body.supplierId}/credit-purchases`, creditSaleBody(body.amount, body.note, body.dueDate, body.entryDate), key)),
    adjustment: (body, key) => postJson<LedgerWriteResult>("/ledger/adjustments", body, key),
    list: (query) => apiFetch<Page<LedgerEntry>>(`/ledger/entries${q({ from: query?.from, to: query?.to, type: query?.type, page: query?.page, pageSize: query?.pageSize })}`),
    get: async (id) => mapLedgerItem(await apiFetch(`/ledger-entries/${id}`)),
    patchNote: (id, note) => apiFetch<LedgerEntry>(`/ledger/entries/${id}`, { method: "PATCH", body: JSON.stringify({ note }) }),
    reverse: async (id, body, key) => mapLedgerWrite(await postJson(`/ledger-entries/${id}/reverse`, { reason: body.reason }, key)),
    correct: (id, body, key) => postJson<LedgerWriteResult>(`/ledger/entries/${id}/correct`, body, key),
  },
  payments: {
    receive: async (body, key) => mapLedgerWrite(await postJson(`/customers/${body.customerId}/payments`, paymentBody(body.amount, body.method, body.note, body.entryDate), key)),
    make: async (body, key) =>
      mapLedgerWrite(await postJson(`/suppliers/${body.supplierId}/payments`, paymentBody(body.amount, body.method, body.note, body.entryDate), key)),
    allocationPreview: async () => [],
  },
  collections: {
    today: async () => mapCollectList(await apiFetch("/collections/today")),
    overdue: async (bucket) => mapCollectList(await apiFetch(`/collections/overdue${q({ bucket: bucket === "b0_30" ? "b1_30" : bucket })}`)),
    promises: async (status) => (await apiFetch<unknown[]>(`/promises${q({ status: status ? toWirePtpStatus(status) : undefined })}`)).map(mapPromise),
    createPromise: async (body) => mapPromise(await postJson("/promises", toPromiseBody(body))),
    updatePromise: async (id, body) => {
      const wire = toPromiseBody(body);
      const update = { amount: wire.amount, promiseDate: wire.promiseDate, note: wire.note };
      return mapPromise(await apiFetch(`/promises/${id}`, { method: "PUT", body: JSON.stringify(update) }));
    },
    cancelPromise: async (id, reason) => mapPromise(await postJson(`/promises/${id}/cancel`, { reason })),
    logContact: async (body) => mapContactAttempt(await postJson("/contact-attempts", toContactBody(body))),
    pending: () => apiFetch<PendingCollection[]>("/pending-collections"),
    submitPending: (body) => postJson<PendingCollection>("/pending-collections", body),
    approvePending: (id) => postJson<LedgerWriteResult>(`/pending-collections/${id}/approve`, {}),
    rejectPending: (id, reason) => postJson<PendingCollection>(`/pending-collections/${id}/reject`, { reason }),
    handovers: () => apiFetch<CashHandover[]>("/cash-handovers"),
    submitHandover: (body) => postJson<CashHandover>("/cash-handovers", body),
    confirmHandover: (id, body) => postJson<CashHandover>(`/cash-handovers/${id}/confirm`, body),
  },
  reminders: {
    templates: (filter) => listOrPage<MessageTemplate>(`/message-templates${q({ channel: filter?.channel, language: filter?.language })}`),
    updateTemplate: (id, body) => apiFetch<MessageTemplate>(`/message-templates/${id}`, { method: "PUT", body: JSON.stringify({ body }) }),
    preview: (body) => postJson<TemplatePreview>("/message-templates/preview", body),
    send: (body, key) => postJson<OutboundMessage>("/messages", body, key),
    bulkPreview: (body) => postJson<BulkPreview>("/messages/bulk/preview", body),
    bulkSend: (body, key) => postJson<{ batchId: string; sent: number }>("/messages/bulk", body, key),
    messages: (query) => listOrPage<OutboundMessage>(`/messages${q({ status: query?.status })}`),
    retry: (id) => postJson<OutboundMessage>(`/messages/${id}/retry`, {}),
    rules: () => listOrPage<ReminderRule>("/reminder-rules"),
    updateRule: (id, patch) => apiFetch<ReminderRule>(`/reminder-rules/${id}`, { method: "PUT", body: JSON.stringify(patch) }),
    simulate: (date) => apiFetch<{ customerId: string; name: string; ruleCode: string; templateKey: string }[]>(`/reminder-rules/simulate${q({ date })}`),
    wallet: () => apiFetch<Wallet>("/wallet"),
    walletTransactions: () => listOrPage<WalletTransaction>("/wallet/transactions"),
    setThreshold: (amount) => apiFetch<Wallet>("/wallet/threshold", { method: "PUT", body: JSON.stringify({ amount }) }),
  },
  reports: {
    summary: async () => {
      const [wire, tenant] = await Promise.all([loadDashboard(), apiFetch<unknown>("/tenant").catch(() => null)]);
      const profile = tenant ? mapTenant(tenant) : null;
      return mapDashboard(wire, {
        businessName: profile?.nameBn || profile?.name || "",
        walletBalance: tenant ? decimalMoney((tenant as { walletBalance?: unknown }).walletBalance) : "0.00",
      });
    },
    aging: async () => {
      try {
        return mapAging(await apiFetch("/dashboard/aging"));
      } catch (error) {
        // An API from before collections (ADR-0008) only has the summary.
        if (error instanceof ApiError && error.status === 404) return mapAgingFromSummary(await loadDashboard());
        throw error;
      }
    },
    trends: async () => mapTrends(await loadDashboard()),
    monthlyTrends: async (months = 6) => mapMonthlyTrends(await apiFetch(`/dashboard/trends${q({ months: String(months) })}`)),
    dues: async (query) => mapDuesReport(await apiFetch(`/reports/dues-by-customer${q({ collectorId: query?.collectorId })}`)),
    collections: async (query) => mapCollectionDays(await apiFetch(`/reports/collections${q({ from: query?.from, to: query?.to })}`)),
    collectors: async (query) => mapCollectorRows(await apiFetch(`/reports/collections${q({ groupBy: "collector", from: query?.from, to: query?.to })}`)),
    exportCsv: (report) => apiFetch<string>(`/reports/${report}/export${q({ format: "csv" })}`),
  },
  settings: {
    tenant: async () => mapTenant(await apiFetch("/tenant")),
    updateTenant: async (body) => mapTenant(await apiFetch("/tenant", { method: "PUT", body: JSON.stringify(toTenantBody(body)) })),
    updateSettings: async (body) => {
      const current = await realApi.settings.tenant();
      return mapTenant(await apiFetch("/tenant/settings", { method: "PUT", body: JSON.stringify(toSettingsBody({ ...current.settings, ...body })) }));
    },
    periodLock: async (date) => mapTenant(await postJson("/tenant/period-lock", { lockedUntilDate: date })),
    checklist: async () => mapChecklist(await apiFetch("/tenant/setup-checklist")),
    subscription: () => apiFetch<SubscriptionInfo>("/subscription"),
    recordManualPayment: () => postJson<SubscriptionInfo>("/subscription/manual-payment", {}),
    resetDemo: () => Promise.reject(new Error("RESET_DEMO_MOCK_ONLY")),
    importPreview: (csv) => postJson<ImportPreview>("/imports", { csv }),
    importCommit: (id) => postJson<{ created: number }>(`/imports/${id}/commit`, {}),
    importErrorReport: (id) => apiFetch<string>(`/imports/${id}/errors`),
  },
  staff: {
    list: () => listOrPage<Member>("/members"),
    invite: (body) => postJson<Member>("/members/invitations", body),
    update: (id, body) => apiFetch<Member>(`/members/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id) => apiFetch<void>(`/members/${id}`, { method: "DELETE" }),
  },
  statements: {
    publicGet: async (token) => mapPublicStatement(await apiFetch(`/public/statements/${token}`)),
    optOut: (token) => postJson<void>(`/public/statements/${token}/opt-out`, {}),
  },
  notifications: {
    list: () => listOrPage<AppNotification>("/notifications"),
    markRead: (id) => postJson<void>(`/notifications/${id}/read`, {}),
    markAllRead: () => postJson<void>("/notifications/read-all", {}),
  },
  audit: {
    list: () => listOrPage<AuditLog>("/audit-logs"),
  },
  admin: {
    tenants: () => listOrPage<AdminTenantSummary>("/admin/tenants"),
    tenant: (id) => apiFetch<AdminTenantDetail>(`/admin/tenants/${id}`),
    createTenant: (body) => postJson<AdminTenantDetail>("/admin/tenants", body),
    setStatus: (id, status) => apiFetch<AdminTenantDetail>(`/admin/tenants/${id}/status`, { method: "PUT", body: JSON.stringify({ status }) }),
    setSubscription: (id, planId) => apiFetch<AdminTenantDetail>(`/admin/tenants/${id}/subscription`, { method: "PUT", body: JSON.stringify({ planId }) }),
    createInvoice: (tenantId, body) => postJson<AdminInvoice>(`/admin/tenants/${tenantId}/invoices`, body),
    invoices: () => listOrPage<AdminInvoice>("/admin/invoices"),
    markInvoicePaid: (id) => postJson<AdminInvoice>(`/admin/invoices/${id}/mark-paid`, {}),
    topUpWallet: (tenantId, amount) => postJson<{ balance: string }>(`/admin/tenants/${tenantId}/wallet/topup`, { amount }),
    plans: () => listOrPage<AdminPlan>("/admin/plans"),
    createPlan: (body) => postJson<AdminPlan>("/admin/plans", body),
    updatePlan: (id, body) => apiFetch<AdminPlan>(`/admin/plans/${id}`, { method: "PUT", body: JSON.stringify(body) }),
    deletePlan: (id) => apiFetch<void>(`/admin/plans/${id}`, { method: "DELETE" }),
    channelRates: () => listOrPage<ChannelRate>("/admin/channel-rates"),
    updateChannelRate: (id, pricePerSegment) => apiFetch<ChannelRate>(`/admin/channel-rates/${id}`, { method: "PUT", body: JSON.stringify({ pricePerSegment }) }),
    holidays: () => listOrPage<Holiday>("/admin/holidays"),
    createHoliday: (body) => postJson<Holiday>("/admin/holidays", body),
    deleteHoliday: (id) => apiFetch<void>(`/admin/holidays/${id}`, { method: "DELETE" }),
  },
};
