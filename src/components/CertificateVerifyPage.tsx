import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CertificateTemplateStyle,
  CertificateVerifyMethod,
  CourseCertificate,
  PublicCertificateRecord,
} from '../types';
import { formatCertificateDate } from '../utils/certificateUtils';
import {
  buildVerifyUrl,
  CERTIFICATE_PALETTES,
  downloadCertificatePdf,
  isPortraitCertificateStyle,
  renderCertificateToCanvas,
} from '../utils/certificateRenderer';
import {
  fetchPublicCertificateRecord,
  normalizeCertDocId,
  publicRecordToRenderableCertificate,
  recordCertificateVerificationLog,
  toPublicCertificateRecord,
} from '../utils/certificateVerifySync';
import {
  buildEmailShareHref,
  buildLinkedInAddCertUrl,
  buildLinkedInShareUrl,
  downloadVerificationShareCardPng,
} from '../utils/shareCardRenderer';

interface CertificateVerifyPageProps {
  certificates: CourseCertificate[];
  certificatesLoaded: boolean;
  initialCode?: string | null;
  verifierLabel?: string;
  onBack: () => void;
}

const VerifyCanvasPreview: React.FC<{
  certificate: CourseCertificate;
  templateStyle: CertificateTemplateStyle;
}> = ({ certificate, templateStyle }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const isPortrait = isPortraitCertificateStyle(templateStyle);

  useEffect(() => {
    let cancelled = false;
    const draw = async () => {
      if (!canvasRef.current) return;
      setRendering(true);
      await renderCertificateToCanvas(canvasRef.current, certificate, templateStyle);
      if (!cancelled) setRendering(false);
    };
    draw();
    return () => {
      cancelled = true;
    };
  }, [certificate, templateStyle]);

  return (
    <div
      className={`relative ${
        isPortrait ? 'aspect-[1/1.414] max-h-[580px] w-auto mx-auto' : 'aspect-[1.414/1] w-full'
      } border border-[#B8B4A8] bg-white p-1.5`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block object-contain"
        aria-label={`Verified certificate preview for ${certificate.studentName}`}
      />
      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#F4F3EF]/85 text-xs font-serif text-[#333333]">
          Loading certificate document preview...
        </div>
      )}
    </div>
  );
};

export const CertificateVerifyPage: React.FC<CertificateVerifyPageProps> = ({
  certificates,
  certificatesLoaded,
  initialCode,
  verifierLabel = 'Public Visitor',
  onBack,
}) => {
  const [inputCode, setInputCode] = useState<string>(initialCode || '');
  const [submittedCode, setSubmittedCode] = useState<string>(initialCode || '');
  const [lookupMethod, setLookupMethod] = useState<CertificateVerifyMethod>(
    initialCode ? 'link' : 'manual'
  );
  const [remoteRecord, setRemoteRecord] = useState<PublicCertificateRecord | null | undefined>(
    undefined
  );
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [busyPdf, setBusyPdf] = useState(false);
  const [busyShareCard, setBusyShareCard] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const lastLoggedKeyRef = useRef<string>('');

  useEffect(() => {
    if (initialCode && initialCode.trim()) {
      const cleaned = initialCode.trim();
      setInputCode(cleaned);
      setSubmittedCode(cleaned);
      setLookupMethod('link');
    }
  }, [initialCode]);

  const normalizedQuery = normalizeCertDocId(submittedCode);

  // Authenticated local fallback (ALWAYS stripped to privacy-safe PublicCertificateRecord)
  const localPublicMatch = useMemo<PublicCertificateRecord | null>(() => {
    if (!normalizedQuery) return null;
    const found = certificates.find(
      (c) => normalizeCertDocId(c.certificateNumber) === normalizedQuery
    );
    return found ? toPublicCertificateRecord(found) : null;
  }, [certificates, normalizedQuery]);

  // Fetch single privacy-safe public document from Firestore when query changes
  useEffect(() => {
    if (!normalizedQuery) {
      setRemoteRecord(undefined);
      setIsLookingUp(false);
      return;
    }

    let cancelled = false;
    setIsLookingUp(true);
    setActionError(null);

    fetchPublicCertificateRecord(normalizedQuery).then((docRecord) => {
      if (cancelled) return;
      setRemoteRecord(docRecord);
      setIsLookingUp(false);
    });

    return () => {
      cancelled = true;
    };
  }, [normalizedQuery]);

  const matchedPublicRecord: PublicCertificateRecord | null =
    remoteRecord !== undefined && remoteRecord !== null
      ? remoteRecord
      : localPublicMatch;

  const lookupResolved =
    normalizedQuery.length > 0 &&
    !isLookingUp &&
    (remoteRecord !== undefined || certificatesLoaded);

  // Append-only audit log entry per distinct lookup
  useEffect(() => {
    if (!lookupResolved || !normalizedQuery) return;
    const logKey = `${normalizedQuery}::${lookupMethod}`;
    if (lastLoggedKeyRef.current === logKey) return;
    lastLoggedKeyRef.current = logKey;

    const status = !matchedPublicRecord
      ? 'not_found'
      : matchedPublicRecord.revoked
      ? 'revoked'
      : 'verified';

    recordCertificateVerificationLog({
      certificateNumber: normalizedQuery,
      studentName: matchedPublicRecord?.studentName,
      courseName: matchedPublicRecord?.courseName,
      status,
      method: lookupMethod,
      verifierLabel,
    });
  }, [lookupResolved, normalizedQuery, lookupMethod, matchedPublicRecord, verifierLabel]);

  const runLookup = useCallback((rawCode: string, method: CertificateVerifyMethod) => {
    const cleaned = rawCode.trim();
    setInputCode(cleaned);
    setLookupMethod(method);
    setSubmittedCode(cleaned);
    lastLoggedKeyRef.current = '';
    if (typeof window !== 'undefined') {
      const nextUrl = cleaned
        ? `/verify?code=${encodeURIComponent(cleaned)}`
        : '/verify';
      window.history.replaceState(null, '', nextUrl);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runLookup(inputCode, 'manual');
  };

  const handleClear = () => {
    setInputCode('');
    setSubmittedCode('');
    setRemoteRecord(undefined);
    setActionError(null);
    lastLoggedKeyRef.current = '';
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/verify');
    }
  };

  const handleCopyLink = async (certNumber: string) => {
    try {
      await navigator.clipboard.writeText(buildVerifyUrl(certNumber));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setActionError('Unable to copy the link automatically. Please copy it from the address bar.');
    }
  };

  const renderableCert = useMemo(
    () => (matchedPublicRecord ? publicRecordToRenderableCertificate(matchedPublicRecord) : null),
    [matchedPublicRecord]
  );

  const issuedStyle: CertificateTemplateStyle =
    matchedPublicRecord?.templateStyle || 'classic-ivory';

  const handleDownloadPdf = async () => {
    if (!renderableCert || matchedPublicRecord?.revoked) return;
    setBusyPdf(true);
    setActionError(null);
    try {
      await downloadCertificatePdf(renderableCert, issuedStyle);
    } catch {
      setActionError('Could not generate the PDF right now. Please try again.');
    } finally {
      setBusyPdf(false);
    }
  };

  const handleDownloadShareCard = async () => {
    if (!matchedPublicRecord || matchedPublicRecord.revoked) return;
    setBusyShareCard(true);
    setActionError(null);
    try {
      await downloadVerificationShareCardPng(matchedPublicRecord);
    } catch {
      setActionError('Could not create the shareable card image. Please try again.');
    } finally {
      setBusyShareCard(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ECEAE4] text-[#1F2429] flex flex-col font-[Arial,Helvetica,sans-serif]">
      {/* Classic Institutional Top Banner */}
      <header className="bg-[#1B365D] text-white border-b-4 border-[#9A7B2C]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="text-left focus:outline-none cursor-pointer group"
              aria-label="Learnora Academic Institute Home"
            >
              <span className="block font-[Georgia,'Times_New_Roman',serif] text-2xl sm:text-[26px] font-bold tracking-normal leading-tight text-white group-hover:underline">
                Learnora Academic Institute
              </span>
              <span className="block text-[12px] text-[#DCE4EE] mt-0.5">
                Office of the Registrar &amp; Academic Credentials &middot; Thakurnagar
              </span>
            </button>
          </div>

          <nav className="flex items-center gap-4 text-[13px] shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="text-[#F3E9C9] underline underline-offset-2 hover:text-white cursor-pointer"
            >
              &larr; Return to Home Page
            </button>
          </nav>
        </div>
      </header>

      {/* Main White Document Sheet */}
      <main className="flex-1 w-full max-w-[960px] mx-auto my-6 sm:my-8 px-4 sm:px-0">
        <div className="bg-white border border-[#C5C2B8] shadow-[0_1px_3px_rgba(0,0,0,0.08)]">
          {/* Breadcrumb Bar */}
          <div className="bg-[#F6F5F1] border-b border-[#D8D5CC] px-5 sm:px-8 py-2.5 text-[12px] text-[#555555]">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Home
            </button>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span>Academic Registry</span>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span className="text-[#222222] font-semibold">Certificate Verification</span>
          </div>

          <div className="px-5 sm:px-8 py-7 sm:py-9 space-y-8">
            {/* Page Heading */}
            <div className="border-b-2 border-[#1B365D] pb-4">
              <h1 className="font-[Georgia,'Times_New_Roman',serif] text-[26px] sm:text-[30px] font-bold text-[#1B365D] leading-snug">
                Online Certificate Verification
              </h1>
              <p className="text-[14px] text-[#333333] mt-1.5 leading-relaxed max-w-[700px]">
                Employers, academic institutions, and graduates may confirm the authenticity of any certificate issued by Learnora Academic Institute using the Certificate Number printed on the document.
              </p>
            </div>

            {/* Classic Lookup Form Box */}
            <section className="bg-[#F8F7F4] border border-[#C8C5BC]">
              <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                Search Academic Registry
              </div>

              <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:items-center">
                  <label
                    htmlFor="certificate-number-input"
                    className="md:col-span-3 text-[13px] font-bold text-[#222222]"
                  >
                    Certificate Number:
                  </label>
                  <div className="md:col-span-9 flex flex-col sm:flex-row gap-2">
                    <input
                      id="certificate-number-input"
                      type="text"
                      value={inputCode}
                      onChange={(e) => setInputCode(e.target.value)}
                      placeholder="e.g. LRN-994181-HI001-OUB2"
                      className="flex-1 min-w-0 px-3 py-2 text-[14px] font-[Courier_New,Courier,monospace] bg-white border border-[#8E8C84] text-[#111111] placeholder:text-[#7A7A7A] rounded-none focus:outline-none focus:border-[#1B365D] focus:ring-1 focus:ring-[#1B365D]"
                    />
                    {inputCode && (
                      <button
                        type="button"
                        onClick={handleClear}
                        className="px-3 py-2 text-[13px] bg-white border border-[#8E8C84] text-[#333333] hover:bg-[#EFECE6] rounded-none cursor-pointer whitespace-nowrap"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="hidden md:block md:col-span-3" />
                  <div className="md:col-span-9 space-y-3">
                    <p className="text-[12px] text-[#555555] leading-normal">
                      Enter the number exactly as printed at the top right corner of the certificate (hyphens included). Verification is not case-sensitive.
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="submit"
                        className="px-5 py-2 text-[13px] font-bold bg-[#1B365D] hover:bg-[#132847] text-white border border-[#0F213B] rounded-none cursor-pointer whitespace-nowrap"
                      >
                        Verify Certificate
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </section>

            {/* Verification Result Area */}
            {normalizedQuery && (
              <section className="space-y-6 pt-2">
                {!lookupResolved ? (
                  <div className="border border-[#C8C5BC] bg-[#F8F7F4] px-5 py-6 text-[13px] text-[#333333] font-[Georgia,'Times_New_Roman',serif]">
                    Searching registry records for <strong className="font-[Courier_New,Courier,monospace]">{submittedCode.trim()}</strong>. Please wait...
                  </div>
                ) : !matchedPublicRecord ? (
                  <div className="border border-[#C8A1A1] border-l-4 border-l-[#8B1E1E] bg-[#FDF5F5] px-5 py-4 space-y-1.5">
                    <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[18px] font-bold text-[#7A1818]">
                      Record Not Found
                    </h2>
                    <p className="text-[13px] text-[#3B1F1F] leading-relaxed">
                      No issued certificate matching{' '}
                      <strong className="font-[Courier_New,Courier,monospace]">{submittedCode.trim()}</strong>{' '}
                      exists in the Learnora Academic Registry. Please verify the Certificate Number printed on the document and try your search again.
                    </p>
                  </div>
                ) : matchedPublicRecord.revoked ? (
                  <div className="border border-[#C8A1A1] border-l-4 border-l-[#8B1E1E] bg-[#FDF5F5] px-5 py-4 space-y-1.5">
                    <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[18px] font-bold text-[#7A1818]">
                      Certificate Revoked
                    </h2>
                    <p className="text-[13px] text-[#3B1F1F] leading-relaxed">
                      Credential{' '}
                      <strong className="font-[Courier_New,Courier,monospace]">{matchedPublicRecord.certificateNumber}</strong>{' '}
                      issued to <strong>{matchedPublicRecord.studentName}</strong> has been revoked by Learnora Academic Administration and is no longer valid.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Official Verified Banner */}
                    <div className="border border-[#9AB7A0] border-l-4 border-l-[#2E6B3A] bg-[#F4F9F5] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[19px] font-bold text-[#1F4F29]">
                          Verified &mdash; Active Official Credential
                        </h2>
                        <p className="text-[13px] text-[#28472F]">
                          This certificate is genuine and remains in good standing with Learnora Academic Institute.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyPdf}
                        onClick={handleDownloadPdf}
                        className="px-4 py-2 text-[13px] font-bold bg-[#1B365D] hover:bg-[#132847] text-white border border-[#0F213B] rounded-none cursor-pointer whitespace-nowrap disabled:opacity-50 self-start sm:self-auto"
                      >
                        {busyPdf ? 'Preparing PDF...' : 'Download Official PDF'}
                      </button>
                    </div>

                    {actionError && (
                      <div className="border border-[#C8A1A1] bg-[#FDF5F5] px-4 py-2.5 text-[13px] text-[#7A1818]">
                        {actionError}
                      </div>
                    )}

                    {/* Classic Two-Column Registry Record Table (student ID & raw score hidden) */}
                    <div>
                      <h3 className="font-[Georgia,'Times_New_Roman',serif] text-[17px] font-bold text-[#1B365D] mb-2">
                        Credential Record Summary
                      </h3>
                      <div className="overflow-x-auto border border-[#B8B4A8]">
                        <table className="w-full border-collapse text-[13px]">
                          <tbody>
                            <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                              <th className="w-[34%] sm:w-[220px] text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Certificate No.
                              </th>
                              <td className="px-4 py-2.5 font-[Courier_New,Courier,monospace] font-bold text-[#111111] break-all">
                                {matchedPublicRecord.certificateNumber}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-white">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Recipient Name
                              </th>
                              <td className="px-4 py-2.5 font-bold text-[#111111]">
                                {matchedPublicRecord.studentName}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Program / Course
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                <strong>{matchedPublicRecord.courseName}</strong>
                                {matchedPublicRecord.courseCode ? ` (${matchedPublicRecord.courseCode})` : ''}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-white">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Cohort &amp; Duration
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {matchedPublicRecord.batchName
                                  ? `Cohort ${matchedPublicRecord.batchName}`
                                  : 'Standard Track'}
                                {matchedPublicRecord.durationLabel
                                  ? ` — ${matchedPublicRecord.durationLabel}`
                                  : ''}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Date of Completion
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {formatCertificateDate(matchedPublicRecord.completionDate)}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-white">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Date Issued
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {formatCertificateDate(matchedPublicRecord.issuedAt)}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Lead Instructor
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {matchedPublicRecord.instructorName}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-white">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Issuing Authority
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {matchedPublicRecord.issuedByName
                                  ? `${matchedPublicRecord.issuedByName} (Director: ${matchedPublicRecord.directorName || 'Anik Baidya'})`
                                  : matchedPublicRecord.directorName || 'Anik Baidya'}
                              </td>
                            </tr>
                            <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Document Format
                              </th>
                              <td className="px-4 py-2.5 text-[#111111]">
                                {CERTIFICATE_PALETTES[issuedStyle]?.label || 'Official Credential'}
                              </td>
                            </tr>
                            <tr className="bg-white">
                              <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                                Status
                              </th>
                              <td className="px-4 py-2.5 font-bold text-[#1F4F29]">
                                Active &amp; Verified
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[11px] text-[#666666] mt-2">
                        For graduate privacy, internal student registration numbers, email addresses, and raw assessment scores are omitted from public verification records.
                      </p>
                    </div>

                    {/* Classic Link Bar for Sharing */}
                    <div className="bg-[#F8F7F4] border border-[#C8C5BC] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
                      <span className="font-bold text-[#222222]">Share or Save:</span>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(matchedPublicRecord.certificateNumber)}
                          className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer font-semibold"
                        >
                          {copiedLink ? 'Link Copied' : 'Copy Verification Link'}
                        </button>
                        <button
                          type="button"
                          disabled={busyShareCard}
                          onClick={handleDownloadShareCard}
                          className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer font-semibold disabled:opacity-50"
                        >
                          {busyShareCard ? 'Preparing Image...' : 'Download Share Card'}
                        </button>
                        <a
                          href={buildLinkedInAddCertUrl(matchedPublicRecord)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1B365D] underline hover:text-[#0F213B] font-semibold"
                        >
                          Add to LinkedIn
                        </a>
                        <a
                          href={buildLinkedInShareUrl(matchedPublicRecord)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1B365D] underline hover:text-[#0F213B] font-semibold"
                        >
                          Share Post
                        </a>
                        <a
                          href={buildEmailShareHref(matchedPublicRecord)}
                          className="text-[#1B365D] underline hover:text-[#0F213B] font-semibold"
                        >
                          Email Link
                        </a>
                      </div>
                    </div>

                    {/* Certificate Document Specimen */}
                    {renderableCert && (
                      <div className="space-y-2 pt-2">
                        <h3 className="font-[Georgia,'Times_New_Roman',serif] text-[17px] font-bold text-[#1B365D]">
                          Copy of Issued Certificate
                        </h3>
                        <VerifyCanvasPreview
                          certificate={renderableCert}
                          templateStyle={issuedStyle}
                        />
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Helpful Static Registrar Notes (gives authentic older-site completeness) */}
            {!normalizedQuery && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#D8D5CC] text-[13px] text-[#333333] leading-relaxed">
                <div className="space-y-2">
                  <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[16px] font-bold text-[#1B365D]">
                    Where to Find the Certificate Number
                  </h2>
                  <p>
                    Each official completion certificate displays a unique alphanumeric Certificate Number printed in the upper-right area next to the issue seal, formatted like <span className="font-[Courier_New,Courier,monospace] bg-[#F3F1EC] px-1 border border-[#D8D5CC]">LRN-XXXXXX-XXXXX-XXXX</span>.
                  </p>
                  <p>
                    Printed and PDF copies also contain a QR code that opens this verification page directly when scanned with a phone camera.
                  </p>
                </div>

                <div className="space-y-2">
                  <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[16px] font-bold text-[#1B365D]">
                    Registrar Assistance &amp; Inquiries
                  </h2>
                  <p>
                    If a valid certificate number does not appear in search results, please check for typographical errors such as confusing the letter <strong className="font-[Courier_New,Courier,monospace]">O</strong> with the numeral <strong className="font-[Courier_New,Courier,monospace]">0</strong>.
                  </p>
                  <p>
                    Records issued directly by Learnora Academic Institute are logged in real time. For written confirmation requests, contact the Academic Office at{' '}
                    <a
                      href="mailto:admissions@learnora.in"
                      className="text-[#1B365D] underline hover:text-[#0F213B]"
                    >
                      admissions@learnora.in
                    </a>
                    .
                  </p>
                </div>
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Simple Classic Footer */}
      <footer className="bg-[#DFDCD4] border-t border-[#C5C2B8] text-[12px] text-[#444444] mt-6">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            &copy; {new Date().getFullYear()} Learnora Academic Institute &middot; Thakurnagar. All rights reserved.
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Main Portal
            </button>
            <span aria-hidden="true">|</span>
            <a
              href="mailto:admissions@learnora.in"
              className="text-[#1B365D] underline hover:text-[#0F213B]"
            >
              Contact Registrar
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default CertificateVerifyPage;
