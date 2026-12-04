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

const isAdjacent = (edge: DockEdge, display: DockBounds, window: DockBounds, other: DockBounds): boolean => {
  if (edge === 'top') {
    return other.y < display.y &&
      bottom(other) >= display.y - DISPLAY_SEAM_TOLERANCE &&
      overlaps(Math.max(display.x, window.x), Math.min(right(display), right(window)), other.x, right(other));
  }
  if (!overlaps(Math.max(display.y, window.y), Math.min(bottom(display), bottom(window)), other.y, bottom(other))) {
    return false;
  }
  if (edge === 'left') {
    return other.x < display.x && right(other) >= display.x - DISPLAY_SEAM_TOLERANCE;
  }
  return right(other) > right(display) && other.x <= right(display) + DISPLAY_SEAM_TOLERANCE;
};

const gapToEdge = (edge: DockEdge, bounds: DockBounds, workArea: DockBounds): number => {
  if (edge === 'left') return bounds.x - workArea.x;
  if (edge === 'right') return right(workArea) - right(bounds);
  return bounds.y - workArea.y;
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

  let closest: EdgeDock | null = null;
  let closestGap = Infinity;
  for (const edge of DOCK_EDGES) {
    const gap = gapToEdge(edge, windowBounds, workArea);
    if (gap > EDGE_DOCK_THRESHOLD) continue;
    const aligned = alignToEdge(edge, windowBounds, workArea);
    // 避免窗口在拖放时或者沿边夹回工作区后压到拼接段。
    if (displays.some(display => display.id !== id && (
      isAdjacent(edge, bounds, windowBounds, display.bounds) ||
      isAdjacent(edge, bounds, aligned, display.bounds)
    ))) continue;
    const candidate = { edge, displayId: id, bounds: aligned };
    if (edge === preferredEdge) return candidate;
    if (gap < closestGap) {
      closest = candidate;
      closestGap = gap;
    }
  }
  return closest;
};

export const containsDockPoint = (bounds: DockBounds, point: DockPoint): boolean =>
  point.x >= bounds.x && point.x <= right(bounds) &&
  point.y >= bounds.y && point.y <= bottom(bounds);

export const isDockTrigger = (point: DockPoint, dock: EdgeDock): boolean => {
  const { bounds, edge } = dock;
  if (!containsDockPoint(bounds, point)) return false;
  if (edge === 'left') return point.x - bounds.x <= EDGE_DOCK_THRESHOLD;
  if (edge === 'right') return right(bounds) - point.x <= EDGE_DOCK_THRESHOLD;
  return point.y - bounds.y <= EDGE_DOCK_THRESHOLD;
};
