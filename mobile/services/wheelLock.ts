type Listener = () => void;

const billedWheelTs = new Set<string>();
const lockedEventReasons = new Map<string, string>();
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function makeEventLockKey(groupId: string, eventKey?: string | null): string {
  const normalizedEvent = (eventKey || 'default').trim().toLowerCase() || 'default';
  return `${groupId}::${normalizedEvent}`;
}

export function isWheelTsBilled(wheelTs?: string | null): boolean {
  if (!wheelTs) return false;
  return billedWheelTs.has(wheelTs);
}

export function getGroupLockReason(
  groupId?: string | null,
  eventKey?: string | null
): string | null {
  if (!groupId) return null;
  return lockedEventReasons.get(makeEventLockKey(groupId, eventKey)) ?? null;
}

export function markGroupEventCompleted(
  groupId: string,
  wheelTs?: string | null,
  reason = 'Sự kiện này đã chia bill xong',
  eventKey?: string | null
): void {
  if (wheelTs) {
    billedWheelTs.add(wheelTs);
  }
  if (groupId) {
    lockedEventReasons.set(makeEventLockKey(groupId, eventKey), reason);
  }
  emit();
}

export function unlockGroupEvent(groupId: string, eventKey?: string | null): void {
  if (!groupId) return;
  lockedEventReasons.delete(makeEventLockKey(groupId, eventKey));
  emit();
}

export function subscribeWheelLock(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
