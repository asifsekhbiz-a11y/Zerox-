/**
 * PrivacyManager — Privacy-first memory lifecycle and zero-network guarantee.
 *
 * All document processing occurs strictly in browser memory.
 * Object URLs are tracked and revoked when replaced or cleared.
 * Optional persistence uses browser-local IndexedDB only when explicitly invoked by the user.
 */

const activeObjectUrls = new Set<string>();

export const PrivacyManager = {
  createTrackedUrl(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    activeObjectUrls.add(url);
    return url;
  },

  revokeUrl(url: string | null | undefined): void {
    if (!url) return;
    if (url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore if already revoked
      }
      activeObjectUrls.delete(url);
    }
  },

  revokeAllUrls(): void {
    activeObjectUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
    });
    activeObjectUrls.clear();
  },

  getActiveUrlCount(): number {
    return activeObjectUrls.size;
  },

  /**
   * Privacy audit summary shown in Settings and Privacy disclosures.
   */
  getPrivacyGuarantees(): Array<{ title: string; detail: string }> {
    return [
      {
        title: '100% Local Browser Processing',
        detail:
          'Document detection, cropping, perspective warping, contrast filters, and PDF rendering run strictly inside your browser.',
      },
      {
        title: 'Zero External Upload or AI API Calls',
        detail:
          'Aadhaar, PAN, Voter ID, passport photos, and personal records are never transmitted to Gemini, cloud servers, or analytics trackers.',
      },
      {
        title: 'Volatile Session Memory by Default',
        detail:
          'Uploaded documents remain only in temporary browser memory and are automatically released when you close the tab or click Clear All Data.',
      },
      {
        title: 'Optional Local IndexedDB Saving',
        detail:
          'Projects are written to local browser IndexedDB storage only when you explicitly save a layout. You can delete saved projects at any time.',
      },
    ];
  },
};
