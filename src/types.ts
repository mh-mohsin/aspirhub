export type ContentStatus = 'pending' | 'published' | 'rejected';

export interface Question {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface Test {
  id: string;
  title: string;
  subject?: string;
  description: string;
  timeLimit: number; // in minutes
  negativeMarking: boolean;
  negativeMarkValue?: number; // e.g., 0.25
  isPremium?: boolean;
  price?: number; // in BDT
  isFeatured?: boolean;
  status?: ContentStatus;
  createdAt: number;
  updatedAt?: number;
  questions: Question[];
  createdBy: string;
  authorId?: string;
  authorName?: string;
}

export interface TestResult {
  id: string;
  testId: string;
  testTitle: string;
  studentName: string;
  studentId?: string; // if logged in
  score: number;
  total: number;
  answers: number[]; // indices of selected options
  submittedAt: number;
  certificateNo?: string;
}

export interface Blog {
  id: string;
  title: string;
  content: string;
  contentType?: 'markdown' | 'html';
  category?: string;
  categories?: string[];
  subject: string;
  topic: string;
  isPremium?: boolean;
  price?: number; // in BDT
  isFeatured?: boolean;
  status?: ContentStatus;
  createdAt: number;
  updatedAt?: number;
  authorId: string;
  createdBy?: string;
  authorName?: string;
  views?: number;
  summaryPoints?: string[];
  practiceQuestions?: Question[];
  readingTimeMinutes?: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  role: 'super_admin' | 'admin' | 'creator' | 'user';
  displayName?: string;
  creatorBio?: string;
  commissionRate?: number; // default 80 (80% creator, 20% platform)
  paidTests?: string[];
  paidBlogs?: string[];
  bookmarkedBlogs?: string[];
  bookmarkedTests?: string[];
  isFullMember?: boolean;
  isSuspended?: boolean;
}

export interface PaymentRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  itemType?: 'test' | 'blog';
  itemId?: string;
  itemTitle?: string;
  creatorId?: string;
  testId: string;
  testTitle: string;
  amount: number;
  method: 'bKash' | (string & {});
  senderNumber: string;
  transactionId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface CreatorApplication {
  id: string;
  userId: string;
  userEmail: string;
  fullName: string;
  bio: string;
  expertiseSubjects: string[];
  sampleTopic?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface WithdrawalRequest {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorEmail: string;
  amount: number;
  bkashNumber: string;
  status: 'pending' | 'paid' | 'rejected';
  trxId?: string;
  senderBkash?: string;
  createdAt: number;
}

export interface PublicCreatorProfile {
  uid: string;
  displayName: string;
  bio?: string;
  expertiseSubjects?: string[];
  updatedAt?: number;
}

export interface PlatformSettings {
  announcementText: string;
  announcementActive: boolean;
  bkashNumber: string;
  supportEmail: string;
  supportPhone: string;
  maintenanceMode: boolean;
  updatedAt?: number;
}

export interface BlogComment {
  id: string;
  blogId: string;
  userId: string;
  userName: string;
  userRole?: 'super_admin' | 'admin' | 'creator' | 'user' | (string & {});
  text: string;
  createdAt: number;
}
