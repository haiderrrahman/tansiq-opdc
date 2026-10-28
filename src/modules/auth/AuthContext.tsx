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
          setUser(cachedUser); setProfile(cachedUser);
        } catch { 
          setUser(baseUser); setProfile(baseUser); 
        }
      } else {
        setUser(baseUser); setProfile(baseUser);
      }

      const applyResolvedProfile = (rawProfileData: any) => {
        if (!active) return;
        const sanitized = sanitizeUserRoleAndPermissions({
          ...baseUser,
          ...rawProfileData,
        });
        const fullUser = {
          ...baseUser,
          ...sanitized,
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
          isExternalEntity: Boolean(sanitized.isExternalEntity),
          assignedBranch: sanitized.assignedBranch || '',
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
          // Prefer doc with permissionsCustomized === true or most recent updatedAt
          candidateDocs.sort((a, b) => {
            if (Boolean(a.data?.permissionsCustomized) !== Boolean(b.data?.permissionsCustomized)) {
              return a.data?.permissionsCustomized ? -1 : 1;
            }
            const aTime = a.data?.updatedAt?.seconds ? a.data.updatedAt.seconds * 1000 : (a.data?.updatedAt ? new Date(a.data.updatedAt).getTime() : 0);
            const bTime = b.data?.updatedAt?.seconds ? b.data.updatedAt.seconds * 1000 : (b.data?.updatedAt ? new Date(b.data.updatedAt).getTime() : 0);
            return (bTime || 0) - (aTime || 0);
          });
          data = candidateDocs[0].data;
          if (candidateDocs[0].id !== firebaseUser.uid) {
            try {
              const sanitizedForSync = sanitizeUserRoleAndPermissions(data);
              await setDoc(doc(db, 'users_login', firebaseUser.uid), { ...sanitizedForSync, uid: firebaseUser.uid, updatedAt: new Date().toISOString() }, { merge: true });
            } catch {}
          }
        }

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

        // Realtime listener so live permission edits from /users take effect immediately
        profileListenerUnsub = onSnapshot(
          doc(db, 'users_login', firebaseUser.uid),
          (liveSnap) => {
            if (liveSnap.exists()) {
              applyResolvedProfile(liveSnap.data());
            }
          },
          () => {}
        );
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
