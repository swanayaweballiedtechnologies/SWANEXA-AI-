/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Clock,
  Compass,
  Eye,
  Layers,
  Lock,
  Navigation,
  RotateCw,
  Sparkles,
  Video,
} from 'lucide-react';
import type {
  CampusBuildingEntity,
  CampusFloorEntity,
  CampusLocationNode,
  CampusRouteSolution,
} from '../types/erpModules';
import Campus2DNavigator from './Campus2DNavigator';

interface Campus3DViewportProps {
  buildings: CampusBuildingEntity[];
  floors: CampusFloorEntity[];
  nodes: CampusLocationNode[];
  route: CampusRouteSolution | null;
  selectedNodeId: string | null;
  onSelectNode: (node: CampusLocationNode) => void;
  addon3dUnlocked: boolean;
  isLeadership?: boolean;
  onActivate3dAddon?: () => void;
  walkthroughVideoUrl?: string;
}

type CameraPreset = 'AERIAL' | 'ROUTE' | 'ENTRANCE' | 'ORBIT';
type TimeSlotKey = '09:30' | '12:00' | '14:00' | '17:00';

const TIME_SLOTS: { key: TimeSlotKey; label: string; sunPos: [number, number, number]; sunColor: number; ambientHex: number }[] = [
  { key: '09:30', label: '09:30 AM · Morning Exam', sunPos: [28, 34, 22], sunColor: 0xfff3db, ambientHex: 0x162442 },
  { key: '12:00', label: '12:00 PM · Midday Campus', sunPos: [8, 48, 12], sunColor: 0xffffff, ambientHex: 0x1e2d4f },
  { key: '14:00', label: '02:00 PM · Afternoon Jury', sunPos: [-22, 36, 18], sunColor: 0xffedd5, ambientHex: 0x1a2644 },
  { key: '17:00', label: '05:00 PM · Evening Dusk', sunPos: [-34, 18, 26], sunColor: 0xfdba74, ambientHex: 0x101830 },
];

export default function Campus3DViewport({
  buildings,
  floors,
  nodes,
  route,
  selectedNodeId,
  onSelectNode,
  addon3dUnlocked,
  isLeadership = false,
  onActivate3dAddon,
  walkthroughVideoUrl,
}: Campus3DViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [previewUnlocked, setPreviewUnlocked] = useState(false);
  const [fallback2d, setFallback2d] = useState(false);
  const [floorSlice, setFloorSlice] = useState<number | 'ALL'>('ALL');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('AERIAL');
  const [timeSlot, setTimeSlot] = useState<TimeSlotKey>('09:30');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);

  const has3dAccess = addon3dUnlocked || previewUnlocked;

  const mapTo3D = useMemo(() => {
    return (node: CampusLocationNode) => {
      const worldX = ((node.x - 500) / 500) * 26;
      const worldZ = ((node.y - 300) / 300) * 18;
      const worldY = node.levelNumber * 3.8 + 1.4;
      return new THREE.Vector3(worldX, worldY, worldZ);
    };
  }, []);

  const targetPresetPose = useMemo(() => {
    if (cameraPreset === 'ENTRANCE') {
      return { pos: new THREE.Vector3(0, 10, 34), target: new THREE.Vector3(0, 2, 10) };
    }
    if (cameraPreset === 'ROUTE' && route && route.pathNodes.length > 0) {
      const dest = mapTo3D(route.pathNodes[route.pathNodes.length - 1]);
      return {
        pos: new THREE.Vector3(dest.x + 14, dest.y + 12, dest.z + 18),
        target: dest,
      };
    }
    return { pos: new THREE.Vector3(24, 24, 32), target: new THREE.Vector3(0, 2.5, 0) };
  }, [cameraPreset, route, mapTo3D]);

  useEffect(() => {
    if (!has3dAccess || fallback2d) return;
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    let scene: THREE.Scene;
    let camera: THREE.PerspectiveCamera;
    let controls: OrbitControls;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let rafId = 0;
    let isDisposed = false;

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setFallback2d(true);
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(glRendererName);

    const width = Math.max(320, mount.clientWidth);
    const height = Math.max(320, mount.clientHeight || 480);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b1d);
    scene.fog = new THREE.FogExp2(0x060b1d, 0.0085);

    camera = new THREE.PerspectiveCamera(44, width / height, 0.25, 220);
    camera.position.copy(targetPresetPose.pos);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minDistance = 8;
    controls.maxDistance = 85;
    controls.target.copy(targetPresetPose.target);

    if (!isSoftwareGl) {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
    }

    // 4D Time Lighting
    const slotInfo = TIME_SLOTS.find((t) => t.key === timeSlot) || TIME_SLOTS[0];
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, slotInfo.ambientHex, 0.7);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(slotInfo.sunColor, 1.45);
    sunLight.position.set(...slotInfo.sunPos);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -35;
      sunLight.shadow.camera.right = 35;
      sunLight.shadow.camera.top = 35;
      sunLight.shadow.camera.bottom = -35;
    }
    scene.add(sunLight);

    // Campus Ground Plaza & Grid
    const groundGeo = new THREE.PlaneGeometry(90, 72);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x091124, roughness: 0.9, metalness: 0.05 });
    disposableGeometries.push(groundGeo);
    disposableMaterials.push(groundMat);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    const grid = new THREE.GridHelper(84, 28, 0x1e3a8a, 0x0f172a);
    grid.position.y = 0.03;
    scene.add(grid);

    // Architectural Buildings (Multi-part stepped plinth + glass floor slabs + cornice + entrance canopy)
    const clickableMeshes: { mesh: THREE.Object3D; node?: CampusLocationNode }[] = [];

    buildings.forEach((b) => {
      const bGroup = new THREE.Group();
      const bNodes = nodes.filter((n) => n.buildingId === b.id);
      const avgX = bNodes.length
        ? bNodes.reduce((s, n) => s + ((n.x - 500) / 500) * 26, 0) / bNodes.length
        : b.gridX;
      const avgZ = bNodes.length
        ? bNodes.reduce((s, n) => s + ((n.y - 300) / 300) * 18, 0) / bNodes.length
        : b.gridZ;

      const bw = Math.max(8, Math.min(18, b.widthUnits));
      const bd = Math.max(6, Math.min(14, b.depthUnits));

      // Stone plinth base
      const plinthGeo = new THREE.BoxGeometry(bw + 1.4, 0.55, bd + 1.4);
      const plinthMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.1 });
      disposableGeometries.push(plinthGeo);
      disposableMaterials.push(plinthMat);
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(avgX, 0.275, avgZ);
      plinth.receiveShadow = !isSoftwareGl;
      bGroup.add(plinth);

      const accent = new THREE.Color(b.accentColor || '#38bdf8');
      for (let f = 0; f < b.floorsCount; f++) {
        const isFocused = floorSlice === 'ALL' || floorSlice === f;
        const floorY = 0.6 + f * 3.8;

        // Concrete structural floor slab
        const slabGeo = new THREE.BoxGeometry(bw, 0.3, bd);
        const slabMat = new THREE.MeshStandardMaterial({
          color: isFocused ? 0x1e293b : 0x0f172a,
          roughness: 0.6,
          metalness: 0.2,
          transparent: !isFocused,
          opacity: isFocused ? 1 : 0.3,
        });
        disposableGeometries.push(slabGeo);
        disposableMaterials.push(slabMat);
        const slab = new THREE.Mesh(slabGeo, slabMat);
        slab.position.set(avgX, floorY, avgZ);
        slab.castShadow = !isSoftwareGl;
        slab.receiveShadow = !isSoftwareGl;
        bGroup.add(slab);

        // Glazed Curtain Wall Volume
        const wallGeo = new THREE.BoxGeometry(bw - 0.5, 3.1, bd - 0.5);
        const wallMat = new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.2,
          metalness: 0.35,
          transparent: true,
          opacity: isFocused ? 0.22 : 0.06,
        });
        disposableGeometries.push(wallGeo);
        disposableMaterials.push(wallMat);
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.set(avgX, floorY + 1.7, avgZ);
        bGroup.add(wall);
      }

      // Rooftop architectural cornice
      const roofY = 0.6 + b.floorsCount * 3.8;
      const roofGeo = new THREE.BoxGeometry(bw + 0.6, 0.35, bd + 0.6);
      const roofMat = new THREE.MeshStandardMaterial({
        color: accent,
        roughness: 0.35,
        metalness: 0.5,
        emissive: accent,
        emissiveIntensity: 0.16,
      });
      disposableGeometries.push(roofGeo);
      disposableMaterials.push(roofMat);
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(avgX, roofY, avgZ);
      bGroup.add(roof);

      scene.add(bGroup);
    });

    // Render Interactive Facility / Room Nodes
    nodes.forEach((node) => {
      if (floorSlice !== 'ALL' && node.levelNumber !== floorSlice && node.nodeType !== 'ENTRANCE') return;
      const pos = mapTo3D(node);
      const isSelected = node.id === selectedNodeId;
      const onRoute = route?.pathNodeIds.includes(node.id);

      let colorHex = 0x38bdf8;
      if (node.occupancyStatus === 'EXAM_IN_PROGRESS') colorHex = 0xf43f5e;
      else if (node.occupancyStatus === 'RESERVED') colorHex = 0xf59e0b;
      else if (node.nodeType === 'ELEVATOR' || node.nodeType === 'RAMP') colorHex = 0x10b981;
      else if (node.occupancyStatus === 'OCCUPIED') colorHex = 0xa78bfa;

      // In 4D afternoon slot (14:00), highlight Wing B Jury Hall
      if (timeSlot === '14:00' && node.roomCode === 'B-102') {
        colorHex = 0xf43f5e;
      }

      if (isSelected) colorHex = 0xfbbf24;

      const geo =
        node.nodeType === 'EXAM_HALL'
          ? new THREE.BoxGeometry(2.1, 1.4, 1.8)
          : new THREE.CylinderGeometry(0.65, 0.65, 1.1, 16);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: isSelected || onRoute ? 0.55 : 0.25,
        roughness: 0.25,
        metalness: 0.3,
      });
      disposableGeometries.push(geo);
      disposableMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.castShadow = !isSoftwareGl;
      scene.add(mesh);
      clickableMeshes.push({ mesh, node });
    });

    // Render 3D Wayfinding Path Ribbon
    if (route && route.pathNodes.length >= 2) {
      const pts = route.pathNodes.map((pn) => {
        const v = mapTo3D(pn);
        v.y += 0.25;
        return v;
      });
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(20, pts.length * 10), 0.22, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.7,
        roughness: 0.2,
      });
      disposableGeometries.push(tubeGeo);
      disposableMaterials.push(tubeMat);
      scene.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    // Raycaster interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (moved > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes.map((c) => c.mesh), false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const found = clickableMeshes.find((c) => c.mesh === hitObj);
        if (found?.node) {
          onSelectNode(found.node);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback2d(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!mount || isDisposed) return;
      const w = Math.max(320, mount.clientWidth);
      const h = Math.max(320, mount.clientHeight || 480);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let orbitAngle = 0;
    let prevTime = performance.now();
    const animate = () => {
      if (isDisposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      if (cameraPreset === 'ORBIT') {
        orbitAngle += dt * 0.25;
        camera.position.x = Math.cos(orbitAngle) * 34;
        camera.position.z = Math.sin(orbitAngle) * 34;
        camera.position.y = 22;
        controls.target.set(0, 2, 0);
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPresetPose.pos.x, 4, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPresetPose.pos.y, 4, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPresetPose.pos.z, 4, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetPresetPose.target.x, 4, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetPresetPose.target.y, 4, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetPresetPose.target.z, 4, dt);
      }

      controls.update();
      renderer.render(scene, camera);

      if (!isSoftwareGl || cameraPreset === 'ORBIT') {
        rafId = requestAnimationFrame(animate);
      }
    };

    const onControlChange = () => {
      if (isSoftwareGl && !isDisposed && cameraPreset !== 'ORBIT') {
        renderer.render(scene, camera);
      }
    };
    controls.addEventListener('change', onControlChange);
    rafId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      envRT?.dispose();
      pmremGenerator?.dispose();
      renderer.dispose();
    };
  }, [has3dAccess, fallback2d, buildings, nodes, route, selectedNodeId, floorSlice, timeSlot, cameraPreset, mapTo3D, targetPresetPose, onSelectNode]);

  // Subscription Add-on Gate (allows interactive 3D Preview OR instant Add-on upgrade)
  if (!has3dAccess) {
    return (
      <div className="bg-[#060b1d] border border-violet-500/30 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="text-[11px] font-mono uppercase tracking-widest text-violet-300 font-bold flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> OPTIONAL ADD-ON · 3D &amp; 4D SMART CAMPUS EXPERIENCE
            </span>
            <h3 className="text-xl font-serif font-bold text-white">
              Interactive 3D Digital Twin &amp; Walkthrough Tour
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              2D Smart Campus Maps, Exam Seat Control, and QR Wayfinding are included in your standard institution plan. Upgrade to unlock 3D multi-floor campus architecture, 4D session occupancy heatmaps, and virtual walkthrough video hosting—or launch an interactive preview below before activating.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewUnlocked(true)}
              className="px-4 py-2 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-semibold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview 3D Experience
            </button>
            {isLeadership && onActivate3dAddon && (
              <button
                type="button"
                onClick={onActivate3dAddon}
                className="px-4 py-2 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Activate 3D Add-On
              </button>
            )}
          </div>
        </div>

        <Campus2DNavigator
          buildings={buildings}
          floors={floors}
          nodes={nodes}
          edges={[]}
          selectedBuildingId="ALL"
          selectedLevel={floorSlice}
          selectedNodeId={selectedNodeId}
          route={route}
          accessibleOnly={false}
          onSelectBuilding={() => {}}
          onSelectLevel={setFloorSlice}
          onSelectNode={onSelectNode}
        />
      </div>
    );
  }

  // Fallback to 2D Map if user switches or WebGL fails
  if (fallback2d) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between bg-[#091128] border border-slate-800 rounded-xl px-4 py-2.5 text-xs">
          <span className="text-slate-300 font-mono">Showing 2D Interactive Blueprint Mode</span>
          <button
            type="button"
            onClick={() => setFallback2d(false)}
            className="px-3 py-1 bg-sky-500/20 border border-sky-400/40 text-sky-200 rounded-lg font-semibold cursor-pointer"
          >
            Return to 3D Campus
          </button>
        </div>
        <Campus2DNavigator
          buildings={buildings}
          floors={floors}
          nodes={nodes}
          edges={[]}
          selectedBuildingId="ALL"
          selectedLevel={floorSlice}
          selectedNodeId={selectedNodeId}
          route={route}
          accessibleOnly={false}
          onSelectBuilding={() => {}}
          onSelectLevel={setFloorSlice}
          onSelectNode={onSelectNode}
        />
      </div>
    );
  }

  return (
    <div className="relative bg-[#060b1d] border border-sky-500/25 rounded-xl overflow-hidden">
      {/* Top 3D Viewport Bar */}
      <div className="px-4 py-2.5 bg-[#091128] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-sky-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-white font-bold">
            Interactive 3D &amp; 4D Campus Twin
          </span>
          {!addon3dUnlocked && previewUnlocked && (
            <span className="text-[11px] font-mono text-amber-300">· Interactive Preview Mode</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {walkthroughVideoUrl && (
            <button
              type="button"
              onClick={() => setShowVideoModal(true)}
              className="px-2.5 py-1 bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/40 text-violet-200 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Video className="w-3.5 h-3.5" /> Walkthrough Video
            </button>
          )}
          <button
            type="button"
            onClick={() => setFallback2d(true)}
            className="px-2.5 py-1 bg-[#060b1d] border border-slate-700 text-slate-300 hover:text-white rounded-lg text-[11px] font-semibold cursor-pointer"
          >
            Switch to 2D Map
          </button>
          {!addon3dUnlocked && isLeadership && onActivate3dAddon && (
            <button
              type="button"
              onClick={onActivate3dAddon}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-[11px] cursor-pointer"
            >
              Unlock Permanently
            </button>
          )}
        </div>
      </div>

      {/* Unobstructed Three.js Mount */}
      <div ref={containerRef} className="w-full h-[460px] md:h-[520px] relative select-none" />

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="p-3 bg-[#091128] border-t border-slate-800 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-400 mr-1 flex items-center gap-1">
              <Compass className="w-3 h-3 text-sky-400" /> View:
            </span>
            {(
              [
                { id: 'AERIAL', label: 'Aerial' },
                { id: 'ENTRANCE', label: 'Gate' },
                { id: 'ROUTE', label: 'Target Hall' },
                { id: 'ORBIT', label: '360° Tour' },
              ] as { id: CameraPreset; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCameraPreset(p.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer flex items-center gap-1 ${
                  cameraPreset === p.id
                    ? 'bg-sky-500 text-black font-bold'
                    : 'bg-[#060b1d] border border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {p.id === 'ORBIT' && <RotateCw className="w-3 h-3" />}
                {p.id === 'ROUTE' && <Navigation className="w-3 h-3" />}
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-slate-400 mr-1 flex items-center gap-1">
              <Layers className="w-3 h-3 text-amber-400" /> Floor:
            </span>
            {(['ALL', 0, 1, 2] as const).map((lvl) => (
              <button
                key={String(lvl)}
                type="button"
                onClick={() => setFloorSlice(lvl)}
                className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                  floorSlice === lvl
                    ? 'bg-amber-500 text-black font-bold'
                    : 'bg-[#060b1d] border border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                {lvl === 'ALL' ? 'All' : lvl === 0 ? 'GF' : `${lvl}F`}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              className="ml-2 px-2 py-1 text-[10px] font-mono text-slate-400 hover:text-white underline cursor-pointer"
            >
              {dockCollapsed ? 'Show 4D Time' : 'Hide 4D'}
            </button>
          </div>
        </div>

        {/* 4D Time-Based Exam Schedule & Lighting Scrubber */}
        {!dockCollapsed && (
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[10px] font-mono uppercase text-violet-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> 4D Campus Schedule Simulation:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => setTimeSlot(slot.key)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    timeSlot === slot.key
                      ? 'bg-violet-500/25 border border-violet-400 text-violet-200 font-bold'
                      : 'bg-[#060b1d] border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Walkthrough Video Modal */}
      {showVideoModal && walkthroughVideoUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#060b1d] border border-slate-700 rounded-xl max-w-3xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-violet-400" />
                Campus Walkthrough Video Tour
              </h4>
              <button
                type="button"
                onClick={() => setShowVideoModal(false)}
                className="px-3 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
            <video src={walkthroughVideoUrl} controls className="w-full rounded-lg bg-black max-h-[420px]" />
          </div>
        </div>
      )}
    </div>
  );
}
