export const EDGE_DOCK_THRESHOLD = 10;

const DOCK_EDGES = ['left', 'right', 'top'] as const;
// 混合 DPI 下，物理贴合的显示器换算为 DIP 后可能相差 1px。
const DISPLAY_SEAM_TOLERANCE = 1;

export type DockEdge = typeof DOCK_EDGES[number];

export interface DockPoint {
  x: number;
  y: number;
}

export interface DockBounds extends DockPoint {
  width: number;
  height: number;
}

export interface DockDisplay {
  id: number;
  bounds: DockBounds;
  workArea: DockBounds;
}

export interface EdgeDock {
  edge: DockEdge;
  displayId: number;
  bounds: DockBounds;
}

const right = (bounds: DockBounds): number => bounds.x + bounds.width;
const bottom = (bounds: DockBounds): number => bounds.y + bounds.height;
const overlaps = (start: number, end: number, otherStart: number, otherEnd: number): boolean =>
  Math.max(start, otherStart) < Math.min(end, otherEnd);

const isAdjacent = (edge: DockEdge, bounds: DockBounds, other: DockBounds): boolean => {
  if (edge === 'top') {
    return other.y < bounds.y &&
      bottom(other) >= bounds.y - DISPLAY_SEAM_TOLERANCE &&
      overlaps(bounds.x, right(bounds), other.x, right(other));
  }
  if (!overlaps(bounds.y, bottom(bounds), other.y, bottom(other))) return false;
  if (edge === 'left') {
    return other.x < bounds.x && right(other) >= bounds.x - DISPLAY_SEAM_TOLERANCE;
  }
  return right(other) > right(bounds) && other.x <= right(bounds) + DISPLAY_SEAM_TOLERANCE;
};

const distanceToEdge = (edge: DockEdge, bounds: DockBounds, workArea: DockBounds): number => {
  if (edge === 'left') return Math.abs(bounds.x - workArea.x);
  if (edge === 'right') return Math.abs(right(bounds) - right(workArea));
  return Math.abs(bounds.y - workArea.y);
};

const alignToEdge = (edge: DockEdge, bounds: DockBounds, workArea: DockBounds): DockBounds => {
  const maxX = right(workArea) - bounds.width;
  const maxY = bottom(workArea) - bounds.height;
  return {
    ...bounds,
    x: edge === 'left' ? workArea.x : edge === 'right' ? maxX : Math.min(Math.max(bounds.x, workArea.x), maxX),
    y: edge === 'top' ? workArea.y : Math.min(Math.max(bounds.y, workArea.y), maxY)
  };
};

export const findEdgeDock = (
  windowBounds: DockBounds,
  matchingDisplay: DockDisplay,
  displays: readonly DockDisplay[],
  preferredEdge?: DockEdge
): EdgeDock | null => {
  const { id, bounds, workArea } = matchingDisplay;
  if (windowBounds.width > workArea.width || windowBounds.height > workArea.height) return null;

  let closestEdge: DockEdge | undefined;
  let closestDistance = Infinity;
  for (const edge of DOCK_EDGES) {
    const distance = distanceToEdge(edge, windowBounds, workArea);
    if (distance > EDGE_DOCK_THRESHOLD) continue;
    if (displays.some(display => display.id !== id && isAdjacent(edge, bounds, display.bounds))) continue;
    if (edge === preferredEdge) {
      closestEdge = edge;
      break;
    }
    if (distance < closestDistance) {
      closestEdge = edge;
      closestDistance = distance;
    }
  }
  return closestEdge ? {
    edge: closestEdge,
    displayId: id,
    bounds: alignToEdge(closestEdge, windowBounds, workArea)
  } : null;
};

export const containsDockPoint = (bounds: DockBounds, point: DockPoint): boolean =>
  point.x >= bounds.x && point.x < right(bounds) &&
  point.y >= bounds.y && point.y < bottom(bounds);

export const isDockTrigger = (point: DockPoint, dock: EdgeDock): boolean => {
  const { bounds, edge } = dock;
  if (!containsDockPoint(bounds, point)) return false;
  if (edge === 'left') return point.x - bounds.x <= EDGE_DOCK_THRESHOLD;
  if (edge === 'right') return right(bounds) - point.x <= EDGE_DOCK_THRESHOLD;
  return point.y - bounds.y <= EDGE_DOCK_THRESHOLD;
};
