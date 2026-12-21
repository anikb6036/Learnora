import React, { useMemo, useRef, useState } from 'react';

interface PrivacyPolicyProps {
  onBack: () => void;
}

const TOC_ITEMS = [
  { id: 'intro', label: '1. Introduction & Overview' },
  { id: 'collect', label: '2. Information We Collect' },
  { id: 'use', label: '3. How We Use Your Information' },
  { id: 'security', label: '4. Storage, Security & Sharing' },
  { id: 'deletion', label: '5. Data Retention & Account Deletion' },
  { id: 'contact', label: '6. Contact Information' },
] as const;

type SectionId = (typeof TOC_ITEMS)[number]['id'];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function PrivacyPolicy({ onBack }: PrivacyPolicyProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const sectionRefs: Record<SectionId, React.RefObject<HTMLElement | null>> = {
    intro: useRef<HTMLElement>(null),
    collect: useRef<HTMLElement>(null),
    use: useRef<HTMLElement>(null),
    security: useRef<HTMLElement>(null),
    deletion: useRef<HTMLElement>(null),
    contact: useRef<HTMLElement>(null),
  };

  const scrollToSection = (sectionId: SectionId) => {
    const target = sectionRefs[sectionId].current;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const trimmedQuery = searchQuery.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  const highlight = useMemo(() => {
    if (!trimmedQuery) {
      return (text: string): React.ReactNode => text;
    }
    const splitRegex = new RegExp(`(${escapeRegex(trimmedQuery)})`, 'gi');
    return (text: string): React.ReactNode => {
      const parts = text.split(splitRegex);
      return parts.map((part, idx) =>
        part.toLowerCase() === lowerQuery ? (
          <mark
            key={idx}
            className="bg-[#FFF2A8] text-[#111111] px-0.5 border-b border-[#B89B2D]"
          >
            {part}
          </mark>
        ) : (
          part
        )
      );
    };
  }, [trimmedQuery, lowerQuery]);

  const handleCopyLink = async () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/privacy`
        : 'https://learnora.in/privacy';
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard may be restricted in some browsers; fail quietly.
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      id="privacy-policy-view"
      className="min-h-screen bg-[#ECEAE4] text-[#1F2429] flex flex-col font-[Arial,Helvetica,sans-serif]"
    >
      {/* Classic Institutional Top Banner */}
      <header className="bg-[#1B365D] text-white border-b-4 border-[#9A7B2C] print:bg-white print:text-[#1B365D] print:border-b-2 print:border-[#1B365D]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBack}
              className="text-left focus:outline-none focus-visible:underline cursor-pointer group"
              aria-label="Learnora Academic Institute Home"
            >
              <span className="block font-[Georgia,'Times_New_Roman',serif] text-2xl sm:text-[26px] font-bold tracking-normal leading-tight text-white print:text-[#1B365D] group-hover:underline">
                Learnora Academic Institute
              </span>
              <span className="block text-[12px] text-[#DCE4EE] print:text-[#444444] mt-0.5">
                Office of Administration &amp; Data Protection &middot; Thakurnagar
              </span>
            </button>
          </div>

          <nav className="flex items-center gap-4 text-[13px] shrink-0 print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#F3E9C9] underline underline-offset-2 hover:text-white cursor-pointer whitespace-nowrap"
            >
              &larr; Return to Home Page
            </button>
          </nav>
        </div>
      </header>

      {/* Main White Document Sheet */}
      <main className="flex-1 w-full max-w-[960px] mx-auto my-6 sm:my-8 px-4 sm:px-0 print:my-0 print:px-0">
        <div className="bg-white border border-[#C5C2B8] shadow-[0_1px_3px_rgba(0,0,0,0.08)] print:border-0 print:shadow-none">
          {/* Breadcrumb Bar */}
          <div className="bg-[#F6F5F1] border-b border-[#D8D5CC] px-5 sm:px-8 py-2.5 text-[12px] text-[#555555] print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Home
            </button>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span>Institute Policies</span>
            <span className="mx-2 text-[#888888]">&rsaquo;</span>
            <span className="text-[#222222] font-semibold">Privacy Policy</span>
          </div>

          <div className="px-5 sm:px-8 py-7 sm:py-9 space-y-7">
            {/* Page Heading */}
            <div className="border-b-2 border-[#1B365D] pb-4">
              <h1 className="font-[Georgia,'Times_New_Roman',serif] text-[26px] sm:text-[32px] font-bold text-[#1B365D] leading-snug">
                Privacy Policy
              </h1>
              <p className="text-[14px] text-[#333333] mt-2 leading-relaxed max-w-[720px]">
                This policy explains what personal information Learnora Academic Institute collects, how it is stored and used, and how students, applicants, and visitors can access or remove their records.
              </p>

              {/* Plain Metadata & Document Actions Line */}
              <div className="mt-4 pt-3 border-t border-[#E0DDD5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#555555]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    <strong className="text-[#222222]">Effective Date:</strong> January 1, 2026
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    <strong className="text-[#222222]">Applies to:</strong> learnora.in
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    <strong className="text-[#222222]">Ref:</strong>{' '}
                    <span className="font-[Courier_New,Courier,monospace] tabular-nums">LRN-PRIV-01</span>
                  </span>
                </div>

                <div className="flex items-center gap-x-3 shrink-0 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer whitespace-nowrap"
                  >
                    Print This Page
                  </button>
                  <span aria-hidden="true" className="text-[#AAAAAA]">|</span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer whitespace-nowrap"
                  >
                    {copiedLink ? 'Link Copied' : 'Copy Page Link'}
                  </button>
                </div>
              </div>
            </div>

            {/* Summary & Quick Navigation Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 print:hidden">
              {/* Classic Contents Box */}
              <nav
                aria-label="Table of Contents"
                className="md:col-span-6 bg-[#F8F7F4] border border-[#C8C5BC]"
              >
                <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                  Contents
                </div>
                <ol className="px-4 py-3 space-y-1.5 text-[13px] list-none">
                  {TOC_ITEMS.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer text-left"
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>

              {/* Key Points Notice Box */}
              <aside className="md:col-span-6 bg-[#F8F7F4] border border-[#C8C5BC] flex flex-col">
                <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                  Summary of Key Points
                </div>
                <ul className="px-5 py-3 space-y-2 text-[13px] text-[#333333] leading-relaxed list-disc list-outside ml-3">
                  <li>
                    <strong>No sale of data:</strong> We never sell, rent, or trade student or visitor information to advertisers or third parties.
                  </li>
                  <li>
                    <strong>Limited Google Sign-In access:</strong> We only request basic name, email, and account identifier fields to sign you in.
                  </li>
                  <li>
                    <strong>Full deletion rights:</strong> You may ask to inspect or permanently delete your account data at any time by email.
                  </li>
                </ul>
              </aside>
            </div>

            {/* Classic Squared Search Utility */}
            <div className="bg-[#F6F5F1] border border-[#D4D1C7] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 print:hidden">
              <label
                htmlFor="privacy-search-input"
                className="text-[13px] font-bold text-[#222222] whitespace-nowrap shrink-0"
              >
                Find in Policy:
              </label>
              <div className="flex flex-1 gap-2 min-w-0">
                <input
                  id="privacy-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type a word (e.g. Google, email, deletion)"
                  className="flex-1 min-w-0 px-3 py-1.5 text-[13px] bg-white border border-[#8E8C84] text-[#111111] placeholder:text-[#777777] rounded-none focus:outline-none focus:border-[#1B365D] focus:ring-1 focus:ring-[#1B365D]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-3 py-1.5 text-[13px] bg-white border border-[#8E8C84] text-[#333333] hover:bg-[#EFECE6] rounded-none cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Main Policy Prose */}
            <article className="space-y-8 text-[14px] text-[#262A2E] leading-[1.7] max-w-[760px]">
              {/* Section 1 */}
              <section
                id="intro"
                ref={sectionRefs.intro}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  1. Introduction &amp; Overview
                </h2>
                <p>
                  {highlight(
                    'Welcome to Learnora Academic Institute (accessible online at learnora.in). We respect the privacy of every student, applicant, instructor, and visitor who uses our website and learning portal.'
                  )}
                </p>
                <p>
                  {highlight(
                    'This statement describes how we collect, store, use, and protect your personal information when you apply for a course, sign in to the student or staff portal, complete coursework and examinations, or verify an issued certificate.'
                  )}
                </p>
                <p>
                  {highlight(
                    'By creating an account, submitting an application form, or signing in with Google, you agree to the practices outlined in this policy. If you do not agree with these terms, please refrain from using the portal.'
                  )}
                </p>
              </section>

              {/* Section 2 */}
              <section
                id="collect"
                ref={sectionRefs.collect}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  2. Information We Collect
                </h2>
                <p>
                  {highlight(
                    'We collect information that you provide directly through our admission and enrollment forms, as well as basic technical records needed to keep accounts secure.'
                  )}
                </p>

                <h3 className="font-[Georgia,'Times_New_Roman',serif] text-[15px] font-bold text-[#222222] pt-1">
                  2.1 Profile &amp; Registration Details
                </h3>
                <p>
                  {highlight(
                    'Full name, primary email address, phone number, selected course or cohort, attendance and examination records, issued certificates, and payment receipt references submitted during enrollment.'
                  )}
                </p>

                <h3 className="font-[Georgia,'Times_New_Roman',serif] text-[15px] font-bold text-[#222222] pt-1">
                  2.2 Google Sign-In Information
                </h3>
                <p>
                  {highlight(
                    'If you choose to sign in using your Google account, we request only the basic identity fields required to recognize your account and display your profile inside the portal:'
                  )}
                </p>

                <div className="overflow-x-auto border border-[#B8B4A8] mt-2">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-[#E9E6DE] border-b border-[#B8B4A8]">
                        <th className="w-[140px] text-left font-bold text-[#1F2429] px-4 py-2 border-r border-[#C8C5BC]">
                          OAuth Scope
                        </th>
                        <th className="text-left font-bold text-[#1F2429] px-4 py-2">
                          Information Accessed &amp; Purpose
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-[#D8D5CC] bg-white">
                        <td className="px-4 py-2 font-[Courier_New,Courier,monospace] font-bold text-[#1B365D] border-r border-[#D8D5CC] align-top">
                          email
                        </td>
                        <td className="px-4 py-2 text-[#262A2E]">
                          {highlight('Primary email address used to identify your student or staff account.')}
                        </td>
                      </tr>
                      <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                        <td className="px-4 py-2 font-[Courier_New,Courier,monospace] font-bold text-[#1B365D] border-r border-[#D8D5CC] align-top">
                          profile
                        </td>
                        <td className="px-4 py-2 text-[#262A2E]">
                          {highlight('Display name, given name, and profile photo shown in your portal dashboard.')}
                        </td>
                      </tr>
                      <tr className="bg-white">
                        <td className="px-4 py-2 font-[Courier_New,Courier,monospace] font-bold text-[#1B365D] border-r border-[#D8D5CC] align-top">
                          openid
                        </td>
                        <td className="px-4 py-2 text-[#262A2E]">
                          {highlight('Standard sign-in token used strictly to verify your identity during login.')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 3 */}
              <section
                id="use"
                ref={sectionRefs.use}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  3. How We Use Your Information
                </h2>
                <p>
                  {highlight(
                    'Information gathered by Learnora Academic Institute is used strictly for academic administration and student services, including:'
                  )}
                </p>
                <ul className="list-disc list-outside ml-6 space-y-1.5">
                  <li>
                    {highlight('Setting up and maintaining your student console, course schedule, and examination records.')}
                  </li>
                  <li>
                    {highlight('Sending one-time verification codes, enrollment confirmations, and important class notices.')}
                  </li>
                  <li>
                    {highlight('Calculating course fees, recording tuition payments, and issuing verifiable completion certificates.')}
                  </li>
                  <li>
                    {highlight('Confirming the authenticity of certificate numbers requested through our public registry.')}
                  </li>
                </ul>
              </section>

              {/* Section 4 */}
              <section
                id="security"
                ref={sectionRefs.security}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  4. Storage, Security &amp; Sharing
                </h2>
                <p>
                  {highlight(
                    'Student records, course materials, and certificate entries are stored on Google Cloud Firebase infrastructure protected by role-based access rules. All connections between your browser and our servers are encrypted over standard HTTPS (TLS/SSL).'
                  )}
                </p>
                <div className="bg-[#F8F7F4] border border-[#C8C5BC] px-4 py-3 text-[13px] text-[#2B2F33] leading-relaxed">
                  <strong className="text-[#1F2429] block mb-1">
                    Notice on Third-Party Sharing
                  </strong>
                  {highlight(
                    'Learnora Academic Institute does not sell, rent, lease, or trade your personal information to outside marketers, advertising networks, or data brokers. Public certificate verification displays only the recipient name, course title, dates, and credential status—internal student IDs, email addresses, and raw assessment scores are kept private.'
                  )}
                </div>
              </section>

              {/* Section 5 */}
              <section
                id="deletion"
                ref={sectionRefs.deletion}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  5. Data Retention &amp; Account Deletion
                </h2>
                <p>
                  {highlight(
                    'We retain student records only for as long as needed to support active enrollment, academic transcripts, and certificate verification. You have the right to review, correct, or request permanent deletion of your personal profile and stored account history.'
                  )}
                </p>
                <p>
                  To request removal of your account or to disconnect your Google Sign-In authorization, please email our admissions office at{' '}
                  <a
                    href="mailto:admissions@learnora.in"
                    className="text-[#1B365D] underline hover:text-[#0F213B]"
                  >
                    admissions@learnora.in
                  </a>{' '}
                  or technical support at{' '}
                  <a
                    href="mailto:baidyaanik18@gmail.com"
                    className="text-[#1B365D] underline hover:text-[#0F213B]"
                  >
                    baidyaanik18@gmail.com
                  </a>
                  . Valid deletion requests are completed within 7 working days.
                </p>
              </section>

              {/* Section 6 */}
              <section
                id="contact"
                ref={sectionRefs.contact}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  6. Contact Information
                </h2>
                <p>
                  {highlight(
                    'Questions regarding this privacy policy, your stored records, or certificate verification rules may be directed to the appropriate office below:'
                  )}
                </p>

                <div className="overflow-x-auto border border-[#B8B4A8] mt-2">
                  <table className="w-full border-collapse text-[13px]">
                    <tbody>
                      <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                        <th className="w-[38%] sm:w-[220px] text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Admissions Office
                        </th>
                        <td className="px-4 py-2.5">
                          <a
                            href="mailto:admissions@learnora.in"
                            className="text-[#1B365D] underline hover:text-[#0F213B]"
                          >
                            admissions@learnora.in
                          </a>
                        </td>
                      </tr>
                      <tr className="border-b border-[#D8D5CC] bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Administration &amp; Data Requests
                        </th>
                        <td className="px-4 py-2.5">
                          <a
                            href="mailto:admin@learnora.in"
                            className="text-[#1B365D] underline hover:text-[#0F213B]"
                          >
                            admin@learnora.in
                          </a>
                        </td>
                      </tr>
                      <tr className="bg-[#F8F7F4]">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Technical Support
                        </th>
                        <td className="px-4 py-2.5">
                          <a
                            href="mailto:baidyaanik18@gmail.com"
                            className="text-[#1B365D] underline hover:text-[#0F213B]"
                          >
                            baidyaanik18@gmail.com
                          </a>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="pt-4 print:hidden">
                  <button
                    type="button"
                    onClick={scrollToTop}
                    className="text-[12px] text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
                  >
                    &uarr; Back to top of page
                  </button>
                </div>
              </section>
            </article>
          </div>
        </div>
      </main>

      {/* Classic Footer */}
      <footer className="bg-[#DFDCD4] border-t border-[#C5C2B8] text-[12px] text-[#444444] mt-6 print:bg-white print:border-t print:border-[#CCCCCC]">
        <div className="max-w-[960px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            &copy; {new Date().getFullYear()} Learnora Academic Institute &middot; Thakurnagar. All rights reserved.
          </div>
          <div className="flex items-center gap-3 print:hidden">
            <button
              type="button"
              onClick={onBack}
              className="text-[#1B365D] underline hover:text-[#0F213B] cursor-pointer"
            >
              Main Portal
            </button>
            <span aria-hidden="true">|</span>
            <a
              href="mailto:admin@learnora.in"
              className="text-[#1B365D] underline hover:text-[#0F213B]"
            >
              Contact Data Officer
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
