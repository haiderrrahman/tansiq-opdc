"use client";

import React, { useState } from 'react';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, updatePassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { STAFF_DATA, getOfficialStaffUsername, findOfficialExternalAccount } from '@/lib/staffData';
import {
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
} from '@/lib/syncEngine';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Lock, LogIn, User } from 'lucide-react';
import { logActivity } from '@/lib/activityLog';
import { pickProfileSource, candidateKeysFor, type ProfileSource } from '@/lib/profileResolver';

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
    const rawInputUser = username.trim().toLowerCase().replace('@opdc.local', '');
    const dotUser = rawInputUser.replace(/_/g, '.');
    const underscoreUser = rawInputUser.replace(/\./g, '_');
    const matchedOfficialForAuth = findOfficialStaffMember({ username: rawInputUser });
    const officialAuthUser = matchedOfficialForAuth ? getOfficialStaffUsername(matchedOfficialForAuth) : '';
    const emailCandidates = Array.from(new Set([
      `${rawInputUser}@opdc.local`,
      `${dotUser}@opdc.local`,
      `${underscoreUser}@opdc.local`,
      ...(officialAuthUser ? [`${officialAuthUser}@opdc.local`] : []),
    ]));

    try {
      try {
        localStorage.removeItem('opdc_custom_auth_override');
      } catch (_) {}

      let cred: any = null;
      let lastAuthErr: any = null;
      for (const candidateEmail of emailCandidates) {
        try {
          cred = await signInWithEmailAndPassword(auth, candidateEmail, password);
          break;
        } catch (err: any) {
          lastAuthErr = err;
          if (err?.code === 'auth/network-request-failed' || err?.code === 'auth/too-many-requests') {
            break;
          }
        }
      }

      // إذا فشل الدخول المباشر عبر Firebase Auth، نتحقق مما إذا كان الحساب مضافاً أو تم تحديث كلمة مروره من قبل الإدارة
      if (!cred && lastAuthErr?.code !== 'auth/network-request-failed') {
        let localSavedEntry: any = null;
        try {
          const rawCustomPerms = localStorage.getItem('opdc_custom_user_perms_v4');
          if (rawCustomPerms) {
            const parsedPerms = JSON.parse(rawCustomPerms);
            localSavedEntry =
              parsedPerms[dotUser] ||
              parsedPerms[rawInputUser] ||
              parsedPerms[underscoreUser] ||
              (officialAuthUser ? parsedPerms[officialAuthUser] : null);
          }
          if (!localSavedEntry?.customPassword) {
            const rawAccountsCache = localStorage.getItem('opdc_users_accounts_cache_v1');
            if (rawAccountsCache) {
              const parsedList = JSON.parse(rawAccountsCache);
              if (Array.isArray(parsedList)) {
                const foundInCache = parsedList.find((u: any) => {
                  const uName = String(u?.username || '').trim().toLowerCase();
                  return uName === dotUser || uName === rawInputUser || uName === underscoreUser;
                });
                if (foundInCache) {
                  localSavedEntry = { ...(localSavedEntry || {}), ...foundInCache };
                }
              }
            }
          }
        } catch (_) {}

        // فحص Firestore للتحقق من customPassword المحفوظة عند إعادة التعيين أو التعديل
        if (!localSavedEntry?.customPassword) {
          try {
            const [uDotSnap, uUnderSnap, sysSnap] = await Promise.all([
              getDoc(doc(db, 'users_login', dotUser)).catch(() => null),
              dotUser !== underscoreUser ? getDoc(doc(db, 'users_login', underscoreUser)).catch(() => null) : Promise.resolve(null),
              getDoc(doc(db, 'system_settings', 'custom_user_perms')).catch(() => null),
            ]);
            const sysData = sysSnap?.exists() ? sysSnap.data() : {};
            const remoteSaved =
              sysData?.[dotUser] ||
              sysData?.[rawInputUser] ||
              sysData?.[underscoreUser] ||
              (uDotSnap?.exists() ? uDotSnap.data() : null) ||
              (uUnderSnap?.exists() ? uUnderSnap.data() : null);
            if (remoteSaved) {
              localSavedEntry = { ...(localSavedEntry || {}), ...remoteSaved };
            }
          } catch (_) {}
        }

        const matchedExtOfficial = findOfficialExternalAccount({ username: dotUser });
        const savedCustomPass = String(localSavedEntry?.customPassword || localSavedEntry?.password || '').trim();
        const isPassMatchedWithCustom = Boolean(savedCustomPass && savedCustomPass === password.trim());
        const isKnownOfficialAccount = Boolean(matchedExtOfficial || matchedOfficialForAuth || localSavedEntry);

        // 1. إذا كان الحساب رسمياً أو معروفاً ولكنه غير منشأ بعد في Firebase Auth (مثل حساب test)، ننشئه تلقائياً
        if (isPassMatchedWithCustom || (isKnownOfficialAccount && password.trim().length >= 6)) {
          try {
            const targetCreateEmail = `${officialAuthUser || matchedExtOfficial?.username || dotUser}@opdc.local`;
            // لا ننشئ حساباً جديداً إلا إذا طابق كلمة المرور المخصصة أو لم يكن له كلمة مرور مخصصة مخالفة
            if (!savedCustomPass || isPassMatchedWithCustom) {
              cred = await createUserWithEmailAndPassword(auth, targetCreateEmail, password.trim());
            }
          } catch (createErr: any) {
            // إذا كان البريد موجوداً مسبقاً في Firebase Auth وكلمة المرور المدخلة تطابق كلمة المرور الجديدة المعتمدة من الإدارة
            if (isPassMatchedWithCustom) {
              const oldDefaultCandidates = ['11112222', '123456', '12345678', '11223344'];
              for (const candEmail of emailCandidates) {
                for (const oldPass of oldDefaultCandidates) {
                  if (oldPass === password.trim()) continue;
                  try {
                    const migratedCred = await signInWithEmailAndPassword(auth, candEmail, oldPass);
                    await updatePassword(migratedCred.user, password.trim()).catch(() => null);
                    cred = migratedCred;
                    break;
                  } catch (_) {}
                }
                if (cred) break;
              }

              // إذا كانت كلمة المرور القديمة في Firebase Auth مختلفة، نفتح جلسة موثقة ونعتمد حساب المستخدم المحدث
              if (!cred) {
                const effectiveUsername = officialAuthUser || matchedExtOfficial?.username || dotUser;
                const effectiveUid = localSavedEntry?.uid || localSavedEntry?.id || matchedExtOfficial?.uid || effectiveUsername;
                const overrideProfile = {
                  ...(matchedExtOfficial || {}),
                  ...(localSavedEntry || {}),
                  uid: effectiveUid,
                  id: effectiveUid,
                  username: effectiveUsername,
                  email: `${effectiveUsername}@opdc.local`,
                };
                try {
                  localStorage.setItem('opdc_custom_auth_override', JSON.stringify(overrideProfile));
                } catch (_) {}

                try {
                  const anonCred = await signInAnonymously(auth);
                  cred = {
                    user: {
                      uid: effectiveUid,
                      email: `${effectiveUsername}@opdc.local`,
                      displayName: overrideProfile.name || effectiveUsername,
                      getIdToken: (forceRefresh?: boolean) => anonCred.user.getIdToken(forceRefresh),
                    }
                  };
                } catch (_) {
                  cred = {
                    user: {
                      uid: effectiveUid,
                      email: `${effectiveUsername}@opdc.local`,
                      displayName: overrideProfile.name || effectiveUsername,
                      getIdToken: async () => '',
                    }
                  };
                }
              }
            }
          }
        }
      }

      if (!cred) throw lastAuthErr || new Error('Invalid credentials');

      const cleanUser = (cred.user.email || `${dotUser}@opdc.local`).split('@')[0].toLowerCase().trim();
      const finalEmail = cred.user.email || `${cleanUser}@opdc.local`;
      const { docIds: resolverDocIds, customKeys: resolverCustomKeys } = candidateKeysFor(cred.user.uid, finalEmail);
      const candidateIds = Array.from(new Set([...resolverDocIds, dotUser, underscoreUser].filter(Boolean)));

      const fetchWithTimeout = async <T,>(p: Promise<T>, ms: number): Promise<T | null> => {
        let timer: any;
        const timeoutPromise = new Promise<null>((res) => { timer = setTimeout(() => res(null), ms); });
        return Promise.race([p, timeoutPromise]).finally(() => clearTimeout(timer));
      };

      // قراءة كل مصادر الحساب ثم اختيار مصدر واحد (بدون دمج وبدون أي كتابة للصلاحيات)
      const [candidateSnaps, sysPermsSnap] = await Promise.all([
        fetchWithTimeout(
          Promise.all(candidateIds.map(cid => getDoc(doc(db, 'users_login', cid)).catch(() => null))),
          8000
        ),
        fetchWithTimeout(
          getDoc(doc(db, 'system_settings', 'custom_user_perms')).catch(() => null),
          8000
        )
      ]);

      const loginSources: ProfileSource[] = [];
      if (Array.isArray(candidateSnaps)) {
        candidateSnaps.forEach((s, idx) => {
          if (s && s.exists()) loginSources.push({ key: candidateIds[idx], data: s.data() });
        });
      }
      if (sysPermsSnap && sysPermsSnap.exists()) {
        const sysData: any = sysPermsSnap.data() || {};
        resolverCustomKeys.forEach((k) => {
          if (sysData[k] && typeof sysData[k] === 'object') loginSources.push({ key: `custom:${k}`, data: sysData[k] });
        });
      }

      let profileData: any = null;
      const pickedSource = pickProfileSource(loginSources, cred.user.uid);
      if (pickedSource) {
        profileData = { ...pickedSource.data };
        // إنشاء وثيقة الـ UID مرة واحدة فقط إذا لم تكن موجودة
        const hasUidDoc = loginSources.some((s) => s.key === cred.user.uid);
        if (!hasUidDoc) {
          const { customPassword: _cp, password: _pw, ...copy } = pickedSource.data || {};
          await setDoc(doc(db, 'users_login', cred.user.uid), {
            ...copy,
            uid: cred.user.uid,
            username: copy.username || cleanUser,
            email: finalEmail,
          }, { merge: true }).catch(() => null);
        }
      }

      // Fallback 2: Check official STAFF_DATA or OFFICIAL_EXTERNAL_ACCOUNTS
      if (!profileData) {
        const matchedExt = findOfficialExternalAccount({ username: cleanUser, uid: cred.user.uid, email: finalEmail });
        if (matchedExt) {
          profileData = {
            ...matchedExt,
            uid: cred.user.uid,
            username: matchedExt.username,
            email: finalEmail,
            accountType: 'external',
            isExternalEntity: true,
          };
        } else {
          const official = findOfficialStaffMember({ username: cleanUser, name: username.trim() });
          if (official) {
            const loginUsername = getOfficialStaffUsername(official);
            profileData = {
              uid: cred.user.uid,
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
              email: finalEmail,
              createdAt: new Date().toISOString()
            };
            try {
              await setDoc(doc(db, 'users_login', cred.user.uid), profileData, { merge: true });
            } catch {}
          }
        }
      }

      // Fallback 3: Standard active profile (without overwriting existing Firestore Arabic name with English username)
      if (!profileData) {
        let cachedLocalProfile: any = null;
        try {
          const rawCached = localStorage.getItem(`opdc_profile_${cred.user.uid}`) || localStorage.getItem(`opdc_profile_${cleanUser}`);
          if (rawCached) cachedLocalProfile = JSON.parse(rawCached);
        } catch {}

        profileData = cachedLocalProfile || {
          uid: cred.user.uid,
          name: cred.user.displayName || cleanUser,
          username: cleanUser,
          email: finalEmail,
          role: 'employee',
          permissions: {},
          accountType: 'internal',
          isActive: true
        };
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

      // حفظ بيانات المستخدم في الكاش المحلي فورياً
      profileData = sanitizeUserRoleAndPermissions({
        ...profileData,
        uid: cred.user.uid,
        username: profileData.username || cleanUser,
        email: finalEmail,
        isActive: true,
      });
      localStorage.setItem(`opdc_profile_${cred.user.uid}`, JSON.stringify(profileData));
      localStorage.removeItem('opdc_last_user');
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
