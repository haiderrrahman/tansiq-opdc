"use client";

import React from 'react';
import { Factory } from 'lucide-react';
import BranchCategoryReportsDirectory from './BranchCategoryReportsDirectory';

export default function FactoriesDepts({ 
  dbUser, 
  DEPARTMENTS, 
  theme = 'dark', 
  permissionKey = 'southern_follow_up', 
  collectionPrefix = 'south' 
}: any) {
  return (
    <BranchCategoryReportsDirectory
      category="factories"
      categoryTitle="المعامل ودوائر الدولة"
      categoryIcon={<Factory className="w-6 h-6" />}
      accentColor="amber"
      dbUser={dbUser}
      DEPARTMENTS={DEPARTMENTS}
      theme={theme}
      permissionKey={permissionKey}
      collectionPrefix={collectionPrefix}
    />
  );
}
