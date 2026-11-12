/**
 * غلاف شفاف لـ firebase/firestore (يُربط عبر next.config.js):
 * نفس الدوال تماماً، لكن عمليات الكتابة تمرّ بمتتبّع الحفظ حتى يعرف النظام
 * متى يكون الحفظ معلّقاً (إنترنت مقطوع/بطيء) أو فشل وما سببه.
 */
export * from '@firebase/firestore';
import * as F from '@firebase/firestore';
import { trackWrite, pathOf } from './saveTracker';

export function setDoc(...args: any[]): Promise<void> {
  return trackWrite('set', pathOf(args[0]), (F.setDoc as any)(...args));
}

export function updateDoc(...args: any[]): Promise<void> {
  return trackWrite('update', pathOf(args[0]), (F.updateDoc as any)(...args));
}

export function addDoc(...args: any[]): Promise<any> {
  return trackWrite('add', pathOf(args[0]), (F.addDoc as any)(...args));
}

export function deleteDoc(...args: any[]): Promise<void> {
  return trackWrite('delete', pathOf(args[0]), (F.deleteDoc as any)(...args));
}

export function writeBatch(...args: any[]): any {
  const batch = (F.writeBatch as any)(...args);
  const commit = batch.commit.bind(batch);
  let firstPath = '';
  for (const m of ['set', 'update', 'delete'] as const) {
    const orig = batch[m].bind(batch);
    batch[m] = (ref: any, ...rest: any[]) => {
      if (!firstPath) firstPath = pathOf(ref);
      orig(ref, ...rest);
      return batch;
    };
  }
  batch.commit = () => trackWrite('batch', firstPath, commit());
  return batch;
}
