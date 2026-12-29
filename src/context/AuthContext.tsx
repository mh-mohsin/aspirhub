import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { UserProfile } from '../types';

const ADMIN_EMAILS = ['mohsinhossain995@gmail.com', 'sumaiya.mim4733@gmail.com'];

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  isCreator: boolean;
  isSuspended: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  isAdmin: false,
  isCreator: false,
  isSuspended: false,
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const docRef = doc(db, 'users', firebaseUser.uid);
      const isEmailAdmin = Boolean(firebaseUser.email && ADMIN_EMAILS.includes(firebaseUser.email));
      let creatingProfile = false;
      let promotingAdmin = false;

      unsubscribeProfile = onSnapshot(
        docRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const currentProfile = docSnap.data() as UserProfile;

            const isCurrentAdminRole =
              currentProfile.role === 'admin' || currentProfile.role === 'super_admin';

            if (isEmailAdmin && !isCurrentAdminRole && !promotingAdmin) {
              promotingAdmin = true;
              const updatedProfile: UserProfile = {
                ...currentProfile,
                uid: currentProfile.uid || firebaseUser.uid,
                email: currentProfile.email || firebaseUser.email || '',
                displayName: currentProfile.displayName || firebaseUser.displayName || '',
                role: 'admin',
              };
              setProfile(updatedProfile);
              void setDoc(docRef, updatedProfile, { merge: true }).catch((err) => {
                console.error('Error promoting admin profile:', err);
                promotingAdmin = false;
              });
            } else {
              setProfile(currentProfile);
            }
            setLoading(false);
          } else if (!creatingProfile) {
            creatingProfile = true;
            const role = isEmailAdmin ? 'admin' : 'user';
            const localProfile: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              role,
              displayName: firebaseUser.displayName || '',
              paidTests: [],
              paidBlogs: [],
              bookmarkedBlogs: [],
              bookmarkedTests: [],
              isFullMember: false,
            };
            const initialDocPayload: Partial<UserProfile> = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              role,
              ...(firebaseUser.displayName ? { displayName: firebaseUser.displayName } : {}),
            };
            setProfile(localProfile);
            void setDoc(docRef, initialDocPayload, { merge: true })
              .catch((err) => {
                console.error('Error creating user profile:', err);
                creatingProfile = false;
              })
              .finally(() => {
                setLoading(false);
              });
          }
        },
        (error) => {
          console.error('Error listening to user profile:', error);
          setLoading(false);
        }
      );
    });

    return () => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
      unsubscribeAuth();
    };
  }, []);

  const isAdmin = Boolean(
    profile?.role === 'admin' ||
    profile?.role === 'super_admin' ||
    (user?.email && ADMIN_EMAILS.includes(user.email))
  );

  const isCreator = Boolean(profile?.role === 'creator');
  const isSuspended = Boolean(profile?.isSuspended && !isAdmin);

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAdmin, isCreator, isSuspended }}>
      {children}
    </AuthContext.Provider>
  );
};
