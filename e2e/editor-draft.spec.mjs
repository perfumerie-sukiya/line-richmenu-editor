import { expect, test } from "@playwright/test";

test("restores a draft after registering a LINE channel and reloading", async ({ baseURL, context, page }) => {
  const accessToken = "mock-channel-token";
  const channel = { basicId: "@e2e", displayName: "テスト用チャネル" };
  const draftName = "テスト用リッチメニュー";
  const editorOrigin = new URL(baseURL).origin;

  // Workbox skips registration when the Service Worker API is unavailable.
  await context.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
  });

  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== editorOrigin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();

    if (
      url.pathname === "/api/line" &&
      request.method() === "GET" &&
      url.searchParams.get("target") === "api.line.me/v2/bot/info" &&
      request.headers().authorization === `Bearer ${accessToken}`
    ) {
      return route.fulfill({ json: channel });
    }

    return route.abort();
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Botアカウントを追加", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("チャネルアクセストークン").fill(accessToken);
  await dialog.getByRole("button", { name: "追加", exact: true }).click();

  const channelButton = page.getByRole("button", { name: channel.displayName, exact: true });
  await channelButton.click({ button: "right" });
  await page.getByRole("menuitem", { name: "新しいリッチメニュー", exact: true }).click();
  const nameField = page.getByRole("textbox", { name: "メニュー名" });
  await nameField.fill(draftName);
  // The drawer reads this name from IndexedDB once the draft is saved.
  await expect(page.getByText(draftName, { exact: true })).toBeVisible();

  await page.reload();

  await expect(nameField).toHaveValue(draftName);
  await expect(channelButton).toBeVisible();
});
