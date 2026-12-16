export const maxLength = 20_000;

export function canSchedule(scheme: string, path: string) {
  return (
    scheme === 'file' &&
    !/(^|\/)(\.env(\..*)?|\.npmrc|\.netrc|id_(rsa|ed25519|ecdsa)|credentials(\.json)?|.*\.(key|pem|p12|pfx))$/i.test(
      path,
    )
  );
}

export function delayUntilReview(delay: number, lastRequest: number, now: number) {
  return Math.max(500, Math.min(delay, 30_000), lastRequest + 5000 - now);
}

// VS Code line numbers are zero based. Never send partial lines.
export function reviewRange(lineCount: number, editLine?: number) {
  if (editLine === undefined) return { first: 0, last: lineCount - 1 };
  const anchor = Math.max(0, Math.min(lineCount - 1, editLine));
  return { first: Math.max(0, anchor - 40), last: Math.min(lineCount - 1, anchor + 40) };
}
