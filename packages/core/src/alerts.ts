import type { AtriumSettings, SevereWeatherAlert } from './schemas.js';

export const SEVERITY_RANK: Record<SevereWeatherAlert['severity'], number> = {
  advisory: 1,
  watch: 2,
  warning: 3,
  emergency: 4
};

/**
 * Filters severe weather alerts strictly according to the user's opt-in setting,
 * minimum severity threshold, and unexpired expiration timestamp.
 */
export function filterActiveSevereAlerts(
  alerts: readonly SevereWeatherAlert[],
  settings: Pick<AtriumSettings, 'severeAlertsEnabled' | 'severeAlertMinSeverity'>,
  nowMs: number
): SevereWeatherAlert[] {
  if (!settings.severeAlertsEnabled) {
    return [];
  }

  const minRank = SEVERITY_RANK[settings.severeAlertMinSeverity];
  return alerts
    .filter((alert) => {
      const expiresMs = Date.parse(alert.expiresAtIso);
      if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
        return false;
      }
      return SEVERITY_RANK[alert.severity] >= minRank;
    })
    .sort((a, b) => {
      const rankDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
      if (rankDiff !== 0) return rankDiff;
      return Date.parse(a.expiresAtIso) - Date.parse(b.expiresAtIso);
    });
}
