import { Point, Room, MapData } from '../types';
import { MAP_GRID_SIZE } from '../constants';

interface Node {
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parent: Node | null;
}

// Check if a point is walkable (inside any room on a specific floor)
const isWalkable = (x: number, y: number, floor: number, rooms: Room[]): boolean => {
  for (const room of rooms) {
    if (room.floor !== floor) continue;

    const halfW = room.width / 2;
    const halfH = room.height / 2;
    // Small padding
    if (
      x >= room.x - halfW &&
      x <= room.x + halfW &&
      y >= room.y - halfH &&
      y <= room.y + halfH
    ) {
      return true;
    }
  }
  return false;
};

// Single floor A*
const findSingleFloorPath = (start: Point, end: Point, floor: number, mapData: MapData): Point[] => {
  const openList: Node[] = [];
  const closedList: Set<string> = new Set();
  
  const startNode: Node = { x: Math.round(start.x), y: Math.round(start.y), g: 0, h: 0, f: 0, parent: null };
  const endNode: Node = { x: Math.round(end.x), y: Math.round(end.y), g: 0, h: 0, f: 0, parent: null };

  openList.push(startNode);

  while (openList.length > 0) {
    openList.sort((a, b) => a.f - b.f);
    const currentNode = openList.shift()!;
    const currentKey = `${currentNode.x},${currentNode.y}`;

    if (Math.abs(currentNode.x - endNode.x) <= 1 && Math.abs(currentNode.y - endNode.y) <= 1) {
      const path: Point[] = [];
      let curr: Node | null = currentNode;
      while (curr) {
        path.push({ x: curr.x, y: curr.y, floor: floor });
        curr = curr.parent;
      }
      return path.reverse();
    }

    closedList.add(currentKey);

    const neighbors = [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }];

    for (const offset of neighbors) {
      const neighborX = currentNode.x + offset.x;
      const neighborY = currentNode.y + offset.y;
      const neighborKey = `${neighborX},${neighborY}`;

      if (closedList.has(neighborKey)) continue;
      if (Math.abs(neighborX) > MAP_GRID_SIZE || Math.abs(neighborY) > MAP_GRID_SIZE) continue;
      if (!isWalkable(neighborX, neighborY, floor, mapData.rooms)) continue;

      const gScore = currentNode.g + 1;
      const hScore = Math.abs(neighborX - endNode.x) + Math.abs(neighborY - endNode.y);
      const fScore = gScore + hScore;

      const existingNode = openList.find(n => n.x === neighborX && n.y === neighborY);
      if (existingNode && gScore >= existingNode.g) continue;

      if (!existingNode) {
        openList.push({ x: neighborX, y: neighborY, g: gScore, h: hScore, f: fScore, parent: currentNode });
      } else {
        existingNode.g = gScore;
        existingNode.f = fScore;
        existingNode.parent = currentNode;
      }
    }
  }

  return [];
};

export const findPath = (startRoom: Room, endRoom: Room, mapData: MapData): Point[] => {
  const startPoint = { x: startRoom.x, y: startRoom.y, floor: startRoom.floor };
  const endPoint = { x: endRoom.x, y: endRoom.y, floor: endRoom.floor };

  // Case 1: Same Floor
  if (startRoom.floor === endRoom.floor) {
    return findSingleFloorPath(startPoint, endPoint, startRoom.floor, mapData);
  }

  // Case 2: Different Floors - Find Connector (Stairs/Elevator)
  // Identify potential connectors on both floors
  const startFloorConnectors = mapData.rooms.filter(r => r.floor === startRoom.floor && (r.type === 'stairs' || r.type === 'elevator'));
  const endFloorConnectors = mapData.rooms.filter(r => r.floor === endRoom.floor && (r.type === 'stairs' || r.type === 'elevator'));

  let bestPath: Point[] = [];
  let minDistance = Infinity;

  // Try to find a pair of connectors that are vertically aligned (close in x,y)
  for (const sConn of startFloorConnectors) {
    for (const eConn of endFloorConnectors) {
      // Check for vertical overlap (alignment)
      if (Math.abs(sConn.x - eConn.x) < 3 && Math.abs(sConn.y - eConn.y) < 3) {
        
        // Calculate Path 1: Start -> Connector (Floor A)
        const path1 = findSingleFloorPath(startPoint, {x: sConn.x, y: sConn.y, floor: sConn.floor}, startRoom.floor, mapData);
        
        // Calculate Path 2: Connector (Floor B) -> End (Floor B)
        const path2 = findSingleFloorPath({x: eConn.x, y: eConn.y, floor: eConn.floor}, endPoint, endRoom.floor, mapData);

        if (path1.length > 0 && path2.length > 0) {
           const totalDist = path1.length + path2.length;
           if (totalDist < minDistance) {
             minDistance = totalDist;
             bestPath = [...path1, ...path2];
           }
        }
      }
    }
  }

  return bestPath;
};

export const generateInstructions = (path: Point[], rooms: Room[]): string[] => {
  if (path.length === 0) return ["No path found."];
  const instructions: string[] = ["Start at current location."];
  
  let currentRoomId: string | null = null;
  let currentFloor: number | null = path[0].floor;

  for (let i = 0; i < path.length; i+=3) { 
     const p = path[i];
     
     // Detect Floor Change
     if (p.floor !== currentFloor) {
         instructions.push(`Take the stairs/elevator to Floor ${p.floor}.`);
         currentFloor = p.floor;
         // Reset room tracking on new floor
         currentRoomId = null;
     }

     const room = rooms.find(r => 
        r.floor === p.floor &&
        p.x >= r.x - r.width/2 && p.x <= r.x + r.width/2 &&
        p.y >= r.y - r.height/2 && p.y <= r.y + r.height/2
     );

     if (room && room.id !== currentRoomId) {
       // Don't announce "hallway" constantly
       if (room.type !== 'hallway') {
          instructions.push(`Enter ${room.name}.`);
       }
       currentRoomId = room.id;
     }
  }
  
  instructions.push("You have reached your destination.");
  return instructions;
};