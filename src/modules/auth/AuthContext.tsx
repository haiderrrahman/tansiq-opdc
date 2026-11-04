"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { STAFF_DATA } from '@/lib/staffData';
import {
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
} from '@/lib/syncEngine';
import { logActivity } from '@/lib/activityLog';

const AuthContext = createContext<any>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'offline' | 'unauthorized'>('loading');

  useEffect(() => {
    let active = true;
    let profileListenerUnsub: (() => void) | null = null;

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      if (profileListenerUnsub) {
        profileListenerUnsub();
        profileListenerUnsub = null;
      }
      if (!firebaseUser) {
        setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized'); return;
      }

      setAuthStatus('loading');
      setLoading(true);

      if (firebaseUser.isAnonymous) {
        const guestName = typeof window !== 'undefined' ? localStorage.getItem('tankers_guest_name') || 'ضيف' : 'ضيف';
        const guestPhone = typeof window !== 'undefined' ? localStorage.getItem('tankers_guest_phone') || '' : '';
        const guestUser = { 
          uid: firebaseUser.uid, 
          isAnonymous: true, 
          name: guestName, 
          phone: guestPhone, 
          role: 'guest', 
          displayName: guestName,
          getIdToken: (forceRefresh?: boolean) => firebaseUser.getIdToken(forceRefresh),
        };
        setUser(guestUser); setProfile(guestUser); setAuthStatus('authenticated'); setLoading(false);
        return;
      }

      const getTokenHelper = (forceRefresh?: boolean) => {
        return auth.currentUser ? auth.currentUser.getIdToken(forceRefresh) : firebaseUser.getIdToken(forceRefresh);
      };

      const cleanUsername = (firebaseUser.email || '').split('@')[0].toLowerCase().trim();
      const underscoreUsername = cleanUsername.replace(/\./g, '_');

      const baseUser = { 
        uid: firebaseUser.uid, 
        email: firebaseUser.email, 
        username: cleanUsername,
        displayName: firebaseUser.displayName,
        getIdToken: getTokenHelper,
      };
      const cachedRaw = typeof window !== 'undefined' ? localStorage.getItem(`opdc_profile_${firebaseUser.uid}`) : null;
      if (cachedRaw) {
        try {
          const cached = sanitizeUserRoleAndPermissions(JSON.parse(cachedRaw));
          const cachedUser = { ...baseUser, ...cached, getIdToken: getTokenHelper };
          setUser(cachedUser); 
          setProfile(cachedUser);
          setAuthStatus('authenticated');
          setLoading(false);
        } catch { 
          setUser(baseUser); setProfile(baseUser); 
        }
      } else {
        setUser(baseUser); setProfile(baseUser);
      }

      let lastAppliedHash = '';
      const applyResolvedProfile = (rawProfileData: any) => {
        if (!active) return;
        const currentDataHash = JSON.stringify({
          role: rawProfileData?.role,
          name: rawProfileData?.name,
          department: rawProfileData?.department,
          externalEntity: rawProfileData?.externalEntity,
          accountType: rawProfileData?.accountType,
          permissions: rawProfileData?.permissions,
          notifications: rawProfileData?.notifications,
          updatedAt: rawProfileData?.updatedAt,
          _localUpdated: rawProfileData?._localUpdated
        });
        if (lastAppliedHash && lastAppliedHash === currentDataHash) {
          // البيانات متطابقة تماماً - لا داعي لإعادة تصيير المكونات
          return;
        }
        lastAppliedHash = currentDataHash;
        const isExt = Boolean(rawProfileData?.accountType === 'external' || rawProfileData?.isExternalEntity || rawProfileData?.externalEntity || rawProfileData?.externalType);
        const isBranch = rawProfileData?.externalType === 'branch';
        const activeExt = rawProfileData?.externalEntity || '';
        const rawResolved = {
          ...baseUser,
          ...rawProfileData,
          ...(isExt ? {
            accountType: 'external',
            isExternalEntity: true,
            externalEntity: activeExt,
            externalEntities: activeExt ? [activeExt] : (rawProfileData?.externalEntities || []),
            workplace: activeExt || rawProfileData?.workplace || '',
            department: activeExt || rawProfileData?.department || '',
            assignedBranch: isBranch ? (rawProfileData?.assignedBranch || '') : '',
          } : {})
        };
        const sanitized = sanitizeUserRoleAndPermissions(rawResolved);
        const fullUser = {
          ...baseUser,
          ...sanitized,
          ...(isExt && !isBranch ? { assignedBranch: '' } : {}),
          isActive: sanitized.isActive !== false,
          getIdToken: getTokenHelper,
        };
        const safeCache = {
          uid: sanitized.uid || firebaseUser.uid,
          username: sanitized.username || cleanUsername,
          name: sanitized.name || '',
          photoURL: sanitized.photoURL || '',
          department: sanitized.department || '',
          workplace: sanitized.workplace || sanitized.department || '',
          unit: sanitized.unit || '',
          jobTitle: sanitized.jobTitle || '',
          role: sanitized.role || 'employee',
          permissions: sanitized.permissions || {},
          permissionsCustomized: Boolean(sanitized.permissionsCustomized),
          accountType: sanitized.accountType || 'internal',
          externalType: sanitized.externalType || '',
          externalEntity: sanitized.externalEntity || '',
          externalEntities: Array.isArray(sanitized.externalEntities) ? sanitized.externalEntities : (sanitized.externalEntity ? [sanitized.externalEntity] : []),
          isExternalEntity: Boolean(sanitized.isExternalEntity),
          assignedBranch: (isExt && !isBranch) ? '' : (sanitized.assignedBranch || ''),
          assignedReportKey: sanitized.assignedReportKey || 'none',
          reportAccessLevel: sanitized.reportAccessLevel || 'edit',
          isActive: true,
        };
        try {
          localStorage.setItem(`opdc_profile_${firebaseUser.uid}`, JSON.stringify(safeCache));
          localStorage.setItem('opdc_last_user', JSON.stringify(safeCache));
          localStorage.setItem('currentRole', safeCache.role);
          if (sanitized.name) localStorage.setItem('opdc_cached_name', sanitized.name);
          if (sanitized.photoURL) localStorage.setItem('opdc_cached_photo', sanitized.photoURL);
        } catch {}
        setUser(fullUser);
        setProfile(fullUser);
        setAuthStatus('authenticated');
        setLoading(false);
      };

      try {
        const candidateIds = Array.from(new Set([firebaseUser.uid, cleanUsername, underscoreUsername].filter(Boolean)));
        const candidateDocs: Array<{ id: string; data: any }> = [];

        for (const cid of candidateIds) {
          try {
            const s = await getDoc(doc(db, 'users_login', cid));
            if (s.exists()) {
              candidateDocs.push({ id: cid, data: s.data() });
            }
          } catch {}
        }

        let data: any = null;
        if (candidateDocs.length > 0) {
          // ترجيح المستند الأحدث زمناً لضمان انعكاس التعديلات فوراً
          candidateDocs.sort((a, b) => {
            const aTime = a.data?._localUpdated || (a.data?.updatedAt?.seconds ? a.data.updatedAt.seconds * 1000 : (a.data?.updatedAt ? new Date(a.data.updatedAt).getTime() : 0));
            const bTime = b.data?._localUpdated || (b.data?.updatedAt?.seconds ? b.data.updatedAt.seconds * 1000 : (b.data?.updatedAt ? new Date(b.data.updatedAt).getTime() : 0));
            return (bTime || 0) - (aTime || 0);
          });
          data = candidateDocs[0].data;
          if (candidateDocs[0].id !== firebaseUser.uid) {
            try {
              const sanitizedForSync = sanitizeUserRoleAndPermissions(data);
              await setDoc(doc(db, 'users_login', firebaseUser.uid), { 
                ...sanitizedForSync, 
                uid: firebaseUser.uid,
                department: data.department || data.workplace || '',
                workplace: data.workplace || data.department || '',
                externalEntity: data.externalEntity || '',
                externalEntities: data.externalEntities || [],
                externalType: data.externalType || '',
                assignedBranch: data.assignedBranch || '',
                updatedAt: new Date().toISOString() 
              }, { merge: true });
            } catch {}
          }
        }

        // فحص سجل التعديلات المخصصة المركزي system_settings/custom_user_perms لضمان عدم ضياع التحديثات
        try {
          const sysPermsSnap = await getDoc(doc(db, 'system_settings', 'custom_user_perms'));
          if (sysPermsSnap.exists()) {
            const sysData = sysPermsSnap.data();
            const dotUsername = cleanUsername.replace(/_/g, '.');
            const saved = 
              sysData[cleanUsername] || 
              sysData[firebaseUser.uid] || 
              sysData[underscoreUsername] || 
              sysData[dotUsername] ||
              (data?.name ? sysData[String(data.name).trim()] : undefined) ||
              (data?.officialId ? sysData[String(data.officialId).toLowerCase()] : undefined);

            if (saved && typeof saved === 'object') {
              const savedTime = saved._localUpdated || (saved.updatedAt?.seconds ? saved.updatedAt.seconds * 1000 : (saved.updatedAt ? new Date(saved.updatedAt).getTime() : 0));
              const dataTime = data?._localUpdated || (data?.updatedAt?.seconds ? data.updatedAt.seconds * 1000 : (data?.updatedAt ? new Date(data.updatedAt).getTime() : 0));
              const isSavedNewer = savedTime >= dataTime || !data;

              const isExt = Boolean(
                saved.accountType === 'external' || 
                data?.accountType === 'external' ||
                saved.isExternalEntity ||
                data?.isExternalEntity ||
                saved.externalEntity ||
                data?.externalEntity
              );

              const extType = isSavedNewer 
                ? (saved.externalType || data?.externalType || '') 
                : (data?.externalType || saved.externalType || '');
              const isCommOrCustom = extType === 'commission' || extType === 'custom';

              const activeExtEntity = (isSavedNewer && saved.externalEntity) 
                ? saved.externalEntity 
                : (data?.externalEntity || saved?.externalEntity || saved?.workplace || data?.workplace || '');

              const baseObj = isSavedNewer ? { ...(data || {}), ...(saved || {}) } : { ...(saved || {}), ...(data || {}) };

              data = {
                ...baseObj,
                accountType: isExt ? 'external' : (baseObj.accountType || 'internal'),
                externalType: extType,
                isExternalEntity: isExt,
                permissions: (saved.permissions && Object.keys(saved.permissions).length > 0) ? saved.permissions : (data?.permissions || {}),
                notifications: (saved.notifications && Object.keys(saved.notifications).length > 0) ? saved.notifications : (data?.notifications || {}),
                externalEntity: isExt ? activeExtEntity : '',
                externalEntities: isExt ? (Array.isArray(saved?.externalEntities) && saved.externalEntities.length > 0 ? saved.externalEntities : (activeExtEntity ? [activeExtEntity] : [])) : [],
                workplace: (isExt && activeExtEntity) ? activeExtEntity : baseObj.workplace,
                department: (isExt && activeExtEntity) ? activeExtEntity : baseObj.department,
                assignedBranch: (isExt && extType === 'branch') ? (saved.assignedBranch !== undefined ? saved.assignedBranch : (data?.assignedBranch || '')) : '',
                permissionsCustomized: Boolean(data?.permissionsCustomized || saved?.permissionsCustomized || (saved.permissions && Object.keys(saved.permissions).length > 0)),
                preservePermissions: true,
              };

              // مزامنة فورية للمستندين (UID واسم المستخدم) لضمان اتساق البيانات اللحظي
              try {
                const syncDoc = {
                  ...data,
                  uid: firebaseUser.uid,
                  username: cleanUsername,
                  _localUpdated: Date.now(),
                  updatedAt: new Date().toISOString()
                };
                await setDoc(doc(db, 'users_login', firebaseUser.uid), syncDoc, { merge: true });
                if (cleanUsername && cleanUsername !== firebaseUser.uid) {
                  await setDoc(doc(db, 'users_login', cleanUsername), syncDoc, { merge: true }).catch(() => null);
                }
              } catch (_) {}
            }
          }
        } catch (_) {}

        // Fallback 2: Check official STAFF_DATA if not in Firestore yet
        if (!data && cleanUsername) {
          const official = findOfficialStaffMember({ username: cleanUsername, name: firebaseUser.displayName });
          if (official) {
            data = {
              uid: firebaseUser.uid,
              name: official.name,
              username: official.id,
              officialId: official.id,
              department: official.department,
              unit: official.unit || '',
              jobTitle: official.jobTitle,
              position: official.position || '',
              education: official.education || '',
              role: official.role || 'employee',
              permissions: getDefaultPermissionsForStaff(official),
              accountType: 'internal',
              isActive: official.isActive !== false,
              email: firebaseUser.email,
              createdAt: new Date().toISOString()
            };
            try {
              await setDoc(doc(db, 'users_login', firebaseUser.uid), data, { merge: true });
            } catch {}
          }
        }

        // Fallback 3: Standard active profile if user authenticated successfully
        if (!data) {
          data = {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || cleanUsername || 'موظف',
            username: cleanUsername,
            email: firebaseUser.email,
            role: 'employee',
            permissions: {},
            accountType: 'internal',
            isActive: true
          };
          try {
            await setDoc(doc(db, 'users_login', firebaseUser.uid), data, { merge: true });
          } catch {}
        }

        // Grant Ohood explicit staff management permissions unless customized otherwise
        if (!data?.permissionsCustomized && (cleanUsername.includes('ohoud') || cleanUsername.includes('ohood') || data?.name?.includes('عهود'))) {
          data.permissions = {
            ...(data.permissions || {}),
            performance_staff_directory: 'edit',
            fp_staff_table: 'edit',
            staff_table: 'edit',
            staff: 'edit',
            central_staff: 'edit',
            performance_quality: 'edit',
            performance_org_chart: 'edit'
          };
        }

        // If explicitly disabled or transferred, verify before signing out
        if (data?.disabled === true || data?.status === 'inactive' || data?.role === 'disabled') {
          const isOfficial = STAFF_DATA.some(s => (s.id === cleanUsername || s.id === underscoreUsername || s.name === data?.name) && s.isActive !== false);
          if (!isOfficial) {
            localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
            setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized');
            await signOut(auth);
            return;
          }
        }

        applyResolvedProfile(data);

        // توثيق تسجيل الدخول وبدء الجلسة تلقائياً في سجل العمليات
        if (typeof window !== 'undefined') {
          const sessionKey = `opdc_session_logged_${firebaseUser.uid}`;
          if (!sessionStorage.getItem(sessionKey)) {
            sessionStorage.setItem(sessionKey, 'true');
            const uName = data?.name || data?.displayName || firebaseUser.displayName || cleanUsername || 'الموظف';
            logActivity(
              { ...data, uid: firebaseUser.uid, email: firebaseUser.email }, 
              'تسجيل دخول', 
              `قام (${uName}) بتسجيل الدخول إلى النظام وبدء الجلسة`, 
              { type: 'login', sessionStart: true }
            ).catch(() => {});
          }
        }

        // Realtime listener so live permission edits from /users take effect immediately
        const unsubs: Array<() => void> = [];
        const u1 = onSnapshot(
          doc(db, 'users_login', firebaseUser.uid),
          (liveSnap) => {
            if (liveSnap.exists()) {
              applyResolvedProfile(liveSnap.data());
            }
          },
          () => {}
        );
        unsubs.push(u1);

        if (cleanUsername && cleanUsername !== firebaseUser.uid) {
          const u2 = onSnapshot(
            doc(db, 'users_login', cleanUsername),
            (liveSnap) => {
              if (liveSnap.exists()) {
                applyResolvedProfile(liveSnap.data());
              }
            },
            () => {}
          );
          unsubs.push(u2);
        }

        profileListenerUnsub = () => {
          unsubs.forEach(u => u());
        };
      } catch (e: any) {
        if (!active) return;
        console.warn('Auth profile resolution notice:', e?.message);
        const fallbackUser = sanitizeUserRoleAndPermissions({ ...baseUser, isActive: true, accountType: 'internal', role: 'employee' });
        setUser(fallbackUser);
        setProfile(fallbackUser);
        setAuthStatus('authenticated');
        setLoading(false);
      }
    });
    return () => {
      active = false;
      if (profileListenerUnsub) profileListenerUnsub();
      unsub();
    };
  }, []);

  return <AuthContext.Provider value={{ user, profile, firebaseUser: auth.currentUser, loading, authStatus }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
