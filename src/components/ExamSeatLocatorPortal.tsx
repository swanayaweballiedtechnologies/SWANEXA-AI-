/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  Box,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Grid3X3,
  Layers,
  MapPin,
  Navigation,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Video,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  CampusBuildingEntity,
  CampusEntity,
  CampusFloorEntity,
  CampusLocationNode,
  CampusMediaAsset,
  CampusNavEdge,
  CampusNodeType,
  CampusRouteSolution,
  ExamSessionConfig,
  ExaminationCentre,
  ExaminationRoom,
  QrNavigationPoint,
  SeatAllocation,
} from '../types/erpModules';
import { erpMutate, fetchCampusRoute, fetchErpWorkspace } from '../utils/erpApi';
import Campus2DNavigator from './Campus2DNavigator';
import Campus3DViewport from './Campus3DViewport';
import DeterministicQrMatrix from './DeterministicQrMatrix';
import ExamDocumentExportModal, { ExamDocumentType } from './ExamDocumentExportModal';

interface ExamSeatLocatorPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  addon3dNavigation?: boolean;
  onUpdateCampusConfig?: (updates: { addon3dNavigation?: boolean; addonVirtualTourVideo?: boolean }) => Promise<void> | void;
  onOpenVisitorQr?: (nodeId?: string, regNo?: string) => void;
  onRefreshAllData?: () => void;
}

export default function ExamSeatLocatorPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  addon3dNavigation = true,
  onUpdateCampusConfig,
  onOpenVisitorQr,
  onRefreshAllData,
}: ExamSeatLocatorPortalProps) {
  const [mainModule, setMainModule] = useState<'exam-control' | 'navigation' | 'qr-studio' | 'campus-setup'>('exam-control');
  const [examSubTab, setExamSubTab] = useState<'locator' | 'allocate' | 'sessions-halls'>('locator');
  const [navMode, setNavMode] = useState<'2D' | '3D'>('2D');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Core ERP & Campus State
  const [centres, setCentres] = useState<ExaminationCentre[]>([]);
  const [rooms, setRooms] = useState<ExaminationRoom[]>([]);
  const [seats, setSeats] = useState<SeatAllocation[]>([]);
  const [examSessions, setExamSessions] = useState<ExamSessionConfig[]>([]);
  const [campuses, setCampuses] = useState<CampusEntity[]>([]);
  const [buildings, setBuildings] = useState<CampusBuildingEntity[]>([]);
  const [floors, setFloors] = useState<CampusFloorEntity[]>([]);
  const [nodes, setNodes] = useState<CampusLocationNode[]>([]);
  const [edges, setEdges] = useState<CampusNavEdge[]>([]);
  const [mediaAssets, setMediaAssets] = useState<CampusMediaAsset[]>([]);
  const [qrNavPoints, setQrNavPoints] = useState<QrNavigationPoint[]>([]);

  // Exam Control UI State
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('ALL');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportDocType, setExportDocType] = useState<ExamDocumentType>('CLASSROOM_CHART');
  const [exportTargetSeat, setExportTargetSeat] = useState<SeatAllocation | null>(null);
  const [glowIntensity, setGlowIntensity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA'>('HIGH');

  const getCardIntensityClass = (isLocated: boolean, hasOccupant: boolean) => {
    switch (glowIntensity) {
      case 'LOW':
        return 'transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.01] hover:shadow-sm cursor-pointer backdrop-blur-sm';
      case 'MEDIUM':
        return 'transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.02] hover:shadow-md hover:shadow-sky-500/15 cursor-pointer backdrop-blur-sm';
      case 'ULTRA':
        return 'transition-all duration-400 cubic-bezier(0.175, 0.885, 0.32, 1.275) hover:-translate-y-2 hover:scale-[1.07] hover:z-30 cursor-pointer backdrop-blur-md shadow-lg ' +
          (isLocated
            ? 'hover:shadow-[0_0_35px_rgba(251,191,36,0.7)] hover:ring-4 hover:ring-amber-300'
            : hasOccupant
            ? 'hover:shadow-[0_0_35px_rgba(56,189,248,0.7)] hover:ring-4 hover:ring-cyan-300'
            : 'hover:shadow-[0_0_30px_rgba(14,165,233,0.6)] hover:ring-4 hover:ring-sky-400');
      case 'HIGH':
      default:
        return 'transition-all duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.04] hover:z-20 cursor-pointer backdrop-blur-sm';
    }
  };

  // Navigation UI State
  const [navSearch, setNavSearch] = useState('');
  const [selectedBuildingId, setSelectedBuildingId] = useState('ALL');
  const [selectedLevel, setSelectedLevel] = useState<number | 'ALL'>('ALL');
  const [fromNodeId, setFromNodeId] = useState('');
  const [toNodeId, setToNodeId] = useState('');
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [activeRoute, setActiveRoute] = useState<CampusRouteSolution | null>(null);

  // Forms: Manual Seat, Auto Allocate, Exam Session, Hall, Campus Setup
  const [manualForm, setManualForm] = useState({
    examSessionId: 'EXM-SEM4-CS401',
    examTitle: 'End-Semester Theory: Cloud & Distributed AI Systems',
    examDate: '2026-11-18',
    examSlot: '09:30 AM - 12:30 PM',
    roomId: '',
    seatNumber: 'R1-C4',
    rowIndex: 1,
    colIndex: 4,
    studentName: '',
    registerNumber: '',
    courseCode: 'CS401',
  });

  const [autoForm, setAutoForm] = useState({
    examSessionId: 'EXM-SEM4-CS401',
    examTitle: 'End-Semester Theory: Cloud & Distributed AI Systems',
    examDate: '2026-11-18',
    examSlot: '09:30 AM - 12:30 PM',
    candidatesText: 'SWX26CS005, Priya Nair\nSWX26CS006, Karthik Menon\nSWX26CS007, Sneha George',
  });
  const [autoRoomIds, setAutoRoomIds] = useState<string[]>([]);

  const [sessionForm, setSessionForm] = useState({
    examSessionId: '',
    examTitle: '',
    courseCode: 'CS405',
    semesterLabel: 'Semester 4',
    examDate: '2026-11-22',
    startTime: '09:30',
    endTime: '12:30',
    durationMinutes: 180,
    centreId: '',
    status: 'SCHEDULED' as ExamSessionConfig['status'],
  });

  const [newHallForm, setNewHallForm] = useState({
    centreId: '',
    building: 'Academic Block A',
    floorLabel: '2nd Floor',
    roomCode: '',
    rowsCount: 4,
    colsCount: 5,
    invigilatorName: '',
  });

  const [newBuildingForm, setNewBuildingForm] = useState({
    name: '',
    code: '',
    blockName: 'Engineering & Computing Block',
    floorsCount: 2,
    accentColor: '#38bdf8',
    description: '',
  });

  const [newNodeForm, setNewNodeForm] = useState({
    buildingId: '',
    floorId: '',
    roomCode: '',
    name: '',
    nodeType: 'CLASSROOM' as CampusNodeType,
    x: 320,
    y: 260,
    capacity: 40,
    accessible: true,
    parentDepartmentName: '',
  });

  const [newEdgeForm, setNewEdgeForm] = useState({
    fromNodeId: '',
    toNodeId: '',
    distanceMeters: 25,
    indoor: true,
    accessible: true,
    floorTransition: 'SAME_FLOOR' as CampusNavEdge['floorTransition'],
    stepInstruction: '',
  });

  const [mediaForm, setMediaForm] = useState({
    assetType: 'MAP_2D' as CampusMediaAsset['assetType'],
    title: '',
    buildingId: '',
    floorId: '',
    urlOrDataUrl: '',
  });

  const role = (currentUser.role || '').toUpperCase();
  const canManageExams = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'EXAM_CONTROLLER', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN', 'INSTRUCTOR', 'TRAINER'].includes(role);
  const canManageCampus = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'EXAM_CONTROLLER', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setCentres(ws.examCentres || []);
      setRooms(ws.examRooms || []);
      setSeats(ws.seatAllocations || []);
      setExamSessions(ws.examSessions || []);
      setCampuses(ws.campuses || []);
      setBuildings(ws.campusBuildings || []);
      setFloors(ws.campusFloors || []);
      setNodes(ws.campusNodes || []);
      setEdges(ws.campusEdges || []);
      setMediaAssets(ws.campusMediaAssets || []);
      setQrNavPoints(ws.qrNavPoints || []);

      if (ws.examRooms?.length) {
        setSelectedRoomId((prev) => prev || ws.examRooms[0].id);
        setManualForm((prev) => ({ ...prev, roomId: prev.roomId || ws.examRooms[0].id }));
        setAutoRoomIds((prev) => (prev.length ? prev : [ws.examRooms[0].id]));
      }
      if (ws.examCentres?.length) {
        setNewHallForm((prev) => ({ ...prev, centreId: prev.centreId || ws.examCentres[0].id }));
        setSessionForm((prev) => ({ ...prev, centreId: prev.centreId || ws.examCentres[0].id }));
      }
      if (ws.campusBuildings?.length) {
        setNewNodeForm((prev) => ({ ...prev, buildingId: prev.buildingId || ws.campusBuildings[0].id }));
        setMediaForm((prev) => ({ ...prev, buildingId: prev.buildingId || ws.campusBuildings[0].id }));
      }
      if (ws.campusFloors?.length) {
        setNewNodeForm((prev) => ({ ...prev, floorId: prev.floorId || ws.campusFloors[0].id }));
        setMediaForm((prev) => ({ ...prev, floorId: prev.floorId || ws.campusFloors[0].id }));
      }
      if (ws.campusNodes?.length) {
        const gate = ws.campusNodes.find((n) => n.nodeType === 'ENTRANCE') || ws.campusNodes[0];
        const hall = ws.campusNodes.find((n) => n.nodeType === 'EXAM_HALL') || ws.campusNodes[ws.campusNodes.length - 1];
        setFromNodeId((prev) => prev || gate.id);
        setToNodeId((prev) => prev || hall.id);
        setNewEdgeForm((prev) => ({
          ...prev,
          fromNodeId: prev.fromNodeId || gate.id,
          toNodeId: prev.toNodeId || hall.id,
        }));
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load Examination & Campus Navigation workspace.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [institutionId, isDemoSandbox]);

  const computeAndApplyRoute = async (startId: string, endId: string, accessibleFlag: boolean) => {
    if (!startId || !endId) return;
    try {
      const route = await fetchCampusRoute(
        { institutionId, isDemo: isDemoSandbox },
        { fromNodeId: startId, toNodeId: endId, accessibleOnly: accessibleFlag }
      );
      setActiveRoute(route);
      const destNode = nodes.find((n) => n.id === endId);
      if (destNode) {
        setSelectedLevel(destNode.levelNumber);
      }
    } catch (err: any) {
      setActiveRoute(null);
      setNotice({ type: 'err', text: err?.message || 'Route calculation unavailable.' });
    }
  };

  useEffect(() => {
    if (mainModule === 'navigation' && fromNodeId && toNodeId) {
      computeAndApplyRoute(fromNodeId, toNodeId, accessibleOnly);
    }
  }, [mainModule, fromNodeId, toNodeId, accessibleOnly]);

  const sessionIds = useMemo(
    () => Array.from(new Set([...examSessions.map((e) => e.examSessionId), ...seats.map((s) => s.examSessionId)])),
    [examSessions, seats]
  );

  const matchedSeat = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return null;
    return (
      seats.find(
        (s) =>
          s.registerNumber.toLowerCase() === q ||
          s.hallTicketNo.toLowerCase() === q ||
          s.studentName.toLowerCase().includes(q)
      ) || null
    );
  }, [searchTerm, seats]);

  useEffect(() => {
    if (matchedSeat) {
      setSelectedRoomId(matchedSeat.roomId);
    }
  }, [matchedSeat]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const roomSeats = useMemo(() => {
    if (!activeRoom) return [];
    return seats.filter(
      (s) =>
        s.roomId === activeRoom.id &&
        (selectedSessionId === 'ALL' || s.examSessionId === selectedSessionId)
    );
  }, [seats, activeRoom, selectedSessionId]);

  const filteredNavNodes = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return nodes;
    return nodes.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.roomCode.toLowerCase().includes(q) ||
        (n.parentDepartmentName || '').toLowerCase().includes(q)
    );
  }, [nodes, navSearch]);

  const openDocumentExport = (docType: ExamDocumentType, targetSeat?: SeatAllocation | null) => {
    setExportDocType(docType);
    setExportTargetSeat(targetSeat || null);
    setExportModalOpen(true);
  };

  const navigateToSeatRoom = (seat: SeatAllocation) => {
    const room = rooms.find((r) => r.id === seat.roomId);
    const dest =
      nodes.find((n) => n.examRoomId === seat.roomId) ||
      nodes.find((n) => room && n.roomCode.toUpperCase() === room.roomCode.toUpperCase());
    if (!dest) {
      setNotice({ type: 'err', text: 'This room is not linked to a campus map node yet. Configure it in Campus Setup.' });
      return;
    }
    const gate = nodes.find((n) => n.nodeType === 'ENTRANCE') || nodes[0];
    if (gate) setFromNodeId(gate.id);
    setToNodeId(dest.id);
    setMainModule('navigation');
  };

  // --- Handlers: Exam Control ---
  const handleManualAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const res = await erpMutate<{ seat: SeatAllocation }>('/api/erp/seats', 'POST', { institutionId, isDemo: isDemoSandbox }, manualForm);
      setSeats((prev) => [...prev, res.seat]);
      setManualForm((p) => ({ ...p, studentName: '', registerNumber: '' }));
      setNotice({ type: 'ok', text: `Assigned ${res.seat.studentName} (${res.seat.registerNumber}) to Seat ${res.seat.seatNumber}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Seat assignment conflict.' });
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAutoAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const candidates = autoForm.candidatesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [reg, name, course] = line.split(',').map((s) => s.trim());
          return { registerNumber: reg, studentName: name || `Candidate ${reg}`, courseCode: course || 'CORE' };
        });

      const res = await erpMutate<{ allocated: SeatAllocation[]; skippedCount: number }>(
        '/api/erp/students/bulk-import',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          examSessionId: autoForm.examSessionId,
          examTitle: autoForm.examTitle,
          examDate: autoForm.examDate,
          examSlot: autoForm.examSlot,
          roomIds: autoRoomIds,
          candidates,
        }
      );
      setSeats((prev) => [...prev, ...(res.allocated || [])]);
      setNotice({
        type: 'ok',
        text: `Allocated ${res.allocated?.length || 0} candidate(s) with conflict detection. Skipped ${res.skippedCount || 0} duplicates.`,
      });
      setExamSubTab('locator');
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Batch auto-allocation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ session: ExamSessionConfig }>(
        '/api/erp/exam-sessions',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        sessionForm
      );
      setExamSessions((prev) => {
        const exists = prev.some((x) => x.id === res.session.id);
        return exists ? prev.map((x) => (x.id === res.session.id ? res.session : x)) : [res.session, ...prev];
      });
      setSessionForm((p) => ({ ...p, examSessionId: '', examTitle: '' }));
      setNotice({ type: 'ok', text: `Saved Exam Session ${res.session.examSessionId}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save exam session.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateHall = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ room: ExaminationRoom }>(
        '/api/erp/exam-rooms',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        { ...newHallForm, totalCapacity: Number(newHallForm.rowsCount) * Number(newHallForm.colsCount) }
      );
      setRooms((prev) => [...prev, res.room]);
      setNewHallForm((p) => ({ ...p, roomCode: '', invigilatorName: '' }));
      setNotice({ type: 'ok', text: `Examination hall ${res.room.roomCode} added.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to create hall.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAssignInvigilator = async (roomId: string, invigilatorName: string) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ room: ExaminationRoom }>(
        `/api/erp/exam-rooms/${roomId}/invigilator`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { invigilatorName }
      );
      setRooms((prev) => prev.map((r) => (r.id === roomId ? res.room : r)));
      setNotice({ type: 'ok', text: `Updated invigilator for Hall ${res.room.roomCode}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update invigilator.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAttendance = async (seatId: string, attendanceStatus: SeatAllocation['attendanceStatus']) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ seat: SeatAllocation }>(
        `/api/erp/seats/${seatId}/attendance`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { attendanceStatus }
      );
      setSeats((prev) => prev.map((s) => (s.id === seatId ? res.seat : s)));
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to mark attendance.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSeat = async (seatId: string) => {
    setBusy(true);
    try {
      await erpMutate(`/api/erp/seats/${seatId}`, 'DELETE', { institutionId, isDemo: isDemoSandbox });
      setSeats((prev) => prev.filter((s) => s.id !== seatId));
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to release seat.' });
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Campus Setup ---
  const handleAddBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await erpMutate<{ building: CampusBuildingEntity }>(
        '/api/erp/campus/building',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        newBuildingForm
      );
      setBuildings((prev) => [...prev, res.building]);
      setNewBuildingForm((p) => ({ ...p, name: '', code: '', description: '' }));
      setNotice({ type: 'ok', text: `Building ${res.building.code} · ${res.building.name} created.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save building.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCampusNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await erpMutate<{ node: CampusLocationNode }>(
        '/api/erp/campus/node',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        newNodeForm
      );
      setNodes((prev) => [...prev, res.node]);
      setNewNodeForm((p) => ({ ...p, roomCode: '', name: '' }));
      setNotice({ type: 'ok', text: `Added waypoint ${res.node.roomCode} (${res.node.name}) + QR slug ${res.node.qrCodeSlug}.` });
      loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to add waypoint.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpMutate('/api/erp/campus/edge', 'POST', { institutionId, isDemo: isDemoSandbox }, newEdgeForm);
      setNotice({ type: 'ok', text: 'Walkway edge added to campus navigation graph.' });
      loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to connect waypoints.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadMediaAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await erpMutate<{ asset: CampusMediaAsset }>(
        '/api/erp/campus/media',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        mediaForm
      );
      setMediaAssets((prev) => [res.asset, ...prev]);
      setMediaForm((p) => ({ ...p, title: '', urlOrDataUrl: '' }));
      setNotice({ type: 'ok', text: `Saved ${res.asset.assetType} asset "${res.asset.title}".` });
      loadWorkspace();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save campus asset.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileImport = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').trim();
      if (text) {
        setAutoForm((p) => ({ ...p, candidatesText: text }));
        setMainModule('exam-control');
        setExamSubTab('allocate');
        setNotice({ type: 'ok', text: `Loaded CSV "${file.name}" into Batch Auto-Allocation queue.` });
      }
    };
    reader.readAsText(file);
  };

  const baseAppUrl = typeof window !== 'undefined' ? window.location.origin : 'https://swanexa.ai';
  const activeWalkthroughVideo =
    buildings.find((b) => b.walkthroughVideoUrl)?.walkthroughVideoUrl ||
    mediaAssets.find((m) => m.assetType === 'WALKTHROUGH_VIDEO')?.urlOrDataUrl;

  return (
    <div className="space-y-6">
      {/* Unified Header */}
      <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[10px] font-mono font-bold uppercase tracking-widest text-sky-300">
            <MapPin className="w-4 h-4 text-sky-400" />
            <span>EXAMINATION CONTROL &amp; SMART CAMPUS NAVIGATION CENTRE</span>
            <span className="text-slate-600">·</span>
            <span className="text-amber-300">{campuses[0]?.code || 'MAIN-CAMPUS'}</span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">
            Exam Control, Multi-Format PDF Exports, QR Wayfinding &amp; 2D/3D Campus Map
          </h2>
          <p className="text-xs text-slate-400">
            Unified exam scheduling, conflict-safe seat allocation, printable PDF &amp; Excel centre, accessible indoor/outdoor campus navigation, and QR signage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openDocumentExport('CENTRE_REPORT')}
            className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            PDF &amp; Excel Centre
          </button>
          <button
            type="button"
            onClick={loadWorkspace}
            className="p-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-white cursor-pointer"
            title="Refresh workspace"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Primary Module Switcher */}
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        {[
          { id: 'exam-control', label: `1. Exam Control & Seat Locator (${seats.length})`, icon: Grid3X3 },
          { id: 'navigation', label: `2. Smart Campus Map (2D & 3D/4D)`, icon: Compass },
          { id: 'qr-studio', label: `3. QR Wayfinding Studio (${qrNavPoints.length})`, icon: QrCode },
          ...(canManageCampus
            ? [{ id: 'campus-setup', label: '4. Campus Setup & Bulk CSV', icon: Settings2 }]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mainModule === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMainModule(tab.id as any)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                  : 'bg-[#091128] text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`no-print p-3 rounded-lg border text-xs flex items-center justify-between ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[10px] font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODULE 1: EXAMINATION CONTROL & SEAT LOCATOR                            */}
      {/* ========================================================================= */}
      {mainModule === 'exam-control' && (
        <div className="space-y-5">
          <div className="no-print flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setExamSubTab('locator')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  examSubTab === 'locator' ? 'bg-blue-600 text-white border-blue-500' : 'bg-[#0b132b] border-slate-700 text-slate-300'
                }`}
              >
                Seat Locator &amp; Hall Chart
              </button>
              {canManageExams && (
                <>
                  <button
                    type="button"
                    onClick={() => setExamSubTab('allocate')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center gap-1 ${
                      examSubTab === 'allocate' ? 'bg-amber-500 text-black border-amber-400 font-bold' : 'bg-[#0b132b] border-slate-700 text-amber-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Auto / Manual Seat Allocation
                  </button>
                  <button
                    type="button"
                    onClick={() => setExamSubTab('sessions-halls')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      examSubTab === 'sessions-halls' ? 'bg-violet-600 text-white border-violet-500' : 'bg-[#0b132b] border-slate-700 text-slate-300'
                    }`}
                  >
                    Exam Sessions, Centres &amp; Invigilators ({examSessions.length})
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button type="button" onClick={() => openDocumentExport('CLASSROOM_CHART')} className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded cursor-pointer">
                Chart PDF
              </button>
              <button type="button" onClick={() => openDocumentExport('ATTENDANCE_SHEET')} className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded cursor-pointer">
                Attendance Sheet
              </button>
              <button type="button" onClick={() => openDocumentExport('DOOR_LABEL')} className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded cursor-pointer">
                Door Label
              </button>
              <button type="button" onClick={() => openDocumentExport('INVIGILATOR_DUTY')} className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded cursor-pointer">
                Invigilator Duty
              </button>
              <button type="button" onClick={() => openDocumentExport('EXAM_SCHEDULE')} className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded cursor-pointer">
                Schedule
              </button>
            </div>
          </div>

          {examSubTab === 'locator' && (
            <div className="space-y-5">
              {/* Student Seat Search Bar */}
              <div className="bg-[#060b1d] border border-sky-500/30 rounded-xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <div className="relative flex-grow">
                    <Search className="w-4 h-4 text-sky-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search by Student Name, Register No (e.g. SWX26CS001), or Hall Ticket..."
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <select
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    {rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.building} · Hall {r.roomCode} ({r.floorLabel})
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="ALL">All Exam Sessions</option>
                    {sessionIds.map((id) => (
                      <option key={id} value={id}>{id}</option>
                    ))}
                  </select>
                </div>

                {matchedSeat && (
                  <div className="p-4 bg-sky-500/10 border border-sky-400/40 rounded-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-sky-300 font-bold">
                        SEAT ALLOCATED &amp; VERIFIED
                      </span>
                      <h3 className="text-base font-bold text-white">
                        {matchedSeat.studentName} ({matchedSeat.registerNumber}) →{' '}
                        <span className="text-amber-300 font-mono">
                          Hall {rooms.find((r) => r.id === matchedSeat.roomId)?.roomCode || matchedSeat.roomId} · Seat {matchedSeat.seatNumber}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-300">
                        {matchedSeat.examTitle} · {matchedSeat.examDate} ({matchedSeat.examSlot}) · Hall Ticket:{' '}
                        <strong className="font-mono">{matchedSeat.hallTicketNo}</strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigateToSeatRoom(matchedSeat)}
                        className="px-3.5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Route to Hall
                      </button>
                      <button
                        type="button"
                        onClick={() => openDocumentExport('STUDENT_SLIP', matchedSeat)}
                        className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        QR Seat Slip PDF
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Visual Room Seating Grid */}
              {activeRoom && (
                <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                        <Grid3X3 className="w-4 h-4 text-sky-400" />
                        {activeRoom.building} · {activeRoom.floorLabel} · Hall {activeRoom.roomCode}
                      </h3>
                      <p className="text-xs text-slate-400">
                        Invigilator: <strong className="text-slate-200">{activeRoom.invigilatorName || 'Unassigned'}</strong> · Capacity:{' '}
                        <span className="font-mono text-sky-300">
                          {roomSeats.length}/{activeRoom.totalCapacity} occupied
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-1">
                        <span className="text-[10px] font-semibold text-slate-400">Glow Intensity:</span>
                        <select
                          value={glowIntensity}
                          onChange={(e) => setGlowIntensity(e.target.value as any)}
                          className="bg-transparent text-xs text-amber-300 font-bold focus:outline-none cursor-pointer"
                        >
                          <option value="LOW" className="bg-[#0b132b] text-white">Low</option>
                          <option value="MEDIUM" className="bg-[#0b132b] text-white">Medium</option>
                          <option value="HIGH" className="bg-[#0b132b] text-white">High</option>
                          <option value="ULTRA" className="bg-[#0b132b] text-amber-300 font-bold">Ultra Aura</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => openDocumentExport('ATTENDANCE_SHEET')}
                        className="px-3 py-1.5 bg-[#0b132b] border border-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer"
                      >
                        Download Room Attendance PDF
                      </button>
                    </div>
                  </div>

                  <div className="text-center py-1.5 bg-[#0b132b] border border-slate-800 rounded text-[10px] font-mono uppercase tracking-widest text-slate-400">
                    INVIGILATOR DESK &amp; WHITEBOARD FRONT
                  </div>

                  <div className="overflow-x-auto pb-1">
                    <div className="space-y-2.5 min-w-[540px] p-1">
                      {Array.from({ length: activeRoom.rowsCount }, (_, rIdx) => rIdx + 1).map((row) => (
                        <div
                          key={row}
                          className={`grid gap-2.5 ${
                            ({
                              1: 'grid-cols-1',
                              2: 'grid-cols-2',
                              3: 'grid-cols-3',
                              4: 'grid-cols-4',
                              5: 'grid-cols-5',
                              6: 'grid-cols-6',
                              7: 'grid-cols-7',
                              8: 'grid-cols-8',
                              9: 'grid-cols-9',
                              10: 'grid-cols-10',
                            } as Record<number, string>)[activeRoom.colsCount] || 'grid-cols-5'
                          }`}
                        >
                          {Array.from({ length: activeRoom.colsCount }, (_, cIdx) => cIdx + 1).map((col) => {
                            const code = `R${row}-C${col}`;
                            const occupant = roomSeats.find((s) => s.seatNumber === code);
                            const isLocated = matchedSeat?.id === occupant?.id;
                            return (
                              <button
                                type="button"
                                key={code}
                                onClick={() => {
                                  if (occupant) {
                                    setSearchTerm(occupant.registerNumber);
                                  } else if (canManageExams) {
                                    setManualForm((prev) => ({
                                      ...prev,
                                      roomId: activeRoom.id,
                                      seatNumber: code,
                                      rowIndex: row,
                                      colIndex: col,
                                    }));
                                    setExamSubTab('allocate');
                                  }
                                }}
                                title={
                                  occupant
                                    ? `${occupant.studentName} (${occupant.registerNumber}) · Click to focus seat`
                                    : canManageExams
                                    ? `Vacant seat ${code} · Click to assign candidate`
                                    : `Vacant seat ${code}`
                                }
                                className={`group relative text-left p-2.5 rounded-lg border text-xs transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.04] hover:z-20 cursor-pointer backdrop-blur-sm ${
                                  isLocated
                                    ? 'bg-amber-500/25 border-amber-300 ring-2 ring-amber-400/60 text-white animate-seat-located hover:bg-amber-500/35 hover:shadow-2xl hover:shadow-amber-500/40 hover:border-amber-200'
                                    : occupant
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-slate-100 animate-seat-allocated hover:bg-sky-500/25 hover:border-sky-400 hover:ring-2 hover:ring-sky-400/45 hover:shadow-xl hover:shadow-sky-500/30'
                                    : 'bg-[#0b132b]/80 border-slate-800 text-slate-400 hover:bg-[#111c3d] hover:border-sky-400/75 hover:text-white hover:shadow-xl hover:shadow-sky-500/25 hover:ring-2 hover:ring-sky-400/35'
                                }`}
                              >
                                <div className="flex items-center justify-between text-[10px] font-mono">
                                  <span
                                    className={`font-bold transition-colors duration-300 ${
                                      isLocated
                                        ? 'text-amber-300'
                                        : occupant
                                        ? 'text-emerald-300 group-hover:text-sky-300'
                                        : 'text-slate-400 group-hover:text-sky-300'
                                    }`}
                                  >
                                    {code}
                                  </span>
                                  {occupant && (
                                    <span
                                      className={`text-[9px] font-semibold transition-colors duration-300 ${
                                        occupant.attendanceStatus === 'PRESENT'
                                          ? 'text-emerald-300'
                                          : occupant.attendanceStatus === 'ABSENT'
                                          ? 'text-rose-300'
                                          : 'text-amber-300'
                                      }`}
                                    >
                                      {occupant.attendanceStatus}
                                    </span>
                                  )}
                                </div>
                                {occupant ? (
                                  <div className="mt-1 space-y-0.5">
                                    <p className="font-semibold truncate text-white group-hover:text-sky-100 transition-colors">
                                      {occupant.studentName}
                                    </p>
                                    <p className="text-[10px] font-mono text-sky-300 group-hover:text-amber-300 transition-colors">
                                      {occupant.registerNumber}
                                    </p>
                                  </div>
                                ) : (
                                  <p className="text-[10px] italic mt-2 text-slate-500 group-hover:text-sky-300/80 transition-colors">
                                    Vacant
                                  </p>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Hall Candidate Table */}
                  <div className="pt-4 border-t border-slate-800 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                          <th className="py-2 pr-3">Seat</th>
                          <th className="py-2 pr-3">Register No</th>
                          <th className="py-2 pr-3">Candidate</th>
                          <th className="py-2 pr-3">Hall Ticket</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {roomSeats.map((s) => (
                          <tr key={s.id} className="border-b border-slate-800/60">
                            <td className="py-2 pr-3 font-mono font-bold text-amber-300">{s.seatNumber}</td>
                            <td className="py-2 pr-3 font-mono text-sky-300">{s.registerNumber}</td>
                            <td className="py-2 pr-3 text-white font-medium">{s.studentName}</td>
                            <td className="py-2 pr-3 font-mono text-slate-400">{s.hallTicketNo}</td>
                            <td className="py-2 pr-3 font-mono">{s.attendanceStatus}</td>
                            <td className="py-2 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {canManageExams && (
                                  <>
                                    <button type="button" disabled={busy} onClick={() => handleMarkAttendance(s.id, 'PRESENT')} className="px-2 py-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded text-[10px] cursor-pointer">
                                      Present
                                    </button>
                                    <button type="button" disabled={busy} onClick={() => handleMarkAttendance(s.id, 'ABSENT')} className="px-2 py-1 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded text-[10px] cursor-pointer">
                                      Absent
                                    </button>
                                    <button type="button" disabled={busy} onClick={() => handleDeleteSeat(s.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer" title="Release seat">
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                                <button type="button" onClick={() => openDocumentExport('STUDENT_SLIP', s)} className="px-2 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded text-[10px] cursor-pointer">
                                  QR Slip
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {roomSeats.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-500 italic">
                              No candidates seated in this hall for the active session.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {examSubTab === 'allocate' && canManageExams && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleBulkAutoAllocate} className="bg-[#060b1d] border border-amber-500/25 rounded-xl p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    Conflict-Safe Batch Seat Allocation
                  </h3>
                  <label className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 rounded text-[11px] text-sky-300 cursor-pointer flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Load CSV
                    <input type="file" accept=".csv,.txt" onChange={handleCsvFileImport} className="hidden" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Exam Session Code</label>
                    <input type="text" required value={autoForm.examSessionId} onChange={(e) => setAutoForm((p) => ({ ...p, examSessionId: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Exam Date</label>
                    <input type="date" required value={autoForm.examDate} onChange={(e) => setAutoForm((p) => ({ ...p, examDate: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase text-slate-400">Target Rooms / Halls</label>
                  <div className="flex flex-wrap gap-2">
                    {rooms.map((r) => {
                      const checked = autoRoomIds.includes(r.id);
                      return (
                        <label key={r.id} className={`px-3 py-1.5 rounded-lg border cursor-pointer flex items-center gap-1.5 ${checked ? 'bg-amber-500/15 border-amber-400 text-amber-200' : 'bg-[#0b132b] border-slate-700 text-slate-300'}`}>
                          <input type="checkbox" checked={checked} onChange={(e) => setAutoRoomIds((prev) => (e.target.checked ? [...prev, r.id] : prev.filter((id) => id !== r.id)))} />
                          {r.roomCode} (Cap {r.totalCapacity})
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-mono uppercase text-slate-400">Candidates CSV (RegisterNo, Student Name, CourseCode)</label>
                  <textarea rows={5} value={autoForm.candidatesText} onChange={(e) => setAutoForm((p) => ({ ...p, candidatesText: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg cursor-pointer">
                  Allocate Seats Without Conflicts
                </button>
              </form>

              <form onSubmit={handleManualAssign} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-sky-400" />
                  Manual Single-Seat Override Assignment
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Room</label>
                    <select value={manualForm.roomId} onChange={(e) => setManualForm((p) => ({ ...p, roomId: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white">
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>{r.roomCode} ({r.building})</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Seat Code (R1-C4)</label>
                    <input type="text" required value={manualForm.seatNumber} onChange={(e) => setManualForm((p) => ({ ...p, seatNumber: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Student Name</label>
                    <input type="text" required value={manualForm.studentName} onChange={(e) => setManualForm((p) => ({ ...p, studentName: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-slate-400">Register Number</label>
                    <input type="text" required value={manualForm.registerNumber} onChange={(e) => setManualForm((p) => ({ ...p, registerNumber: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                  </div>
                </div>
                <button type="submit" disabled={busy} className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                  Assign Exam Seat
                </button>
              </form>
            </div>
          )}

          {examSubTab === 'sessions-halls' && canManageExams && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
              <div className="lg:col-span-5 space-y-5">
                {/* Exam Settings Form */}
                <form onSubmit={handleSaveSession} className="bg-[#060b1d] border border-blue-500/25 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-sky-400" />
                    Examination Schedule &amp; Settings
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input type="text" required placeholder="Session ID (EXM-CS405)" value={sessionForm.examSessionId} onChange={(e) => setSessionForm((p) => ({ ...p, examSessionId: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                    <input type="text" required placeholder="Course Code" value={sessionForm.courseCode} onChange={(e) => setSessionForm((p) => ({ ...p, courseCode: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                    <input type="text" required placeholder="Examination Title / Subject" value={sessionForm.examTitle} onChange={(e) => setSessionForm((p) => ({ ...p, examTitle: e.target.value }))} className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                    <input type="date" value={sessionForm.examDate} onChange={(e) => setSessionForm((p) => ({ ...p, examDate: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                    <input type="number" min={30} max={360} value={sessionForm.durationMinutes} onChange={(e) => setSessionForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                    <input type="time" value={sessionForm.startTime} onChange={(e) => setSessionForm((p) => ({ ...p, startTime: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                    <input type="time" value={sessionForm.endTime} onChange={(e) => setSessionForm((p) => ({ ...p, endTime: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                  </div>
                  <button type="submit" disabled={busy} className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg cursor-pointer">
                    Save Exam Session
                  </button>
                </form>

                {/* Add Hall Form */}
                <form onSubmit={handleCreateHall} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-violet-400" />
                    Add Examination Hall / Lab
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input type="text" required placeholder="Room Code (e.g. C-301)" value={newHallForm.roomCode} onChange={(e) => setNewHallForm((p) => ({ ...p, roomCode: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                    <input type="text" required placeholder="Floor (e.g. 2nd Floor)" value={newHallForm.floorLabel} onChange={(e) => setNewHallForm((p) => ({ ...p, floorLabel: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                    <input type="number" min={1} max={12} value={newHallForm.rowsCount} onChange={(e) => setNewHallForm((p) => ({ ...p, rowsCount: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                    <input type="number" min={1} max={10} value={newHallForm.colsCount} onChange={(e) => setNewHallForm((p) => ({ ...p, colsCount: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                  </div>
                  <input type="text" placeholder="Assigned Invigilator Name" value={newHallForm.invigilatorName} onChange={(e) => setNewHallForm((p) => ({ ...p, invigilatorName: e.target.value }))} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                  <button type="submit" disabled={busy} className="w-full py-2 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-lg cursor-pointer">
                    Create Examination Hall
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 space-y-3">
                {examSessions.map((es) => (
                  <div key={es.id} className="bg-[#060b1d] border border-sky-500/20 rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-sky-300 font-bold">{es.examSessionId} · {es.courseCode}</p>
                      <p className="text-white font-semibold">{es.examTitle}</p>
                      <p className="text-slate-400">{es.examDate} · {es.startTime} – {es.endTime} ({es.durationMinutes} mins)</p>
                    </div>
                    <span className="font-mono text-[10px] text-amber-300">{es.status}</span>
                  </div>
                ))}

                {rooms.map((r) => (
                  <div key={r.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-white">Hall {r.roomCode} ({r.building}, {r.floorLabel})</p>
                      <p className="text-slate-400">
                        Grid {r.rowsCount}×{r.colsCount} ({r.totalCapacity} seats) · Invigilator: <strong className="text-slate-200">{r.invigilatorName || 'Unassigned'}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAssignInvigilator(r.id, currentUser.name)}
                        className="px-2.5 py-1 bg-[#0b132b] border border-slate-700 text-slate-200 rounded text-[11px] cursor-pointer"
                      >
                        Assign Me
                      </button>
                      <span className="px-2 py-1 bg-[#0b132b] border border-slate-700 rounded font-mono text-sky-300">
                        <UserCheck className="w-3.5 h-3.5 inline mr-1" />
                        {seats.filter((s) => s.roomId === r.id).length}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODULE 2: SMART CAMPUS NAVIGATION (2D + 3D/4D + ACCESSIBLE WAYFINDING)    */}
      {/* ========================================================================= */}
      {mainModule === 'navigation' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Wayfinding Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-sky-400" />
                  Route &amp; Accessibility Solver
                </h3>
                <button
                  type="button"
                  onClick={() => setAccessibleOnly((v) => !v)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    accessibleOnly ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200' : 'bg-[#0b132b] border-slate-700 text-slate-300'
                  }`}
                >
                  <Accessibility className="w-3.5 h-3.5" />
                  {accessibleOnly ? 'Step-Free ON' : 'Accessible'}
                </button>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Start Point</label>
                  <select value={fromNodeId} onChange={(e) => setFromNodeId(e.target.value)} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-200">
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.roomCode} · {n.name} ({n.levelNumber === 0 ? 'GF' : `${n.levelNumber}F`})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Destination Room / Exam Hall / Office</label>
                  <select value={toNodeId} onChange={(e) => setToNodeId(e.target.value)} className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-200">
                    {nodes.map((n) => (
                      <option key={n.id} value={n.id}>{n.roomCode} · {n.name} ({n.levelNumber === 0 ? 'GF' : `${n.levelNumber}F`})</option>
                    ))}
                  </select>
                </div>
              </div>

              {activeRoute && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-sky-300 font-mono">
                    <span>{activeRoute.totalDistanceMeters} meters total</span>
                    <span>~{activeRoute.estimatedWalkMinutes} min walk</span>
                  </div>
                  <ol className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {activeRoute.steps.map((st, i) => (
                      <li key={i} className="p-2 bg-[#0b132b] border border-slate-800 rounded-lg text-[11px] flex gap-2">
                        <span className="font-mono font-bold text-sky-400">{i + 1}.</span>
                        <div>
                          <p className="text-slate-200">{st.instruction}</p>
                          <p className="text-[10px] font-mono text-slate-500">
                            {st.indoor ? 'Indoor' : 'Outdoor'} · {st.floorTransition.replace('_', ' ')} · {st.accessible ? 'Accessible' : 'Stairs'}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            {/* Hierarchy Directory Search */}
            <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-3 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Search rooms, depts, halls, labs..."
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-slate-100"
                />
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {filteredNavNodes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setToNodeId(n.id);
                      setSelectedBuildingId(n.buildingId);
                      setSelectedLevel(n.levelNumber);
                    }}
                    className={`w-full p-2.5 rounded-lg border text-left flex items-center justify-between cursor-pointer ${
                      toNodeId === n.id
                        ? 'bg-sky-500/15 border-sky-400/50 text-white'
                        : 'bg-[#0b132b]/70 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{n.roomCode} · {n.name}</p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {n.nodeType} · {n.levelNumber === 0 ? 'Ground' : `${n.levelNumber}F`} · Cap {n.capacity}
                      </p>
                    </div>
                    <span className={`text-[10px] font-mono ${n.occupancyStatus === 'EXAM_IN_PROGRESS' ? 'text-rose-300' : 'text-emerald-300'}`}>
                      {n.occupancyStatus}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Map / 3D Canvas */}
          <div className="lg:col-span-8 space-y-3">
            <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-mono text-slate-300">
                <Layers className="w-4 h-4 text-sky-400" />
                <span>{campuses[0]?.name || institutionName} · {buildings.length} Buildings · {floors.length} Floors</span>
              </div>
              <div className="inline-flex bg-[#0b132b] border border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setNavMode('2D')}
                  className={`px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                    navMode === '2D' ? 'bg-sky-500 text-black font-bold' : 'text-slate-300'
                  }`}
                >
                  2D Floor Blueprint
                </button>
                <button
                  type="button"
                  onClick={() => setNavMode('3D')}
                  className={`px-3.5 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                    navMode === '3D' ? 'bg-violet-500 text-white font-bold' : 'text-slate-300'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  3D / 4D Experience {!addon3dNavigation && '(Add-on Preview)'}
                </button>
              </div>
            </div>

            {navMode === '2D' ? (
              <Campus2DNavigator
                buildings={buildings}
                floors={floors}
                nodes={nodes}
                edges={edges}
                selectedBuildingId={selectedBuildingId}
                selectedLevel={selectedLevel}
                selectedNodeId={toNodeId || null}
                route={activeRoute}
                accessibleOnly={accessibleOnly}
                onSelectBuilding={setSelectedBuildingId}
                onSelectLevel={setSelectedLevel}
                onSelectNode={(node) => setToNodeId(node.id)}
              />
            ) : (
              <Campus3DViewport
                buildings={buildings}
                floors={floors}
                nodes={nodes}
                route={activeRoute}
                selectedNodeId={toNodeId || null}
                onSelectNode={(node) => setToNodeId(node.id)}
                addon3dUnlocked={addon3dNavigation}
                isLeadership={canManageCampus}
                onActivate3dAddon={async () => {
                  if (onUpdateCampusConfig) {
                    await onUpdateCampusConfig({ addon3dNavigation: true });
                    setNotice({ type: 'ok', text: '3D Smart Campus Experience Add-On activated for this institution!' });
                  }
                }}
                walkthroughVideoUrl={activeWalkthroughVideo}
              />
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODULE 3: QR SMART NAVIGATION STUDIO                                      */}
      {/* ========================================================================= */}
      {mainModule === 'qr-studio' && (
        <div className="space-y-5">
          <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-serif font-bold text-white flex items-center gap-2">
                <QrCode className="w-4 h-4 text-sky-400" />
                Zero-App Browser QR Campus Wayfinding Posters
              </h3>
              <p className="text-xs text-slate-400">
                Print and place these QR signs at Campus Gates, Building Lobbies, Exam Halls, Labs, and Offices. Scanning opens this institution&apos;s interactive map and Seat Locator directly in any mobile browser.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onOpenVisitorQr && (
                <button
                  type="button"
                  onClick={() => onOpenVisitorQr(nodes[0]?.id)}
                  className="px-3.5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-bold rounded-lg text-xs cursor-pointer"
                >
                  Open Live Visitor QR Arrival View
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print All QR Signage Posters
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {qrNavPoints.map((qr) => {
              const targetUrl = `${baseAppUrl}/${qr.deepLinkPath}`;
              return (
                <div key={qr.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 flex items-center gap-4">
                  <DeterministicQrMatrix value={targetUrl} sizePx={88} label={qr.qrSlug} />
                  <div className="space-y-1.5 text-xs min-w-0">
                    <span className="text-[10px] font-mono uppercase text-sky-300 font-bold block">
                      {qr.targetType.replace('_', ' ')}
                    </span>
                    <p className="font-serif font-bold text-white truncate">{qr.label}</p>
                    <p className="text-[10px] font-mono text-slate-400">Scans recorded: {qr.scanCount}</p>
                    {onOpenVisitorQr && (
                      <button
                        type="button"
                        onClick={() => onOpenVisitorQr(qr.nodeId)}
                        className="no-print px-2.5 py-1 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-sky-300 rounded text-[11px] font-semibold cursor-pointer"
                      >
                        Simulate Scan →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODULE 4: INSTITUTION ADMIN CAMPUS SETUP & BULK UPLOAD                    */}
      {/* ========================================================================= */}
      {mainModule === 'campus-setup' && canManageCampus && (
        <div className="space-y-6 text-xs">
          {/* 3D Add-on Subscription Entitlement Toggle */}
          <div className="bg-[#060b1d] border border-violet-500/30 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-violet-300 font-bold">
                CAMPUS VISUALIZATION SUBSCRIPTION TIER
              </span>
              <h3 className="text-base font-serif font-bold text-white">
                3D / 4D Campus Twin Add-On: {addon3dNavigation ? 'ACTIVE' : 'STANDARD 2D PLAN'}
              </h3>
              <p className="text-xs text-slate-400">
                2D maps and QR navigation are included cleanly on all plans. Toggle interactive 3D/4D campus experience entitlement below.
              </p>
            </div>
            {onUpdateCampusConfig && (
              <button
                type="button"
                onClick={() => onUpdateCampusConfig({ addon3dNavigation: !addon3dNavigation })}
                className={`px-4 py-2 rounded-lg font-bold text-xs cursor-pointer ${
                  addon3dNavigation
                    ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                    : 'bg-violet-600 hover:bg-violet-500 text-white'
                }`}
              >
                {addon3dNavigation ? '3D Add-On Enabled (Click to Downgrade)' : 'Activate 3D Add-On Now'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Click-to-place 2D Blueprint Editor */}
            <div className="lg:col-span-7">
              <Campus2DNavigator
                buildings={buildings}
                floors={floors}
                nodes={nodes}
                edges={edges}
                selectedBuildingId={newNodeForm.buildingId || 'ALL'}
                selectedLevel={floors.find((f) => f.id === newNodeForm.floorId)?.levelNumber ?? 'ALL'}
                selectedNodeId={null}
                route={null}
                accessibleOnly={false}
                onSelectBuilding={(bid) => setNewNodeForm((p) => ({ ...p, buildingId: bid }))}
                onSelectLevel={() => {}}
                onSelectNode={() => {}}
                editClickPlacement
                onPlaceCoordinate={(x, y) => {
                  setNewNodeForm((p) => ({ ...p, x, y }));
                  setNotice({ type: 'ok', text: `Set waypoint coordinates (${x}, ${y}) on 2D floorplan.` });
                }}
              />
            </div>

            {/* Forms Column */}
            <div className="lg:col-span-5 space-y-4">
              {/* Add Waypoint / Room Node */}
              <form onSubmit={handleAddCampusNode} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-3">
                <h4 className="text-sm font-serif font-bold text-white">Add Room / Hall / Elevator Waypoint</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={newNodeForm.buildingId} onChange={(e) => setNewNodeForm((p) => ({ ...p, buildingId: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <select value={newNodeForm.floorId} onChange={(e) => setNewNodeForm((p) => ({ ...p, floorId: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    {floors.map((f) => <option key={f.id} value={f.id}>{f.floorLabel}</option>)}
                  </select>
                  <input type="text" required placeholder="Code (e.g. C-104)" value={newNodeForm.roomCode} onChange={(e) => setNewNodeForm((p) => ({ ...p, roomCode: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase" />
                  <select value={newNodeForm.nodeType} onChange={(e) => setNewNodeForm((p) => ({ ...p, nodeType: e.target.value as CampusNodeType }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    <option value="CLASSROOM">Classroom</option>
                    <option value="EXAM_HALL">Examination Hall</option>
                    <option value="LAB">Laboratory</option>
                    <option value="DEPARTMENT">Department Office</option>
                    <option value="OFFICE">Admin Office</option>
                    <option value="ELEVATOR">Accessible Elevator</option>
                    <option value="RAMP">Accessible Ramp</option>
                    <option value="ENTRANCE">Entrance Gate</option>
                  </select>
                  <input type="text" required placeholder="Location Name" value={newNodeForm.name} onChange={(e) => setNewNodeForm((p) => ({ ...p, name: e.target.value }))} className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                  <input type="number" value={newNodeForm.x} onChange={(e) => setNewNodeForm((p) => ({ ...p, x: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                  <input type="number" value={newNodeForm.y} onChange={(e) => setNewNodeForm((p) => ({ ...p, y: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" />
                </div>
                <label className="flex items-center gap-2 text-slate-300">
                  <input type="checkbox" checked={newNodeForm.accessible} onChange={(e) => setNewNodeForm((p) => ({ ...p, accessible: e.target.checked }))} />
                  Wheelchair Accessible Location
                </label>
                <button type="submit" disabled={busy} className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg cursor-pointer">
                  Save Waypoint &amp; Generate QR
                </button>
              </form>

              {/* Connect Walkway Edge */}
              <form onSubmit={handleAddEdge} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-3">
                <h4 className="text-sm font-serif font-bold text-white">Connect Walkway / Elevator / Ramp Path</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={newEdgeForm.fromNodeId} onChange={(e) => setNewEdgeForm((p) => ({ ...p, fromNodeId: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    {nodes.map((n) => <option key={n.id} value={n.id}>From: {n.roomCode}</option>)}
                  </select>
                  <select value={newEdgeForm.toNodeId} onChange={(e) => setNewEdgeForm((p) => ({ ...p, toNodeId: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    {nodes.map((n) => <option key={n.id} value={n.id}>To: {n.roomCode}</option>)}
                  </select>
                  <input type="number" min={2} value={newEdgeForm.distanceMeters} onChange={(e) => setNewEdgeForm((p) => ({ ...p, distanceMeters: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono" placeholder="Meters" />
                  <select value={newEdgeForm.floorTransition} onChange={(e) => setNewEdgeForm((p) => ({ ...p, floorTransition: e.target.value as any }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    <option value="SAME_FLOOR">Corridor (Same Floor)</option>
                    <option value="OUTDOOR_WALKWAY">Outdoor Walkway</option>
                    <option value="RAMP">Accessible Ramp</option>
                    <option value="ELEVATOR">Elevator</option>
                    <option value="STAIRS">Staircase</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-slate-300">
                  <input type="checkbox" checked={newEdgeForm.accessible} onChange={(e) => setNewEdgeForm((p) => ({ ...p, accessible: e.target.checked }))} />
                  Step-Free Accessible Walkway
                </label>
                <button type="submit" disabled={busy} className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer">
                  Connect Campus Path
                </button>
              </form>

              {/* Upload 2D Map / 3D Model / Walkthrough Video */}
              <form onSubmit={handleUploadMediaAsset} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-3">
                <h4 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                  <Video className="w-4 h-4 text-violet-400" />
                  Attach 2D Blueprint, 3D GLTF Model or Walkthrough Video
                </h4>
                <div className="grid grid-cols-2 gap-2.5">
                  <select value={mediaForm.assetType} onChange={(e) => setMediaForm((p) => ({ ...p, assetType: e.target.value as any }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-white">
                    <option value="MAP_2D">2D Blueprint Image</option>
                    <option value="MODEL_3D">3D GLB / GLTF URL</option>
                    <option value="WALKTHROUGH_VIDEO">Walkthrough Video URL</option>
                  </select>
                  <input type="text" required placeholder="Asset Title" value={mediaForm.title} onChange={(e) => setMediaForm((p) => ({ ...p, title: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                  <input type="url" required placeholder="https://..." value={mediaForm.urlOrDataUrl} onChange={(e) => setMediaForm((p) => ({ ...p, urlOrDataUrl: e.target.value }))} className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white" />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-lg cursor-pointer">
                  Save Campus Media Asset
                </button>
              </form>

              {/* Quick Building Builder */}
              <form onSubmit={handleAddBuilding} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 space-y-2.5">
                <h4 className="text-sm font-serif font-bold text-white">Add Campus Building</h4>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" required placeholder="Building Code (BLK-C)" value={newBuildingForm.code} onChange={(e) => setNewBuildingForm((p) => ({ ...p, code: e.target.value }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono uppercase" />
                  <input type="number" min={1} max={15} value={newBuildingForm.floorsCount} onChange={(e) => setNewBuildingForm((p) => ({ ...p, floorsCount: Number(e.target.value) }))} className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-1.5 text-white font-mono" />
                  <input type="text" required placeholder="Building Full Name" value={newBuildingForm.name} onChange={(e) => setNewBuildingForm((p) => ({ ...p, name: e.target.value }))} className="col-span-2 bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-1.5 text-white" />
                </div>
                <button type="submit" disabled={busy} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                  Add Building to Campus
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* PDF & EXCEL EXPORT MODAL */}
      <ExamDocumentExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        initialDocType={exportDocType}
        institutionId={institutionId}
        institutionName={institutionName}
        centres={centres}
        rooms={rooms}
        seats={seats}
        examSessions={examSessions}
        selectedRoomId={selectedRoomId}
        selectedSeat={exportTargetSeat}
      />
    </div>
  );
}
