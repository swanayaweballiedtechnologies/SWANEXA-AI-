/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import type {
  ExamSessionConfig,
  ExaminationCentre,
  ExaminationRoom,
  SeatAllocation,
} from '../types/erpModules';
import DeterministicQrMatrix from './DeterministicQrMatrix';

export type ExamDocumentType =
  | 'STUDENT_SLIP'
  | 'CLASSROOM_CHART'
  | 'CENTRE_REPORT'
  | 'ATTENDANCE_SHEET'
  | 'INVIGILATOR_DUTY'
  | 'DOOR_LABEL'
  | 'EXAM_SCHEDULE';

interface ExamDocumentExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDocType?: ExamDocumentType;
  institutionId: string;
  institutionName: string;
  centres: ExaminationCentre[];
  rooms: ExaminationRoom[];
  seats: SeatAllocation[];
  examSessions: ExamSessionConfig[];
  selectedRoomId?: string;
  selectedSeat?: SeatAllocation | null;
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function ExamDocumentExportModal({
  isOpen,
  onClose,
  initialDocType = 'CLASSROOM_CHART',
  institutionId,
  institutionName,
  centres,
  rooms,
  seats,
  examSessions,
  selectedRoomId,
  selectedSeat,
}: ExamDocumentExportModalProps) {
  const [docType, setDocType] = useState<ExamDocumentType>(initialDocType);
  const [roomFilterId, setRoomFilterId] = useState<string>(selectedRoomId || rooms[0]?.id || '');
  const [seatFilterId, setSeatFilterId] = useState<string>(selectedSeat?.id || seats[0]?.id || '');

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === roomFilterId) || rooms[0] || null,
    [rooms, roomFilterId]
  );

  const activeSeat = useMemo(
    () => seats.find((s) => s.id === seatFilterId) || selectedSeat || seats[0] || null,
    [seats, seatFilterId, selectedSeat]
  );

  const roomSeats = useMemo(
    () => (activeRoom ? seats.filter((s) => s.roomId === activeRoom.id) : seats),
    [seats, activeRoom]
  );

  if (!isOpen) return null;

  const docOptions: { id: ExamDocumentType; label: string }[] = [
    { id: 'STUDENT_SLIP', label: 'QR Student Seat Slip' },
    { id: 'CLASSROOM_CHART', label: 'Classroom Seating Chart' },
    { id: 'CENTRE_REPORT', label: 'Exam Centre Report' },
    { id: 'ATTENDANCE_SHEET', label: 'Candidate Attendance Sheet' },
    { id: 'INVIGILATOR_DUTY', label: 'Invigilator Duty List' },
    { id: 'DOOR_LABEL', label: 'Hall Door Label' },
    { id: 'EXAM_SCHEDULE', label: 'Examination Schedule' },
  ];

  const handleExportExcel = () => {
    const slug = institutionId.slice(0, 14);
    if (docType === 'INVIGILATOR_DUTY') {
      downloadCsvFile(
        `invigilator-duty-${slug}.csv`,
        ['Room Code', 'Building', 'Floor', 'Capacity', 'Assigned Invigilator', 'Seated Candidates'],
        rooms.map((r) => [
          r.roomCode,
          r.building,
          r.floorLabel,
          r.totalCapacity,
          r.invigilatorName || 'Unassigned',
          seats.filter((s) => s.roomId === r.id).length,
        ])
      );
      return;
    }
    if (docType === 'EXAM_SCHEDULE') {
      downloadCsvFile(
        `exam-schedule-${slug}.csv`,
        ['Session ID', 'Title', 'Course', 'Date', 'Time', 'Duration (min)', 'Status'],
        examSessions.map((es) => [
          es.examSessionId,
          es.examTitle,
          es.courseCode,
          es.examDate,
          `${es.startTime} - ${es.endTime}`,
          es.durationMinutes,
          es.status,
        ])
      );
      return;
    }
    const list = docType === 'CENTRE_REPORT' ? seats : roomSeats;
    downloadCsvFile(
      `${docType.toLowerCase()}-${slug}.csv`,
      ['Session ID', 'Exam Title', 'Date', 'Slot', 'Room', 'Seat', 'Register No', 'Student Name', 'Hall Ticket', 'Status'],
      list.map((s) => {
        const rm = rooms.find((r) => r.id === s.roomId);
        return [
          s.examSessionId,
          s.examTitle,
          s.examDate,
          s.examSlot,
          rm?.roomCode || s.roomId,
          s.seatNumber,
          s.registerNumber,
          s.studentName,
          s.hallTicketNo,
          s.attendanceStatus,
        ];
      })
    );
  };

  const baseNavUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?nav=1&tenant=${encodeURIComponent(institutionId)}`
      : `https://swanexa.ai/?nav=1&tenant=${encodeURIComponent(institutionId)}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#060b1d] border border-blue-500/25 rounded-2xl overflow-hidden my-6">
        {/* Top Modal Bar */}
        <div className="no-print px-6 py-4 bg-[#091128] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-serif font-bold text-white">
                PDF Download &amp; Examination Document Centre
              </h3>
              <p className="text-[11px] text-slate-400">
                Print-ready PDF sheets, QR seat slips, room labels, and Excel CSV exports.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 bg-[#060b1d] border border-slate-700 text-slate-400 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Type Selector */}
        <div className="no-print px-6 py-3 bg-[#050918] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {docOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDocType(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  docType === opt.id
                    ? 'bg-sky-500 text-black font-bold'
                    : 'bg-[#091128] border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            {(docType === 'CLASSROOM_CHART' || docType === 'ATTENDANCE_SHEET' || docType === 'DOOR_LABEL') && (
              <select
                value={activeRoom?.id || ''}
                onChange={(e) => setRoomFilterId(e.target.value)}
                className="bg-[#091128] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Hall {r.roomCode} ({r.building})
                  </option>
                ))}
              </select>
            )}
            {docType === 'STUDENT_SLIP' && (
              <select
                value={activeSeat?.id || ''}
                onChange={(e) => setSeatFilterId(e.target.value)}
                className="bg-[#091128] border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200"
              >
                {seats.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.registerNumber} · {s.studentName}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* PRINTABLE DOCUMENT SHEET */}
        <div className="p-6 max-h-[68vh] overflow-y-auto bg-slate-950/60">
          <div className="bg-white text-slate-900 rounded-xl p-8 max-w-4xl mx-auto border border-slate-300 shadow-lg space-y-6">
            {/* Common Official Document Header */}
            <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-serif font-bold text-slate-950">{institutionName}</h2>
                <p className="text-xs font-mono uppercase tracking-wider text-slate-600 mt-0.5">
                  OFFICE OF THE CONTROLLER OF EXAMINATIONS · {docOptions.find((d) => d.id === docType)?.label}
                </p>
              </div>
              <span className="text-[11px] font-mono text-slate-600">
                Generated: {new Date().toISOString().split('T')[0]}
              </span>
            </div>

            {/* 1. QR STUDENT SEAT SLIP */}
            {docType === 'STUDENT_SLIP' && activeSeat && (
              <div className="flex flex-col md:flex-row justify-between gap-6 items-start">
                <div className="grid grid-cols-2 gap-4 text-xs flex-grow">
                  <div>
                    <span className="text-slate-500 block">Candidate Name</span>
                    <strong className="text-base">{activeSeat.studentName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Register Number</span>
                    <strong className="text-base font-mono">{activeSeat.registerNumber}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Hall Ticket No</span>
                    <strong className="font-mono">{activeSeat.hallTicketNo}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Exam Session</span>
                    <strong className="font-mono">{activeSeat.examSessionId}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">Examination Subject</span>
                    <strong>{activeSeat.examTitle}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Date &amp; Slot</span>
                    <strong className="font-mono">{activeSeat.examDate} · {activeSeat.examSlot}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Room &amp; Seat</span>
                    <strong className="text-base font-mono">
                      Hall {rooms.find((r) => r.id === activeSeat.roomId)?.roomCode || activeSeat.roomId} · Seat {activeSeat.seatNumber}
                    </strong>
                  </div>
                </div>
                <div className="shrink-0 text-center space-y-1">
                  <DeterministicQrMatrix
                    value={`${baseNavUrl}&reg=${encodeURIComponent(activeSeat.registerNumber)}`}
                    sizePx={110}
                    label={`SCAN ROUTE · ${activeSeat.registerNumber}`}
                  />
                  <p className="text-[10px] font-mono text-slate-500 max-w-[130px]">
                    Scan QR to open Campus Wayfinder directly to Seat {activeSeat.seatNumber}
                  </p>
                </div>
              </div>
            )}

            {/* 2. CLASSROOM VISUAL SEATING CHART */}
            {docType === 'CLASSROOM_CHART' && activeRoom && (
              <div className="space-y-4">
                <div className="flex justify-between text-xs bg-slate-100 p-3 rounded border border-slate-300">
                  <span><strong>Hall:</strong> {activeRoom.roomCode} ({activeRoom.building}, {activeRoom.floorLabel})</span>
                  <span><strong>Invigilator:</strong> {activeRoom.invigilatorName || 'Unassigned'}</span>
                  <span><strong>Seated:</strong> {roomSeats.length} / {activeRoom.totalCapacity}</span>
                </div>
                <div className="text-center text-[10px] font-mono uppercase tracking-widest bg-slate-200 py-1.5 rounded">
                  INVIGILATOR TABLE &amp; WHITEBOARD FRONT
                </div>
                <div className="space-y-2">
                  {Array.from({ length: activeRoom.rowsCount }, (_, rIdx) => rIdx + 1).map((row) => (
                    <div key={row} className="grid grid-cols-5 gap-2">
                      {Array.from({ length: activeRoom.colsCount }, (_, cIdx) => cIdx + 1).map((col) => {
                        const code = `R${row}-C${col}`;
                        const occ = roomSeats.find((s) => s.seatNumber === code);
                        return (
                          <div key={code} className="border border-slate-400 rounded p-2 text-[11px]">
                            <div className="font-mono font-bold text-slate-700">{code}</div>
                            {occ ? (
                              <>
                                <div className="font-bold truncate">{occ.studentName}</div>
                                <div className="font-mono text-[10px] text-slate-600">{occ.registerNumber}</div>
                              </>
                            ) : (
                              <div className="text-slate-400 italic">Empty</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. COMPLETE EXAMINATION CENTRE REPORT */}
            {docType === 'CENTRE_REPORT' && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 border border-slate-300 rounded">
                    <span className="text-slate-500 block">Examination Centres</span>
                    <strong className="text-lg font-mono">{centres.length}</strong>
                  </div>
                  <div className="p-3 border border-slate-300 rounded">
                    <span className="text-slate-500 block">Configured Halls</span>
                    <strong className="text-lg font-mono">{rooms.length}</strong>
                  </div>
                  <div className="p-3 border border-slate-300 rounded">
                    <span className="text-slate-500 block">Allocated Candidates</span>
                    <strong className="text-lg font-mono">{seats.length}</strong>
                  </div>
                </div>
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b-2 border-slate-800 text-[10px] font-mono uppercase">
                      <th className="py-2">Centre / Building</th>
                      <th className="py-2">Hall Code</th>
                      <th className="py-2">Floor</th>
                      <th className="py-2">Invigilator</th>
                      <th className="py-2 text-right">Occupancy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rooms.map((r) => {
                      const ctr = centres.find((c) => c.id === r.centreId);
                      const count = seats.filter((s) => s.roomId === r.id).length;
                      return (
                        <tr key={r.id} className="border-b border-slate-300">
                          <td className="py-2">{ctr?.name || r.building}</td>
                          <td className="py-2 font-mono font-bold">{r.roomCode}</td>
                          <td className="py-2">{r.floorLabel}</td>
                          <td className="py-2">{r.invigilatorName || 'Pending'}</td>
                          <td className="py-2 text-right font-mono">{count} / {r.totalCapacity}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* 4. STUDENT ATTENDANCE SHEET */}
            {docType === 'ATTENDANCE_SHEET' && activeRoom && (
              <div className="space-y-3 text-xs">
                <p>
                  <strong>Hall:</strong> {activeRoom.roomCode} ({activeRoom.building} · {activeRoom.floorLabel}) &nbsp;|&nbsp;{' '}
                  <strong>Invigilator:</strong> {activeRoom.invigilatorName || 'Assigned Faculty'}
                </p>
                <table className="w-full border-collapse border border-slate-400 text-left">
                  <thead>
                    <tr className="bg-slate-100 text-[10px] font-mono uppercase">
                      <th className="border border-slate-400 p-2">Seat</th>
                      <th className="border border-slate-400 p-2">Register No</th>
                      <th className="border border-slate-400 p-2">Candidate Name</th>
                      <th className="border border-slate-400 p-2">Hall Ticket</th>
                      <th className="border border-slate-400 p-2">Answer Booklet No</th>
                      <th className="border border-slate-400 p-2">Candidate Signature</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomSeats.map((s) => (
                      <tr key={s.id}>
                        <td className="border border-slate-400 p-2 font-mono font-bold">{s.seatNumber}</td>
                        <td className="border border-slate-400 p-2 font-mono">{s.registerNumber}</td>
                        <td className="border border-slate-400 p-2 font-semibold">{s.studentName}</td>
                        <td className="border border-slate-400 p-2 font-mono">{s.hallTicketNo}</td>
                        <td className="border border-slate-400 p-2 w-28" />
                        <td className="border border-slate-400 p-2 w-32" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 5. INVIGILATOR DUTY LIST */}
            {docType === 'INVIGILATOR_DUTY' && (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-900 text-[10px] font-mono uppercase">
                    <th className="py-2">Faculty / Invigilator</th>
                    <th className="py-2">Assigned Hall</th>
                    <th className="py-2">Building &amp; Floor</th>
                    <th className="py-2">Assigned Candidates</th>
                    <th className="py-2">Reporting Signature</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((r) => (
                    <tr key={r.id} className="border-b border-slate-300">
                      <td className="py-2.5 font-bold">{r.invigilatorName || 'Chief Supdt Reserve'}</td>
                      <td className="py-2.5 font-mono">{r.roomCode}</td>
                      <td className="py-2.5">{r.building} · {r.floorLabel}</td>
                      <td className="py-2.5 font-mono">{seats.filter((s) => s.roomId === r.id).length} / {r.totalCapacity}</td>
                      <td className="py-2.5 w-36 border-b border-slate-400" />
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* 6. EXAMINATION ROOM DOOR LABEL */}
            {docType === 'DOOR_LABEL' && activeRoom && (
              <div className="border-4 border-slate-900 rounded-xl p-8 text-center space-y-5">
                <p className="text-xs font-mono uppercase tracking-widest text-slate-600">
                  EXAMINATION HALL SIGNAGE
                </p>
                <div className="text-5xl font-mono font-extrabold tracking-tight text-slate-950">
                  HALL {activeRoom.roomCode}
                </div>
                <p className="text-lg font-serif font-bold text-slate-800">
                  {activeRoom.building} · {activeRoom.floorLabel}
                </p>
                <div className="grid grid-cols-2 gap-4 max-w-md mx-auto text-xs border-t border-b border-slate-300 py-3">
                  <div>
                    <span className="text-slate-500 block">Register Numbers</span>
                    <strong className="font-mono">
                      {roomSeats.length > 0
                        ? `${roomSeats[0].registerNumber} – ${roomSeats[roomSeats.length - 1].registerNumber}`
                        : 'No seats allocated'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Total Candidates</span>
                    <strong className="font-mono">{roomSeats.length} / {activeRoom.totalCapacity}</strong>
                  </div>
                </div>
                <div className="flex justify-center">
                  <DeterministicQrMatrix
                    value={`${baseNavUrl}&node=${encodeURIComponent(activeRoom.roomCode)}`}
                    sizePx={92}
                    label={`HALL ${activeRoom.roomCode} WAYFINDER`}
                  />
                </div>
              </div>
            )}

            {/* 7. EXAMINATION SCHEDULE */}
            {docType === 'EXAM_SCHEDULE' && (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-900 text-[10px] font-mono uppercase">
                    <th className="py-2">Session Code</th>
                    <th className="py-2">Course / Subject</th>
                    <th className="py-2">Date</th>
                    <th className="py-2">Session Window</th>
                    <th className="py-2">Duration</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {examSessions.map((es) => (
                    <tr key={es.id} className="border-b border-slate-300">
                      <td className="py-2 font-mono font-bold">{es.examSessionId}</td>
                      <td className="py-2">{es.examTitle} ({es.courseCode})</td>
                      <td className="py-2 font-mono">{es.examDate}</td>
                      <td className="py-2 font-mono">{es.startTime} – {es.endTime}</td>
                      <td className="py-2 font-mono">{es.durationMinutes} mins</td>
                      <td className="py-2 font-mono">{es.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="pt-6 flex justify-between text-[11px] font-mono text-slate-600 border-t border-slate-300">
              <span>SWANEXA AI · Examination Control System</span>
              <span>Chief Superintendent / Controller Signature</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
