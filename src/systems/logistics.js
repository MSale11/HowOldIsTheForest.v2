export function distance2D(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function closestPointOnSegment(position, segment) {
  const dx = segment.end.x - segment.start.x;
  const dz = segment.end.z - segment.start.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared === 0) return { t: 0, distance: distance2D(position, segment.start) };
  const t = Math.max(0, Math.min(1, ((position.x - segment.start.x) * dx + (position.z - segment.start.z) * dz) / lengthSquared));
  const point = { x: segment.start.x + dx * t, z: segment.start.z + dz * t };
  return { t, distance: distance2D(position, point) };
}

export function findSegmentForCargo(position, segments, maximumDistance = 1.8) {
  let closest = null;
  for (const segment of segments) {
    const result = closestPointOnSegment(position, segment);
    if (result.distance <= maximumDistance && (!closest || result.distance < closest.distance)) {
      closest = { segment, ...result };
    }
  }
  return closest;
}

export function findConnectingSegment(segments, current, maximumDistance = 3.2) {
  let closest = null;
  let closestDistance = maximumDistance;
  for (const segment of segments) {
    if (segment.id === current.id) continue;
    const distance = distance2D(segment.start, current.end);
    if (distance <= closestDistance) {
      closest = segment;
      closestDistance = distance;
    }
  }
  return closest;
}

export function findEndpointSnap(position, segments, maximumDistance = 4.5) {
  let closest = null;
  let closestDistance = maximumDistance;
  for (const segment of segments) {
    for (const endpoint of [segment.start, segment.end]) {
      const distance = distance2D(position, endpoint);
      if (distance <= closestDistance) {
        closest = { point: endpoint, segment, distance };
        closestDistance = distance;
      }
    }
  }
  return closest;
}
