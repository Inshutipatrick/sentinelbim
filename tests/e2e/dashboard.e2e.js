/**
 * SentinelBIM — E2E Tests: Dashboard Navigation
 * Tests that clicking KPI cards navigates to correct pages,
 * and that RBAC restricts pages correctly by role.
 * Run with Playwright: npx playwright test tests/e2e/
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
const { test, expect } = require('@playwright/test');

const BASE_URL = process.env.E2E_URL || 'http://localhost:3000';

async function login(page, role = 'admin') {
  await page.goto(BASE_URL);
  await page.selectOption('#li-role', role);
  await page.click('button.btnp');
  await page.waitForSelector('#page-dashboard.active', { timeout: 5000 });
}

test.describe('Dashboard KPI card navigation', () => {
  test.beforeEach(async ({ page }) => { await login(page, 'admin'); });

  test('Total Workers card navigates to workers page', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'workers\'"]');
    await expect(page.locator('#page-workers')).toHaveClass(/active/);
  });

  test('Critical Alerts card navigates to alerts page', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'alerts\'"]');
    await expect(page.locator('#page-alerts')).toHaveClass(/active/);
  });

  test('WS Messages card navigates to websocket page', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'websocket\'"]');
    await expect(page.locator('#page-websocket')).toHaveClass(/active/);
  });

  test('Digital Twin card navigates to digital twin page', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'digitaltwin\'"]');
    await expect(page.locator('#page-digitaltwin')).toHaveClass(/active/);
  });
});

test.describe('RBAC — Engineer role restrictions', () => {
  test.beforeEach(async ({ page }) => { await login(page, 'engineer'); });

  test('engineer sees locked KPI cards for safety-only pages', async ({ page }) => {
    const alertsCard = page.locator('[onclick*="goRoleAware(\'alerts\'"]');
    await expect(alertsCard).toHaveClass(/kpi-locked/);
  });

  test('engineer clicking locked card shows access toast', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'alerts\'"]');
    await expect(page.locator('#sb-access-toast')).toBeVisible();
    await expect(page.locator('#sb-access-toast')).toContainText('not available');
  });

  test('engineer can access BIM viewer', async ({ page }) => {
    await page.click('#nav-bim');
    await expect(page.locator('#page-bim')).toHaveClass(/active/);
  });
});

test.describe('RBAC — Safety Officer role', () => {
  test.beforeEach(async ({ page }) => { await login(page, 'safety'); });

  test('safety officer can access workers page', async ({ page }) => {
    await page.click('[onclick*="goRoleAware(\'workers\'"]');
    await expect(page.locator('#page-workers')).toHaveClass(/active/);
  });

  test('safety officer cannot access user management', async ({ page }) => {
    // Nav item should be hidden
    const umNav = page.locator('#nav-usermgmt');
    await expect(umNav).toBeHidden();
  });
});

test.describe('Role pill and notification bell', () => {
  test('admin role pill shows "Administrator"', async ({ page }) => {
    await login(page, 'admin');
    await expect(page.locator('#role-pill')).toContainText('Administrator');
    await expect(page.locator('#role-pill')).toHaveClass(/rp-admin/);
  });

  test('notification bell navigates to alerts on click', async ({ page }) => {
    await login(page, 'admin');
    await page.click('#notif-bell');
    await expect(page.locator('#page-alerts')).toHaveClass(/active/);
  });

  test('topbar clock is visible and ticking', async ({ page }) => {
    await login(page, 'admin');
    const clock = page.locator('#topbar-clock');
    await expect(clock).toBeVisible();
    const t1 = await clock.textContent();
    await page.waitForTimeout(1100);
    const t2 = await clock.textContent();
    expect(t1).not.toBe(t2);
  });
});
