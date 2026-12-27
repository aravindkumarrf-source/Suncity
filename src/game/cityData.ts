export const WORLD_WIDTH = 3200;
export const WORLD_HEIGHT = 2400;
export const ROAD_WIDTH = 128;

// Horizontal road centerlines (Y)
export const ROAD_Y = [240, 760, 1280, 1800, 2200] as const;
// Vertical road centerlines (X)
export const ROAD_X = [420, 1020, 1580, 2140, 2740] as const;

export interface BuildingRect {
  x: number;
  y: number;
  w: number;
  h: number;
  height: number; // visual parallax/shadow height factor
  roofColor: string;
  trimColor: string;
  wallColor: string;
  district: 'strip' | 'downtown' | 'park' | 'docks';
  kind: 'building' | 'container' | 'kiosk' | 'tower' | 'warehouse';
}

export interface TreeProp {
  x: number;
  y: number;
  r: number;
  kind: 'palm' | 'canopy';
}

export interface ZonePoint {
  id: string;
  name: string;
  x: number;
  y: number;
  kind: 'heist' | 'dropoff' | 'garage';
  reward?: number;
}

export interface WaterZone {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'ocean' | 'pond';
}

export const WATER_ZONES: WaterZone[] = [
  // Ocean bay on the left edge (pier cuts across a small slice)
  { x: 0, y: 0, w: 230, h: WORLD_HEIGHT, kind: 'ocean' },
  // Pond in Palm Park
  { x: 1210, y: 1470, w: 210, h: 150, kind: 'pond' },
];

export const PIER_RECT = { x: 40, y: 1180, w: 260, h: 196 };

export const BUILDINGS: BuildingRect[] = [
  // ---- Oceanfront Strip (between ROAD_X 420 and 1020) ----
  { x: 520, y: 340, w: 180, h: 140, height: 22, roofColor: '#C46E52', trimColor: '#E8D5C4', wallColor: '#8B4F3B', district: 'strip', kind: 'building' },
  { x: 740, y: 340, w: 190, h: 140, height: 28, roofColor: '#D6C7B2', trimColor: '#F3EAE0', wallColor: '#7A6F62', district: 'strip', kind: 'building' },
  { x: 520, y: 520, w: 410, h: 140, height: 34, roofColor: '#486073', trimColor: '#D7E2EB', wallColor: '#2B3B48', district: 'strip', kind: 'building' },

  { x: 520, y: 860, w: 200, h: 130, height: 20, roofColor: '#B85D43', trimColor: '#E8D2C6', wallColor: '#7C4233', district: 'strip', kind: 'building' },
  { x: 760, y: 860, w: 170, h: 310, height: 30, roofColor: '#8C7A6B', trimColor: '#E4DAD0', wallColor: '#564B42', district: 'strip', kind: 'building' },
  { x: 520, y: 1030, w: 200, h: 140, height: 24, roofColor: '#C8A984', trimColor: '#F2E5D5', wallColor: '#7D6850', district: 'strip', kind: 'building' },

  { x: 520, y: 1380, w: 410, h: 145, height: 26, roofColor: '#3E5C63', trimColor: '#B9D6DC', wallColor: '#263B40', district: 'strip', kind: 'building' },
  { x: 520, y: 1565, w: 190, h: 130, height: 18, roofColor: '#C67456', trimColor: '#F0D5C8', wallColor: '#7D4A36', district: 'strip', kind: 'building' },
  { x: 750, y: 1565, w: 180, h: 130, height: 22, roofColor: '#7A838E', trimColor: '#D7DCE2', wallColor: '#4B525A', district: 'strip', kind: 'building' },

  { x: 520, y: 1900, w: 195, h: 190, height: 22, roofColor: '#B46950', trimColor: '#E9D3C8', wallColor: '#6E4234', district: 'strip', kind: 'building' },
  { x: 755, y: 1900, w: 175, h: 190, height: 20, roofColor: '#9A8C7C', trimColor: '#E6DDD4', wallColor: '#5C544B', district: 'strip', kind: 'building' },

  // ---- Downtown Plaza (between ROAD_X 1020..2140, Y 240..1280) ----
  { x: 1120, y: 340, w: 180, h: 310, height: 64, roofColor: '#2E3B4E', trimColor: '#8CA3BE', wallColor: '#1C2634', district: 'downtown', kind: 'tower' },
  { x: 1340, y: 340, w: 140, h: 145, height: 48, roofColor: '#3C4D63', trimColor: '#9AB1CC', wallColor: '#243142', district: 'downtown', kind: 'tower' },
  { x: 1340, y: 520, w: 140, h: 130, height: 38, roofColor: '#596678', trimColor: '#C5CFD9', wallColor: '#333C48', district: 'downtown', kind: 'building' },

  { x: 1680, y: 340, w: 185, h: 145, height: 58, roofColor: '#263445', trimColor: '#7F9AB8', wallColor: '#18222F', district: 'downtown', kind: 'tower' },
  { x: 1900, y: 340, w: 140, h: 310, height: 72, roofColor: '#3B4554', trimColor: '#A8B5C4', wallColor: '#202731', district: 'downtown', kind: 'tower' },
  { x: 1680, y: 520, w: 185, h: 130, height: 42, roofColor: '#695C52', trimColor: '#CFC2B8', wallColor: '#3C342E', district: 'downtown', kind: 'building' },

  // Central Bank Block
  { x: 1120, y: 860, w: 360, h: 170, height: 52, roofColor: '#434C59', trimColor: '#D6B87A', wallColor: '#282E37', district: 'downtown', kind: 'tower' },
  { x: 1120, y: 1065, w: 165, h: 110, height: 28, roofColor: '#5D6C7A', trimColor: '#BCC9D4', wallColor: '#35404A', district: 'downtown', kind: 'building' },
  { x: 1320, y: 1065, w: 160, h: 110, height: 26, roofColor: '#4B5768', trimColor: '#B5C2CF', wallColor: '#2B3440', district: 'downtown', kind: 'building' },

  { x: 1680, y: 860, w: 165, h: 310, height: 66, roofColor: '#2C3E50', trimColor: '#8FB0C9', wallColor: '#192531', district: 'downtown', kind: 'tower' },
  { x: 1880, y: 860, w: 160, h: 140, height: 46, roofColor: '#6A5B56', trimColor: '#CFC2BD', wallColor: '#3E3532', district: 'downtown', kind: 'tower' },
  { x: 1880, y: 1035, w: 160, h: 135, height: 34, roofColor: '#445566', trimColor: '#A9BACB', wallColor: '#25303B', district: 'downtown', kind: 'building' },

  // ---- Palm Park South-West & South-East Kiosks ----
  { x: 1120, y: 1380, w: 80, h: 60, height: 14, roofColor: '#A87C5C', trimColor: '#E8D6C6', wallColor: '#6B4D38', district: 'park', kind: 'kiosk' },
  { x: 1680, y: 1380, w: 360, h: 140, height: 26, roofColor: '#52616B', trimColor: '#C9D6DF', wallColor: '#303940', district: 'park', kind: 'building' },
  { x: 1680, y: 1555, w: 170, h: 140, height: 20, roofColor: '#A4644E', trimColor: '#E8CFC6', wallColor: '#613A2D', district: 'park', kind: 'building' },
  { x: 1885, y: 1555, w: 155, h: 140, height: 24, roofColor: '#3D545E', trimColor: '#A8C3CF', wallColor: '#243339', district: 'park', kind: 'building' },

  { x: 1120, y: 1900, w: 360, h: 190, height: 24, roofColor: '#687480', trimColor: '#CBD4DC', wallColor: '#3C444D', district: 'park', kind: 'building' },
  { x: 1680, y: 1900, w: 170, h: 190, height: 22, roofColor: '#9C785E', trimColor: '#E5D3C5', wallColor: '#5E4838', district: 'park', kind: 'building' },
  { x: 1885, y: 1900, w: 155, h: 190, height: 28, roofColor: '#4A5764', trimColor: '#B8C4D0', wallColor: '#2A333C', district: 'park', kind: 'building' },

  // ---- Harbor Docks (between ROAD_X 2140 and 2740) ----
  { x: 2240, y: 340, w: 390, h: 145, height: 26, roofColor: '#4A5866', trimColor: '#D4A55A', wallColor: '#2C353E', district: 'docks', kind: 'warehouse' },
  { x: 2240, y: 520, w: 165, h: 120, height: 18, roofColor: '#A84232', trimColor: '#D67C6E', wallColor: '#66281E', district: 'docks', kind: 'container' },
  { x: 2440, y: 520, w: 190, h: 120, height: 18, roofColor: '#2D6173', trimColor: '#6AA3B8', wallColor: '#1B3B47', district: 'docks', kind: 'container' },

  { x: 2240, y: 860, w: 390, h: 140, height: 28, roofColor: '#556270', trimColor: '#E0A84B', wallColor: '#323A42', district: 'docks', kind: 'warehouse' },
  { x: 2240, y: 1035, w: 130, h: 125, height: 18, roofColor: '#2F6F58', trimColor: '#76B89F', wallColor: '#1D4436', district: 'docks', kind: 'container' },
  { x: 2400, y: 1035, w: 130, h: 125, height: 18, roofColor: '#B36A2E', trimColor: '#E0A26D', wallColor: '#6B3F1C', district: 'docks', kind: 'container' },

  { x: 2240, y: 1380, w: 390, h: 150, height: 24, roofColor: '#46525E', trimColor: '#C9D3DD', wallColor: '#2A323A', district: 'docks', kind: 'warehouse' },
  { x: 2240, y: 1565, w: 175, h: 130, height: 18, roofColor: '#8E3D31', trimColor: '#C97B6E', wallColor: '#57251E', district: 'docks', kind: 'container' },
  { x: 2450, y: 1565, w: 180, h: 130, height: 18, roofColor: '#2B5B6E', trimColor: '#6D9FB3', wallColor: '#1B3A46', district: 'docks', kind: 'container' },

  { x: 2240, y: 1900, w: 390, h: 190, height: 26, roofColor: '#3F4C59', trimColor: '#D4A55A', wallColor: '#262E37', district: 'docks', kind: 'warehouse' },

  // East harbor perimeter warehouses (beyond ROAD_X 2740)
  { x: 2850, y: 340, w: 220, h: 310, height: 30, roofColor: '#495663', trimColor: '#B5C2CF', wallColor: '#2B333B', district: 'docks', kind: 'warehouse' },
  { x: 2850, y: 860, w: 220, h: 310, height: 26, roofColor: '#3B5C69', trimColor: '#8AB0BE', wallColor: '#233740', district: 'docks', kind: 'container' },
  { x: 2850, y: 1380, w: 220, h: 310, height: 28, roofColor: '#575E66', trimColor: '#C4CCD4', wallColor: '#32373C', district: 'docks', kind: 'warehouse' },
  { x: 2850, y: 1900, w: 220, h: 190, height: 22, roofColor: '#7A4738', trimColor: '#CFA294', wallColor: '#4B2B22', district: 'docks', kind: 'container' },
];

export const TREES: TreeProp[] = [
  // Palm-lined oceanfront boardwalk
  { x: 332, y: 320, r: 22, kind: 'palm' },
  { x: 332, y: 470, r: 20, kind: 'palm' },
  { x: 332, y: 620, r: 23, kind: 'palm' },
  { x: 332, y: 880, r: 22, kind: 'palm' },
  { x: 332, y: 1030, r: 21, kind: 'palm' },
  { x: 332, y: 1450, r: 22, kind: 'palm' },
  { x: 332, y: 1600, r: 20, kind: 'palm' },
  { x: 332, y: 1740, r: 23, kind: 'palm' },
  { x: 332, y: 1940, r: 22, kind: 'palm' },
  { x: 332, y: 2090, r: 21, kind: 'palm' },

  // Palm Park canopy trees
  { x: 1150, y: 1480, r: 26, kind: 'canopy' },
  { x: 1160, y: 1580, r: 28, kind: 'canopy' },
  { x: 1170, y: 1670, r: 24, kind: 'canopy' },
  { x: 1270, y: 1665, r: 25, kind: 'canopy' },
  { x: 1380, y: 1670, r: 27, kind: 'canopy' },
  { x: 1465, y: 1420, r: 28, kind: 'canopy' },
  { x: 1470, y: 1525, r: 24, kind: 'canopy' },
  { x: 1465, y: 1630, r: 26, kind: 'canopy' },
  { x: 1280, y: 1410, r: 22, kind: 'palm' },
  { x: 1370, y: 1405, r: 20, kind: 'palm' },

  // Downtown accent palms
  { x: 1095, y: 700, r: 18, kind: 'palm' },
  { x: 1505, y: 700, r: 18, kind: 'palm' },
  { x: 1655, y: 700, r: 18, kind: 'palm' },
  { x: 2065, y: 700, r: 18, kind: 'palm' },
  { x: 1095, y: 1215, r: 18, kind: 'palm' },
  { x: 1655, y: 1215, r: 18, kind: 'palm' },
  { x: 2065, y: 1215, r: 18, kind: 'palm' },
];

export const HEIST_POINTS: ZonePoint[] = [
  { id: 'bank-vault', name: 'Central Reserve Vault', x: 1580, y: 980, kind: 'heist', reward: 8500 },
  { id: 'pier-crate', name: 'Pier Courier Drop', x: 140, y: 1278, kind: 'heist', reward: 6000 },
  { id: 'harbor-manifest', name: 'Harbor Freight Manifest', x: 2740, y: 540, kind: 'heist', reward: 11000 },
  { id: 'park-stash', name: 'Palm Park Exchange', x: 1480, y: 1560, kind: 'heist', reward: 5500 },
  { id: 'strip-dealer', name: 'Oceanfront Penthouse Safe', x: 420, y: 580, kind: 'heist', reward: 7500 },
  { id: 'dock-yard', name: 'South Container Lockup', x: 2740, y: 1960, kind: 'heist', reward: 9500 },
];

export const DROPOFF_POINTS: ZonePoint[] = [
  { id: 'bay-garage', name: 'West Bay Chop Shop', x: 420, y: 1960, kind: 'dropoff' },
  { id: 'north-deck', name: 'North Plaza Roofdeck', x: 1580, y: 240, kind: 'dropoff' },
  { id: 'east-slip', name: 'East Harbor Slipway', x: 2740, y: 1280, kind: 'dropoff' },
  { id: 'south-park', name: 'South Avenue Meet', x: 1020, y: 2200, kind: 'dropoff' },
];

export interface TollGateDef {
  id: string;
  name: string;
  x: number;
  y: number;
  axis: 'horizontal' | 'vertical';
  fee: number;
}

export const TOLL_GATES: TollGateDef[] = [
  { id: 'toll-harbor-bridge', name: 'Harbor Bridge Toll', x: 2440, y: 760, axis: 'horizontal', fee: 250 },
  { id: 'toll-central-ave', name: 'Central Ave Toll', x: 720, y: 1280, axis: 'horizontal', fee: 150 },
  { id: 'toll-east-docks', name: 'East Docks Toll', x: 2440, y: 1800, axis: 'horizontal', fee: 200 },
  { id: 'toll-north-express', name: 'North Express Toll', x: 1300, y: 240, axis: 'horizontal', fee: 200 },
  { id: 'toll-downtown-pkwy', name: 'Downtown Pkwy Toll', x: 1580, y: 500, axis: 'vertical', fee: 180 },
  { id: 'toll-south-park', name: 'South Park Toll', x: 1020, y: 1540, axis: 'vertical', fee: 150 },
];

export interface HospitalDef {
  id: string;
  name: string;
  x: number;
  y: number;
  radius: number;
}

export const HOSPITALS: HospitalDef[] = [
  { id: 'hosp-strip', name: 'Oceanfront Clinic', x: 420, y: 980, radius: 56 },
  { id: 'hosp-downtown', name: 'Central City Hospital', x: 1860, y: 760, radius: 56 },
  { id: 'hosp-park', name: 'Palm Park Med Center', x: 1320, y: 1800, radius: 56 },
  { id: 'hosp-docks', name: 'Harbor Trauma Bay', x: 2740, y: 1020, radius: 56 },
];

export interface RaceCheckpoint {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
}

export const RACE_TRACK_NAME = 'Sunline Grand Circuit';
export const RACE_LAPS = 2;
export const RACE_GOLD_SEC = 80;    // 1:20 for 2 full laps (19,200 px) -> $5,000
export const RACE_SILVER_SEC = 102; // 1:42 -> $3,000
export const RACE_MAX_SEC = 150;    // 2:30 cutoff -> $1,500 Bronze
export const RACE_COOLDOWN_SEC = 60;
export const RACE_START = { x: 420, y: 1540, radius: 66 };

// 12-checkpoint toll-free loop across Oceanfront -> Downtown -> Harbor -> Park -> Oceanfront (~9,600 px/lap)
export const RACE_CHECKPOINTS: RaceCheckpoint[] = [
  { id: 'cp-1', label: 'Oceanfront North', x: 420, y: 240, radius: 68 },
  { id: 'cp-2', label: 'West Downtown', x: 1020, y: 240, radius: 68 },
  { id: 'cp-3', label: 'Downtown Chicane', x: 1020, y: 760, radius: 68 },
  { id: 'cp-4', label: 'Central Blvd', x: 2140, y: 760, radius: 68 },
  { id: 'cp-5', label: 'North Plaza Turn', x: 2140, y: 240, radius: 68 },
  { id: 'cp-6', label: 'Harbor Hairpin', x: 2740, y: 240, radius: 68 },
  { id: 'cp-7', label: 'East Harbor Slip', x: 2740, y: 1280, radius: 68 },
  { id: 'cp-8', label: 'Harbor Infield', x: 2140, y: 1280, radius: 68 },
  { id: 'cp-9', label: 'South Docks Sweep', x: 2140, y: 2200, radius: 68 },
  { id: 'cp-10', label: 'South Park Straight', x: 1020, y: 2200, radius: 68 },
  { id: 'cp-11', label: 'Bayfront Corner', x: 420, y: 2200, radius: 68 },
  { id: 'cp-finish', label: 'Start / Finish', x: RACE_START.x, y: RACE_START.y, radius: 72 },
];

export function isPointInWater(x: number, y: number, radius = 0): boolean {
  // Wooden pier is walkable/drivable over the ocean
  if (
    x >= PIER_RECT.x &&
    x <= PIER_RECT.x + PIER_RECT.w &&
    y >= PIER_RECT.y &&
    y <= PIER_RECT.y + PIER_RECT.h
  ) {
    return false;
  }
  for (const w of WATER_ZONES) {
    if (
      x + radius > w.x &&
      x - radius < w.x + w.w &&
      y + radius > w.y &&
      y - radius < w.y + w.h
    ) {
      return true;
    }
  }
  return false;
}

export function resolveCircleBuildingCollisions(
  x: number,
  y: number,
  radius: number
): { x: number; y: number; collided: boolean; nx: number; ny: number } {
  let rx = Math.max(radius + 20, Math.min(WORLD_WIDTH - radius - 20, x));
  let ry = Math.max(radius + 20, Math.min(WORLD_HEIGHT - radius - 20, y));
  let collided = rx !== x || ry !== y;
  let nx = 0;
  let ny = 0;

  // Prevent driving into the ocean (except on the pier)
  const onPier =
    ry >= PIER_RECT.y + radius * 0.4 &&
    ry <= PIER_RECT.y + PIER_RECT.h - radius * 0.4 &&
    rx >= PIER_RECT.x + radius;
  if (rx - radius < 230 && !onPier) {
    rx = 230 + radius;
    collided = true;
    nx = 1;
  }

  // Keep inside park pond boundary
  const pond = WATER_ZONES[1];
  const pClosestX = Math.max(pond.x, Math.min(pond.x + pond.w, rx));
  const pClosestY = Math.max(pond.y, Math.min(pond.y + pond.h, ry));
  const pdx = rx - pClosestX;
  const pdy = ry - pClosestY;
  const pd2 = pdx * pdx + pdy * pdy;
  if (pd2 < radius * radius) {
    const pd = Math.sqrt(pd2) || 0.001;
    rx = pClosestX + (pdx / pd) * radius;
    ry = pClosestY + (pdy / pd) * radius;
    collided = true;
    nx = pdx / pd;
    ny = pdy / pd;
  }

  for (const b of BUILDINGS) {
    const closestX = Math.max(b.x, Math.min(b.x + b.w, rx));
    const closestY = Math.max(b.y, Math.min(b.y + b.h, ry));
    const dx = rx - closestX;
    const dy = ry - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        const px = dx / dist;
        const py = dy / dist;
        rx += px * push;
        ry += py * push;
        nx = px;
        ny = py;
      } else {
        // Inside rectangle center fallback
        const left = rx - b.x;
        const right = b.x + b.w - rx;
        const top = ry - b.y;
        const bottom = b.y + b.h - ry;
        const minPen = Math.min(left, right, top, bottom);
        if (minPen === left) { rx = b.x - radius; nx = -1; ny = 0; }
        else if (minPen === right) { rx = b.x + b.w + radius; nx = 1; ny = 0; }
        else if (minPen === top) { ry = b.y - radius; nx = 0; ny = -1; }
        else { ry = b.y + b.h + radius; nx = 0; ny = 1; }
      }
    }
  }

  return { x: rx, y: ry, collided, nx, ny };
}
