// Names for saved workouts. A workout's name is worked out once, when it's
// saved, and stored as `session.name`; after that it only changes when the
// workout itself is edited.

const MIN_ROUTINE_OVERLAP = 0.5;

// The name for a session:
// 0. Its saved name, if it has one.
// 1. The routine(s) it was started from, by their current name (or the name
//    stored with the workout if the routine has since been deleted).
// 2. For workouts saved before routines were recorded: the saved routine whose
//    exercises overlap most with the workout's (Jaccard >= 0.5).
// 3. The workout's top two muscle groups by number of sets, e.g. "Chest · Arms".
// 4. "Workout".
export function workoutName(session, routines, exercises) {
  if (session.name) return session.name;
  if (session.routines?.length) {
    return session.routines
      .map((r) => routines.find((x) => x.id === r.id)?.name || r.name)
      .join(' + ');
  }

  const sessionIds = new Set(session.exercises.map((se) => se.exerciseId));
  let best = null;
  let bestScore = 0;
  for (const routine of routines) {
    const routineIds = new Set(routine.exercises.map((re) => re.exerciseId));
    const shared = [...sessionIds].filter((id) => routineIds.has(id)).length;
    const score = shared / new Set([...sessionIds, ...routineIds]).size;
    if (score > bestScore) { best = routine; bestScore = score; }
  }
  if (best && bestScore >= MIN_ROUTINE_OVERLAP) return best.name;

  const setsByGroup = new Map();
  for (const se of session.exercises) {
    const group = exercises.find((e) => e.id === se.exerciseId)?.muscleGroup;
    if (group) setsByGroup.set(group, (setsByGroup.get(group) || 0) + se.sets.length);
  }
  const groups = [...setsByGroup.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => g);
  return groups.length ? groups.join(' · ') : 'Workout';
}
