# Security Specification - Swanaya Media Academy Examination Module

## Data Invariants
1. An Examination must belong to a valid Category.
2. An MCQ Question must belong to an existing Exam.
3. An Exam Result must map to a valid studentId and examId.
4. Answer keys (URLs) must not be accessible to students.
5. Published results are read-only for students.

## Roles
- **Admin**: (Includes SUPER_ADMIN, MD, ADMIN, ACADEMIC_ADMIN) Full CRUD on all collections.
- **Student**: Read access to live exams, write access to their own results (create only), read access to their own published results and certificates.

## The "Dirty Dozen" Payloads (Deny List)
1. **P1 (Identity Spoofing)**: Student trying to create an exam.
2. **P2 (Privilege Escalation)**: Student trying to update their own role in `users` collection.
3. **P3 (Integrity Breach)**: Student trying to update another student's exam result.
4. **P4 (Data Leak)**: Student trying to read MCQ answer keys from the `exams` collection.
5. **P5 (Resource Poisoning)**: Admin trying to upload a 10MB string as an exam title.
6. **P6 (Orphaned Write)**: Student creating a result for a non-existent exam.
7. **P7 (Unauthorized Read)**: Student reading a draft (SCHEDULED) exam questions before start time.
8. **P8 (Bypassing Rules)**: Trying to update `marksObtained` directly without an admin role.
9. **P9 (State Shortcutting)**: Student trying to mark their own exam as 'COMPLETED' before taking it.
10. **P10 (Denial of Wallet)**: Massive array in MCQ options.
11. **P11 (PII Leak)**: Non-admin trying to list all certificates for all students.
12. **P12 (Incorrect Type)**: Sending a boolean instead of an integer for `durationMinutes`.

## Roles Mapping
We will use a `users/{uid}` collection to store roles.
Admin Check: `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role in ['SUPER_ADMIN', 'MD', 'ADMIN', 'ACADEMIC_ADMIN']`
Student Check: `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'STUDENT'`

---

# Multi-Tenant SaaS Extension - SWANEXA AI

## Additional Data Invariants
6. Every institution `Tenant` has a unique `institutionCode`, `slug`, `subscriptionPlan`, and `restrictedPermissions` flag; only `SUPER_ADMIN` can provision, approve, suspend, or upgrade tenants.
7. Every `TrialRequest` submitted from the public portal must begin with `status == 'PENDING'` and valid `captchaVerifiedAt`, and cannot self-approve (`APPROVED`) via client writes.
8. Every `QuoteEnquiry` and `TrialRequest` contains institutional PII (`officialEmail`, `phone`, `contactPerson`) and must never be readable or listable by non-Super-Admin users.
9. `EmailLog` records are immutable system audit artifacts readable only by `SUPER_ADMIN`.

## Additional Dirty Dozen / Red-Team Assertions
- **S1 (Self-Approved Trial)**: Unauthenticated or student user creating `/trial_requests/{id}` with `status: 'APPROVED'` -> `PERMISSION_DENIED`.
- **S2 (PII Enumeration)**: Non-Super-Admin listing `/trial_requests` or `/quote_enquiries` -> `PERMISSION_DENIED`.
- **S3 (Unauthorized Tenant Provisioning)**: Student or Institution Admin creating or upgrading `/tenants/{id}` to `ACTIVE_PAID` -> `PERMISSION_DENIED`.
- **S4 (Shadow Field Injection)**: Creating a `Tenant` or `TrialRequest` with an unexpected `ghostAdminBypass: true` field -> `PERMISSION_DENIED`.
- **S5 (Email Log Tampering)**: Non-Super-Admin reading or deleting `/email_logs/{id}` -> `PERMISSION_DENIED`.

