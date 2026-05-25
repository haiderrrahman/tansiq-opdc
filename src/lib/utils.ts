import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { differenceInDays } from 'date-fns';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const safeArray = (arr: any) => (Array.isArray(arr) ? arr : []);

export const cleanStr = (str: any) => (str != null ? String(str).replace(/\s+/g, ' ').trim() : '');

export const safeStringIncludes = (source: any, query: any) => {
  if (source == null) return false;
  if (query == null || query === '') return true;
  return String(source).toLowerCase().includes(String(query).toLowerCase());
};

export const getSafeTime = (dateStr: any) => {
  if (!dateStr) return 0;
  const t = new Date(dateStr).getTime();
  return isNaN(t) ? 0 : t;
};

export const formatDateSafe = (dateStr: any) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('ar-IQ');
};

export const getTodaySafe = () => {
  try {
    return new Date().toISOString().split('T')[0];
  } catch (e) {
    return '2026-01-01';
  }
};

export const getThisMonthSafe = () => {
  try {
    return new Date().toISOString().slice(0, 7);
  } catch (e) {
    return '2026-01';
  }
};

export const ARABIC_MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

export const getMonthNameSafe = (dateString: string) => {
  if (!dateString) return '-';
  try {
    const [year, month] = dateString.split('-');
    const monthIndex = Number(month) - 1;
    if (monthIndex >= 0 && monthIndex < 12) return `${ARABIC_MONTHS[monthIndex]} ${year}`;
    return '-';
  } catch (e) {
    return '-';
  }
};