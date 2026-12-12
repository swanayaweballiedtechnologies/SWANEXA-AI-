/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert';

const BASE_URL = 'http://127.0.0.1:3000';

async function getDemoToken(role = 'PRINCIPAL', tenantId = 'ten-swanaya-academy') {
  const res = await fetch(`${BASE_URL}/api/auth/demo-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role, tenantId }),
  });
  const data = await res.json();
  assert.ok(data?.ok && data?.token, `Failed to obtain token for ${role}: ${JSON.stringify(data)}`);
  return data.token;
}

test('SWANEXA Smart Facility Scheduler & Allocator Full-Stack Suite', async (t) => {
  const adminToken = await getDemoToken('PRINCIPAL', 'ten-swanaya-academy');
  const studentToken = await getDemoToken('STUDENT', 'ten-swanaya-academy');
  const otherOrgToken = await getDemoToken('PRINCIPAL', 'ten-demo-sandbox');

  const headers = (token, extra) => ({
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    'Origin': 'http://127.0.0.1:3000',
    'X-Forwarded-Host': '127.0.0.1:3000',
    ...(extra || {}),
  });

  let testFacilityId = '';
  let testBookingId = '';
  let testAttachmentId = '';

  await t.test('1. Facility Creation (Admin)', async () => {
    const res = await fetch(`${BASE_URL}/api/facilities`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({
        buildingId: 'bldg-main',
        floorId: 'fl-1',
        code: 'TEST-AUD-01',
        name: 'Test Grand Amphitheatre',
        facilityType: 'AUDITORIUM',
        capacity: 150,
        areaSqft: 2400,
        bufferBeforeMins: 15,
        bufferAfterMins: 15,
        requiresApproval: true,
        status: 'AVAILABLE',
        description: 'Automated test amphitheatre',
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 201);
    assert.ok(data?.facility?.id);
    testFacilityId = data.facility.id;
  });

  await t.test('2. Facility Editing (Admin)', async () => {
    const res = await fetch(`${BASE_URL}/api/facilities/${encodeURIComponent(testFacilityId)}`, {
      method: 'PATCH',
      headers: headers(adminToken),
      body: JSON.stringify({ capacity: 160 }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data?.facility?.capacity, 160);
  });

  await t.test('3. Booking Creation with Idempotency Replay', async () => {
    const startIso = new Date(Date.now() + 3600_000 * 24).toISOString();
    const endIso = new Date(Date.now() + 3600_000 * 26).toISOString();
    const idemKey = `test-idem-${Date.now()}`;

    const res1 = await fetch(`${BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: headers(adminToken, { 'Idempotency-Key': idemKey }),
      body: JSON.stringify({
        facilityId: testFacilityId,
        title: 'Quantum Physics Seminar',
        startTime: startIso,
        endTime: endIso,
        participantCount: 50,
        priority: 'HIGH',
        allocationMode: 'MANUAL',
      }),
    });
    const data1 = await res1.json();
    assert.strictEqual(res1.status, 201);
    assert.ok(data1?.booking?.id);
    testBookingId = data1.booking.id;

    const res2 = await fetch(`${BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: headers(adminToken, { 'Idempotency-Key': idemKey }),
      body: JSON.stringify({
        facilityId: testFacilityId,
        title: 'Quantum Physics Seminar',
        startTime: startIso,
        endTime: endIso,
        participantCount: 50,
        priority: 'HIGH',
        allocationMode: 'MANUAL',
      }),
    });
    const data2 = await res2.json();
    assert.strictEqual(res2.status, 201);
    assert.strictEqual(data2.booking.id, testBookingId);
  });

  await t.test('4. Overlapping Reservation Conflict (409)', async () => {
    const startIso = new Date(Date.now() + 3600_000 * 24).toISOString();
    const endIso = new Date(Date.now() + 3600_000 * 25).toISOString();

    const res = await fetch(`${BASE_URL}/api/bookings`, {
      method: 'POST',
      headers: headers(studentToken),
      body: JSON.stringify({
        facilityId: testFacilityId,
        title: 'Conflicting Study Group',
        startTime: startIso,
        endTime: endIso,
        participantCount: 10,
        priority: 'NORMAL',
        allocationMode: 'MANUAL',
      }),
    });
    assert.strictEqual(res.status, 409);
  });

  await t.test('5. Approval Workflow (Approve Pending Booking)', async () => {
    const res = await fetch(`${BASE_URL}/api/bookings/${encodeURIComponent(testBookingId)}/approve`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({ remarks: 'Approved for institutional seminar' }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data?.booking?.status, 'CONFIRMED');
  });

  await t.test('6. Simultaneous Concurrent Bookings (Concurrency Protection)', async () => {
    const startIso = new Date(Date.now() + 3600_000 * 48).toISOString();
    const endIso = new Date(Date.now() + 3600_000 * 50).toISOString();

    const [r1, r2] = await Promise.all([
      fetch(`${BASE_URL}/api/bookings`, {
        method: 'POST',
        headers: headers(studentToken),
        body: JSON.stringify({
          facilityId: testFacilityId,
          title: 'Concurrent Race 1',
          startTime: startIso,
          endTime: endIso,
          participantCount: 20,
        }),
      }),
      fetch(`${BASE_URL}/api/bookings`, {
        method: 'POST',
        headers: headers(studentToken),
        body: JSON.stringify({
          facilityId: testFacilityId,
          title: 'Concurrent Race 2',
          startTime: startIso,
          endTime: endIso,
          participantCount: 20,
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status];
    assert.ok(statuses.includes(201) && statuses.includes(409), `Expected one 201 and one 409, got ${statuses}`);
  });

  await t.test('7. Maintenance Block and Impacted Alert', async () => {
    const startIso = new Date(Date.now() + 3600_000 * 72).toISOString();
    const endIso = new Date(Date.now() + 3600_000 * 74).toISOString();

    const res = await fetch(`${BASE_URL}/api/maintenance`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({
        facilityId: testFacilityId,
        title: 'HVAC Overhaul',
        maintenanceType: 'PREVENTIVE',
        startTime: startIso,
        endTime: endIso,
        assignedTo: 'Facilities Engineering',
        notes: 'Routine service',
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(data?.blockId);
  });

  await t.test('8. Organization Data Isolation', async () => {
    const res = await fetch(`${BASE_URL}/api/facilities/${encodeURIComponent(testFacilityId)}`, {
      method: 'GET',
      headers: headers(otherOrgToken),
    });
    assert.strictEqual(res.status, 404);
  });

  await t.test('9. AI Recommendation Engine Validation', async () => {
    const startIso = new Date(Date.now() + 3600_000 * 96).toISOString();
    const endIso = new Date(Date.now() + 3600_000 * 98).toISOString();

    const res = await fetch(`${BASE_URL}/api/ai/suggestions`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({
        startTime: startIso,
        endTime: endIso,
        participantCount: 100,
        facilityType: 'AUDITORIUM',
        promptText: 'Need large auditorium for grand keynote speech',
      }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(Array.isArray(data?.recommendations));
    assert.ok(data?.recommendations.length > 0);
  });

  await t.test('10. S3 / Vault Attachment Upload & Expiring Signed URL Download', async () => {
    const base64Gif = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    const uploadRes = await fetch(`${BASE_URL}/api/facility-attachments`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({
        entityType: 'FACILITY',
        entityId: testFacilityId,
        originalFilename: 'floor_plan.gif',
        dataBase64: base64Gif,
      }),
    });
    const uploadJson = await uploadRes.json();
    assert.strictEqual(uploadRes.status, 201);
    assert.ok(uploadJson?.attachment?.id);
    testAttachmentId = uploadJson.attachment.id;

    const signedRes = await fetch(`${BASE_URL}/api/facility-attachments/${encodeURIComponent(testAttachmentId)}/signed-url`, {
      method: 'GET',
      headers: headers(adminToken),
    });
    const signedJson = await signedRes.json();
    assert.strictEqual(signedRes.status, 200);
    assert.ok(signedJson?.url);

    const downloadRes = await fetch(`${BASE_URL}${signedJson.url}`);
    assert.strictEqual(downloadRes.status, 200);
  });

  await t.test('11. Booking Cancellation and Slot Release', async () => {
    const res = await fetch(`${BASE_URL}/api/bookings/${encodeURIComponent(testBookingId)}/cancel`, {
      method: 'POST',
      headers: headers(adminToken),
      body: JSON.stringify({ reason: 'Rescheduled event' }),
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data?.booking?.status, 'CANCELLED');
  });
});
