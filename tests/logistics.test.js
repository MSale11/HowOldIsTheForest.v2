import { describe, expect, it } from 'vitest';
import { closestPointOnSegment, findConnectingSegment, findEndpointSnap, findSegmentForCargo } from '../src/systems/logistics.js';

const segment = (id, start, end, type = 'chute') => ({ id, start, end, type });

describe('logistics geometry', () => {
  it('projects cargo onto a segment and clamps to its endpoints', () => {
    const chute = segment('a', { x: 0, z: 0 }, { x: 0, z: 6 });
    expect(closestPointOnSegment({ x: 1, z: 3 }, chute)).toEqual({ t: 0.5, distance: 1 });
    expect(closestPointOnSegment({ x: 0, z: -2 }, chute).t).toBe(0);
    expect(closestPointOnSegment({ x: 0, z: 9 }, chute).t).toBe(1);
  });

  it('accepts nearby cargo and rejects distant cargo', () => {
    const chute = segment('a', { x: 0, z: 0 }, { x: 0, z: 6 });
    expect(findSegmentForCargo({ x: 1, z: 3 }, [chute])?.segment.id).toBe('a');
    expect(findSegmentForCargo({ x: 4, z: 3 }, [chute])).toBeNull();
  });

  it('connects matching endpoints across transport types', () => {
    const chute = segment('a', { x: 0, z: 0 }, { x: 0, z: 6 });
    const cable = segment('b', { x: 1, z: 6 }, { x: 1, z: 12 }, 'cable');
    expect(findConnectingSegment([chute, cable], chute)?.id).toBe('b');
  });

  it('snaps new construction to the closest endpoint', () => {
    const chute = segment('a', { x: 0, z: 0 }, { x: 0, z: 6 });
    const snap = findEndpointSnap({ x: 1, z: 5 }, [chute]);
    expect(snap.point).toEqual({ x: 0, z: 6 });
    expect(snap.segment.id).toBe('a');
  });
});
