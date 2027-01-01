import { describe, expect, it } from "vitest";
import {
  creditSaleBody,
  customerListQuery,
  toCustomerBody,
  knownFieldCode,
  ledgerMoney,
  mapAging,
  mapCollectList,
  mapContactAttempt,
  mapPromise,
  toContactBody,
  toPromiseBody,
  toWirePtpStatus,
  mapChecklist,
  mapCustomer,
  mapCustomerPage,
  mapDashboard,
  mapMonthlyTrends,
  mapDuesReport,
  mapCollectionDays,
  mapCollectorRows,
  mapPublicStatement,
  mapStatementViews,
  mapLedgerItem,
  mapSession,
  mapStatementLink,
  mapTenant,
  normalizeFieldErrors,
  paymentBody,
  toLedgerWire,
} from "@/lib/api/dto";
import type { LedgerEntry } from "@/lib/api/types";

const session = {
  tokenType: "Bearer",
  accessToken: "access",
  expiresIn: 900,
  refreshToken: "refresh",
  user: { id: "user-1", phone: "+8801711111111", fullName: "Karim", email: null, preferredLanguage: "bn" },
  memberships: [
    { membershipId: "mem-1", tenantId: "tenant-1", tenantName: "Karim Traders", role: "Owner", isActive: true },
  ],
  tenantId: null,
};

describe("session mapping", () => {
  it("keeps a signed-in user without a selected shop", () => {
    const mapped = mapSession(session);
    expect(mapped.accessToken).toBe("access");
    expect(mapped.refreshToken).toBe("refresh");
    expect(mapped.user.currentTenantId).toBe("");
    expect(mapped.user.phoneE164).toBe("+8801711111111");
    expect(mapped.user.memberships[0]).toMatchObject({ id: "mem-1", tenantNameBn: "Karim Traders", role: "Owner" });
    expect(mapped.user.permissions).toEqual([]);
  });

  it("uses the membership role after switch-tenant", () => {
    const mapped = mapSession({ ...session, tenantId: "tenant-1" });
    expect(mapped.user.currentTenantId).toBe("tenant-1");
    expect(mapped.user.role).toBe("Owner");
    expect(mapped.user.permissions).toContain("settings.manage");
  });
});

describe("customer mapping", () => {
  it("maps a list row and prefers the ETag over version", () => {
    const page = mapCustomerPage({
      items: [
        {
          id: "c1",
          code: "C-000001",
          name: "Karim Uddin",
          nameBn: "করিম উদ্দিন",
          phone: "+8801711111111",
          area: "মিরপুর",
          currentBalance: "1500.00",
          overdue: true,
          version: "list-version",
        },
      ],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      totalPages: 1,
    });
    expect(page.totalCount).toBe(1);
    expect(page.items[0]).toMatchObject({
      name: "করিম উদ্দিন",
      nameEn: "Karim Uddin",
      phoneE164: "+8801711111111",
      balance: "1500.00",
      status: "overdue",
      rowVersion: "list-version",
    });
    const detail = mapCustomer({ ...page.items[0], version: "stale", id: "c1", name: "Karim Uddin", nameBn: "করিম উদ্দিন", phone: "+8801711111111", currentBalance: "1500.00" }, 'W/"fresh"');
    expect(detail.rowVersion).toBe("fresh");
  });

  it("builds the list query the backend expects", () => {
    expect(customerListQuery({ search: "করিম", filter: "overdue", sort: "balance", page: 2 })).toMatchObject({
      search: "করিম",
      overdue: true,
      sort: "balance:desc",
      page: 2,
    });
    expect(customerListQuery({ filter: "settled" }).maxBalance).toBe("0.00");
  });

  it("writes the Bangla name as nameBn and keeps the English name", () => {
    expect(toCustomerBody({ name: "করিম উদ্দিন", nameEn: "Karim Uddin", phone: "01711111111" }, "update")).toMatchObject({
      name: "Karim Uddin",
      nameBn: "করিম উদ্দিন",
      groupId: null,
    });
  });
});

describe("problem fields", () => {
  it("turns ProblemDetails errors into translation codes", () => {
    expect(normalizeFieldErrors({ Phone: ["Not a mobile number"], sendWindowEnd: ["End must be after start"] })).toEqual({
      phone: ["PHONE_INVALID"],
      sendWindowEnd: ["WINDOW_ORDER"],
    });
    expect(knownFieldCode("password", "Password must be at least 8 characters")).toBe("PASSWORD_SHORT");
  });
});

describe("ledger and dashboard money", () => {
  const entry: LedgerEntry = {
    id: "e1",
    partyId: "c1",
    entryType: "CreditSale",
    direction: "Dr",
    amount: "1500.00",
    entryDate: "2026-12-01",
    documentNo: "CS-0001",
    sequenceNo: 4,
    balanceAfter: "1500.00",
    note: "চাল",
    isReversed: false,
    createdAtUtc: "2026-12-01T06:00:00Z",
    createdByName: "Karim",
    paymentMethod: "Bkash",
  };

  it("sends integer paisa and reads paisa or a decimal string", () => {
    expect(creditSaleBody("1500.00", "চাল", "2026-12-08", "2026-12-01")).toEqual({
      amount: 150_000,
      note: "চাল",
      dueDate: "2026-12-08",
      entryDate: "2026-12-01",
    });
    expect(paymentBody("300.00", "Bkash", "নগদ", "2026-12-02").method).toBe("bKash");
    expect(ledgerMoney(150_000)).toBe("1500.00");
    expect(ledgerMoney("1500.00")).toBe("1500.00");
  });

  it("round-trips a ledger row through the wire shape", () => {
    const wire = toLedgerWire(entry);
    expect(wire).toMatchObject({
      type: "CreditSale",
      amount: 150_000,
      method: "bKash",
      runningBalance: 150_000,
      recordedBy: { name: "Karim" },
    });
    expect(mapLedgerItem(wire, "c1")).toMatchObject({
      documentNo: "CS-0001",
      direction: "Dr",
      amount: "1500.00",
      balanceAfter: "1500.00",
      paymentMethod: "Bkash",
      createdByName: "Karim",
      sequenceNo: 4,
    });
    const fromApi = mapLedgerItem({
      id: "e2",
      entryDate: "2026-12-02",
      createdAt: "2026-12-02T06:00:00Z",
      type: "PaymentReceived",
      amount: 30_000,
      method: "bKash",
      note: "জমা",
      runningBalance: 120_000,
      recordedBy: { id: "u1", name: "Karim" },
      reversedByEntryId: null,
      reversesEntryId: null,
    }, "c1");
    expect(fromApi).toMatchObject({ entryType: "PaymentReceived", direction: "Cr", amount: "300.00", balanceAfter: "1200.00", isReversed: false });
  });

  it("maps the dashboard contract onto the screen summary", () => {
    const summary = mapDashboard({
      totalReceivable: 200_000,
      todayCollected: "40.00",
      todayCreditGiven: 10_000,
      overdueAmount: 50_000,
      overdueCustomers: 2,
      customersWithDue: 5,
      last7Days: [{ date: "2026-12-01", credit: 10_000, collected: 4_000 }],
      topDebtors: [{ customerId: "c1", name: "করিম", balance: 150_000 }],
    }, { businessName: "করিম স্টোর", businessDate: "2026-12-02" });
    expect(summary).toMatchObject({
      receivable: "2000.00",
      collectedToday: "40.00",
      overdue: "500.00",
      businessName: "করিম স্টোর",
      businessDate: "2026-12-02",
    });
  });
});

describe("tenant, checklist, statement", () => {
  it("maps the tenant profile and settings flags", () => {
    const tenant = mapTenant({
      id: "t1",
      name: "Karim Store",
      nameBn: "করিম স্টোর",
      phone: "+8801711111111",
      subscriptionStatus: "Trial",
      trialEndsAtUtc: "2026-12-16T00:00:00Z",
      settings: { defaultCreditDays: 7, skipFridayPrayer: true, minReminderBalance: "100.00", sendWindowStart: "10:00", sendWindowEnd: "20:00" },
    });
    expect(tenant.nameBn).toBe("করিম স্টোর");
    expect(tenant.status).toBe("Trial");
    expect(tenant.trialEndsOn).toBe("2026-12-16");
    expect(tenant.settings.skipFridayJummah).toBe(true);
    expect(tenant.settings.minReminderBalance).toBe("100.00");
  });

  it("maps checklist flags and statement links", () => {
    expect(mapChecklist({
      complete: false,
      items: [
        { key: "customersAdded", done: true },
        { key: "openingBalances", done: false },
        { key: "reminderRulesReviewed", done: true },
        { key: "testMessageSent", done: false },
        { key: "staffInvited", done: false },
      ],
    })).toEqual({
      customersAdded: true,
      openingBalances: false,
      reminderRulesReviewed: true,
      testMessageSent: false,
      staffInvited: false,
    });
    expect(mapStatementLink({ token: "abc", url: "https://localhost:57679/public/statements/abc" }).path).toBe("/s/abc");
  });
});

describe("collections wire (backend docs/api/collections.md)", () => {
  it("maps collect-today rows from paisa and keeps the reason", () => {
    const rows = mapCollectList({
      date: "2026-12-09",
      items: [
        { customerId: "c1", name: "Karim", area: null, phoneE164: "+8801711111111", balance: 90_000, overdue: 2_550, dpd: 31, reason: "ptp", priority: 3, promiseDate: "2026-12-09" },
        { customerId: "c2", name: "Rahim", balance: 500, overdue: 0, dpd: null, reason: "dueToday", priority: 2 },
      ],
    });
    expect(rows[0]).toMatchObject({ customerId: "c1", area: "", balance: "900.00", overdue: "25.50", dpd: 31, reason: "ptp", promiseDate: "2026-12-09" });
    expect(rows[1]).toMatchObject({ reason: "dueToday", dpd: null, promiseDate: undefined });
  });

  it("maps promise status, channel, and amounts, and sends paisa back", () => {
    const promise = mapPromise({ id: "p1", customerId: "c1", customerName: "Karim", amount: 50_000, amountPaid: 20_000, promiseDate: "2026-12-10", status: "partiallyKept", channel: "whatsapp", createdAtUtc: "2026-12-09T05:00:00Z" });
    expect(promise).toMatchObject({ status: "PartiallyKept", channel: "WhatsApp", amount: "500.00", amountPaid: "200.00" });
    expect(mapPromise({ status: "kept", channel: "visit" })).toMatchObject({ status: "Kept", channel: "visit" });
    expect(toPromiseBody({ customerId: "c1", amount: "500.50", promiseDate: "2026-12-10", channel: "WhatsApp" })).toEqual({ customerId: "c1", amount: 50_050, promiseDate: "2026-12-10", channel: "whatsapp", note: undefined });
    expect(toWirePtpStatus("PartiallyKept")).toBe("partiallyKept");
  });

  it("maps contact attempts both ways", () => {
    expect(toContactBody({ customerId: "c1", channel: "WhatsApp", outcome: "NotReachable", note: "off" })).toEqual({ customerId: "c1", channel: "whatsapp", outcome: "notReachable", note: "off" });
    expect(mapContactAttempt({ id: "a1", customerId: "c1", channel: "call", outcome: "notReachable", atUtc: "2026-12-09T05:00:00Z", user: { name: "Mahbub" } })).toMatchObject({ channel: "Call", outcome: "NotReachable", userName: "Mahbub" });
  });

  it("maps aging buckets and folds current into the first tab", () => {
    const aging = mapAging({
      current: 10_000,
      b1_30: 5_000,
      b31_60: 0,
      b61_90: 100,
      b90: 2_550,
      overdue: 7_650,
      buckets: [
        { key: "current", amount: 10_000, customers: 2 },
        { key: "b1_30", amount: 5_000, customers: 1 },
        { key: "b31_60", amount: 0, customers: 0 },
        { key: "b61_90", amount: 100, customers: 1 },
        { key: "b90", amount: 2_550, customers: 1 },
      ],
    });
    expect(aging).toMatchObject({ current: "100.00", b1_30: "50.00", b90: "25.50", overdue: "76.50" });
    expect(aging.buckets[0]).toEqual({ key: "b0_30", labelKey: "b0_30", amount: "150.00", customers: 2 });
    expect(aging.buckets[3]).toEqual({ key: "b90", labelKey: "b90", amount: "25.50", customers: 1 });
  });
});

describe("ledger entry types from the API", () => {
  it("accepts the API's camelCase codes, including supplier rows", () => {
    expect(mapLedgerItem({ id: "e1", type: "paymentReceived", amount: 100, runningBalance: 0 }).entryType).toBe("PaymentReceived");
    expect(mapLedgerItem({ id: "e2", type: "creditPurchase", amount: 100, runningBalance: -100 })).toMatchObject({ entryType: "CreditPurchase", direction: "Cr", balanceAfter: "-1.00" });
    expect(mapLedgerItem({ id: "e3", type: "paymentMade", method: "bank", amount: 100, runningBalance: 0 })).toMatchObject({ entryType: "PaymentMade", direction: "Dr" });
    expect(mapLedgerItem({ id: "e4", type: "reversal", amount: 100, runningBalance: 0 }).entryType).toBe("Reversal");
  });
});

describe("dashboard extension", () => {
  it("reads payable, month collected, promises today and wallet from the API", () => {
    const summary = mapDashboard(
      { totalReceivable: 300000, totalPayable: 200000, monthCollected: 250000, promisesDueToday: 2, walletBalance: 4550, walletLow: true, last7Days: [] },
      { payable: "9.00", walletBalance: "1.00" },
    );
    expect(summary.payable).toBe("2000.00");
    expect(summary.collectedThisMonth).toBe("2500.00");
    expect(summary.ptpDueToday).toBe(2);
    expect(summary.walletBalance).toBe("45.50");
    expect(summary.walletLow).toBe(true);
  });

  it("keeps the old fallbacks for an API without the new fields", () => {
    const summary = mapDashboard({ totalReceivable: 100, last7Days: [{ date: "2026-12-01", collected: 500 }] }, { payable: "9.00" });
    expect(summary.payable).toBe("9.00");
    expect(summary.collectedThisMonth).toBe("5.00");
    expect(summary.ptpDueToday).toBe(0);
  });

  it("maps monthly trends in paisa to money strings", () => {
    expect(mapMonthlyTrends({ months: [{ month: "2026-11", credit: 500000, collected: 10000, outstanding: 590000 }] })).toEqual([
      { month: "2026-11", credit: "5000.00", collected: "100.00", outstanding: "5900.00" },
    ]);
    expect(mapMonthlyTrends(null)).toEqual([]);
  });
});

describe("statement link from the API", () => {
  it("maps the API public statement to the page shape", () => {
    const page = mapPublicStatement({
      shopName: "করিম স্টোর",
      customerName: "Fatema",
      balance: 150000,
      overdue: true,
      overdueDays: 3,
      overdueAmount: 150000,
      shopPhone: "+8801711000000",
      customerPhoneMasked: "+880171****670",
      optedOut: false,
      language: "bn",
      entries: [{ entryDate: "2026-12-01", type: "creditSale", amount: 150000, method: null, note: "চাল", runningBalance: 150000, direction: "Dr" }],
    });
    expect(page.businessName).toBe("করিম স্টোর");
    expect(page.businessPhone).toBe("+8801711000000");
    expect(page.maskedPhone).toBe("+880171****670");
    expect(page.balance).toBe("1500.00");
    expect(page.overdue).toBe("1500.00");
    expect(page.entries[0]).toEqual({ date: "2026-12-01", label: "বাকি · চাল", amount: "1500.00", direction: "Dr", balanceAfter: "1500.00" });
  });

  it("keeps the expiry date and reads view times as UTC", () => {
    expect(mapStatementLink({ token: "abc", path: "/api/v1/public/statements/abc", expiresAtUtc: "2027-01-29T10:00:00Z" })).toEqual({ token: "abc", path: "/s/abc", expiresOn: "2027-01-29" });
    expect(mapStatementViews({ recentViewsUtc: ["2026-12-30T10:00:00", "2026-12-29T09:00:00Z"] })).toEqual(["2026-12-30T10:00:00Z", "2026-12-29T09:00:00Z"]);
    expect(mapStatementViews(null)).toEqual([]);
  });
});

describe("reports from the API", () => {
  it("maps dues, days and collectors from paisa", () => {
    expect(mapDuesReport({ items: [{ customerId: "c1", name: "Late", phoneE164: null, area: "Mirpur", balance: 300000, overdue: 300000, dpd: 12 }] })).toEqual([
      { customerId: "c1", name: "Late", phoneE164: "", area: "Mirpur", balance: "3000.00", overdue: "3000.00", dpd: 12 },
    ]);
    expect(mapCollectionDays({ days: [{ date: "2026-12-30", count: 2, amount: 230000 }] })).toEqual([{ date: "2026-12-30", count: 2, amount: "2300.00" }]);
    expect(mapCollectorRows({ collectors: [{ collectorId: "u1", name: "Test", role: "Owner", count: 2, amount: 230000 }] })).toEqual([
      { collectorId: "u1", name: "Test", role: "Owner", count: 2, amount: "2300.00" },
    ]);
  });
});
