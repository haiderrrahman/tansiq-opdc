"use client";

import React, { useState } from 'react';
import { auth, db } from '@/lib/firebase';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { STAFF_DATA } from '@/lib/staffData';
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
    const finalEmail = `${cleanUser}@opdc.local`;
    try {
      const cred = await signInWithEmailAndPassword(auth, finalEmail, password);
      let profileData: any = null;
      const snap = await getDoc(doc(db, 'users_login', cred.user.uid));
      
      if (snap.exists()) {
        profileData = snap.data();
      } else {
        // Fallback 1: lookup by cleanUser docId
        const snapByUsername = await getDoc(doc(db, 'users_login', cleanUser));
        if (snapByUsername.exists()) {
          profileData = snapByUsername.data();
          try {
            await setDoc(doc(db, 'users_login', cred.user.uid), { ...profileData, uid: cred.user.uid, updatedAt: new Date().toISOString() }, { merge: true });
          } catch {}
        }
      }

      // Fallback 2: Check official STAFF_DATA
      if (!profileData) {
        const official = STAFF_DATA.find(s => s.id === cleanUser || s.name === username.trim());
        if (official) {
          profileData = {
            uid: cred.user.uid,
            name: official.name,
            username: official.id,
            department: official.department,
            unit: official.unit || '',
            jobTitle: official.jobTitle,
            position: official.position || '',
            education: official.education || '',
            role: official.role || 'employee',
            permissions: official.permissions || {},
            accountType: 'internal',
            isActive: true,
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
          accountType: 'internal',
          isActive: true
        };
        try {
          await setDoc(doc(db, 'users_login', cred.user.uid), profileData, { merge: true });
        } catch {}
      }

      // Grant Ohood explicit staff management permissions
      if (cleanUser.includes('ohoud') || cleanUser.includes('ohood') || profileData?.name?.includes('عهود')) {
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
        try {
          await setDoc(doc(db, 'users_login', cred.user.uid), { permissions: profileData.permissions }, { merge: true });
        } catch {}
      }

      // Ensure isActive is true for all logging in staff members
      profileData.isActive = true;
      try {
        await setDoc(doc(db, 'users_login', cred.user.uid), { isActive: true }, { merge: true });
      } catch {}

      localStorage.setItem(`opdc_profile_${cred.user.uid}`, JSON.stringify(profileData));
      if (profileData.name) localStorage.setItem('opdc_cached_name', profileData.name);
      if (profileData.photoURL) localStorage.setItem('opdc_cached_photo', profileData.photoURL);
      try { 
        const actorName = profileData.name || profileData.displayName || cred.user.email || 'المستخدم';
        await logActivity({ uid: cred.user.uid, userId: cred.user.uid, email: cred.user.email, ...profileData }, 'تسجيل دخول', `قام ${actorName} بتسجيل الدخول إلى النظام`, { type: 'login', uid: cred.user.uid, userId: cred.user.uid }); 
      } catch {}
      try {
        sessionStorage.setItem('opdc_just_logged_in', 'true');
        sessionStorage.removeItem('opdc_help_banner_dismissed');
        sessionStorage.removeItem('opdc_login_welcome_shown');
      } catch {}
      router.replace('/');
    } catch (err: any) {
      console.error(err);
      setError(err?.code === 'auth/network-request-failed' ? 'تأكد من اتصالك بالإنترنت.' : 'اسم المستخدم أو كلمة المرور غير صحيحة.');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-[#050810] relative overflow-hidden" dir="rtl">
      <div className="absolute inset-0 opacity-[0.05]" style={{ backgroundImage: 'radial-gradient(#94a3b8 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      <div className="w-[90%] max-w-[420px] m-4 rounded-[2.5rem] bg-[#1e293b]/90 backdrop-blur-2xl p-8 shadow-[0_15px_40px_rgb(0,0,0,0.5)] border border-slate-200 dark:border-slate-700 relative z-10 space-y-8">
        <div className="text-center space-y-4">
          <div className="mx-auto h-24 w-24 bg-white/80 dark:bg-[#0a0f1c]/80 rounded-2xl flex items-center justify-center border border-slate-200/50 dark:border-slate-700/50 p-2 shadow-2xl relative overflow-hidden">
            <Image src="/logo.png" alt="OPDC" fill className="object-contain p-2" onError={(e) => { (e.currentTarget as HTMLImageElement).src = '/logo.svg'; }} />
          </div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white tracking-tighter">نظام قسم <br/><span className="bg-gradient-to-l from-cyan-400 to-blue-400 bg-clip-text text-transparent">التنسيق والمتابعة</span> المركزي</h1>
          <p className="text-xs font-bold text-slate-400">الرجاء إدخال بيانات الدخول للمتابعة</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-5">
          <div className="space-y-2"><label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">اسم المستخدم</label><div className="relative"><User className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"/><input required value={username} onChange={(e) => setUsername(e.target.value)} dir="ltr" placeholder="Username" className="flex h-14 w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 pl-4 pr-12 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 text-left font-mono" /></div></div>
          <div className="space-y-2"><label className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">كلمة المرور</label><div className="relative"><Lock className="absolute right-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500"/><input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" placeholder="Password" className="flex h-14 w-full rounded-2xl border border-slate-300/60 dark:border-slate-600/60 bg-white/80 dark:bg-[#0a0f1c]/80 pl-4 pr-12 text-sm font-bold text-slate-800 dark:text-white focus:outline-none focus:border-cyan-500 text-left" /></div></div>
          {error && <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs font-bold text-rose-400 text-center">{error}</div>}
          <button type="submit" disabled={loading} className="w-full h-14 rounded-2xl text-white text-base font-black bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 flex justify-center items-center gap-2 mt-4">{loading ? <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <><LogIn className="w-5 h-5"/> تسجيل الدخول</>}</button>
        </form>
      </div>
    </div>
  );
}
