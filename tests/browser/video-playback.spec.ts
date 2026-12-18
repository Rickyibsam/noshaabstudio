import { expect, test } from "@playwright/test";

test("browser-rendered video plays and contains a live audio track", async ({ page }) => {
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

  await page.goto("/");
  const videoStudioNav = page.getByRole("button", { name: /Video Studio/i });
  await expect(videoStudioNav).toBeVisible();
  await videoStudioNav.click();
  await expect(page.getByRole("heading", { name: "Video Studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create free video" })).toBeEnabled();
  await page.getByRole("button", { name: "Create free video" }).click();

  await expect(page.getByRole("heading", { name: "Your video is ready" })).toBeVisible({ timeout: 45000 });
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
      video.addEventListener("error", () => { window.clearTimeout(timer); reject(new Error(video.error?.message || "Video decode failed.")); }, { once: true });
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
});
