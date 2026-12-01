/**
 * Phase 0 Security Rules Verification Spec (Reference Test Suite)
 * Validates that all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authUid: string | null;
  emailVerified: boolean;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated user creation',
    collectionPath: 'users/u1',
    operation: 'create',
    authUid: null,
    emailVerified: false,
    payload: { uid: 'u1', displayName: 'Anon' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email spoof on private profile',
    collectionPath: 'users/u1/private/profile',
    operation: 'create',
    authUid: 'u1',
    emailVerified: false,
    payload: { uid: 'u1', name: 'Alex', email: 'alex@example.edu', experienceLevel: 'Beginner' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-tenant read on private profile',
    collectionPath: 'users/u1/private/profile',
    operation: 'get',
    authUid: 'u2',
    emailVerified: true,
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Blanket user directory enumeration',
    collectionPath: 'users',
    operation: 'list',
    authUid: 'u1',
    emailVerified: true,
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned resume write without parent user anchor',
    collectionPath: 'users/u_missing/resumes/r1',
    operation: 'create',
    authUid: 'u_missing',
    emailVerified: true,
    payload: { uid: 'u_missing', fileName: 'cv.pdf', extractedText: 'hello', analysisData: {} },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection on skill item',
    collectionPath: 'users/u1/skills/s1',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    payload: { uid: 'u1', skillId: 's1', name: 'SQL', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Ownership spoofing in project document',
    collectionPath: 'users/u1/projects/p1',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    payload: { uid: 'u2', projectId: 'p1', title: 'Spoofed' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable createdAt tampering on skill update',
    collectionPath: 'users/u1/skills/s1',
    operation: 'update',
    authUid: 'u1',
    emailVerified: true,
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client timestamp forgery on resume create',
    collectionPath: 'users/u1/resumes/r1',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    payload: { uid: 'u1', fileName: 'cv.pdf', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Path ID poisoning with invalid characters',
    collectionPath: 'users/u1/projects/bad..id$1',
    operation: 'create',
    authUid: 'u1',
    emailVerified: true,
    payload: { uid: 'u1', projectId: 'bad..id$1' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value type poisoning on profile name',
    collectionPath: 'users/u1/private/profile',
    operation: 'update',
    authUid: 'u1',
    emailVerified: true,
    payload: { name: 99999 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded array poisoning on interestedDomains',
    collectionPath: 'users/u1/private/profile',
    operation: 'update',
    authUid: 'u1',
    emailVerified: true,
    payload: { interestedDomains: [123, 456] },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
