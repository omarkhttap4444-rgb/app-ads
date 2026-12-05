import 'server-only';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import {
  fetchMaintenanceCenterById,
  fetchMaintenanceDirectory,
  type MaintenanceAreaItem,
  type MaintenanceQueryClient,
  type MaintenanceSpecialtyItem,
  normalizeEgyptWhatsApp,
  PERK_LABELS_AR,
  type PublicMaintenanceCenter,
} from '@/lib/maintenance-queries';

export type {
  MaintenanceAreaItem,
  MaintenanceSpecialtyItem,
  PublicMaintenanceCenter,
};

export { normalizeEgyptWhatsApp, PERK_LABELS_AR };

const maintenanceClient = supabase as unknown as MaintenanceQueryClient;

export const getCachedMaintenanceDirectory = unstable_cache(
  async () => fetchMaintenanceDirectory(maintenanceClient),
  ['souqphone-maintenance-directory-v1'],
  { revalidate: 180, tags: ['maintenance-directory'] },
);

const getCachedMaintenanceCenterByIdInternal = unstable_cache(
  async (centerId: string) => fetchMaintenanceCenterById(maintenanceClient, centerId),
  ['souqphone-maintenance-center-v1'],
  { revalidate: 180, tags: ['maintenance-directory'] },
);

export const getCachedMaintenanceCenterById = cache(
  async (id: string): Promise<PublicMaintenanceCenter | null> => {
    const normalizedId = id.trim();
    if (!normalizedId) return null;
    return getCachedMaintenanceCenterByIdInternal(normalizedId);
  },
);
