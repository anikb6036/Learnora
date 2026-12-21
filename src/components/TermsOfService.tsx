import React, { useMemo, useRef, useState } from 'react';

interface TermsOfServiceProps {
  onBack: () => void;
}

const TOC_ITEMS = [
  { id: 'accept', label: '1. Acceptance of Terms' },
  { id: 'eligibility', label: '2. Eligibility & User Accounts' },
  { id: 'conduct', label: '3. Course Platforms & Academic Conduct' },
  { id: 'payments', label: '4. Tuition, Scholarships & Refunds' },
  { id: 'suspension', label: '5. Account Suspension & Availability' },
  { id: 'contact', label: '6. Contact Information' },
] as const;

type SectionId = (typeof TOC_ITEMS)[number]['id'];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function TermsOfService({ onBack }: TermsOfServiceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const sectionRefs: Record<SectionId, React.RefObject<HTMLElement | null>> = {
    accept: useRef<HTMLElement>(null),
    eligibility: useRef<HTMLElement>(null),
    conduct: useRef<HTMLElement>(null),
    payments: useRef<HTMLElement>(null),
    suspension: useRef<HTMLElement>(null),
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
        ? `${window.location.origin}/terms`
        : 'https://learnora.in/terms';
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
      id="terms-of-service-view"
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
                Office of Admissions &amp; Academic Governance &middot; Thakurnagar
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
            <span className="text-[#222222] font-semibold">Terms of Service</span>
          </div>

          <div className="px-5 sm:px-8 py-7 sm:py-9 space-y-7">
            {/* Page Heading */}
            <div className="border-b-2 border-[#1B365D] pb-4">
              <h1 className="font-[Georgia,'Times_New_Roman',serif] text-[26px] sm:text-[32px] font-bold text-[#1B365D] leading-snug">
                Terms of Service
              </h1>
              <p className="text-[14px] text-[#333333] mt-2 leading-relaxed max-w-[720px]">
                These terms set out the rules for enrolling in courses, maintaining a student or staff account, paying tuition fees, and using the online learning portal operated by Learnora Academic Institute.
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
                    <span className="font-[Courier_New,Courier,monospace] tabular-nums">LRN-TOS-01</span>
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

            {/* Contents & Key Terms Summary Row */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 print:hidden">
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

              <aside className="md:col-span-6 bg-[#F8F7F4] border border-[#C8C5BC] flex flex-col">
                <div className="bg-[#E9E6DE] border-b border-[#C8C5BC] px-4 py-2 text-[13px] font-bold text-[#1F2429]">
                  Summary of Key Terms
                </div>
                <ul className="px-5 py-3 space-y-2 text-[13px] text-[#333333] leading-relaxed list-disc list-outside ml-3">
                  <li>
                    <strong>Acceptance:</strong> By registering or using the website, you agree to follow these student and academic rules.
                  </li>
                  <li>
                    <strong>One account per student:</strong> Duplicate accounts or attempts to bypass examinations lead to suspension.
                  </li>
                  <li>
                    <strong>Fees &amp; verification:</strong> All tuition calculations and scholarship approvals remain subject to document review.
                  </li>
                </ul>
              </aside>
            </div>

            {/* Classic Squared Search Utility */}
            <div className="bg-[#F6F5F1] border border-[#D4D1C7] px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2.5 print:hidden">
              <label
                htmlFor="terms-search-input"
                className="text-[13px] font-bold text-[#222222] whitespace-nowrap shrink-0"
              >
                Find in Terms:
              </label>
              <div className="flex flex-1 gap-2 min-w-0">
                <input
                  id="terms-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type a word (e.g. refund, Google, account)"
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

            {/* Main Terms Prose */}
            <article className="space-y-8 text-[14px] text-[#262A2E] leading-[1.7] max-w-[760px]">
              {/* Section 1 */}
              <section
                id="accept"
                ref={sectionRefs.accept}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  1. Acceptance of Terms
                </h2>
                <p>
                  {highlight(
                    'By accessing, registering on, or using the course pages, student portal, fee calculator, examination tools, or certificate registry hosted at learnora.in, you confirm that you have read, understood, and agreed to follow these Terms of Service.'
                  )}
                </p>
                <p>
                  {highlight(
                    'If you do not accept these terms, please do not create a student or staff account, submit an admission application, or use any services provided through this website.'
                  )}
                </p>
              </section>

              {/* Section 2 */}
              <section
                id="eligibility"
                ref={sectionRefs.eligibility}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  2. Eligibility &amp; User Accounts
                </h2>
                <p>
                  {highlight(
                    'To enroll in a course cohort or access academic records, you must maintain a single personal account with accurate and current contact details.'
                  )}
                </p>

                <div className="overflow-x-auto border border-[#B8B4A8] mt-2">
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-[#E9E6DE] border-b border-[#B8B4A8]">
                        <th className="w-[34%] sm:w-[220px] text-left font-bold text-[#1F2429] px-4 py-2 border-r border-[#C8C5BC]">
                          Account Policy
                        </th>
                        <th className="text-left font-bold text-[#1F2429] px-4 py-2">
                          Requirement
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-[#D8D5CC] bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Google Sign-In
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'When registering with Google Sign-In, you confirm that the account belongs to you and that the name and email address provided are accurate.'
                          )}
                        </td>
                      </tr>
                      <tr className="border-b border-[#D8D5CC] bg-[#F8F7F4]">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Single Account Rule
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'Each student may hold only one registered profile. Creating duplicate accounts, falsifying scores, or sending automated requests to our servers may result in immediate suspension.'
                          )}
                        </td>
                      </tr>
                      <tr className="bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Account Security
                        </th>
                        <td className="px-4 py-2.5 text-[#262A2E]">
                          {highlight(
                            'You are responsible for keeping your sign-in credentials private and notifying the institute promptly if you suspect unauthorized access.'
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 3 */}
              <section
                id="conduct"
                ref={sectionRefs.conduct}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  3. Course Platforms &amp; Academic Conduct
                </h2>
                <p>
                  {highlight(
                    'Students are expected to complete assignments and proctored assessments honestly. Uploading harmful software, attempting to tamper with examinations, or interfering with the portal infrastructure is strictly prohibited.'
                  )}
                </p>
                <p>
                  {highlight(
                    'All course syllabi, lesson notes, question banks, website layouts, and certificate templates published on learnora.in remain the intellectual property of Learnora Academic Institute and may not be redistributed or resold without written permission.'
                  )}
                </p>
              </section>

              {/* Section 4 */}
              <section
                id="payments"
                ref={sectionRefs.payments}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  4. Tuition, Scholarships &amp; Refunds
                </h2>
                <p>
                  {highlight(
                    'All tuition schedules, fee invoices, online payments (including Razorpay transactions), and scholarship adjustments are reviewed and recorded by the Admissions Office.'
                  )}
                </p>
                <ul className="list-disc list-outside ml-6 space-y-1.5">
                  <li>
                    <strong>Fee &amp; Scholarship Review:</strong>{' '}
                    {highlight(
                      'Estimated fee totals shown online are subject to final verification of original academic records and identity documents during admission.'
                    )}
                  </li>
                  <li>
                    <strong>Refund Policy:</strong>{' '}
                    {highlight(
                      'Seat reservation deposits and course tuition fees are non-refundable once batch enrollment has been activated, coursework access has been issued, or an official certificate has been generated.'
                    )}
                  </li>
                </ul>
              </section>

              {/* Section 5 */}
              <section
                id="suspension"
                ref={sectionRefs.suspension}
                className="scroll-mt-6 space-y-3"
              >
                <h2 className="font-[Georgia,'Times_New_Roman',serif] text-[20px] font-bold text-[#1B365D] border-b border-[#D8D5CC] pb-1.5">
                  5. Account Suspension &amp; Availability
                </h2>
                <p>
                  {highlight(
                    'Learnora Academic Institute reserves the right to restrict, suspend, or close any account that violates these terms, fails required verification checks, submits fraudulent payment details, or breaches academic honesty guidelines.'
                  )}
                </p>
                <p>
                  {highlight(
                    'We make reasonable efforts to keep the student portal, scheduling tools, and certificate registry available at all times. However, the institute is not liable for temporary service interruptions, scheduled maintenance, or third-party cloud network outages.'
                  )}
                </p>
                <div className="bg-[#F8F7F4] border border-[#C8C5BC] px-4 py-3 text-[13px] text-[#2B2F33] leading-relaxed">
                  <strong className="text-[#1F2429] block mb-1">
                    Note on Enrollment Standing
                  </strong>
                  {highlight(
                    'Students who follow institute conduct guidelines, complete required assessments honestly, and keep tuition accounts current remain in good standing for the full duration of their cohort.'
                  )}
                </div>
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
                    'For questions regarding these terms, refund eligibility, Razorpay payment confirmations, cohort seat allocations, or Google Sign-In issues, please contact the appropriate office below:'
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
                      <tr className="bg-white">
                        <th className="text-left font-bold text-[#222222] px-4 py-2.5 border-r border-[#D8D5CC] align-top">
                          Administration Office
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
              href="mailto:admissions@learnora.in"
              className="text-[#1B365D] underline hover:text-[#0F213B]"
            >
              Contact Admissions
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
