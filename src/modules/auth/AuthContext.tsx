"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { STAFF_DATA } from '@/lib/staffData';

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

      const cleanUsername = (firebaseUser.email || '').split('@')[0].toLowerCase().trim();

      try {
        let data: any = null;
        const snap = await getDoc(doc(db, 'users_login', firebaseUser.uid));
        
        if (snap.exists()) {
          data = snap.data();
        } else if (cleanUsername) {
          // Fallback 1: lookup by username as docId
          const snapByUsername = await getDoc(doc(db, 'users_login', cleanUsername));
          if (snapByUsername.exists()) {
            data = snapByUsername.data();
            // Auto-replicate to firebaseUser.uid doc for future instant reads
            try {
              await setDoc(doc(db, 'users_login', firebaseUser.uid), { ...data, uid: firebaseUser.uid, updatedAt: new Date().toISOString() }, { merge: true });
            } catch {}
          }
        }

        // Fallback 2: Check official STAFF_DATA if not in Firestore yet
        if (!data && cleanUsername) {
          const official = STAFF_DATA.find(s => s.id === cleanUsername || (firebaseUser.displayName && s.name === firebaseUser.displayName));
          if (official) {
            data = {
              uid: firebaseUser.uid,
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
            accountType: 'internal',
            isActive: true
          };
          try {
            await setDoc(doc(db, 'users_login', firebaseUser.uid), data, { merge: true });
          } catch {}
        }

        // Grant Ohood explicit staff management permissions
        if (cleanUsername.includes('ohoud') || cleanUsername.includes('ohood') || data?.name?.includes('عهود')) {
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
        if (data?.disabled === true || data?.status === 'inactive') {
          // If in STAFF_DATA, keep active unless explicitly transferred
          const isOfficial = STAFF_DATA.some(s => s.id === cleanUsername || s.name === data?.name);
          if (!isOfficial) {
            localStorage.removeItem(`opdc_profile_${firebaseUser.uid}`);
            setUser(null); setProfile(null); setLoading(false); setAuthStatus('unauthorized');
            await signOut(auth);
            return;
          }
        }

        const fullUser = { ...baseUser, ...data, isActive: data.isActive !== false, getIdToken: getTokenHelper };
        const safeCache = {
          uid: data.uid || firebaseUser.uid,
          name: data.name || '',
          photoURL: data.photoURL || '',
          department: data.department || '',
          role: data.role || 'employee',
          accountType: data.accountType || 'internal',
          isActive: true
        };
        localStorage.setItem(`opdc_profile_${firebaseUser.uid}`, JSON.stringify(safeCache));
        if (data.name) localStorage.setItem('opdc_cached_name', data.name);
        if (data.photoURL) localStorage.setItem('opdc_cached_photo', data.photoURL);
        setUser(fullUser); 
        setProfile(fullUser); 
        setAuthStatus('authenticated');
        setLoading(false);
      } catch (e: any) {
        if (!active) return;
        // Never force sign-out on temporary network or Firestore permission delays
        console.warn('Auth profile resolution notice:', e?.message);
        const fallbackUser = { ...baseUser, isActive: true, accountType: 'internal', role: 'employee' };
        setUser(fallbackUser);
        setProfile(fallbackUser);
        setAuthStatus('authenticated');
        setLoading(false);
      }
    });
    return () => { active = false; unsub(); };
  }, []);

  return <AuthContext.Provider value={{ user, profile, firebaseUser: auth.currentUser, loading, authStatus }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
