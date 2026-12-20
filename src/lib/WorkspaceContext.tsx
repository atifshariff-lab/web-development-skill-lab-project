import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  LOCAL_USER_ID,
  createOrEnsureUserProfile,
  getUserProfile,
} from './dataService';
import type { UserProfile } from '../shared/types';

interface WorkspaceContextValue {
  uid: string;
  profile: UserProfile | null;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  setProfileLocal: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    try {
      const existing = await getUserProfile(LOCAL_USER_ID);
      if (existing) {
        setProfile(existing);
      } else {
        const created = await createOrEnsureUserProfile({
          uid: LOCAL_USER_ID,
          email: '',
          displayName: 'Member',
          skipExistenceCheck: true,
        });
        setProfile(created);
      }
    } catch (err) {
      console.error('Failed to load local workspace profile:', err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  return (
    <WorkspaceContext.Provider
      value={{
        uid: LOCAL_USER_ID,
        profile,
        profileLoading,
        refreshProfile: loadProfile,
        setProfileLocal: setProfile,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
