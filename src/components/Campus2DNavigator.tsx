/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { Accessibility, Compass, MapPin, Navigation } from 'lucide-react';
import type {
  CampusBuildingEntity,
  CampusFloorEntity,
  CampusLocationNode,
  CampusNavEdge,
  CampusRouteSolution,
} from '../types/erpModules';

interface Campus2DNavigatorProps {
  buildings: CampusBuildingEntity[];
  floors: CampusFloorEntity[];
  nodes: CampusLocationNode[];
  edges: CampusNavEdge[];
  selectedBuildingId: string;
  selectedLevel: number | 'ALL';
  selectedNodeId: string | null;
  route: CampusRouteSolution | null;
  accessibleOnly: boolean;
  onSelectBuilding: (id: string) => void;
  onSelectLevel: (level: number | 'ALL') => void;
  onSelectNode: (node: CampusLocationNode) => void;
  editClickPlacement?: boolean;
  onPlaceCoordinate?: (x: number, y: number) => void;
}

export default function Campus2DNavigator({
  buildings,
  floors,
  nodes,
  edges,
  selectedBuildingId,
  selectedLevel,
  selectedNodeId,
  route,
  accessibleOnly,
  onSelectBuilding,
  onSelectLevel,
  onSelectNode,
  editClickPlacement = false,
  onPlaceCoordinate,
}: Campus2DNavigatorProps) {
  const activeFloorObj = useMemo(() => {
    if (selectedLevel === 'ALL') return null;
    return (
      floors.find(
        (f) =>
          f.levelNumber === selectedLevel &&
          (selectedBuildingId === 'ALL' || f.buildingId === selectedBuildingId)
      ) || null
    );
  }, [floors, selectedLevel, selectedBuildingId]);

  const visibleNodes = useMemo(() => {
    return nodes.filter((n) => {
      if (selectedLevel !== 'ALL' && n.levelNumber !== selectedLevel) return false;
      if (selectedBuildingId !== 'ALL' && n.buildingId !== selectedBuildingId && n.nodeType !== 'ENTRANCE') {
        return false;
      }
      return true;
    });
  }, [nodes, selectedLevel, selectedBuildingId]);

  const visibleNodeIds = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(() => {
    const seen = new Set<string>();
    return edges.filter((e) => {
      if (!visibleNodeIds.has(e.fromNodeId) || !visibleNodeIds.has(e.toNodeId)) return false;
      if (accessibleOnly && !e.accessible) return false;
      const pairKey = [e.fromNodeId, e.toNodeId].sort().join('::');
      if (seen.has(pairKey)) return false;
      seen.add(pairKey);
      return true;
    });
  }, [edges, visibleNodeIds, accessibleOnly]);

  const routeEdgePairs = useMemo(() => {
    const pairs = new Set<string>();
    if (!route) return pairs;
    for (let i = 0; i < route.pathNodeIds.length - 1; i++) {
      pairs.add([route.pathNodeIds[i], route.pathNodeIds[i + 1]].sort().join('::'));
    }
    return pairs;
  }, [route]);

  const nodeLookup = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!editClickPlacement || !onPlaceCoordinate) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * 1000;
    const relY = ((e.clientY - rect.top) / rect.height) * 600;
    onPlaceCoordinate(Math.round(relX), Math.round(relY));
  };

  const statusFill = (node: CampusLocationNode) => {
    if (selectedNodeId === node.id) return '#f59e0b';
    if (route?.pathNodeIds.includes(node.id)) return '#38bdf8';
    switch (node.occupancyStatus) {
      case 'EXAM_IN_PROGRESS':
        return '#fb7185';
      case 'OCCUPIED':
        return '#a78bfa';
      case 'RESERVED':
        return '#f59e0b';
      case 'MAINTENANCE':
        return '#64748b';
      default:
        return node.nodeType === 'RAMP' || node.nodeType === 'ELEVATOR' ? '#10b981' : '#0ea5e9';
    }
  };

  const uniqueLevels = useMemo(
    () => Array.from(new Set(floors.map((f) => f.levelNumber))).sort((a, b) => a - b),
    [floors]
  );

  return (
    <div className="bg-[#060b1d] border border-blue-500/20 rounded-xl overflow-hidden flex flex-col">
      {/* Top Map Controls */}
      <div className="p-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#091128]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Compass className="w-4 h-4 text-sky-400" />
          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-300 font-bold">
            2D Interactive Campus &amp; Floor Blueprint
          </span>
          {accessibleOnly && (
            <span className="text-[11px] font-mono text-emerald-300 flex items-center gap-1">
              <Accessibility className="w-3.5 h-3.5" /> Step-Free Paths Only
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedBuildingId}
            onChange={(e) => onSelectBuilding(e.target.value)}
            className="bg-[#060b1d] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
          >
            <option value="ALL">All Campus Blocks</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} · {b.name}
              </option>
            ))}
          </select>

          <div className="inline-flex bg-[#060b1d] border border-slate-700 rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => onSelectLevel('ALL')}
              className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                selectedLevel === 'ALL' ? 'bg-sky-500 text-black font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              Campus Quad
            </button>
            {uniqueLevels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => onSelectLevel(lvl)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                  selectedLevel === lvl ? 'bg-sky-500 text-black font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lvl === 0 ? 'GF' : `${lvl}F`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SVG Map Canvas */}
      <div className="relative bg-[#040814] p-3">
        <svg
          viewBox="0 0 1000 600"
          onClick={handleSvgClick}
          className={`w-full h-[420px] md:h-[470px] rounded-lg border border-slate-800/80 ${
            editClickPlacement ? 'cursor-crosshair' : 'cursor-default'
          }`}
        >
          <defs>
            <pattern id="campusGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="0.7" />
            </pattern>
          </defs>

          <rect x={0} y={0} width={1000} height={600} fill="#050a18" />
          <rect x={0} y={0} width={1000} height={600} fill="url(#campusGrid)" opacity={0.55} />

          {/* Optional uploaded 2D Blueprint background */}
          {activeFloorObj?.blueprintImageUrl && (
            <image
              href={activeFloorObj.blueprintImageUrl}
              x={30}
              y={30}
              width={940}
              height={540}
              preserveAspectRatio="xMidYMid meet"
              opacity={0.38}
            />
          )}

          {/* Building Zones Footprint */}
          <g opacity={0.9}>
            <rect x={110} y={95} width={310} height={295} rx={18} fill="#0b1530" stroke="#38bdf8" strokeOpacity={0.35} strokeWidth={1.8} />
            <text x={128} y={120} fill="#7dd3fc" fontSize={11} fontFamily="monospace" fontWeight="bold">
              ACADEMIC BLOCK A · ENGINEERING &amp; EXAM HALLS
            </text>

            <rect x={655} y={105} width={255} height={275} rx={18} fill="#11102a" stroke="#a78bfa" strokeOpacity={0.35} strokeWidth={1.8} />
            <text x={672} y={130} fill="#c4b5fd" fontSize={11} fontFamily="monospace" fontWeight="bold">
              STUDIO WING B · MEDIA &amp; VFX
            </text>

            <rect x={360} y={425} width={310} height={140} rx={16} fill="#141322" stroke="#f59e0b" strokeOpacity={0.35} strokeWidth={1.8} />
            <text x={378} y={448} fill="#fcd34d" fontSize={11} fontFamily="monospace" fontWeight="bold">
              CENTRAL ADMIN, EXAM CONTROL &amp; LIBRARY
            </text>
          </g>

          {/* Walkway Edges */}
          {visibleEdges.map((edge) => {
            const a = nodeLookup.get(edge.fromNodeId);
            const b = nodeLookup.get(edge.toNodeId);
            if (!a || !b) return null;
            const pairKey = [edge.fromNodeId, edge.toNodeId].sort().join('::');
            const onRoute = routeEdgePairs.has(pairKey);
            return (
              <g key={edge.id}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={onRoute ? '#38bdf8' : edge.accessible ? '#334155' : '#78350f'}
                  strokeWidth={onRoute ? 5 : 2}
                  strokeDasharray={!edge.accessible && !onRoute ? '5 4' : undefined}
                  strokeOpacity={onRoute ? 0.95 : 0.7}
                />
                {onRoute && (
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="#fef08a"
                    strokeWidth={2}
                    strokeDasharray="6 6"
                  />
                )}
              </g>
            );
          })}

          {/* Cross-floor active route projection hint when viewing ALL */}
          {route && route.steps.length > 0 && selectedLevel === 'ALL' && (
            <g>
              {route.pathNodes.map((pn, i) => {
                if (i === route.pathNodes.length - 1) return null;
                const next = route.pathNodes[i + 1];
                return (
                  <line
                    key={`${pn.id}-${next.id}`}
                    x1={pn.x}
                    y1={pn.y}
                    x2={next.x}
                    y2={next.y}
                    stroke="#38bdf8"
                    strokeWidth={4}
                    strokeOpacity={0.85}
                  />
                );
              })}
            </g>
          )}

          {/* Location Nodes */}
          {visibleNodes.map((node) => {
            const isTarget = selectedNodeId === node.id;
            const isStart = route?.fromNodeId === node.id;
            const isEnd = route?.toNodeId === node.id;
            const fill = statusFill(node);
            return (
              <g
                key={node.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectNode(node);
                }}
                className="cursor-pointer"
              >
                {(isTarget || isStart || isEnd) && (
                  <circle cx={node.x} cy={node.y} r={20} fill={fill} fillOpacity={0.18} stroke={fill} strokeWidth={1.5} />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.nodeType === 'EXAM_HALL' ? 12 : 9.5}
                  fill="#060b1d"
                  stroke={fill}
                  strokeWidth={isTarget ? 3.5 : 2.5}
                />
                <circle cx={node.x} cy={node.y} r={4.5} fill={fill} />

                <rect
                  x={node.x - 42}
                  y={node.y + 15}
                  width={84}
                  height={16}
                  rx={4}
                  fill="#060b1d"
                  fillOpacity={0.92}
                  stroke={isTarget ? '#f59e0b' : '#1e293b'}
                />
                <text
                  x={node.x}
                  y={node.y + 26}
                  textAnchor="middle"
                  fill={isTarget ? '#fde68a' : '#e2e8f0'}
                  fontSize={9.5}
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {node.roomCode}
                </text>
              </g>
            );
          })}
        </svg>

        {editClickPlacement && (
          <div className="mt-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-[11px] font-mono text-amber-300 flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5" />
            Click anywhere on the 2D floor blueprint above to place or update waypoint coordinates.
          </div>
        )}
      </div>

      {/* Bottom Legend */}
      <div className="px-4 py-2.5 bg-[#091128] border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5 text-rose-300">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400 inline-block" /> Exam In Progress
          </span>
          <span className="flex items-center gap-1.5 text-sky-300">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Available Room
          </span>
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Elevator / Ramp
          </span>
          <span className="flex items-center gap-1.5 text-amber-300">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Selected Target
          </span>
        </div>
        {route && (
          <span className="text-sky-300 flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5" />
            Active Route: {route.totalDistanceMeters}m · ~{route.estimatedWalkMinutes} min
          </span>
        )}
      </div>
    </div>
  );
}
