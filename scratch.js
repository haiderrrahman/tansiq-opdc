const fs = require('fs');
const file = '/Users/haiderrahman/Work/antigravity/نظام-قسم-التنسيق-والمتابعة-المركزي/src/lib/branchReports.ts';
let content = fs.readFileSync(file, 'utf8');

const reportRegex = /\s*\{\s*key:\s*'weekly_quantities'[\s\S]*?totalFields:[^\n]*\n\s*\},/g;
const match = content.match(reportRegex);
if (match) {
  content = content.replace(reportRegex, '');
  const insertIndex = content.indexOf('export const BRANCH_REPORTS: BranchReportConfig[] = [') + 'export const BRANCH_REPORTS: BranchReportConfig[] = ['.length;
  content = content.slice(0, insertIndex) + '\n' + match[0] + content.slice(insertIndex);
  fs.writeFileSync(file, content);
  console.log('Successfully moved weekly_quantities to the top!');
} else {
  console.log('Could not find weekly_quantities block.');
}
