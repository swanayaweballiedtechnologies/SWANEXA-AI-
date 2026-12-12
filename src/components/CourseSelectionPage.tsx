/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { ArrowLeft, GraduationCap, ArrowRight } from 'lucide-react';
import {
  FrontPageConfig,
  INITIAL_FRONT_PAGE_CONFIG,
  SwanayaDatabase,
} from '../db/mockDb';
import DynamicCoursePlatform from './DynamicCoursePlatform';

interface CourseSelectionPageProps {
  initialCourseId?: string;
  originView: 'landing' | 'login' | 'college-website';
  onBack: () => void;
  onNavigateToPortal: () => void;
  onConfirmForRegistration?: (courseId: string) => void;
  onApplyLead?: (leadData: any) => void;
}

export default function CourseSelectionPage({
  initialCourseId,
  originView,
  onBack,
  onNavigateToPortal,
  onConfirmForRegistration,
}: CourseSelectionPageProps) {
  const [frontPage] = useState<FrontPageConfig>(() => ({
    ...INITIAL_FRONT_PAGE_CONFIG,
    ...(SwanayaDatabase.get<FrontPageConfig>('frontPageConfig') || {}),
  }));

  return (
    <div className="min-h-screen bg-[#060b1d] text-slate-100 flex flex-col">
      <header className="sticky top-0 z-40 bg-[#060b1d]/95 backdrop-blur-md border-b border-blue-500/20 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-amber-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{originView === 'login' ? 'Back to Sign In' : 'Back to Home'}</span>
          </button>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
            <span className="font-serif font-bold tracking-widest text-amber-400">
              {frontPage.brandWordmark || 'SWANNEXA'}
            </span>
            <span aria-hidden="true" className="text-slate-700">·</span>
            <span>Course Directory &amp; Registration Forms</span>
          </div>

          <div className="flex items-center gap-2">
            {onConfirmForRegistration && initialCourseId && (
              <button
                type="button"
                onClick={() => onConfirmForRegistration(initialCourseId)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-slate-900 border border-amber-500/40 text-amber-300 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Select for Sign-Up</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateToPortal}
              className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-black rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {frontPage.portalButtonLabel || 'Portal Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <DynamicCoursePlatform
          mode="public"
          initialCourseId={initialCourseId}
          initialTab={initialCourseId ? 'apply' : 'directory'}
          onOpenSignIn={onNavigateToPortal}
        />
      </main>
    </div>
  );
}
