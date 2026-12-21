"use client";

import { buildQualityStaffRoster, readStaffCache } from "@/lib/qualityRoster";
import { adminStamp, legacyStamp } from "@/lib/profileResolver";
import { findRosterMatchStrict, isExternalAccountStrict } from "@/lib/divisionStandardPermissions";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut as signOutAuth, getAuth as getClientAuth } from "firebase/auth";
import { primaryEmailFor, newAliasEmailFor } from "@/lib/loginCredentials";
import { initializeApp as initClientApp, getApps as getClientApps } from "firebase/app";
import {
  normalizeDepartmentName,
  isExternalEntityUser,
  isCoordinationDepartment,
  getExactCoordinationDivision,
  isProgrammerRole,
} from "@/lib/departments";
import { STAFF_DATA, getOfficialStaffUsername, findOfficialExternalAccount } from "@/lib/staffData";
import { generateUniqueEnglishUsername, isValidEnglishUsername } from "@/lib/usernameGenerator";
import {
  DEPT_DEFAULT_PERMISSIONS,
  findDivisionMapping,
  findOfficialStaffMember,
  getDefaultPermissionsForStaff,
  sanitizeUserRoleAndPermissions,
  isNameMatch,
  normalizeArabic,
  cleanPersonName,
} from "@/lib/syncEngine";
import { normalizeActions } from "@/lib/permissionActions";

export const USERS_ACCOUNTS_CACHE_KEY = 'opdc_users_accounts_cache_v1';

export const CUSTOM_PERMS_STORE_KEY = 'opdc_custom_user_perms_v4';
export let memoryCustomPermsRegistry: Record<string, { permissions: any; notifications: any; permissionsCustomized: boolean; role?: string; updatedAt?: any }> = {};

export function getPersistentUserPerms(): Record<string, { permissions: any; notifications: any; permissionsCustomized: boolean; role?: string; updatedAt?: any }> {
  let localData: Record<string, any> = {};
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(CUSTOM_PERMS_STORE_KEY);
      if (raw) localData = JSON.parse(raw);
    } catch (_) { }
  }
  return { ...localData, ...memoryCustomPermsRegistry };
}

export function persistUserPerms(key: string, data: any) {
  if (!key) return;
  const cleanKey = String(key).trim().toLowerCase();
  memoryCustomPermsRegistry[cleanKey] = data;
  if (typeof window === 'undefined') return;
  try {
    const current = getPersistentUserPerms();
    current[cleanKey] = data;
    localStorage.setItem(CUSTOM_PERMS_STORE_KEY, JSON.stringify(current));
  } catch (_) { }
}

export function persistUserPermsBatch(entries: Array<[string, any]>) {
  if (!entries.length) return;
  entries.forEach(([k, data]) => {
    if (!k) return;
    memoryCustomPermsRegistry[String(k).trim().toLowerCase()] = data;
  });
  if (typeof window === 'undefined') return;
  try {
    const current = getPersistentUserPerms();
    entries.forEach(([k, data]) => {
      if (!k) return;
      current[String(k).trim().toLowerCase()] = data;
    });
    localStorage.setItem(CUSTOM_PERMS_STORE_KEY, JSON.stringify(current));
  } catch (_) { }
}

export function removePersistentUserPerms(key: string) {
  if (!key) return;
  const cleanKey = String(key).trim().toLowerCase();
  delete memoryCustomPermsRegistry[cleanKey];
  if (typeof window === 'undefined') return;
  try {
    const current = getPersistentUserPerms();
    delete current[cleanKey];
    localStorage.setItem(CUSTOM_PERMS_STORE_KEY, JSON.stringify(current));
  } catch (_) { }
}

export const DELETED_USERS_STORE_KEY = 'opdc_deleted_users_cache';

export function getLocalDeletedUsersMap(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DELETED_USERS_STORE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

export function markUserDeletedLocally(userId?: string, username?: string, email?: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = getLocalDeletedUsersMap();
    const now = Date.now();
    if (userId) current[String(userId).toLowerCase()] = now;
    if (username) current[String(username).toLowerCase()] = now;
    if (email) current[String(email).toLowerCase()] = now;
    localStorage.setItem(DELETED_USERS_STORE_KEY, JSON.stringify(current));
  } catch (_) { }
}

export function persistUserPermsMulti(keys: (string | undefined | null)[], data: any) {
  const batch: Array<[string, any]> = [];
  keys.forEach((k) => {
    if (!k) return;
    batch.push([k, data]);
    const lower = String(k).trim().toLowerCase();
    batch.push([lower, data]);
    if (lower.includes('.')) batch.push([lower.replace(/\./g, '_'), data]);
    if (lower.includes('_')) batch.push([lower.replace(/_/g, '.'), data]);
    const norm = normalizeArabic(cleanPersonName(k));
    if (norm) batch.push([norm, data]);
  });
  persistUserPermsBatch(batch);
}

export function findSavedCustomPerms(u: any, persistentPerms: Record<string, any>) {
  if (!u) return null;
  const official = findOfficialStaffMember(u);
  const candidates = [
    u.id,
    u.uid,
    u.username,
    u.officialId,
    official?.id,
    u.name,
    u.displayName,
    cleanPersonName(u.name || u.displayName || ''),
    normalizeArabic(cleanPersonName(u.name || u.displayName || '')),
  ];

  let bestMatch: any = null;
  let bestTime = 0;

  for (const c of candidates) {
    if (!c) continue;
    const lower = String(c).trim().toLowerCase();
    const checkKeys = [
      lower,
      lower.includes('.') ? lower.replace(/\./g, '_') : null,
      lower.includes('_') ? lower.replace(/_/g, '.') : null,
      normalizeArabic(cleanPersonName(c)),
    ].filter(Boolean) as string[];

    for (const k of checkKeys) {
      const match = persistentPerms[k];
      if (match && typeof match === 'object') {
        const t = match.adminUpdatedAt || match._localUpdated || (match.updatedAt?.seconds ? match.updatedAt.seconds * 1000 : (match.updatedAt ? new Date(match.updatedAt).getTime() : 0)) || 1;
        if (t > bestTime) {
          bestTime = t;
          bestMatch = match;
        }
      }
    }
  }

  return bestMatch;
}

export const DEFAULT_EXTERNAL_ACCOUNTS: any[] = [];

/** التحقق من أن النص يمثل اسم مستخدم صالح للدخول (إنجليزي بدون عربي وبدون بادئة staff_ وليس معرّف Firebase UID عشوائياً) */
export function isValidLoginUsername(v: any): boolean {
  const s = String(v || '').trim().toLowerCase();
  if (!s || s === '-' || s === 'undefined' || s === 'null') return false;
  if (/[\u0600-\u06FF]/.test(s)) return false;
  if (s.startsWith('staff_') || s.startsWith('ext_name_')) return false;
  if (/^[a-z0-9]{24,36}$/i.test(s) && !s.includes('.') && !s.includes('_') && !s.includes('-')) return false;
  return /^[a-z0-9][a-z0-9._-]{1,50}$/.test(s);
}

export function extractUsernameFromEmail(e: any): string {
  const raw = String(e || '').trim().toLowerCase();
  if (!raw || !raw.includes('@')) return '';
  const local = raw.split('@')[0].replace(/--k[0-9a-z]+$/i, '').trim();
  return isValidLoginUsername(local) ? local : '';
}

export function hasRealAuthIdentity(s: any): boolean {
  if (!s || typeof s !== 'object') return false;
  if (extractUsernameFromEmail(s.authEmail)) return true;
  if (Array.isArray(s.authEmails) && s.authEmails.some((e: any) => Boolean(extractUsernameFromEmail(e)))) return true;
  const uid = String(s.uid || '').trim();
  const id = String(s.id || '').trim();
  return (uid.length >= 20 && !uid.includes(' ')) || (id.length >= 20 && !id.includes(' '));
}

export function resolveBestUsername(...sources: any[]): string {
  // 1) الأولوية القصوى لاسم الدخول الحقيقي القادم من وثيقة Firebase Auth (uid >= 20 أو authEmail)
  //    لمنع استبدال omar.abd بـ omar.abdulhafidh المشتق من STAFF_DATA
  for (const s of sources) {
    if (!hasRealAuthIdentity(s)) continue;
    const fromAuthEmail =
      extractUsernameFromEmail(s.authEmail) ||
      (Array.isArray(s.authEmails) ? s.authEmails.map(extractUsernameFromEmail).find(Boolean) : '');
    if (fromAuthEmail) return fromAuthEmail;
    if (isValidLoginUsername(s.username)) return String(s.username).trim().toLowerCase();
    const fromEmail = extractUsernameFromEmail(s.email);
    if (fromEmail) return fromEmail;
  }
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    if (isValidLoginUsername(s.username)) return String(s.username).trim().toLowerCase();
  }
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    const fromEmail =
      extractUsernameFromEmail(s.email) ||
      extractUsernameFromEmail(s.authEmail) ||
      (Array.isArray(s.authEmails) ? s.authEmails.map(extractUsernameFromEmail).find(Boolean) : '');
    if (fromEmail) return fromEmail;
  }
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    if (isValidLoginUsername(s.id)) return String(s.id).trim().toLowerCase();
    if (isValidLoginUsername(s.officialId)) return getOfficialStaffUsername(s.officialId);
  }
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    const isExt = s.accountType === 'external' || s.isExternalEntity === true || Boolean(s.externalEntity);
    if (isExt) {
      const extMatch = findOfficialExternalAccount(s);
      if (extMatch && isValidLoginUsername(extMatch.username)) return extMatch.username.toLowerCase();
    } else {
      const off = findOfficialStaffMember(s);
      if (off) {
        const u = getOfficialStaffUsername(off);
        if (isValidLoginUsername(u)) return u;
      }
    }
  }
  return '';
}

export function buildMergedUsersList(remoteDocs: any[] = [], extraDeletedMap: Record<string, any> = {}): any[] {
  let cachedUsers: any[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(USERS_ACCOUNTS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cachedUsers = parsed;
      }
    } catch (_) { }
  }

  const localDeleted = getLocalDeletedUsersMap();
  const deletedMap = { ...localDeleted, ...extraDeletedMap };
  const isDeletedUser = (u: any): boolean => {
    if (!u) return false;
    const uid = String(u.uid || u.id || '').toLowerCase().trim();
    const uname = String(u.username || '').toLowerCase().trim();
    const uemail = String(u.email || '').toLowerCase().trim();
    const uoff = String(u.officialId || '').toLowerCase().trim();
    return Boolean(
      (uid && uid !== 'undefined' && deletedMap[uid]) ||
      (uname && uname !== 'undefined' && deletedMap[uname]) ||
      (uemail && uemail !== 'undefined' && deletedMap[uemail]) ||
      (uoff && uoff !== 'undefined' && deletedMap[uoff])
    );
  };

  // دمج كافة المستندات السحابية والمحلية لضمان عدم ضياع أي حساب أضيف حديثاً
  const rawDocsMap = new Map<string, any>();
  cachedUsers.forEach((cu) => {
    if (cu && (cu.id || cu.username || cu.name)) {
      const key = String(cu.username || cu.id || cu.uid || cu.name).toLowerCase().trim();
      rawDocsMap.set(key, cu);
    }
  });
  remoteDocs.forEach((rd) => {
    if (rd && (rd.id || rd.username || rd.name)) {
      const key = String(rd.username || rd.id || rd.uid || rd.name).toLowerCase().trim();
      const existing = rawDocsMap.get(key);
      if (!existing || getDocTimestamp(rd) >= getDocTimestamp(existing)) {
        rawDocsMap.set(key, {
          ...(existing || {}),
          ...rd,
          permissions: rd.permissions !== undefined ? rd.permissions : (existing?.permissions || {}),
          permissionActions: rd.permissionActions !== undefined ? rd.permissionActions : (existing?.permissionActions || {}),
          notifications: rd.notifications !== undefined ? rd.notifications : (existing?.notifications || {}),
        });
      }
    }
  });

  const rawDocs = Array.from(rawDocsMap.values());
  const staffCache = typeof window !== 'undefined' ? (readStaffCache() || []) : [];
  const persistentPerms = getPersistentUserPerms();

  // Deduplicate docs that refer to the same employee (e.g. haider.hadi vs haider_hadi vs Auth UID)
  // prioritizing the record with permissionsCustomized === true or the most recent updatedAt
  const dedupedMap = new Map<string, any>();
  // تعريف كدالة (function) حتى تكون متاحة قبل استخدامها أعلاه عند دمج الوثائق
  function getDocTimestamp(d: any): number {
    if (!d) return 0;
    const aStamp = adminStamp(d);
    if (aStamp > 0) return aStamp;
    if (d._localUpdated && typeof d._localUpdated === 'number') return d._localUpdated;
    if (d?.updatedAt?.seconds) return d.updatedAt.seconds * 1000;
    if (d?.updatedAt) {
      const t = new Date(d.updatedAt).getTime();
      if (!isNaN(t)) return t;
    }
    if (d?.createdAt?.seconds) return d.createdAt.seconds * 1000;
    if (d?.createdAt) {
      const t = new Date(d.createdAt).getTime();
      if (!isNaN(t)) return t;
    }
    return 0;
  }

  rawDocs.forEach((rawDoc) => {
    if (isDeletedUser(rawDoc)) return;
    const savedCustom = findSavedCustomPerms(rawDoc, persistentPerms);
    const rawTimestamp = getDocTimestamp(rawDoc);
    const savedTimestamp = getDocTimestamp(savedCustom);
    const isRawDocNewer = rawTimestamp >= savedTimestamp && rawTimestamp > 0;

    const isActuallyExternal =
      rawDoc.accountType === 'external' ||
      rawDoc.isExternalEntity === true ||
      Boolean(rawDoc.externalEntity) ||
      (Array.isArray(rawDoc.externalEntities) && rawDoc.externalEntities.length > 0) ||
      savedCustom?.accountType === 'external' ||
      savedCustom?.isExternalEntity === true ||
      Boolean(savedCustom?.externalEntity) ||
      (rawDoc.assignedBranch && !isCoordinationDepartment(rawDoc.department));

    const isCustomizedDoc = rawDoc.permissionsCustomized === true || rawDoc.preservePermissions === true;
    const rawHasPerms = rawDoc.permissions && typeof rawDoc.permissions === 'object' && Object.keys(rawDoc.permissions).length > 0;
    const savedIsCustom = Boolean(savedCustom && (savedCustom.permissionsCustomized === true || savedCustom.preservePermissions === true || (savedCustom.permissions && Object.keys(savedCustom.permissions).length > 0)));

    let effectivePerms = rawDoc.permissions || {};
    let effectiveActions = rawDoc.permissionActions || {};
    let effectiveNotifs = rawDoc.notifications || {};
    let isCustom = isCustomizedDoc;

    if (isRawDocNewer && (isCustomizedDoc || rawHasPerms)) {
      effectivePerms = (rawDoc.permissions && typeof rawDoc.permissions === 'object') ? rawDoc.permissions : {};
      effectiveActions = (rawDoc.permissionActions && typeof rawDoc.permissionActions === 'object') ? rawDoc.permissionActions : {};
      effectiveNotifs = (rawDoc.notifications && typeof rawDoc.notifications === 'object') ? rawDoc.notifications : {};
      isCustom = true;
    } else if (savedIsCustom) {
      effectivePerms = (savedCustom.permissions && typeof savedCustom.permissions === 'object') ? savedCustom.permissions : {};
      effectiveActions = (savedCustom.permissionActions && typeof savedCustom.permissionActions === 'object') ? savedCustom.permissionActions : effectiveActions;
      effectiveNotifs = (savedCustom.notifications && typeof savedCustom.notifications === 'object') ? savedCustom.notifications : effectiveNotifs;
      isCustom = true;
    } else if (rawHasPerms || isCustomizedDoc) {
      effectivePerms = (rawDoc.permissions && typeof rawDoc.permissions === 'object') ? rawDoc.permissions : {};
      effectiveActions = (rawDoc.permissionActions && typeof rawDoc.permissionActions === 'object') ? rawDoc.permissionActions : {};
      isCustom = true;
    } else {
      effectivePerms = getDefaultPermissionsForStaff(isActuallyExternal ? rawDoc : { ...(findOfficialStaffMember(rawDoc) || {}), ...rawDoc });
    }

    const official = isActuallyExternal ? undefined : findOfficialStaffMember(rawDoc);
    const sanitizedBase = sanitizeUserRoleAndPermissions(rawDoc, official);
    const effectiveIsActive = isRawDocNewer
      ? (rawDoc.isActive !== undefined ? (rawDoc.isActive !== false && rawDoc.accountSuspended !== true) : (savedCustom?.isActive !== undefined ? savedCustom.isActive !== false : true))
      : (savedCustom?.isActive !== undefined ? (savedCustom.isActive !== false && savedCustom.accountSuspended !== true) : (rawDoc.isActive !== false && rawDoc.accountSuspended !== true));
    const effectiveSuspensionReason = effectiveIsActive
      ? ''
      : String((isRawDocNewer ? (rawDoc.suspensionReason ?? savedCustom?.suspensionReason) : (savedCustom?.suspensionReason ?? rawDoc.suspensionReason)) || '').trim();
    const effectiveAdminStampVal = Math.max(adminStamp(rawDoc), adminStamp(savedCustom));
    const sanitized = {
      ...sanitizedBase,
      isActive: effectiveIsActive,
      accountSuspended: !effectiveIsActive,
      suspensionReason: effectiveSuspensionReason,
      permissions: effectivePerms,
      permissionActions: effectiveActions,
      notifications: effectiveNotifs,
      permissionsCustomized: isCustom,
      preservePermissions: isCustom,
      ...(effectiveAdminStampVal > 0 ? { adminUpdatedAt: effectiveAdminStampVal } : {}),
    };

    // LOCK_DYNAMIC_EXTERNAL_MERGE: الحفاظ على أي جهة خارجية يحددها المستخدم ديناميكياً مع ترجيح الأحدث
    if (isActuallyExternal) {
      sanitized.accountType = 'external';
      sanitized.isExternalEntity = true;
      const dynamicEntity = isRawDocNewer
        ? (rawDoc.externalEntity || (Array.isArray(rawDoc.externalEntities) && rawDoc.externalEntities[0]) || rawDoc.department || rawDoc.workplace || savedCustom?.externalEntity || '')
        : (savedCustom?.externalEntity || (Array.isArray(savedCustom?.externalEntities) && savedCustom?.externalEntities[0]) || rawDoc.externalEntity || (Array.isArray(rawDoc.externalEntities) && rawDoc.externalEntities[0]) || savedCustom?.department || rawDoc.department || rawDoc.workplace || '');

      const isBranchEnt = dynamicEntity.startsWith('فرع ') || dynamicEntity === 'هيأة توزيع بغداد';
      sanitized.externalEntity = dynamicEntity;
      sanitized.externalEntities = dynamicEntity ? [dynamicEntity] : [];
      sanitized.department = dynamicEntity || sanitized.department || 'جهة خارجية';
      sanitized.workplace = dynamicEntity || sanitized.workplace || 'جهة خارجية';
      sanitized.externalType = isBranchEnt ? 'branch' : (isRawDocNewer ? (rawDoc.externalType || 'commission') : (savedCustom?.externalType || 'commission'));
      sanitized.assignedBranch = isBranchEnt ? dynamicEntity : '';
      sanitized.assignedReportKey = isRawDocNewer ? (rawDoc.assignedReportKey || savedCustom?.assignedReportKey || 'none') : (savedCustom?.assignedReportKey || rawDoc.assignedReportKey || 'none');
      sanitized.reportAccessLevel = isRawDocNewer ? (rawDoc.reportAccessLevel || savedCustom?.reportAccessLevel || 'edit') : (savedCustom?.reportAccessLevel || rawDoc.reportAccessLevel || 'edit');
      sanitized.assignedReports = (sanitized.assignedReportKey && sanitized.assignedReportKey !== 'none') ? [sanitized.assignedReportKey] : [];
    }

    const cleanUserKey = String(sanitized.username || (sanitized.email ? sanitized.email.split('@')[0] : '') || sanitized.officialId || sanitized.id || sanitized.uid || '')
      .toLowerCase()
      .trim()
      .replace(/^ext_/, '')
      .replace(/[^a-z0-9_.]/g, '');

    const normName = normalizeArabic(cleanPersonName(sanitized.name || sanitized.displayName || ''));

    const canonicalKey =
      official?.id ||
      (isActuallyExternal
        ? (cleanUserKey ? `ext_${cleanUserKey}` : (normName ? `ext_name_${normName}` : `ext_${sanitized.id || sanitized.uid}`))
        : (normName || cleanUserKey.replace(/\./g, '_')));

    if (!canonicalKey) {
      dedupedMap.set(String(sanitized.id || Math.random()), sanitized);
      return;
    }

    let existingKey = canonicalKey;
    if (!dedupedMap.has(canonicalKey)) {
      for (const [k, v] of Array.from(dedupedMap.entries())) {
        const vClean = String(v.username || (v.email ? v.email.split('@')[0] : '') || v.officialId || v.id || v.uid || '')
          .toLowerCase()
          .trim()
          .replace(/^ext_/, '')
          .replace(/[^a-z0-9_.]/g, '');
        const vNormName = normalizeArabic(cleanPersonName(v.name || v.displayName || ''));
        if (
          (cleanUserKey && vClean && cleanUserKey === vClean) ||
          (normName && vNormName && normName === vNormName) ||
          (sanitized.email && v.email && sanitized.email.toLowerCase() === v.email.toLowerCase()) ||
          (sanitized.uid && v.uid && sanitized.uid === v.uid)
        ) {
          existingKey = k;
          break;
        }
      }
    }

    const existing = dedupedMap.get(existingKey);
    if (!existing) {
      dedupedMap.set(canonicalKey, sanitized);
    } else {
      const existingIsCustom = existing.permissionsCustomized === true || Object.keys(existing.permissions || {}).length > 0;
      const sanitizedIsCustom = sanitized.permissionsCustomized === true || Object.keys(sanitized.permissions || {}).length > 0;
      const existingCount = Object.keys(existing.permissions || {}).length;
      const sanitizedCount = Object.keys(sanitized.permissions || {}).length;

      const existingUid = existing.uid || (existing.id && existing.id.length > 20 ? existing.id : '');
      const sanitizedUid = sanitized.uid || (sanitized.id && sanitized.id.length > 20 ? sanitized.id : '');
      const combinedUid = sanitizedUid || existingUid || '';

      const sanitizedAdminStamp = adminStamp(sanitized);
      const existingAdminStamp = adminStamp(existing);
      const isSanitizedNewer = sanitizedAdminStamp !== existingAdminStamp
        ? sanitizedAdminStamp > existingAdminStamp
        : getDocTimestamp(sanitized) >= getDocTimestamp(existing);

      const collectMergedIds = (a: any, b: any) => Array.from(new Set([
        ...(Array.isArray(a?._mergedDocIds) ? a._mergedDocIds : []),
        ...(Array.isArray(b?._mergedDocIds) ? b._mergedDocIds : []),
        a?.id, a?.uid, b?.id, b?.uid,
      ].map((x) => String(x || '').trim()).filter(Boolean)));

      const collectMergedUsernames = (a: any, b: any) => Array.from(new Set([
        ...(Array.isArray(a?._mergedUsernames) ? a._mergedUsernames : []),
        ...(Array.isArray(b?._mergedUsernames) ? b._mergedUsernames : []),
        a?.username, b?.username,
        extractUsernameFromEmail(a?.email), extractUsernameFromEmail(b?.email),
        extractUsernameFromEmail(a?.authEmail), extractUsernameFromEmail(b?.authEmail),
      ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)));

      const keepLoginIdentity = (primary: any, fallback: any) => {
        const bestUser = resolveBestUsername(primary, fallback);
        const bestEmail = (hasRealAuthIdentity(fallback) && !hasRealAuthIdentity(primary) ? fallback?.email : null) || primary?.email || fallback?.email || (bestUser ? `${bestUser}@opdc.local` : '');
        const bestAuthEmail = (hasRealAuthIdentity(fallback) && !hasRealAuthIdentity(primary) ? fallback?.authEmail : null) || primary?.authEmail || fallback?.authEmail;
        const bestOffId = primary?.officialId || fallback?.officialId;
        return {
          ...(bestUser ? { username: bestUser } : {}),
          ...(bestEmail ? { email: bestEmail } : {}),
          ...(bestAuthEmail ? { authEmail: bestAuthEmail } : {}),
          ...(bestOffId ? { officialId: bestOffId } : {}),
          _mergedDocIds: collectMergedIds(primary, fallback),
          _mergedUsernames: collectMergedUsernames(primary, fallback),
        };
      };

      if (sanitizedAdminStamp > 0 || existingAdminStamp > 0) {
        const chosen = isSanitizedNewer ? sanitized : existing;
        const other = isSanitizedNewer ? existing : sanitized;
        dedupedMap.set(canonicalKey, {
          ...chosen,
          ...keepLoginIdentity(chosen, other),
          uid: combinedUid || chosen.uid,
          permissionsCustomized: true,
          preservePermissions: true,
        });
      } else if (sanitizedIsCustom && !existingIsCustom) {
        dedupedMap.set(canonicalKey, {
          ...sanitized,
          ...keepLoginIdentity(sanitized, existing),
          uid: combinedUid || sanitized.uid,
        });
      } else if (existingIsCustom && !sanitizedIsCustom) {
        dedupedMap.set(canonicalKey, {
          ...sanitized,
          ...keepLoginIdentity(existing, sanitized),
          isActive: existing.isActive,
          accountSuspended: existing.accountSuspended,
          uid: combinedUid || existing.uid,
          permissions: existing.permissions,
          permissionActions: existing.permissionActions || sanitized.permissionActions,
          notifications: existing.notifications,
          permissionsCustomized: true,
          preservePermissions: true,
        });
      } else {
        // Both custom or both default: choose the newer record for all profile & department attributes
        const chosen = isSanitizedNewer ? sanitized : existing;
        const other = isSanitizedNewer ? existing : sanitized;
        const bestPerms = isSanitizedNewer ? (sanitized.permissions || existing.permissions) : (existing.permissions || sanitized.permissions);
        const bestNotifs = { ...(existing.notifications || {}), ...(sanitized.notifications || {}) };
        dedupedMap.set(canonicalKey, {
          ...chosen,
          ...keepLoginIdentity(chosen, other),
          uid: combinedUid || chosen.uid,
          permissions: bestPerms,
          notifications: bestNotifs,
          permissionsCustomized: Boolean(existing.permissionsCustomized || sanitized.permissionsCustomized || Object.keys(bestPerms || {}).length > 0),
          preservePermissions: true,
        });
      }
    }
  });

  const baseDocs = Array.from(dedupedMap.values());

  // الحفاظ على أسماء الحسابات المحفوظة كما هي — لا يُستبدل الاسم من جدول الملاك أو القائمة الرسمية إلا إذا كان حقل الاسم فارغاً أو شرطة (-)
  const isMissingDisplayName = (v: any) => {
    const s = String(v || '').trim();
    return !s || s === '-' || s === '—' || s === 'undefined' || s === 'null';
  };
  baseDocs.forEach((u) => {
    if (u.accountType === 'external' || u.isExternalEntity || u.externalEntity) return;
    if (!isMissingDisplayName(u.name)) return;
    if (!isMissingDisplayName(u.displayName)) { u.name = String(u.displayName).trim(); return; }
    if (!isMissingDisplayName(u.fullName)) { u.name = String(u.fullName).trim(); return; }

    const expandId = (val: any) => {
      const s = String(val || '').trim().toLowerCase();
      if (!s) return [];
      const base = s.includes('@') ? s.split('@')[0] : s;
      return Array.from(new Set([base, base.replace(/\./g, '_'), base.replace(/_/g, '.')]));
    };
    const uIds = new Set<string>([
      ...expandId(u.id),
      ...expandId(u.uid),
      ...expandId(u.officialId),
      ...expandId(u.username),
      ...expandId(u.email),
    ]);

    const pool: any[] = [...(Array.isArray(staffCache) ? staffCache : []), ...STAFF_DATA];
    // 1) مطابقة مباشرة بالمعرّف أو اسم المستخدم (مع تبديل النقطة والشرطة السفلية)
    let hit = pool.find((sc: any) => {
      if (!sc || sc.isDeleted === true || isMissingDisplayName(sc.fullName || sc.name)) return false;
      const scIds = [
        ...expandId(sc.id),
        ...expandId(sc.firestoreDocId),
        ...expandId(sc.uid),
        ...expandId(sc.officialId),
        ...expandId(sc.username),
        ...expandId(getOfficialStaffUsername(sc)),
      ];
      return scIds.some((id) => uIds.has(id));
    });

    // 2) مطابقة باسم مستخدم قصير مفرد (مثل bushra أو wisam) ضمن نفس الشعبة/الوحدة
    if (!hit) {
      const shortUser = String(u.username || u.email?.split('@')[0] || u.id || '').trim().toLowerCase();
      const uDept = String(u.department || u.workplace || '').trim();
      if (shortUser && /^[a-z0-9]{3,}$/.test(shortUser)) {
        const candidates = pool.filter((sc: any) => {
          if (!sc || sc.isDeleted === true || isMissingDisplayName(sc.fullName || sc.name)) return false;
          const scId = String(sc.id || sc.username || '').trim().toLowerCase();
          const scOff = String(getOfficialStaffUsername(sc) || '').trim().toLowerCase();
          return scId.startsWith(`${shortUser}_`) || scId.startsWith(`${shortUser}.`) || scOff.startsWith(`${shortUser}.`) || scOff.startsWith(`${shortUser}_`);
        });
        if (candidates.length === 1) {
          hit = candidates[0];
        } else if (candidates.length > 1 && uDept) {
          hit = candidates.find((sc: any) => {
            const d = String(sc.department || sc.workplace || '');
            return d && (d.includes(uDept.slice(0, 12)) || uDept.includes(d.slice(0, 12)));
          }) || candidates[0];
        }
      }
    }

    const canonicalName = String(hit?.fullName || hit?.name || '').trim();
    if (!isMissingDisplayName(canonicalName)) {
      u.name = canonicalName;
    }
  });

  const matchedIds = new Set<string>();
  const matchedNames = new Set<string>();

  baseDocs.forEach((u) => {
    if (u.id) {
      matchedIds.add(String(u.id).toLowerCase());
      matchedIds.add(String(u.id).toLowerCase().replace(/\./g, '_'));
      matchedIds.add(String(u.id).toLowerCase().replace(/_/g, '.'));
    }
    if (u.username) {
      matchedIds.add(String(u.username).toLowerCase());
      matchedIds.add(String(u.username).toLowerCase().replace(/\./g, '_'));
      matchedIds.add(String(u.username).toLowerCase().replace(/_/g, '.'));
    }
    if (u.officialId) {
      matchedIds.add(String(u.officialId).toLowerCase());
      matchedIds.add(String(u.officialId).toLowerCase().replace(/\./g, '_'));
      matchedIds.add(String(u.officialId).toLowerCase().replace(/_/g, '.'));
    }
    if (u.accountType !== 'external' && !u.isExternalEntity && !u.externalEntity) {
      const n = normalizeArabic(cleanPersonName(u.name || u.displayName || ''));
      if (n) matchedNames.add(n);
    }
  });

  // Ensure all STAFF_DATA and StaffTable cached members have accounts represented
  const combinedStaff = [...STAFF_DATA];
  staffCache.forEach((sc: any) => {
    const scName = normalizeArabic(cleanPersonName(sc.fullName || sc.name || ''));
    if (!scName) return;
    const existsInOfficial = combinedStaff.some(
      (s) => s.id === sc.id || s.id === sc.username || normalizeArabic(cleanPersonName(s.name)) === scName
    );
    if (!existsInOfficial) {
      combinedStaff.push({
        id: sc.username || sc.officialId || sc.id || `staff_${scName.replace(/\s+/g, '_')}`,
        name: sc.fullName || sc.name,
        jobTitle: sc.jobTitle || '',
        position: sc.position || '',
        education: sc.education || '',
        department: sc.department || 'الإدارة والحاسبة',
        unit: sc.unit || '',
        role: sc.role || 'employee',
        permissions: sc.permissions || {},
      });
    }
  });

  combinedStaff.forEach((official) => {
    if (isDeletedUser(official)) return;
    const cleanId = String(official.id || '').toLowerCase();
    const cleanUnderscore = cleanId.replace(/\./g, '_');
    const cleanDot = cleanId.replace(/_/g, '.');
    const normName = normalizeArabic(cleanPersonName(official.name || ''));
    const alreadyExists =
      (cleanId && matchedIds.has(cleanId)) ||
      (cleanUnderscore && matchedIds.has(cleanUnderscore)) ||
      (cleanDot && matchedIds.has(cleanDot)) ||
      (normName && matchedNames.has(normName)) ||
      baseDocs.some((u) => u.accountType !== 'external' && !u.isExternalEntity && !u.externalEntity && isNameMatch(u.name || u.displayName || '', official.name));

    if (!alreadyExists) {
      const cachedOverride = staffCache.find(
        (sc: any) =>
          sc.id === official.id ||
          sc.username === official.id ||
          isNameMatch(sc.fullName || sc.name || '', official.name)
      );
      const deptRaw = cachedOverride?.department || official.department;
      const deptMapping = findDivisionMapping(deptRaw);
      const officialDept = deptMapping ? deptMapping.officialDeptName : deptRaw;
      const rawRole = cachedOverride?.role || official.role || 'employee';
      const isProg = isProgrammerRole(official);
      const role = isProg ? 'admin' : (rawRole === 'admin' || rawRole === 'programmer' || rawRole === 'custom' ? (official.role || 'employee') : rawRole);

      // Check if custom permissions exist for this member in persistent store
      const savedForOfficial = findSavedCustomPerms(official, persistentPerms);
      const isOfficialCustom = Boolean(savedForOfficial?.permissions && Object.keys(savedForOfficial.permissions).length > 0);
      const permsObj = isOfficialCustom
        ? savedForOfficial.permissions
        : getDefaultPermissionsForStaff({ ...official, ...(cachedOverride || {}), department: officialDept, role });
      const notifsObj = isOfficialCustom ? (savedForOfficial?.notifications || {}) : {};

      const rawUserCandidate = cachedOverride?.username || official.id || '';
      const displayName = cachedOverride?.fullName || cachedOverride?.name || official.name;
      const safeUsername = isValidEnglishUsername(rawUserCandidate)
        ? String(rawUserCandidate).toLowerCase()
        : generateUniqueEnglishUsername(displayName, matchedIds);
      const sheetObj = cachedOverride?.sheet || {};
      baseDocs.push({
        id: safeUsername,
        uid: safeUsername,
        username: safeUsername,
        officialId: official.id,
        name: displayName,
        email: `${safeUsername}@opdc.local`,
        phone: String(cachedOverride?.phone || cachedOverride?.phoneNumber || sheetObj.phone || sheetObj.mobile || sheetObj['رقم الهاتف'] || '').trim(),
        jobTitle: cachedOverride?.jobTitle || official.jobTitle || sheetObj.jobTitle || '',
        position: cachedOverride?.position || official.position || sheetObj.position || '',
        education: cachedOverride?.education || official.education || sheetObj.education || '',
        department: officialDept,
        workplace: officialDept,
        unit: cachedOverride?.unit || official.unit || '',
        employmentType: cachedOverride?.employmentType || (official as any).employmentType || 'ملاك',
        employmentStatus: cachedOverride?.employmentStatus || (official as any).employmentStatus || 'مستمر',
        employeeNumber: String(cachedOverride?.employeeNumber || sheetObj.employeeNumber || sheetObj['رقم الموظف'] || '').trim(),
        unifiedJobNumber: String(cachedOverride?.unifiedJobNumber || sheetObj.unifiedJobNumber || sheetObj['الرقم الوظيفي الموحد'] || '').trim(),
        fingerprintNumber: String(cachedOverride?.fingerprintNumber || sheetObj.fingerprintNumber || sheetObj['رقم البصمة'] || '').trim(),
        grade: String(cachedOverride?.grade || sheetObj.grade || '').trim(),
        stage: String(cachedOverride?.stage || sheetObj.stage || '').trim(),
        gender: String(cachedOverride?.gender || sheetObj.gender || '').trim(),
        role,
        accountType: 'internal',
        isExternalEntity: false,
        isActive: savedForOfficial?.isActive !== undefined
          ? (savedForOfficial.isActive !== false && savedForOfficial.accountSuspended !== true)
          : cachedOverride?.webAccountActive !== undefined
            ? (cachedOverride.webAccountActive !== false)
            : (cachedOverride?.isActive !== false && official.isActive !== false),
        suspensionReason: String(savedForOfficial?.suspensionReason || cachedOverride?.suspensionReason || '').trim(),
        permissions: permsObj,
        permissionsCustomized: isOfficialCustom,
        preservePermissions: isOfficialCustom,
        notifications: notifsObj,
      });
      if (cleanId) matchedIds.add(cleanId);
      matchedIds.add(safeUsername);
      if (normName) matchedNames.add(normName);
    }
  });

  // ضمان وجود الحسابات الخارجية المعتمدة (مثل حساب test وحسابات الجهات الخارجية المضافة) في قائمة الحسابات دائماً
  DEFAULT_EXTERNAL_ACCOUNTS.forEach((defAcc) => {
    if (isDeletedUser(defAcc)) return;
    const cleanDefUser = defAcc.username.toLowerCase();
    const alreadyExists = baseDocs.some(
      (u) =>
        String(u.id || '').toLowerCase() === cleanDefUser ||
        String(u.uid || '').toLowerCase() === cleanDefUser ||
        String(u.username || '').toLowerCase() === cleanDefUser ||
        u.name === defAcc.name
    );
    if (!alreadyExists) {
      const savedCustom = findSavedCustomPerms(defAcc, persistentPerms);
      const effectiveEntity =
        savedCustom?.externalEntity ||
        (Array.isArray(savedCustom?.externalEntities) && savedCustom?.externalEntities[0]) ||
        savedCustom?.department ||
        savedCustom?.workplace ||
        defAcc.externalEntity;
      const isBranchEnt = effectiveEntity.startsWith('فرع ') || effectiveEntity === 'هيأة توزيع بغداد';
      const effectivePerms =
        savedCustom?.permissions && Object.keys(savedCustom.permissions).length > 0
          ? savedCustom.permissions
          : defAcc.permissions;
      const effectiveNotifs = savedCustom?.notifications || defAcc.notifications || {};

      baseDocs.push({
        ...defAcc,
        ...(savedCustom || {}),
        id: defAcc.id,
        uid: defAcc.uid,
        username: defAcc.username,
        name: savedCustom?.name || defAcc.name,
        accountType: 'external',
        isExternalEntity: true,
        externalEntity: effectiveEntity,
        externalEntities: effectiveEntity ? [effectiveEntity] : [],
        department: effectiveEntity,
        workplace: effectiveEntity,
        externalType: isBranchEnt ? 'branch' : (savedCustom?.externalType || defAcc.externalType || 'commission'),
        assignedBranch: isBranchEnt ? effectiveEntity : '',
        permissions: effectivePerms,
        notifications: effectiveNotifs,
        permissionsCustomized: Boolean(savedCustom?.permissionsCustomized || Object.keys(savedCustom?.permissions || {}).length > 0),
        preservePermissions: true,
      });
    }
  });

  // إضافة أي حسابات مخصصة مسجلة في custom_user_perms (سواء داخلية أو خارجية مثل حساب شهد والحسابات المضافة)
  Object.entries(persistentPerms).forEach(([k, savedCustom]: [string, any]) => {
    if (deletedMap[String(k).toLowerCase()] || isDeletedUser(savedCustom)) return;
    if (savedCustom && typeof savedCustom === 'object' && (savedCustom.name || savedCustom.username)) {
      const uName = String(savedCustom.username || k).toLowerCase().trim().replace(/^ext_/, '');
      const normN = normalizeArabic(cleanPersonName(savedCustom.name || ''));
      const exists = baseDocs.some(
        (u) =>
          (u.username && u.username.toLowerCase().replace(/^ext_/, '') === uName) ||
          (u.id && String(u.id).toLowerCase().replace(/^ext_/, '') === uName) ||
          (u.uid && String(u.uid).toLowerCase().replace(/^ext_/, '') === uName) ||
          (normN && normalizeArabic(cleanPersonName(u.name || '')) === normN)
      );
      if (!exists) {
        const isExt = savedCustom.accountType === 'external' || savedCustom.isExternalEntity === true || Boolean(savedCustom.externalEntity);
        const effectiveEntity =
          savedCustom.externalEntity ||
          (Array.isArray(savedCustom.externalEntities) && savedCustom.externalEntities[0]) ||
          savedCustom.department ||
          savedCustom.workplace ||
          (isExt ? 'جهة خارجية' : 'الإدارة والحاسبة');
        const isBranchEnt = isExt && (effectiveEntity.startsWith('فرع ') || effectiveEntity === 'هيأة توزيع بغداد');
        baseDocs.push({
          id: savedCustom.id || savedCustom.uid || uName,
          uid: savedCustom.uid || savedCustom.id || uName,
          username: savedCustom.username || uName,
          name: savedCustom.name || cleanPersonName(uName) || 'مستخدم مضاف',
          email: savedCustom.email || `${uName}@opdc.local`,
          role: savedCustom.role || 'employee',
          accountType: isExt ? 'external' : (savedCustom.accountType || 'internal'),
          isExternalEntity: isExt,
          externalEntity: isExt ? effectiveEntity : '',
          externalEntities: isExt ? (effectiveEntity ? [effectiveEntity] : []) : [],
          department: effectiveEntity,
          workplace: effectiveEntity,
          unit: savedCustom.unit || '',
          jobTitle: savedCustom.jobTitle || '',
          education: savedCustom.education || '',
          externalType: isExt ? (isBranchEnt ? 'branch' : (savedCustom.externalType || 'commission')) : '',
          assignedBranch: (isExt && isBranchEnt) ? effectiveEntity : '',
          isActive: savedCustom.isActive !== false,
          permissions: savedCustom.permissions || {},
          permissionActions: savedCustom.permissionActions || {},
          notifications: savedCustom.notifications || {},
          assignedReportKey: savedCustom.assignedReportKey || 'none',
          reportAccessLevel: savedCustom.reportAccessLevel || 'edit',
          assignedReports: savedCustom.assignedReports || [],
          permissionsCustomized: true,
          preservePermissions: true,
          adminUpdatedAt: savedCustom.adminUpdatedAt || savedCustom._localUpdated || 0,
          _localUpdated: savedCustom._localUpdated || Date.now(),
          updatedAt: savedCustom.updatedAt || new Date().toISOString(),
        });
      }
    }
  });

  // دمج نهائي: صف واحد لكل اسم مستخدم، ويُعرض نفس المصدر الذي يُطبَّق على الموظف عند دخوله
  // (الأحدث بختم المبرمج adminUpdatedAt، ثم الأحدث زمنياً)
  const accountKeyOf = (u: any): string => {
    const uname = String(u?.username || (u?.email ? String(u.email).split('@')[0] : '') || '')
      .toLowerCase().trim().replace(/^ext_/, '').replace(/\./g, '_');
    if (uname) return `u:${uname}`;
    const uid = String(u?.uid || u?.id || '').trim();
    if (uid) return `id:${uid}`;
    return `n:${normalizeArabic(cleanPersonName(u?.name || ''))}`;
  };
  const rankOf = (u: any) => [
    adminStamp(u),
    legacyStamp(u),
    u?.permissionsCustomized ? 1 : 0,
    Object.keys(u?.permissions || {}).length,
  ];
  const uniqueMap = new Map<string, any>();
  baseDocs.forEach((u) => {
    if (!u) return;
    const key = accountKeyOf(u);
    const prev = uniqueMap.get(key);
    if (!prev) { uniqueMap.set(key, u); return; }
    const a = rankOf(u), b = rankOf(prev);
    const better = a[0] !== b[0]
      ? a[0] > b[0]
      : a[1] !== b[1]
        ? a[1] > b[1]
        : a[2] !== b[2]
          ? a[2] > b[2]
          : a[3] > b[3];
    const mergedIds = Array.from(new Set([
      ...(Array.isArray(u._mergedDocIds) ? u._mergedDocIds : []),
      ...(Array.isArray(prev._mergedDocIds) ? prev._mergedDocIds : []),
      u.id, u.uid, prev.id, prev.uid,
    ].map((x) => String(x || '').trim()).filter(Boolean)));
    const mergedUsernames = Array.from(new Set([
      ...(Array.isArray(u._mergedUsernames) ? u._mergedUsernames : []),
      ...(Array.isArray(prev._mergedUsernames) ? prev._mergedUsernames : []),
      u.username, prev.username,
      extractUsernameFromEmail(u.email), extractUsernameFromEmail(prev.email),
      extractUsernameFromEmail(u.authEmail), extractUsernameFromEmail(prev.authEmail),
    ].map((x) => String(x || '').trim().toLowerCase()).filter(Boolean)));
    if (better) {
      const bestUser = resolveBestUsername(u, prev);
      uniqueMap.set(key, {
        ...u,
        ...(bestUser ? { username: bestUser, email: u.email || prev.email || `${bestUser}@opdc.local` } : {}),
        officialId: u.officialId || prev.officialId,
        uid: u.uid && String(u.uid).length >= 20 ? u.uid : (prev.uid || u.uid),
        _mergedDocIds: mergedIds,
        _mergedUsernames: mergedUsernames,
      });
    } else {
      const bestUser = resolveBestUsername(prev, u);
      const nextUid = (!prev.uid || String(prev.uid).length < 20)
        ? ((u.uid && String(u.uid).length >= 20) ? u.uid : ((u.id && String(u.id).length >= 20) ? u.id : prev.uid))
        : prev.uid;
      uniqueMap.set(key, {
        ...prev,
        ...(bestUser ? { username: bestUser, email: prev.email || u.email || `${bestUser}@opdc.local` } : {}),
        officialId: prev.officialId || u.officialId,
        uid: nextUid,
        _mergedDocIds: mergedIds,
        _mergedUsernames: mergedUsernames,
      });
    }
  });
  const uniqueDocs = Array.from(uniqueMap.values()).map((u) => {
    if (isValidLoginUsername(u.username)) return u;
    const saved = findSavedCustomPerms(u, persistentPerms);
    const recovered = resolveBestUsername(u, saved);
    if (!recovered) return u;
    return {
      ...u,
      username: recovered,
      email: u.email || `${recovered}@opdc.local`,
    };
  });

  const finalDocs = uniqueDocs.filter((u) => !isDeletedUser(u));

  if (typeof window !== 'undefined') {
    const saveCache = () => {
      try {
        localStorage.setItem(USERS_ACCOUNTS_CACHE_KEY, JSON.stringify(finalDocs));
      } catch (_) { }
    };
    const ric = (window as any).requestIdleCallback;
    if (ric) ric(saveCache, { timeout: 1500 });
    else window.setTimeout(saveCache, 60);
  }

  return finalDocs;
}

export function getSecondaryAuth() {
  const secondaryAppName = 'SecondaryAuthAdmin';
  const apps = getClientApps();
  const existing = apps.find(a => a.name === secondaryAppName);
  const secondaryApp = existing || initClientApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBKpnBPnCfZPmxC4bHHVIkwMjAZzrOsEvM",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "logsty.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "logsty",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "logsty.firebasestorage.app",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "316817883279",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:316817883279:web:598eed53666499edb670fa"
  }, secondaryAppName);
  return getClientAuth(secondaryApp);
}

/**
 * ينشئ «مفتاح دخول» حقيقياً في Firebase Auth باسم المستخدم وكلمة المرور الجديدة (من متصفح المسؤول،
 * دون تسجيل خروجه). يعيد بريد الدخول الذي سيُسجَّل في وثيقة الحساب.
 */
export async function createLoginKey(username: string, password: string): Promise<string> {
  const secAuth = getSecondaryAuth();
  const tryCreate = async (email: string) => {
    await createUserWithEmailAndPassword(secAuth, email, password);
    await signOutAuth(secAuth).catch(() => null);
    return email;
  };
  const primary = primaryEmailFor(username);
  try {
    return await tryCreate(primary);
  } catch (e: any) {
    const code = String(e?.code || e?.message || '');
    if (!/email-already-in-use|EMAIL_EXISTS/i.test(code)) throw e;
    // الاسم مستخدم مسبقاً في حساب الدخول: إن كانت كلمة المرور نفسها فهو صالح كما هو
    try {
      await signInWithEmailAndPassword(secAuth, primary, password);
      await signOutAuth(secAuth).catch(() => null);
      return primary;
    } catch (_) { /* كلمة مرور مختلفة: ننشئ مفتاحاً بديلاً */ }
    return await tryCreate(newAliasEmailFor(username));
  }
}

