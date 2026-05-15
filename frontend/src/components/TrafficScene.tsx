import { useRef, useMemo, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sprite, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { Road, VehiclePosition, RoadState, TrafficEvent } from '../types';

const CITY_CENTER = { lng: 116.4, lat: 39.95 };
const SCALE_FACTOR = 10000;

const HEIGHT_BUCKETS = [
  { min: 0, max: 20, color: '#a8d5e2' },
  { min: 20, max: 50, color: '#7ab8c9' },
  { min: 50, max: 80, color: '#4a9bb5' },
  { min: 80, max: 120, color: '#2d7d99' },
  { min: 120, max: 500, color: '#1a5f7a' },
];

const LOD_DISTANCES = {
  FULL: 1000,
  SIMPLIFIED: 3000,
  SPRITE: 10000,
};

const MAX_BUILDINGS_PER_BATCH = 20000;
const MAX_VEHICLES = 5000;
const MAX_DOM_MARKERS = 200;

function lngLatToXY(lng: number, lat: number): [number, number] {
  return [
    (lng - CITY_CENTER.lng) * SCALE_FACTOR,
    (lat - CITY_CENTER.lat) * SCALE_FACTOR,
  ];
}

function douglasPeucker(points: THREE.Vector3[], tolerance: number): THREE.Vector3[] {
  if (points.length <= 2) return points;

  let maxDist = 0;
  let maxIndex = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDistance(points[i], first, last);
    if (dist > maxDist) {
      maxDist = dist;
      maxIndex = i;
    }
  }

  if (maxDist > tolerance) {
    const left = douglasPeucker(points.slice(0, maxIndex + 1), tolerance);
    const right = douglasPeucker(points.slice(maxIndex), tolerance);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

function perpendicularDistance(point: THREE.Vector3, lineStart: THREE.Vector3, lineEnd: THREE.Vector3): number {
  const dx = lineEnd.x - lineStart.x;
  const dz = lineEnd.z - lineStart.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len === 0) return point.distanceTo(lineStart);

  const t = Math.max(0, Math.min(1, ((point.x - lineStart.x) * dx + (point.z - lineStart.z) * dz) / (len * len)));
  const projX = lineStart.x + t * dx;
  const projZ = lineStart.z + t * dz;
  return Math.sqrt((point.x - projX) ** 2 + (point.z - projZ) ** 2);
}

function getHeightBucket(height: number): number {
  for (let i = 0; i < HEIGHT_BUCKETS.length; i++) {
    if (height >= HEIGHT_BUCKETS[i].min && height < HEIGHT_BUCKETS[i].max) {
      return i;
    }
  }
  return HEIGHT_BUCKETS.length - 1;
}

interface BuildingData {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  bucket: number;
}

interface BuildingsProps {
  count?: number;
}

function OptimizedBuildings({ count = 100000 }: BuildingsProps) {
  const { camera } = useThree();
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const [loadedBatches, setLoadedBatches] = useState<number[]>([]);
  const frameCountRef = useRef(0);

  const buildingsByBucket = useMemo(() => {
    const buckets: BuildingData[][] = HEIGHT_BUCKETS.map(() => []);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 2000;
      const z = (Math.random() - 0.5) * 2000;
      const width = 10 + Math.random() * 30;
      const depth = 10 + Math.random() * 30;
      const height = 5 + Math.random() * 150;
      const bucket = getHeightBucket(height);
      buckets[bucket].push({ x, z, width, depth, height, bucket });
    }
    return buckets;
  }, [count]);

  useEffect(() => {
    let batchIndex = 0;
    const loadBatch = () => {
      if (batchIndex < 5 && loadedBatches.length < 5) {
        setLoadedBatches((prev) => [...prev, batchIndex]);
        batchIndex++;
        if (batchIndex < 5) {
          requestAnimationFrame(loadBatch);
        }
      }
    };
    requestAnimationFrame(loadBatch);
  }, []);

  useFrame(() => {
    frameCountRef.current++;
    if (frameCountRef.current % 2 !== 0) return;

    const dummy = new THREE.Object3D();
    const cameraPos = camera.position;

    meshRefs.current.forEach((mesh, bucketIndex) => {
      if (!mesh) return;
      const buildings = buildingsByBucket[bucketIndex];
      if (!buildings) return;

      let visibleCount = 0;
      buildings.forEach((b, i) => {
        const dist = Math.sqrt((b.x - cameraPos.x) ** 2 + (b.z - cameraPos.z) ** 2);

        if (dist > LOD_DISTANCES.SPRITE) return;
        if (visibleCount >= MAX_BUILDINGS_PER_BATCH) return;

        const scale = dist < LOD_DISTANCES.FULL ? 1 : dist < LOD_DISTANCES.SIMPLIFIED ? 0.8 : 0;
        if (scale === 0) return;

        dummy.position.set(b.x, b.height / 2, b.z);
        dummy.scale.set(b.width * scale, b.height * scale, b.depth * scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(visibleCount, dummy.matrix);

        const color = new THREE.Color(HEIGHT_BUCKETS[bucket].color);
        const brightness = dist < LOD_DISTANCES.FULL ? 1 : 0.7;
        color.multiplyScalar(brightness);
        mesh.setColorAt(visibleCount, color);

        visibleCount++;
      });

      mesh.count = visibleCount;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    });
  });

  return (
    <group>
      {loadedBatches.map((bucketIndex) => {
        const buildings = buildingsByBucket[bucketIndex];
        return (
          <instancedMesh
            key={bucketIndex}
            ref={(el) => (meshRefs.current[bucketIndex] = el)}
            args={[undefined, undefined, Math.min(buildings.length, MAX_BUILDINGS_PER_BATCH)]}
            frustumCulled={true}
          >
            <boxGeometry args={[1, 1, 1]} />
            <meshStandardMaterial />
          </instancedMesh>
        );
      })}
    </group>
  );
}

interface BuildingSpritesProps {
  buildings: BuildingData[];
}

function BuildingSprites({ buildings }: BuildingSpritesProps) {
  const { camera } = useThree();

  const visibleBuildings = useMemo(() => {
    return buildings.filter((b) => {
      const dist = Math.sqrt((b.x - camera.position.x) ** 2 + (b.z - camera.position.z) ** 2);
      return dist >= LOD_DISTANCES.SIMPLIFIED && dist < LOD_DISTANCES.SPRITE;
    }).slice(0, 5000);
  }, [buildings, camera.position]);

  return (
    <group>
      {visibleBuildings.map((b, i) => (
        <Billboard key={i} position={[b.x, b.height / 2, b.z]}>
          <sprite scale={[b.width * 0.5, b.height, 1]}>
            <spriteMaterial color={HEIGHT_BUCKETS[b.bucket].color} transparent opacity={0.6} />
          </sprite>
        </Billboard>
      ))}
    </group>
  );
}

interface RoadsMeshProps {
  roads: Road[];
  roadStates: Map<string, RoadState>;
}

function OptimizedRoadsMesh({ roads, roadStates }: RoadsMeshProps) {
  const { camera } = useThree();
  const lineRefs = useRef<(THREE.Line | null)[]>([]);
  const geometryRef = useRef<THREE.BufferGeometry[]>([]);

  const simplifiedRoads = useMemo(() => {
    return roads.map((road) => {
      const points = road.geometry.coordinates.map(
        ([lng, lat]) => new THREE.Vector3(...lngLatToXY(lng, lat), 0.5)
      );
      const simplified = douglasPeucker(points, 0.0001 * SCALE_FACTOR);
      return { ...road, simplifiedPoints: simplified };
    });
  }, [roads]);

  useEffect(() => {
    geometryRef.current = simplifiedRoads.map((road) => {
      return new THREE.BufferGeometry().setFromPoints(road.simplifiedPoints);
    });
  }, [simplifiedRoads]);

  useFrame(() => {
    const cameraPos = camera.position;

    lineRefs.current.forEach((line, index) => {
      if (!line) return;
      const road = simplifiedRoads[index];
      if (!road) return;

      const centerX = road.simplifiedPoints.reduce((sum, p) => sum + p.x, 0) / road.simplifiedPoints.length;
      const centerZ = road.simplifiedPoints.reduce((sum, p) => sum + p.z, 0) / road.simplifiedPoints.length;
      const dist = Math.sqrt((centerX - cameraPos.x) ** 2 + (centerZ - cameraPos.z) ** 2);

      if (dist > 1500) {
        line.visible = false;
        return;
      }
      line.visible = true;

      const state = roadStates.get(road.id);
      const level = state?.congestion_level || 0;
      const colors: Record<number, string> = {
        0: '#808080',
        1: '#00cc66',
        2: '#ffcc00',
        3: '#ff6600',
        4: '#ff0000',
      };

      const material = line.material as THREE.LineBasicMaterial;
      if (material.color.getHexString() !== new THREE.Color(colors[level]).getHexString()) {
        material.color.set(colors[level]);
        material.needsUpdate = true;
      }
    });
  });

  return (
    <group>
      {simplifiedRoads.slice(0, 5000).map((road, i) => (
        <line
          key={road.id}
          ref={(el) => (lineRefs.current[i] = el)}
          geometry={geometryRef.current[i]}
          frustumCulled={true}
        >
          <lineBasicMaterial color="#555555" linewidth={road.level === 1 ? 4 : road.level === 2 ? 3 : 2} />
        </line>
      ))}
    </group>
  );
}

interface VehiclesProps {
  vehicles: VehiclePosition[];
}

function OptimizedVehicles({ vehicles }: VehiclesProps) {
  const { camera } = useThree();
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    if (!meshRef.current) return;
    const cameraPos = camera.position;

    const visibleVehicles = vehicles
      .filter((v) => {
        const [x, z] = lngLatToXY(v.lng, v.lat);
        const dist = Math.sqrt((x - cameraPos.x) ** 2 + (z - cameraPos.z) ** 2);
        return dist < 800;
      })
      .slice(0, MAX_VEHICLES);

    visibleVehicles.forEach((v, i) => {
      const [x, z] = lngLatToXY(v.lng, v.lat);
      dummy.position.set(x, 1, z);
      dummy.rotation.y = (v.direction * Math.PI) / 180;
      dummy.scale.set(2, 1, 4);
      dummy.updateMatrix();
      meshRef.current!.setMatrixAt(i, dummy.matrix);

      let color;
      if (v.speed > 60) color = new THREE.Color('#00cc66');
      else if (v.speed > 30) color = new THREE.Color('#ffcc00');
      else color = new THREE.Color('#ff0000');
      meshRef.current!.setColorAt(i, color);
    });

    meshRef.current.count = visibleVehicles.length;
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) {
      meshRef.current.instanceColor.needsUpdate = true;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_VEHICLES]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
}

interface EventsProps {
  events: TrafficEvent[];
}

function EventsMarkersPool({ events }: EventsProps) {
  const markerPoolRef = useRef<THREE.Mesh[]>([]);
  const { camera } = useThree();

  useEffect(() => {
    for (let i = 0; i < 50; i++) {
      const geometry = new THREE.ConeGeometry(5, 20, 6);
      const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      markerPoolRef.current.push(mesh);
    }
  }, []);

  useFrame(() => {
    const cameraPos = camera.position;
    const visibleEvents = events
      .filter((e) => {
        const [x, z] = lngLatToXY(e.lng, e.lat);
        const dist = Math.sqrt((x - cameraPos.x) ** 2 + (z - cameraPos.z) ** 2);
        return dist < 1000;
      })
      .slice(0, MAX_DOM_MARKERS);

    markerPoolRef.current.forEach((marker, i) => {
      if (i < visibleEvents.length) {
        const event = visibleEvents[i];
        const [x, z] = lngLatToXY(event.lng, event.lat);
        marker.position.set(x, 10, z);
        const colors: Record<string, string> = {
          accident: '#ff0000',
          construction: '#ff6600',
          control: '#0066ff',
        };
        (marker.material as THREE.MeshBasicMaterial).color.set(colors[event.type] || '#ffffff');
        marker.visible = true;
      } else {
        marker.visible = false;
      }
    });
  });

  return <group>{markerPoolRef.current.map((mesh, i) => <primitive key={i} object={mesh} />)}</group>;
}

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
      <planeGeometry args={[5000, 5000]} />
      <meshStandardMaterial color="#1a1a2e" />
    </mesh>
  );
}

interface SceneCleanupProps {
  children: React.ReactNode;
}

function SceneCleanup({ children }: SceneCleanupProps) {
  const { scene, gl } = useThree();

  useEffect(() => {
    return () => {
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          if (object.geometry) {
            object.geometry.dispose();
          }
          if (object.material) {
            if (Array.isArray(object.material)) {
              object.material.forEach((m) => m.dispose());
            } else {
              object.material.dispose();
            }
          }
        }
        if (object instanceof THREE.InstancedMesh) {
          if (object.geometry) object.geometry.dispose();
          if (object.material) {
            if (Array.isArray(object.material)) {
              object.material.forEach((m) => m.dispose());
            } else {
              object.material.dispose();
            }
          }
        }
      });
      gl.dispose();
      gl.forceContextLoss();
    };
  }, [scene, gl]);

  return <>{children}</>;
}

interface TrafficSceneProps {
  roads: Road[];
  roadStates: Map<string, RoadState>;
  vehicles: VehiclePosition[];
  events: TrafficEvent[];
}

export default function TrafficScene({ roads, roadStates, vehicles, events }: TrafficSceneProps) {
  return (
    <Canvas
      camera={{ position: [0, 500, 500], fov: 60 }}
      style={{ background: '#0a0a1a' }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      dpr={[1, 1.5]}
    >
      <SceneCleanup>
        <fog attach="fog" args={['#0a0a1a', 300, 1500]} />
        <ambientLight intensity={0.4} />
        <directionalLight position={[100, 200, 100]} intensity={0.8} />
        <pointLight position={[0, 200, 0]} intensity={0.5} />

        <Ground />
        <OptimizedBuildings count={100000} />
        <OptimizedRoadsMesh roads={roads} roadStates={roadStates} />
        <OptimizedVehicles vehicles={vehicles} />
        <EventsMarkersPool events={events} />

        <OrbitControls
          enableDamping
          dampingFactor={0.05}
          minDistance={50}
          maxDistance={1500}
          maxPolarAngle={Math.PI / 2.1}
        />
      </SceneCleanup>
    </Canvas>
  );
}
