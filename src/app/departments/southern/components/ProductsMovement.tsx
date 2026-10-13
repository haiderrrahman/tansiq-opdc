"use client";

import React from 'react';
import { Droplet } from 'lucide-react';
import BranchCategoryReportsDirectory from './BranchCategoryReportsDirectory';

export default function ProductsMovement({ 
  dbUser, 
  DEPARTMENTS, 
  theme = 'dark', 
  permissionKey = 'southern_follow_up', 
  collectionPrefix = 'south' 
}: any) {
  return (
    <BranchCategoryReportsDirectory
      category="products"
      categoryTitle="حركة المنتجات"
      categoryIcon={<Droplet className="w-6 h-6" />}
      accentColor="blue"
      dbUser={dbUser}
      DEPARTMENTS={DEPARTMENTS}
      theme={theme}
      permissionKey={permissionKey}
      collectionPrefix={collectionPrefix}
    />
  );
}
