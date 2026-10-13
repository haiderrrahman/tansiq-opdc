"use client";

import React from 'react';
import { Zap } from 'lucide-react';
import BranchCategoryReportsDirectory from './BranchCategoryReportsDirectory';

export default function StationsGenerators({ 
  dbUser, 
  DEPARTMENTS, 
  theme = 'dark', 
  permissionKey = 'southern_follow_up', 
  collectionPrefix = 'south' 
}: any) {
  return (
    <BranchCategoryReportsDirectory
      category="stations"
      categoryTitle="محطات التعبئة والكهرباء والمولدات"
      categoryIcon={<Zap className="w-6 h-6" />}
      accentColor="emerald"
      dbUser={dbUser}
      DEPARTMENTS={DEPARTMENTS}
      theme={theme}
      permissionKey={permissionKey}
      collectionPrefix={collectionPrefix}
    />
  );
}
