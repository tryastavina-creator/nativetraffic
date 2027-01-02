/**
 * Keeps the Tráfego and Criativos numbers warm: right after the server starts and every few minutes, the default periods
 * are rebuilt in the background, so opening the tab never waits for the source APIs. Node runtime only.
 */
import { snapshotCreatives } from "./lib/creativeHistory";
import { cachedCreatives } from "./lib/creatives";
import { syncAftersell } from "./lib/aftersell";
import { syncKlaviyo } from "./lib/klaviyo";
import { syncChargeflow } from "./lib/chargeflow";
import { syncClarity } from "./lib/clarity";
import { advanceStudio } from "./lib/studio";
import { runSentinel } from "./lib/sentinel";
import { rangeFromPreset } from "./lib/metrics";
import { autoRecover } from "./lib/recoverAccounts";
import { getSpy } from "./lib/spy";
import { syncWhop } from "./lib/whopPayments";
import { computeTrafficTree } from "./lib/trafficTree";

if (!process.env.NT_NO_WARM) {
  const warm = async () => {
    for (const preset of ["today", "yesterday", "7d"]) {
      await computeTrafficTree(rangeFromPreset(preset)).catch(() => {});
    }
    // Creatives (Criativos tab and the campaign creative picker).
    for (const preset of ["30d", "7d"]) await cachedCreatives(rangeFromPreset(preset)).catch(() => {});
    // Spy: picks up a new push from the bot within a few minutes, even with nobody on the page.
    await getSpy().catch(() => {});
    // Taboola accounts disconnected before the history existed (same login): added back as disconnected.
    await autoRecover().catch(() => {});
    // Day-by-day history of each ad's spend (kept after an account is disconnected).
    await snapshotCreatives().catch(() => {});
  };
  // Orders → CRM base, then the Sentinela's checks on top of them.
  const watch = () => Promise.all([runSentinel().catch(() => {}), syncWhop().catch(() => {}), advanceStudio().catch(() => {}), syncChargeflow().catch(() => {}), syncClarity().catch(() => {}), syncKlaviyo().catch(() => {}), syncAftersell().catch(() => {})]);
  setTimeout(watch, 60_000);
  setInterval(watch, 20 * 60_000).unref?.();
  setTimeout(warm, 5_000);
  setInterval(warm, 3 * 60_000).unref?.();
}
