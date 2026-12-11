/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  Box,
  Compass,
  MapPin,
  Navigation,
  QrCode,
  Search,
} from 'lucide-react';
import type {
  CampusBuildingEntity,
  CampusEntity,
  CampusFloorEntity,
  CampusLocationNode,
  CampusMediaAsset,
  CampusNavEdge,
  CampusRouteSolution,
  ExaminationRoom,
  SeatAllocation,
} from '../types/erpModules';
import { fetchPublicQrCampusLookup } from '../utils/erpApi';
import Campus2DNavigator from './Campus2DNavigator';
import Campus3DViewport from './Campus3DViewport';
import DeterministicQrMatrix from './DeterministicQrMatrix';

interface PublicQrCampusNavigatorProps {
  tenantId: string;
  initialNodeId?: string;
  initialQrSlug?: string;
  initialRegNo?: string;
  onExitToPortal?: () => void;
}

export default function PublicQrCampusNavigator({
  tenantId,
  initialNodeId,
  initialQrSlug,
  initialRegNo,
  onExitToPortal,
}: PublicQrCampusNavigatorProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [institutionName, setInstitutionName] = useState('SWANEXA Smart Campus');
  const [addon3dNavigation, setAddon3dNavigation] = useState(true);
  const [campuses, setCampuses] = useState<CampusEntity[]>([]);
  const [buildings, setBuildings] = useState<CampusBuildingEntity[]>([]);
  const [floors, setFloors] = useState<CampusFloorEntity[]>([]);
  const [nodes, setNodes] = useState<CampusLocationNode[]>([]);
  const [edges, setEdges] = useState<CampusNavEdge[]>([]);
  const [mediaAssets, setMediaAssets] = useState<CampusMediaAsset[]>([]);
  const [scannedNode, setScannedNode] = useState<CampusLocationNode | null>(null);

  const [regSearch, setRegSearch] = useState(initialRegNo || '');
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'2D' | '3D'>('2D');
  const [selectedBuildingId, setSelectedBuildingId] = useState('ALL');
  const [selectedLevel, setSelectedLevel] = useState<number | 'ALL'>('ALL');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(initialNodeId || null);

  const [seatResult, setSeatResult] = useState<{
    seat: SeatAllocation;
    room: ExaminationRoom | null;
    targetNode: CampusLocationNode | null;
    route: CampusRouteSolution | null;
  } | null>(null);
  const [customRoute, setCustomRoute] = useState<CampusRouteSolution | null>(null);

  const runLookup = async (regQuery?: string, accFlag?: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicQrCampusLookup({
        tenantId,
        nodeId: initialNodeId,
        qrSlug: initialQrSlug,
        registerNumber: regQuery,
        accessibleOnly: accFlag,
      });
      setInstitutionName(data.institutionName || 'SWANEXA Smart Campus');
      setAddon3dNavigation(Boolean(data.addon3dNavigation));
      setCampuses(data.campuses || []);
      setBuildings(data.buildings || []);
      setFloors(data.floors || []);
      setNodes(data.nodes || []);
      setEdges(data.edges || []);
      setMediaAssets(data.mediaAssets || []);
      setScannedNode(data.scannedNode || null);
      setSeatResult(data.seatLocatorResult || null);

      if (data.seatLocatorResult?.targetNode) {
        setSelectedNodeId(data.seatLocatorResult.targetNode.id);
        setSelectedLevel(data.seatLocatorResult.targetNode.levelNumber);
        setCustomRoute(data.seatLocatorResult.route || null);
      } else if (data.scannedNode) {
        setSelectedNodeId(data.scannedNode.id);
      }
      if (regQuery && !data.seatLocatorResult) {
        setError(`No seat allocation found matching "${regQuery}". Check your Register No or Hall Ticket.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load campus navigation.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runLookup(initialRegNo, accessibleOnly);
  }, [tenantId, initialNodeId, initialQrSlug, accessibleOnly]);

  const handleSeatLookup = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(regSearch.trim(), accessibleOnly);
  };

  const handleComputeDirectRoute = async (targetNode: CampusLocationNode) => {
    setSelectedNodeId(targetNode.id);
    setSelectedLevel(targetNode.levelNumber);
    if (!scannedNode || scannedNode.id === targetNode.id) return;
    try {
      const qs = new URLSearchParams({
        institutionId: tenantId,
        fromNodeId: scannedNode.id,
        toNodeId: targetNode.id,
        ...(accessibleOnly ? { accessibleOnly: 'true' } : {}),
      });
      const res = await fetch(`/api/erp/campus/route?${qs.toString()}`);
      const data = await res.json();
      if (data?.ok && data.route) {
        setCustomRoute(data.route);
      }
    } catch {
      // ignore offline error
    }
  };

  const activeRoute = customRoute || seatResult?.route || null;
  const walkthroughVideoUrl =
    buildings.find((b) => b.walkthroughVideoUrl)?.walkthroughVideoUrl ||
    mediaAssets.find((m) => m.assetType === 'WALKTHROUGH_VIDEO')?.urlOrDataUrl;

  return (
    <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#060b1d] border-b border-blue-500/20 px-4 md:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onExitToPortal && (
            <button
              type="button"
              onClick={onExitToPortal}
              className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Platform
            </button>
          )}
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400 font-bold flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5" /> WEB QR SMART CAMPUS WAYFINDER
            </span>
            <h1 className="text-lg md:text-xl font-serif font-bold text-white">
              {institutionName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setAccessibleOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border font-semibold flex items-center gap-1.5 cursor-pointer ${
              accessibleOnly
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#0b132b] border-slate-700 text-slate-300'
            }`}
          >
            <Accessibility className="w-3.5 h-3.5" />
            {accessibleOnly ? 'Accessible Route ON' : 'Accessible Route'}
          </button>

          <div className="inline-flex bg-[#0b132b] border border-slate-700 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('2D')}
              className={`px-3 py-1 rounded text-xs font-mono cursor-pointer ${
                viewMode === '2D' ? 'bg-sky-500 text-black font-bold' : 'text-slate-300'
              }`}
            >
              2D Map
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3D')}
              className={`px-3 py-1 rounded text-xs font-mono flex items-center gap-1 cursor-pointer ${
                viewMode === '3D' ? 'bg-violet-500 text-white font-bold' : 'text-slate-300'
              }`}
            >
              <Box className="w-3.5 h-3.5" /> 3D Campus
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 space-y-5">
        {/* Scanned Arrival Banner + Exam Seat Lookup */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-[#060b1d] border border-sky-500/25 rounded-xl p-5 space-y-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-bold">
                CURRENT LOCATION SIGNPOST
              </span>
              <h2 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-400" />
                {scannedNode ? `${scannedNode.roomCode} · ${scannedNode.name}` : 'Main Campus Entrance'}
              </h2>
              <p className="text-xs text-slate-400">
                {campuses[0]?.name || institutionName} · Floor {scannedNode?.levelNumber === 0 ? 'Ground' : `${scannedNode?.levelNumber || 0}F`}
              </p>
            </div>

            <form onSubmit={handleSeatLookup} className="space-y-2.5 pt-2 border-t border-slate-800">
              <label className="text-[11px] font-mono uppercase text-slate-300 block font-semibold">
                Find Your Exam Hall &amp; Seat Route
              </label>
              <div className="flex gap-2">
                <div className="relative flex-grow">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={regSearch}
                    onChange={(e) => setRegSearch(e.target.value)}
                    placeholder="Register No (e.g. SWX26CS001) or Hall Ticket..."
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs cursor-pointer shrink-0"
                >
                  Locate Seat
                </button>
              </div>
            </form>

            {error && (
              <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">
                {error}
              </div>
            )}

            {seatResult && (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-start justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <span className="text-[10px] font-mono uppercase text-emerald-300 font-bold">
                    EXAMINATION SEAT VERIFIED
                  </span>
                  <p className="text-sm font-bold text-white">
                    {seatResult.seat.studentName} ({seatResult.seat.registerNumber})
                  </p>
                  <p className="font-mono text-amber-300 font-bold">
                    Hall {seatResult.room?.roomCode || seatResult.seat.roomId} · Seat {seatResult.seat.seatNumber}
                  </p>
                  <p className="text-slate-300">
                    {seatResult.room?.building} · {seatResult.room?.floorLabel} · {seatResult.seat.examDate} ({seatResult.seat.examSlot})
                  </p>
                </div>
                <DeterministicQrMatrix
                  value={typeof window !== 'undefined' ? window.location.href : tenantId}
                  sizePx={68}
                />
              </div>
            )}

            {/* Turn-by-Turn Route */}
            {activeRoute && activeRoute.steps.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono uppercase text-sky-300 font-bold flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5" />
                    Step-by-Step Directions
                  </span>
                  <span className="font-mono text-slate-300">
                    {activeRoute.totalDistanceMeters}m · ~{activeRoute.estimatedWalkMinutes} min walk
                  </span>
                </div>
                <ol className="space-y-1.5 max-h-52 overflow-y-auto pr-1 text-xs">
                  {activeRoute.steps.map((st, idx) => (
                    <li key={idx} className="p-2.5 bg-[#0b132b] border border-slate-800 rounded-lg flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="space-y-0.5">
                        <p className="text-slate-200">{st.instruction}</p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {st.indoor ? 'Indoor' : 'Outdoor'} · {st.floorTransition.replace('_', ' ')} · {st.accessible ? 'Step-Free' : 'Stairs'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Quick Destination Buttons */}
            <div className="pt-2 border-t border-slate-800 space-y-2">
              <span className="text-[10px] font-mono uppercase text-slate-400 block">
                Quick Destinations from {scannedNode?.roomCode || 'Here'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {nodes
                  .filter((n) => ['EXAM_HALL', 'OFFICE', 'LIBRARY', 'LAB'].includes(n.nodeType))
                  .slice(0, 6)
                  .map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleComputeDirectRoute(n)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer border ${
                        selectedNodeId === n.id
                          ? 'bg-sky-500 text-black border-sky-400 font-bold'
                          : 'bg-[#0b132b] border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Compass className="w-3 h-3 inline mr-1" />
                      {n.roomCode}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {viewMode === '2D' ? (
              <Campus2DNavigator
                buildings={buildings}
                floors={floors}
                nodes={nodes}
                edges={edges}
                selectedBuildingId={selectedBuildingId}
                selectedLevel={selectedLevel}
                selectedNodeId={selectedNodeId}
                route={activeRoute}
                accessibleOnly={accessibleOnly}
                onSelectBuilding={setSelectedBuildingId}
                onSelectLevel={setSelectedLevel}
                onSelectNode={(n) => handleComputeDirectRoute(n)}
              />
            ) : (
              <Campus3DViewport
                buildings={buildings}
                floors={floors}
                nodes={nodes}
                route={activeRoute}
                selectedNodeId={selectedNodeId}
                onSelectNode={(n) => handleComputeDirectRoute(n)}
                addon3dUnlocked={addon3dNavigation}
                walkthroughVideoUrl={walkthroughVideoUrl}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
