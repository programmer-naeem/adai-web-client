import { expect, test } from "@playwright/test";

test("archive, delete, groups, and setup checklist in mock mode", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.evaluate(() => window.localStorage.clear());
  await page.getByTestId("login-phone").fill("01711345678");
  await page.getByTestId("login-password").fill("aadai123");
  await page.getByTestId("login-submit").click();
  await expect(page).toHaveURL(/dashboard/);

  await page.goto("/customers/cus_karim");
  await page.getByTestId("customer-delete").click();
  await expect(page.getByRole("status")).toContainText("বাকি থাকলে মুছা যাবে না");
  await expect(page).toHaveURL(/customers\/cus_karim/);

  await page.goto("/customers/cus_salma");
  await page.getByRole("button", { name: "আর্কাইভ" }).click();
  await expect(page.getByRole("status")).toContainText("কাস্টমার আর্কাইভ হয়েছে");
  await page.getByTestId("customer-delete").click();
  await expect(page).toHaveURL(/\/customers$/);

  await page.getByTestId("customer-add").click();
  const group = page.getByLabel("গ্রুপ");
  await expect(group).toBeVisible();
  await expect(group.getByRole("option", { name: "কোনো দল নয়" })).toBeAttached();

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "সেটআপ তালিকা" })).toBeVisible();
  await expect(page.getByText("একজন কাস্টমার যোগ করুন")).toBeVisible();
  await expect(page.getByText("হয়ে গেছে").first()).toBeVisible();
});
