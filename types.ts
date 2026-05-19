export interface Point {
  x: number;
  y: number;
  floor: number;
}

export type FeatureType = 'door' | 'window' | 'table' | 'chair';
export type RoomType = 'room' | 'hallway' | 'stairs' | 'elevator';

export interface Feature {
  type: FeatureType;
  x: number; // Relative to room center
  y: number; // Relative to room center
  width: number;
  height: number;
  rotation: number; // Degrees
  color?: string;
}

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  x: number; // Center X
  y: number; // Center Y
  floor: number; // 1, 2, 3...
  width: number;
  height: number; // Depth in 3D (Z axis in 3D, Y in 2D grid)
  color: string;
  description?: string;
  features?: Feature[];
}

export interface MapData {
  rooms: Room[];
  gridSize: number; // e.g., 50 for a 50x50 grid
}

export interface NavigationStep {
  instruction: string;
  point: Point;
  floorTransition?: boolean;
}

export interface PathResult {
  path: Point[];
  steps: NavigationStep[];
}