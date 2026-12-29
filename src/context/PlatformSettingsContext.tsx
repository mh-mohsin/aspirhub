import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { PlatformSettings } from '../types';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  announcementText: '',
  announcementActive: false,
  bkashNumber: '01916287868',
  supportEmail: 'mohsinhossain995@gmail.com',
  supportPhone: '01916287868',
  maintenanceMode: false,
};

interface PlatformSettingsContextValue {
  settings: PlatformSettings;
  loading: boolean;
}

const PlatformSettingsContext = createContext<PlatformSettingsContextValue>({
  settings: DEFAULT_PLATFORM_SETTINGS,
  loading: true,
});

export const usePlatformSettings = () => useContext(PlatformSettingsContext);

export const PlatformSettingsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ref = doc(db, 'platformSettings', 'general');
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<PlatformSettings>;
          setSettings({
            announcementText:
              typeof data.announcementText === 'string'
                ? data.announcementText
                : DEFAULT_PLATFORM_SETTINGS.announcementText,
            announcementActive: Boolean(data.announcementActive),
            bkashNumber:
              typeof data.bkashNumber === 'string' && data.bkashNumber.trim()
                ? data.bkashNumber.trim()
                : DEFAULT_PLATFORM_SETTINGS.bkashNumber,
            supportEmail:
              typeof data.supportEmail === 'string' && data.supportEmail.trim()
                ? data.supportEmail.trim()
                : DEFAULT_PLATFORM_SETTINGS.supportEmail,
            supportPhone:
              typeof data.supportPhone === 'string' && data.supportPhone.trim()
                ? data.supportPhone.trim()
                : DEFAULT_PLATFORM_SETTINGS.supportPhone,
            maintenanceMode: Boolean(data.maintenanceMode),
            updatedAt: data.updatedAt,
          });
        } else {
          setSettings(DEFAULT_PLATFORM_SETTINGS);
        }
        setLoading(false);
      },
      (err) => {
        console.error('Error loading platform settings:', err);
        setSettings(DEFAULT_PLATFORM_SETTINGS);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return (
    <PlatformSettingsContext.Provider value={{ settings, loading }}>
      {children}
    </PlatformSettingsContext.Provider>
  );
};
