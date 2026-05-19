import React, { useMemo, useRef, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Text, Html, ContactShadows, Environment, Line, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { MapData, Point, Room, Feature } from '../types';
import { WALL_HEIGHT } from '../constants';

interface MapVisualizerProps {
  mapData: MapData | null;
  path: Point[];
  startPoint: Point | null;
  endPoint: Point | null;
  onRoomClick: (room: Room) => void;
  isFirstPerson: boolean;
  currentFloor: number;
  darkMode: boolean;
  searchQuery: string;
  selectedRoomId?: string | null;
}

// --- Procedural Texture Generator ---
const useProceduralTexture = (type: 'wood' | 'tile' | 'fabric' | 'noise', color: string, darkMode: boolean) => {
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    const size = 512; // Resolution
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return new THREE.Texture();

    const baseColor = new THREE.Color(color);
    
    // Fill Background
    ctx.fillStyle = `#${baseColor.getHexString()}`;
    ctx.fillRect(0, 0, size, size);

    if (type === 'wood') {
        // Wood Grain Effect
        for (let i = 0; i < 40; i++) {
            ctx.fillStyle = darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
            const y = Math.random() * size;
            const h = Math.random() * 20 + 2;
            ctx.fillRect(0, y, size, h);
        }
        // Vertical slight noise for planks
         for (let i = 0; i < 6; i++) {
             ctx.strokeStyle = darkMode ? 'rgba(0,0,0,0.2)' : 'rgba(0,0,0,0.1)';
             ctx.lineWidth = 2;
             ctx.beginPath();
             ctx.moveTo(i * (size/6), 0);
             ctx.lineTo(i * (size/6), size);
             ctx.stroke();
         }
    } else if (type === 'tile') {
        // Grid / Tiles
        const tiles = 4;
        const tileSize = size / tiles;
        ctx.strokeStyle = darkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
        ctx.lineWidth = 4;
        
        for (let i = 0; i <= tiles; i++) {
            // Horizontal
            ctx.beginPath();
            ctx.moveTo(0, i * tileSize);
            ctx.lineTo(size, i * tileSize);
            ctx.stroke();
            // Vertical
            ctx.beginPath();
            ctx.moveTo(i * tileSize, 0);
            ctx.lineTo(i * tileSize, size);
            ctx.stroke();
        }
        // Add subtle noise
        const imageData = ctx.getImageData(0,0,size,size);
        const data = imageData.data;
        for(let i=0; i<data.length; i+=4) {
            const noise = (Math.random() - 0.5) * 10;
            data[i] += noise;
            data[i+1] += noise;
            data[i+2] += noise;
        }
        ctx.putImageData(imageData, 0, 0);
    } else if (type === 'fabric') {
        // Crosshatch
        ctx.strokeStyle = darkMode ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        ctx.lineWidth = 1;
        for (let i = 0; i < size; i+=4) {
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size, i);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size);
            ctx.stroke();
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    // texture.anisotropy = 16; // Requires renderer capability check, safe to omit or hardcode if standard
    return texture;
  }, [type, color, darkMode]);
};


const FeatureMesh: React.FC<{ feature: Feature; darkMode: boolean; opacity: number; onClick: () => void }> = ({ feature, darkMode, opacity, onClick }) => {
  const radian = (feature.rotation || 0) * (Math.PI / 180);
  const transparent = opacity < 1;
  
  // Clean, modern palette
  const defaultWoodColor = darkMode ? "#3f2e22" : "#a67c52"; 
  const defaultFabricColor = darkMode ? "#374151" : "#94a3b8"; 
  
  const objectColor = feature.color || (feature.type === 'table' ? defaultWoodColor : feature.type === 'chair' ? defaultFabricColor : undefined);
  const woodTexture = useProceduralTexture('wood', objectColor || defaultWoodColor, darkMode);
  const fabricTexture = useProceduralTexture('fabric', objectColor || defaultFabricColor, darkMode);

  const handleClick = (e: any) => {
      e.stopPropagation();
      onClick();
  };

  // Enhanced Realistic Materials (PBR)
  const WoodMat = <meshPhysicalMaterial 
      map={woodTexture}
      color={objectColor} 
      roughness={0.6} 
      metalness={0.0} 
      clearcoat={0.3} 
      clearcoatRoughness={0.4} 
      transparent={transparent} 
      opacity={opacity} 
  />;
  
  const FabricMat = <meshStandardMaterial 
      map={fabricTexture}
      color={objectColor} 
      roughness={1.0} 
      metalness={0.0} 
      transparent={transparent} 
      opacity={opacity} 
  />;
  
  const MetalMat = <meshStandardMaterial 
      color={darkMode ? "#cbd5e1" : "#e2e8f0"} 
      roughness={0.2} 
      metalness={0.9} 
      transparent={transparent} 
      opacity={opacity} 
  />;
  
  const FrameMat = <meshStandardMaterial 
      color={darkMode ? "#404040" : "#cbd5e1"} 
      roughness={0.8} 
      metalness={0.1} 
      transparent={transparent} 
      opacity={opacity} 
  />;

  // Realistic Glass
  const GlassMat = <meshPhysicalMaterial 
      color="#e0f2fe" 
      transmission={0.95} 
      thickness={0.02}
      roughness={0.0}
      metalness={0.1} 
      ior={1.5}
      transparent={true} 
      opacity={opacity < 1 ? opacity : 0.4} 
  />;
  
  const HandleMat = <meshStandardMaterial 
      color="#fbbf24" 
      roughness={0.1} 
      metalness={1.0} 
      transparent={transparent} 
      opacity={opacity} 
  />;

  if (feature.type === 'table') {
     const tableHeight = 0.75;
     const legRadius = 0.03; 
     const legOffset = 0.1;
     
     return (
        <group position={[feature.x, 0, feature.y]} rotation={[0, -radian, 0]} onClick={handleClick}>
           {/* Table Top - Polished Wood with Texture */}
           <group position={[0, tableHeight, 0]}>
               <RoundedBox args={[feature.width, 0.04, feature.height]} radius={0.02} smoothness={4} castShadow receiveShadow>
                  {WoodMat}
               </RoundedBox>
           </group>
           
           {/* Legs - Chrome/Metal */}
           <mesh position={[(feature.width/2)-legOffset, tableHeight/2, (feature.height/2)-legOffset]} castShadow receiveShadow>
              <cylinderGeometry args={[legRadius, legRadius, tableHeight, 16]} />
              {MetalMat}
           </mesh>
           <mesh position={[-(feature.width/2)+legOffset, tableHeight/2, (feature.height/2)-legOffset]} castShadow receiveShadow>
              <cylinderGeometry args={[legRadius, legRadius, tableHeight, 16]} />
              {MetalMat}
           </mesh>
           <mesh position={[(feature.width/2)-legOffset, tableHeight/2, -(feature.height/2)+legOffset]} castShadow receiveShadow>
              <cylinderGeometry args={[legRadius, legRadius, tableHeight, 16]} />
              {MetalMat}
           </mesh>
           <mesh position={[-(feature.width/2)+legOffset, tableHeight/2, -(feature.height/2)+legOffset]} castShadow receiveShadow>
              <cylinderGeometry args={[legRadius, legRadius, tableHeight, 16]} />
              {MetalMat}
           </mesh>
        </group>
     );
  }

  if (feature.type === 'chair') {
     const seatHeight = 0.45;
     const backHeight = 0.5;
     
     return (
        <group position={[feature.x, 0, feature.y]} rotation={[0, -radian, 0]} onClick={handleClick}>
           {/* Seat - Fabric with Texture */}
           <group position={[0, seatHeight, 0]}>
                <RoundedBox args={[feature.width, 0.08, feature.height]} radius={0.05} smoothness={4} castShadow receiveShadow>
                    {FabricMat}
                </RoundedBox>
           </group>

           {/* Backrest - Fabric */}
           <group position={[0, seatHeight + backHeight/2 + 0.02, -feature.height/2 + 0.05]}>
                <RoundedBox args={[feature.width, backHeight, 0.06]} radius={0.03} smoothness={4} castShadow receiveShadow>
                    {FabricMat}
                </RoundedBox>
           </group>
           
           {/* Central Base leg - Metal */}
           <mesh position={[0, seatHeight/2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.04, 0.04, seatHeight, 16]} />
              {MetalMat}
           </mesh>
           
           {/* Base Star/Plate - Metal */}
           <mesh position={[0, 0.02, 0]} receiveShadow>
               <cylinderGeometry args={[0.25, 0.02, 0.04, 16]} />
               {MetalMat}
           </mesh>
        </group>
     );
  }

  if (feature.type === 'door') {
      return (
        <group position={[feature.x, 1, feature.y]} rotation={[0, -radian, 0]} onClick={handleClick}>
           {/* Frame */}
           <mesh castShadow receiveShadow>
             <boxGeometry args={[feature.width, 2.1, 0.1]} />
             {FrameMat}
           </mesh>
           {/* Door Panel - Wood Texture with Beveled Inset */}
           <group position={[0, -0.05, 0]}>
                {/* Main Panel */}
                <mesh castShadow receiveShadow>
                    <boxGeometry args={[feature.width * 0.88, 2.0, 0.05]} />
                    {WoodMat}
                </mesh>
                {/* Inset Detail (Paneling) */}
                <mesh position={[0, 0, 0.03]} castShadow receiveShadow>
                    <boxGeometry args={[feature.width * 0.6, 1.4, 0.02]} />
                    <meshStandardMaterial color={objectColor} roughness={0.6} transparent={transparent} opacity={opacity} />
                </mesh>
           </group>
           
           {/* Handle - Gold */}
           <mesh position={[feature.width/2 - 0.2, 0, 0.04]} castShadow>
              <sphereGeometry args={[0.05, 16, 16]} />
              {HandleMat}
           </mesh>
        </group>
      );
  }

  if (feature.type === 'window') {
      return (
        <group position={[feature.x, 1.5, feature.y]} rotation={[0, -radian, 0]} onClick={handleClick}>
           {/* Frame Top */}
           <mesh position={[0, 0.55, 0]} castShadow>
              <boxGeometry args={[feature.width + 0.1, 0.08, 0.15]} />
              {FrameMat}
           </mesh>
           {/* Frame Bottom (Sill) - Thicker */}
           <mesh position={[0, -0.55, 0]} castShadow>
               <boxGeometry args={[feature.width + 0.15, 0.1, 0.18]} />
               {FrameMat}
           </mesh>
           {/* Frame Sides */}
           <mesh position={[-feature.width/2 - 0.02, 0, 0]} castShadow>
               <boxGeometry args={[0.04, 1.1, 0.12]} />
               {FrameMat}
           </mesh>
           <mesh position={[feature.width/2 + 0.02, 0, 0]} castShadow>
               <boxGeometry args={[0.04, 1.1, 0.12]} />
               {FrameMat}
           </mesh>
           
           {/* Vertical Mullion */}
           <mesh position={[0, 0, 0]} castShadow>
               <boxGeometry args={[0.03, 1.1, 0.08]} />
               {FrameMat}
           </mesh>

           {/* Glass - Refractive */}
           <mesh position={[-feature.width/4, 0, 0]}>
             <boxGeometry args={[feature.width/2 - 0.02, 1.0, 0.02]} />
             {GlassMat}
           </mesh>
           <mesh position={[feature.width/4, 0, 0]}>
             <boxGeometry args={[feature.width/2 - 0.02, 1.0, 0.02]} />
             {GlassMat}
           </mesh>
        </group>
      );
  }

  return null;
};

const RoomMesh: React.FC<{ room: Room; onClick: (room: Room) => void; darkMode: boolean; searchQuery: string; isSelected: boolean }> = ({ room, onClick, darkMode, searchQuery, isSelected }) => {
  const [hovered, setHovered] = useState(false);
  const floorMaterialRef = useRef<THREE.MeshPhysicalMaterial>(null);
  
  // Search Logic
  const isMatch = useMemo(() => {
     if (!searchQuery) return true;
     return room.name.toLowerCase().includes(searchQuery.toLowerCase());
  }, [searchQuery, room.name]);

  const opacity = searchQuery && !isMatch ? 0.05 : 1;
  const floorOpacity = searchQuery && !isMatch ? 0.05 : 0.8; 
  const transparent = true;

  // Determine Texture Type based on room
  let textureType: 'tile' | 'wood' | 'noise' = 'wood';
  if (room.type === 'hallway' || room.type === 'elevator') textureType = 'tile';
  if (room.type === 'stairs') textureType = 'noise';
  
  // Base Colors
  let baseColor = room.color;
  if (!baseColor || baseColor === "#000000" || baseColor === "#ffffff") {
      if (room.type === 'stairs' || room.type === 'elevator') baseColor = darkMode ? "#525252" : "#94a3b8";
      else if (room.type === 'hallway') baseColor = darkMode ? "#262626" : "#e2e8f0";
      else baseColor = darkMode ? "#3f2e22" : "#d4c5b0"; // Warm beige default for rooms
  }

  // Generate Floor Texture
  const floorTexture = useProceduralTexture(textureType, baseColor, darkMode);
  if (textureType === 'tile') {
      floorTexture.repeat.set(room.width/2, room.height/2);
  } else {
      floorTexture.repeat.set(1, 1);
  }

  // Atmospheric Lighting & Material Config
  const atmosphere = useMemo(() => {
    if (room.type === 'hallway') {
        return { 
            lightColor: darkMode ? '#818cf8' : '#e0f2fe',
            lightIntensity: 0.5,
            roughness: 0.3, 
            metalness: 0.1,
            clearcoat: 0.6
        };
    } else if (room.type === 'stairs' || room.type === 'elevator') {
        return {
            lightColor: '#ffffff',
            lightIntensity: 0.7,
            roughness: 0.6,
            metalness: 0.3,
            clearcoat: 0.1
        };
    } else {
        return {
            lightColor: darkMode ? '#fb923c' : '#ffedd5',
            lightIntensity: 0.6,
            roughness: 0.7, // Matte wood/carpet
            metalness: 0.0,
            clearcoat: 0.1
        };
    }
  }, [room.type, darkMode]);

  const wallColor = darkMode ? "#0a0a0a" : "#1e293b"; 
  const wallOpacity = opacity * 0.4;
  const textColor = darkMode ? "#ffffff" : "#0f172a";

  useFrame((state) => {
    if (floorMaterialRef.current) {
        if (isSelected) {
            const time = state.clock.elapsedTime;
            const intensity = (Math.sin(time * 3) + 1) * 0.15 + 0.1;
            floorMaterialRef.current.emissive.setHex(0x3b82f6); 
            floorMaterialRef.current.emissiveIntensity = intensity;
        } else if (hovered && !searchQuery) {
             floorMaterialRef.current.emissive.setHex(0x3b82f6);
             floorMaterialRef.current.emissiveIntensity = 0.1;
        } else {
            floorMaterialRef.current.emissive.setHex(0x000000);
            floorMaterialRef.current.emissiveIntensity = 0;
        }
    }
  });

  return (
    <group position={[room.x, 0, room.y]}>
      {/* Point Light for Mood */}
      {opacity > 0.5 && (
        <pointLight 
            position={[0, WALL_HEIGHT - 0.2, 0]} 
            color={atmosphere.lightColor} 
            intensity={atmosphere.lightIntensity} 
            distance={Math.max(room.width, room.height) * 1.5} 
            decay={2}
        />
      )}

      {/* Floor - Using MeshPhysicalMaterial for Reflections/Clearcoat */}
      <mesh 
        position={[0, 0, 0]} 
        onClick={(e) => { e.stopPropagation(); onClick(room); }}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
        receiveShadow
      >
        <boxGeometry args={[Math.max(0.1, room.width - 0.15), 0.1, Math.max(0.1, room.height - 0.15)]} />
        <meshPhysicalMaterial 
          ref={floorMaterialRef}
          map={floorTexture}
          color={baseColor}
          roughness={atmosphere.roughness}
          metalness={atmosphere.metalness}
          clearcoat={atmosphere.clearcoat}
          clearcoatRoughness={0.2}
          transparent={transparent}
          opacity={floorOpacity}
        />
      </mesh>
      
      {/* Label */}
      {opacity > 0.5 && (
        <group position={[0, WALL_HEIGHT + 1.5, 0]}>
            <Text
                fontSize={0.4}
                fontWeight={600}
                color={textColor}
                anchorX="center"
                anchorY="bottom"
                outlineWidth={0.02}
                outlineColor={darkMode ? "#000000" : "#ffffff"}
            >
                {room.name.toUpperCase()}
            </Text>
            <mesh position={[0, -0.75, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 1.5]} />
                <meshBasicMaterial color={textColor} transparent opacity={0.3} />
            </mesh>
        </group>
      )}

      {/* Walls */}
      <group>
        <mesh position={[0, WALL_HEIGHT / 2, -room.height / 2]} castShadow receiveShadow>
          <boxGeometry args={[room.width, WALL_HEIGHT, 0.08]} />
          <meshStandardMaterial color={wallColor} transparent opacity={wallOpacity} roughness={0.1} metalness={0.1} />
        </mesh>
        <mesh position={[0, WALL_HEIGHT / 2, room.height / 2]} castShadow receiveShadow>
          <boxGeometry args={[room.width, WALL_HEIGHT, 0.08]} />
          <meshStandardMaterial color={wallColor} transparent opacity={wallOpacity} roughness={0.1} metalness={0.1} />
        </mesh>
        <mesh position={[-room.width / 2, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, WALL_HEIGHT, room.height]} />
          <meshStandardMaterial color={wallColor} transparent opacity={wallOpacity} roughness={0.1} metalness={0.1} />
        </mesh>
        <mesh position={[room.width / 2, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.08, WALL_HEIGHT, room.height]} />
          <meshStandardMaterial color={wallColor} transparent opacity={wallOpacity} roughness={0.1} metalness={0.1} />
        </mesh>
        {/* Wall Tops */}
        <mesh position={[0, WALL_HEIGHT, -room.height / 2]}>
          <boxGeometry args={[room.width, 0.05, 0.08]} />
          <meshStandardMaterial color={wallColor} opacity={wallOpacity * 2} transparent />
        </mesh>
        <mesh position={[0, WALL_HEIGHT, room.height / 2]}>
          <boxGeometry args={[room.width, 0.05, 0.08]} />
          <meshStandardMaterial color={wallColor} opacity={wallOpacity * 2} transparent />
        </mesh>
        <mesh position={[-room.width / 2, WALL_HEIGHT, 0]}>
          <boxGeometry args={[0.08, 0.05, room.height]} />
          <meshStandardMaterial color={wallColor} opacity={wallOpacity * 2} transparent />
        </mesh>
         <mesh position={[room.width / 2, WALL_HEIGHT, 0]}>
          <boxGeometry args={[0.08, 0.05, room.height]} />
          <meshStandardMaterial color={wallColor} opacity={wallOpacity * 2} transparent />
        </mesh>
      </group>
      
      {room.features && room.features.map((feature, idx) => (
        <FeatureMesh 
            key={`${room.id}-feat-${idx}`} 
            feature={feature} 
            darkMode={darkMode} 
            opacity={opacity} 
            onClick={() => onClick(room)}
        />
      ))}
    </group>
  );
};

const PathLine: React.FC<{ path: Point[]; currentFloor: number; darkMode: boolean }> = ({ path, currentFloor, darkMode }) => {
  const points = useMemo(() => {
    return path
        .filter(p => p.floor === currentFloor)
        .map(p => new THREE.Vector3(p.x, 0.3, p.y));
  }, [path, currentFloor]);

  if (points.length < 2) return null;

  return (
    <Line
      points={points}
      color={darkMode ? "#3b82f6" : "#2563eb"} // Brighter blue path
      lineWidth={4}
      transparent
      opacity={0.9}
      dashed={false}
    />
  );
};

const MovingMarker: React.FC<{ path: Point[]; isFirstPerson: boolean; currentFloor: number }> = ({ path, isFirstPerson, currentFloor }) => {
  const meshRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const speed = 4; 
  const progressRef = useRef(0);

  useFrame((state, delta) => {
    if (path.length < 2 || !meshRef.current) return;
    
    progressRef.current += delta * speed;
    
    let totalDistance = 0;
    for(let i=0; i<path.length-1; i++) {
        const d = Math.sqrt(Math.pow(path[i+1].x - path[i].x, 2) + Math.pow(path[i+1].y - path[i].y, 2));
        totalDistance += d;
    }

    let currentTraveled = progressRef.current % totalDistance; 
    
    let accumulated = 0;
    let p1 = path[0];
    let p2 = path[1];
    let currentSegmentFloor = p1.floor;
    
    for(let i=0; i<path.length-1; i++) {
        const segLen = Math.sqrt(Math.pow(path[i+1].x - path[i].x, 2) + Math.pow(path[i+1].y - path[i].y, 2));
        if (currentTraveled >= accumulated && currentTraveled <= accumulated + segLen) {
            p1 = path[i];
            p2 = path[i+1];
            currentSegmentFloor = p1.floor;
            const t = (currentTraveled - accumulated) / segLen;
            
            meshRef.current.position.x = THREE.MathUtils.lerp(p1.x, p2.x, t);
            meshRef.current.position.z = THREE.MathUtils.lerp(p1.y, p2.y, t); 
            
            const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
            meshRef.current.rotation.y = -angle + Math.PI / 2;
            break;
        }
        accumulated += segLen;
    }

    meshRef.current.position.y = 0.5 + Math.sin(state.clock.elapsedTime * 10) * 0.1;
    meshRef.current.visible = (currentSegmentFloor === currentFloor);

    if (isFirstPerson && currentSegmentFloor === currentFloor) {
        const idealPos = new THREE.Vector3(meshRef.current.position.x, 1.5, meshRef.current.position.z);
        camera.position.lerp(idealPos, 0.1);
        
        const lookAtPos = new THREE.Vector3(
            THREE.MathUtils.lerp(p1.x, p2.x, 1.1), 
            1.5, 
            THREE.MathUtils.lerp(p1.y, p2.y, 1.1)
        );
        camera.lookAt(lookAtPos.x, 1.0, lookAtPos.z);
    }
  });

  return (
    <group ref={meshRef}>
        <mesh rotation={[Math.PI/2,0,0]}>
            <coneGeometry args={[0.3, 0.6, 8]} />
            <meshStandardMaterial color="#2563eb" emissive="#2563eb" emissiveIntensity={0.5} />
        </mesh>
    </group>
  );
};

const MapVisualizer: React.FC<MapVisualizerProps> = ({ mapData, path, startPoint, endPoint, onRoomClick, isFirstPerson, currentFloor, darkMode, searchQuery, selectedRoomId }) => {
  
  const visibleRooms = useMemo(() => {
    return mapData?.rooms.filter(r => (r.floor || 1) === currentFloor) || [];
  }, [mapData, currentFloor]);

  const bgColor = darkMode ? '#0f172a' : '#f8fafc'; // Slate 900 vs Slate 50
  const gridColor1 = darkMode ? '#1e293b' : '#e2e8f0';
  const gridColor2 = darkMode ? '#334155' : '#cbd5e1';

  return (
    <Canvas shadows camera={{ position: [0, 40, 20], fov: 45 }}>
      <color attach="background" args={[bgColor]} />
      
      {/* 
         Enhanced Global Lighting
         - Low ambient to let materials interact with lights
         - Environment Map is KEY for reflections (metal/glass/polished floors)
      */}
      <ambientLight intensity={darkMode ? 0.2 : 0.4} />
      <directionalLight 
        position={[20, 50, 20]} 
        intensity={darkMode ? 0.5 : 0.8} 
        castShadow 
        shadow-mapSize={[2048, 2048]}
      />
      {/* Environment map provides reflections. Essential for PBR. */}
      <Environment preset="city" background={false} blur={0.6} />
      
      {!isFirstPerson && <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.1} dampingFactor={0.1} />}

      <group>
        {visibleRooms.map((room) => (
          <RoomMesh 
            key={room.id} 
            room={room} 
            onClick={onRoomClick} 
            darkMode={darkMode} 
            searchQuery={searchQuery}
            isSelected={selectedRoomId === room.id}
          />
        ))}
      </group>

      {/* Start Marker */}
      {startPoint && startPoint.floor === currentFloor && (
        <group position={[startPoint.x, 0.5, startPoint.y]}>
            <mesh position={[0,0.5,0]}>
                 <sphereGeometry args={[0.4, 32, 32]} />
                 <meshPhysicalMaterial color="#22c55e" roughness={0.1} metalness={0.5} clearcoat={1} />
            </mesh>
            <pointLight distance={3} intensity={2} color="#22c55e" />
            <Html position={[0, 1.5, 0]} center>
                <div className="bg-green-600 text-white shadow-xl text-[10px] font-bold px-2 py-0.5 rounded-sm whitespace-nowrap uppercase tracking-wider">Start</div>
            </Html>
        </group>
      )}

      {/* End Marker */}
      {endPoint && endPoint.floor === currentFloor && (
        <group position={[endPoint.x, 0.5, endPoint.y]}>
             <mesh position={[0,0.5,0]}>
                 <boxGeometry args={[0.6, 0.6, 0.6]} />
                 <meshPhysicalMaterial color="#ef4444" roughness={0.1} metalness={0.5} clearcoat={1} />
            </mesh>
            <pointLight distance={3} intensity={2} color="#ef4444" />
            <Html position={[0, 1.5, 0]} center>
                <div className="bg-red-600 text-white shadow-xl text-[10px] font-bold px-2 py-0.5 rounded-sm whitespace-nowrap uppercase tracking-wider">Finish</div>
            </Html>
        </group>
      )}

      <PathLine path={path} currentFloor={currentFloor} darkMode={darkMode} />
      {path.length > 0 && <MovingMarker path={path} isFirstPerson={isFirstPerson} currentFloor={currentFloor} />} 

      <ContactShadows resolution={1024} scale={100} blur={2.5} opacity={0.2} far={10} color={darkMode ? "#000" : "#94a3b8"} />
      <gridHelper args={[100, 100, gridColor1, gridColor2]} position={[0, -0.05, 0]} />
    </Canvas>
  );
};

export default MapVisualizer;