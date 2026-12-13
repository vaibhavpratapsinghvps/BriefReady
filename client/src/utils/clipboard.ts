export interface ClipboardCopyResult {
  ok: boolean;
  errorMessage: string | null;
}

export interface ClipboardWriter {
  writeText: (value: string) => Promise<void>;
}

/**
 * Copies text via the browser Clipboard API without throwing, returning an accessible
 * user-facing error message when clipboard access is unavailable or denied.
 */
export async function copyToClipboardSafely(
  text: string,
  clipboardOverride?: ClipboardWriter | null
): Promise<ClipboardCopyResult> {
  const clipboard =
    clipboardOverride !== undefined
      ? clipboardOverride
      : typeof navigator !== 'undefined'
        ? navigator.clipboard
        : undefined;

  if (!clipboard || typeof clipboard.writeText !== 'function') {
    return {
      ok: false,
      errorMessage:
        'Automatic clipboard access is unavailable in this browser context. Select and copy the text manually below.',
    };
  }

  try {
    await clipboard.writeText(text);
    return { ok: true, errorMessage: null };
  } catch {
    return {
      ok: false,
      errorMessage:
        'Clipboard permission was denied or failed. Select and copy the text manually below.',
    };
  }
}
