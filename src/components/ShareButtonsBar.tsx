import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Image as ImageIcon, Share2, X } from 'lucide-react';
import QRCode from 'qrcode';

interface ShareButtonsBarProps {
  artworkDataUrl: string;
  shareCode: string;
}

type ModalPlatform = 'wechat' | 'feishu' | null;

const SHARE_MESSAGE =
  'I just finished my Winter Solstice Cold-Dispelling Chart! May the returning light bring warmth, joy, and spring to every day ahead.';

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0]?.match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(parts[1] || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function dataUrlToFile(dataUrl: string, filename: string): File | null {
  const blob = dataUrlToBlob(dataUrl);
  if (!blob) return null;
  return new File([blob], filename, { type: blob.type });
}

export const ShareButtonsBar: React.FC<ShareButtonsBarProps> = ({
  artworkDataUrl,
  shareCode,
}) => {
  const [activeModal, setActiveModal] = useState<ModalPlatform>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [copyImageUnsupported, setCopyImageUnsupported] = useState(false);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    return shareCode ? `${base}?art=${shareCode}` : base;
  }, [shareCode]);

  const canNativeShare = useMemo(
    () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    []
  );

  const canCopyImage = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      Boolean(navigator.clipboard) &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined',
    []
  );

  useEffect(() => {
    if (!activeModal || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 168,
      margin: 2,
      color: {
        dark: '#1E1612',
        light: '#FAF5EC',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [activeModal, shareUrl]);

  const copyShareText = useCallback(async () => {
    const fullText = `${SHARE_MESSAGE}\n${shareUrl}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(fullText);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = fullText;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
    }
  }, [shareUrl]);

  const copyArtworkImage = useCallback(async () => {
    if (!artworkDataUrl) return;
    const blob = dataUrlToBlob(artworkDataUrl);
    if (!blob || !canCopyImage) {
      setCopyImageUnsupported(true);
      return;
    }
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          [blob.type || 'image/png']: blob,
        }),
      ]);
      setCopiedImage(true);
      setCopyImageUnsupported(false);
      window.setTimeout(() => setCopiedImage(false), 2400);
    } catch {
      setCopyImageUnsupported(true);
    }
  }, [artworkDataUrl, canCopyImage]);

  const handleOpenModalPlatform = useCallback(
    (platform: 'wechat' | 'feishu') => {
      if (activeModal === platform) {
        setActiveModal(null);
        return;
      }
      setActiveModal(platform);
      void copyShareText();
    },
    [activeModal, copyShareText]
  );

  const handleNativeShare = useCallback(async () => {
    if (!canNativeShare) return;
    try {
      const shareData: ShareData = {
        title: 'My Winter Solstice Cold-Dispelling Chart',
        text: SHARE_MESSAGE,
        url: shareUrl,
      };
      if (artworkDataUrl && typeof navigator.canShare === 'function') {
        const file = dataUrlToFile(
          artworkDataUrl,
          'winter_solstice_cold_dispelling_chart.png'
        );
        if (file && navigator.canShare({ files: [file] })) {
          shareData.files = [file];
        }
      }
      await navigator.share(shareData);
    } catch {
      // User cancelled share dialog
    }
  }, [artworkDataUrl, canNativeShare, shareUrl]);

  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}&quote=${encodeURIComponent(SHARE_MESSAGE)}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    SHARE_MESSAGE
  )}&url=${encodeURIComponent(shareUrl)}`;
  const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
    shareUrl
  )}&text=${encodeURIComponent(SHARE_MESSAGE)}`;

  const btnBase =
    'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4B888]/25 bg-[#1B1410]/88 px-3 py-1.5 text-xs font-medium text-[#E8DFD1] transition-colors duration-150 hover:border-[#D4B888]/70 hover:bg-[#2A201A] hover:text-[#FAF5EC] whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <div className="flex w-full flex-col items-center gap-2.5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="mr-0.5 text-[11px] uppercase tracking-wider text-[#C8BBA7]/75">
          Share
        </span>

        {/* Facebook */}
        <a
          href={facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share painted chart on Facebook"
          className={btnBase}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 fill-[#5E9EFF]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
          </svg>
          <span>Facebook</span>
        </a>

        {/* X (Twitter) */}
        <a
          href={xHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share painted chart on X"
          className={btnBase}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 fill-[#F4EFE6]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          <span>X</span>
        </a>

        {/* Telegram */}
        <a
          href={telegramHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Share painted chart on Telegram"
          className={btnBase}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 fill-[#49B4E8]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
          </svg>
          <span>Telegram</span>
        </a>

        {/* WeChat */}
        <button
          type="button"
          onClick={() => handleOpenModalPlatform('wechat')}
          aria-expanded={activeModal === 'wechat'}
          className={`${btnBase} ${
            activeModal === 'wechat' ? 'border-[#57C96F]/70 bg-[#232018]' : ''
          }`}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 fill-[#57C96F]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.045c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z" />
          </svg>
          <span>WeChat</span>
        </button>

        {/* Feishu */}
        <button
          type="button"
          onClick={() => handleOpenModalPlatform('feishu')}
          aria-expanded={activeModal === 'feishu'}
          className={`${btnBase} ${
            activeModal === 'feishu' ? 'border-[#3DC5C8]/70 bg-[#1B2324]' : ''
          }`}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 fill-[#4DD0E1]"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M21.8 4.2c-2.6 1.1-5.5 3-8.1 5.6L9.4 5.5 3.6 3.2l4.1 6.7-3.3 3.6 4.7-.5 3.8 7.8 2.9-5.9 5.9-1.9-2.8-2.6c1.5-2 2.6-4.1 2.9-6.2z" />
          </svg>
          <span>Feishu</span>
        </button>
      </div>

      {/* Inline QR, thumbnail preview & copy card for WeChat / Feishu */}
      {activeModal && (
        <div className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-[#D4B888]/30 bg-[#1D1511]/95 p-3.5 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <p className="font-serif-sc text-sm font-semibold text-[#F6F0E4]">
              Share Painted Chart to {activeModal === 'wechat' ? 'WeChat' : 'Feishu'}
            </p>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Close share panel"
              className="rounded p-0.5 text-[#C8BBA7] hover:bg-[#2C211B] hover:text-[#FAF5EC] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR code for your painted chart on ${activeModal === 'wechat' ? 'WeChat' : 'Feishu'}`}
                className="h-[88px] w-[88px] shrink-0 rounded-md border border-[#E8DFD1]/20 bg-[#FAF5EC] p-1"
              />
            ) : (
              <div className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-md bg-[#2A201A] text-[10px] text-[#C8BBA7]">
                Loading QR…
              </div>
            )}

            <div className="min-w-0 flex-1 text-left">
              {artworkDataUrl && (
                <div className="mb-2 flex items-center gap-2 rounded-md border border-[#D4B888]/20 bg-[#140F0C] p-1.5">
                  <img
                    src={artworkDataUrl}
                    alt="Thumbnail preview of your finished chart"
                    className="h-10 w-[76px] shrink-0 rounded-sm object-cover"
                  />
                  <span className="line-clamp-2 text-[10px] leading-tight text-[#DFD3C1]/90">
                    Link card preview uses your painted artwork
                  </span>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-[#C8BBA7]">
                {copiedLink
                  ? `Personal link copied! Scan the QR code or paste in ${
                      activeModal === 'wechat' ? 'WeChat' : 'Feishu'
                    } to share.`
                  : `Scan this QR code in ${
                      activeModal === 'wechat' ? 'WeChat' : 'Feishu'
                    }, or copy your link and image below.`}
              </p>

              {copyImageUnsupported && (
                <p className="mt-1 text-[10px] text-[#E5C37A]">
                  Use Download Image above to attach the painting directly.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyShareText()}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#D4B888]/30 bg-[#2A201A] px-2.5 py-1 text-[11px] font-medium text-[#E5C37A] hover:border-[#D4B888]/70 cursor-pointer"
            >
              {copiedLink ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
            </button>

            {artworkDataUrl && canCopyImage && (
              <button
                type="button"
                onClick={() => void copyArtworkImage()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#D4B888]/30 bg-[#2A201A] px-2.5 py-1 text-[11px] font-medium text-[#E8DFD1] hover:border-[#D4B888]/70 cursor-pointer"
              >
                {copiedImage ? (
                  <Check className="h-3 w-3 text-[#57C96F]" />
                ) : (
                  <ImageIcon className="h-3 w-3 text-[#E5C37A]" />
                )}
                <span>{copiedImage ? 'Image Copied' : 'Copy Image'}</span>
              </button>
            )}

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-[#B92B27] px-2.5 py-1 text-[11px] font-medium text-[#FAF5EC] hover:bg-[#C83228] cursor-pointer"
              >
                <Share2 className="h-3 w-3" />
                <span>Share Image + Link</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
