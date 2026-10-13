"use client";

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import BranchCategoryReportsDirectory from './BranchCategoryReportsDirectory';

export default function AdminSecurity({ 
  dbUser, 
  DEPARTMENTS, 
  theme = 'dark', 
  permissionKey = 'southern_follow_up', 
  collectionPrefix = 'south' 
}: any) {
  return (
    <BranchCategoryReportsDirectory
      category="admin"
      categoryTitle="الإدارة والأمن"
      categoryIcon={<ShieldCheck className="w-6 h-6" />}
      accentColor="cyan"
      dbUser={dbUser}
      DEPARTMENTS={DEPARTMENTS}
      theme={theme}
      permissionKey={permissionKey}
      collectionPrefix={collectionPrefix}
    />
  );
}
