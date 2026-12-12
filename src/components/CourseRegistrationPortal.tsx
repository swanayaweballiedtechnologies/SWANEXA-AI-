/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Student } from '../db/mockDb';
import DynamicCoursePlatform from './DynamicCoursePlatform';

interface CourseRegistrationPortalProps {
  studentUser: Student;
  onRefreshAllData: () => void;
}

export default function CourseRegistrationPortal({
  studentUser,
  onRefreshAllData,
}: CourseRegistrationPortalProps) {
  return (
    <DynamicCoursePlatform
      mode="portal"
      initialCourseId={studentUser?.courseId || undefined}
      initialTab="apply"
      prefillUser={{
        name: studentUser?.name,
        email: studentUser?.email,
        phone: studentUser?.phone,
      }}
      onApplicationsChanged={onRefreshAllData}
    />
  );
}
