// Email addresses and generated company codes are locale-independent identifiers.
export const normalizeAccountEmail = (email: string) => email.trim().toLowerCase();
export const normalizeCompanyCode = (code: string) => code.trim().toUpperCase().replace(/İ/g, 'I');

// A failed Firestore profile write must never prevent the verification request.
export async function runRegistrationSteps(profile: () => Promise<unknown>, verification: () => Promise<unknown>) {
  const [profileResult, verificationResult] = await Promise.allSettled([
    Promise.resolve().then(profile),
    Promise.resolve().then(verification),
  ]);
  return { profile: profileResult, verification: verificationResult };
}
