const intervalMs = 15_000;

function enabled() {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.APP_ENV === 'localqa' &&
    process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' &&
    process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' &&
    process.env.UPGRADE_PREVIEW !== 'true'
  );
}

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (!enabled()) return;
    const { assignmentStore } = await import('./lib/medical/assignment-store');
    let failed = false;
    function tick() {
      try {
        assignmentStore().tickLocalWorker();
        failed = false;
      } catch {
        if (!failed) console.warn('Local medical assignment worker will retry the fixture store.');
        failed = true;
      }
    }

    tick();
    const timer = setInterval(tick, intervalMs);
    timer.unref();
  }
}
