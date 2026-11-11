"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { STAFF_DATA, getOfficialStaffUsername, findOfficialExternalAccount } from '@/lib/staffData';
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

    const unsub = onAuthStateChanged(auth, async (rawFirebaseUser) => {
      if (!active) return;
      if (profileListenerUnsub) {
        profileListenerUnsub();
        profileListenerUnsub = null;
      }

      let customOverride: any = null;
      if (typeof window !== 'undefined') {
        try {
          const rawOverride = localStorage.getItem('opdc_custom_auth_override');
          if (rawOverride) customOverride = JSON.parse(rawOverride);
        } catch (_) {}
      }

      let firebaseUser: any = rawFirebaseUser;
      if ((!rawFirebaseUser || rawFirebaseUser.isAnonymous) && customOverride?.username) {
        const overrideUsername = String(customOverride.username).trim().toLowerCase();
        const overrideUid = String(customOverride.uid || customOverride.id || overrideUsername).trim();
        firebaseUser = {
          uid: overrideUid,
          email: customOverride.email || `${overrideUsername}@opdc.local`,
          displayName: customOverride.name || overrideUsername,
          isAnonymous: false,
          getIdToken: (forceRefresh?: boolean) =>
            rawFirebaseUser ? rawFirebaseUser.getIdToken(forceRefresh) : Promise.resolve(''),
        };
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
      const cachedRaw = typeof window !== 'undefined' ? (
        localStorage.getItem(`opdc_profile_${firebaseUser.uid}`) ||
        localStorage.getItem(`opdc_profile_${cleanUsername}`) ||
        localStorage.getItem('opdc_last_user')
      ) : null;
      let hasImmediateCache = false;
      if (cachedRaw) {
        try {
          const cached = sanitizeUserRoleAndPermissions(JSON.parse(cachedRaw));
          const cachedUser = { ...baseUser, ...cached, getIdToken: getTokenHelper };
          setUser(cachedUser); 
          setProfile(cachedUser);
          setAuthStatus('authenticated');
          setLoading(false);
          hasImmediateCache = true;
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
        const activeExt = rawProfileData?.externalEntity || '';
        const isBranch = isExt && (activeExt.startsWith('فرع ') || activeExt === 'هيأة توزيع بغداد' || (rawProfileData?.externalType === 'branch' && !activeExt));
        const effectiveBranch = (isExt && isBranch) ? (activeExt.startsWith('فرع ') || activeExt === 'هيأة توزيع بغداد' ? activeExt : (rawProfileData?.assignedBranch || '')) : '';
        const rawResolved = {
          ...baseUser,
          ...rawProfileData,
          ...(isExt ? {
            accountType: 'external',
            isExternalEntity: true,
            externalType: isBranch ? 'branch' : 'commission',
            externalEntity: activeExt,
            externalEntities: activeExt ? [activeExt] : (rawProfileData?.externalEntities || []),
            workplace: activeExt || rawProfileData?.workplace || '',
            department: activeExt || rawProfileData?.department || '',
            assignedBranch: effectiveBranch,
          } : {})
        };
        const sanitized = sanitizeUserRoleAndPermissions(rawResolved);
        const fullUser = {
          ...baseUser,
          ...sanitized,
          assignedBranch: effectiveBranch,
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
        
        const fetchWithTimeout = async <T,>(p: Promise<T>, ms: number): Promise<T | null> => {
          let timer: any;
          const timeoutPromise = new Promise<null>((res) => { timer = setTimeout(() => res(null), ms); });
          return Promise.race([p, timeoutPromise]).finally(() => clearTimeout(timer));
        };

        // استعلام متوازي وسريع لبيانات المستخدم مع مهلة 2 ثانية لعدم تعطيل النظام عند ضعف الإنترنت
        const [candidateSnaps, sysPermsSnap] = await Promise.all([
          fetchWithTimeout(
            Promise.all(candidateIds.map(cid => getDoc(doc(db, 'users_login', cid)).catch(() => null))),
            2000
          ),
          fetchWithTimeout(
            getDoc(doc(db, 'system_settings', 'custom_user_perms')).catch(() => null),
            2000
          )
        ]);

        const candidateDocs: Array<{ id: string; data: any }> = [];
        if (Array.isArray(candidateSnaps)) {
          candidateSnaps.forEach((s, idx) => {
            if (s && s.exists()) {
              candidateDocs.push({ id: candidateIds[idx], data: s.data() });
            }
          });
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
              setDoc(doc(db, 'users_login', firebaseUser.uid), { 
                ...sanitizedForSync, 
                uid: firebaseUser.uid,
                department: data.department || data.workplace || '',
                workplace: data.workplace || data.department || '',
                externalEntity: data.externalEntity || '',
                externalEntities: data.externalEntities || [],
                externalType: data.externalType || '',
                assignedBranch: data.assignedBranch || '',
                updatedAt: new Date().toISOString() 
              }, { merge: true }).catch(() => null);
            } catch {}
          }
        }

        // فحص سجل التعديلات المخصصة المركزي system_settings/custom_user_perms لضمان عدم ضياع التحديثات
        try {
          if (sysPermsSnap && sysPermsSnap.exists()) {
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
              const dataTime = data?._localUpdated || (data?.updatedAt?.seconds ? data.updatedAt.seconds * 1000 : (data?.updatedAt ? new Date(data.updatedAt).getTime() : 0)) || 0;
              const savedTime = saved?._localUpdated || (saved?.updatedAt?.seconds ? saved.updatedAt.seconds * 1000 : (saved?.updatedAt ? new Date(saved.updatedAt).getTime() : 0)) || 0;

              // إذا كانت بيانات users_login أحدث من سجل system_settings، نعتمد الأحدث لمنع طغيان السجل القديم
              const isDataNewer = dataTime > savedTime;
              const effectiveSource = isDataNewer ? data : saved;
              const secondarySource = isDataNewer ? saved : data;

              const isExt = Boolean(
                effectiveSource.accountType === 'external' || 
                secondarySource?.accountType === 'external' ||
                effectiveSource.isExternalEntity ||
                secondarySource?.isExternalEntity ||
                effectiveSource.externalEntity ||
                secondarySource?.externalEntity
              );

              // الأولوية للجهة الخارجية من المصدر الأحدث زمنياً
              const activeExtEntity = (effectiveSource?.externalEntity && typeof effectiveSource.externalEntity === 'string' && effectiveSource.externalEntity.trim())
                ? effectiveSource.externalEntity.trim()
                : (secondarySource?.externalEntity && typeof secondarySource.externalEntity === 'string' && secondarySource.externalEntity.trim())
                ? secondarySource.externalEntity.trim()
                : (effectiveSource?.workplace || secondarySource?.workplace || effectiveSource?.department || secondarySource?.department || '');

              const isBranchEnt = isExt && (activeExtEntity.startsWith('فرع ') || activeExtEntity === 'هيأة توزيع بغداد');
              const extType = isExt ? (effectiveSource.externalType || secondarySource?.externalType || (isBranchEnt ? 'branch' : 'commission')) : '';

              const baseObj = { ...(secondarySource || {}), ...(effectiveSource || {}) };

              data = {
                ...baseObj,
                accountType: isExt ? 'external' : (baseObj.accountType || 'internal'),
                externalType: extType,
                isExternalEntity: isExt,
                permissions: (effectiveSource.permissions && Object.keys(effectiveSource.permissions).length > 0)
                  ? effectiveSource.permissions
                  : (secondarySource?.permissions || {}),
                notifications: (effectiveSource.notifications && Object.keys(effectiveSource.notifications).length > 0)
                  ? effectiveSource.notifications
                  : (secondarySource?.notifications || {}),
                externalEntity: isExt ? activeExtEntity : '',
                externalEntities: isExt ? (activeExtEntity ? [activeExtEntity] : (Array.isArray(effectiveSource?.externalEntities) && effectiveSource.externalEntities.length > 0 ? effectiveSource.externalEntities : [])) : [],
                workplace: (isExt && activeExtEntity) ? activeExtEntity : (baseObj.workplace || ''),
                department: (isExt && activeExtEntity) ? activeExtEntity : (baseObj.department || ''),
                assignedBranch: isBranchEnt ? activeExtEntity : '',
                assignedReportKey: effectiveSource.assignedReportKey || secondarySource?.assignedReportKey || data?.assignedReportKey || 'none',
                reportAccessLevel: effectiveSource.reportAccessLevel || secondarySource?.reportAccessLevel || data?.reportAccessLevel || 'edit',
                permissionsCustomized: Boolean(data?.permissionsCustomized || saved?.permissionsCustomized || (effectiveSource.permissions && Object.keys(effectiveSource.permissions).length > 0)),
                preservePermissions: true,
                _localUpdated: Math.max(dataTime, savedTime, Date.now()),
                updatedAt: new Date().toISOString()
              };

              // مزامنة فورية فقط إذا كان التحديث ضرورياً
              try {
                const syncDoc = {
                  ...data,
                  uid: firebaseUser.uid,
                  username: cleanUsername,
                  _localUpdated: data._localUpdated,
                  updatedAt: data.updatedAt
                };
                await setDoc(doc(db, 'users_login', firebaseUser.uid), syncDoc, { merge: true });
                if (cleanUsername && cleanUsername !== firebaseUser.uid) {
                  await setDoc(doc(db, 'users_login', cleanUsername), syncDoc, { merge: true }).catch(() => null);
                }
                if (isDataNewer) {
                  await setDoc(doc(db, 'system_settings', 'custom_user_perms'), {
                    [cleanUsername]: data,
                    [firebaseUser.uid]: data,
                  }, { merge: true }).catch(() => null);
                }
              } catch (_) {}
            }
          }
        } catch (_) {}

        // Fallback 2: Check official STAFF_DATA or OFFICIAL_EXTERNAL_ACCOUNTS if not in Firestore yet
        if (!data && cleanUsername) {
          const matchedExt = findOfficialExternalAccount({ username: cleanUsername, uid: firebaseUser.uid, email: firebaseUser.email });
          if (matchedExt) {
            data = {
              ...matchedExt,
              uid: firebaseUser.uid,
              username: matchedExt.username,
              email: firebaseUser.email,
              accountType: 'external',
              isExternalEntity: true,
            };
          } else {
            const official = findOfficialStaffMember({ username: cleanUsername, name: firebaseUser.displayName });
            if (official) {
              const loginUsername = getOfficialStaffUsername(official);
              data = {
                uid: firebaseUser.uid,
                name: official.name,
                username: loginUsername,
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
        }

        // Fallback 3: Standard active profile if user authenticated successfully (preserving cached profile if available)
        if (!data) {
          if (hasImmediateCache && cachedRaw) {
            try {
              data = JSON.parse(cachedRaw);
            } catch {}
          }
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
          }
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

        const u3 = onSnapshot(
          doc(db, 'system_settings', 'custom_user_perms'),
          (liveSnap) => {
            if (liveSnap.exists()) {
              const sys = liveSnap.data() || {};
              const dotUsername = cleanUsername.replace(/_/g, '.');
              const saved = sys[cleanUsername] || sys[firebaseUser.uid] || sys[underscoreUsername] || sys[dotUsername];
              if (saved && typeof saved === 'object') {
                applyResolvedProfile(saved);
              }
            }
          },
          () => {}
        );
        unsubs.push(u3);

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
