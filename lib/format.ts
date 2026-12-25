export const LOCAL_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

const SAFE_ISO = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;

/**
 * Bedrock sometimes drops the space before a relative path, so a hint reads
 * "for./deploy.sh". This only repairs display text. Stored hints stay as written.
 */
export function formatCoachText(text: string): string {
  return text.replace(/([A-Za-z0-9])(\.\/)/g, "$1 $2");
}

export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "not enough resolved reports yet";
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "under a minute";
  if (minutes === 1) return "1 minute";
  if (minutes < 60) return `${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (remainder === 0) return hours === 1 ? "1 hour" : `${hours} hours`;
  return `${hours} h ${remainder} min`;
}

export function formatWhen(iso: string, timeZone?: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return iso;
  return new Intl.DateTimeFormat("en-US", {
    ...LOCAL_TIME_OPTIONS,
    ...(timeZone ? { timeZone } : {}),
  }).format(time);
}

/**
 * Runs before first paint on a full page load and rewrites the timestamp in the
 * viewer's zone. Omitting timeZone is deliberate: the browser supplies it.
 * Returns null when the value is not a strict UTC timestamp, so it cannot be
 * interpolated into the script as anything else.
 */
export function localTimeScript(id: string, iso: string): string | null {
  if (!SAFE_ISO.test(iso)) return null;
  return `{var n=document.getElementById(${JSON.stringify(id)});if(n){var d=new Date(${JSON.stringify(iso)});if(!Number.isNaN(d.getTime()))n.textContent=new Intl.DateTimeFormat("en-US",${JSON.stringify(LOCAL_TIME_OPTIONS)}).format(d);}}`;
}
