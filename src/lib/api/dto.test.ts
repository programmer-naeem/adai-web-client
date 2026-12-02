import { describe, expect, it } from "vitest";
import {
  creditSaleBody,
  customerListQuery,
  toCustomerBody,
  knownFieldCode,
  ledgerMoney,
  mapChecklist,
  mapCustomer,
  mapCustomerPage,
  mapDashboard,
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
