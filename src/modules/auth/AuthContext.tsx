"use client";

import { usernameFromAuthEmail } from '@/lib/loginCredentials';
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
import { isProgrammerRole } from '@/lib/departments';
import { expandInternalDivisionPermissions } from '@/lib/permissionActions';
import { logActivity } from '@/lib/activityLog';
import { pickProfileSource, candidateKeysFor, type ProfileSource } from '@/lib/profileResolver';
import { readStaffCache, buildQualityStaffRoster } from '@/lib/qualityRoster';
import { isNameMatch } from '@/lib/syncEngine';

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

      // (أُلغي «تجاوز الدخول» المحفوظ في المتصفح: كان يسمح لأي شخص بانتحال أي حساب بتعديل localStorage)
      if (typeof window !== 'undefined') {
        try { localStorage.removeItem('opdc_custom_auth_override'); } catch (_) {}
      }
      const firebaseUser: any = rawFirebaseUser;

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

      const cleanUsername = usernameFromAuthEmail(firebaseUser.email);
      // بريد العرض/المطابقة: بريد اسم المستخدم الأساسي حتى لو دخل بمفتاح دخول بديل
      const profileEmail = firebaseUser.email ? `${cleanUsername}@opdc.local` : firebaseUser.email;
      const underscoreUsername = cleanUsername.replace(/\./g, '_');

      const baseUser = { 
        uid: firebaseUser.uid, 
        email: profileEmail, 
        username: cleanUsername,
        displayName: firebaseUser.displayName,
        getIdToken: getTokenHelper,
      };
      // الكاش الوحيد المسموح: نسخة هذا الحساب نفسه (لا نستخدم بيانات أي مستخدم سابق على نفس المتصفح)
      if (typeof window !== 'undefined') {
        try { localStorage.removeItem('opdc_last_user'); } catch (_) {}
      }
      const cachedRaw = typeof window !== 'undefined'
        ? localStorage.getItem(`opdc_profile_${firebaseUser.uid}`)
        : null;
      if (cachedRaw) {
        try {
          const cached = expandInternalDivisionPermissions(sanitizeUserRoleAndPermissions(JSON.parse(cachedRaw)));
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
      const isAccountSuspendedOrDisabled = (d: any) =>
        Boolean(
          d &&
          !isProgrammerRole(d) &&
          (d.isActive === false ||
            d.accountSuspended === true ||
            d.disabled === true ||
            d.status === 'inactive' ||
            d.role === 'disabled' ||
            d.accountStatus === 'موقوف' ||
            d.accountStatus === 'حساب معطل')
        );

      const applyResolvedProfile = (rawProfileData: any) => {
        if (!active) return;
        if (isAccountSuspendedOrDisabled(rawProfileData)) {
          try {
            localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
            localStorage.removeItem('opdc_custom_auth_override');
            const reason = String(rawProfileData?.suspensionReason || '').trim();
            sessionStorage.setItem('opdc_suspended_reason', reason || '__suspended__');
          } catch {}
          setUser(null);
          setProfile(null);
          setLoading(false);
          setAuthStatus('unauthorized');
          signOut(auth).catch(() => {});
          return;
        }
        const currentDataHash = JSON.stringify({
          role: rawProfileData?.role,
          name: rawProfileData?.name,
          department: rawProfileData?.department,
          workplace: rawProfileData?.workplace,
          externalEntity: rawProfileData?.externalEntity,
          accountType: rawProfileData?.accountType,
          permissions: rawProfileData?.permissions,
          permissionActions: rawProfileData?.permissionActions,
          notifications: rawProfileData?.notifications,
          isActive: rawProfileData?.isActive,
          assignedReportKey: rawProfileData?.assignedReportKey,
          committeeEntities: rawProfileData?.committeeEntities,
        });
        if (lastAppliedHash && lastAppliedHash === currentDataHash) return;
        lastAppliedHash = currentDataHash;

        // نوع الحساب الصريح (داخلي) يغلب أي بقايا لحقول الجهة الخارجية
        const isExt = rawProfileData?.accountType === 'internal'
          ? false
          : Boolean(rawProfileData?.accountType === 'external' || rawProfileData?.isExternalEntity === true || rawProfileData?.externalEntity);
        const activeExt = isExt ? String(rawProfileData?.externalEntity || '').trim() : '';
        const isBranch = isExt && (activeExt.startsWith('فرع ') || activeExt === 'هيأة توزيع بغداد' || (rawProfileData?.externalType === 'branch' && !activeExt));
        const effectiveBranch = (isExt && isBranch) ? (activeExt.startsWith('فرع ') || activeExt === 'هيأة توزيع بغداد' ? activeExt : (rawProfileData?.assignedBranch || '')) : '';
        const rawResolved = {
          ...baseUser,
          ...rawProfileData,
          ...(isExt ? {
            accountType: 'external',
            isExternalEntity: true,
            externalType: isBranch ? 'branch' : (rawProfileData?.externalType || 'commission'),
            externalEntity: activeExt,
            externalEntities: activeExt ? [activeExt] : (rawProfileData?.externalEntities || []),
            workplace: activeExt || rawProfileData?.workplace || '',
            department: activeExt || rawProfileData?.department || '',
            assignedBranch: effectiveBranch,
          } : {
            accountType: 'internal',
            isExternalEntity: false,
            externalEntity: '',
            externalEntities: [],
            externalType: '',
            assignedBranch: '',
          })
        };
        const sanitized = sanitizeUserRoleAndPermissions(rawResolved);
        // مزامنة الاسم الرباعي واللقب من جدول الملاك في وحدة الجودة تلقائياً لحسابات القسم الداخلية
        let syncedRosterName = sanitized.name || '';
        if (!isExt) {
          try {
            const roster = buildQualityStaffRoster(readStaffCache());
            const ids = new Set([firebaseUser.uid, sanitized.officialId, sanitized.username, cleanUsername].map((x) => String(x || '').trim()).filter(Boolean));
            const hit = roster.find((r: any) =>
              [r.id, r.firestoreDocId, r.uid, r.officialId, r.username].some((k) => k && ids.has(String(k).trim())) ||
              (syncedRosterName && isNameMatch(r.name || '', syncedRosterName))
            );
            if (hit?.name && String(hit.name).trim()) {
              syncedRosterName = String(hit.name).trim();
            }
          } catch {}
        }
        const expandedRuntime = expandInternalDivisionPermissions(sanitized);
        const fullUser = {
          ...baseUser,
          ...expandedRuntime,
          name: syncedRosterName || sanitized.name || '',
          displayName: syncedRosterName || sanitized.name || baseUser.displayName,
          uid: firebaseUser.uid,
          assignedBranch: effectiveBranch,
          isActive: sanitized.isActive !== false,
          getIdToken: getTokenHelper,
        };
        const safeCache = {
          uid: firebaseUser.uid,
          username: sanitized.username || cleanUsername,
          name: syncedRosterName || sanitized.name || '',
          photoURL: sanitized.photoURL || '',
          department: sanitized.department || '',
          workplace: sanitized.workplace || sanitized.department || '',
          unit: sanitized.unit || '',
          jobTitle: sanitized.jobTitle || '',
          role: sanitized.role || 'employee',
          permissions: sanitized.permissions || {},
          permissionActions: (sanitized as any).permissionActions || {},
          notifications: sanitized.notifications || {},
          permissionsCustomized: Boolean(sanitized.permissionsCustomized),
          preservePermissions: Boolean((sanitized as any).preservePermissions || sanitized.permissionsCustomized),
          adminUpdatedAt: (rawProfileData as any)?.adminUpdatedAt || (sanitized as any)?.adminUpdatedAt || 0,
          _localUpdated: (rawProfileData as any)?._localUpdated || (sanitized as any)?._localUpdated || 0,
          accountType: sanitized.accountType || 'internal',
          externalType: sanitized.externalType || '',
          externalEntity: sanitized.externalEntity || '',
          externalEntities: Array.isArray(sanitized.externalEntities) ? sanitized.externalEntities : [],
          isExternalEntity: Boolean(sanitized.isExternalEntity),
          assignedBranch: effectiveBranch,
          assignedReportKey: sanitized.assignedReportKey || 'none',
          reportAccessLevel: sanitized.reportAccessLevel || 'edit',
          committeeEntities: Array.isArray((rawProfileData as any)?.committeeEntities) ? (rawProfileData as any).committeeEntities : [],
          isActive: sanitized.isActive !== false && (sanitized as any).accountSuspended !== true,
        };
        try {
          localStorage.setItem(`opdc_profile_${firebaseUser.uid}`, JSON.stringify(safeCache));
          localStorage.setItem('currentRole', safeCache.role);
          if (sanitized.name) localStorage.setItem('opdc_cached_name', sanitized.name);
          if (sanitized.photoURL) localStorage.setItem('opdc_cached_photo', sanitized.photoURL);
        } catch {}
        setUser(fullUser);
        setProfile(fullUser);
        setAuthStatus('authenticated');
        setLoading(false);
      };

      // تجهيز البيانات النهائية من المصدر المختار (بدون دمج وبدون كتابة)
      const finalizeData = (picked: any) => {
        const data: any = { ...picked, uid: firebaseUser.uid };
        // Grant Ohood explicit staff management permissions unless customized otherwise
        if (!data?.permissionsCustomized && (cleanUsername.includes('ohoud') || cleanUsername.includes('ohood'))) {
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
        return data;
      };

      try {
        const { docIds, customKeys } = candidateKeysFor(firebaseUser.uid, firebaseUser.email);

        const fetchWithTimeout = async <T,>(p: Promise<T>, ms: number): Promise<T | null> => {
          let timer: any;
          const timeoutPromise = new Promise<null>((res) => { timer = setTimeout(() => res(null), ms); });
          return Promise.race([p, timeoutPromise]).finally(() => clearTimeout(timer));
        };

        // كل مصادر الحساب في خريطة واحدة؛ تُحدَّث من القراءة الأولى ومن المستمعين الحيّين
        const sourceMap: Record<string, any> = {};
        const sysCustomEntries = (sysData: any) => {
          Object.keys(sourceMap).forEach((k) => { if (k.startsWith('custom:')) delete sourceMap[k]; });
          if (!sysData) return;
          customKeys.forEach((ck) => {
            const entry = sysData[ck];
            if (entry && typeof entry === 'object') sourceMap[`custom:${ck}`] = entry;
          });
        };
        const currentSources = (): ProfileSource[] =>
          Object.entries(sourceMap)
            .filter(([, v]) => v && typeof v === 'object')
            .map(([k, v]) => ({ key: k.startsWith('doc:') ? k.slice(4) : k, data: v }));

        // فشل القراءة (نفاد الحصة/انقطاع) يختلف عن «الحساب غير موجود»: عند الفشل لا يُنشأ أو يُكتب أي شيء على الحساب
        let readFailed = false;
        const loadOnce = async () => {
          const [snaps, sysSnap] = await Promise.all([
            fetchWithTimeout(Promise.all(docIds.map((id) => getDoc(doc(db, 'users_login', id)).catch(() => { readFailed = true; return null; }))), 8000),
            fetchWithTimeout(getDoc(doc(db, 'system_settings', 'custom_user_perms')).catch(() => null), 8000),
          ]);
          if (!Array.isArray(snaps)) readFailed = true;
          if (Array.isArray(snaps)) {
            snaps.forEach((s, i) => { if (s && s.exists()) sourceMap[`doc:${docIds[i]}`] = s.data(); });
          }
          if (sysSnap && (sysSnap as any).exists?.()) sysCustomEntries((sysSnap as any).data());
          return Array.isArray(snaps);
        };

        let loaded = await loadOnce();
        if (!loaded || readFailed) { readFailed = false; loaded = await loadOnce(); } // إعادة محاولة واحدة عند ضعف الشبكة

        let picked = pickProfileSource(currentSources(), firebaseUser.uid);
        let data: any = picked ? finalizeData(picked.data) : null;

        // إنشاء وثيقة الـ UID مرة واحدة فقط إذا لم تكن موجودة (نسخة مطابقة دون تغيير الطوابع)
        if (picked && !sourceMap[`doc:${firebaseUser.uid}`]) {
          const { customPassword: _cp, password: _pw, ...copy } = picked.data || {};
          setDoc(doc(db, 'users_login', firebaseUser.uid), {
            ...copy,
            uid: firebaseUser.uid,
            username: copy.username || cleanUsername,
            email: profileEmail || copy.email || '',
          }, { merge: true }).catch(() => null);
        }

        // احتياط: حساب لا يملك أي سجل في قاعدة البيانات إطلاقاً
        if (!data && loaded && !readFailed && cleanUsername) {
          const matchedExt = findOfficialExternalAccount({ username: cleanUsername, email: profileEmail });
          if (matchedExt) {
            data = {
              ...matchedExt,
              uid: firebaseUser.uid,
              username: matchedExt.username,
              email: profileEmail,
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
                email: profileEmail,
                createdAt: new Date().toISOString()
              };
              // لا كتابة: بيانات الملاك الأولية تُستخدم للجلسة فقط. الكتابة هنا كانت تستبدل اسم المستخدم
              // والشعبة والصلاحيات الحقيقية بقيم قديمة كلما تعذّرت قراءة الحساب لحظة الدخول
            }
          }
          if (data) data = finalizeData(data);
        }

        // تعذّرت القراءة: نُبقي آخر نسخة صحيحة محفوظة لهذا الحساب بدل حساب فارغ أو بيانات بديلة
        if (!data && readFailed && cachedRaw) {
          try { data = JSON.parse(cachedRaw); } catch {}
        }

        if (!data) {
          console.warn(`[AuthContext] لا يوجد أي سجل للحساب ${cleanUsername} (${firebaseUser.uid}) في users_login`);
          data = {
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || cleanUsername || 'موظف',
            username: cleanUsername,
            email: profileEmail,
            role: 'employee',
            permissions: {},
            permissionsCustomized: true,
            accountType: 'internal',
            isActive: true
          };
        }

        // If explicitly disabled, suspended, or transferred, immediately sign out
        if (isAccountSuspendedOrDisabled(data)) {
          try {
            localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
            localStorage.removeItem('opdc_custom_auth_override');
            const reason = String(data?.suspensionReason || '').trim();
            sessionStorage.setItem('opdc_suspended_reason', reason || '__suspended__');
          } catch {}
          setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized');
          await signOut(auth);
          return;
        }

        applyResolvedProfile(data);

        // توثيق تسجيل الدخول وبدء الجلسة تلقائياً في سجل العمليات
        if (typeof window !== 'undefined') {
          const sessionKey = `opdc_session_logged_${firebaseUser.uid}`;
          if (!sessionStorage.getItem(sessionKey)) {
            sessionStorage.setItem(sessionKey, 'true');
            const uName = data?.name || data?.displayName || firebaseUser.displayName || cleanUsername || 'الموظف';
            logActivity(
              { ...data, uid: firebaseUser.uid, email: profileEmail }, 
              'تسجيل دخول', 
              `قام (${uName}) بتسجيل الدخول إلى النظام وبدء الجلسة`, 
              { type: 'login', sessionStart: true }
            ).catch(() => {});
          }
        }

        // مستمعون حيّون: أي تعديل من صفحة /users ينعكس فوراً، مع إعادة الاختيار من كل المصادر (بدون دمج)
        const recompute = () => {
          const p = pickProfileSource(currentSources(), firebaseUser.uid);
          if (p) applyResolvedProfile(finalizeData(p.data));
        };
        const unsubs: Array<() => void> = [];
        docIds.forEach((id) => {
          unsubs.push(onSnapshot(
            doc(db, 'users_login', id),
            (snap) => {
              if (snap.exists()) sourceMap[`doc:${id}`] = snap.data();
              else delete sourceMap[`doc:${id}`];
              recompute();
            },
            () => {}
          ));
        });
        unsubs.push(onSnapshot(
          doc(db, 'system_settings', 'custom_user_perms'),
          (snap) => {
            sysCustomEntries(snap.exists() ? snap.data() : null);
            recompute();
          },
          () => {}
        ));

        const handleRosterSync = () => {
          lastAppliedHash = '';
          recompute();
        };
        if (typeof window !== 'undefined') {
          window.addEventListener('opdc_staff_cache_updated', handleRosterSync);
        }

        profileListenerUnsub = () => {
          unsubs.forEach(u => u());
          if (typeof window !== 'undefined') {
            window.removeEventListener('opdc_staff_cache_updated', handleRosterSync);
          }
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
