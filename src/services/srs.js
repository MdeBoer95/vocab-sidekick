// SM-2 spaced repetition helper shared by the extension.

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDueForReview(entry, now = Date.now()) {
  if (!entry?.srsNextReview) return true;
  const dueTs = Date.parse(entry.srsNextReview);
  if (Number.isNaN(dueTs)) return true;
  return dueTs <= now;
}

export function computeNextReview(entry, rating, now = Date.now()) {
  let reps = Number.isFinite(entry?.srsReps) ? entry.srsReps : 0;
  let interval = Number.isFinite(entry?.srsInterval) ? entry.srsInterval : 0;
  let ease = Number.isFinite(entry?.srsEase) ? entry.srsEase : 2.5;

  if (rating === "again") {
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (rating === "good") {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 6;
    else interval = Math.max(1, Math.round(interval * ease));
  } else if (rating === "easy") {
    reps += 1;
    ease = Number((ease + 0.15).toFixed(2));
    if (reps === 1) interval = 4;
    else if (reps === 2) interval = 10;
    else interval = Math.max(1, Math.round(interval * ease * 1.3));
  }

  const nextReview =
    interval === 0
      ? new Date(now).toISOString()
      : new Date(now + interval * DAY_MS).toISOString();

  return {
    srsReps: reps,
    srsInterval: interval,
    srsEase: ease,
    srsNextReview: nextReview,
  };
}

export function formatIntervalLabel(days) {
  if (!days || days <= 0) return "Today";
  if (days === 1) return "1d";
  if (days < 30) return `${days}d`;
  const months = Math.round(days / 30);
  return `${months}mo`;
}
