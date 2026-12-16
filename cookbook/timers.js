/** Kitchen timers. A running timer stores when it ends, so it stays right through a reload or a sleeping tab. */
export const startTimer = ({ name, seconds, recipeId, title, step, time, factor = 1 }, now) => ({ id: crypto.randomUUID(), name, seconds, recipeId, title, step, time, factor, endsAt: now + seconds * 1000, left: 0 });
export const secondsLeft = (timer, now) => (timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000)) : timer.left);
export const isDone = (timer, now) => secondsLeft(timer, now) === 0;
/** Finished first, then whatever needs attention soonest. Paused timers wait at the end. */
export const bySoonest = (timers, now) => [...timers].sort((a, b) => (a.endsAt ? 0 : 1) - (b.endsAt ? 0 : 1) || secondsLeft(a, now) - secondsLeft(b, now));
export const pauseOrResume = (timer, now) => (timer.endsAt ? { ...timer, left: secondsLeft(timer, now), endsAt: 0 } : { ...timer, left: 0, endsAt: now + timer.left * 1000 });
/** One more minute, counted from now if the timer had already finished. */
export const addMinute = (timer, now) => ({ ...timer, seconds: timer.seconds + 60, ...(timer.endsAt ? { endsAt: Math.max(timer.endsAt, now) + 60000 } : { left: timer.left + 60 }) });
export const normalizeTimers = saved => (Array.isArray(saved) ? saved.filter(timer => timer?.id && timer.name && timer.seconds > 0 && (timer.endsAt > 0 || timer.left > 0)) : []);
