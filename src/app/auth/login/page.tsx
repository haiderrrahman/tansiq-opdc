"use client";

import React, { useState } from 'react';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously, updatePassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { usernameFromAuthEmail, loginEmailsFromAccountDoc } from '@/lib/loginCredentials';
import { STAFF_DATA, getOfficialStaffUsername, findOfficialExternalAccount } from '@/lib/staffData';
import {
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
} from '@/lib/syncEngine';
import { isProgrammerRole } from '@/lib/departments';
import { useRouter } from 'next/navigation';
import { Lock, LogIn, User, Eye, EyeOff, AlertCircle } from 'lucide-react';
import DisplaySettings from '@/components/DisplaySettings';
import { logActivity } from '@/lib/activityLog';
import { pickProfileSource, candidateKeysFor, type ProfileSource } from '@/lib/profileResolver';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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

      // اسم مستخدم أو كلمة مرور غيّرها المسؤول: نبحث عن وثيقة الحساب بالاسم المُدخل ونجرب مفاتيح الدخول المسجلة فيها
      if (!cred && lastAuthErr?.code !== 'auth/network-request-failed' && lastAuthErr?.code !== 'auth/too-many-requests') {
        try {
          const accountDocs: any[] = [];
          const ids = Array.from(new Set([rawInputUser, dotUser, underscoreUser]));
          const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'users_login', id)).catch(() => null)));
          snaps.forEach((sn: any) => { if (sn?.exists?.()) accountDocs.push(sn.data()); });
          const qs = await Promise.all(
            Array.from(new Set([rawInputUser, dotUser])).map((u) =>
              getDocs(query(collection(db, 'users_login'), where('username', '==', u))).catch(() => null)
            )
          );
          qs.forEach((q: any) => q?.forEach?.((d: any) => accountDocs.push(d.data())));
          const tried = new Set(emailCandidates.map((e) => e.toLowerCase()));
          const keyEmails: string[] = [];
          accountDocs.forEach((d) => loginEmailsFromAccountDoc(d).forEach((e) => { if (!tried.has(e) && !keyEmails.includes(e)) keyEmails.push(e); }));
          for (const em of keyEmails.slice(0, 8)) {
            try {
              cred = await signInWithEmailAndPassword(auth, em, password);
              break;
            } catch (err: any) {
              if (err?.code === 'auth/network-request-failed' || err?.code === 'auth/too-many-requests') { lastAuthErr = err; break; }
            }
          }
        } catch (_) { /* نكمل بالمسار القديم */ }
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

        if (localSavedEntry?.isActive === false || localSavedEntry?.accountSuspended === true || localSavedEntry?.role === 'disabled') {
          const disabledErr: any = new Error('Account suspended');
          disabledErr.code = 'auth/user-disabled';
          throw disabledErr;
        }

        // حساب له مفتاح دخول أنشأه المسؤول: لا يُنشأ له حساب دخول جديد بكلمة مرور غير مطابقة
        const hasManagedLogin = Boolean(
          localSavedEntry?.authEmail || (Array.isArray(localSavedEntry?.authEmails) && localSavedEntry.authEmails.length > 0)
        );

        // 1. إذا كان الحساب رسمياً أو معروفاً ولكنه غير منشأ بعد في Firebase Auth (مثل حساب test)، ننشئه تلقائياً
        if (!hasManagedLogin && (isPassMatchedWithCustom || (isKnownOfficialAccount && password.trim().length >= 6))) {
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

      const cleanUser = usernameFromAuthEmail(cred.user.email || `${dotUser}@opdc.local`);
      // بريد اسم المستخدم الأساسي (حتى لو كان الدخول بمفتاح دخول بديل أنشأه المسؤول)
      const finalEmail = `${cleanUser}@opdc.local`;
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

      // منع دخول الحساب الموقوف أو المعطل فوراً
      if (
        !isProgrammerRole(profileData) &&
        (profileData?.isActive === false ||
          profileData?.accountSuspended === true ||
          profileData?.disabled === true ||
          profileData?.role === 'disabled' ||
          profileData?.accountStatus === 'موقوف' ||
          profileData?.accountStatus === 'حساب معطل')
      ) {
        try {
          localStorage.removeItem(`opdc_profile_${cred.user.uid}`);
          localStorage.removeItem('opdc_custom_auth_override');
        } catch {}
        await signOut(auth).catch(() => null);
        const suspendedErr: any = new Error('Account suspended');
        suspendedErr.code = 'auth/user-disabled';
        throw suspendedErr;
      }

      // حفظ بيانات المستخدم في الكاش المحلي فورياً
      profileData = sanitizeUserRoleAndPermissions({
        ...profileData,
        uid: cred.user.uid,
        username: profileData.username || cleanUser,
        email: finalEmail,
        isActive: profileData?.isActive !== false && profileData?.accountSuspended !== true,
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
      const isDisabled = err?.code === 'auth/user-disabled' || String(err?.message || '').includes('user-disabled') || String(err?.message || '').includes('Account suspended');
      setError(
        isDisabled
          ? 'هذا الحساب موقوف حالياً من قبل إدارة النظام. يرجى مراجعة مدير النظام.'
          : err?.code === 'auth/network-request-failed'
            ? 'تأكد من اتصالك بالإنترنت.'
            : 'اسم المستخدم أو كلمة المرور غير صحيحة.'
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row-reverse bg-[var(--bg-app)]" dir="rtl">
      {/* لوحة الهوية (تظهر بجانب النموذج في الشاشات الواسعة وفوقه في الهاتف) */}
      <div className="relative lg:w-[44%] bg-gradient-to-bl from-petrol-800 via-petrol-900 to-[#052118] text-white px-6 py-8 sm:py-10 lg:p-14 flex flex-col justify-center overflow-hidden">
        <div className="absolute -left-24 -bottom-24 w-80 h-80 rounded-full border-[28px] border-gold-400/15" aria-hidden />
        <div className="absolute left-10 top-10 w-24 h-24 rounded-full border-[10px] border-gold-400/10" aria-hidden />
        <div className="relative flex lg:flex-col items-center lg:items-start gap-4 lg:gap-8">
          <div className="h-16 w-16 sm:h-20 sm:w-20 lg:h-28 lg:w-28 shrink-0 rounded-2xl bg-white p-2 shadow-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="شعار شركة توزيع المنتجات النفطية" className="w-full h-full object-contain" />
          </div>
          <div>
            <p className="text-sm sm:text-base font-bold text-gold-200">وزارة النفط — شركة توزيع المنتجات النفطية</p>
            <h1 className="mt-1 text-2xl sm:text-3xl lg:text-4xl font-black leading-snug">
              قسم التنسيق والمتابعة المركزي
            </h1>
            <div className="hidden lg:block mt-6 h-1 w-20 rounded-full bg-gold-400" />
            <p className="hidden lg:block mt-6 text-lg text-petrol-100 leading-8 max-w-sm">
              منظومة متابعة الشعب والوحدات والمواقف والمراسلات في مكان واحد.
            </p>
          </div>
        </div>
      </div>

      {/* نموذج الدخول */}
      <main className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">تسجيل الدخول</h2>
            <DisplaySettings />
          </div>

          <form onSubmit={handleLogin} className="space-y-6" noValidate>
            <div className="space-y-2">
              <label htmlFor="login-username" className="block text-base font-bold text-slate-800 dark:text-slate-100">اسم المستخدم</label>
              <div className="relative">
                <User className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 pointer-events-none" aria-hidden />
                <input
                  id="login-username"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  dir="ltr"
                  placeholder="username"
                  className="h-14 w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pl-4 pr-12 text-lg font-bold text-slate-900 dark:text-white focus:border-petrol-600 dark:focus:border-petrol-400 focus:outline-none text-left"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="login-password" className="block text-base font-bold text-slate-800 dark:text-slate-100">كلمة المرور</label>
              <div className="relative">
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500 pointer-events-none" aria-hidden />
                <input
                  id="login-password"
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  dir="ltr"
                  placeholder="••••••••"
                  className="h-14 w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 pl-14 pr-12 text-lg font-bold text-slate-900 dark:text-white focus:border-petrol-600 dark:focus:border-petrol-400 focus:outline-none text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 p-4 text-base font-bold text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-14 rounded-xl text-white text-lg font-black bg-petrol-700 hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-60 flex justify-center items-center gap-2 shadow-md"
            >
              {loading
                ? <><span className="w-6 h-6 border-[3px] border-white border-t-transparent rounded-full animate-spin" aria-hidden /> جارٍ الدخول...</>
                : <><LogIn className="w-6 h-6" aria-hidden /> دخول</>}
            </button>
          </form>

          <p className="mt-8 text-base text-slate-700 dark:text-slate-300 leading-7">
            إذا نسيت كلمة المرور تواصل مع مدير النظام لإعادة تعيينها.
          </p>
        </div>
      </main>
    </div>
  );
}
