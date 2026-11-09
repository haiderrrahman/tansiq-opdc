"use client";

import React, { useState } from 'react';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { STAFF_DATA } from '@/lib/staffData';
import {
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
} from '@/lib/syncEngine';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Lock, LogIn, User } from 'lucide-react';
import { logActivity } from '@/lib/activityLog';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return setError('يرجى إدخال اسم المستخدم وكلمة المرور');
    setLoading(true);
    setError('');
    const cleanUser = username.trim().toLowerCase().replace('@opdc.local', '');
    const underscoreUser = cleanUser.replace(/\./g, '_');
    const finalEmail = `${cleanUser}@opdc.local`;
    try {
      const cred = await signInWithEmailAndPassword(auth, finalEmail, password);
      const candidateIds = Array.from(new Set([cred.user.uid, cleanUser, underscoreUser].filter(Boolean)));
      
      const fetchWithTimeout = async <T,>(p: Promise<T>, ms: number): Promise<T | null> => {
        let timer: any;
        const timeoutPromise = new Promise<null>((res) => { timer = setTimeout(() => res(null), ms); });
        return Promise.race([p, timeoutPromise]).finally(() => clearTimeout(timer));
      };

      // استعلام متوازي وسريع لجميع المعرفات والسجل المركزي مع مهلة 2 ثانية لضمان السرعة عند ضعف الإنترنت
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

      let profileData: any = null;
      if (candidateDocs.length > 0) {
        // ترجيح المستند الأحدث زمناً لضمان انعكاس تعديلات الإدارة فوراً
        candidateDocs.sort((a, b) => {
          const aTime = a.data?._localUpdated || (a.data?.updatedAt?.seconds ? a.data.updatedAt.seconds * 1000 : (a.data?.updatedAt ? new Date(a.data.updatedAt).getTime() : 0));
          const bTime = b.data?._localUpdated || (b.data?.updatedAt?.seconds ? b.data.updatedAt.seconds * 1000 : (b.data?.updatedAt ? new Date(b.data.updatedAt).getTime() : 0));
          return (bTime || 0) - (aTime || 0);
        });
        profileData = candidateDocs[0].data;

        // فحص السجل الدائم المركزي system_settings/custom_user_perms لضمان عدم ضياع التحديثات
        try {
          if (sysPermsSnap && sysPermsSnap.exists()) {
            const sysData = sysPermsSnap.data();
            const saved = sysData[cleanUser] || sysData[cred.user.uid] || sysData[underscoreUser];
            if (saved && typeof saved === 'object') {
              const dataTime = profileData?._localUpdated || (profileData?.updatedAt?.seconds ? profileData.updatedAt.seconds * 1000 : (profileData?.updatedAt ? new Date(profileData.updatedAt).getTime() : 0)) || 0;
              const savedTime = saved?._localUpdated || (saved?.updatedAt?.seconds ? saved.updatedAt.seconds * 1000 : (saved?.updatedAt ? new Date(saved.updatedAt).getTime() : 0)) || 0;

              const isDataNewer = dataTime > savedTime;
              const effectiveSource = isDataNewer ? profileData : saved;
              const secondarySource = isDataNewer ? saved : profileData;

              const isExt = Boolean(
                effectiveSource.accountType === 'external' || 
                secondarySource?.accountType === 'external' || 
                effectiveSource.isExternalEntity || 
                secondarySource?.isExternalEntity || 
                effectiveSource.externalEntity || 
                secondarySource?.externalEntity
              );

              const activeExt = (effectiveSource?.externalEntity && typeof effectiveSource.externalEntity === 'string' && effectiveSource.externalEntity.trim())
                ? effectiveSource.externalEntity.trim()
                : (secondarySource?.externalEntity && typeof secondarySource.externalEntity === 'string' && secondarySource.externalEntity.trim())
                ? secondarySource.externalEntity.trim()
                : (effectiveSource?.workplace || secondarySource?.workplace || effectiveSource?.department || secondarySource?.department || '');

              const isBranchEnt = isExt && (activeExt.startsWith('فرع ') || activeExt === 'هيأة توزيع بغداد');
              const extType = isExt ? (effectiveSource.externalType || secondarySource?.externalType || (isBranchEnt ? 'branch' : 'commission')) : '';

              const baseObj = { ...(secondarySource || {}), ...(effectiveSource || {}) };

              profileData = {
                ...baseObj,
                accountType: isExt ? 'external' : (baseObj.accountType || 'internal'),
                isExternalEntity: isExt,
                externalType: extType,
                permissions: (effectiveSource.permissions && Object.keys(effectiveSource.permissions).length > 0)
                  ? effectiveSource.permissions
                  : (secondarySource?.permissions || {}),
                notifications: (effectiveSource.notifications && Object.keys(effectiveSource.notifications).length > 0)
                  ? effectiveSource.notifications
                  : (secondarySource?.notifications || {}),
                externalEntity: isExt ? activeExt : '',
                externalEntities: isExt ? (activeExt ? [activeExt] : (Array.isArray(effectiveSource?.externalEntities) && effectiveSource.externalEntities.length > 0 ? effectiveSource.externalEntities : [])) : [],
                workplace: (isExt && activeExt) ? activeExt : (baseObj.workplace || ''),
                department: (isExt && activeExt) ? activeExt : (baseObj.department || ''),
                assignedBranch: isBranchEnt ? activeExt : '',
                assignedReportKey: effectiveSource.assignedReportKey || secondarySource?.assignedReportKey || profileData?.assignedReportKey || 'none',
                reportAccessLevel: effectiveSource.reportAccessLevel || secondarySource?.reportAccessLevel || profileData?.reportAccessLevel || 'edit',
                permissionsCustomized: Boolean(profileData?.permissionsCustomized || saved?.permissionsCustomized || (effectiveSource.permissions && Object.keys(effectiveSource.permissions).length > 0)),
                _localUpdated: Math.max(dataTime, savedTime, Date.now()),
                updatedAt: new Date().toISOString()
              };

              if (isDataNewer) {
                await setDoc(doc(db, 'system_settings', 'custom_user_perms'), {
                  [cleanUser]: profileData,
                  [cred.user.uid]: profileData,
                }, { merge: true }).catch(() => null);
              }
            }
          }
        } catch (_) {}

        try {
          const sanitizedSync = sanitizeUserRoleAndPermissions(profileData);
          const extType = profileData.externalType || '';
          const isExt = Boolean(profileData.accountType === 'external' || profileData.isExternalEntity || profileData.externalEntity);
          const currentExtEntity = profileData.externalEntity || profileData.workplace || profileData.department || '';
          const freshBranch = (isExt && extType === 'branch') ? (currentExtEntity || profileData.assignedBranch || '') : '';
          const syncDoc = { 
            ...sanitizedSync, 
            uid: cred.user.uid,
            username: cleanUser,
            email: finalEmail,
            accountType: isExt ? 'external' : (profileData.accountType || 'internal'),
            isExternalEntity: isExt,
            externalType: extType,
            workplace: (isExt && currentExtEntity) ? currentExtEntity : (profileData.workplace || profileData.department || ''),
            department: (isExt && currentExtEntity) ? currentExtEntity : (profileData.department || profileData.workplace || ''),
            externalEntity: isExt ? currentExtEntity : '',
            externalEntities: isExt ? (currentExtEntity ? [currentExtEntity] : (profileData.externalEntities || [])) : [],
            assignedBranch: freshBranch,
            _localUpdated: Date.now(),
            updatedAt: new Date().toISOString() 
          };
          await setDoc(doc(db, 'users_login', cred.user.uid), syncDoc, { merge: true });
          if (cleanUser && cleanUser !== cred.user.uid) {
            await setDoc(doc(db, 'users_login', cleanUser), syncDoc, { merge: true }).catch(() => null);
          }
        } catch {}
      }

      // Fallback 2: Check official STAFF_DATA
      if (!profileData) {
        const official = findOfficialStaffMember({ username: cleanUser, name: username.trim() });
        if (official) {
          profileData = {
            uid: cred.user.uid,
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
            email: finalEmail,
            createdAt: new Date().toISOString()
          };
          try {
            await setDoc(doc(db, 'users_login', cred.user.uid), profileData, { merge: true });
          } catch {}
        }
      }

      // Fallback 3: Standard active profile
      if (!profileData) {
        profileData = {
          uid: cred.user.uid,
          name: cleanUser,
          username: cleanUser,
          email: finalEmail,
          role: 'employee',
          permissions: {},
          accountType: 'internal',
          isActive: true
        };
        try {
          await setDoc(doc(db, 'users_login', cred.user.uid), profileData, { merge: true });
        } catch {}
      }

      // Grant Ohood explicit staff management permissions unless customized otherwise
      if (!profileData?.permissionsCustomized && (cleanUser.includes('ohoud') || cleanUser.includes('ohood') || profileData?.name?.includes('عهود'))) {
        profileData.permissions = {
          ...(profileData.permissions || {}),
          performance_staff_directory: 'edit',
          fp_staff_table: 'edit',
          staff_table: 'edit',
          staff: 'edit',
          central_staff: 'edit',
          performance_quality: 'edit',
          performance_org_chart: 'edit'
        };
      }

      // تعيين نوع الحساب الخارجي لحساب test إن لم يكن محدداً مسبقاً
      if (cleanUser === 'test' || profileData?.username === 'test' || profileData?.name === 'موظف اختبار') {
        profileData.accountType = 'external';
        profileData.isExternalEntity = true;
        if (!profileData.externalEntity) {
          profileData.externalEntity = 'هيأة الشؤون القانونية';
          profileData.externalEntities = ['هيأة الشؤون القانونية'];
          profileData.department = 'هيأة الشؤون القانونية';
          profileData.workplace = 'هيأة الشؤون القانونية';
          profileData.externalType = 'commission';
        }
      }

      profileData = sanitizeUserRoleAndPermissions({
        ...profileData,
        uid: cred.user.uid,
        username: profileData.username || cleanUser,
        email: finalEmail,
        isActive: true,
      });
      localStorage.setItem(`opdc_profile_${cred.user.uid}`, JSON.stringify(profileData));
      localStorage.setItem('opdc_last_user', JSON.stringify(profileData));
      localStorage.setItem('currentRole', profileData.role || 'employee');
      if (profileData.name) localStorage.setItem('opdc_cached_name', profileData.name);
      if (profileData.photoURL) localStorage.setItem('opdc_cached_photo', profileData.photoURL);
      try {
        sessionStorage.setItem('opdc_just_logged_in', 'true');
        sessionStorage.removeItem('opdc_help_banner_dismissed');
        sessionStorage.removeItem('opdc_login_welcome_shown');
      } catch {}

      // التحويل الفوري للوحة الرئيسية لتسريع الدخول دون أي انتظار
      router.replace('/');

      // المزامنة وتسجيل النشاط في الخلفية لحماية المستخدم من بطء الإنترنت وعدم تعطيله
      (async () => {
        try {
          await setDoc(doc(db, 'users_login', cred.user.uid), {
            isActive: true,
            role: profileData.role,
            permissions: profileData.permissions,
            workplace: profileData.workplace || profileData.department || '',
            department: profileData.department || profileData.workplace || '',
            externalEntity: profileData.externalEntity || '',
            externalEntities: profileData.externalEntities || [],
            externalType: profileData.externalType || '',
            assignedBranch: profileData.assignedBranch || '',
          }, { merge: true }).catch(() => null);

          const actorName = profileData.name || profileData.displayName || cred.user.email || 'المستخدم';
          await logActivity({ uid: cred.user.uid, userId: cred.user.uid, email: cred.user.email, ...profileData }, 'تسجيل دخول', `قام ${actorName} بتسجيل الدخول إلى النظام`, { type: 'login', uid: cred.user.uid, userId: cred.user.uid }).catch(() => null);
        } catch (_) {}
      })();
    } catch (err: any) {
      console.error(err);
      setError(err?.code === 'auth/network-request-failed' ? 'تأكد من اتصالك بالإنترنت.' : 'اسم المستخدم أو كلمة المرور غير صحيحة.');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#070b14] relative overflow-hidden transition-colors duration-150" dir="rtl">
      <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05]" style={{ backgroundImage: 'radial-gradient(#94a3b8 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      <div className="w-[90%] max-w-[420px] m-4 rounded-[2.5rem] bg-white/95 dark:bg-[#0c1424]/95 backdrop-blur-2xl p-6 sm:p-8 shadow-xl dark:shadow-[0_15px_40px_rgb(0,0,0,0.6)] border border-slate-200/90 dark:border-slate-800/90 relative z-10 space-y-6 sm:space-y-8">
        <div className="text-center space-y-3 sm:space-y-4">
          <div className="mx-auto h-20 w-20 sm:h-24 sm:w-24 bg-slate-50 dark:bg-[#080d1a] rounded-2xl flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 p-2 shadow-md relative overflow-hidden">
            <Image src="/logo.png" alt="OPDC" fill className="object-contain p-2" onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo.svg'; }} />
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">نظام قسم <br/><span className="bg-gradient-to-l from-cyan-500 to-blue-500 bg-clip-text text-transparent">التنسيق والمتابعة</span> المركزي</h1>
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">الرجاء إدخال بيانات الدخول للمتابعة</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4 sm:space-y-5">
          <div className="space-y-1.5"><label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">اسم المستخدم</label><div className="relative"><User className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400"/><input required value={username} onChange={(e) => setUsername(e.target.value)} dir="ltr" placeholder="Username" className="flex h-12 sm:h-14 w-full rounded-2xl border border-slate-300/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#080d1a]/80 pl-4 pr-12 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 text-left font-mono shadow-sm" /></div></div>
          <div className="space-y-1.5"><label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">كلمة المرور</label><div className="relative"><Lock className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400"/><input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" placeholder="Password" className="flex h-12 sm:h-14 w-full rounded-2xl border border-slate-300/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#080d1a]/80 pl-4 pr-12 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 text-left shadow-sm" /></div></div>
          {error && <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs font-bold text-rose-500 dark:text-rose-400 text-center">{error}</div>}
          <button type="submit" disabled={loading} className="w-full h-12 sm:h-14 rounded-2xl text-white text-sm sm:text-base font-black bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 active:scale-[0.99] disabled:opacity-50 flex justify-center items-center gap-2 mt-4 shadow-md transition-all duration-150">{loading ? <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <><LogIn className="w-5 h-5"/> تسجيل الدخول</>}</button>
        </form>
      </div>
    </div>
  );
}
