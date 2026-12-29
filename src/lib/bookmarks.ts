import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from '../firebase';

export async function toggleBlogBookmark(
  uid: string,
  blogId: string,
  isBookmarked: boolean
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, {
    bookmarkedBlogs: isBookmarked ? arrayRemove(blogId) : arrayUnion(blogId),
  });
}

export async function toggleTestBookmark(
  uid: string,
  testId: string,
  isBookmarked: boolean
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, {
    bookmarkedTests: isBookmarked ? arrayRemove(testId) : arrayUnion(testId),
  });
}
