import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin';
import { STAFF_DATA } from '@/lib/staffData';

export const runtime = 'nodejs';

function getFirstTwoWords(name: string) {
  if (!name) return '';
  return name.trim().split(/\s+/).slice(0, 2).join(' ');
}

const DEPT_PERMISSIONS: Record<string, string[]> = {
  "مكتب مدير القسم": ['director_follow_up', 'director_incoming_mail', 'director_outgoing_mail', 'director_instructions', 'director_forms', 'director_stationery'],
  "الإدارة والحاسبة": ['admin_inquiries', 'admin_incoming_mail', 'admin_outgoing_mail', 'admin_instructions', 'admin_forms', 'admin_stationery', 'u_fingerprint', 'u_incoming', 'u_outgoing', 'u_archive', 'u_papers', 'u_archive_mgmt'],
  "وحدة الجودة وتقييم الأداء المؤسسي": ['performance_org_chart', 'performance_quality', 'performance_spss', 'performance_staff_directory', 'performance_incoming_mail', 'performance_outgoing_mail', 'performance_instructions_circulars', 'performance_forms', 'performance_stationery'],
  "شعبة المتابعة اللوجستية": ['archive', 'committees', 'generators', 'minister', 'deputy', 'logistics_incoming_mail', 'logistics_outgoing_mail', 'logistics_instructions_circulars', 'logistics_forms', 'logistics_stationery'],
  "شعبة متابعة المنطقة الجنوبية وفرع واسط": ['southern_follow_up', 'southern_positions', 'southern_admin', 'southern_products', 'southern_factories', 'southern_stations', 'southern_incoming_mail', 'southern_outgoing_mail', 'southern_instructions_circulars', 'southern_forms', 'southern_stationery', 'u_depots_south', 'u_tech_south'],
  "شعبة متابعة فروع الفرات الأوسط": ['middle_euphrates_follow_up', 'middle_euphrates_positions', 'middle_euphrates_admin', 'middle_euphrates_products', 'middle_euphrates_factories', 'middle_euphrates_stations', 'middle_euphrates_incoming_mail', 'middle_euphrates_outgoing_mail', 'middle_euphrates_instructions_circulars', 'middle_euphrates_forms', 'middle_euphrates_stationery', 'u_depots_middle', 'u_tech_middle'],
  "شعبة المتابعة المركزية لمقر الشركة وهيأة توزيع بغداد": ['central_follow_up', 'central_positions', 'admin_inquiries', 'central_admin', 'central_products', 'central_factories', 'central_stations', 'central_incoming_mail', 'central_outgoing_mail', 'central_instructions_circulars', 'central_forms', 'central_stationery', 'u_tech_hq', 'u_tech_baghdad', 'u_elec_stations', 'u_depots_private_trans', 'u_heavy_trans'],
  "شعبة متابعة المنطقة الغربية وفرعي كركوك وديالى": ['western_follow_up', 'western_positions', 'western_admin', 'western_products', 'western_factories', 'western_stations', 'western_incoming_mail', 'western_outgoing_mail', 'western_instructions_circulars', 'western_forms', 'western_stationery', 'u_depots_west', 'u_depots_western', 'u_tech_western'],
  "شعبة متابعة الحوضيات": ['tankers_follow_up', 'tankers_chat', 'tankers_corrections', 'tankers_incoming_mail', 'tankers_outgoing_mail', 'tankers_instructions_circulars', 'tankers_forms', 'tankers_stationery', 'u_tankers_baghdad', 'u_tankers_middle', 'u_tankers_ban', 'u_tankers_restrictions'],
  "شعبة متابعة النقل الأهلي": ['private_transport', 'private_transport_drivers', 'private_transport_reliability', 'private_transport_accreditation_stations', 'private_transport_ban_lift', 'private_transport_tanker_reports', 'private_transport_admin_communications', 'private_transport_incoming_mail', 'private_transport_outgoing_mail', 'private_transport_instructions_circulars', 'private_transport_forms', 'private_transport_stationery', 'u_loading_sites', 'u_admin', 'u_stats'],
};

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    if (!token) throw new Error('غير مصرح');

    const adminAuth = getAdminAuth();
    const adminDb = getAdminDb();

    const decoded = await adminAuth.verifyIdToken(token);
    const snap = await adminDb.collection('users_login').doc(decoded.uid).get();
    if (!snap.exists || snap.data()?.role !== 'admin') {
      throw new Error('صلاحية مدير مطلوبة');
    }

    let createdCount = 0;
    let updatedCount = 0;
    let errors: any[] = [];

    // Fetch all existing users to match by name
    const allUsersSnap = await adminDb.collection('users_login').get();
    const existingUsers: any[] = allUsersSnap.docs.map(doc => ({ uid: doc.id, ...doc.data() }));

    for (const staff of STAFF_DATA) {
      const email = `${staff.id}@opdc.local`;
      const password = `${staff.id}12345`; // Default password

      try {
        const staffFirstTwo = getFirstTwoWords(staff.name);
        
        // Find existing user by matching first two names
        let matchedUser: any = existingUsers.find((u: any) => getFirstTwoWords(u.name) === staffFirstTwo);
        
        // Fallback to email/username if name didn't match
        if (!matchedUser) {
          matchedUser = existingUsers.find((u: any) => u.username === staff.id || u.email === email);
        }

        if (matchedUser) {
          // Update existing
          // Only update name and missing fields, keep their role and previous input
          await adminAuth.updateUser(matchedUser.uid, {
            displayName: staff.name,
          });
          
          const existingPerms = matchedUser.permissions || [];
          const defaultPerms = DEPT_PERMISSIONS[staff.department] || [];
          const mergedPerms = Array.from(new Set([...existingPerms, ...defaultPerms]));

          await adminDb.collection('users_login').doc(matchedUser.uid).set({
            name: staff.name, // Update to full name
            department: matchedUser.department || staff.department || '',
            unit: matchedUser.unit || staff.unit || '',
            jobTitle: matchedUser.jobTitle || staff.jobTitle || '',
            education: matchedUser.education || staff.education || '',
            // We intentionally do not overwrite their `role` to preserve previous input unless it's missing
            role: matchedUser.role || staff.role,
            permissions: mergedPerms,
            updatedAt: new Date().toISOString(),
          }, { merge: true });
          
          updatedCount++;
        } else {
          // Create new
          const userRecord = await adminAuth.createUser({
            email,
            password,
            displayName: staff.name,
            disabled: false,
          });

          const defaultPerms = DEPT_PERMISSIONS[staff.department] || [];

          await adminDb.collection('users_login').doc(userRecord.uid).set({
            name: staff.name,
            username: staff.id,
            role: staff.role,
            department: staff.department,
            unit: staff.unit,
            jobTitle: staff.jobTitle,
            education: staff.education,
            permissions: defaultPerms,
            isActive: true,
            email,
            createdAt: new Date().toISOString(),
          });

          // Add to local array so subsequent matching in same batch works
          existingUsers.push({
            uid: userRecord.uid,
            name: staff.name,
            username: staff.id,
            email,
            role: staff.role,
            permissions: defaultPerms,
          });

          createdCount++;
        }
      } catch (err: any) {
        errors.push({ id: staff.id, error: err.message });
      }
    }

    return NextResponse.json({ ok: true, createdCount, updatedCount, errors });
  } catch (error: any) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  }
}
