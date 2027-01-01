// SM-2 Spaced Repetition helper (standalone for Mobile PWA).

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDueForReview(entry, nowMs = Date.now()) {
  if (!entry?.srsNextReview) {
    return true;
  }
  const dueTime = Date.parse(entry.srsNextReview);
  if (Number.isNaN(dueTime)) {
    return true;
  }
  return dueTime <= nowMs;
}

export function computeNextReview(entry, rating, nowMs = Date.now()) {
  const prevReps = Number(entry?.srsReps) || 0;
  const prevInterval = Number(entry?.srsInterval) || 0;
  const prevEase = Number(entry?.srsEase) || 2.5;

  let reps = prevReps;
  let interval = prevInterval;
  let ease = prevEase;

  if (rating === "again") {
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
  } else if (rating === "good") {
    if (prevReps === 0) {
      interval = 1;
    } else if (prevReps === 1) {
      interval = 6;
    } else {
      interval = Math.max(1, Math.round(prevInterval * prevEase));
    }
    reps = prevReps + 1;
  } else if (rating === "easy") {
    if (prevReps === 0) {
      interval = 4;
    } else if (prevReps === 1) {
      interval = 10;
    } else {
      interval = Math.max(2, Math.round(prevInterval * prevEase * 1.3));
    }
    reps = prevReps + 1;
    ease = Number((prevEase + 0.15).toFixed(2));
  }

  const nextReview =
    interval === 0
      ? new Date(nowMs).toISOString()
      : new Date(nowMs + interval * DAY_MS).toISOString();

  return {
    srsReps: reps,
    srsInterval: interval,
    srsEase: ease,
    srsNextReview: nextReview,
  };
}

export function formatIntervalLabel(intervalDays) {
  if (!intervalDays || intervalDays <= 0) return "Today";
  if (intervalDays === 1) return "1d";
  if (intervalDays < 30) return `${intervalDays}d`;
  const months = Math.round(intervalDays / 30);
  return `${months}mo`;
}
