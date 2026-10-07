"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

const AuthContext = createContext<any>(null);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'offline' | 'unauthorized'>('loading');

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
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

      const baseUser = { 
        uid: firebaseUser.uid, 
        email: firebaseUser.email, 
        displayName: firebaseUser.displayName,
        getIdToken: getTokenHelper,
      };
      const cachedRaw = typeof window !== 'undefined' ? localStorage.getItem(`opdc_profile_${firebaseUser.uid}`) : null;
      if (cachedRaw) {
        try {
          const cached = JSON.parse(cachedRaw);
          const cachedUser = { ...baseUser, ...cached, getIdToken: getTokenHelper };
          setUser(cachedUser); setProfile(cachedUser);
        } catch { 
          setUser(baseUser); setProfile(baseUser); 
        }
      } else {
        setUser(baseUser); setProfile(baseUser);
      }

      try {
        const snap = await getDoc(doc(db, 'users_login', firebaseUser.uid));
        if (!active) return;
        if (!snap.exists()) {
          localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
          setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized');
          await signOut(auth);
          return;
        }
        const data = snap.data();
        if (data?.isActive === false || data?.disabled === true || data?.status === 'inactive') {
          localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
          setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized');
          await signOut(auth);
          return;
        }
        const fullUser = { ...baseUser, ...data, getIdToken: getTokenHelper };
        // ✅ نخزّن الحد الأدنى فقط — الصلاحيات تُجلب دائماً من Firestore
        const safeCache = {
          uid: data.uid || firebaseUser.uid,
          name: data.name || '',
          photoURL: data.photoURL || '',
          department: data.department || '',
        };
        localStorage.setItem(`opdc_profile_${firebaseUser.uid}`, JSON.stringify(safeCache));
        if (data.name) localStorage.setItem('opdc_cached_name', data.name);
        if (data.photoURL) localStorage.setItem('opdc_cached_photo', data.photoURL);
        setUser(fullUser); setProfile(fullUser); 
        setAuthStatus('authenticated');
        setLoading(false);
      } catch (e: any) {
        if (!active) return;
        // Check for permission denied vs offline
        if (e.code === 'permission-denied') {
          setAuthStatus('unauthorized');
          await signOut(auth);
        } else {
          setAuthStatus('offline');
        }
        setLoading(false);
      }
    });
    return () => { active = false; unsub(); };
  }, []);

  return <AuthContext.Provider value={{ user, profile, firebaseUser: auth.currentUser, loading, authStatus }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
