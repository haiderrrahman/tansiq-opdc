const branches = [
  { n: 'البصرة', g: 18 }, { n: 'ميسان', g: 10 }, { n: 'ذي قار', g: 15 }, { n: 'واسط', g: 16 },
  { n: 'الانبار', g: 26 }, { n: 'صلاح الدين', g: 20 }, { n: 'نينوى', g: 36 },
  { n: 'ديالى', g: 22 }, { n: 'كركوك', g: 21 },
  { n: 'بابل', g: 17 }, { n: 'الديوانية', g: 9 }, { n: 'كربلاء المقدسة', g: 7 }, { n: 'النجف الاشرف', g: 11 }, { n: 'المثنى', g: 7 },
  { n: 'بغداد', g: 63 }
];

function findSubsetSum(target) {
  for (let i = 0; i < (1 << branches.length); i++) {
    let sum = 0;
    let names = [];
    for (let j = 0; j < branches.length; j++) {
      if ((i & (1 << j)) > 0) {
        sum += branches[j].g;
        names.push(branches[j].n);
      }
    }
    if (sum === target) {
      console.log(`Subset for ${target}:`, names);
      // don't stop, show a few
    }
  }
}
findSubsetSum(173);
