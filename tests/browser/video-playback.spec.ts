import { expect, test } from "@playwright/test";

test("Wan production workspace exposes text, image, voice and editing workflows", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const videoNav = page.getByTestId("nav-videos");
  await expect(videoNav).toBeVisible({ timeout: 15000 });
  await videoNav.click();

  await expect(page.getByRole("heading", { name: "Wan 2.2 Production Studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Text to video" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Image to video" })).toBeVisible();
  await page.getByRole("button", { name: "Image to video" }).click();
  await expect(page.getByText("Choose a starting image")).toBeVisible();
  await expect(page.locator('input[type="file"][accept*="image"]')).toHaveCount(1);

  const voiceNav = page.getByTestId("nav-voice");
  await expect(voiceNav).toBeVisible();
  await voiceNav.click();
  await expect(page.getByRole("heading", { name: "Voice Studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate narration audio" })).toBeVisible();

  const editorNav = page.getByTestId("nav-shorts");
  await expect(editorNav).toBeVisible();
  await editorNav.click();
  await expect(page.getByRole("heading", { name: "Long video → Shorts" })).toBeVisible();

  expect(pageErrors, "Browser runtime errors").toEqual([]);
});
