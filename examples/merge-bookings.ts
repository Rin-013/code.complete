type Slot = [start: number, end: number];

function mergeBookings(slots: Slot[]): Slot[] {
  const sorted = [...slots].sort(([a], [b]) => a - b);
  const merged: Slot[] = [];

  for (const [start, end] of sorted) {
    const last = merged[merged.length - 1];
    if (last && start < last[1]) {
      last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

// A nested meeting should leave the full booking intact.
const busy = mergeBookings([[9, 12], [10, 11], [14, 16]]);
console.log(busy); // Expected [[9, 12], [14, 16]]
