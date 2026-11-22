/** تسجيل السجلات الأساسية المعتمدة مباشرة (لصفحة تقارير الوقود التي تحتاجها فوراً وبشكل متزامن) */
import rawBaselineData from '@/data/branch_reports_baseline.json';
import { registerBaselineData } from '@/lib/branchReportBaseline';

registerBaselineData(rawBaselineData);
export {};
