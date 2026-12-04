import { describe, expect, it } from 'vitest';
import {
  containsDockPoint,
  EDGE_DOCK_THRESHOLD,
  findEdgeDock,
  isDockTrigger,
  type DockBounds,
  type DockDisplay,
  type DockEdge,
  type DockPoint
} from './edgeDocking';

const primary: DockDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 24, y: 32, width: 1896, height: 1008 }
};

const noteBounds = (x: number, y: number): DockBounds => ({ x, y, width: 400, height: 320 });
const display = (x: number, y: number, width: number, height: number): DockDisplay => {
  const bounds = { x, y, width, height };
  return { id: 2, bounds, workArea: bounds };
};

describe('findEdgeDock', () => {
  it.each<{ edge: DockEdge; origin: DockPoint; aligned: DockPoint }>([
    { edge: 'left', origin: { x: 34, y: 300 }, aligned: { x: 24, y: 300 } },
    { edge: 'right', origin: { x: 1530, y: 300 }, aligned: { x: 1520, y: 300 } },
    { edge: 'top', origin: { x: 300, y: 42 }, aligned: { x: 300, y: 32 } }
  ])('在 10px 内向 $edge 工作区边缘吸附且不改变尺寸', ({ edge, origin, aligned }) => {
    expect(EDGE_DOCK_THRESHOLD).toBe(10);
    expect(findEdgeDock(noteBounds(origin.x, origin.y), primary, [primary])).toEqual({
      edge,
      displayId: primary.id,
      bounds: noteBounds(aligned.x, aligned.y)
    });
  });

  it.each<{ edge: DockEdge; origin: DockPoint; aligned: DockPoint }>([
    { edge: 'left', origin: { x: -120, y: 300 }, aligned: { x: 24, y: 300 } },
    { edge: 'right', origin: { x: 1640, y: 300 }, aligned: { x: 1520, y: 300 } },
    { edge: 'top', origin: { x: 300, y: -120 }, aligned: { x: 300, y: 32 } }
  ])('拖出 $edge 屏幕边缘超过 10px 仍贴齐工作区', ({ edge, origin, aligned }) => {
    expect(findEdgeDock(noteBounds(origin.x, origin.y), primary, [primary])).toEqual({
      edge,
      displayId: primary.id,
      bounds: noteBounds(aligned.x, aligned.y)
    });
  });

  it('超过阈值时解除贴边，且底边从不吸附', () => {
    expect(findEdgeDock(noteBounds(35, 300), primary, [primary], 'left')).toBeNull();
    expect(findEdgeDock(noteBounds(500, 720), primary, [primary])).toBeNull();
  });

  it('在角落优先保留原吸附边，否则贴到最近的边', () => {
    const bounds = noteBounds(32, 34);
    expect(findEdgeDock(bounds, primary, [primary], 'left')?.edge).toBe('left');
    expect(findEdgeDock(bounds, primary, [primary])?.edge).toBe('top');
  });

  it('多边越界时优先保留原边，否则选择有符号间隙最小的边', () => {
    const bounds = noteBounds(22, -100);
    expect(findEdgeDock(bounds, primary, [primary], 'left')?.edge).toBe('left');
    expect(findEdgeDock(bounds, primary, [primary], 'right')?.edge).toBe('top');
    expect(findEdgeDock(noteBounds(31, -100), primary, [primary])?.edge).toBe('top');
    expect(findEdgeDock(noteBounds(1640, 24), primary, [primary])?.edge).toBe('right');
  });

  it('吸附后整窗夹入工作区，无法完整容纳时不吸附', () => {
    expect(findEdgeDock(noteBounds(24, 755), primary, [primary])?.bounds).toEqual(noteBounds(24, 720));
    expect(findEdgeDock(noteBounds(1680, 32), primary, [primary])?.bounds).toEqual(noteBounds(1520, 32));
    expect(findEdgeDock({ ...noteBounds(24, 50), height: 1200 }, primary, [primary])).toBeNull();
  });

  it.each([
    { neighbor: display(-1280, -180, 1280, 420), bounds: noteBounds(-100, 200) },
    { neighbor: display(1920, 700, 1600, 900), bounds: noteBounds(1640, 690) },
    { neighbor: display(1000, -768, 1024, 768), bounds: noteBounds(950, -100) },
    { neighbor: display(1921, 0, 1600, 900), bounds: noteBounds(1520, 200) },
    { neighbor: display(1900, 0, 1600, 900), bounds: noteBounds(1520, 200) }
  ])('拒绝窗口投影压到拼接段的吸附 ($neighbor.bounds)', ({ neighbor, bounds }) => {
    expect(findEdgeDock(bounds, primary, [primary, neighbor])).toBeNull();
  });

  it.each([
    { edge: 'left', neighbor: display(-1280, -180, 1280, 420), bounds: noteBounds(24, 240) },
    { edge: 'right', neighbor: display(1920, 700, 1600, 900), bounds: noteBounds(1520, 200) },
    { edge: 'top', neighbor: display(1000, -768, 1024, 768), bounds: noteBounds(300, 32) }
  ])('$edge 投影未压到拼接段时仍可吸附', ({ edge, neighbor, bounds }) => {
    expect(findEdgeDock(bounds, primary, [primary, neighbor])?.edge).toBe(edge);
  });

  it('沿边夹回工作区时，不吸附到将与副屏重叠的位置', () => {
    const neighbor = display(1920, 700, 1600, 60);
    expect(findEdgeDock(noteBounds(1520, 810), primary, [primary, neighbor])).toBeNull();
  });

  it('仅角点相接或有间距时仍可吸附，并支持负屏幕坐标', () => {
    const secondary = display(-1600, -900, 1600, 900);
    expect(findEdgeDock(noteBounds(-400, -600), secondary, [primary, secondary])?.edge).toBe('right');
    expect(findEdgeDock(noteBounds(1520, 200), primary, [
      primary, display(2000, 0, 1600, 900)
    ])?.edge).toBe('right');
  });
});

describe('isDockTrigger', () => {
  it.each<{
    edge: DockEdge; hit: DockPoint; endpoint: DockPoint; tooFar: DockPoint; outside: DockPoint; beyondProjection: DockPoint;
  }>([
    { edge: 'left', hit: { x: 34, y: 400 }, endpoint: { x: 24, y: 620 }, tooFar: { x: 35, y: 400 }, outside: { x: 23, y: 400 }, beyondProjection: { x: 24, y: 621 } },
    { edge: 'right', hit: { x: 414, y: 400 }, endpoint: { x: 424, y: 620 }, tooFar: { x: 413, y: 400 }, outside: { x: 425, y: 400 }, beyondProjection: { x: 424, y: 621 } },
    { edge: 'top', hit: { x: 30, y: 310 }, endpoint: { x: 424, y: 300 }, tooFar: { x: 30, y: 311 }, outside: { x: 30, y: 299 }, beyondProjection: { x: 425, y: 300 } }
  ])('只在 $edge 边缘内侧与便签投影中触发，含端点', ({ edge, hit, endpoint, tooFar, outside, beyondProjection }) => {
    const dock = { edge, displayId: primary.id, bounds: noteBounds(24, 300) };
    expect(isDockTrigger(hit, dock)).toBe(true);
    expect(isDockTrigger(endpoint, dock)).toBe(true);
    expect(containsDockPoint(dock.bounds, endpoint)).toBe(true);
    expect(isDockTrigger(tooFar, dock)).toBe(false);
    expect(isDockTrigger(outside, dock)).toBe(false);
    expect(isDockTrigger(beyondProjection, dock)).toBe(false);
  });
});

describe('containsDockPoint', () => {
  it('窗口边界包含右下端点，不包含再外移一个像素的位置', () => {
    const bounds = noteBounds(24, 300);
    expect(containsDockPoint(bounds, { x: 24, y: 300 })).toBe(true);
    expect(containsDockPoint(bounds, { x: 423, y: 619 })).toBe(true);
    expect(containsDockPoint(bounds, { x: 424, y: 620 })).toBe(true);
    expect(containsDockPoint(bounds, { x: 425, y: 620 })).toBe(false);
    expect(containsDockPoint(bounds, { x: 424, y: 621 })).toBe(false);
  });
});
