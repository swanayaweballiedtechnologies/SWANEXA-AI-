# SWANNEXA AI — Multi-Institution User & Administrator Manual

**Product:** SWANNEXA AI · **Organization:** Swanaya Media Enterprises · **Division:** Swanaya Web Allied Technologies

---

## 1. Platform Roles & Portals
1. **Super Admin**: Manages multi-institution tenants (`/api/v1/tenancy/institutions/`), approves free trials, switches pricing packages (`INR 1,000/mo`, `INR 50,000`, `INR 2,00,000`), monitors audit trails, and triggers backups.
2. **Institution Admin / Principal / MD**: Configures campuses, departments, academic calendars, faculty profiles, fee structures, and approves final faculty leaves.
3. **HOD & Faculty**: Creates clash-free timetables, opens QR attendance sessions (`rotate-qr` every 60–90s), grades LMS assignments, and reviews attendance corrections.
4. **Examination Controller / Centre Invigilator**: Configures centres and rooms, runs automatic grid seat allocation (`auto-allocate`), generates PDF hall tickets, and verifies hall-ticket QR codes at the exam hall.
5. **Finance Officer**: Defines Monthly/Semester/Annual fee structures, records online UPI/Card or offline Cash/Cheque payments, reconciles bank entries, issues PDF receipts, and reviews condonation requests.
6. **Student & Parent**: Scans live classroom QR codes, views timetable & campus navigation routes, submits LMS assignments, downloads PDF hall tickets & fee receipts.

## 2. Django Admin Operations Console
- Access `/admin/` with a Super Admin or staff account to inspect tenant records, RBAC profiles, read-only audit trails, and scheduled backup manifests.
- Audit log deletion and manual insertion are locked in Django Admin (`has_add_permission = False`, `has_delete_permission = False`) to guarantee compliance integrity.
