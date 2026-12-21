import { expect, test } from "@playwright/test";

test("browser-rendered video plays and contains a live audio track", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.addInitScript(() => {
    localStorage.setItem("noshaabstudio.stories.v1", JSON.stringify([{
      id: "browser-playback-smoke",
      title: "Browser Playback Smoke Test",
      language: "English",
      status: "Draft",
      date: new Date().toISOString(),
      script: "A tiny lantern glows beside the river as friends gather for a hopeful song.",
      updatedAt: Date.now()
    }]));
  });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const nav = page.getByTestId("nav-videos");
  try {
    await expect(nav).toBeVisible({ timeout: 15000 });
  } catch {
    const body = await page.locator("body").innerText().catch(() => "<body unavailable>");
    throw new Error(
      "Video Studio navigation did not render. Page errors: " + pageErrors.join(" | ") +
      ". Console errors: " + consoleErrors.join(" | ") + ". Body: " + body.slice(0, 1800)
    );
  }

  await nav.click();
  await expect(page.getByRole("heading", { name: "Video Studio" })).toBeVisible();
  const createButton = page.getByRole("button", { name: "Create free video" });
  await expect(createButton).toBeEnabled();
  await createButton.click();

  let renderState: {status: "ready"} | {status: "error"; message: string};
  try {
    renderState = await page.waitForFunction(() => {
      const video = document.querySelector("video");
      if (video) return { status: "ready" as const };
      const alert = document.querySelector('[role="alert"]');
      if (alert?.textContent?.trim()) return { status: "error" as const, message: alert.textContent.trim() };
      return null;
    }, null, { timeout: 45000 }).then(handle => handle.jsonValue());
  } catch {
    const body = await page.locator("body").innerText().catch(() => "<body unavailable>");
    const renderButton = await page.getByRole("button", { name: /Rendering/ }).innerText().catch(() => "Render button is not in rendering state");
    throw new Error("Browser render timed out. Button: " + renderButton + ". Page errors: " + pageErrors.join(" | ") + ". Console errors: " + consoleErrors.join(" | ") + ". Body: " + body.slice(-2400));
  }
  if (renderState.status !== "ready") {
    throw new Error("Browser video renderer failed: " + ("message" in renderState ? renderState.message : "No video element was produced."));
  }
  await expect(page.getByRole("heading", { name: "Your video is ready" })).toBeVisible();
  const player = page.locator("video").first();
  await expect(player).toBeVisible();

  const playback = await player.evaluate(async element => {
    const video = element as HTMLVideoElement;
    video.muted = false;
    await video.play();
    await new Promise<void>((resolve, reject) => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return resolve();
      const timer = window.setTimeout(() => reject(new Error("Video did not load playable frames.")), 10000);
      video.addEventListener("loadeddata", () => { window.clearTimeout(timer); resolve(); }, { once: true });
      video.addEventListener("error", () => {
        window.clearTimeout(timer);
        reject(new Error(video.error?.message || "Video decode failed."));
      }, { once: true });
    });
    const capture = (video as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream();
    return {
      duration: video.duration,
      width: video.videoWidth,
      height: video.videoHeight,
      paused: video.paused,
      readyState: video.readyState,
      audioTracks: capture.getAudioTracks().filter(track => track.readyState === "live" && track.enabled).length,
      mediaError: video.error?.message || null
    };
  });

  expect(playback.duration).toBeGreaterThan(0);
  expect(playback.width).toBeGreaterThan(0);
  expect(playback.height).toBeGreaterThan(0);
  expect(playback.paused).toBe(false);
  expect(playback.readyState).toBeGreaterThanOrEqual(2);
  expect(playback.audioTracks).toBeGreaterThan(0);
  expect(playback.mediaError).toBeNull();
  expect(pageErrors, "Browser runtime errors").toEqual([]);
});
