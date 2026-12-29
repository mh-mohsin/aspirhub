import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import Logo from './Logo';

export interface CertificateData {
  id: string;
  certificateNo?: string;
  studentName: string;
  testTitle: string;
  score: number;
  total: number;
  submittedAt: number;
}

export function getCertificateVerificationId(resultId: string, certificateNo?: string): string {
  if (certificateNo && /^AH\d{9}$/.test(certificateNo)) {
    return certificateNo;
  }
  const clean = (resultId || 'UNKNOWN').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
  return `CERT-${clean || '00000000'}`;
}

export function getCertificateVerifyUrl(certNo: string): string {
  const rawOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://aspirhub.app';
  const origin = rawOrigin.replace(/\/+$/, '');
  const cleanCertNo = encodeURIComponent(certNo.trim().toUpperCase());
  return `${origin}/verify/${cleanCertNo}`;
}

async function generateQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 320,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0A2558',
      light: '#FFFFFF',
    },
  });
}

function sanitizeFilePart(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_');
  return cleaned || 'Certificate';
}

export async function downloadCertificatePdf(
  element: HTMLElement,
  data: CertificateData
): Promise<void> {
  // Explicitly load certificate web fonts and QR image so html2canvas captures everything crisply
  const certNo = getCertificateVerificationId(data.id, data.certificateNo);
  const verifyUrl = getCertificateVerifyUrl(certNo);

  const [qrResult] = await Promise.allSettled([
    generateQrDataUrl(verifyUrl),
    document.fonts.load('700 50px "Playfair Display"'),
    document.fonts.load('600 18px "Playfair Display"'),
    document.fonts.load('italic 600 14px "Playfair Display"'),
    document.fonts.load('400 18px "Inter"'),
    document.fonts.load('600 18px "Inter"'),
    document.fonts.load('700 44px "Noto Sans Bengali"'),
  ]);
  await document.fonts.ready;

  const qrDataUrl = qrResult.status === 'fulfilled' ? qrResult.value : '';

  // Capture an off-screen clone positioned at top-left so layout & paint are guaranteed
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = '1123px';
  wrapper.style.height = '794px';
  wrapper.style.zIndex = '-1';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.backgroundColor = '#FDFBF7';
  wrapper.style.overflow = 'hidden';

  const clone = element.cloneNode(true) as HTMLElement;
  clone.style.transform = 'none';
  clone.style.margin = '0';
  clone.style.width = '1123px';
  clone.style.height = '794px';
  clone.style.visibility = 'visible';
  clone.style.opacity = '1';

  // Ensure the QR <img> and certificate serial number inside the clone are always fresh before capture
  const certNoEl = clone.querySelector('[data-cert-no="true"]');
  if (certNoEl) {
    certNoEl.textContent = certNo;
  }
  if (qrDataUrl) {
    const qrImg = clone.querySelector('img[data-cert-qr="true"]') as HTMLImageElement | null;
    if (qrImg) {
      qrImg.src = qrDataUrl;
    } else {
      const qrBox = clone.querySelector('[data-cert-qr-box="true"]') as HTMLElement | null;
      if (qrBox) {
        qrBox.innerHTML = '';
        const injected = document.createElement('img');
        injected.setAttribute('data-cert-qr', 'true');
        injected.src = qrDataUrl;
        injected.alt = `Verify ${certNo}`;
        injected.style.width = '90px';
        injected.style.height = '90px';
        injected.style.display = 'block';
        qrBox.appendChild(injected);
      }
    }
  }

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    const qrImgInDom = wrapper.querySelector('img[data-cert-qr="true"]') as HTMLImageElement | null;
    if (qrImgInDom && typeof qrImgInDom.decode === 'function') {
      try {
        await qrImgInDom.decode();
      } catch {
        // Proceed with timeout fallback
      }
    }

    // Allow browser to lay out and paint Bengali, serif, cursive web fonts, and QR image
    await new Promise((resolve) => setTimeout(resolve, 300));

    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#FDFBF7',
      logging: false,
      width: 1123,
      height: 794,
      windowWidth: 1123,
      windowHeight: 794,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.88);
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    const fileName = `Certificate_${certNo}_${sanitizeFilePart(data.studentName)}.pdf`;
    pdf.save(fileName);
  } finally {
    document.body.removeChild(wrapper);
  }
}

interface CertificateTemplateProps {
  data: CertificateData;
}

const CornerOrnament: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
}> = ({ position }) => {
  const styleMap: Record<'tl' | 'tr' | 'bl' | 'br', React.CSSProperties> = {
    tl: { top: '-2px', left: '-2px', transform: 'none' },
    tr: { top: '-2px', right: '-2px', transform: 'scaleX(-1)' },
    bl: { bottom: '-2px', left: '-2px', transform: 'scaleY(-1)' },
    br: { bottom: '-2px', right: '-2px', transform: 'scale(-1, -1)' },
  };

  return (
    <svg
      width="82"
      height="82"
      viewBox="0 0 86 86"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        ...styleMap[position],
      }}
    >
      <rect x="0" y="0" width="22" height="22" fill="#FDFBF7" />
      <path
        d="M4 78V26C4 13.85 13.85 4 26 4H78"
        stroke="#C5A059"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 66V30C11 19.51 19.51 11 30 11H66"
        stroke="#A6823B"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="17" cy="17" r="4" fill="#C5A059" />
      <circle cx="17" cy="17" r="1.8" fill="#FDFBF7" />
      <path d="M17 6C19.5 9.5 19.5 12.5 17 14C14.5 12.5 14.5 9.5 17 6Z" fill="#C5A059" />
      <path d="M6 17C9.5 14.5 12.5 14.5 14 17C12.5 19.5 9.5 19.5 6 17Z" fill="#C5A059" />
      <path d="M28 17C24.5 14.5 21.5 14.5 20 17C21.5 19.5 24.5 19.5 28 17Z" fill="#DFC07A" />
      <path d="M17 28C19.5 24.5 19.5 21.5 17 20C14.5 21.5 14.5 24.5 17 28Z" fill="#DFC07A" />
      <path
        d="M32 7C42 7 47 17 56 12C61 9 65 4 70 4"
        stroke="#C5A059"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M7 32C7 42 17 47 12 56C9 61 4 65 4 70"
        stroke="#C5A059"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M29 29C35 23 41 25 43 21C44 19 42 16 39 17C36.5 18 37 21 39 21.5"
        stroke="#C5A059"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M29 29C23 35 25 41 21 43C19 44 16 42 17 39C18 36.5 21 37 21.5 39"
        stroke="#C5A059"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d="M52 4.2L55 7.2L52 10.2L49 7.2L52 4.2Z" fill="#C5A059" />
      <path d="M4.2 52L7.2 49L10.2 52L7.2 55L4.2 52Z" fill="#C5A059" />
      <circle cx="80" cy="4" r="2.2" fill="#C5A059" />
      <circle cx="4" cy="80" r="2.2" fill="#C5A059" />
    </svg>
  );
};

const CenterScrollOrnament: React.FC<{ position: 'top' | 'bottom' }> = ({ position }) => (
  <div
    style={{
      position: 'absolute',
      left: '50%',
      [position]: '-14px',
      transform: position === 'bottom' ? 'translateX(-50%) scaleY(-1)' : 'translateX(-50%)',
      backgroundColor: '#FDFBF7',
      padding: '0 14px',
      lineHeight: 0,
      pointerEvents: 'none',
    }}
  >
    <svg width="152" height="28" viewBox="0 0 156 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 14H46" stroke="#C5A059" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M110 14H154" stroke="#C5A059" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M44 14C50 5 60 4 68 11C71 13.5 74 14 78 14C82 14 85 13.5 88 11C96 4 106 5 112 14"
        stroke="#C5A059"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M44 14C50 23 60 24 68 17C71 14.5 74 14 78 14C82 14 85 14.5 88 17C96 24 106 23 112 14"
        stroke="#A6823B"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path d="M78 4L84 14L78 24L72 14L78 4Z" fill="#C5A059" />
      <path d="M78 9L81 14L78 19L75 14L78 9Z" fill="#FDFBF7" />
      <circle cx="78" cy="14" r="1.6" fill="#0A2558" />
      <circle cx="56" cy="14" r="2.2" fill="#C5A059" />
      <circle cx="100" cy="14" r="2.2" fill="#C5A059" />
      <circle cx="38" cy="14" r="1.6" fill="#C5A059" />
      <circle cx="118" cy="14" r="1.6" fill="#C5A059" />
    </svg>
  </div>
);

/**
 * Formal Classic Landscape A4 Certificate of Achievement (1123x794px at 96dpi).
 * Includes sequential AH{YYYY}{00001} numbering, live scannable QR code PNG data URL,
 * ornate double gold borders, and strictly inline hex/rgba colors for html2canvas safety.
 */
export const CertificateTemplate = React.forwardRef<HTMLDivElement, CertificateTemplateProps>(
  ({ data }, ref) => {
    const percentage = data.total > 0 ? Math.round((data.score / data.total) * 100) : 0;
    const certNo = getCertificateVerificationId(data.id, data.certificateNo);
    const verifyUrl = getCertificateVerifyUrl(certNo);
    const formattedDate = format(new Date(data.submittedAt || Date.now()), 'MMMM dd, yyyy');

    const [qrDataUrl, setQrDataUrl] = useState<string>('');

    useEffect(() => {
      let active = true;
      generateQrDataUrl(verifyUrl)
        .then((url) => {
          if (active) setQrDataUrl(url);
        })
        .catch((err) => {
          console.error('Failed to generate certificate QR code:', err);
        });
      return () => {
        active = false;
      };
    }, [verifyUrl]);

    const sansFont = "'Inter', 'Noto Sans Bengali', 'Hind Siliguri', sans-serif";
    const serifFont = "'Playfair Display', Georgia, 'Times New Roman', 'Noto Sans Bengali', serif";
    const nameFont = "'Playfair Display', 'Noto Sans Bengali', 'Hind Siliguri', Georgia, serif";

    const nameLength = (data.studentName || '').trim().length;
    const studentNameSize = nameLength > 32 ? '35px' : nameLength > 24 ? '41px' : '46px';

    return (
      <div
        ref={ref}
        style={{
          width: '1123px',
          height: '794px',
          backgroundColor: '#FDFBF7',
          color: '#0A2558',
          fontFamily: sansFont,
          position: 'relative',
          boxSizing: 'border-box',
          padding: '24px',
          overflow: 'hidden',
        }}
      >
        {/* Subtle Diagonal Chevron / Geometric Watermark Pattern in #F4EFE6 */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            pointerEvents: 'none',
            backgroundImage: [
              'repeating-linear-gradient(45deg, rgba(244, 239, 230, 0.72) 0px, rgba(244, 239, 230, 0.72) 2px, transparent 2px, transparent 28px)',
              'repeating-linear-gradient(-45deg, rgba(244, 239, 230, 0.72) 0px, rgba(244, 239, 230, 0.72) 2px, transparent 2px, transparent 28px)',
              'repeating-linear-gradient(45deg, transparent 0px, transparent 13px, rgba(235, 227, 212, 0.45) 13px, rgba(235, 227, 212, 0.45) 14px, transparent 14px, transparent 28px)',
              'repeating-linear-gradient(-45deg, transparent 0px, transparent 13px, rgba(235, 227, 212, 0.45) 13px, rgba(235, 227, 212, 0.45) 14px, transparent 14px, transparent 28px)',
            ].join(', '),
          }}
        />

        {/* Outer Metallic Gold Frame (4px) */}
        <div
          style={{
            width: '100%',
            height: '100%',
            border: '4px solid #C5A059',
            boxSizing: 'border-box',
            padding: '10px',
            position: 'relative',
            backgroundColor: 'rgba(253, 251, 247, 0.35)',
          }}
        >
          {/* Inner Thin Gold Hairline Frame (1.5px) */}
          <div
            style={{
              width: '100%',
              height: '100%',
              border: '1.5px solid #C5A059',
              boxSizing: 'border-box',
              padding: '42px 66px 46px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              position: 'relative',
            }}
          >
            {/* 4 Corner Floral / Scrollwork SVG Ornaments */}
            <CornerOrnament position="tl" />
            <CornerOrnament position="tr" />
            <CornerOrnament position="bl" />
            <CornerOrnament position="br" />

            {/* Top & Bottom Center Scrollwork Ornaments */}
            <CenterScrollOrnament position="top" />
            <CenterScrollOrnament position="bottom" />

            {/* Side Midpoint Diamonds */}
            <div
              style={{
                position: 'absolute',
                left: '-5px',
                top: '50%',
                width: '9px',
                height: '9px',
                backgroundColor: '#C5A059',
                transform: 'translateY(-50%) rotate(45deg)',
                pointerEvents: 'none',
              }}
            />
            <div
              style={{
                position: 'absolute',
                right: '-5px',
                top: '50%',
                width: '9px',
                height: '9px',
                backgroundColor: '#C5A059',
                transform: 'translateY(-50%) rotate(45deg)',
                pointerEvents: 'none',
              }}
            />

            {/* TOP 3-COLUMN HEADER BAR */}
            <div
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                paddingTop: '4px',
              }}
            >
              {/* Top-Left: Certificate Serial Number Only */}
              <div style={{ width: '240px', textAlign: 'left', flexShrink: 0 }}>
                <div
                  data-cert-no="true"
                  style={{
                    fontFamily: "'Courier New', Courier, monospace",
                    fontSize: '17px',
                    fontWeight: 700,
                    color: '#0A2558',
                    letterSpacing: '0.05em',
                  }}
                >
                  {certNo}
                </div>
              </div>

              {/* Top-Center: AspirHub Logo + Tagline */}
              <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                <Logo size="md" showTagline={true} variant="dark" />
              </div>

              {/* Top-Right: Issued On Date */}
              <div style={{ width: '240px', textAlign: 'right', flexShrink: 0 }}>
                <div
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#6B7280',
                    letterSpacing: '0.08em',
                    textTransform: 'uppercase',
                    marginBottom: '4px',
                  }}
                >
                  Issued On:
                </div>
                <div
                  style={{
                    fontFamily: serifFont,
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#0A2558',
                  }}
                >
                  {formattedDate}
                </div>
              </div>
            </div>

            {/* CENTER BODY */}
            <div
              style={{
                textAlign: 'center',
                width: '100%',
                maxWidth: '840px',
                margin: '0 auto',
                padding: '6px 0',
              }}
            >
              <h1
                style={{
                  fontFamily: serifFont,
                  fontSize: '50px',
                  fontWeight: 700,
                  color: '#0A2558',
                  margin: '0 0 28px',
                  lineHeight: 1.15,
                  letterSpacing: '0.015em',
                }}
              >
                Certificate of Achievement
              </h1>

              <p
                style={{
                  fontFamily: sansFont,
                  fontSize: '17px',
                  fontWeight: 500,
                  color: '#4B5563',
                  margin: '0 0 10px',
                  letterSpacing: '0.03em',
                }}
              >
                This is to certify that
              </p>

              <div
                style={{
                  fontFamily: nameFont,
                  fontSize: studentNameSize,
                  fontWeight: 700,
                  color: '#0A2558',
                  lineHeight: 1.3,
                  padding: '0 24px 6px',
                  display: 'inline-block',
                  maxWidth: '100%',
                  wordBreak: 'break-word',
                }}
              >
                {data.studentName}
              </div>

              <p
                style={{
                  fontFamily: sansFont,
                  fontSize: '18px',
                  fontWeight: 400,
                  color: '#374151',
                  lineHeight: 1.78,
                  margin: '22px auto 0',
                  maxWidth: '790px',
                  wordBreak: 'break-word',
                }}
              >
                has successfully passed the{' '}
                <strong style={{ color: '#0A2558', fontWeight: 700 }}>
                  {data.testTitle}
                </strong>{' '}
                with a score of{' '}
                <strong style={{ color: '#0A2558', fontWeight: 700 }}>
                  {data.score}/{data.total} ({percentage}%)
                </strong>
                , demonstrating commitment to academic excellence.
              </p>
            </div>

            {/* BOTTOM 3-COLUMN FOOTER GRID */}
            <div
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: '24px',
                paddingBottom: '8px',
              }}
            >
              {/* Bottom-Left: QR Code Verification */}
              <div
                style={{
                  width: '280px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  flexShrink: 0,
                  paddingLeft: '8px',
                }}
              >
                <div
                  style={{
                    display: 'inline-flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <div
                    data-cert-qr-box="true"
                    style={{
                      width: '102px',
                      height: '102px',
                      backgroundColor: '#FFFFFF',
                      border: '1.5px solid #C5A059',
                      borderRadius: '10px',
                      padding: '5px',
                      boxSizing: 'border-box',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {qrDataUrl ? (
                      <img
                        data-cert-qr="true"
                        src={qrDataUrl}
                        alt={`Verify ${certNo}`}
                        style={{
                          width: '90px',
                          height: '90px',
                          display: 'block',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '90px',
                          height: '90px',
                          backgroundColor: '#F4EFE6',
                          borderRadius: '4px',
                        }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#0A2558',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Scan to Verify
                  </div>
                </div>
              </div>

              {/* Bottom-Right: Presented by + AspirHub Logo */}
              <div
                style={{
                  width: '310px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  textAlign: 'center',
                  flexShrink: 0,
                  paddingBottom: '12px',
                }}
              >
                <div
                  style={{
                    fontFamily: serifFont,
                    fontSize: '13px',
                    fontStyle: 'italic',
                    fontWeight: 600,
                    color: '#6B7280',
                    marginBottom: '8px',
                  }}
                >
                  Presented by
                </div>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <Logo size="md" showTagline={true} variant="dark" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

CertificateTemplate.displayName = 'CertificateTemplate';
